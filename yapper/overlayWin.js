/*
 * 1.2.5, flag desktop_overlay: the game overlay. A small always-on-top, see-through window in a corner of the screen
 * that shows who is in your call, who is talking and who is muted or deafened, while another app (a game) is in front.
 *
 * It is a plain OS window, nothing is injected into or hooked into the game, so anti-cheat has nothing to see. That
 * also means it shows over windowed and borderless games but not over exclusive fullscreen (the game owns the screen).
 *
 * Costs nothing when not needed: no window exists outside a call, no timers or polling anywhere. The site sends the
 * list only when something in it changed (lib/overlay.ts); show/hide follows the main window's focus events.
 * The window never takes focus (focusable false, showInactive) and every click goes through it (setIgnoreMouseEvents).
 * It loads a local page (overlay/overlay.html) with its own tiny preload: no site code and no desktop bridge in it.
 */
const { BrowserWindow, screen, globalShortcut } = require('electron');
const path = require('node:path');

// Wayland lets no app place its window or keep it on top, so the overlay is off there (the site hides the setting).
const SUPPORTED = !(process.platform === 'linux' && process.env.XDG_SESSION_TYPE === 'wayland');
const CORNERS = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right']);
// Keep in step with overlay/overlay.css (row height, gaps, padding).
const LOOK = { small: { row: 26, gap: 3, width: 210 }, normal: { row: 36, gap: 4, width: 270 } };
const PAD = 8;
const MAX_ROWS = 12;
const MAX_PEOPLE = 25;
const MARGIN = 12;

/** The site's combo ("Mod+Shift+F9", lib/keybinds.ts comboFromEvent) as an Electron accelerator, or null. A plain
 *  letter or digit needs a modifier: on its own it would be taken from every app on the computer while in a call. */
function accelerator(combo) {
  if (typeof combo !== 'string' || !combo || combo.length > 40) return null;
  const parts = combo.split('+');
  const key = parts.pop();
  const mods = [];
  for (const m of parts) {
    if (m === 'Mod') mods.push('CommandOrControl');
    else if (m === 'Alt' || m === 'Shift') mods.push(m);
    else return null;
  }
  const ARROWS = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };
  let k = null;
  if (/^[A-Z0-9]$/.test(key)) k = key;
  else if (/^F([1-9]|1\d|2[0-4])$/.test(key)) k = key;
  else if (ARROWS[key]) k = ARROWS[key];
  else if (['Space', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete', 'Plus'].includes(key)) k = key;
  else if (key === '/') k = '/';
  if (!k) return null;
  if (!mods.length && !/^F\d/.test(k)) return null;
  return [...mods, k].join('+');
}

function clean(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.people)) return null;
  const https = (u) => (typeof u === 'string' && u.length < 600 && /^https:\/\/[^\s"'()\\]+$/.test(u) ? u : null);
  const people = p.people.slice(0, MAX_PEOPLE).map((x) => ({
    id: String(x?.id ?? '').slice(0, 64),
    name: String(x?.name ?? '').slice(0, 40),
    avatar: https(x?.avatar),
    color: typeof x?.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '#5865f2',
    talking: x?.talking === true,
    muted: x?.muted === true,
    deafened: x?.deafened === true,
  })).filter((x) => x.id);
  const opacity = Number(p.opacity);
  return {
    corner: CORNERS.has(p.corner) ? p.corner : 'top-left',
    size: p.size === 'small' ? 'small' : 'normal',
    opacity: Number.isFinite(opacity) ? Math.min(1, Math.max(0.3, opacity)) : 0.9,
    talkingOnly: p.talkingOnly === true,
    more: Math.max(0, Math.min(9999, Math.floor(Number(p.more) || 0))),
    hotkey: typeof p.hotkey === 'string' ? p.hotkey : null,
    people,
  };
}

/** mainFocused(): is Yapin's own window the one in front (then the overlay stays out of the way). */
function createOverlay(mainFocused) {
  let ov = null;
  let loaded = false;
  let state = null;   // what the site sent last (cleaned), null outside a call
  let hidden = false; // the show/hide hotkey, for this call
  let hotkey = null;  // the accelerator registered now
  let hotkeyOk = false;
  let watching = false;

  function sendState() {
    if (ov && !ov.isDestroyed() && loaded && state) ov.webContents.send('overlay:state', state);
  }

  function bounds() {
    const look = LOOK[state.size];
    const rows = Math.min(state.people.length, MAX_ROWS) + (state.people.length > MAX_ROWS || state.more ? 1 : 0);
    const height = PAD * 2 + Math.max(1, rows) * (look.row + look.gap);
    // The primary screen's full area (not the work area): a borderless game covers the taskbar too.
    const b = screen.getPrimaryDisplay().bounds;
    const left = state.corner.endsWith('left');
    const top = state.corner.startsWith('top');
    return {
      width: look.width,
      height,
      x: Math.round(left ? b.x + MARGIN : b.x + b.width - look.width - MARGIN),
      y: Math.round(top ? b.y + MARGIN : b.y + b.height - height - MARGIN),
    };
  }

  function place() {
    if (!ov || ov.isDestroyed() || !state) return;
    const want = bounds();
    const cur = ov.getBounds();
    if (cur.x !== want.x || cur.y !== want.y || cur.width !== want.width || cur.height !== want.height) ov.setBounds(want);
  }

  function ensureWindow() {
    if (ov && !ov.isDestroyed()) return;
    loaded = false;
    ov = new BrowserWindow({
      ...bounds(),
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      skipTaskbar: true,
      hasShadow: false,
      alwaysOnTop: true,
      // Mac: a panel floats over other apps' full screen spaces without taking focus. Windows / X11 need no type.
      ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
      title: 'Yapin’ overlay',
      webPreferences: {
        preload: path.join(__dirname, 'overlay', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        // Hidden behind Yapin' itself it can sleep; shown, nothing in it animates anyway.
        backgroundThrottling: true,
      },
    });
    ov.setIgnoreMouseEvents(true);
    ov.setAlwaysOnTop(true, 'screen-saver');
    if (process.platform === 'darwin') { try { ov.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* older macOS */ } }
    ov.setMenu?.(null);
    // A local page that never goes anywhere else and opens nothing.
    ov.webContents.on('will-navigate', (e) => e.preventDefault());
    ov.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    ov.webContents.on('did-finish-load', () => { loaded = true; sendState(); });
    ov.webContents.on('render-process-gone', () => { const w = ov; ov = null; loaded = false; try { w?.destroy(); } catch { /* gone */ } refresh(); });
    ov.on('closed', () => { ov = null; loaded = false; });
    ov.loadFile(path.join(__dirname, 'overlay', 'overlay.html')).catch(() => undefined);
    if (!watching) {
      watching = true;
      // Screens plugged in or resized: move to the new corner. Events only, no timer.
      const again = () => place();
      screen.on('display-metrics-changed', again);
      screen.on('display-added', again);
      screen.on('display-removed', again);
    }
  }

  function destroyWindow() {
    const w = ov;
    ov = null;
    loaded = false;
    if (w && !w.isDestroyed()) w.destroy();
  }

  /** Show it when there's a call, it's not hidden with the hotkey, and Yapin' itself isn't the window in front. */
  function refresh() {
    const want = SUPPORTED && !!state && !hidden && !mainFocused();
    if (!want) { if (ov && !ov.isDestroyed() && ov.isVisible()) ov.hide(); return; }
    ensureWindow();
    place();
    if (!ov.isVisible()) {
      ov.showInactive();
      // Some games raise themselves when they start: say "on top" again each time it shows.
      ov.setAlwaysOnTop(true, 'screen-saver');
    }
  }

  function setHotkey(combo) {
    const acc = accelerator(combo);
    if (acc === hotkey) return hotkeyOk;
    if (hotkey) { try { globalShortcut.unregister(hotkey); } catch { /* not ours any more */ } }
    hotkey = acc;
    hotkeyOk = false;
    if (!acc) return false;
    try { hotkeyOk = globalShortcut.register(acc, () => { hidden = !hidden; refresh(); }); } catch { hotkeyOk = false; }
    return hotkeyOk;
  }

  /** From the site: the overlay's look and the people in the call, or null (not in a call, or the overlay is off). */
  function update(payload) {
    if (!SUPPORTED) return { ok: false, hotkey: false };
    const next = payload === null ? null : clean(payload);
    if (!next) {
      state = null;
      hidden = false;
      setHotkey(null);
      destroyWindow(); // nothing kept around between calls
      return { ok: true, hotkey: false };
    }
    state = next;
    const ok = setHotkey(next.hotkey);
    sendState();
    refresh();
    return { ok: true, hotkey: ok };
  }

  return { supported: SUPPORTED, update, refresh, stop: () => update(null) };
}

module.exports = { createOverlay, accelerator, OVERLAY_SUPPORTED: SUPPORTED };

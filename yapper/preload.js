// The little bridge the website gets: window.yapperDesktop. Nothing else from Node reaches the page.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

/** The red circle with the unread count for the Windows taskbar icon (the main process has no canvas to draw it). */
function badgePng(count) {
  try {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#f23f43';
    g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    const text = count > 99 ? '99+' : String(count);
    g.font = `bold ${text.length > 2 ? 14 : text.length > 1 ? 18 : 20}px system-ui, "Segoe UI", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 16, 17);
    return c.toDataURL('image/png');
  } catch { return null; }
}

/*
 * Screen picker gate (security report, Nov 9). The list carries thumbnails of every window and screen, so a script on
 * the page (one that got in some other way) must not read it, or pick a screen, without the person doing something.
 * navigator.userActivation is the browser's own "a real click or key press just happened" (script can't fake it with
 * dispatchEvent), and this preload runs in its own JS world, so the page can't change these variables either.
 */
const PICKER_OPEN_FOR = 10 * 60_000; // the open picker refreshes its thumbnails every few seconds
const REPICK_FOR = 6 * 3600_000;
let pickerAt = 0;
let lastPick = '';
let lastPickAt = 0;
function gesture() {
  try { return !!(navigator.userActivation && navigator.userActivation.isActive); } catch { return false; }
}
function pickerAllowed() {
  const now = Date.now();
  if (gesture()) pickerAt = now;
  return !!pickerAt && now - pickerAt < PICKER_OPEN_FOR;
}
// 1.2.4, flag desktop_fast (speed 17): tell the window the moment the page has drawn the saved last messages from its
// HTML (html.yp-pre, the site's lib/firstPaint.ts), so the splash over it can go then. Only the class is read.
(() => {
  let sent = false;
  const check = () => {
    const d = document.documentElement;
    if (sent || !d || !d.classList.contains('yp-pre')) return false;
    sent = true;
    ipcRenderer.send('yapper:prepainted');
    return true;
  };
  try {
    // Only <html>'s class is watched (the page's own parsing isn't): first for <html> to exist, then its class.
    const cls = new MutationObserver(() => { if (check()) cls.disconnect(); });
    const watch = () => { if (!document.documentElement || check()) return !!document.documentElement; cls.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); return true; };
    if (!watch()) { const root = new MutationObserver(() => { if (watch()) root.disconnect(); }); root.observe(document, { childList: true }); }
    // Nothing to wait for once the page is parsed: the rows are drawn by then or not at all.
    document.addEventListener('DOMContentLoaded', () => { check(); cls.disconnect(); }, { once: true });
  } catch { /* the splash goes at dom-ready as before */ }
})();

/*
 * 1.2.6, flag desktop_lean: the window's real state for the page (it always says "visible" in the app), and after a
 * minute in the tray or minimised, the renderer's caches (decoded pictures, mostly) are handed back. They fill again
 * as the pictures are drawn on show (from the disk cache, no network).
 */
let winState = { shown: true, focused: true };
const winStateCbs = [];
let trimTimer = null;
ipcRenderer.on('yapper:window-state', (_e, st) => {
  winState = { shown: st?.shown !== false, focused: st?.focused === true };
  for (const cb of winStateCbs) { try { cb({ ...winState }); } catch { /* the page's problem */ } }
  clearTimeout(trimTimer);
  trimTimer = null;
  if (!winState.shown && st?.lean === true) trimTimer = setTimeout(() => { try { webFrame.clearCache(); } catch { /* older Electron */ } }, 60_000);
});

contextBridge.exposeInMainWorld('yapperDesktop', {
  version: (() => { try { return String(ipcRenderer.sendSync('yapper:version') || ''); } catch { return ''; } })(),
  platform: process.platform,
  /** Unread count for the taskbar/dock. */
  setBadge: (count) => { const n = Number(count) || 0; ipcRenderer.send('yapper:badge', n, n > 0 ? badgePng(n) : null); },
  /** A native notification; `url` is the in-app path to open on click (e.g. /?channel=...). */
  notify: (n) => ipcRenderer.send('yapper:notify', { title: n?.title, body: n?.body, url: n?.url }),
  /** The game (or app) the desktop app sees running, or null, and since when (ISO). Called whenever it changes. */
  onActivity: (cb) => { ipcRenderer.on('yapper:activity', (_e, name, since) => cb(name ?? null, typeof since === 'string' ? since : undefined)); ipcRenderer.send('yapper:activity:ask'); },
  /** This app has its own screen picker (screenSources + pickScreenSource). Not on Linux Wayland, where every
   *  listing pops the system's own share dialog, so the site keeps the plain flow there. */
  screenPicker: !(process.platform === 'linux' && process.env.XDG_SESSION_TYPE === 'wayland'),
  /** Screens and app windows to share: [{ id, name, kind: 'screen' | 'window', thumb, icon }] (images as data URLs).
   *  Only right after a real click or key press (the share picker opening), then while that picker keeps refreshing:
   *  see pickerAllowed below. Otherwise an empty list. */
  screenSources: () => (pickerAllowed() ? ipcRenderer.invoke('yapper:screen-sources') : Promise.resolve([])),
  /** Remember what to share; the next getDisplayMedia (within 30 s) uses it. Needs a real click or key press, except
   *  for picking the same source again (the site's retry without sound, and the re-share after a dropped call). */
  pickScreenSource: (id) => {
    const want = String(id ?? '');
    const now = Date.now();
    if (gesture()) { lastPick = want; lastPickAt = now; }
    else if (!want || want !== lastPick || now - lastPickAt > REPICK_FOR) return Promise.resolve(false);
    return ipcRenderer.invoke('yapper:screen-pick', want);
  },
  /** Called once a new version has downloaded (with its version), so the site can offer a restart. */
  onUpdateReady: (cb) => { ipcRenderer.on('yapper:update-ready', (_e, v) => cb(String(v ?? ''))); ipcRenderer.send('yapper:update-ask'); },
  /** Quit, install the downloaded update and start again. */
  installUpdate: () => ipcRenderer.invoke('yapper:update-install'),

  // ---- 1.1.0: for gamers ----
  /** Keys that should work while another window (a game) has focus: { ptt: 'Backquote' | 'Mouse3' | null, mute: 'Mod+Shift+M' | null,
   *  deafen: ... | null }. Null for everything turns the hook off. Resolves { ptt, keys }: which of them really got hooked. */
  setHotkeys: (h) => ipcRenderer.invoke('yapper:hotkeys', { ptt: h?.ptt ?? null, mute: h?.mute ?? null, deafen: h?.deafen ?? null, clip: h?.clip ?? null }),
  /** Push to talk key held (true) / let go (false), from anywhere on the computer. */
  onPtt: (cb) => { ipcRenderer.on('yapper:ptt', (_e, down) => cb(!!down)); },
  /** A mute / deafen shortcut pressed while another window had focus: 'toggleMute' | 'toggleDeafen'. */
  onHotkey: (cb) => { ipcRenderer.on('yapper:hotkey', (_e, action) => cb(String(action ?? ''))); },
  /** Seconds since the last mouse or key anywhere on the computer, every 15 s. */
  onSystemIdle: (cb) => { ipcRenderer.on('yapper:idle', (_e, s) => cb(Number(s) || 0)); },
  /** Settings -> Desktop app. */
  getSettings: () => ipcRenderer.invoke('yapper:settings-get'),
  setSettings: (p) => ipcRenderer.invoke('yapper:settings-set', p && typeof p === 'object' ? p : {}),
  /** Running programs with a window, for "Add a game": [{ proc, title }]. */
  listPrograms: () => ipcRenderer.invoke('yapper:programs'),

  // ---- 1.2.0: one bar at the top ----
  /** True when there's no native title bar: the site's top strip is the bar (drag to move, window buttons on the right,
   *  or the Mac's traffic lights on the left). False with "Use the normal title bar" on. */
  customTitlebar: (() => { try { return ipcRenderer.sendSync('yapper:titlebar') === true; } catch { return false; } })(),
  /** The strip's colours as #rrggbb, so the Windows / Linux buttons drawn over it match the theme. 1.2.2: also turns a
   *  normal (native) title bar dark or light with the site's theme. */
  setTitlebarColors: (c) => ipcRenderer.send('yapper:titlebar-colors', { color: String(c?.color ?? ''), symbolColor: String(c?.symbolColor ?? '') }),

  // ---- 1.2.1 ----
  /** Show and focus the window (clicking one of the site's notifications: window.focus() can't raise it from the tray). */
  focus: () => ipcRenderer.send('yapper:focus'),

  // ---- 1.2.5: game overlay (flag desktop_overlay, desktop/overlayWin.js) ----
  /** The overlay can show here (not on Linux Wayland, where apps can't keep a window on top). */
  overlaySupported: !(process.platform === 'linux' && process.env.XDG_SESSION_TYPE === 'wayland'),
  /** The people in your call and how to show them, or null to take the overlay down. Resolves { ok, hotkey }. */
  setOverlay: (p) => ipcRenderer.invoke('yapper:overlay', p && typeof p === 'object' ? p : null),

  // ---- 1.2.6: lean (flag desktop_lean, the site's lib/lean.ts) ----
  /** The window's real state, now and on every change: { shown (not hidden or minimised), focused }. */
  /** In a call (true) or not: with lean on, a hidden window then keeps running at full speed. */
  setBusy: (busy) => ipcRenderer.send('yapper:busy', busy === true),
  onWindowState: (cb) => { if (typeof cb !== 'function') return; winStateCbs.push(cb); try { cb({ ...winState }); } catch { /* the page's problem */ } },
});

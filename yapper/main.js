// Yapper desktop: a window around www.yapper.website with the things a browser tab can't do well:
// a tray icon, "start minimised", notifications that open the right chat, screen sharing without
// the browser's picker, yapper:// links, and updates that install themselves (GitHub releases).
const { app, BrowserWindow, Menu, Tray, nativeImage, nativeTheme, shell, session, desktopCapturer, ipcMain, Notification, powerMonitor, dialog, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
// electron-updater is loaded on first use (the first check runs 10 s after launch): it is ~60 ms of requires
// (fs-extra, js-yaml, semver...) that used to run before Electron was even ready, on every launch.
let updaterMod = null;
function updater() {
  if (!updaterMod) updaterMod = new (require('./shell-updater').ShellUpdater)(app.getVersion());
  return updaterMod;
}
const { execFile } = require('node:child_process');
const { games: GAMES, tools: TOOLS } = require('./games');
const { BG, attachSplash, revealWindow, logoUrl } = require('./splash');
const { createOverlay } = require('./overlayWin');

const SITE = 'https://www.yapper.website';
// Pages that may load in the app window (and so get the desktop bridge, mic, camera, screen share). rt. and lk. are
// only ever connected to (realtime, voice), never loaded as pages, so they're not here (security audit Nov 9).
const ALLOWED = new Set(['www.yapin.gg', 'yapin.gg', 'www.yapper.website', 'yapper.website']);
// The Discord / Google sign-in popups may only show these sites (plus ours); anything else goes to the browser.
const POPUP_HOSTS = /(^|\.)(discord\.com|google\.com|gstatic\.com|googleusercontent\.com)$/;
const ICON = path.join(__dirname, 'build', 'icon.png');

// One copy of the app at a time: a second launch (or a yapper:// link) goes to the running one.
// A second copy used to quit only once Electron was ready, and still made its own window (it showed for a moment as
// soon as the splash painted), loaded the whole site and the link, and started the game check. It now stops here.
const PRIMARY = app.requestSingleInstanceLock();
if (!PRIMARY) app.quit();

if (PRIMARY) {
  try {
    require('../yapify-main').start(app.getVersion());
    console.log('[Yapify] Working!');
  } catch (err) {
    console.error('[Yapify] Its being a meanie to me WAHHHHHHHHHH', err);
  }
}


  
// Settings the site can change (Settings -> Desktop app), kept in settings.json next to zoom.json.
const DEFAULTS = {
  closeToTray: true,     // closing the window keeps Yapin' in the tray (off: closing quits)
  startMinimized: false, // with "start with Windows": start in the tray
  hwAccel: true,         // graphics card drawing (off helps some PCs with black screens or stutter; needs a restart)
  activity: false,       // "Playing X": off until you turn it on (it reads running program names)
  activityChosen: false, // you flipped "Show what I'm playing" yourself at least once
  customGames: [],       // [{ proc: 'game.exe', name: 'Game' }] added from the running programs
  nativeFrame: false,    // 1.2.0: the normal Windows title bar instead of ours (needs a restart)
  frameTheme: 'dark',    // 1.2.2: the site's theme last time (dark / light), so the window's bar starts on it
  trayNoticeShown: false,
  fastStart: false,      // 1.2.3, flag desktop_fast: preconnect + kept compiled code (set by the site, used next launch)
  polish: false,         // 1.2.4, flag desktop_polish: rest in the tray, say what "Check for updates" found (set by the site, live)
  lean: false,           // 1.2.6, flag desktop_lean: rest in the tray + tell the page the window's state (set by the site, live)
};
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch { /* first run */ }
// Game status used to be on by default and the old default got saved with any other setting. Only keep it on if
// the person turned it on themselves.
if (settings.activityChosen !== true) settings.activity = false;
function saveSettings(patch) {
  settings = { ...settings, ...patch };
  try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings)); } catch { /* read-only profile: still works this run */ }
}
// Has to happen before the app is ready, so it's read from the file, not asked for later. What this run started
// with is remembered, so Settings can say "quit and open again" until it really changed.
const HW_AT_START = settings.hwAccel !== false;
// 1.2.3, flag desktop_fast (the site writes fastStart while the flag is on for you; it applies from the next launch,
// like hwAccel). The connections the site needs first (the page, Supabase, realtime) open while Electron starts and the
// window is made, instead of after the page's code asks; and V8 keeps the site's compiled code from the first run of a
// script (by default only scripts that ran twice are cached), so a launch on the same build skips most compiling.
const FAST_AT_START = settings.fastStart === true;
const PRECONNECT = ['https://www.yapper.website', 'https://dnfkuqzddwvtdojzgmdm.supabase.co', 'https://api.yapper.website', 'https://rt.yapper.website'];
if (!HW_AT_START) app.disableHardwareAcceleration();
/*
 * 1.2.6, flag desktop_lean (from the launch after the site set `lean`, like hwAccel): the window may really go to the
 * background again. backgroundThrottling was turned off because a minimised window's timers came late and people showed
 * offline; that was Chromium's "intensive" throttling (after 5 minutes hidden, timers wake at most once a minute). With
 * that one switched off, a hidden page's timers still run at least once a second (presence every 45 s, the realtime
 * ping every 25 s), and Chromium can do what it does for any background tab: drop the drawn tiles, lower the page's
 * priority and give memory back. During a call the page says so (setBusy) and runs at full speed as before.
 */
const LEAN_AT_START = settings.lean === true;
// Also on Windows: Chromium starts its audio helper process at launch to warm it up; with lean it starts with the first
// sound instead (one process less while nothing has played).
if (LEAN_AT_START) app.commandLine.appendSwitch('disable-features', 'IntensiveWakeUpThrottling,AudioServiceLaunchOnStartup');
let pageBusy = false; // in a call (the site says so): no throttling while hidden
/*
 * 1.2.6, flag desktop_lean (live): give memory back. Starting the site leaves ~100 MB of freed but still held memory in
 * the page process (measured on Linux Electron 45: the page at ~250 MB, ~150 MB right after this), and Chromium only
 * hands it back when the window goes to the background. The main process asks for that clean-up itself, through the
 * window's own debugger API (Chromium's memory pressure signal, nothing is shown): a minute after the page loads, every
 * 3 minutes at a quiet moment in the window (1.2.7), and soon after the window hides. Never during a call.
 */
let purgeTimer = null;
let lastPurgeAt = Date.now();
function purgeNow() {
  if (settings.lean !== true || !win || win.isDestroyed() || errorPage || pageBusy) return;
  const d = win.webContents.debugger;
  try {
    if (d.isAttached()) return; // someone has DevTools open
    d.attach('1.3');
  } catch { return; }
  lastPurgeAt = Date.now();
  d.sendCommand('Memory.simulatePressureNotification', { level: 'critical' })
    .catch(() => undefined)
    .finally(() => { try { d.detach(); } catch { /* already gone */ } });
}
function purgeIn(ms) {
  clearTimeout(purgeTimer);
  purgeTimer = setTimeout(purgeNow, ms);
}
// 1.2.7: every 3 minutes, at a quiet moment in the window (no click, key or scroll in it for 10 s), also while
// someone is using the app. It used to wait for nobody at the computer, so a person chatting never got one and the
// page climbed from ~370 to ~670 MB in an afternoon (Antic, Nov 13). One purge is a few ms in the main process and a
// garbage collection in the page.
// Someone clicking and scrolling non-stop never leaves a quiet moment: after 6 minutes without a purge, one anyway
// (lab, constant use for 7 min: 451 -> 614 MB without lean, 373 -> 524 MB with quiet-moment purges only).
let lastPageInput = 0;
setInterval(() => {
  if (Date.now() - lastPageInput >= 10_000 || Date.now() - lastPurgeAt >= 6 * 60_000) purgeNow();
  else setTimeout(() => { if (Date.now() - lastPageInput >= 10_000) purgeNow(); }, 15_000);
}, 3 * 60_000).unref?.();
function applyThrottling() {
  if (!LEAN_AT_START || !win || win.isDestroyed()) return;
  try { win.webContents.setBackgroundThrottling(!pageBusy); } catch { /* closed */ }
}
// 1.2.0: one bar at the top, like Discord. The site's own top strip is the title bar (drag to move) and the
// minimise / maximise / close buttons sit on it, so there's no native bar stacked above it (people saw a double
// border, coloured by their Windows accent). Settings -> Desktop app can bring the normal frame back after a restart.
const CUSTOM_TITLEBAR = settings.nativeFrame !== true;
const TITLEBAR_H = 26; // .topbar in app/globals.css
const TITLEBAR_DARK = { color: '#141519', symbolColor: '#9c9daa' }; // --bg-rail / --text-muted
// The window buttons before the site has said its colours: on the splash / start-up screen's own colour (it's dark
// whatever the theme), not the strip's, so there's no lighter box in the corner while it loads.
const TITLEBAR_START = { color: BG, symbolColor: TITLEBAR_DARK.symbolColor };
/**
 * 1.2.2: the normal title bar (Settings -> Desktop app, or the Mac / Linux frame) follows the site's theme. A native
 * bar can only be dark or light: Windows and Linux used to draw it in the system's own colour (white on a light
 * Windows) above the dark app whatever theme you picked. It starts on the last theme the site said (dark the first
 * time, like the site) and switches when the site's theme does (yapper:titlebar-colors).
 */
function setFrameTheme(t) {
  const theme = t === 'light' ? 'light' : 'dark';
  try { if (nativeTheme.themeSource !== theme) nativeTheme.themeSource = theme; } catch { /* very old Electron */ }
  if (settings.frameTheme !== theme) saveSettings({ frameTheme: theme });
}

let win = null;
let tray = null;
let quitting = false;
let updateReady = null; // version string once a new version has downloaded
// 1.2.5, flag desktop_overlay: the game overlay (overlayWin.js). Shown only while Yapin' itself isn't the window in front.
const overlay = createOverlay(() => !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized() && win.isFocused());

/** yapper://invite/abc  ->  https://www.yapper.website/invite/abc, or null for anything that isn't a yapper:// link. */
function deepLinkUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('yapper://')) return null;
  return siteUrl(url.slice('yapper://'.length).replace(/^\/+/, ''));
}
// A Mac link that starts the app arrives (open-url) before the window exists; it used to be dropped.
let pendingLink = null;
function openDeepLink(url) {
  const target = deepLinkUrl(url);
  if (!target) return;
  if (!win) {
    if (!app.isReady()) { pendingLink = target; return; }
    show(target); // the new window opens on the link, not the home page first
    return;
  }
  // On the address the window is on (www.yapin.gg or www.yapper.website): its storage is where a Google login waits.
  loadSite(sameAddress(target));
  show();
}

function show(firstUrl) {
  // The window can be gone while the app still runs (a quit or update install that got stuck): opening Yapper
  // again then did nothing at all, the only fix was ending it in Task Manager. Make a new window instead.
  if (!win) {
    if (!app.isReady()) return;
    quitting = false;
    createWindow(typeof firstUrl === 'string' ? firstUrl : undefined);
    win?.once('ready-to-show', () => { win?.show(); win?.focus(); });
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// Never an endless blank window: if the site fails to load (offline, DNS, proxy, certificate, antivirus),
// the page crashes, hangs, or simply hasn't shown up after 20 s, show our own little screen with Retry
// and a link to open Yapper in the browser. It retries by itself when the connection comes back.
const LOAD_TIMEOUT = 20_000;
let loadTimer = null;
let lastUrl = SITE;
let errorPage = false;
// The error screen is a page of its own in the window's history. After a slow start (it shows after 20 s) and a
// Retry, the mouse's back button went right back to it: "taking too long to load" out of nowhere, and only the
// forward button got you out. Once the site is back up, that history is wiped.
let errorInHistory = false;
let everShown = false;
// The launch splash over the window until the site (or the error screen) has painted (splash.js).
let splash = null;
const startHidden = process.argv.includes('--hidden');

// Zoom: Ctrl + / Ctrl - / Ctrl 0 and Ctrl + mouse wheel, like a browser (the app has no menu, so Chromium's own
// shortcuts were gone). Kept in zoom.json so it's the same next time.
const ZOOM_FILE = () => path.join(app.getPath('userData'), 'zoom.json');
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
let zoom = 1;
try { zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(JSON.parse(fs.readFileSync(ZOOM_FILE(), 'utf8')).factor) || 1)); } catch { /* first run */ }
function setZoom(next) {
  zoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)) * 10) / 10;
  win?.webContents.setZoomFactor(zoom);
  try { fs.writeFileSync(ZOOM_FILE(), JSON.stringify({ factor: zoom })); } catch { /* read-only profile: still works this run */ }
}

// Window size, place and maximised / full screen, kept in window.json and saved as they change (an "End task" never
// reaches a close handler): the app always came back as a small 1200x800 window.
const WINDOW_FILE = () => path.join(app.getPath('userData'), 'window.json');
function loadWindowState() {
  try {
    const st = JSON.parse(fs.readFileSync(WINDOW_FILE(), 'utf8'));
    const b = st.bounds;
    if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite)) return { maximized: !!st.maximized, fullScreen: !!st.fullScreen };
    // Only where a screen still is (a second monitor may be gone): at least 100x50 px of the title area on a display.
    const { screen } = require('electron');
    const onScreen = screen.getAllDisplays().some(({ workArea: a }) => b.x + b.width - 100 > a.x && b.x + 100 < a.x + a.width && b.y >= a.y - 10 && b.y + 50 < a.y + a.height);
    return { bounds: onScreen ? b : { width: b.width, height: b.height }, maximized: !!st.maximized, fullScreen: !!st.fullScreen };
  } catch { return {}; } // first run
}
let windowSaveTimer = null;
function trackWindowState(w) {
  const save = () => {
    clearTimeout(windowSaveTimer);
    windowSaveTimer = setTimeout(() => {
      if (w.isDestroyed() || w.isMinimized()) return;
      const st = { maximized: w.isMaximized(), fullScreen: w.isFullScreen() };
      // The size to come back to when un-maximised, not the maximised one.
      st.bounds = st.maximized || st.fullScreen ? w.getNormalBounds() : w.getBounds();
      try { fs.writeFileSync(WINDOW_FILE(), JSON.stringify(st)); } catch { /* read-only profile */ }
    }, 400);
  };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) w.on(ev, save);
}

/**
 * A native notification that stays clickable. Nothing kept a reference to them, so once the garbage collector ran
 * (minutes later, or sooner) Windows still showed the toast in the Action Center but clicking it did nothing.
 */
const liveNotes = new Set();
function showNote(opts, onClick) {
  if (!Notification.isSupported()) return;
  const note = new Notification(opts);
  const drop = () => { liveNotes.delete(note); };
  liveNotes.add(note);
  if (liveNotes.size > 50) liveNotes.delete(liveNotes.values().next().value);
  note.on('click', () => { drop(); onClick?.(); });
  note.on('close', drop);
  note.on('failed', drop);
  note.show();
}

function esc(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function errorHtml(title, detail, retryUrl) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Yapin’</title><style>
html,body{margin:0;height:100%;background:${BG};color:#ececf1;font:15px/1.45 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
.drag{position:fixed;top:0;left:0;right:0;height:${TITLEBAR_H}px;-webkit-app-region:drag}a{-webkit-app-region:no-drag}
body{display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;text-align:center}
.card{max-width:380px;animation:in 320ms cubic-bezier(.22,1,.36,1) both}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;color:#9c9daa}
.logo{display:block;width:48px;height:48px;margin:0 auto 18px}
@keyframes in{from{opacity:0;transform:translateY(8px)}}@media (prefers-reduced-motion:reduce){.card{animation:none}}
a.btn{display:inline-block;padding:10px 22px;border-radius:8px;background:#ff6b4a;color:#fff;font-weight:600;text-decoration:none}
a.btn:hover{background:#ff8264}.alt{display:block;margin-top:14px;color:#a3a6ad;font-size:13px}.alt a{color:#ff8264}
code{display:block;margin-top:22px;color:#6c6f77;font-size:12px}
</style></head><body>${CUSTOM_TITLEBAR ? '<div class="drag"></div>' : ''}<div class="card">
${logoUrl() ? `<img class="logo" src="${logoUrl()}" alt="">` : ''}
<h1>${esc(title)}</h1>
<p>Check your internet connection. A VPN, proxy or antivirus can also block Yapin’.</p>
<a class="btn" id="retry" href="${esc(retryUrl)}">Retry</a>
<span class="alt">Still stuck? <a href="${esc(SITE)}" target="_blank">Open Yapin’ in your browser</a></span>
${detail ? `<code>${esc(detail)}</code>` : ''}
</div><script>
var go=function(){location.href=document.getElementById('retry').href};
addEventListener('online',go);setTimeout(go,60000);
</script></body></html>`;
}

function showLoadError(title, detail) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(loadTimer);
  loadTimer = null;
  errorPage = true;
  errorInHistory = true;
  const retry = lastUrl && ownUrl(lastUrl) ? lastUrl : SITE;
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHtml(title, detail, retry))}`).catch(() => undefined);
  // Pop up only on first start (not a "start minimised" one) or when it's already open, never out of the tray.
  if (win.isVisible() || (!startHidden && !everShown)) show();
}

/**
 * A path from a notification or a yapper:// link as an address on our own site, never another one. "@example.com"
 * glued onto the site address used to read as a login name in front of example.com (the window went there with the
 * desktop bridge attached), so the path is rebuilt from the site and the origin is checked.
 */
function siteUrl(p) {
  const rest = String(p ?? '').replace(/^[\\/\s]+/, '');
  try {
    const u = new URL(`/${rest}`, SITE);
    return u.origin === SITE ? u.href : SITE;
  } catch { return SITE; }
}

/** Every load of the site goes through here, so a failed one always ends on the error screen. */
function loadSite(url) {
  if (!win) return;
  // Whatever calls this, only our own pages load in this window (it carries the desktop bridge).
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !ALLOWED.has(u.hostname) || u.username || u.password) url = SITE;
  } catch { url = SITE; }
  lastUrl = url;
  win.loadURL(url).catch(() => undefined); // failures land in did-fail-load
}

// Logins live per address: a yapin.gg link (a server invite on a profile) loaded into a window on www.yapper.website
// landed logged out, every saved account gone (bug 0e10bfba). Links to our public addresses keep their path but stay
// on the address this window is on.
const PUBLIC_HOSTS = new Set(['www.yapin.gg', 'yapin.gg', 'www.yapper.website', 'yapper.website']);
function sameAddress(url) {
  try {
    const u = new URL(url);
    const here = new URL(win.webContents.getURL());
    if (!PUBLIC_HOSTS.has(u.hostname) || !PUBLIC_HOSTS.has(here.hostname) || u.host === here.host) return url;
    return here.origin + u.pathname + u.search + u.hash;
  } catch { return url; }
}

/**
 * 1.2.4, flag desktop_polish: rest in the tray. The window keeps running at full speed when hidden (backgroundThrottling
 * is off so the presence heartbeat and the live connection keep going), and that also means the page keeps drawing:
 * every CSS animation on it went on painting 60 frames a second into a window nobody could see (measured headless:
 * the GPU process at 13.6% CPU in the tray, 0.4% with this). While the window is hidden or minimised its CSS
 * animations are paused; timers, sockets, sound and calls are untouched, and they carry on where they were on show.
 */
const REST_CSS = '*,*::before,*::after{animation-play-state:paused!important}';
let restWanted = false;
let restKey = null;   // the inserted stylesheet, while it's on this page
let restPending = false;
function applyRest() {
  if (!win || win.isDestroyed()) return;
  const wc = win.webContents;
  const want = restWanted && (settings.polish === true || settings.lean === true) && !errorPage;
  if (want && !restKey && !restPending) {
    restPending = true;
    wc.insertCSS(REST_CSS).then((k) => { restPending = false; restKey = k; applyRest(); }, () => { restPending = false; });
  } else if (!want && restKey) {
    const k = restKey;
    restKey = null;
    wc.removeInsertedCSS(k).catch(() => undefined);
  }
}
function setRest(on) { restWanted = on; applyRest(); }

/**
 * 1.2.6, flag desktop_lean: the page's view of the window. With backgroundThrottling off the page always says "visible",
 * so it can't tell the tray from the screen. It gets the real state on every change (lib/lean.ts on the site: GIFs
 * stop and animations pause while hidden; the preload frees the decoded-image cache after a minute in the tray).
 */
function sendWinState() {
  if (!win || win.isDestroyed()) return;
  const st = { shown: win.isVisible() && !win.isMinimized(), focused: win.isFocused(), lean: settings.lean === true };
  try { win.webContents.send('yapper:window-state', st); } catch { /* page going away */ }
}

/** Fades the splash out once the page under it has drawn a frame (or after 1.5 s, if the page is too busy to say). */
function dropSplashAfterPaint() {
  const s = splash;
  if (!s || !win || win.isDestroyed()) return;
  splash = null;
  let done = false;
  const go = () => { if (!done) { done = true; s.drop(); } };
  setTimeout(go, 1500);
  win.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))', true).then(go, go);
}

function createWindow(firstUrl) {
  const saved = loadWindowState();
  win = new BrowserWindow({
    width: Math.max(480, saved.bounds?.width ?? 1200),
    height: Math.max(360, saved.bounds?.height ?? 800),
    ...(Number.isFinite(saved.bounds?.x) ? { x: saved.bounds.x, y: saved.bounds.y } : {}),
    minWidth: 480,
    minHeight: 360,
    backgroundColor: BG, // the splash and the site's start-up screen: no white or grey flash on launch
    icon: ICON,
    // No native title bar: the site's strip is the bar (the page gets yapperDesktop.customTitlebar and makes it
    // draggable). Windows / Linux draw their own buttons over it; the Mac keeps its traffic lights, nudged into the strip.
    ...(CUSTOM_TITLEBAR
      ? process.platform === 'darwin'
        ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 10, y: 7 } }
        : { titleBarStyle: 'hidden', titleBarOverlay: { ...TITLEBAR_START, height: TITLEBAR_H } }
      : {}),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      // A minimised window got its timers slowed down, so the presence heartbeat came late and people showed offline.
      backgroundThrottling: LEAN_AT_START,
      ...(FAST_AT_START ? { v8CacheOptions: 'bypassHeatCheck' } : {}),
    },
  });
  // Maximising a hidden window shows it on Windows, so it waits for the first show (start minimised stays in the tray).
  win.once('show', () => {
    if (saved.maximized) win.maximize();
    if (saved.fullScreen) win.setFullScreen(true);
    trackWindowState(win);
  });
  // The splash paints first (it's local), so the window opens right away on it instead of waiting for the network.
  splash = attachSplash(win, () => { if (!startHidden) revealWindow(win); });
  win.once('ready-to-show', () => { if (!startHidden) revealWindow(win); });
  win.on('show', () => { everShown = true; setRest(false); });
  win.on('restore', () => setRest(false));
  win.on('hide', () => { setRest(true); purgeIn(10_000); });
  win.on('minimize', () => { setRest(true); purgeIn(10_000); });
  // The overlay steps aside while Yapin' is the window in front and comes back when anything else is (events, no polling).
  for (const ev of ['focus', 'blur', 'show', 'hide', 'minimize', 'restore']) win.on(ev, () => { overlay.refresh(); sendWinState(); });
  // A reload or a crashed page left a call it no longer knows about: drop the overlay until the page says otherwise.
  win.webContents.on('did-navigate', () => overlay.stop());
  win.webContents.on('render-process-gone', () => overlay.stop());

  const wc = win.webContents;
  // Right-click in a text box: spelling suggestions, Add to dictionary, Cut / Copy / Paste. Spellcheck was on but
  // had no menu to show its answers in, and with no app menu there was no Paste to click either.
  wc.on('context-menu', (_e, params) => {
    // A stream, video or picture (not inside a text box) is the page's to handle: a selection left over from somewhere
    // else used to pop our Copy menu up over a stream tile instead of the site's own menu.
    if (!params.isEditable && params.mediaType && params.mediaType !== 'none') return;
    const items = [];
    if (params.misspelledWord) {
      for (const s of (params.dictionarySuggestions || []).slice(0, 5)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
      if (!params.dictionarySuggestions?.length) items.push({ label: 'No suggestions', enabled: false });
      items.push({ label: 'Add to dictionary', click: () => wc.session.addWordToSpellCheckerDictionary(params.misspelledWord) });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      items.push({ role: 'cut', enabled: params.editFlags.canCut }, { role: 'copy', enabled: params.editFlags.canCopy }, { role: 'paste', enabled: params.editFlags.canPaste });
      // A double-click on empty space selects nothing but whitespace: no Copy that copies a blank.
    } else if (params.selectionText?.trim()) items.push({ role: 'copy' });
    if (items.length) Menu.buildFromTemplate(items).popup();
  });
  // A fresh load of the site: start the 20 s clock. It stops once the page has its HTML (the site's own
  // start-up screen takes it from there and says so itself if it takes too long).
  wc.on('did-start-navigation', (d) => {
    if (!d.isMainFrame || d.isSameDocument || d.url.startsWith('data:')) return;
    lastUrl = d.url;
    errorPage = false;
    // A fresh page starts on the dark start-up screen: the buttons go back to its colour until the site sends its own.
    if (CUSTOM_TITLEBAR && process.platform !== 'darwin') { try { win.setTitleBarOverlay({ ...TITLEBAR_START, height: TITLEBAR_H }); } catch { /* no overlay */ } }
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => showLoadError('Yapin’ is taking too long to load', 'Timed out after 20 s'), LOAD_TIMEOUT);
  });
  wc.on('zoom-changed', (_e, dir) => setZoom(zoom + (dir === 'in' ? 0.1 : -0.1))); // Ctrl + mouse wheel
  wc.on('dom-ready', () => {
    wc.setZoomFactor(zoom); // every load, the error screen too
    restKey = null; // a new page: the paused-animations sheet went with the old one
    applyRest();
    sendWinState();
    if (pageBusy) { pageBusy = false; applyThrottling(); } // a new page isn't in a call until it says so
    purgeIn(60_000);
    // A start-up purge doesn't always take everything (measured: once in a few runs ~70 MB stayed): once more later.
    setTimeout(() => purgeNow(), 150_000);
    dropSplashAfterPaint();
    if (errorPage) return;
    clearTimeout(loadTimer);
    loadTimer = null;
    if (errorInHistory) {
      errorInHistory = false;
      try {
        if (wc.navigationHistory?.clear) wc.navigationHistory.clear();
        else wc.clearHistory?.();
      } catch { /* older Electron: nothing to clear with */ }
    }
    // ready-to-show can be skipped after a failed first try; make sure the window shows up.
    if (!startHidden && !everShown) revealWindow(win);
  });
  // A page brought back by the back / forward buttons can come out of the cache without a dom-ready: the load is done
  // all the same, so the 20 s clock must not run on and swap it for the error screen.
  wc.on('did-stop-loading', () => {
    if (errorPage) return;
    clearTimeout(loadTimer);
    loadTimer = null;
  });
  wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    // -3 is "aborted": another navigation replaced this one, nothing went wrong.
    if (!isMainFrame || code === -3 || String(url).startsWith('data:')) return;
    showLoadError('Can\'t reach Yapin’', `${desc || 'Load failed'} (${code})`);
  });
  wc.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit') return;
    showLoadError('Yapin’ stopped working', `Page ${d.reason}${d.exitCode ? ` (${d.exitCode})` : ''}`);
  });
  // Hung for 15 s straight (not just a busy moment): offer the way out instead of a frozen window.
  let hangTimer = null;
  win.on('unresponsive', () => {
    clearTimeout(hangTimer);
    hangTimer = setTimeout(() => showLoadError('Yapin’ stopped responding', 'Page unresponsive'), 15_000);
  });
  win.on('responsive', () => { clearTimeout(hangTimer); hangTimer = null; });
  // Full screen always has a way out: Esc leaves a stream / video full screen (it hid everything else and people
  // got stuck), and F11 toggles window full screen like any desktop app (the app has no menu, so there was no shortcut).
  win.webContents.on('input-event', () => { lastPageInput = Date.now(); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    // 1.2.6: Ctrl+Alt+Shift+M copies a memory report (every Yapin' process, as Task Manager counts them) for support.
    if ((input.control || input.meta) && input.alt && input.shift && input.code === 'KeyM') { e.preventDefault(); void copyMemoryReport(); return; }
    if ((input.control || input.meta) && !input.alt) {
      // '=' and '+' both zoom in (with or without Shift, and the numpad's), '-' out, '0' back to 100%.
      const k = input.key;
      const step = k === '=' || k === '+' || input.code === 'NumpadAdd' ? 0.1 : k === '-' || k === '_' || input.code === 'NumpadSubtract' ? -0.1 : 0;
      if (step) { e.preventDefault(); setZoom(zoom + step); return; }
      if (k === '0' || input.code === 'Numpad0') { e.preventDefault(); setZoom(1); return; }
      // Ctrl+R reloads like a browser (the app has no menu, so there was no way to refresh when the site asked).
      if (!input.shift && input.code === 'KeyR') { e.preventDefault(); win.webContents.reload(); return; }
    }
    if (input.key === 'F11') {
      e.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.key === 'Escape' && win.isFullScreen()) {
      // Only a stream / video full screen: Esc in F11 full screen still closes popups like normal.
      win.webContents.executeJavaScript('!!document.fullscreenElement && (document.exitFullscreen().catch(() => {}), true)', true)
        .then((wasHtml) => { if (wasHtml && win.isFullScreen()) win.setFullScreen(false); })
        .catch(() => undefined);
    }
  });
  // A link that started the app (yapper://invite/abc) opens straight on its page: it used to load the home page and
  // then throw that load away for the link, a second full start of the site.
  loadSite(firstUrl || SITE);

  // Links to other sites open in the normal browser; Yapper itself stays in the app.
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    // The error screen's "Open Yapper in your browser" link.
    if (errorPage) { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; }
    // Import from Discord's "Connect Discord" sign-in (lib/servers.ts connectDiscordForImport): a small app window
    // that goes to discord.com and back to our callback, which hands the result to this window and closes itself.
    if (frameName === 'yapin-discord' && url === 'about:blank') {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 760, autoHideMenuBar: true, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } } };
    }
    // "Continue with Google" (components/GoogleButton.tsx, ux_mode popup): Google hands the sign-in back to the page
    // that opened the popup. Sent to the system browser it had no way back, so you picked your account and nothing
    // happened. Same small app window as the Discord one; only Google's own sign-in pages.
    // b33ef3ea / 3e3c0ccd: the site's desktop Google login (lib/googleRedirect.ts) goes to the system browser, where
    // Google's own checks (passkeys, 2FA) work; its /auth/google page hands the result back with a yapper:// link.
    if (frameName === 'yapin-google' && /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/.test(url)) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    if (/^https:\/\/accounts\.google\.com\//.test(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 500, height: 640, autoHideMenuBar: true, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } } };
    }
    try {
      if (ownUrl(url)) { loadSite(sameAddress(url)); return { action: 'deny' }; }
    } catch { /* not a URL */ }
    // Only web and mail links go to the system: anything else (file:, a custom scheme) could start a program.
    if (/^(https?|mailto):/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // The sign-in popups above: frameless app windows with no address bar, so a redirect must not land any other site
  // in them (it would look like part of Yapper), and they can't open more windows of their own.
  win.webContents.on('did-create-window', (child) => {
    const okPopup = (url) => {
      if (url === 'about:blank' || ownUrl(url)) return true;
      try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && POPUP_HOSTS.test(u.hostname); } catch { return false; }
    };
    const guard = (e, url, _inPlace, isMainFrame) => {
      if (isMainFrame === false || okPopup(url)) return;
      e.preventDefault();
      if (/^https:\/\//.test(url)) void shell.openExternal(url);
    };
    child.webContents.on('will-navigate', guard);
    child.webContents.on('will-redirect', guard);
    child.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!ownUrl(url)) { e.preventDefault(); if (/^https?:\/\//.test(url)) void shell.openExternal(url); }
  });
  // Same rule for redirects: a link to one of our pages that redirects somewhere else (the download links go on to
  // files.yapper.website) must not land another site in this window, which carries the desktop bridge.
  win.webContents.on('will-redirect', (e, url, _inPlace, isMainFrame) => {
    if (isMainFrame === false || ownUrl(url)) return;
    e.preventDefault();
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
  });

  // Closing the window keeps Yapper in the tray (calls keep running), like Discord. Quit from the tray, or turn
  // "Close to tray" off in Settings -> Desktop app. The first time, a small notice says where it went.
  win.on('close', (e) => {
    if (quitting) return;
    if (!settings.closeToTray) { quitting = true; app.quit(); return; }
    e.preventDefault();
    win.hide();
    if (!settings.trayNoticeShown && Notification.isSupported()) {
      saveSettings({ trayNoticeShown: true });
      showNote({ title: 'Yapin’ is still running', body: 'It’s in the tray, so calls and notifications keep working. Right-click the tray icon to quit, or change this in Settings > Desktop app.', icon: ICON, silent: true }, () => show());
    }
  });
  win.on('closed', () => { win = null; restKey = null; restPending = false; restWanted = false; overlay.stop(); });
}

/**
 * 1.2.6: what each process holds, as plain text on the clipboard (Ctrl+Alt+Shift+M in the window). Windows' privateBytes
 * is what Task Manager's "Memory" column shows; the working set includes shared pages. Nothing leaves the computer.
 */
async function copyMemoryReport() {
  const mb = (kb) => (typeof kb === 'number' ? `${Math.round(kb / 1024)} MB` : '-');
  const lines = [`Yapin' ${app.getVersion()} (Electron ${process.versions.electron}, Chromium ${process.versions.chrome}) on ${process.platform} ${process.getSystemVersion?.() ?? ''}`,
    `up ${Math.round(process.uptime() / 60)} min, window ${win && !win.isDestroyed() ? (win.isVisible() ? (win.isMinimized() ? 'minimised' : 'shown') : 'in the tray') : 'none'}, settings lean=${settings.lean === true} hwAccel=${HW_AT_START} fast=${FAST_AT_START} activity=${settings.activity === true}`];
  let priv = 0, ws = 0;
  // CPU counts from the previous getAppMetrics call: read twice, 2 s apart, so it isn't 0 on the first try.
  app.getAppMetrics();
  await new Promise((r) => setTimeout(r, 2000));
  for (const m of app.getAppMetrics()) {
    priv += m.memory?.privateBytes ?? 0;
    ws += m.memory?.workingSetSize ?? 0;
    lines.push(`${(m.type + (m.serviceName ? ` (${m.serviceName})` : m.name ? ` (${m.name})` : '')).padEnd(44)} private ${mb(m.memory?.privateBytes).padStart(7)}  working set ${mb(m.memory?.workingSetSize).padStart(7)}  cpu ${(m.cpu?.percentCPUUsage ?? 0).toFixed(1)}% of a core`);
  }
  lines.push(`total: private ${mb(priv)}, working set ${mb(ws)}`);
  const main = process.memoryUsage();
  lines.push(`main JS heap ${Math.round(main.heapUsed / 1048576)} MB of ${Math.round(main.heapTotal / 1048576)} MB, rss ${Math.round(main.rss / 1048576)} MB`);
  if (win && !win.isDestroyed()) {
    try {
      const page = await win.webContents.executeJavaScript('(() => { const m = performance.memory; return { heap: m ? Math.round(m.usedJSHeapSize / 1048576) : null, dom: document.getElementsByTagName("*").length, imgs: document.images.length }; })()', true);
      lines.push(`page JS heap ${page.heap} MB, DOM ${page.dom} elements, ${page.imgs} images`);
    } catch { /* page busy or gone */ }
  }
  clipboard.writeText(lines.join('\n'));
  showNote({ title: 'Memory report copied', body: 'Paste it where you were asked for it.', icon: ICON, silent: true });
}

/** Start with Windows (and in the tray if asked): one place that sets it, for the tray menu and the site's settings. */
function setLoginItem(openAtLogin, startMinimized) {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  saveSettings({ startMinimized: !!startMinimized });
  app.setLoginItemSettings({ openAtLogin: !!openAtLogin, args: startMinimized ? ['--hidden'] : [] });
}
function openAtLogin() {
  // Windows looks the entry up by path and args: read it back with the args it was saved with, or it said "off"
  // whenever start-minimized was on (and the settings page then saved that off back).
  // 5c46e5d1: also look for the other variant. The entry can carry args that don't match startMinimized (written by
  // an older version, the tray menu, or startMinimized saved while the entry stayed), and then a fresh read of the
  // Desktop app tab showed it off again a second after you turned it on.
  try {
    const mine = settings.startMinimized ? ['--hidden'] : [];
    const other = settings.startMinimized ? [] : ['--hidden'];
    return !!app.getLoginItemSettings({ args: mine }).openAtLogin || !!app.getLoginItemSettings({ args: other }).openAtLogin;
  } catch { return false; }
}

function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Open Yapin’', click: show },
    { type: 'separator' },
    ...(updateReady ? [{ label: `Restart to update (${updateReady})`, click: () => { quitting = true; setImmediate(() => updater().quitAndInstall(true, true)); } }] : []),
    { label: 'Check for updates', click: () => checkUpdates(true) },
    // 1.2.7: the memory report (Ctrl+Alt+Shift+M) from the tray too, for support.
    { label: 'Copy memory report', click: () => { void copyMemoryReport(); } },
    { label: 'Start with Windows', type: 'checkbox', checked: openAtLogin(), visible: process.platform === 'win32',
      click: (item) => setLoginItem(item.checked, settings.startMinimized) },
    { type: 'separator' },
    { label: 'Quit Yapin’', click: () => { quitting = true; app.quit(); } },
  ]);
}
/**
 * The tray icon at every size Windows and Linux ask for. It was one 16 px copy, so at 125-200% display scaling (most
 * laptops) the system blew it up to 20-32 px and it came out blurry next to the other tray icons.
 */
function trayImage() {
  const src = nativeImage.createFromPath(ICON);
  if (src.isEmpty() || process.platform === 'darwin') return src.resize({ width: 16, height: 16 });
  const img = nativeImage.createEmpty();
  for (const f of [1, 1.25, 1.5, 2]) {
    const px = Math.round(16 * f);
    img.addRepresentation({ scaleFactor: f, width: px, height: px, buffer: src.resize({ width: px, height: px, quality: 'best' }).toPNG() });
  }
  return img;
}
function createTray() {
  tray = new Tray(trayImage());
  tray.setToolTip('Yapify');
  tray.setContextMenu(trayMenu());
  tray.on('click', show);
  tray.on('double-click', show);
}

// ---------- Hotkeys that work while a game has focus (push to talk, mute, deafen, clip) ----------
// The page's own key events stop the moment another window has focus, so push to talk was useless in a game.
// A low-level hook (uiohook-napi) sees keys everywhere; it runs only while the site asks for it (in a call with
// a key set) and only looks for the keys the site named. Nothing typed is kept or sent anywhere.
let hook = null;       // the uIOhook module, loaded on first use (null = not available on this computer)
let hookOn = false;
let hotkeys = { ptt: null, mute: null, deafen: null, clip: null }; // DOM codes / combos from the site, or null
const DOM_TO_UIO = { Backquote: 'Backquote', Space: 'Space', CapsLock: 'CapsLock', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', Escape: 'Escape',
  ShiftLeft: 'Shift', ShiftRight: 'ShiftRight', ControlLeft: 'Ctrl', ControlRight: 'CtrlRight', AltLeft: 'Alt', AltRight: 'AltRight', MetaLeft: 'Meta', MetaRight: 'MetaRight',
  Semicolon: 'Semicolon', Equal: 'Equal', Comma: 'Comma', Minus: 'Minus', Period: 'Period', Slash: 'Slash', BracketLeft: 'BracketLeft', BracketRight: 'BracketRight', Backslash: 'Backslash', Quote: 'Quote',
  Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  NumpadAdd: 'NumpadAdd', NumpadSubtract: 'NumpadSubtract', NumpadMultiply: 'NumpadMultiply', NumpadDivide: 'NumpadDivide', NumpadDecimal: 'NumpadDecimal', NumpadEnter: 'NumpadEnter', NumLock: 'NumLock', ScrollLock: 'ScrollLock' };
/** A DOM KeyboardEvent.code ("KeyA", "Digit1", "F5", "Backquote") as a uiohook keycode, or null. */
function uioCode(code) {
  if (!hook || typeof code !== 'string') return null;
  const K = hook.UiohookKey;
  let name = DOM_TO_UIO[code];
  if (!name) {
    if (/^Key[A-Z]$/.test(code)) name = code.slice(3);
    else if (/^Digit\d$/.test(code)) name = code.slice(5);
    else if (/^Numpad\d$/.test(code) || /^F\d{1,2}$/.test(code)) name = code;
  }
  const v = name ? K[name] : undefined;
  return typeof v === 'number' ? v : null;
}
/** "Mouse3" / "Mouse4" (the side buttons, as the page numbers them) as uiohook's button number. */
function uioMouse(code) {
  const m = /^Mouse(\d)$/.exec(String(code));
  if (!m) return null;
  return [1, 3, 2, 4, 5][Number(m[1])] ?? null; // DOM: 0 left, 1 middle, 2 right, 3 back, 4 forward. uiohook: 1 left, 2 right, 3 middle, 4, 5.
}
/** "Mod+Shift+M" as { ctrl, alt, shift, key: uiohook keycode }, or null. */
function uioCombo(combo) {
  if (!hook || typeof combo !== 'string' || !combo) return null;
  const parts = combo.split('+');
  const key = parts.pop();
  const K = hook.UiohookKey;
  let code = null;
  if (/^[A-Z0-9]$/.test(key)) code = K[key];
  else if (key === 'Space') code = K.Space;
  else if (key === '/') code = K.Slash;
  else if (key === 'Plus') code = K.Equal;
  else if (/^F\d{1,2}$/.test(key) || /^Arrow/.test(key) || ['Escape', 'Enter', 'Tab', 'Backspace', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete'].includes(key)) code = K[key];
  if (typeof code !== 'number') return null;
  return { ctrl: parts.includes('Mod'), alt: parts.includes('Alt'), shift: parts.includes('Shift'), key: code };
}
function comboHit(e, c) {
  return !!c && e.keycode === c.key && (e.ctrlKey || e.metaKey) === c.ctrl && e.altKey === c.alt && e.shiftKey === c.shift;
}
let want = { pttKey: null, pttMouse: null, mute: null, deafen: null, clip: null };
function loadHook() {
  if (hook !== null) return hook;
  try {
    // Wayland has no global key events for apps; the page keeps its in-window keys there.
    if (process.platform === 'linux' && process.env.XDG_SESSION_TYPE === 'wayland') throw new Error('wayland');
    const m = require('uiohook-napi');
    hook = { UiohookKey: m.UiohookKey, io: m.uIOhook };
    const io = hook.io;
    const send = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };
    // The page handles its own keys while it has focus (it knows when a letter is being typed into a box); the hook
    // only steps in for other windows (a game). A key let go after switching windows is still seen by one side.
    const away = () => !(win && !win.isDestroyed() && win.isFocused());
    io.on('keydown', (e) => {
      if (!away()) return;
      if (want.pttKey !== null && e.keycode === want.pttKey) send('yapper:ptt', true);
      if (comboHit(e, want.mute)) send('yapper:hotkey', 'toggleMute');
      else if (comboHit(e, want.deafen)) send('yapper:hotkey', 'toggleDeafen');
      else if (comboHit(e, want.clip)) send('yapper:hotkey', 'clip');
    });
    io.on('keyup', (e) => { if (away() && want.pttKey !== null && e.keycode === want.pttKey) send('yapper:ptt', false); });
    io.on('mousedown', (e) => { if (away() && want.pttMouse !== null && e.button === want.pttMouse) send('yapper:ptt', true); });
    io.on('mouseup', (e) => { if (away() && want.pttMouse !== null && e.button === want.pttMouse) send('yapper:ptt', false); });
  } catch (err) {
    console.warn('global hotkeys off:', err?.message ?? err);
    hook = false;
  }
  return hook;
}
/**
 * The site says which keys matter right now (null for none). Answers { ptt, keys }: whether the push to talk key is
 * really hooked (a key the hook has no code for, like a media key, isn't) and whether the mute / deafen ones are.
 */
const OFF = { ptt: false, keys: false };
function setHotkeys(h) {
  hotkeys = { ptt: typeof h?.ptt === 'string' ? h.ptt : null, mute: typeof h?.mute === 'string' ? h.mute : null, deafen: typeof h?.deafen === 'string' ? h.deafen : null, clip: typeof h?.clip === 'string' ? h.clip : null };
  const any = hotkeys.ptt || hotkeys.mute || hotkeys.deafen || hotkeys.clip;
  if (!any) { stopHook(); return OFF; }
  if (!loadHook()) return OFF;
  want = { pttKey: hotkeys.ptt ? uioCode(hotkeys.ptt) : null, pttMouse: hotkeys.ptt ? uioMouse(hotkeys.ptt) : null, mute: uioCombo(hotkeys.mute), deafen: uioCombo(hotkeys.deafen), clip: uioCombo(hotkeys.clip) };
  const ptt = want.pttKey !== null || want.pttMouse !== null;
  const keys = !!(want.mute || want.deafen || want.clip);
  if (!ptt && !keys) { stopHook(); return OFF; }
  if (!hookOn) {
    try { hook.io.start(); hookOn = true; } catch (err) { console.warn('global hotkeys failed to start:', err?.message ?? err); return OFF; }
  }
  return { ptt, keys };
}
function stopHook() {
  if (!hookOn || !hook) return;
  try { hook.io.stop(); } catch { /* already stopped */ }
  hookOn = false;
}
/** The red dot on the taskbar icon while there's something unread (Windows overlay icon, 16 x 16). */
let dotImage = null;
function unreadDot() {
  if (dotImage) return dotImage;
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Soft edge: full inside, fading over the last pixel. Premultiplied BGRA.
      const a = Math.max(0, Math.min(1, c + 0.5 - Math.hypot(x - c, y - c)));
      const i = (y * size + x) * 4;
      buf[i] = Math.round(0x43 * a); buf[i + 1] = Math.round(0x3f * a); buf[i + 2] = Math.round(0xf2 * a); buf[i + 3] = Math.round(255 * a);
    }
  }
  dotImage = nativeImage.createFromBitmap(buf, { width: size, height: size });
  return dotImage;
}

// Screen picker helpers. A pick is good for one getDisplayMedia call within 30 s.
const WAYLAND = process.platform === 'linux' && process.env.XDG_SESSION_TYPE === 'wayland';
const SOURCE_ID = /^(screen|window):[\w:-]{1,64}$/;
const PICK_TTL = 30_000;
let pendingPick = null;

/** True for an https page on one of our own hosts. Everything that trusts a page (navigation, IPC, permissions)
 *  goes through this, so a plain-http copy of the site (someone on the network answering before the redirect to
 *  https) never gets the desktop bridge. */
function ownUrl(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && ALLOWED.has(u.hostname); } catch { return false; }
}
/** Only the Yapper site itself may list or pick screens. */
function fromYapper(e) {
  return ownUrl(e.senderFrame?.url ?? '');
}
function takePick(req) {
  const p = pendingPick;
  pendingPick = null;
  if (!p || Date.now() - p.at > PICK_TTL) return null;
  if (req?.frame && !ownUrl(req.frame.url)) return null;
  return p.id;
}
/** "window:1234:0" -> "window:1234", so our own window matches whatever suffix the capturer uses. */
function windowKey(id) {
  return String(id).split(':').slice(0, 2).join(':');
}
function ownWindowKey() {
  try { return win && typeof win.getMediaSourceId === 'function' ? windowKey(win.getMediaSourceId()) : ''; } catch { return ''; }
}

if (PRIMARY) app.setAsDefaultProtocolClient('yapper');
app.on('second-instance', (_e, argv) => {
  const link = argv.find((a) => a.startsWith('yapper://'));
  if (link) openDeepLink(link); // shows the window too (a new one opens straight on the link)
  else show();
});
app.on('open-url', (e, url) => { e.preventDefault(); openDeepLink(url); });
// Started with Windows, the graphics driver isn't always ready yet: the GPU process dies, Chromium brings up a
// new one, but the page keeps painting into the old one and the window stays black until a restart. Reload it
// once the new GPU process is up (at most 3 times, and only in the first 3 minutes: later on a reload would
// drop a call, and Chromium's own recovery usually copes once the driver is up).
let gpuReloads = 0;
app.on('child-process-gone', (_e, d) => {
  if (d.type !== 'GPU' || d.reason === 'clean-exit' || gpuReloads >= 3 || process.uptime() > 180) return;
  gpuReloads++;
  setTimeout(() => { if (win && !win.isDestroyed() && !errorPage) win.webContents.reload(); }, 1500);
});

/*
 * Linux: Chromium's sandbox. From the build after 1.2.4 the desktop entry no longer passes --no-sandbox (package.json
 * linux.executableArgs []). The AppImage's launcher still adds it when the kernel won't give it user namespaces
 * (its `unshare -Ur true` check fails, e.g. Ubuntu 24.04's AppArmor default), because Chromium can't start
 * sandboxed there at all (the setuid helper can't work from an AppImage mount). Say so once, with the fix.
 */
function sandboxNotice() {
  if (process.platform !== 'linux' || !app.commandLine.hasSwitch('no-sandbox') || settings.sandboxNoticeSeen) return;
  saveSettings({ sandboxNoticeSeen: true });
  void dialog.showMessageBox({
    type: 'warning',
    title: 'Yapin\u2019 is running without its sandbox',
    message: 'Your system blocked the sandbox Yapin\u2019 normally runs in, so it started without it.',
    detail: 'The app works, but a bug in a web page could do more harm. To turn the sandbox on, allow user namespaces '
      + '(on Ubuntu 24.04: sudo sysctl kernel.apparmor_restrict_unprivileged_userns=0, or add an AppArmor profile '
      + 'for the AppImage), then restart Yapin\u2019.',
    buttons: ['OK'],
  }).catch(() => undefined);
}

app.whenReady().then(() => {
  if (!PRIMARY) return; // the other copy has it (see requestSingleInstanceLock)
  setTimeout(sandboxNotice, 5000);
  // So the site knows it's inside the desktop app (lib/desktop.ts can check navigator.userAgent).
  app.userAgentFallback = `${app.userAgentFallback} YapperDesktop/${app.getVersion()}`;
  if (process.platform === 'win32') app.setAppUserModelId('gg.yapify.app');

  const ses = session.defaultSession;
  if (FAST_AT_START) for (const url of PRECONNECT) { try { ses.preconnect({ url, numSockets: url === SITE ? 2 : 1 }); } catch { /* older Electron */ } }
  // d154b73b / 9d3c6e64: bot pictures from nekos.best (and other sites behind Cloudflare's bot check) showed on the
  // website and the phone but not here. Our user agent says "Electron/…" plus the app's name, which those checks read
  // as a bot, so the picture got a challenge page instead and the embed hid it. Pictures from other sites now go
  // with the plain Chrome user agent (it also stops telling every image host which app you use). Our own site keeps
  // the full one (lib/desktop.ts looks for YapperDesktop).
  const PLAIN_UA = app.userAgentFallback.replace(/\s+(Electron|yapper-desktop|Yapper|YapperDesktop)\/\S+/gi, '');
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://*/*'] }, (details, cb) => {
    if (details.resourceType !== 'image' || ownUrl(details.url)) return cb({});
    cb({ requestHeaders: { ...details.requestHeaders, 'User-Agent': PLAIN_UA } });
  });
  // Everything Yapper's own pages may ask for; nothing else, and nothing at all for other origins.
  const OWN_PERMISSIONS = ['media', 'notifications', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'];
  // Mic, camera and notifications: yes for Yapper, no for anything else.
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    // Fullscreen from an embed on our own page (the YouTube player's fullscreen button): the request comes from
    // youtube.com, but it's our window that goes fullscreen. Only for that one permission.
    if (permission === 'fullscreen' && ownUrl(wc.getURL())) return cb(true);
    cb(ownUrl(details.requestingUrl || wc.getURL()) && OWN_PERMISSIONS.includes(permission));
  });
  ses.setPermissionCheckHandler((wc, permission, origin, details) => {
    // Same exception as above: the check for the YouTube player's fullscreen comes from youtube-nocookie.com, and
    // saying no here left Watch Together's fullscreen button dead. Only when our page is the one embedding it.
    if (permission === 'fullscreen' && ownUrl(details?.embeddingOrigin || wc?.getURL?.() || '')) return true;
    return ownUrl(origin) && OWN_PERMISSIONS.includes(permission);
  });
  // Screen sharing: the site shows our own picker (window.yapperDesktop.screenSources), sends the pick
  // (yapper:screen-pick), then calls getDisplayMedia, which lands here. useSystemPicker stays off so ours always wins.
  // No fresh pick: nothing is shared (before Nov 9 it was the whole first screen, with no question asked). Linux
  // Wayland is the exception: there the site has no picker and getSources itself opens the system's share dialog,
  // so the person still chooses.
  ses.setDisplayMediaRequestHandler(async (req, cb) => {
    try {
      if (!ownUrl(req?.frame?.url ?? '')) return cb({});
      const picked = takePick(req);
      if (!picked && !WAYLAND) return cb({});
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } });
      const chosen = picked && sources.find((s) => s.id === picked);
      if (chosen) {
        // System sound only works for whole screens on Windows; a single app goes without (like Discord).
        // Only when the page asked for sound: the site retries without it when Windows can't capture system sound.
        const loopback = chosen.id.startsWith('screen:') && process.platform === 'win32' && req?.audioRequested !== false;
        return cb(loopback ? { video: chosen, audio: 'loopback' } : { video: chosen });
      }
      if (picked) return cb({}); // that window closed since: don't swap in something else
      // Wayland: what the system dialog returned (one source).
      const screen = sources.find((s) => s.id.startsWith('screen')) ?? sources[0];
      if (!screen) return cb({});
      cb(req?.audioRequested === false ? { video: screen } : { video: screen, audio: 'loopback' });
    } catch { cb({}); }
  }, { useSystemPicker: false });

  setFrameTheme(settings.frameTheme); // before the window opens, so a normal title bar never flashes white
  // A link that started the app (Windows / Linux: in the arguments; Mac: an open-url that came before ready).
  const startLink = deepLinkUrl(process.argv.find((a) => a.startsWith('yapper://'))) || pendingLink;
  pendingLink = null;
  createWindow(startLink || undefined);
  createTray();
  Menu.setApplicationMenu(null);

  // Only the Yapper site itself may use the bridge: a page the window ended up on must not set badges or make notifications.
  // The preload draws the little red number (it has a canvas, this process doesn't) and sends it along as a PNG.
  ipcMain.on('yapper:badge', (e, count, png) => {
    if (!fromYapper(e) || typeof count !== 'number') return;
    // Windows only ever cleared the overlay (it was never set), so the taskbar showed no sign of unread messages.
    if (process.platform === 'darwin') app.dock?.setBadge(count > 0 ? String(count) : '');
    else if (process.platform === 'win32') {
      if (win) {
        // 1.1.0: the number the preload drew; an older preload sends none, then the plain red dot.
        const img = count > 0 && typeof png === 'string' && png.startsWith('data:image/png;base64,') && png.length < 20000 ? nativeImage.createFromDataURL(png) : null;
        win.setOverlayIcon(count > 0 ? (img && !img.isEmpty() ? img : unreadDot()) : null, count > 0 ? `${count} unread` : '');
      }
    } else { try { app.setBadgeCount(count > 0 ? count : 0); } catch { /* desktop without launcher badges */ } }
    if (win && count > 0 && !win.isFocused()) win.flashFrame(true);
  });
  ipcMain.on('yapper:version', (e) => { e.returnValue = app.getVersion(); });
  // 1.2.4, flag desktop_fast (speed 17): the page drew this account's saved last messages from its HTML (html.yp-pre,
  // flag perf_prepaint): the splash goes now instead of at dom-ready, which waits for the whole page to be parsed.
  ipcMain.on('yapper:prepainted', (e) => {
    if (!FAST_AT_START || !fromYapper(e) || !win || win.isDestroyed() || e.sender !== win.webContents) return;
    dropSplashAfterPaint();
  });
  // Is the site's strip the title bar this run? Asked once by the preload, so the page knows before it paints.
  ipcMain.on('yapper:titlebar', (e) => { e.returnValue = CUSTOM_TITLEBAR; });
  // The page's strip colour (theme, tints), sent whenever it changes. With our bar the Windows / Linux buttons sit on
  // the same colour (Mac draws its own); every frame, the normal one too, goes dark or light with it (1.2.2).
  ipcMain.on('yapper:titlebar-colors', (e, c) => {
    if (!fromYapper(e) || !win || win.isDestroyed()) return;
    const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
    const color = hex(c?.color), symbolColor = hex(c?.symbolColor);
    if (!color || !symbolColor) return;
    const n = parseInt(color.slice(1), 16);
    const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    setFrameTheme(lum < 0.5 ? 'dark' : 'light');
    if (!CUSTOM_TITLEBAR || process.platform === 'darwin') return;
    try { win.setTitleBarOverlay({ color, symbolColor, height: TITLEBAR_H }); } catch { /* older Electron / no overlay */ }
  });
  ipcMain.handle('yapper:settings-get', (e) => {
    if (!fromYapper(e)) return null;
    const { trayNoticeShown: _n, ...rest } = settings;
    return { ...rest, openAtLogin: openAtLogin(), platform: process.platform, hwAccelNow: HW_AT_START, nativeFrameNow: !CUSTOM_TITLEBAR };
  });
  ipcMain.handle('yapper:settings-set', (e, p) => {
    if (!fromYapper(e) || !p || typeof p !== 'object') return false;
    const patch = {};
    for (const k of ['closeToTray', 'hwAccel', 'activity', 'nativeFrame', 'fastStart', 'polish', 'lean']) if (typeof p[k] === 'boolean') patch[k] = p[k];
    if ('activity' in patch) patch.activityChosen = true;
    if (Array.isArray(p.customGames)) {
      patch.customGames = p.customGames
        .filter((g) => g && typeof g.proc === 'string' && typeof g.name === 'string')
        .map((g) => ({ proc: g.proc.toLowerCase().slice(0, 80), name: g.name.slice(0, 60) }))
        .slice(0, 50);
    }
    saveSettings(patch);
    if ('polish' in patch || 'lean' in patch) applyRest();
    if ('lean' in patch) sendWinState();
    if (typeof p.openAtLogin === 'boolean' || typeof p.startMinimized === 'boolean') {
      // Start with Windows off clears Start in the tray too (fff7a0a2): kept on, both lit up again next time.
      setLoginItem(typeof p.openAtLogin === 'boolean' ? p.openAtLogin : openAtLogin(),
        typeof p.startMinimized === 'boolean' ? p.startMinimized : p.openAtLogin === false ? false : settings.startMinimized);
      tray?.setContextMenu(trayMenu());
    }
    if ('activity' in patch || 'customGames' in patch) { misses = 0; pollGames().catch(() => undefined); }
    return true;
  });
  // Global hotkeys (push to talk, mute, deafen): the page says which keys, we say whether the hook runs.
  ipcMain.handle('yapper:hotkeys', (e, h) => (fromYapper(e) ? setHotkeys(h) : false));
  // 1.2.5, flag desktop_overlay: the people in your call and how to show them, or null (no call / overlay off).
  // Only the main window's own page may drive it. Answers { ok, hotkey }: whether the show/hide key got registered.
  // 1.2.6, flag desktop_lean: the page is in a call (or out of it). Hidden, it then runs at full speed (push to talk,
  // voice timers), like every window did before.
  ipcMain.on('yapper:busy', (e, busy) => {
    if (!fromYapper(e) || !win || win.isDestroyed() || e.sender !== win.webContents) return;
    pageBusy = busy === true;
    applyThrottling();
  });
  ipcMain.handle('yapper:overlay', (e, p) => {
    if (!fromYapper(e) || !win || win.isDestroyed() || e.sender !== win.webContents) return { ok: false, hotkey: false };
    return overlay.update(p ?? null);
  });
  // Running programs with a window, for "Add a game" in Settings -> Desktop app.
  ipcMain.handle('yapper:programs', async (e) => {
    if (!fromYapper(e)) return [];
    const procs = await listProcesses();
    const known = new Set([...GAMES, ...TOOLS].map(([k]) => k));
    return [...procs.entries()]
      .filter(([, p]) => p.windowed !== false && !HELPER.test(p.name) && !known.has(p.name) && !/^(explorer|yapper|yapin|electron|svchost|dwm|csrss)/.test(p.name))
      .map(([name, p]) => ({ proc: name, title: String(p.title || '').slice(0, 80) }))
      .slice(0, 80);
  });
  // How long the computer has been idle (no mouse or keyboard anywhere, not only in Yapin'): every 15 s, so the
  // page doesn't show Idle while you're in a game with Yapin' in the tray.
  setInterval(() => { if (win && !win.isDestroyed()) win.webContents.send('yapper:idle', powerMonitor.getSystemIdleTime()); }, 15_000);
  ipcMain.on('yapper:notify', (e, n) => {
    if (!fromYapper(e)) return;
    if (!Notification.isSupported() || (win && win.isFocused())) return;
    const url = n?.url ? siteUrl(n.url) : null;
    showNote({ title: String(n?.title ?? 'Yapin’').slice(0, 80), body: String(n?.body ?? '').slice(0, 180), icon: ICON, silent: true }, () => { show(); if (url) loadSite(url); });
  });
  // The site's own pop-ups (lib/desktop.ts) open the chat on click, but window.focus() in the page can't bring a
  // hidden or background window forward, so clicking one showed nothing. The page asks for this instead.
  ipcMain.on('yapper:focus', (e) => { if (fromYapper(e)) show(); });

  // The screen picker's list: screens and app windows with small live thumbnails (not our own window).
  ipcMain.handle('yapper:screen-sources', async (e) => {
    if (!fromYapper(e)) return [];
    const own = ownWindowKey();
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 }, fetchWindowIcon: true });
    return sources
      .filter((s) => !(own && s.id.startsWith('window:') && windowKey(s.id) === own))
      .map((s) => ({
        id: s.id,
        name: String(s.name || '').slice(0, 120),
        kind: s.id.startsWith('screen:') ? 'screen' : 'window',
        // JPEG keeps the list small; it's refreshed every few seconds while the picker is open.
        thumb: s.thumbnail && !s.thumbnail.isEmpty() ? `data:image/jpeg;base64,${s.thumbnail.toJPEG(70).toString('base64')}` : null,
        icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.resize({ width: 32, height: 32 }).toDataURL() : null,
      }));
  });
  ipcMain.handle('yapper:screen-pick', (e, id) => {
    if (!fromYapper(e) || typeof id !== 'string' || !SOURCE_ID.test(id)) { pendingPick = null; return false; }
    pendingPick = { id, at: Date.now() };
    return true;
  });

  // Updates: check at start and every 4 hours; installs when you quit, or right away from the site's
  // "Restart to update" bar (people keep the app in the tray and rarely quit, so updates sat waiting).
  ipcMain.on('yapper:update-ask', (e) => { if (fromYapper(e) && updateReady) e.sender.send('yapper:update-ready', updateReady); });
  ipcMain.handle('yapper:update-install', (e) => {
    if (!fromYapper(e) || !updateReady) return false;
    quitting = true;
    setImmediate(() => updater().quitAndInstall(true, true)); // silent install, then start again
    return true;
  });
  setTimeout(() => checkUpdates(false), 10_000);
  setInterval(() => checkUpdates(false), 4 * 3600_000);
  // A laptop that sleeps every night and wakes for a few hours rarely reached the 4-hour mark (the timer doesn't run
  // while asleep), so updates came days late. Also check a little after waking, at most every 30 minutes.
  powerMonitor.on('resume', () => { if (Date.now() - lastCheckAt > 30 * 60_000) setTimeout(() => checkUpdates(false), 20_000); });
});

// ---------- Updates ----------
let updaterSetUp = false;
let lastCheckAt = 0;
let retryTimer = null;
function setupUpdater() {
  const u = updater();
  if (updaterSetUp) return u;
  updaterSetUp = true;
  u.autoDownload = true;
  u.autoInstallOnAppQuit = true;
  u.on('update-downloaded', (info) => {
    updateReady = String(info?.version || 'new');
    win?.webContents.send('yapper:update-ready', updateReady);
    tray?.setContextMenu(trayMenu()); // "Restart to update" in the tray too
  });
  // A download that broke off (wifi dropped, laptop slept) also waited 4 hours for the next try.
  u.on('error', () => retrySoon());
  return u;
}
let retryDelay = 15 * 60_000; // doubles while it keeps failing (15, 30, 60 min...), back to 15 after a good check
function retrySoon() {
  if (updateReady || retryTimer) return;
  const wait = retryDelay;
  retryDelay = Math.min(retryDelay * 2, 4 * 3600_000);
  retryTimer = setTimeout(() => { retryTimer = null; checkUpdates(false); }, wait);
}
/**
 * Check for a new version (it downloads by itself and installs on quit, or from "Restart to update").
 * - Once one has downloaded there's nothing left to check: every 4-hour check used to fetch it again and pop
 *   "A new update is ready to install" once more, for as long as the app stayed in the tray.
 * - A check or download that failed (offline at launch, the network not back after sleep) tries again in 15 minutes
 *   instead of waiting the full 4 hours.
 * - From the tray (flag desktop_polish): say what it found, it used to do it silently.
 */
function checkUpdates(manual) {
  const say = manual && settings.polish === true
    ? (body) => showNote({ title: 'Yapin’ updates', body, icon: ICON, silent: true })
    : () => undefined;
  if (updateReady) { say(`Version ${updateReady} is ready. Restart Yapin’ from the tray to update.`); return; }
  lastCheckAt = Date.now();
  clearTimeout(retryTimer);
  retryTimer = null;
  let u;
  try { u = setupUpdater(); } catch { return; } // the updater isn't in this build (npm start without it)
  u.checkForUpdatesAndNotify().then((r) => {
    retryDelay = 15 * 60_000;
    if (r?.isUpdateAvailable && r.updateInfo?.version) say(`A newer Yapper shell (${r.updateInfo.version}) exists. The web client is already live; update Yapify to get the shell.`);
    else say(`You're up to date (version ${app.getVersion()}).`);
  }, () => {
    say('Couldn’t check for updates. Check your connection and try again.');
    retrySoon();
  });
}

// "Playing X": every 20 s look at the running processes for a known game (desktop/games.js) and tell
// the page. Only the game's name leaves this machine, and only while it runs.
let lastGame = null;
// When this app first saw it running. Sent along so a page reload doesn't start "Playing for ..." over.
let lastGameSince = null;
// Polls in a row that found no game while one was showing. A failed process list or a loading screen (no window yet)
// reset "playing since" after one empty poll, so the game only counts as closed after two.
let misses = 0;
/**
 * Everything running: Map of program name (lower case, "game.exe" on Windows) -> { name, windowed, title }.
 * Windows: one PowerShell call gives the names and whether each has a visible window (Roblox keeps running in
 * the background after you close it, Spotify sits in the tray: neither is being played). It used to be tasklist
 * plus a second PowerShell for the window check, every 20 s. If PowerShell is blocked, tasklist, as before
 * (windowed unknown = null).
 */
function run(cmd, args, opts) {
  return new Promise((resolve) => execFile(cmd, args, { windowsHide: true, maxBuffer: 8e6, ...opts }, (err, out) => resolve(err ? null : String(out))));
}
/** Windows: just the running program names (tasklist), or null if it failed. windowed is unknown (null). */
async function tasklistNames() {
  const csv = await run('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 10_000 });
  if (csv === null) return null;
  const procs = new Map();
  for (const line of csv.split(/\r?\n/)) {
    const raw = (/^"([^"]+)"/.exec(line) || [])[1];
    if (raw) procs.set(raw.toLowerCase(), { name: raw.toLowerCase(), windowed: null, title: '' });
  }
  return procs;
}
async function listProcesses() {
  const procs = new Map();
  if (process.platform === 'win32') {
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Get-Process | ForEach-Object { "{0}`t{1}`t{2}" -f $_.ProcessName, [int]($_.MainWindowHandle -ne 0), $_.MainWindowTitle }; exit 0'], { timeout: 15_000 });
    if (out !== null) {
      for (const line of out.split(/\r?\n/)) {
        const [name, windowed, ...title] = line.split('\t');
        if (!name) continue;
        const key = `${name.toLowerCase()}.exe`;
        const cur = procs.get(key);
        // Several copies of a program: windowed if any of them has a window.
        // Every window title of the program, one per line (several Java windows: the Minecraft one must still match).
        const t = windowed === '1' ? title.join('\t').trim() : '';
        procs.set(key, { name: key, windowed: windowed === '1' || !!cur?.windowed, title: [cur?.title, t].filter(Boolean).join('\n') });
      }
      return procs;
    }
    const csv = await run('tasklist', ['/FO', 'CSV', '/NH']);
    for (const line of (csv ?? '').split(/\r?\n/)) {
      const raw = (/^"([^"]+)"/.exec(line) || [])[1];
      if (raw) procs.set(raw.toLowerCase(), { name: raw.toLowerCase(), windowed: null, title: '' });
    }
    return procs;
  }
  const out = await run('ps', ['-axo', 'comm=']);
  for (const line of (out ?? '').split(/\r?\n/)) {
    const raw = line.trim().split('/').pop(); // a name, or a full path on macOS
    if (raw) procs.set(raw.toLowerCase(), { name: raw.toLowerCase(), windowed: null, title: '' });
  }
  return procs;
}
// Launchers, installers, updaters and other helpers that keep running without the game or app being open:
// "RobloxPlayerLauncher", "RobloxPlayerInstaller", "SpotifyWidgetProvider" (Windows widgets, always on).
const HELPER = /launch|install|update|crash|helper|service|setup|bootstrap|widget|provider|uninst|webview|handler|tray|agent|server|report/;
/**
 * Does this program name belong to this games.js entry? It used to be a substring search over the whole process
 * list, so any program with a game's name somewhere inside it (a launcher, an updater, an unrelated tool) showed
 * "Playing ..." while the game itself was closed.
 */
function matchGame(proc, key) {
  const base = proc.replace(/\.exe$/, '');
  // On Linux "dolphin" is the KDE file manager (the emulator there is "dolphin-emu", its own entry).
  if (key === 'dolphin.exe' && process.platform === 'linux') return false;
  if (key.endsWith('.exe')) return base === key.slice(0, -4);
  // Linux cuts process names to 15 characters.
  if (process.platform === 'linux' && proc.length === 15 && key.startsWith(proc)) return true;
  return base.startsWith(key) && !HELPER.test(base.slice(key.length));
}
/**
 * Programs that are too generic to trust by name: they only count when one of their windows has a title that
 * matches. javaw.exe runs every Java app (Burp Suite, JDownloader), not just Minecraft.
 */
const NEEDS_TITLE = { 'javaw.exe': /minecraft|lunar client|badlion/i };
let polling = false;
async function pollGames() {
  if (polling) return;
  polling = true;
  try {
    let found = null;
    if (settings.activity !== false) {
      // Your own added games first (exact program name), then games.js in order (first match wins). Only a program
      // with a visible window counts when we can tell. Tools (OBS, VS Code, Blender) are no longer "Playing".
      // Generic programs (NEEDS_TITLE: javaw runs every Java app) also need a matching window title; without window
      // info (PowerShell blocked) they are skipped.
      const list = [...(settings.customGames || []).map((g) => [g.proc, g.name]), ...GAMES];
      // 1.2.6, flag desktop_lean: PowerShell (half a second of CPU and tens of MB of .NET read from disk, every 20 s)
      // only when a known game's program is running at all; tasklist (a few ms) says whether one is.
      let procs = null;
      if (process.platform === 'win32' && settings.lean === true) {
        const quick = await tasklistNames();
        if (quick && ![...quick.keys()].some((n) => list.some(([key]) => matchGame(n, key)))) procs = quick;
      }
      procs ??= await listProcesses();
      const hits = [];
      for (const [key, name] of list) {
        for (const p of procs.values()) {
          if (!matchGame(p.name, key) || p.windowed === false) continue;
          if (NEEDS_TITLE[key] && !(p.windowed && NEEDS_TITLE[key].test(p.title || ''))) continue;
          hits.push(name);
        }
      }
      found = hits[0] ?? null;
    }
    if (found === lastGame) misses = 0;
    else if (found === null && ++misses < 2) { /* keep showing it for now */ }
    else { misses = 0; lastGame = found; lastGameSince = found ? new Date().toISOString() : null; win?.webContents.send('yapper:activity', found, lastGameSince); }
  } finally {
    polling = false;
  }
}
ipcMain.on('yapper:activity:ask', (e) => { if (fromYapper(e)) e.sender.send('yapper:activity', lastGame, lastGameSince); });
if (PRIMARY) {
  setInterval(() => { pollGames().catch(() => undefined); }, 20_000);
  setTimeout(() => { pollGames().catch(() => undefined); }, 3000);
}

app.on('before-quit', () => { quitting = true; stopHook(); overlay.stop(); });
// Quitting must really end the app. If something holds it up (a call still closing, a stuck update check),
// it sat in the background with no window, holding the one-copy lock so Yapper wouldn't open again.
app.on('will-quit', () => { setTimeout(() => app.exit(0), 8_000).unref?.(); });
app.on('window-all-closed', () => { /* stays in the tray */ });
app.on('activate', () => { if (!PRIMARY) return; if (win) show(); else createWindow(); });

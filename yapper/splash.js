// 1.2.x: a calm launch. The window opens at once on a dark splash (the Yapin' logo, breathing gently) drawn from a
// page built in here, so there's no white or empty frame while the site loads over the network. Once the site has
// painted, the splash fades out over it (the site's own start-up screen looks the same, so it reads as one screen).
// The window itself fades in where the OS can do it (Windows, Mac). Less motion in the OS settings: no fades or pulse.
const { WebContentsView, systemPreferences } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

/** The start-up screen's colour (.auth-wrap in app/globals.css), so window, splash and site meet without a flash. */
const BG = '#100f11';
const FADE_MS = 320;

let logo = '';
/** The Yapin' mark (a copy of public/icon.svg) as a data URL, for pages that can't load files. */
function logoUrl() {
  if (logo) return logo;
  try { logo = `data:image/svg+xml;base64,${fs.readFileSync(path.join(__dirname, 'build', 'logo.svg')).toString('base64')}`; } catch { logo = ''; }
  return logo;
}

function lessMotion() {
  try { return !!systemPreferences.getAnimationSettings?.().prefersReducedMotion; } catch { return false; }
}

function splashHtml() {
  const img = logoUrl();
  return `<!doctype html><html><head><meta charset="utf-8"><title>Yapin’</title><style>
html,body{margin:0;height:100%;background:transparent;overflow:hidden;user-select:none;cursor:default}
.s{position:fixed;inset:0;background:${BG};color:#ececf1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
font:800 20px/1.2 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:-.02em;transition:opacity ${FADE_MS}ms cubic-bezier(.22,1,.36,1)}
.s img{width:56px;height:56px;animation:b 2.6s ease-in-out infinite}
.bar{width:168px;height:3px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;position:relative}
.bar::after{content:'';position:absolute;top:0;bottom:0;width:40%;border-radius:99px;background:#fc6a39;animation:w 1.4s ease-in-out infinite}
@keyframes b{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.06);opacity:1}}
@keyframes w{from{left:-40%}to{left:100%}}
html.out .s{opacity:0}html.out .s>*{transform:scale(1.04);transition:transform ${FADE_MS}ms cubic-bezier(.22,1,.36,1)}
@media (prefers-reduced-motion:reduce){.s img,.bar::after{animation:none}.s{transition:none}}
</style></head><body><div class="s">${img ? `<img src="${img}" alt="">` : ''}<div>Yapin’</div><div class="bar"></div></div></body></html>`;
}

/**
 * Lays the splash over the window's own page until `drop()` is called. Returns null where the Electron build can't
 * stack views (the window then just opens on its dark background, as before).
 */
function attachSplash(win, onReady) {
  if (!WebContentsView || !win.contentView) return null;
  let view;
  try {
    view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true } });
    // See-through behind its own page, so the fade-out shows the site underneath.
    view.setBackgroundColor('#00000000');
  } catch { return null; }
  const wc = view.webContents;
  // Nothing on it is a link, but never let it go anywhere or open anything.
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  const fit = () => {
    if (win.isDestroyed()) return;
    const [width, height] = win.getContentSize();
    view.setBounds({ x: 0, y: 0, width, height });
  };
  fit();
  win.on('resize', fit);
  win.contentView.addChildView(view);
  wc.once('did-finish-load', () => onReady?.());
  wc.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml())}`).catch(() => onReady?.());

  let gone = false;
  const remove = () => {
    if (gone) return;
    gone = true;
    try { win.removeListener('resize', fit); } catch { /* window closed */ }
    try { if (!win.isDestroyed()) win.contentView.removeChildView(view); } catch { /* already gone */ }
    try { if (!wc.isDestroyed()) wc.close(); } catch { /* already gone */ }
    // The splash had the keyboard; hand it to the app.
    try { if (!win.isDestroyed() && win.isFocused()) win.webContents.focus(); } catch { /* closed */ }
  };
  win.once('closed', remove);
  let dropping = false;
  return {
    /** Fade out over the page that's loaded now (the site, or the error screen), then go away. */
    drop() {
      if (dropping || gone) return;
      dropping = true;
      if (lessMotion() || wc.isDestroyed()) { remove(); return; }
      wc.executeJavaScript('document.documentElement.classList.add("out")').catch(() => undefined);
      setTimeout(remove, FADE_MS + 40);
    },
    remove,
  };
}

/** Shows the window, fading it in on Windows and Mac (Linux can't set a window's opacity, so it just appears). */
function revealWindow(win) {
  if (!win || win.isDestroyed() || win.isVisible()) return;
  const fade = (process.platform === 'win32' || process.platform === 'darwin') && !lessMotion();
  if (!fade) { win.show(); return; }
  win.setOpacity(0);
  win.show();
  const start = Date.now();
  const done = () => { clearInterval(t); try { if (!win.isDestroyed()) win.setOpacity(1); } catch { /* closed */ } };
  const t = setInterval(() => {
    if (win.isDestroyed()) { clearInterval(t); return; }
    const k = Math.min(1, (Date.now() - start) / 180);
    win.setOpacity(1 - (1 - k) ** 3);
    if (k >= 1) done();
  }, 16);
  // Never left see-through, whatever happens to the timer.
  setTimeout(done, 400);
}

module.exports = { BG, attachSplash, revealWindow, logoUrl };

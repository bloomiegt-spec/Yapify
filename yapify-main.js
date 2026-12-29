'use strict';
const { app, ipcMain, shell, net, session } = require('electron');
const path = require('path');
const { createCore, YAPIFY_VERSION } = require('./yapify-core');

const HOSTS = ['yapper.website', 'www.yapper.website', 'yapin.gg', 'www.yapin.gg'];
const isSite = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.hostname); } catch (_) { return false; } };
const trusted = (event) => isSite(event.senderFrame ? event.senderFrame.url : event.sender.getURL());

exports.start = function start(yapperVersion) {
  const fs = require('fs');
  let root = app.isPackaged ? (process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath)) : path.join(__dirname, '..', '..');
  if (process.platform === 'darwin') root = app.getPath('userData');
  const seedDir = [path.join(process.resourcesPath || '', 'seed'), __dirname].find((d) => fs.existsSync(path.join(d, 'plugins')));
  if (seedDir && (process.platform === 'darwin' || process.env.PORTABLE_EXECUTABLE_DIR)) {
    const stamp = path.join(root, '.yapify-seeded');
    let seen = ''; try { seen = fs.readFileSync(stamp, 'utf8'); } catch (_) { seen = ''; }
    for (const kind of ['plugins', 'themes']) {
      const src = path.join(seedDir, kind); if (!fs.existsSync(src)) continue;
      fs.mkdirSync(path.join(root, kind), { recursive: true });
      for (const f of fs.readdirSync(src)) { const to = path.join(root, kind, f); if (seen !== YAPIFY_VERSION || !fs.existsSync(to)) { try { fs.copyFileSync(path.join(src, f), to); } catch (_) { continue; } } }
    }
    const cfg = path.join(seedDir, 'config.json');
    if (fs.existsSync(cfg) && !fs.existsSync(path.join(root, 'config.json'))) { try { fs.copyFileSync(cfg, path.join(root, 'config.json')); } catch (_) { seen = ''; } }
    try { fs.writeFileSync(stamp, YAPIFY_VERSION); } catch (_) { seen = ''; }
  }
  const configDir = fs.existsSync(path.join(root, 'config.json')) ? root : __dirname;
  const core = createCore({ root, dataDir: app.getPath('userData'), assetsDir: path.join(__dirname, 'assets'), rendererFile: path.join(__dirname, 'src', 'renderer.js'), yapperVersion });

  require('./yapify-update').register({ ipcMain, trusted, configDir, version: YAPIFY_VERSION });
  require('./yapify-media').register({ ipcMain, trusted });
  require('./yapify-presence').register({ ipcMain, trusted, configDir });
  require('./yapify-badges').register({ ipcMain, dataDir: app.getPath('userData'), configDir, trusted });

  ipcMain.on('yapify:get-bundle', (event) => {
    try { event.returnValue = trusted(event) ? core.buildBundle() : ''; }
    catch (err) { console.error('[Yapify] bundle failed', err); event.returnValue = ''; }
  });
  ipcMain.handle('yapify:set-enabled', (e, kind, id, on) => { if (trusted(e)) core.setEnabled(String(kind), id, !!on); });
  ipcMain.handle('yapify:open-folder', (e, kind) => { if (trusted(e) && core.DIRS[kind]) return shell.openPath(core.DIRS[kind]); });
  ipcMain.handle('yapify:save-theme', (e, name, css) => (trusted(e) ? core.saveTheme(name, css) : ''));
  ipcMain.handle('yapify:delete-theme', (e, file) => (trusted(e) ? core.deleteTheme(file) : false));
  ipcMain.handle('yapify:set-plugin-setting', (e, id, key, value) => { if (trusted(e)) core.setPluginSetting(String(id), String(key), value); });
  ipcMain.handle('yapify:reload', (e) => { if (trusted(e)) e.sender.reloadIgnoringCache(); });
  ipcMain.handle('yapify:devtools', (e) => { if (trusted(e)) e.sender.toggleDevTools(); });


  app.on('web-contents-created', (_e, wc) => {
    wc.on('before-input-event', (e, i) => {
      if (i.type === 'keyDown' && isSite(wc.getURL()) && (i.key === 'F12' || (i.control && i.shift && String(i.key).toLowerCase() === 'i'))) { wc.toggleDevTools(); e.preventDefault(); }
    });
  });

  app.whenReady().then(() => {
    const file = path.join(__dirname, 'yapify-preload.js');
    const ses = session.defaultSession;
    if (typeof ses.registerPreloadScript === 'function') ses.registerPreloadScript({ type: 'frame', filePath: file });
    else console.error('[Yapify] this Electron has no registerPreloadScript; Yapify is not active');
  });
};

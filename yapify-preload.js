'use strict';
const { contextBridge, ipcRenderer, webFrame } = require('electron');

const HOSTS = ['yapper.website', 'www.yapper.website', 'yapin.gg', 'www.yapin.gg'];
const onSite = location.protocol === 'https:' && HOSTS.includes(location.hostname);
if (onSite && window.top === window) {
  contextBridge.exposeInMainWorld('YapifyNative', {
    setEnabled: (kind, id, on) => ipcRenderer.invoke('yapify:set-enabled', String(kind), String(id), !!on),
    openFolder: (kind) => ipcRenderer.invoke('yapify:open-folder', String(kind)),
    reload: () => ipcRenderer.invoke('yapify:reload'),
    saveTheme: (name, css) => ipcRenderer.invoke('yapify:save-theme', String(name), String(css)),
    deleteTheme: (file) => ipcRenderer.invoke('yapify:delete-theme', String(file)),
    setPluginSetting: (id, key, value) => ipcRenderer.invoke('yapify:set-plugin-setting', String(id), String(key), value),
    checkUpdate: () => ipcRenderer.invoke('yapify:check-update'),
    installUpdate: () => ipcRenderer.invoke('yapify:install-update'),
    openUpdate: () => ipcRenderer.invoke('yapify:open-update'),
    npPost: (r) => ipcRenderer.invoke('yapify:np-post', r),
    npGet: (u) => ipcRenderer.invoke('yapify:np-get', String(u)),
    lyrics: (a, t, al, d) => ipcRenderer.invoke('yapify:lyrics', a, t, al, d),
    mediaStart: () => ipcRenderer.invoke('yapify:media-start'),
    mediaStop: () => ipcRenderer.invoke('yapify:media-stop'),
    mediaNow: (k, lookup) => ipcRenderer.invoke('yapify:media-now', k ? String(k) : '', !!lookup),
    mediaKey: (a) => ipcRenderer.invoke('yapify:media-key', String(a)),
    badgesGet: () => ipcRenderer.invoke('yapify:badges-get'),
    badgesSave: (d) => ipcRenderer.invoke('yapify:badges-save', d),
    badgesDiscard: () => ipcRenderer.invoke('yapify:badges-discard'),
    badgesToken: (t) => ipcRenderer.invoke('yapify:badges-token', String(t)),
    badgesPublish: (d) => ipcRenderer.invoke('yapify:badges-publish', d),
    devtools: () => ipcRenderer.invoke('yapify:devtools'),
  });
  try {
    const bundle = ipcRenderer.sendSync('yapify:get-bundle');
    if (bundle) webFrame.executeJavaScript(bundle).catch((err) => console.error('[Yapify] injection failed', err));
    else console.error('[Yapify] no bundle received');
  } catch (err) {
    console.error('[Yapify] preload failed', err);
  }
}

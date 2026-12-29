// The overlay window's only bridge: it receives the list to draw. It can't send anything back.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlay', {
  onState: (cb) => { ipcRenderer.on('overlay:state', (_e, s) => cb(s)); },
});

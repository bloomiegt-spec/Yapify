'use strict';
const { net } = require('electron');
const { EventEmitter } = require('node:events');

const FEED = 'https://www.yapper.website/download/latest.yml';
const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

class ShellUpdater extends EventEmitter {
  constructor(currentVersion) { super(); this.current = currentVersion; this.autoDownload = false; this.autoInstallOnAppQuit = false; }
  async checkForUpdatesAndNotify() {
    const res = await net.fetch(FEED, { redirect: 'follow' });
    if (!res.ok) throw new Error('feed ' + res.status);
    const m = /^version:\s*['"]?([0-9]+\.[0-9]+\.[0-9]+)/m.exec(await res.text());
    if (!m) throw new Error('feed has no version');
    const available = cmp(m[1], this.current) > 0;
    if (available) this.emit('update-available', { version: m[1] });
    return { isUpdateAvailable: available, updateInfo: { version: m[1] } };
  }
  quitAndInstall() { /* never installs anything */ }
}
module.exports = { ShellUpdater };

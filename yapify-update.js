'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { app, net, shell } = require('electron');

const REPO = /^[\w.-]+\/[\w.-]+$/;
const EXE = 'Yapify.exe';

exports.register = function register({ ipcMain, trusted, configDir, version }) {
  let latest = null;
  const repoName = () => { try { return JSON.parse(fs.readFileSync(path.join(configDir, 'config.json'), 'utf8')).updateRepo || ''; } catch (_) { return ''; } };
  const nums = (v) => String(v).split('.').map((x) => parseInt(x, 10) || 0);
  const isNewer = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

  async function checksum(rel, asset) {
    const file = (rel.assets || []).find((a) => a.name === EXE + '.sha256');
    if (file) {
      try { const r = await net.fetch(file.browser_download_url); const m = /[0-9a-f]{64}/i.exec(await r.text()); if (m) return m[0].toLowerCase(); } catch (_) { return ''; }
    }
    const d = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest || '');
    return d ? d[1].toLowerCase() : '';
  }

  ipcMain.handle('yapify:check-update', async (e) => {
    if (!trusted(e)) return null;
    const repo = repoName();
    if (!REPO.test(repo)) return { configured: false };
    try {
      const res = await net.fetch('https://api.github.com/repos/' + repo + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) return { configured: true, error: 'HTTP ' + res.status };
      const rel = await res.json();
      const tag = String(rel.tag_name || '').replace(/^v/i, '');
      const page = /^https:\/\/github\.com\//.test(rel.html_url || '') ? rel.html_url : '';
      const asset = (rel.assets || []).find((a) => a.name === EXE);
      const sha = asset ? await checksum(rel, asset) : '';
      latest = { repo, version: tag, page, url: asset ? asset.browser_download_url : '', sha };
      return { configured: true, available: isNewer(tag, version) && !!page, version: tag, canInstall: !!(process.env.PORTABLE_EXECUTABLE_FILE && latest.url && sha) };
    } catch (err) { return { configured: true, error: String(err.message || err) }; }
  });

  ipcMain.handle('yapify:open-update', (e) => { if (trusted(e) && latest && latest.page) shell.openExternal(latest.page); });

  ipcMain.handle('yapify:install-update', async (e) => {
    if (!trusted(e) || !latest) return { ok: false, error: 'Check for updates first.' };
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || '';
    if (!exe || !latest.url || !latest.sha) return { ok: false, error: 'This copy cannot update itself.' };
    if (/["%^&|<>]/.test(exe)) return { ok: false, error: 'The exe path has characters the updater cannot handle.' };
    let link; try { link = new URL(latest.url); } catch (_) { return { ok: false, error: 'Bad download link.' }; }
    if (link.protocol !== 'https:' || link.hostname !== 'github.com' || !link.pathname.startsWith('/' + latest.repo + '/releases/download/')) return { ok: false, error: 'The download link is not from your repo.' };
    try {
      const res = await net.fetch(latest.url);
      if (!res.ok) return { ok: false, error: 'Download failed (HTTP ' + res.status + ').' };
      const data = Buffer.from(await res.arrayBuffer());
      if (data.length < 20 * 1024 * 1024 || data.length > 500 * 1024 * 1024) return { ok: false, error: 'The downloaded file is the wrong size.' };
      if (crypto.createHash('sha256').update(data).digest('hex') !== latest.sha) return { ok: false, error: 'The download did not match its checksum, so it was not installed.' };
      const next = path.join(path.dirname(exe), 'Yapify.update.exe');
      fs.writeFileSync(next, data);
      const script = path.join(app.getPath('temp'), 'yapify-update.cmd');
      fs.writeFileSync(script, ['@echo off', 'set n=0', ':again', 'ping 127.0.0.1 -n 2 >nul', 'move /y "' + next + '" "' + exe + '" >nul 2>&1', 'if not errorlevel 1 goto done', 'set /a n+=1', 'if %n% lss 40 goto again', 'exit /b 1', ':done', 'start "" "' + exe + '"', 'del "%~f0"', ''].join('\r\n'));
      spawn('cmd.exe', ['/c', script], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      setTimeout(() => app.quit(), 400);
      return { ok: true };
    } catch (err) { return { ok: false, error: String(err.message || err) }; }
  });
};

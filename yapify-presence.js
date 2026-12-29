'use strict';
const fs = require('fs');
const path = require('path');
const { net } = require('electron');

exports.register = function register({ ipcMain, trusted, configDir }) {
  const cfg = () => { try { return JSON.parse(fs.readFileSync(path.join(configDir, 'config.json'), 'utf8')); } catch (_) { return {}; } };
  const base = () => { const u = String(cfg().presenceUrl || '').replace(/\/+$/, ''); return /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(u) ? u : ''; };
  const headers = () => ({ 'Content-Type': 'application/json', 'User-Agent': 'Yapify', ...(cfg().presenceKey ? { 'X-Yapify-Key': String(cfg().presenceKey) } : {}) });
  const NAME = /^[\w.-]{1,40}$/, cache = new Map();

  ipcMain.handle('yapify:np-post', async (e, rec) => {
    if (!trusted(e) || !base() || !rec) return false;
    const user = String(rec.user || '').toLowerCase(); if (!NAME.test(user)) return false;
    try {
      const r = await net.fetch(base() + '/np', { method: 'POST', headers: headers(), body: JSON.stringify({ user, title: String(rec.title || '').slice(0, 120), artist: String(rec.artist || '').slice(0, 120), until: Number(rec.until) || 0 }) });
      cache.delete(user); return r.ok;
    } catch (_) { return false; }
  });
  ipcMain.handle('yapify:np-get', async (e, user) => {
    if (!trusted(e) || !base()) return null;
    user = String(user || '').toLowerCase(); if (!NAME.test(user)) return null;
    const c = cache.get(user); if (c && Date.now() - c.at < 10000) return c.data;
    try {
      const r = await net.fetch(base() + '/np?u=' + encodeURIComponent(user), { headers: headers() });
      const d = r.ok ? await r.json() : null;
      const data = d && d.title ? { title: String(d.title), artist: String(d.artist || ''), until: Number(d.until) || 0 } : null;
      cache.set(user, { at: Date.now(), data }); return data;
    } catch (_) { return null; }
  });
};

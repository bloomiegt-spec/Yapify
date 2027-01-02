'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const YAPIFY_VERSION = '0.9.30';
const MAX_FILE = 2 * 1024 * 1024;

function readMeta(src, fallback) {
  const meta = { name: fallback, author: '', version: '', description: '', tags: [], icon: '', hotkeys: '' };
  const head = src.slice(0, 3000);
  for (const key of ['name', 'author', 'version', 'description', 'icon', 'hotkeys']) {
    const hit = head.match(new RegExp('@' + key + '[ \\t]+([^\\r\\n]+)'));
    if (hit) meta[key] = hit[1].replace(/\*\/\s*$/, '').trim();
  }
  const tags = head.match(/@tags[ \t]+([^\r\n]+)/);
  if (tags) meta.tags = tags[1].replace(/\*\/\s*$/, '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 4);
  const st = head.match(/@settings[ \t]+(\[[^\r\n]*\])/);
  meta.settings = [];
  if (st) {
    try {
      meta.settings = JSON.parse(st[1]).filter((s) => s && /^[\w-]{1,32}$/.test(s.key) && ['toggle', 'number', 'text', 'select'].includes(s.type)).slice(0, 12);
    } catch (_) { /* bad JSON: no settings */ }
  }
  return meta;
}

function createCore({ root, dataDir, assetsDir, rendererFile, yapperVersion }) {
  const DIRS = { plugins: path.join(root, 'plugins'), themes: path.join(root, 'themes') };
  const SETTINGS_FILE = path.join(dataDir, 'yapify.json');
  const LEGACY_FILE = path.join(dataDir, 'settings.json');

  function readSettings() {
    try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); } catch (_) { /* first run */ }
    try {
      const old = JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf8'));
      if (Array.isArray(old.plugins) || Array.isArray(old.themes)) return { themes: old.themes || [], plugins: old.plugins || [], pluginSettings: old.pluginSettings || {} };
    } catch (_) { /* nothing to migrate */ }
    return {};
  }
  function writeSettings(s) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = SETTINGS_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
    fs.renameSync(tmp, SETTINGS_FILE);
  }
  const AUTO_ON = ['BrowserTabs.js', 'YapifyButtons.js', 'SpotifyNowPlaying.js'];
  function enabledIds() {
    let s = readSettings();
    const seeded = new Set(Array.isArray(s.seeded) ? s.seeded : []);
    const fresh = AUTO_ON.filter((id) => !seeded.has(id));
    if (fresh.length) {
      try { s = { ...s, plugins: [...new Set([...(Array.isArray(s.plugins) ? s.plugins : []), ...fresh])], seeded: [...seeded, ...fresh] }; writeSettings(s); } catch (_) { /* read-only folder: skip */ }
    }
    return { themes: Array.isArray(s.themes) ? s.themes : [], plugins: Array.isArray(s.plugins) ? s.plugins : [] };
  }
  function setEnabled(kind, id, on) {
    if (kind !== 'themes' && kind !== 'plugins') return;
    const s = readSettings();
    const set = new Set(Array.isArray(s[kind]) ? s[kind] : []);
    if (on) set.add(String(id)); else set.delete(String(id));
    writeSettings({ ...s, [kind]: [...set] });
  }
  function setPluginSetting(id, key, value) {
    if (!/^[\w-]{1,32}$/.test(String(key)) || !['string', 'number', 'boolean'].includes(typeof value) || String(value).length > 4000) return;
    const s = readSettings();
    s.pluginSettings = s.pluginSettings || {};
    s.pluginSettings[id] = { ...(s.pluginSettings[id] || {}), [key]: value };
    writeSettings(s);
  }

  const folderCache = new Map();
  function loadFolder(kind, ext) {
    let sig = '';
    try { sig = fs.readdirSync(DIRS[kind]).filter((f) => f.toLowerCase().endsWith(ext)).sort().map((f) => { const st = fs.statSync(path.join(DIRS[kind], f)); return f + ':' + st.mtimeMs + ':' + st.size; }).join('|'); } catch (_) { sig = ''; }
    const hit = folderCache.get(kind);
    if (hit && hit.sig === sig && sig) return hit.value;
    const value = loadFolderRaw(kind, ext);
    folderCache.set(kind, { sig, value });
    return value;
  }
  let assetsCache = null;
  function loadFolderRaw(kind, ext) {
    try { fs.mkdirSync(DIRS[kind], { recursive: true }); } catch (_) { /* read-only folder */ }
    let files = [];
    try { files = fs.readdirSync(DIRS[kind]).filter((f) => f.toLowerCase().endsWith(ext)).sort(); } catch (_) { /* missing */ }
    return files.map((file) => {
      const item = { id: file, file, src: '', error: '' };
      try {
        const full = path.join(DIRS[kind], file);
        if (fs.statSync(full).size > MAX_FILE) throw new Error('file is larger than 2 MB');
        item.src = fs.readFileSync(full, 'utf8');
        Object.assign(item, readMeta(item.src, file.replace(/(\.theme)?\.(css|js)$/i, '')));
        if (kind === 'plugins') new vm.Script('(function(Yapify){' + item.src + '\n})', { filename: file });
      } catch (err) {
        item.error = String(err && err.message || err);
        item.name = item.name || file;
      }
      return item;
    });
  }

  function buildBundle() {
    const dataUrl = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(assetsDir, f)).toString('base64');
    if (!assetsCache) assetsCache = { logo: dataUrl('logo.png'), icon: dataUrl('icon.png'), banner: dataUrl('banner.png') };
    const assets = assetsCache;
    const themes = loadFolder('themes', '.css');
    const plugins = loadFolder('plugins', '.js');
    const strip = ({ src, ...rest }) => rest;
    const data = {
      enabled: enabledIds(),
      pluginSettings: readSettings().pluginSettings || {},
      appVersion: YAPIFY_VERSION,
      yapperVersion: yapperVersion || '',
      themes: themes.map((t) => ({ ...strip(t), css: t.src })),
      plugins: plugins.map(strip),
    };
    const fns = plugins.filter((p) => !p.error).map((p) => JSON.stringify(p.id) + ':function(Yapify){' + p.src + '\n}').join(',\n');
    const code = fs.readFileSync(rendererFile, 'utf8');
    return 'window.__YAPIFY_ASSETS__=' + JSON.stringify(assets) + ';\n'
      + 'window.__YAPIFY_DATA__=' + JSON.stringify(data) + ';\n'
      + 'window.__YAPIFY_PLUGIN_FNS__={' + fns + '};\n' + code;
  }

  const myThemePath = (name) => path.join(DIRS.themes, 'My-' + String(name).replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) + '.theme.css');
  function saveTheme(name, css) {
    if (!String(name).replace(/[^\w]/g, '') || typeof css !== 'string' || css.length > MAX_FILE) return '';
    fs.mkdirSync(DIRS.themes, { recursive: true });
    const file = myThemePath(name);
    fs.writeFileSync(file, css);
    return path.basename(file);
  }
  function deleteTheme(file) {
    const base = path.basename(String(file));
    if (/^My-.+\.theme\.css$/.test(base)) { try { fs.unlinkSync(path.join(DIRS.themes, base)); return true; } catch (_) { /* gone */ } }
    return false;
  }

  return { DIRS, SETTINGS_FILE, readSettings, enabledIds, setEnabled, setPluginSetting, loadFolder, buildBundle, saveTheme, deleteTheme };
}

module.exports = { createCore, readMeta, YAPIFY_VERSION };

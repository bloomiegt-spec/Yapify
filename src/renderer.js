(function () {
  'use strict';
  if (window.__YAPIFY__) return;
  const A = window.__YAPIFY_ASSETS__ || {};
  const D = window.__YAPIFY_DATA__ || null;
  const N = window.YapifyNative || null;
  const VERSION = (D && D.appVersion) || '0.4.0';

  const HOME_SEL = 'button.rail-item[aria-label="Direct messages"]';
  const SEARCH_SEL = 'input[type="search"],input[placeholder*="earch" i],[role="search"] input';
  const LOGO_SEL = 'img[class*="logo" i],img[alt*="logo" i],img[alt*="yapper" i],img[src*="logo" i],svg[class*="logo" i],[class*="logo" i]>svg,[class*="brand" i]>svg';

  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    kids.flat().forEach((c) => { if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return el;
  };


  const ICONS = {
    x: 'M18 6 6 18M6 6l12 12', note: 'M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h6', timer: 'M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l2 2M9 2h6',
    coffee: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 4h-2M7 2v3M11 2v3',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    'eye-off': 'M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.5 7.6A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4-.9',
    layout: 'M3 4h18v16H3zM3 9h18M9 9v11', party: 'M4 20l5-14 9 9zM14 4l1 3M18 8l3-1M17 3l-1 2', pointer: 'M5 3l14 7-6 2-2 6z',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
    spot: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    wind: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7', zoom: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5M11 8v6M8 11h6',
    cat: 'M5 4l3 4h8l3-4v9a7 7 0 0 1-14 0zM9 13h.01M15 13h.01M10.5 16.5c.5.5 2.5.5 3 0',
    heart: 'M12 21s-8-5.5-8-11a4.5 4.5 0 0 1 8-2.6A4.5 4.5 0 0 1 20 10c0 5.5-8 11-8 11z',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    flower: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM12 21a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    snowflake: 'M12 2v20M4.9 7l14.2 10M4.9 17L19.1 7', home: 'M3 11l9-8 9 8v10H3zM9 21v-6h6v6',
    palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a4 4 0 0 0 4-4c0-5-4.5-10-9-10zM7.5 11h.01M10 7h.01M15 7h.01',
    brush: 'M3 21l4-1 11-11-3-3L4 17zM14 6l3 3', puzzle: 'M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v6H4v-6h2a2 2 0 1 0 0-4H4V6h6z',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01', folder: 'M3 6h6l2 2h10v11H3z', refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
    bold: 'M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z', italic: 'M10 4h8M6 20h8M14 4l-4 16', underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
    strike: 'M5 12h14M16 7a4 3 0 0 0-8 0c0 4 8 2 8 6a4 3 0 0 1-8 0', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', quote: 'M5 6v12M9 8h10M9 12h10M9 16h6',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    reply: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v4', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', popout: 'M14 4h6v6M20 4l-9 9M18 14v6H4V4h6', image: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M8 9h.01',
    pick: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 12h.01', badge: 'M12 2l2.4 2.1 3.2-.2.9 3.1 2.7 1.7-1.1 3 1.1 3-2.7 1.7-.9 3.1-3.2-.2L12 22l-2.4-2.1-3.2.2-.9-3.1L2.8 15.3l1.1-3-1.1-3 2.7-1.7.9-3.1 3.2.2z',
  };
  /** Yapify.icon(name, size) -> an <svg> element (currentColor). Unknown names give the puzzle piece. */
  function icon(name, size) {
    const px = Math.round(size || 16);
    const d = ICONS[name] || ICONS.puzzle;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', px); svg.setAttribute('height', px);
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('yf-ico');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  function pickEls(override) {
    if (!override) return null;
    try { return Array.from(document.querySelectorAll(override)); } catch (_) { return []; }
  }
  function messages(override) {
    const o = pickEls(override);
    if (o) return o;
    const root = document.querySelector('.chat-container') || document.querySelector('.content-area') || document.body;
    const groups = new Map();
    root.querySelectorAll('[class]').forEach((el) => {
      el.classList.forEach((c) => {
        if (/^(msg|message|chat-message|chat-msg)([-_](row|item|wrap|container))?$/i.test(c)) { if (!groups.has(c)) groups.set(c, []); groups.get(c).push(el); }
      });
    });
    let best = [];
    groups.forEach((list) => { if (list.length > best.length) best = list; });
    return best;
  }
  function composer(override) {
    const o = pickEls(override);
    if (o && o.length) return o[o.length - 1];
    const root = document.querySelector('.chat-container') || document;
    const list = Array.from(root.querySelectorAll('textarea,[contenteditable="true"],[role="textbox"]')).filter((el) => !el.closest('.settings,.yf-panel,[data-yf]') && el.offsetParent !== null);
    return list[list.length - 1] || null;
  }
  /** Sets a text box's value so Yapper's own code notices (a plain .value = is ignored by React). */
  function setValue(el, text) {
    if (el.isContentEditable) { el.focus(); document.execCommand('selectAll'); document.execCommand('insertText', false, text); return; }
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /** Wraps the current selection of a text box in `before`/`after` (e.g. ** and **), keeping Yapper's state in sync. */
  function wrapSelection(el, before, after) {
    el.focus();
    if (el.isContentEditable) {
      const sel = String(window.getSelection() || '');
      document.execCommand('insertText', false, before + (sel || '') + after);
      return;
    }
    const a = el.selectionStart, b = el.selectionEnd, v = el.value;
    setValue(el, v.slice(0, a) + before + v.slice(a, b) + after + v.slice(b));
    el.setSelectionRange(a + before.length, b + before.length);
  }
  /** A click-to-pick tool: shows what is under the mouse and copies a short outline of the clicked element. */
  function inspect() {
    const box = h('div', { 'data-yf': '1', style: 'position:fixed;z-index:2147483646;pointer-events:none;border:2px solid #ff4fa0;background:#ff4fa022;border-radius:4px' });
    const tip = h('div', { 'data-yf': '1', class: 'yf-toast', style: 'left:16px;right:auto;bottom:16px;pointer-events:none' }, 'Click an element to copy its structure. Esc to cancel.');
    document.body.append(box, tip);
    const label = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + Array.from(el.classList).slice(0, 4).join('.') : '');
    const attrs = (el) => Array.from(el.attributes).filter((a) => !['class', 'id', 'style', 'd'].includes(a.name)).slice(0, 5).map((a) => a.name + '="' + String(a.value).slice(0, 40) + '"').join(' ');
    const outline = (el, depth, pad) => {
      let s = pad + label(el) + (attrs(el) ? ' [' + attrs(el) + ']' : '');
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue.trim()).join(' ').slice(0, 40);
      if (own) s += ' "' + own + '"';
      s += '\n';
      if (depth > 0) Array.from(el.children).slice(0, 8).forEach((c) => { s += outline(c, depth - 1, pad + '  '); });
      return s;
    };
    const move = (e) => { const el = e.target; if (!(el instanceof Element) || el.closest('[data-yf]')) return; const r = el.getBoundingClientRect(); Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); };
    const done = () => { document.removeEventListener('mousemove', move, true); document.removeEventListener('click', click, true); document.removeEventListener('keydown', key, true); box.remove(); tip.remove(); };
    const click = (e) => {
      e.preventDefault(); e.stopPropagation();
      const el = e.target; const chain = [];
      for (let n = el, i = 0; n && n !== document.documentElement && i < 6; n = n.parentElement, i++) chain.unshift(label(n));
      const text = 'PATH: ' + chain.join(' > ') + '\nELEMENT:\n' + outline(el, 3, '  ') + 'PARENT:\n' + (el.parentElement ? outline(el.parentElement, 1, '  ') : '');
      done();
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied. Paste it where you need it.'), () => { console.log(text); toast('Could not copy, printed in the console (F12)'); });
    };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } };
    document.addEventListener('mousemove', move, true); document.addEventListener('click', click, true); document.addEventListener('keydown', key, true);
  }

  const style = h('style', { id: 'yapify-style' });
  style.textContent = `
${HOME_SEL}[data-yf-home]>:not(.yf-home-icon){display:none!important}
${HOME_SEL}>.yf-home-icon{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
.yf-logo{height:1.6em;max-height:32px;width:auto;object-fit:contain;vertical-align:middle}
.settings.yf-active .settings-main>:not(.yf-panel){display:none!important}
.settings.yf-active .settings-nav button.active:not(.yf-nav-btn){background:transparent;color:var(--text-muted)}
.yf-panel h2{margin:0 0 12px;font-size:20px}
.yf-panel p{margin:0 0 10px}
.yf-banner{display:block;width:100%;max-width:560px;border-radius:12px;margin:0 0 16px}
.yf-card{background:var(--bg-elev);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--text-muted)}
.yf-hint{color:var(--text-muted);font-size:12px}
.yf-bar{display:flex;gap:8px;margin:0 0 14px;flex-wrap:wrap}
.yf-search{flex:1;min-width:160px;padding:8px 12px;border-radius:10px;border:1px solid var(--border);background:var(--bg-input,var(--bg-elev));color:var(--text);font:inherit}
.yf-btn{cursor:pointer;border:1px solid var(--border);background:var(--bg-elev);color:var(--text);border-radius:8px;padding:7px 12px;font:inherit}
.yf-btn:hover{background:var(--bg-hover)}
.yf-btn.primary{background:var(--accent);color:var(--on-accent);border-color:transparent}
.yf-btn.danger{color:var(--danger)}
.yf-btn:disabled{opacity:.5;cursor:default}
.yf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.yf-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}.yf-list>.yf-card2{height:100%;box-sizing:border-box}.yf-list>.yf-card2 .yf-grow{flex:1}@media (max-width:640px){.yf-list{grid-template-columns:minmax(0,1fr)}}
.yf-card2{display:flex;flex-direction:column;gap:8px;padding:12px;background:var(--bg-elev);border:1px solid var(--border);border-radius:12px;transition:border-color .15s,transform .15s}
.yf-card2.on{border-color:var(--accent)}
.yf-card2:hover{transform:translateY(-1px)}
.yf-top{display:flex;align-items:center;gap:10px}
.yf-grow{flex:1;min-width:0}
.yf-grow b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yf-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
.yf-err{color:var(--danger);font-size:12px}
.yf-swatch{display:flex;height:64px;border-radius:8px;overflow:hidden;border:1px solid var(--border);position:relative}
.yf-swatch i{display:block;height:100%}
.yf-swatch .r{width:16%}.yf-swatch .s{width:28%}.yf-swatch .m{flex:1}
.yf-swatch u{position:absolute;right:10px;bottom:8px;width:14px;height:14px;border-radius:50%;text-decoration:none}
.yf-swatch em{position:absolute;right:34px;bottom:5px;font:700 15px system-ui;font-style:normal}
.yf-switch{position:relative;display:inline-block;width:38px;height:22px;flex:none}
.yf-switch input{opacity:0;width:0;height:0;position:absolute}
.yf-switch span{position:absolute;inset:0;border-radius:999px;background:var(--bg-active,#888);transition:background .15s;cursor:pointer}
.yf-switch span:before{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}
.yf-switch input:checked+span{background:var(--accent)}
.yf-switch input:checked+span:before{transform:translateX(16px)}
.yf-settings{display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--border)}
.yf-set{display:flex;align-items:center;justify-content:space-between;gap:12px}
.yf-set input[type=text],.yf-set input[type=number],.yf-set select,.yf-ed input[type=text],.yf-ed select{padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-input,var(--bg-elev));color:var(--text);font:inherit;max-width:180px}
.yf-ed{display:flex;flex-direction:column;gap:10px;max-width:520px}
.yf-ed input[type=color]{width:44px;height:30px;border:1px solid var(--border);border-radius:8px;padding:0;background:none;cursor:pointer}
.yf-ed input[type=range]{width:160px;accent-color:var(--accent)}
.yf-ico{flex:none;vertical-align:middle}
.yf-nav-btn{display:flex;align-items:center;gap:10px}
.yf-h{display:flex;align-items:center;gap:10px}
.yf-pic{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:var(--accent-soft,#8882);color:var(--accent)}
.yf-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.yf-chip{font-size:11px;padding:1px 7px;border-radius:999px;background:var(--bg-hover,#8882);color:var(--text-muted)}
.yf-chip.key{font-family:ui-monospace,Consolas,monospace}
.yf-toast{position:fixed;right:16px;bottom:16px;z-index:2147483647;background:var(--bg-elev,#fff);color:var(--text,#222);border:1px solid var(--border,#0002);border-radius:10px;padding:10px 14px;box-shadow:none;font:14px system-ui,sans-serif}`;

  const polish = h('style', { id: 'yapify-polish' });
  polish.textContent = `
.yf-card,.yf-card2{background:var(--bg-elev);border:1px solid rgba(255,255,255,.09);border-radius:10px}
.yf-card{padding:14px 16px;line-height:1.5}
.yf-card2:hover{border-color:rgba(255,255,255,.22)}
.yf-card2.on{border-color:var(--accent)}
.yf-btn{border-radius:8px;padding:7px 13px}
.yf-search,.yf-set input[type=text],.yf-set input[type=number],.yf-set select,.yf-ed input[type=text],.yf-ed select,.yf-card2 input[type=text],.yf-card2 input[type=password]{border-radius:8px;border:1px solid rgba(255,255,255,.12)}
.yf-search:focus,.yf-set input:focus,.yf-set select:focus,.yf-ed input:focus,.yf-card2 input:focus{outline:none;border-color:var(--accent)}
.yf-swatch{border-radius:8px}
.yf-toast{border-radius:10px;background:#16161c;color:#fff;border:1px solid rgba(255,255,255,.12)}
.yf-panel{scrollbar-width:thin}
`;
  const ensureStyle = () => { const root = document.head || document.documentElement; if (root && !style.isConnected) root.appendChild(style); if (root && !polish.isConnected) root.appendChild(polish); };

  const enabled = { themes: new Set(D ? D.enabled.themes : []), plugins: new Set(D ? D.enabled.plugins : []) };
  const pset = D ? JSON.parse(JSON.stringify(D.pluginSettings || {})) : {};
  const themeEls = new Map();
  const running = new Map();
  const pluginErrors = new Map();
  const observers = [];

  function toast(msg) {
    const root = document.body || document.documentElement;
    if (!root) return;
    const el = h('div', { class: 'yf-toast', 'data-yf': '1' }, msg);
    root.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function syncThemes() {
    if (!D) return;
    const root = document.head || document.documentElement;
    if (!root) return;
    const on = D.themes.filter((t) => enabled.themes.has(t.id) && !t.error);
    D.themes.forEach((t) => { if (!on.includes(t) && themeEls.has(t.id)) { themeEls.get(t.id).remove(); themeEls.delete(t.id); } });
    on.forEach((t) => { if (!themeEls.has(t.id)) { const el = h('style', { 'data-yf-theme': t.id }); el.textContent = t.css; themeEls.set(t.id, el); } });
    const tail = root.lastElementChild;
    const settled = on.every((t) => themeEls.get(t.id).isConnected) && (!tail || !on.length || (tail.hasAttribute && (tail.hasAttribute('data-yf-theme') || tail.hasAttribute('data-yf-preview'))));
    if (!settled) on.forEach((t) => root.appendChild(themeEls.get(t.id)));
  }

  const getSetting = (p, key) => {
    const v = (pset[p.id] || {})[key];
    if (v !== undefined) return v;
    const def = (p.settings || []).find((s) => s.key === key);
    return def ? def.default : undefined;
  };
  function setSetting(p, key, value) {
    (pset[p.id] = pset[p.id] || {})[key] = value;
    if (N) N.setPluginSetting(p.id, key, value);
    const run = running.get(p.id);
    if (run) run.listeners.forEach((f) => { try { f(key, value); } catch (err) { console.error('[Yapify]', err); } });
  }

  function startPlugin(p) {
    const fn = (window.__YAPIFY_PLUGIN_FNS__ || {})[p.id];
    if (!fn || running.has(p.id)) return;
    const run = { inst: {}, styles: [], listeners: [], observers: [] };
    const api = {
      name: p.name,
      version: VERSION,
      assets: A,
      icon,
      messages, composer, setValue, wrapSelection,
      media: (N && N.mediaNow) ? { start: () => N.mediaStart(), stop: () => N.mediaStop(), now: (k, lookup) => N.mediaNow(k, lookup), lyrics: (a, t, al, d) => N.lyrics(a, t, al, d), npPost: (r) => N.npPost(r), npGet: (u) => N.npGet(u), key: (a) => N.mediaKey(a) } : null,
      openWindow: () => showWindow(),
      me: () => lsGet('yf-me') || '',
      yapperVersion: (D && D.yapperVersion) || '',
      log: (...a) => console.log('[Yapify:' + p.name + ']', ...a),
      toast,
      addStyle(css) {
        const el = h('style', { 'data-yf-plugin': p.id });
        el.textContent = css;
        (document.head || document.documentElement).appendChild(el);
        run.styles.push(el);
        return () => el.remove();
      },
      settings: { get: (key) => getSetting(p, key), set: (key, value) => setSetting(p, key, value), onChange: (f) => run.listeners.push(f) },
      /** Calls cb(element) once for every element matching selector, now and whenever new ones appear. Returns a stop function. */
      observe(selector, cb) {
        const o = { selector, cb, seen: new WeakSet(), p };
        observers.push(o);
        run.observers.push(o);
        schedule();
        return () => { const i = observers.indexOf(o); if (i >= 0) observers.splice(i, 1); };
      },
    };
    try {
      run.inst = fn(api) || {};
      running.set(p.id, run);
      if (typeof run.inst.start === 'function') run.inst.start();
      pluginErrors.delete(p.id);
    } catch (err) {
      stopPlugin(p);
      pluginErrors.set(p.id, String(err && err.message || err));
      console.error('[Yapify] plugin "' + p.name + '" failed to start', err);
    }
  }
  function stopPlugin(p) {
    const run = running.get(p.id);
    if (!run) return;
    try { if (typeof run.inst.stop === 'function') run.inst.stop(); } catch (err) { console.error('[Yapify] plugin "' + p.name + '" failed to stop', err); }
    run.styles.forEach((s) => s.remove());
    run.observers.forEach((o) => { const i = observers.indexOf(o); if (i >= 0) observers.splice(i, 1); });
    running.delete(p.id);
  }
  function runObservers() {
    observers.slice().forEach((o) => {
      document.querySelectorAll(o.selector).forEach((el) => {
        if (o.seen.has(el)) return;
        o.seen.add(el);
        try { o.cb(el); } catch (err) { console.error('[Yapify] plugin "' + o.p.name + '" observer failed', err); }
      });
    });
  }
  const whenReady = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn());
  if (D) whenReady(() => {
    const todo = D.plugins.filter((p) => enabled.plugins.has(p.id) && !p.error); let i = 0;
    const next = () => { if (i >= todo.length) return; try { startPlugin(todo[i++]); } finally { setTimeout(next, 25); } };
    if (window.requestIdleCallback) window.requestIdleCallback(next, { timeout: 1200 }); else setTimeout(next, 300);
  });

  const switchEl = (checked, onchange, disabled) => {
    const input = h('input', { type: 'checkbox', disabled: disabled ? 'disabled' : null, onchange: (e) => onchange(e.target.checked) });
    input.checked = !!checked;
    return h('label', { class: 'yf-switch' }, input, h('span'));
  };
  const cssVar = (css, name) => { const m = css.match(new RegExp('--' + name + ':\\s*([^;}]+)')); return m ? m[1].trim() : null; };
  const nativeOnly = (panel, title) => { panel.append(h('div', { class: 'yf-card' }, title + ' load from folders, which only works in the Yapify desktop app.')); };

  function listPage(kind, title, items, cardFn) {
    return (panel) => {
      panel.append(h('h2', { class: 'yf-h' }, icon(kind === 'themes' ? 'palette' : 'puzzle', 22), title));
      if (!D || !N) return nativeOnly(panel, title);
      const search = h('input', { class: 'yf-search', type: 'search', placeholder: 'Search ' + kind + '...' });
      const list = h('div', { class: kind === 'themes' ? 'yf-grid' : 'yf-list' });
      const draw = () => {
        list.textContent = '';
        const q = String(search.value || '').toLowerCase();
        const hits = items.filter((i) => [i.name, i.description, i.author].join(' ').toLowerCase().includes(q));
        if (!hits.length) list.append(h('div', { class: 'yf-card' }, items.length ? 'No matches.' : 'Nothing here yet. Drop files into the ' + kind + ' folder, then press Reload.'));
        else hits.forEach((i) => list.append(cardFn(i)));
      };
      search.addEventListener('input', draw);
      panel.append(h('div', { class: 'yf-bar' }, search,
        h('button', { class: 'yf-btn', type: 'button', onclick: () => N.openFolder(kind) }, 'Open folder'),
        h('button', { class: 'yf-btn', type: 'button', onclick: () => N.reload() }, 'Reload')), list);
      draw();
    };
  }

  function themeCard(t) {
    const c = (name, fb) => cssVar(t.css || '', name) || fb;
    const mine = /^My-.+\.theme\.css$/.test(t.id);
    const imgM = /url\(\s*(['"]?)((?:data:image\/[^'")]+|https?:\/\/[^'")]+))\1\s*\)/i.exec(t.css || '');
    const bgImg = imgM ? imgM[2].replace(/"/g, '%22') : '';
    const card = h('div', { class: 'yf-card2' + (enabled.themes.has(t.id) && !t.error ? ' on' : '') },
      h('div', { class: 'yf-swatch', style: bgImg ? 'background:#000 url("' + bgImg + '") center/cover no-repeat' : '' },
        ...(bgImg ? [] : [h('i', { class: 'r', style: 'background:' + c('bg-rail', '#222') }), h('i', { class: 's', style: 'background:' + c('bg-side', '#2a2a2a') }), h('i', { class: 'm', style: 'background:' + c('bg-main', '#333') })]),
        h('em', { style: 'color:' + c('text', '#ddd') }, 'Aa'), h('u', { style: 'background:' + c('accent', '#f88') })),
      h('div', { class: 'yf-grow' }, h('b', {}, t.name), h('span', { class: 'yf-hint' }, (t.author ? 'by ' + t.author + '. ' : '') + (t.description || '')), t.error ? h('div', { class: 'yf-err' }, 'Error: ' + t.error) : null),
      h('div', { class: 'yf-foot' },
        switchEl(enabled.themes.has(t.id) && !t.error, (on) => {
          if (on) enabled.themes.add(t.id); else enabled.themes.delete(t.id);
          card.classList.toggle('on', on);
          if (N) N.setEnabled('themes', t.id, on);
          syncThemes();
        }, !!t.error),
        mine ? h('button', { class: 'yf-btn danger', type: 'button', onclick: async () => { if (await N.deleteTheme(t.id)) N.reload(); } }, 'Delete') : null));
    return card;
  }

  function settingControl(p, s) {
    const cur = getSetting(p, s.key);
    let ctl;
    if (s.type === 'toggle') ctl = switchEl(cur, (v) => setSetting(p, s.key, v));
    else if (s.type === 'select') {
      ctl = h('select', { onchange: (e) => setSetting(p, s.key, e.target.value) }, (s.options || []).map((o) => h('option', { value: String(o) }, String(o))));
      ctl.value = String(cur);
    } else {
      ctl = h('input', { type: s.type === 'number' ? 'number' : 'text', onchange: (e) => setSetting(p, s.key, s.type === 'number' ? Number(e.target.value) : e.target.value) });
      ctl.value = cur == null ? '' : cur;
    }
    return h('div', { class: 'yf-set' }, h('span', {}, s.label || s.key), ctl);
  }

  function pluginCard(p) {
    const err = p.error || pluginErrors.get(p.id);
    const on0 = enabled.plugins.has(p.id) && !err;
    const chips = (p.tags || []).map((t) => h('span', { class: 'yf-chip' }, t)).concat(p.hotkeys ? [h('span', { class: 'yf-chip key' }, p.hotkeys)] : []);
    const card = h('div', { class: 'yf-card2' + (on0 ? ' on' : '') },
      h('div', { class: 'yf-top' },
        h('div', { class: 'yf-pic' }, icon(p.icon || 'puzzle', 18)),
        h('div', { class: 'yf-grow' }, h('b', {}, p.name + (p.version ? '  v' + p.version : '')), h('span', { class: 'yf-hint' }, (p.author ? 'by ' + p.author + '. ' : '') + (p.description || p.file)), chips.length ? h('div', { class: 'yf-chips' }, chips) : null, err ? h('div', { class: 'yf-err' }, 'Error: ' + err) : null),
        switchEl(on0, (on) => {
          if (on) enabled.plugins.add(p.id); else enabled.plugins.delete(p.id);
          card.classList.toggle('on', on);
          if (N) N.setEnabled('plugins', p.id, on);
          if (on) { startPlugin(p); const e2 = pluginErrors.get(p.id); if (e2) { toast(p.name + ' failed: ' + e2); drawLater(); } } else stopPlugin(p);
        }, !!err)),
      p.settings && p.settings.length ? h('div', { class: 'yf-settings' }, p.settings.map((s) => settingControl(p, s))) : null);
    return card;
  }
  const drawLater = () => { /* the card shows a start-up error after the next Reload */ };

  const ED = { name: 'My Theme', mode: 'dark', bg: '#1e1e2e', accent: '#ff7a96', font: 'system', radius: 10, pill: false, glow: false, scroll: true };
  const FONTS = { system: '', segoe: '"Segoe UI", system-ui, sans-serif', rounded: '"Nunito", "Segoe UI Variable", system-ui, sans-serif', mono: '"Cascadia Code", Consolas, monospace', serif: 'Georgia, "Times New Roman", serif' };
  const toRGB = (x) => { const n = parseInt(x.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = toRGB(a), y = toRGB(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = (x) => { const [r, g, b] = toRGB(x); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

  function genCSS(e) {
    const dark = e.mode === 'dark', bg = e.bg, K = '#000000', W = '#ffffff';
    const text = dark ? '#f1f1f6' : '#1d1d24';
    const v = {
      'bg-rail': dark ? mix(bg, K, 0.35) : mix(bg, K, 0.08), 'bg-side': dark ? mix(bg, K, 0.18) : mix(bg, K, 0.04), 'bg-main': bg,
      'bg-elev': dark ? mix(bg, W, 0.06) : mix(bg, K, 0.03), 'bg-hover': dark ? mix(bg, W, 0.1) : mix(bg, K, 0.07), 'bg-active': dark ? mix(bg, W, 0.17) : mix(bg, K, 0.13),
      'bg-input': dark ? mix(bg, K, 0.22) : mix(bg, W, 0.7), 'text': text, 'text-muted': mix(text, bg, 0.38), 'text-faint': mix(text, bg, 0.58),
      'border': dark ? '#ffffff1a' : '#0000001a', 'accent': e.accent, 'accent-hover': mix(e.accent, dark ? W : K, 0.15), 'accent-soft': e.accent + '29',
      'on-accent': lum(e.accent) > 0.6 ? '#14141a' : '#ffffff', 'r': e.radius + 'px',
    };
    v['bg-float'] = v['bg-side']; v['bg-side-solid'] = v['bg-side'];
    const f = FONTS[e.font] || '';
    const lines = [
      '/**', ' * @name ' + (e.name || 'My Theme'), ' * @author You', ' * @version 1.0.0', ' * @description Made in the Yapify theme editor.', ' */',
      ':root,', ':root[data-theme="light"],', ':root[data-theme="dark"] {',
      ...Object.keys(v).map((k) => '  --' + k + ': ' + v[k] + ';'), '  color-scheme: ' + e.mode + ';', '}',
    ];
    if (f) lines.push('html, body, button, input, textarea, select { font-family: ' + f + ' !important; }');
    lines.push('button, input, textarea, select { border-radius: ' + (e.pill ? '999px' : Math.max(0, e.radius - 2) + 'px') + ' !important; }');
    if (e.pill) lines.push('input, textarea, select { border-radius: ' + Math.min(18, e.radius + 4) + 'px !important; }');
    lines.push('.rail-item { border-radius: ' + Math.min(50, e.radius * 2) + '% !important; }');
    if (e.scroll) lines.push('* { scrollbar-width: thin; scrollbar-color: ' + e.accent + '88 transparent; }');
    lines.push('::selection { background: ' + e.accent + '66; }');
    if (e.glow) lines.push('.rail-item:hover { box-shadow: 0 0 16px ' + e.accent + '88; }', 'input:focus, textarea:focus { box-shadow: 0 0 12px ' + e.accent + '66 !important; }');
    return lines.join('\n') + '\n';
  }

  let previewEl = null;
  function preview() {
    if (!previewEl) previewEl = h('style', { 'data-yf-preview': '1' });
    previewEl.textContent = genCSS(ED);
    const root = document.head || document.documentElement;
    if (root && !previewEl.isConnected) root.appendChild(previewEl);
  }
  function clearPreview() { if (previewEl) previewEl.remove(); }

  function editorPage(panel) {
    const row = (label, ctl) => h('div', { class: 'yf-set' }, h('span', {}, label), ctl);
    const bind = (el, key, conv) => { el.addEventListener('input', () => { ED[key] = conv ? conv(el) : el.value; preview(); }); return el; };
    const sel = (key, opts) => { const s = h('select', {}, opts.map(([v, l]) => h('option', { value: v }, l))); s.value = ED[key]; return bind(s, key); };
    const color = (key) => { const c = h('input', { type: 'color' }); c.value = ED[key]; return bind(c, key); };
    const check = (key, label) => row(label, switchEl(ED[key], (v) => { ED[key] = v; preview(); }));
    const nameIn = h('input', { type: 'text' }); nameIn.value = ED.name; bind(nameIn, 'name');
    const range = h('input', { type: 'range', min: '0', max: '24' }); range.value = ED.radius; bind(range, 'radius', (el) => Number(el.value));
    const copy = () => { const t = genCSS(ED); if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('Theme CSS copied'), () => toast('Could not copy')); };
    const save = async () => {
      if (!N) return toast('Saving needs the desktop app. Use Copy CSS instead.');
      const file = await N.saveTheme(ED.name, genCSS(ED));
      if (!file) return toast('Pick a name with letters or numbers');
      await N.setEnabled('themes', file, true);
      toast('Saved ' + file + ', reloading...');
      setTimeout(() => N.reload(), 700);
    };
    panel.append(h('h2', { class: 'yf-h' }, icon('brush', 22), 'Theme Editor'),
      h('p', { class: 'yf-hint' }, 'Changes preview live. Save to add the theme to your Themes folder and turn it on.'),
      h('div', { class: 'yf-ed' },
        row('Name', nameIn), row('Base', sel('mode', [['dark', 'Dark'], ['light', 'Light']])),
        row('Background', color('bg')), row('Accent', color('accent')),
        row('Font', sel('font', [['system', 'Default'], ['segoe', 'Segoe UI'], ['rounded', 'Rounded'], ['mono', 'Monospace'], ['serif', 'Serif']])),
        row('Corner roundness', range),
        check('pill', 'Pill-shaped buttons'), check('glow', 'Accent glow'), check('scroll', 'Accent scrollbars'),
        h('div', { class: 'yf-bar' }, h('button', { class: 'yf-btn primary', type: 'button', onclick: save }, 'Save theme'), h('button', { class: 'yf-btn', type: 'button', onclick: copy }, 'Copy CSS'),
          h('button', { class: 'yf-btn', type: 'button', onclick: clearPreview }, 'Discard preview'))));
    preview();
  }

  async function checkUpdate(announce) {
    if (!N || !N.checkUpdate) return null;
    const res = await N.checkUpdate();
    if (res && res.available && announce) toast('Yapify ' + res.version + ' is available (Settings > Yapify > Info)');
    return res;
  }
  function infoPage(p) {
    const status = h('span', { class: 'yf-hint' });
    const btn = h('button', { class: 'yf-btn', type: 'button', onclick: async () => {
      status.textContent = 'Checking...';
      const res = await checkUpdate(false);
      if (!res) status.textContent = 'Updates only work in the desktop app.';
      else if (!res.configured) status.textContent = 'Updates are not set up yet.';
      else if (res.error) status.textContent = 'Could not check: ' + res.error;
      else if (res.available) {
        status.textContent = 'Version ' + res.version + ' is available. ';
        if (res.canInstall) status.append(h('button', { class: 'yf-btn primary', type: 'button', onclick: async () => {
          status.textContent = 'Downloading the update...';
          const out = await N.installUpdate();
          status.textContent = out && out.ok ? 'Restarting...' : 'Could not update: ' + ((out && out.error) || 'unknown error');
        } }, 'Update now'), ' ');
        status.append(h('button', { class: 'yf-btn', type: 'button', onclick: () => N.openUpdate() }, 'Release page'));
      }
      else status.textContent = 'You are up to date.';
    } }, 'Check for updates');
    p.append(
      A.banner ? h('img', { class: 'yf-banner', src: A.banner, alt: 'Yapify' }) : null,
      h('h2', { class: 'yf-h' }, icon('info', 22), 'Yapify'), h('p', {}, 'Version ' + VERSION + (D && D.yapperVersion ? '  (running on Yapper ' + D.yapperVersion + ')' : '')),
      D ? h('p', {}, D.themes.length + ' theme(s), ' + D.plugins.length + ' plugin(s). ' + enabled.themes.size + ' theme(s) and ' + enabled.plugins.size + ' plugin(s) on.') : null,
      N ? h('div', { class: 'yf-bar' }, btn, status) : null,
      h('div', { class: 'yf-bar' }, h('button', { class: 'yf-btn', type: 'button', onclick: () => { deactivate(); setTimeout(inspect, 150); } }, 'Pick an element'), N && N.devtools ? h('button', { class: 'yf-btn', type: 'button', onclick: () => N.devtools() }, 'Developer tools') : null),
      moreInfo(),
      h('p', { class: 'yf-hint' }, 'Yapify is an unofficial mod. If a Yapper update breaks something, blame the mod, not Yapper.'));
  }
  function moreInfo() {
    const ua = navigator.userAgent, m = (re) => (re.exec(ua) || [])[1] || '?';
    const row = (k, v) => h('div', { style: 'display:flex;justify-content:space-between;gap:12px;padding:3px 0' }, h('span', { class: 'yf-hint' }, k), h('span', {}, v));
    const sec = (title, ...kids) => h('div', { class: 'yf-card', style: 'margin:10px 0' }, h('b', { style: 'color:var(--text)' }, title), ...kids);
    return h('div', {},
      sec('System', row('Yapify', VERSION), row('Yapper shell', D && D.yapperVersion ? D.yapperVersion : 'n/a'), row('Electron', m(/Electron\/([\d.]+)/)), row('Chromium', m(/Chrome\/([\d.]+)/))),
      sec('Where stuff is', row('Themes and plugins', 'the folders next to Yapify.exe'), row('Login and settings', '%APPDATA%\\Yapify'), row('Dev tools', 'F12')),
      sec('Badges', h('div', { class: 'yf-hint' }, 'Owner: karkmus. Beta testers: Greninjite, krimsonek, Vxl. Only the owner can change them.')),
      sec('Tip', h('div', { class: 'yf-hint' }, 'Themes stack, so you can turn on a few at once. Hit Reload after adding new files.')));
  }
  if (D && N) whenReady(() => setTimeout(() => checkUpdate(true).catch(() => {}), 5000));

  const PAGES = [
    { id: 'themes', icon: 'palette', label: 'Themes', render: (p) => listPage('themes', 'Themes', D ? D.themes : [], themeCard)(p) },
    { id: 'editor', icon: 'brush', label: 'Theme Editor', render: editorPage },
    { id: 'plugins', icon: 'puzzle', label: 'Plugins', render: (p) => listPage('plugins', 'Plugins', D ? D.plugins : [], pluginCard)(p) },
    { id: 'info', icon: 'info', label: 'Info', render: infoPage },
  ];

  const settingsEl = () => document.querySelector('.settings');
  function deactivate() {
    const s = settingsEl();
    if (!s) return;
    clearPreview();
    s.classList.remove('yf-active');
    s.querySelectorAll('.yf-panel').forEach((p) => p.remove());
    s.querySelectorAll('.yf-nav-btn.active').forEach((b) => b.classList.remove('active'));
  }
  function activate(id) {
    const s = settingsEl();
    const main = s && s.querySelector('.settings-main');
    const page = PAGES.find((p) => p.id === id);
    if (!main || !page) return;
    s.querySelectorAll('.yf-panel').forEach((p) => p.remove());
    if (id !== 'editor') clearPreview();
    s.classList.add('yf-active');
    s.querySelectorAll('.yf-nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.yfPage === id));
    const panel = h('div', { class: 'yf-panel' });
    main.append(panel);
    try { page.render(panel); } catch (err) { panel.append(h('div', { class: 'yf-card' }, 'This page failed to load: ' + err.message)); }
  }
  function injectNav() {
    const nav = document.querySelector('.settings-nav');
    if (!nav || nav.querySelector('.yf-nav-label')) return;
    nav.append(h('div', { class: 'settings-nav-label yf-nav-label', style: 'margin-top:14px' }, 'Yapify'));
    PAGES.filter((p) => p.id !== 'badges').forEach((p) => nav.append(h('button', { class: 'yf-nav-btn', type: 'button', 'data-yf-page': p.id, onclick: () => activate(p.id) }, icon(p.icon, 16), h('span', {}, p.label))));
    nav.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (b && !b.classList.contains('yf-nav-btn')) deactivate();
    }, true);
  }

  const OWNER = 'karkmus';
  let BD = null, BMETA = { canPublish: false, hasToken: false }, bdTimer = 0;
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  async function getBadges() {
    if (!N || !N.badgesGet) return;
    try { const r = await N.badgesGet(); if (r && r.data) { BD = r.data; BMETA = r; console.log('[Yapify] badges loaded:', Object.keys(BD.users).length, 'users'); document.querySelectorAll('.yf-bicon,[data-yfadd]').forEach((x) => x.remove()); schedule(); } } catch (_) { /* offline */ }
  }
  if (N && N.badgesGet) { getBadges(); bdTimer = setInterval(getBadges, 10 * 60 * 1000); }
  const badgeImg = (b) => b.src || b.icon || A.icon || '';
  let tipEl = null;
  function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }
  function showTip(target, b) {
    hideTip();
    tipEl = h('div', { 'data-yf': '1', 'data-glass': '1', style: 'position:fixed;z-index:2147483647;pointer-events:none;text-align:center;padding:10px 18px;border-radius:12px;background:var(--bg-float,#17171a);border:1px solid var(--border,#fff2);box-shadow:none;color:var(--text,#fff);font-family:inherit' },
      h('div', { style: 'font-weight:800;font-size:13px;letter-spacing:.04em;text-transform:uppercase' }, b.label),
      b.desc ? h('div', { style: 'font-size:12px;color:var(--text-muted,#aaa);margin-top:2px' }, b.desc) : null);
    document.body.append(tipEl);
    const r = target.getBoundingClientRect(), t = tipEl.getBoundingClientRect();
    tipEl.style.top = (r.bottom + 8) + 'px';
    tipEl.style.left = Math.max(6, Math.min(innerWidth - t.width - 6, r.left + r.width / 2 - t.width / 2)) + 'px';
  }
  function putBadges(br, user, ids) {
    const tpl = br.querySelector(':scope > .ubadge:not([data-yf])');
    const inner = tpl && tpl.firstElementChild, ir = tpl ? (inner || tpl).getBoundingClientRect() : { width: 18, height: 18 };
    const sz = Math.round(Math.min(ir.width || 18, ir.height || 18)) || 18;
    ids.slice().reverse().forEach((id) => {
      const b = BD.badges[id]; if (!b || br.querySelector(':scope > [data-u="' + user + '"][data-b="' + id + '"]')) return;
      const el = tpl ? tpl.cloneNode(false) : h('span', { role: 'img', tabindex: '0' });
      el.className = 'ubadge row yf-bicon'; el.removeAttribute('title');
      el.setAttribute('aria-label', b.label); el.setAttribute('data-yf', '1'); el.setAttribute('data-u', user); el.setAttribute('data-b', id);
      const img = h('img', { src: (id === 'verified' && !(b.src || b.icon)) ? pinkUri : badgeImg(b), alt: b.label, draggable: 'false', style: 'width:' + sz + 'px;height:' + sz + 'px;object-fit:contain;flex:none;display:block' });
      img.addEventListener('error', () => { if (A.icon && img.src !== A.icon) img.src = A.icon; });
      el.append(img);
      el.addEventListener('mouseenter', () => showTip(el, b)); el.addEventListener('mouseleave', hideTip); el.addEventListener('focus', () => showTip(el, b)); el.addEventListener('blur', hideTip);
      br.prepend(el);
    });
  }
  const pinkUri = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpolygon%20points%3D%2212.00%2C1.80%2014.17%2C3.89%2017.10%2C3.17%2017.94%2C6.06%2020.83%2C6.90%2020.11%2C9.83%2022.20%2C12.00%2020.11%2C14.17%2020.83%2C17.10%2017.94%2C17.94%2017.10%2C20.83%2014.17%2C20.11%2012.00%2C22.20%209.83%2C20.11%206.90%2C20.83%206.06%2C17.94%203.17%2C17.10%203.89%2C14.17%201.80%2C12.00%203.89%2C9.83%203.17%2C6.90%206.06%2C6.06%206.90%2C3.17%209.83%2C3.89%22%20fill%3D%22%23ff6b9d%22%20stroke%3D%22%23ff6b9d%22%20stroke-width%3D%221.6%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%222.4%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20d%3D%22M7.6%2012.3l3%203%206.2-6.6%22%2F%3E%3C%2Fsvg%3E';
  const checkIcon = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><polygon points="12.00,1.80 14.17,3.89 17.10,3.17 17.94,6.06 20.83,6.90 20.11,9.83 22.20,12.00 20.11,14.17 20.83,17.10 17.94,17.94 17.10,20.83 14.17,20.11 12.00,22.20 9.83,20.11 6.90,20.83 6.06,17.94 3.17,17.10 3.89,14.17 1.80,12.00 3.89,9.83 3.17,6.90 6.06,6.06 6.90,3.17 9.83,3.89" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7.6 12.3l3 3 6.2-6.6"/></svg>';
  const pinkCheck = (host) => {
    const v = h('span', { class: 'verified-badge', title: 'Yapify Verified', 'aria-label': 'Yapify Verified', 'data-yf': '1', 'data-yfadd': '1', style: 'display:inline-flex;align-items:center;margin-left:4px;color:#ff6b9d;width:15px;height:15px' });
    v.innerHTML = checkIcon; return v;
  };
  function pinkChecks() {
    if (!BD) return;
    document.querySelectorAll('.verified-badge:not([data-yfadd])').forEach((el) => {
      const m = /[\u00B7\u2022]\s*([\w.-]+)\s*$/.exec(el.getAttribute('aria-label') || el.getAttribute('title') || ''); if (!m) return;
      const ids = BD.users[m[1].toLowerCase()];
      if (ids && ids.includes('verified') && !(el.nextElementSibling && el.nextElementSibling.hasAttribute('data-yfadd'))) el.after(pinkCheck(el));
    });
  }
  const seenUsers = new Set();
  function addBadges() {
    if (!BD) return;
    document.querySelectorAll('.pv-handle').forEach((hd) => {
      const prof = hd.closest('.pv-full,.pv2-modal,[role="dialog"]') || hd.parentElement;
      const leaf = [hd, ...hd.querySelectorAll('*')].find((e) => e.children.length === 0 && /^@[\w.-]{1,40}$/.test(e.textContent.trim()));
      const m = /@([\w.-]{1,40})/.exec(leaf ? leaf.textContent : hd.textContent); if (!m || !prof) return;
      const u = m[1].toLowerCase();
      if ([...prof.querySelectorAll('button')].some((b) => /^edit profile$/i.test(b.textContent.trim()))) {
        try { localStorage.setItem('yf-owner', u === OWNER ? '1' : '0'); localStorage.setItem('yf-me', u); } catch (_) { /* ignore */ }
      }
      const ids = BD.users[u];
      if (!seenUsers.has(u)) { seenUsers.add(u); console.log('[Yapify] profile seen:', u, ids || 'no badges', prof.querySelector('.badge-row') ? '(badge row found)' : '(no badge row)'); }
      if (!ids || !ids.length) return;
      if (ids.includes('verified')) {
        const row = prof.querySelector('.pv-name-row');
        if (row && !row.querySelector('[data-yfadd]')) { const nat = row.querySelector('.verified-badge'); if (nat) nat.after(pinkCheck(nat)); else row.append(pinkCheck(row)); }
      }
      const rest = ids.filter((i) => i !== 'verified'); if (!rest.length) return;
      let br = prof.querySelector('.badge-row');
      if (!br) {
        const chips = prof.querySelector('.pv-chips'); if (!chips) return;
        br = h('span', { class: 'badge-row row' }); chips.prepend(br);
      }
      putBadges(br, u, rest);
    });
  }
  function ownerTab() {
    const nav = document.querySelector('.settings-nav');
    if (!nav) return;
    const ex = nav.querySelector('[data-yf-page="badges"]');
    if (lsGet('yf-owner') !== '1') { if (ex) ex.remove(); return; }
    if (ex || !nav.querySelector('.yf-nav-label')) return;
    nav.append(h('button', { class: 'yf-nav-btn', type: 'button', 'data-yf-page': 'badges', onclick: () => activate('badges') }, icon('star', 16), h('span', {}, 'Badges (Owner)')));
  }
  let EB = null;
  async function badgePage(p) {
    if (lsGet('yf-owner') !== '1') { p.append(h('div', { class: 'yf-card' }, 'Only the Yapify owner account can edit badges.')); return; }
    if (!N || !N.badgesGet) { p.append(h('div', { class: 'yf-card' }, 'Badge editing only works in the desktop app.')); return; }
    const r = await N.badgesGet(); BMETA = r;
    EB = JSON.parse(JSON.stringify(r.data));
    const msg = h('span', { class: 'yf-hint' });
    const say = (t) => { msg.textContent = t; };
    const draw = () => {
      p.textContent = '';
      const types = h('div', { class: 'yf-list' }), users = h('div', { class: 'yf-list' });
      Object.entries(EB.badges).forEach(([id, b]) => {
        const lab = h('input', { type: 'text', value: b.label, placeholder: 'Name' }), ic = h('input', { type: 'text', value: b.icon, placeholder: 'Icon address (https://...)' });
        lab.addEventListener('input', () => { b.label = lab.value; }); ic.addEventListener('input', () => { b.icon = ic.value; delete b.src; }); const ds = h('input', { type: 'text', value: b.desc || '', placeholder: 'Description shown on hover' }); ds.addEventListener('input', () => { b.desc = ds.value; });
        types.append(h('div', { class: 'yf-card2' }, h('div', { class: 'yf-foot' }, h('b', {}, id), h('button', { class: 'yf-btn', type: 'button', onclick: () => { delete EB.badges[id]; Object.values(EB.users).forEach((a, i, all) => { const k = a.indexOf(id); if (k >= 0) a.splice(k, 1); }); draw(); } }, 'Delete')), lab, ds, ic));
      });
      Object.entries(EB.users).forEach(([u, ids]) => {
        users.append(h('div', { class: 'yf-card2' }, h('div', { class: 'yf-foot' }, h('b', {}, '@' + u), h('button', { class: 'yf-btn', type: 'button', onclick: () => { delete EB.users[u]; draw(); } }, 'Remove')),
          h('div', { class: 'yf-bar' }, ...Object.entries(EB.badges).map(([id, b]) => h('label', { class: 'yf-chip', style: 'cursor:pointer;display:inline-flex;gap:4px;align-items:center' },
            h('input', { type: 'checkbox', checked: ids.includes(id) ? '' : null, onchange: (e) => { const a = EB.users[u]; const k = a.indexOf(id); if (e.target.checked && k < 0) a.push(id); if (!e.target.checked && k >= 0) a.splice(k, 1); } }), b.label)))));
      });
      const newId = h('input', { type: 'text', class: 'yf-search', placeholder: 'new badge id (letters/numbers)' }), newUser = h('input', { type: 'text', class: 'yf-search', placeholder: 'username to add' });
      const token = h('input', { type: 'password', class: 'yf-search', placeholder: BMETA.hasToken ? 'GitHub token saved (type a new one to replace, empty + Save to remove)' : 'GitHub token (Contents: write)' });
      p.append(h('h2', { class: 'yf-h' }, icon('star', 22), 'Badges (Owner)'),
        h('p', { class: 'yf-hint' }, 'Edit locally, then Publish so every Yapify user gets it. Publishing needs "badgesRepo" in config.json and your GitHub token; without the token nobody can change shared badges.'),
        h('h3', {}, 'Badge types'), types,
        h('div', { class: 'yf-bar' }, newId, h('button', { class: 'yf-btn', type: 'button', onclick: () => { const id = newId.value.trim().toLowerCase(); if (/^[\w-]{1,32}$/.test(id) && !EB.badges[id]) { EB.badges[id] = { label: id, desc: '', icon: '' }; draw(); } else say('Pick a unique id: letters, numbers, - or _.'); } }, 'Add badge type')),
        h('h3', {}, 'Users'), users,
        h('div', { class: 'yf-bar' }, newUser, h('button', { class: 'yf-btn', type: 'button', onclick: () => { const u = newUser.value.trim().toLowerCase().replace(/^@/, ''); if (u && !EB.users[u]) { EB.users[u] = []; draw(); } } }, 'Add user')),
        h('h3', {}, 'Publish'),
        h('div', { class: 'yf-bar' }, token, h('button', { class: 'yf-btn', type: 'button', onclick: async () => { say((await N.badgesToken(token.value)) ? 'Token saved (encrypted).' : 'Could not store the token on this PC.'); BMETA.hasToken = !!token.value; } }, 'Save token')),
        h('div', { class: 'yf-bar' },
          h('button', { class: 'yf-btn', type: 'button', onclick: async () => { await N.badgesSave(EB); await getBadges(); say('Saved on this PC (only you see it until you publish).'); } }, 'Save locally'),
          h('button', { class: 'yf-btn primary', type: 'button', onclick: async () => { say('Publishing...'); const res = await N.badgesPublish(EB); say(res.ok ? 'Published. Everyone gets it within about 10 minutes.' : 'Failed: ' + res.error); if (res.ok) getBadges(); } }, 'Publish to everyone'),
          h('button', { class: 'yf-btn', type: 'button', onclick: async () => { await N.badgesDiscard(); await getBadges(); say('Local changes discarded.'); activate('badges'); } }, 'Discard local changes'), msg));
    };
    draw();
  }
  PAGES.push({ id: 'badges', icon: 'star', label: 'Badges (Owner)', render: badgePage });

  function showWindow() {
    const old = document.getElementById('yf-win'); if (old) { old.remove(); return; }
    const owner = lsGet('yf-owner') === '1';
    const pages = PAGES.filter((p) => ['themes', 'editor', 'plugins', 'info'].includes(p.id) || (p.id === 'badges' && owner));
    const body = h('div', { class: 'yf-panel', style: 'display:block;position:static;visibility:visible;overflow:auto;flex:1;min-height:0;padding:14px;box-sizing:border-box' });
    const tabs = h('div', { style: 'display:flex;gap:6px;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.03);flex-wrap:wrap' });
    const show = (id) => {
      tabs.querySelectorAll('button').forEach((b) => { b.style.background = b.dataset.id === id ? 'var(--accent,#ff6b9d)' : 'rgba(255,255,255,.07)'; b.style.boxShadow = 'none'; b.style.color = b.dataset.id === id ? 'var(--accent-ink,#111)' : 'var(--text,#fff)'; });
      body.textContent = ''; clearPreview();
      const pg = pages.find((x) => x.id === id);
      try { pg.render(body); } catch (err) { body.append(h('div', { class: 'yf-card' }, 'This page failed to load: ' + err.message)); }
    };
    pages.forEach((pg) => tabs.append(h('button', { type: 'button', 'data-id': pg.id, style: 'all:unset;cursor:pointer;padding:6px 14px;border-radius:8px;font:700 13px system-ui,sans-serif;border:0;transition:background .15s,box-shadow .15s', onclick: () => show(pg.id) }, pg.label)));
    const close = () => { clearPreview(); win.remove(); document.removeEventListener('keydown', esc, true); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    const head = h('div', { style: 'display:flex;align-items:center;gap:10px;padding:12px 16px;cursor:move;user-select:none;border-bottom:1px solid rgba(255,255,255,.08);' },
      h('img', { src: A.icon || '', alt: '', draggable: 'false', style: 'width:22px;height:22px;border-radius:6px' }),
      h('b', { style: 'flex:1;font-size:14px' }, 'Yapify'),
      h('button', { type: 'button', title: 'Reload plugins and themes', style: 'all:unset;cursor:pointer;padding:4px 10px;border-radius:8px;font:600 12px system-ui,sans-serif;border:1px solid var(--border,#fff2)', onclick: () => { if (N && N.reload) N.reload(); } }, 'Reload'),
      h('button', { type: 'button', title: 'Close', style: 'all:unset;cursor:pointer;width:26px;height:26px;text-align:center;line-height:26px;border-radius:8px;font-size:16px', onclick: close }, '\u00D7'));
    const win = h('div', { id: 'yf-win', 'data-yf': '1', 'data-glass': '1', style: 'position:fixed;left:50%;top:7vh;transform:translateX(-50%);width:min(940px,94vw);height:min(680px,86vh);z-index:2147482600;display:flex;flex-direction:column;border-radius:12px;background:rgba(18,18,24,.92);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.12);box-shadow:none;color:#fff;overflow:hidden;resize:both;min-width:420px;min-height:300px' }, head, tabs, body);
    let drag = null;
    head.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const r = win.getBoundingClientRect(); win.style.transform = 'none'; win.style.left = r.left + 'px'; win.style.top = r.top + 'px'; drag = { x: e.clientX - r.left, y: e.clientY - r.top }; head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', (e) => { if (drag) { win.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - drag.x)) + 'px'; win.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - drag.y)) + 'px'; } });
    head.addEventListener('pointerup', () => { drag = null; });
    document.addEventListener('keydown', esc, true);
    document.body.append(win); show(pages[0].id);
  }
  function applyHome() {
    if (!A.icon) return;
    document.querySelectorAll(HOME_SEL).forEach((btn) => {
      let img = btn.querySelector(':scope > .yf-home-icon');
      if (!img) { img = h('img', { class: 'yf-home-icon', alt: '', draggable: 'false', src: A.icon }); btn.append(img); }
      if (!btn.hasAttribute('data-yf-home')) btn.setAttribute('data-yf-home', '1');
    });
  }
  function swapLogo(el) {
    if (el.tagName === 'IMG') {
      if (el.getAttribute('src') !== A.logo) { el.setAttribute('src', A.logo); el.removeAttribute('srcset'); }
      return;
    }
    if (el.hasAttribute('data-yf-done')) return;
    el.setAttribute('data-yf-done', '1');
    el.style.display = 'none';
    el.parentNode.insertBefore(h('img', { class: 'yf-logo', 'data-yf': '1', alt: 'Yapify', draggable: 'false', src: A.logo }), el);
  }
  function applyLogo() {
    if (!A.logo) return;
    document.querySelectorAll(SEARCH_SEL).forEach((input) => {
      let box = input.parentElement;
      for (let i = 0; i < 4 && box; i++, box = box.parentElement) {
        box.querySelectorAll(LOGO_SEL).forEach((el) => {
          if (el.closest(HOME_SEL) || el.closest('[data-yf]') || el.closest('.settings')) return;
          swapLogo(el);
        });
      }
    });
  }

  function tick() { try { ensureStyle(); syncThemes(); runObservers(); injectNav(); ownerTab(); addBadges(); pinkChecks(); applyHome(); applyLogo(); } catch (err) { console.error('[Yapify]', err); } }
  var queued = false;
  let lastTick = 0;
  function schedule() { if (queued) return; queued = true; setTimeout(() => requestAnimationFrame(() => { queued = false; lastTick = performance.now(); tick(); }), Math.max(0, 200 - (performance.now() - lastTick))); }
  const start = () => { new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true }); tick(); };
  if (document.documentElement) start();
  else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); start(); } }).observe(document, { childList: true });

  window.__YAPIFY__ = { version: VERSION, tick, _t: { genCSS, ED, running, pset, observers, PAGES, getSetting, setSetting } };
  window.YAPIFY = {
    version: VERSION,
    inspect, icon, messages, composer,
    open: () => activate('info'),
    /** Lists images/svgs near the top of the page and near search boxes, to pick the right LOGO_SEL. */
    debug() {
      const out = [];
      document.querySelectorAll('img,svg').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < 140 && r.width > 8) out.push({ tag: el.tagName, class: String(el.getAttribute('class')), parent: el.parentElement && String(el.parentElement.className).slice(0, 40), alt: el.getAttribute('alt') || el.getAttribute('aria-label'), src: (el.getAttribute('src') || '').slice(0, 50), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) });
      });
      console.table(out);
      return out;
    },
  };
  console.log('%c[Yapify]', 'color:#ff8fa3;font-weight:700', 'v' + VERSION + ' loaded');
})();

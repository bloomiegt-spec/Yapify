// Draws the overlay list (desktop/overlayWin.js sends it, already checked). Rows are kept per person and only the
// parts that changed are touched, so a "started talking" update changes one class and nothing else.
(() => {
  const MAX_ROWS = 12; // overlayWin.js MAX_ROWS
  const list = document.getElementById('list');
  const root = document.documentElement;
  const rows = new Map(); // id -> { el, av, img, nm, last }
  let moreEl = null;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function icon(cls, d) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', cls);
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
    return s;
  }
  // Mic with a line through it, headphones with a line through it.
  const MIC = 'M12 2a3 3 0 0 0-3 3v5.6l6 6V5a3 3 0 0 0-3-3ZM3.3 2.3 2 3.6l6 6V11a4 4 0 0 0 5.6 3.7l1.5 1.5A6 6 0 0 1 6 11H4a8 8 0 0 0 7 7.9V22h2v-3.1a8 8 0 0 0 3.6-1.4l3.8 3.8 1.3-1.3ZM18 11a6 6 0 0 1-.7 2.8l1.5 1.5A8 8 0 0 0 20 11Z';
  const EAR = 'M3.3 2.3 2 3.6l3 3A9 9 0 0 0 3 12v6a3 3 0 0 0 3 3h2v-8H5v-1a7 7 0 0 1 1.4-4.2L16 19.4V21h2a3 3 0 0 0 1.6-.5l.8.8 1.3-1.3ZM12 3a9 9 0 0 0-4.3 1.1l1.5 1.5A7 7 0 0 1 19 12v1h-3v1.6l5 5V12a9 9 0 0 0-9-9Z';

  function makeRow(p) {
    const el = document.createElement('div');
    el.className = 'row';
    el.setAttribute('role', 'listitem');
    const av = document.createElement('span');
    av.className = 'av';
    const nm = document.createElement('span');
    nm.className = 'nm';
    const ic = document.createElement('span');
    ic.className = 'ic';
    ic.appendChild(icon('mic', MIC));
    ic.appendChild(icon('ear', EAR));
    el.append(av, nm, ic);
    return { el, av, img: null, nm, last: {} };
  }

  function fill(r, p) {
    const l = r.last;
    if (l.name !== p.name) { r.nm.textContent = p.name; l.name = p.name; }
    if (l.avatar !== p.avatar || l.color !== p.color) {
      r.av.textContent = '';
      r.img = null;
      if (p.avatar) {
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.draggable = false;
        img.onerror = () => { if (r.img === img) { img.remove(); r.av.textContent = (p.name || '?').slice(0, 1).toUpperCase(); } };
        img.src = p.avatar;
        r.av.appendChild(img);
        r.img = img;
        r.av.style.background = 'transparent';
      } else {
        r.av.textContent = (p.name || '?').slice(0, 1).toUpperCase();
        r.av.style.background = p.color;
      }
      l.avatar = p.avatar; l.color = p.color;
    }
    const cls = `row${p.talking ? ' talking' : ''}${p.muted ? ' muted' : ''}${p.deafened ? ' deafened' : ''}`;
    if (l.cls !== cls) { r.el.className = cls; l.cls = cls; }
  }

  let look = '';
  window.overlay.onState((s) => {
    if (!s || !Array.isArray(s.people)) return;
    const k = `${s.corner}|${s.size}|${s.opacity}`;
    if (k !== look) {
      look = k;
      root.dataset.corner = s.corner;
      root.dataset.size = s.size;
      list.style.opacity = String(s.opacity);
    }
    const shown = s.talkingOnly ? s.people.filter((p) => p.talking) : s.people;
    const visible = shown.slice(0, MAX_ROWS);
    const extra = shown.length - visible.length + (s.talkingOnly ? 0 : s.more || 0);
    const keep = new Set();
    let at = 0;
    for (const p of visible) {
      keep.add(p.id);
      let r = rows.get(p.id);
      if (!r) { r = makeRow(p); rows.set(p.id, r); }
      fill(r, p);
      if (list.children[at] !== r.el) list.insertBefore(r.el, list.children[at] ?? null);
      at++;
    }
    for (const [id, r] of rows) if (!keep.has(id)) { r.el.remove(); rows.delete(id); }
    if (extra > 0) {
      if (!moreEl) { moreEl = document.createElement('div'); moreEl.className = 'more'; }
      const t = `+${extra} more`;
      if (moreEl.textContent !== t) moreEl.textContent = t;
      if (list.lastChild !== moreEl) list.appendChild(moreEl);
    } else if (moreEl) { moreEl.remove(); moreEl = null; }
  });
})();

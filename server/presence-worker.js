// Yapify presence server: a tiny free Cloudflare Worker that remembers "who is listening to what" for a few minutes.
// Deploy steps are in README.txt. It stores only: username, song title, artist, and when the song ends.
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
const NAME = /^[\w.-]{1,40}$/;

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST' } });
    if (env.KEY && req.headers.get('X-Yapify-Key') !== env.KEY) return json({ error: 'key' }, 401);
    const url = new URL(req.url);
    if (url.pathname !== '/np') return json({ ok: true });
    if (req.method === 'GET') {
      const u = (url.searchParams.get('u') || '').toLowerCase();
      if (!NAME.test(u)) return json(null);
      const v = await env.NP.get('np:' + u, 'json');
      return json(v && v.until > Date.now() ? v : null);
    }
    if (req.method === 'POST') {
      let b; try { b = await req.json(); } catch (_) { return json({ error: 'bad json' }, 400); }
      const user = String(b.user || '').toLowerCase();
      if (!NAME.test(user)) return json({ error: 'user' }, 400);
      const now = Date.now(), until = Number(b.until) || 0;
      if (!b.title || until <= now) { await env.NP.delete('np:' + user); return json({ ok: true }); }
      const rec = { title: String(b.title).slice(0, 120), artist: String(b.artist || '').slice(0, 120), until: Math.min(until, now + 15 * 60 * 1000) };
      await env.NP.put('np:' + user, JSON.stringify(rec), { expirationTtl: Math.max(60, Math.ceil((rec.until - now) / 1000)) });
      return json({ ok: true });
    }
    return json({ error: 'method' }, 405);
  },
};

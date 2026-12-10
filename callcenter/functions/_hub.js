// Staff accounts live in the CareDesk Link hub (Cloudflare Durable Object). HUB_URL + HUB_KEY are the same variables the booking proxy already uses.
export const hubOn = (env) => !!(env.HUB_URL && env.HUB_KEY);
const base = (env) => String(env.HUB_URL).replace(/\/+$/, '');
export async function hubAgents(env, path, { method = 'GET', body, admin, ms = 8000 } = {}) {
  const headers = { 'Content-Type': 'application/json', ...(admin ? { 'X-Admin-Key': admin } : { 'X-Hub-Key': env.HUB_KEY }) };
  const r = await fetch(base(env) + '/v1/agents' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  let j = null; try { j = await r.json(); } catch { /* not JSON */ }
  return { status: r.status, body: j || { ok: false, error: 'bad hub response' } };
}
// Active agents are cached 60 s. Returns true/false, or null when the hub has no agents yet / is unreachable (the caller then uses the older sources; nobody is locked out by an outage).
const cache = new Map();
export async function hubActive(env, email) {
  email = String(email || '').toLowerCase(); const c = cache.get(email); if (c && Date.now() - c.t < 60000) return c.v;
  let v = null; try { const r = await hubAgents(env, '/check?email=' + encodeURIComponent(email), { ms: 5000 }); if (r.status === 200 && r.body.ok) v = r.body.open || typeof r.body.active !== 'boolean' ? null : r.body.active; else if (c) v = c.v; } catch { if (c) v = c.v; }
  cache.set(email, { t: Date.now(), v }); return v;
}
export const _resetHub = () => cache.clear();

import { json, whoami, getCenters } from '../_lib.js';
// Authenticated proxy to the clinics' CareDesk API. The API keys live only in Cloudflare variables (BABIL_URL/BABIL_KEY/NAJAF_URL/NAJAF_KEY, never in the browser)
// Routes: GET /api/centers · GET /api/<center>/doctors · GET|POST /api/<center>/appointments · PATCH /api/<center>/appointments/<id>
const ALLOW = [['GET', /^doctors$/], ['GET', /^appointments$/], ['POST', /^appointments$/], ['PATCH', /^appointments\/\d+$/]];
const TYPES = new Set(['therapy']);

export async function onRequest({ request, env, params }) {
  const me = await whoami(request, env); if (!me) return json({ ok: false, error: 'unauthorized' }, 401);
  const hub = env.HUB_URL && env.HUB_KEY ? { base: String(env.HUB_URL).replace(/\/+$/, ''), headers: { 'X-Hub-Key': env.HUB_KEY } } : null; // CareDesk Link: the clinics connect OUT to the hub, no per-centre URL/key needed
  const [id, ...rest] = [].concat(params.path || []); const sub = rest.join('/');
  let centers = []; if (hub) { if (id === 'centers') { try { centers = (await (await fetch(hub.base + '/v1/centers', { headers: hub.headers, signal: AbortSignal.timeout(8000) })).json()).data || []; } catch { return json({ ok: false, error: 'الخدمة غير متاحة' }, 502); } } else if (/^[a-z0-9_-]{2,30}$/.test(String(id))) centers = [{ id }]; } else centers = getCenters(env); // hub mode: the hub itself rejects unknown centres
  if (id === 'centers' && request.method === 'GET') return json({ ok: true, data: centers.map((c) => ({ id: c.id, name: c.name })) });
  const c = centers.find((x) => x.id === id); if (!c) return json({ ok: false, error: 'unknown center' }, 404);
  if (!ALLOW.some(([m, re]) => m === request.method && re.test(sub))) return json({ ok: false, error: 'not allowed' }, 405);
  const url = new URL(request.url); const init = { method: request.method, headers: { ...(hub ? hub.headers : { Authorization: 'Bearer ' + c.key }), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(hub ? 20000 : 15000) };
  if (request.method !== 'GET') {
    let b; try { b = await request.json(); } catch { return json({ ok: false, error: 'invalid JSON' }, 400); }
    b = { ...b, agent: me.n }; delete b.addedBy; if (b.type && !TYPES.has(b.type)) delete b.type; // the agent name always comes from the signed session
    init.body = JSON.stringify(b);
  }
  try { const r = await fetch(hub ? `${hub.base}/v1/c/${c.id}/api/${sub}${url.search}` : `${String(c.url).replace(/\/+$/, '')}/api/${sub}${url.search}`, init); return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); }
  catch { return json({ ok: false, error: hub ? 'الخدمة غير متاحة' : 'المركز غير متصل حالياً' }, 502); }
}

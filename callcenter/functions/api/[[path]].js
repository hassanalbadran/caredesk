import { json, whoami, getCenters } from '../_lib.js';
import { storeOn, store, mirror, rowsSig, agentActive } from '../_store.js';
// Authenticated proxy to the clinics' CareDesk API. The API keys live only in Cloudflare variables (BABIL_URL/BABIL_KEY/NAJAF_URL/NAJAF_KEY, never in the browser)
// Routes: GET /api/centers · GET /api/<center>/doctors · GET|POST /api/<center>/appointments · PATCH /api/<center>/appointments/<id>
const ALLOW = [['GET', /^doctors$/], ['GET', /^appointments$/], ['POST', /^appointments$/], ['PATCH', /^appointments\/\d+$/]];
const TYPES = new Set(['therapy']);

export async function onRequest({ request, env, params, waitUntil }) {
  const me = await whoami(request, env); if (!me) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!(await agentActive(env, me.e))) return json({ ok: false, error: 'unauthorized' }, 401); // موقوف من ورقة CC_Agents
  const bg = (p) => { const q = Promise.resolve(p).catch(() => {}); if (waitUntil) waitUntil(q); return q; };
  const hub = env.HUB_URL && env.HUB_KEY ? { base: String(env.HUB_URL).replace(/\/+$/, ''), headers: { 'X-Hub-Key': env.HUB_KEY } } : null; // CareDesk Link: the clinics connect OUT to the hub, no per-centre URL/key needed
  const [id, ...rest] = [].concat(params.path || []); const sub = rest.join('/');
  let centers = []; if (hub) { if (id === 'centers') { try { centers = (await (await fetch(hub.base + '/v1/centers', { headers: hub.headers, signal: AbortSignal.timeout(8000) })).json()).data || []; } catch { return json({ ok: false, error: 'الخدمة غير متاحة' }, 502); } } else if (/^[a-z0-9_-]{2,30}$/.test(String(id))) centers = [{ id }]; } else centers = getCenters(env); // hub mode: the hub itself rejects unknown centres
  if (id === 'centers' && request.method === 'GET') return json({ ok: true, data: centers.map((c) => ({ id: c.id, name: c.name })) });
  if (sub === 'status' && request.method === 'GET') {
    if (!hub) return json({ ok: true, data: { online: false, queued: 0, queueLimit: 50, devices: [], mode: 'direct-api', message: 'Hub diagnostics are only available in Hub mode.' } });
    let known = false; try { const cs = await fetch(hub.base + '/v1/centers', { headers: hub.headers, signal: AbortSignal.timeout(5000) }); const cj = await cs.json(); known = !!cs.ok && (cj.data || []).some((x) => x.id === id); } catch { return json({ ok: false, error: 'hub unreachable' }, 502); }
    if (!known) return json({ ok: false, error: 'unknown center' }, 404);
    const r = await fetch(`${hub.base}/v1/c/${id}/queue`, { headers: hub.headers, signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (!r) return json({ ok: false, error: 'hub unreachable' }, 502);
    const j = await r.json().catch(() => null); return j ? json(j, r.status) : json({ ok: false, error: 'bad hub response' }, 502);
  }
  const c = centers.find((x) => x.id === id); if (!c) return json({ ok: false, error: 'unknown center' }, 404);
  if (!ALLOW.some(([m, re]) => m === request.method && re.test(sub))) return json({ ok: false, error: 'not allowed' }, 405);
  const url = new URL(request.url); const init = { method: request.method, headers: { ...(hub ? hub.headers : { Authorization: 'Bearer ' + c.key }), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(hub ? 20000 : 15000) };
  if (request.method !== 'GET') {
    let b; try { b = await request.json(); } catch { return json({ ok: false, error: 'invalid JSON' }, 400); }
    b = { ...b, agent: me.n, source: 'callcenter', callCenterId: String(env.CALLCENTER_ID || 'callcenter') }; delete b.addedBy; if (b.type && !TYPES.has(b.type)) delete b.type; // the agent name always comes from the signed session
    init.body = JSON.stringify(b);
  }
  let st, text; try { const r = await fetch(hub ? `${hub.base}/v1/c/${c.id}/api/${sub}${url.search}` : `${String(c.url).replace(/\/+$/, '')}/api/${sub}${url.search}`, init); st = r.status; text = await r.text(); } catch { st = 0; }
  const reply = (s, t) => new Response(t, { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (storeOn(env)) { try { const x = await withStore(env, c.id, request.method, sub, url, st, text, init, me, bg); if (x) return x; } catch { /* الأرشيف اختياري: نرجع للرد الأصلي */ } }
  if (!st) return json({ ok: false, error: hub ? 'الخدمة غير متاحة' : 'المركز غير متصل حالياً' }, 502);
  return reply(st, text);
}

// ---- الأرشيف: يعكس ما يأتي من المراكز، ويحلّ محلّها عند الانقطاع ----
const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };
async function withStore(env, center, method, sub, url, st, text, init, me, bg) {
  const j = st ? parse(text) : null, live = st === 200 && j && j.ok && !j.offline && !j.cached;
  const out = (o) => json({ ok: true, ...o });
  if (method === 'GET' && sub === 'appointments') {
    const q = url.searchParams, date = q.get('date'), from = date || q.get('from'), to = date || q.get('to'); if (!from || !to) return null;
    if (live && Array.isArray(j.data)) {
      const delivered = [...new Set(j.data.map((x) => String(x.clientId || '')).filter(Boolean))];
      if (delivered.length) bg(store(env, { op: 'markDelivered', center, ids: delivered }, 8000));
      bg(mirror(env, 'a|' + center + '|' + from + '|' + to, rowsSig(j.data), { op: 'put', center, from, to, rows: j.data }));
      return null;
    }
    const down = !st || st >= 500 || (st === 200 && j && j.offline); if (!down) return null;
    const arch = (await store(env, { op: 'get', center, from, to }, 8000)).rows || []; const mine = new Map(arch.map((x) => [String(x.id), x]));
    for (const x of (j && Array.isArray(j.data) ? j.data : [])) mine.set(String(x.id), x); // ما عند الهَب (المنتظر) أحدث من الأرشيف
    return out({ data: [...mine.values()], offline: true, archive: true });
  }
  if (method === 'GET' && sub === 'doctors') {
    if (live && Array.isArray(j.data)) { bg(mirror(env, 'd|' + center, JSON.stringify(j.data), { op: 'doctorsPut', center, list: j.data })); return null; }
    if (st === 200 && j && j.ok) return null; // نسخة الهَب نفسها
    const d = await store(env, { op: 'doctorsGet', center }, 8000); if (!d.list) return null;
    return out({ data: d.list, cached: true, cachedAt: d.at, archive: true });
  }
  if (method === 'POST' && sub === 'appointments' && ((st === 202 && j && j.queued) || (st === 429 && j && j.code === 'QUEUE_FULL'))) { // archived idempotent pending even when the hub FIFO is full
    const b = parse(init.body) || {}, cid = String(b.clientId || ''); if (!/^[\w-]{6,40}$/.test(cid) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return null;
    bg(store(env, { op: 'put', center, rows: [{ id: cid, pending: true, queued: st === 202 && !!j.queued, queue_full: st === 429, doctor_id: Number(b.doctorId) || 0, patient_name: String(b.patientName || b.name || ''), phone: String(b.phone || ''), age: b.age == null ? null : b.age, address: String(b.address || ''), date: b.date, seq: null, status: 'pending', wait_seconds: 0, added_by: me.n || '', missing: [], kind: b.type === 'therapy' ? 'therapy' : 'doctor', time: String(b.time || '') }] }, 20000));
    if (st === 429) return json({ ok: false, error: 'تم حفظ الحجز في الأرشيف المحلي لكن طابور Hub ممتلئ؛ أعد الإرسال بعد إعادة الاتصال', queued: true, archived: true, queueFull: true, data: { id: cid, seq: null, missing: [] } }, 503);
  }
  return null;
}

import { json, body, hub, hubOn, why } from '../../_lib.js';
// The owner's door to therapist accounts. The browser sends the hub's ADMIN_KEY in X-Admin-Key; it is forwarded to the hub, which is the only place that checks it.
// Nothing is stored here and no key is kept in this site. Routes: GET accounts | POST accounts | DELETE accounts | GET staff?center= | GET centers
const bad = new Map(); const MAX = 8, LOCK = 10 * 60000; // best-effort per-instance brake on wrong keys (the hub is the real judge)
const ID = /^[a-z0-9_-]{2,30}$/;
export async function onRequest({ request, env, params }) {
  if (!hubOn(env)) return json({ ok: false, error: 'HUB_URL / TH_KEY غير مضبوطين في Pages' }, 500);
  const admin = String(request.headers.get('X-Admin-Key') || '').trim(); if (!admin || admin.length > 200) return json({ ok: false, error: 'أدخل مفتاح الإدارة' }, 401);
  const ip = request.headers.get('CF-Connecting-IP') || 'x'; const f = bad.get(ip); if (f && f.n >= MAX && Date.now() - f.t < LOCK) return json({ ok: false, error: 'محاولات كثيرة، أعد المحاولة بعد قليل' }, 429);
  const route = [].concat(params.path || [])[0], m = request.method, q = new URL(request.url).searchParams; const H = { 'X-Admin-Key': admin };
  let path, method = 'GET', payload;
  if (route === 'centers' && m === 'GET') { // the centre list is not secret-protected on the hub, so the check of the key happens on the accounts call below
    path = '/v1/centers';
  } else if (route === 'accounts' && m === 'GET') path = '/v1/therapists';
  else if (route === 'accounts' && (m === 'POST' || m === 'DELETE')) {
    const b = await body(request); const email = String(b.email || '').trim().toLowerCase(); if (!email) return json({ ok: false, error: 'البريد مطلوب' }, 400);
    method = m; path = '/v1/therapists';
    if (m === 'DELETE') payload = { email };
    else {
      payload = { email, name: String(b.name || '').trim().slice(0, 60) || undefined, active: b.active === undefined ? undefined : !!b.active };
      if (b.password) payload.password = String(b.password).slice(0, 200);
      if (Array.isArray(b.links)) payload.links = b.links.filter((l) => l && ID.test(String(l.center)) && Number(l.id) > 0).map((l) => ({ center: String(l.center), kind: 'therapist', id: Number(l.id) }));
    }
  } else if (route === 'staff' && m === 'GET') { const c = q.get('center') || ''; if (!ID.test(c)) return json({ ok: false, error: 'centre required' }, 400); path = '/v1/therapists/staff?center=' + encodeURIComponent(c); }
  else return json({ ok: false, error: 'not found' }, 404);
  let r; try { r = await hub(env, path, payload, 15000, { method, headers: H }); } catch (e) { return json({ ok: false, error: 'تعذر الاتصال بالهب', detail: why(e) }, 502); }
  if (r.status === 401) { bad.set(ip, { n: (f && Date.now() - f.t < LOCK ? f.n : 0) + 1, t: Date.now() }); return json({ ok: false, error: r.body.error === 'ADMIN_KEY is not set on the hub' ? 'ADMIN_KEY غير مضبوط في الهب' : 'مفتاح الإدارة غير صحيح' }, 401); }
  if (r.status === 200 && route !== 'centers') bad.delete(ip);
  return json(r.body, r.status);
}

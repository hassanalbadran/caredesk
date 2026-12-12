import { json, body, mint, hub, hubOn, centerNames, why } from '../_lib.js';
const MAX_FAILS = 6, LOCK_MS = 10 * 60000; const fails = new Map(); // best-effort per-instance throttle; the hub enforces the real lockout per account

// POST /auth/login {email, password} -> {token, name, email, centers:[{id,name}]}
export async function onRequestPost({ request, env }) {
  if (!env.SESSION_SECRET) return json({ ok: false, error: 'SESSION_SECRET غير مضبوط في Cloudflare' }, 500);
  if (!hubOn(env)) return json({ ok: false, error: 'HUB_URL / TH_KEY غير مضبوطين' }, 500);
  const b = await body(request); const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  const f = fails.get(email); if (f && f.n >= MAX_FAILS && Date.now() - f.t < LOCK_MS) return json({ ok: false, error: 'محاولات كثيرة، أعد المحاولة بعد قليل' }, 429);
  if (!email || !pw || pw.length > 200) return json({ ok: false, error: 'أدخل البريد وكلمة المرور' }, 400);
  let r; try { r = await hub(env, '/v1/therapists/login', { email, password: pw }); } catch (e) { return json({ ok: false, error: 'تعذر الاتصال بالخدمة، حاول لاحقاً', detail: why(e) }, 502); }
  if (r.status === 429) return json({ ok: false, error: r.body.error || 'محاولات كثيرة' }, 429);
  if (r.status !== 200 || !r.body.ok) { fails.set(email, { n: (f && Date.now() - f.t < LOCK_MS ? f.n : 0) + 1, t: Date.now() }); return json({ ok: false, error: 'البريد أو كلمة المرور غير صحيحة' }, 401); }
  fails.delete(email); const links = r.body.links || []; if (!links.length) return json({ ok: false, error: 'حسابك غير مربوط بملف معالج بعد. راجع المسؤول.' }, 403);
  const names = await centerNames(env);
  return json({ ok: true, token: await mint(env, { email, name: r.body.name }), name: r.body.name, email, centers: links.map((l) => ({ id: l.center, name: names.get(l.center) || l.center })) });
}

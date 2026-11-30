import { json, body, same, session, parseAgents } from '../_lib.js';
const MAX_FAILS = 5, LOCK_MS = 15 * 60000; const fails = new Map(); // best-effort per-instance throttle

// POST /auth/login {email, password} -> {token, name, email}
export async function onRequestPost({ request, env }) {
  if (!env.SESSION_SECRET) return json({ ok: false, error: 'SESSION_SECRET غير مضبوط في Cloudflare' }, 500);
  const b = await body(request); const email = String(b.email || '').trim().toLowerCase(); const pw = String(b.password || '');
  const f = fails.get(email); if (f && f.n >= MAX_FAILS && Date.now() - f.t < LOCK_MS) return json({ ok: false, error: 'محاولات كثيرة، أعد المحاولة بعد 15 دقيقة' }, 429);
  const a = parseAgents(env).find((x) => x.email === email);
  if (!a || !pw || pw.length > 200 || !same(pw, a.password)) { fails.set(email, { n: (f && Date.now() - f.t < LOCK_MS ? f.n : 0) + 1, t: Date.now() }); return json({ ok: false, error: 'البريد أو كلمة المرور غير صحيحة' }, 401); }
  fails.delete(email);
  return json({ ok: true, token: await session(env, { email, name: a.name }), name: a.name, email, must: false });
}

import { EMAIL, json, body, hashPassword, same, session } from '../_lib.js';
const MAX_FAILS = 5, LOCK_S = 900;

// POST /auth/login {email, password} -> {token, name, email, must}
export async function onRequestPost({ request, env }) {
  const b = await body(request); const email = String(b.email || '').trim().toLowerCase(); const pw = String(b.password || '');
  if (!EMAIL.test(email) || !pw || pw.length > 200) return json({ ok: false, error: 'البريد أو كلمة المرور غير صحيحة' }, 401);
  const rl = 'rl:' + email; const fails = Number(await env.USERS.get(rl)) || 0; if (fails >= MAX_FAILS) return json({ ok: false, error: 'محاولات كثيرة، أعد المحاولة بعد 15 دقيقة' }, 429);
  const u = await env.USERS.get('user:' + email, 'json');
  const hash = await hashPassword(pw, u ? u.salt : 'AAAAAAAAAAAAAAAAAAAAAA'); // same cost for unknown users
  if (!u || !same(hash, u.hash)) { await env.USERS.put(rl, String(fails + 1), { expirationTtl: LOCK_S }); return json({ ok: false, error: 'البريد أو كلمة المرور غير صحيحة' }, 401); }
  await env.USERS.delete(rl);
  return json({ ok: true, token: await session(env, { email, name: u.name, must: u.must }), name: u.name, email, must: !!u.must });
}

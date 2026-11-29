import { json, body, whoami, hashPassword, newSalt, same, session } from '../_lib.js';

// POST /auth/password {oldPassword, newPassword}  (Bearer token) -> new token with must=false
export async function onRequestPost({ request, env }) {
  const me = await whoami(request, env); if (!me) return json({ ok: false, error: 'unauthorized' }, 401);
  const b = await body(request); const np = String(b.newPassword || ''); const op = String(b.oldPassword || '');
  if (np.length < 8 || np.length > 200) return json({ ok: false, error: 'كلمة المرور الجديدة 8 أحرف على الأقل' }, 400);
  if (np === op) return json({ ok: false, error: 'اختر كلمة مرور مختلفة عن المؤقتة' }, 400);
  const u = await env.USERS.get('user:' + me.e, 'json'); if (!u || !same(await hashPassword(op, u.salt), u.hash)) return json({ ok: false, error: 'كلمة المرور الحالية غير صحيحة' }, 401);
  const salt = newSalt(); await env.USERS.put('user:' + me.e, JSON.stringify({ ...u, salt, hash: await hashPassword(np, salt), must: false }));
  return json({ ok: true, token: await session(env, { email: me.e, name: u.name, must: false }), name: u.name, email: me.e, must: false });
}

import { json, body, whoami, session } from '../_lib.js';
import { hubOn, hubAgents } from '../_hub.js';

// POST /auth/password {oldPassword, newPassword} (signed-in agent) -> new token. Accounts live in the hub registry.
export async function onRequestPost({ request, env }) {
  const me = await whoami(request, env); if (!me) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!hubOn(env)) return json({ ok: false, error: 'تغيير كلمة المرور يتم من لوحة الحسابات' }, 400);
  const d = await body(request); const oldPassword = String(d.oldPassword || ''), newPassword = String(d.newPassword || '');
  if (!oldPassword || newPassword.length < 6 || newPassword.length > 200) return json({ ok: false, error: 'كلمة المرور الجديدة 6 أحرف على الأقل' }, 400);
  let r; try { r = await hubAgents(env, '/password', { method: 'POST', body: { email: me.e, oldPassword, newPassword } }); } catch { return json({ ok: false, error: 'الخدمة غير متاحة' }, 502); }
  if (r.status !== 200 || !r.body.ok) return json({ ok: false, error: r.body.error || 'تعذر التغيير' }, r.status === 401 || r.status === 429 ? r.status : 400);
  return json({ ok: true, token: await session(env, { email: me.e, name: me.n }), name: me.n, email: me.e, must: false });
}

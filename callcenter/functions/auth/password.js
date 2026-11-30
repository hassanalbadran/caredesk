import { json, body, whoami, same, session } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  try {
    const data = await body(request);
    const userEmail = String(data.email || '').toLowerCase().trim();
    const oldPassword = String(data.oldPassword || '');
    const newPassword = String(data.newPassword || '');

    if (!userEmail || !oldPassword || !newPassword) {
      return json({ ok: false, error: 'كل الحقول مطلوبة' }, 400);
    }

    const agentsRaw = env.AGENTS || '';
    const agents = agentsRaw.split('\n').map(a => a.trim()).filter(Boolean);
    let agentIndex = -1;
    let agentParts = null;

    for (let i = 0; i < agents.length; i++) {
      const parts = agents[i].split('|');
      if (parts[0] && parts[0].toLowerCase().trim() === userEmail) {
        agentIndex = i;
        agentParts = parts;
        break;
      }
    }

    if (agentIndex === -1 || agentParts[1] !== oldPassword) {
      return json({ ok: false, error: 'كلمة المرور الحالية غير صحيحة' }, 401);
    }

    return json({ ok: false, error: 'تغيير كلمة المرور يتم من خلال إعدادات Cloudflare (تعديل متغير AGENTS)' }, 400);

  } catch (err) {
    return json({ ok: false, error: 'Server error: ' + err.message }, 500);
  }
}
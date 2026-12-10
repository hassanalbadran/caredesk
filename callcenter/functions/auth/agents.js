import { json, body } from '../_lib.js';
import { hubOn, hubAgents } from '../_hub.js';

// Owner-only agents admin. The admin key is typed on /agents.html and never stored; it is forwarded to the hub, which checks it.
const go = async (env, request, path, method, b) => {
  if (!hubOn(env)) return json({ ok: false, error: 'HUB_URL/HUB_KEY غير مضبوطين' }, 500);
  const admin = request.headers.get('X-Admin-Key') || ''; if (!admin) return json({ ok: false, error: 'unauthorized' }, 401);
  try { const r = await hubAgents(env, path, { method, body: b, admin }); return json(r.body, r.status); } catch { return json({ ok: false, error: 'hub unreachable' }, 502); }
};
export const onRequestGet = ({ request, env }) => go(env, request, '', 'GET');
export const onRequestPost = async ({ request, env }) => go(env, request, '', 'POST', await body(request));
export const onRequestDelete = async ({ request, env }) => go(env, request, '', 'DELETE', await body(request));

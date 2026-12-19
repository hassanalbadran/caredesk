import { json, body, whoami, hub, hubOn } from '../_lib.js';
// POST /api/<command>?center=<id>  — the therapist app's only door to the clinic. The hub fills in WHICH therapist from the account; nothing here can name another one.
const CMDS = new Set(['thWeek', 'thToday', 'thWaiting', 'thFinished', 'thSession', 'thAct', 'pushRegister', 'pushUnregister']);
const ACTIONS = new Set(['start', 'finish', 'reset', 'add']);
export async function onRequestPost({ request, env, params }) {
  const me = await whoami(request, env); if (!me) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!hubOn(env)) return json({ ok: false, error: 'hub not configured' }, 500);
  const cmd = [].concat(params.path || [])[0]; if (!CMDS.has(cmd)) return json({ ok: false, error: 'not found' }, 404);
  const center = new URL(request.url).searchParams.get('center') || ''; if (!/^[a-z0-9_-]{2,30}$/.test(center)) return json({ ok: false, error: 'centre required' }, 400);
  const b = await body(request); const args = {};
  if (b.id != null) args.id = Number(b.id) || 0; if (b.from != null) args.from = String(b.from).slice(0, 10);
  if (cmd === 'pushRegister' || cmd === 'pushUnregister') args.token = String(b.token || '').slice(0, 400);
  if (cmd === 'thAct') { if (!ACTIONS.has(b.action)) return json({ ok: false, error: 'bad action' }, 400); args.action = b.action; if (b.minutes != null) args.minutes = Math.max(-60, Math.min(120, Math.round(Number(b.minutes)) || 0)); }
  let r; try { r = await hub(env, '/v1/th', { email: me.e, center, cmd, args }, 12000); } catch { return json({ ok: false, error: 'offline' }, 502); }
  if (r.status === 401) return json({ ok: false, error: 'unauthorized' }, 401);
  return json(r.body, r.status);
}

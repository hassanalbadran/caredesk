import { json, whoami, mint, hub, hubOn, centerNames, REFRESH_AFTER_DAYS } from '../_lib.js';
// GET /auth/me -> the account's name and centres, and a fresh token once the current one is a month old (so an active therapist is never signed out)
export async function onRequestGet({ request, env }) {
  const me = await whoami(request, env); if (!me) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!hubOn(env)) return json({ ok: false, error: 'hub not configured' }, 500);
  let r; try { r = await hub(env, '/v1/therapists/check?email=' + encodeURIComponent(me.e)); } catch { return json({ ok: true, offline: true, name: me.n, email: me.e }); } // a hub outage must not sign anyone out
  if (r.status === 401 || (r.body && r.body.active === false)) return json({ ok: false, error: 'unauthorized' }, 401);
  const names = await centerNames(env); const out = { ok: true, name: me.n, email: me.e, centers: (r.body.links || []).map((l) => ({ id: l.center, name: names.get(l.center) || l.center })) };
  if (Date.now() - (me.iat || 0) > REFRESH_AFTER_DAYS * 864e5) out.token = await mint(env, { email: me.e, name: me.n });
  return json(out);
}

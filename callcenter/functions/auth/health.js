import { json, parseAgents, getCenters } from '../_lib.js';
import { storeOn, store } from '../_store.js';
import { hubOn } from '../_hub.js';
// GET /auth/health -> shows what is configured (never the values). Open it in the browser to debug the Cloudflare settings.
export async function onRequestGet({ env }) {
  const centers = getCenters(env); let st = { configured: storeOn(env) }; if (st.configured) { try { const i = await store(env, { op: 'info' }, 8000); st = { ...st, ok: true, agentsInSheet: i.agents, bookings: i.bookings }; } catch (e) { st = { ...st, ok: false, error: String(e.message).slice(0, 60) }; } }
  return json({ ok: true, store: st, hub: hubOn(env), sessionSecret: !!env.SESSION_SECRET && String(env.SESSION_SECRET).length >= 16, agents: parseAgents(env).map((a) => a.email), centers: centers.map((c) => ({ id: c.id, name: c.name, url: c.url, hasKey: !!c.key })) });
}

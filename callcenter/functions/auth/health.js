import { json, parseAgents, getCenters } from '../_lib.js';
// GET /auth/health -> shows what is configured (never the values). Open it in the browser to debug the Cloudflare settings.
export async function onRequestGet({ env }) {
  const centers = getCenters(env);
  return json({ ok: true, sessionSecret: !!env.SESSION_SECRET && String(env.SESSION_SECRET).length >= 16, agents: parseAgents(env).map((a) => a.email), centers: centers.map((c) => ({ id: c.id, name: c.name, url: c.url, hasKey: !!c.key })) });
}

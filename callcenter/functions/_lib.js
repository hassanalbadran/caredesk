// Shared helpers for the Pages Functions (not routed: file name starts with "_").
const enc = new TextEncoder();
export const SESSION_DAYS = 30;

export const b64u = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const r = atob(s); const b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; };
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const hmacKey = (secret) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
export async function signToken(secret, payload) { const body = b64u(enc.encode(JSON.stringify(payload))); return body + '.' + b64u(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body))); }
export async function verifyToken(secret, token) {
  const [body, sig] = String(token || '').split('.'); if (!body || !sig || !secret) return null;
  const good = b64u(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body))); if (!same(good, sig)) return null;
  try { const p = JSON.parse(new TextDecoder().decode(unb64u(body))); return p.exp > Date.now() ? p : null; } catch { return null; }
}
export const session = (env, u) => signToken(env.SESSION_SECRET, { e: u.email, n: u.name, m: false, exp: Date.now() + SESSION_DAYS * 864e5 });
export async function whoami(request, env) { const h = request.headers.get('Authorization') || ''; return h.startsWith('Bearer ') ? verifyToken(env.SESSION_SECRET, h.slice(7).trim()) : null; }
export const body = async (request) => { try { return await request.json(); } catch { return {}; } };

// ---- settings (all plain Cloudflare variables/secrets, no KV) ----
// AGENTS: one agent per line:  email|password|Full name      (lines may also be separated by ;)
export function parseAgents(env) {
  return String(env.AGENTS || '').split(/[\r\n;]+/).map((l) => l.trim()).filter(Boolean).map((l) => { const [email, password, ...n] = l.split('|'); return { email: String(email || '').trim().toLowerCase(), password: String(password || '').trim(), name: n.join('|').trim() || String(email || '').split('@')[0] }; }).filter((a) => a.email && a.password);
}
// Centers: either BABIL_URL/BABIL_KEY/NAJAF_URL/NAJAF_KEY, or a CENTERS JSON array (for more than two centers)
export function getCenters(env) {
  let list = []; if (env.CENTERS) { try { list = JSON.parse(env.CENTERS); } catch { list = []; } }
  const pre = [['babil', 'مركز بابل', 'BABIL'], ['najaf', 'مركز النجف', 'NAJAF']];
  for (const [id, name, P] of pre) if (env[P + '_URL'] && env[P + '_KEY'] && !list.some((c) => c.id === id)) list.push({ id, name, url: String(env[P + '_URL']).trim(), key: String(env[P + '_KEY']).trim() });
  return list;
}

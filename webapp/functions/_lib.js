// Shared helpers for the Pages Functions (not routed: the file name starts with "_").
const enc = new TextEncoder();
export const SESSION_DAYS = 365; // therapists stay signed in on their own phone for a year; the owner can switch an account off at any time (checked on every request)
export const REFRESH_AFTER_DAYS = 30;
export const b64u = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const r = atob(s); const b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; };
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const key = (secret) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
export async function signToken(secret, payload) { const body = b64u(enc.encode(JSON.stringify(payload))); return body + '.' + b64u(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body))); }
export async function verifyToken(secret, token) {
  const [body, sig] = String(token || '').split('.'); if (!body || !sig || !secret) return null;
  if (!same(b64u(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body))), sig)) return null;
  try { const p = JSON.parse(new TextDecoder().decode(unb64u(body))); return p.exp > Date.now() ? p : null; } catch { return null; }
}
export const mint = (env, u, now = Date.now()) => signToken(env.SESSION_SECRET, { e: u.email, n: u.name, iat: now, exp: now + SESSION_DAYS * 864e5 });
export async function whoami(request, env) { const h = request.headers.get('Authorization') || ''; return h.startsWith('Bearer ') ? verifyToken(env.SESSION_SECRET, h.slice(7).trim()) : null; }
export const body = async (request) => { try { return await request.json(); } catch { return {}; } };
// Values pasted into the Cloudflare dashboard often carry a stray space, newline or quotes; a bad character in a header makes fetch() throw,
// which used to surface as "cannot reach the service". Clean them once, here.
const clean = (v) => String(v == null ? '' : v).trim().replace(/^["']+|["']+$/g, '').trim();
export const hubUrl = (env) => { let u = clean(env.HUB_URL).replace(/\/+$/, ''); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u; return u; };
export const hubKey = (env) => clean(env.TH_KEY) || clean(env.HUB_KEY); // TH_KEY (the therapist-site key) wins; HUB_KEY still works
export const hubOn = (env) => !!(hubUrl(env) && hubKey(env));
export async function hub(env, path, b, ms = 9000, extra = {}) {
  const r = await fetch(hubUrl(env) + path, { method: extra.method || (b === undefined ? 'GET' : 'POST'), headers: { 'Content-Type': 'application/json', 'X-Hub-Key': hubKey(env), ...(extra.headers || {}) }, body: b === undefined ? undefined : JSON.stringify(b), signal: AbortSignal.timeout(ms) });
  let j = null; try { j = await r.json(); } catch { /* not JSON */ }
  return { status: r.status, body: j || { ok: false, error: 'bad hub response' } };
}
// a short, secret-free reason for the log line shown to the owner when the hub cannot be reached
export const why = (e) => String((e && (e.name + ': ' + e.message)) || e || '').replace(/\s+/g, ' ').slice(0, 120);
// centre names for the picker (best effort: the id is shown if the hub cannot be reached)
export async function centerNames(env) { try { const r = await hub(env, '/v1/centers'); return new Map((r.body.data || []).map((c) => [c.id, c.name])); } catch { return new Map(); } }

// Shared helpers for the Pages Functions (not routed: file name starts with "_").
const enc = new TextEncoder();
export const DOMAIN = '@call.co';
export const EMAIL = /^[a-z0-9._+-]{2,64}@call\.co$/;
export const SESSION_DAYS = 30;
export const ITER = 100000; // Cloudflare Workers caps PBKDF2 at 100k iterations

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
export async function hashPassword(password, salt) { const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']); return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: typeof salt === 'string' ? unb64u(salt) : salt, iterations: ITER }, k, 256)); }
export const newSalt = () => b64u(crypto.getRandomValues(new Uint8Array(16)));
export const session = (env, u) => signToken(env.SESSION_SECRET, { e: u.email, n: u.name, m: !!u.must, exp: Date.now() + SESSION_DAYS * 864e5 });
export async function whoami(request, env) { const h = request.headers.get('Authorization') || ''; return h.startsWith('Bearer ') ? verifyToken(env.SESSION_SECRET, h.slice(7).trim()) : null; }
export const body = async (request) => { try { return await request.json(); } catch { return {}; } };

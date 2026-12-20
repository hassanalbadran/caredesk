// Tokens are minted by the Apps Script dashboard (same format as its hmacTok): base64url(JSON) + '.' + hex(HMAC-SHA256(body, LINK_SECRET))
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); };
export const safeEq = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const b64u = (s) => btoa(String.fromCharCode(...enc.encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function sign(secret, payload) {
  const body = b64u(JSON.stringify(payload)); const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return body + '.' + hex(await crypto.subtle.sign('HMAC', k, enc.encode(body)));
}
export async function verify(secret, token) {
  const [body, sig] = String(token || '').split('.'); if (!body || !sig || !secret) return null;
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  if (!safeEq(hex(await crypto.subtle.sign('HMAC', k, enc.encode(body))), sig)) return null;
  try { const p = JSON.parse(unb64u(body)); return p.exp > Date.now() ? p : null; } catch { return null; }
}
// who may touch which centre:  kind 'dev' (desktop) -> own centre only (socket) · 'own' (clinic owner phone) -> own centre · 'adm' (Hasn) -> all · call-centre key -> api calls only
export async function authorize(req, env, center) {
  const key = req.headers.get('X-Hub-Key'); if (key && env.HUB_KEY && safeEq(key, env.HUB_KEY)) return { role: 'cc' };
  const ak = req.headers.get('X-Admin-Key'); if (ak && env.ADMIN_KEY && safeEq(ak, env.ADMIN_KEY)) return { role: 'adm' }; // the owner's key (typed once on the admin phone, never stored in code)
  const h = req.headers.get('Authorization') || ''; const t = h.startsWith('Bearer ') ? await verify(env.LINK_SECRET, h.slice(7).trim()) : null; if (!t) return null;
  if (t.k === 'adm') return { role: 'adm' };
  if (t.k === 'own' && (!center || t.c === center)) return { role: 'own', center: t.c };
  return null;
}

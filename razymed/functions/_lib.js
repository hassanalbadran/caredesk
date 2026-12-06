// أدوات مشتركة: ردود JSON، النداء على Google Apps Script، وجلسة الإدارة (كوكي موقّع بـ HMAC)
export const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

export async function gas(env, payload) {
  if (!env.GAS_URL || !env.GAS_KEY) throw new Error('NOT_CONFIGURED');
  const r = await fetch(env.GAS_URL, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...payload, k: env.GAS_KEY }), redirect: 'follow' });
  const t = await r.text(); let j;
  try { j = JSON.parse(t); } catch (e) { throw new Error('GAS_BAD_RESPONSE'); } // غالباً: النشر ليس "Anyone" أو الرابط خاطئ
  if (!j.ok) { const e = new Error(j.err || 'GAS_ERROR'); e.extra = j; throw e; }
  return j;
}

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hmac = async (secret, data) => b64u(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(data)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export const COOKIE = 'rm_s';
export async function makeSession(env, days = 14) { const body = b64u(enc.encode(JSON.stringify({ exp: Date.now() + days * 864e5 }))); return body + '.' + await hmac(env.SESSION_SECRET, body); }
export async function checkSession(env, request) {
  if (!env.SESSION_SECRET) return false;
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)')); if (!m) return false;
  const [body, sig] = m[1].split('.'); if (!body || !sig || !same(sig, await hmac(env.SESSION_SECRET, body))) return false;
  try { const o = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))); return o.exp > Date.now(); } catch (e) { return false; }
}
export async function passwordOk(env, given) { // مقارنة بزمن ثابت عبر HMAC للطرفين
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return false;
  return same(await hmac(env.SESSION_SECRET, 'pw:' + String(given)), await hmac(env.SESSION_SECRET, 'pw:' + env.ADMIN_PASSWORD));
}
export const cookie = (value, maxAge, secure = true) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
export const sameOrigin = (request) => { const o = request.headers.get('origin'); return !o || o === new URL(request.url).origin; };
export const SLUG = /^[a-z0-9-]{3,40}$/;

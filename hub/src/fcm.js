// Firebase Cloud Messaging HTTP v1 from a Worker (service-account JWT, RS256). Secret FCM_SA = the service-account JSON.
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = new TextEncoder(); let cached = { t: '', exp: 0 };
async function accessToken(sa) {
  if (cached.exp > Date.now() + 60000) return cached.t;
  const now = Math.floor(Date.now() / 1000); const head = b64u(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))); const claim = b64u(enc.encode(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })));
  const pem = sa.private_key.replace(/-----[^-]+-----|\s/g, ''); const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const jwt = head + '.' + claim + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + claim)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt });
  const j = await r.json(); if (!j.access_token) throw new Error('fcm auth failed'); cached = { t: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 }; return cached.t;
}
// Returns the tokens FCM says are dead (so the caller can forget them).
export async function sendAll(env, tokens, data) {
  if (!env.FCM_SA || !tokens.length) return []; const sa = JSON.parse(env.FCM_SA); const at = await accessToken(sa); const dead = [];
  await Promise.all(tokens.map(async (t) => { const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: 'POST', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: { token: t, data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])), android: { priority: 'HIGH' } } }) }); if (r.status === 404 || r.status === 400) dead.push(t); }));
  return dead;
}

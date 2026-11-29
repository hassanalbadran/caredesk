'use strict';
// Sign in with Google / Microsoft for a desktop app: system browser + PKCE + loopback redirect (RFC 8252). No embedded browser, no secret in the app that matters
// (Google "Desktop app" client secrets are not confidential by Google's own rules; Microsoft "public client" needs none).
const http = require('http'); const crypto = require('crypto');
const PROVIDERS = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email profile', host: '127.0.0.1' },
  microsoft: { auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scope: 'openid email profile User.Read', host: 'localhost' },
};
const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const err = (code) => Object.assign(new Error(code), { code });
const page = (ok) => `<!doctype html><meta charset="utf-8"><title>CareDesk</title><body style="font:18px system-ui;background:#051F20;color:#DAF1DE;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>${ok ? '✓ تم تسجيل الدخول — يمكنك إغلاق هذه النافذة' : '✕ لم يكتمل تسجيل الدخول'}</h2><p>${ok ? 'You can close this window and return to CareDesk.' : 'Please try again from CareDesk.'}</p></div>`;
// openExternal(url) opens the system browser; fetchFn defaults to the global fetch (tests inject their own)
async function getAccessToken({ provider, clientId, clientSecret = '', openExternal, timeoutMs = 180000, fetchFn = fetch }) {
  const P = PROVIDERS[provider]; if (!P) throw err('BAD_PROVIDER'); if (!clientId) throw err('NO_CLIENT');
  const verifier = b64u(crypto.randomBytes(32)); const challenge = b64u(crypto.createHash('sha256').update(verifier).digest()); const state = b64u(crypto.randomBytes(16));
  let server; const result = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(err('OAUTH_TIMEOUT')), timeoutMs);
    server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1'); if (u.pathname !== '/') { res.writeHead(404); return res.end(); }
      const ok = u.searchParams.get('state') === state && !!u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(page(ok));
      if (u.searchParams.get('error')) { clearTimeout(timer); return reject(err('OAUTH_DENIED')); }
      if (ok) { clearTimeout(timer); resolve({ code: u.searchParams.get('code'), redirect: `http://${P.host}:${server.address().port}` }); }
    });
    server.once('error', () => { clearTimeout(timer); reject(err('OAUTH_FAILED')); });
    server.listen(0, '127.0.0.1', () => {
      const redirect = `http://${P.host}:${server.address().port}`;
      const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: P.scope, code_challenge: challenge, code_challenge_method: 'S256', state, prompt: 'select_account' });
      Promise.resolve(openExternal(P.auth + '?' + q)).catch(() => { clearTimeout(timer); reject(err('OAUTH_FAILED')); });
    });
  }).finally(() => { try { server && server.close(); } catch { /* ignore */ } });
  const body = new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code: result.code, redirect_uri: result.redirect, code_verifier: verifier }); if (clientSecret) body.set('client_secret', clientSecret);
  const r = await fetchFn(P.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw err('OAUTH_FAILED'); return j.access_token;
}
module.exports = { getAccessToken, PROVIDERS };

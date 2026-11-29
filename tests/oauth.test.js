'use strict';
const test = require('node:test'); const assert = require('node:assert'); const http = require('http'); const crypto = require('crypto');
const { getAccessToken } = require('../src/main/oauth');
const hit = (url) => new Promise((res) => http.get(url, (r) => { r.resume(); r.on('end', () => res(r.statusCode)); }).on('error', () => res(0)));

test('PKCE loopback flow: S256 challenge, state checked, code exchanged with the matching verifier', async () => {
  let seen; const fetchFn = async (url, o) => { seen = { url, body: new URLSearchParams(o.body) }; return { ok: true, json: async () => ({ access_token: 'ACCESS_TOKEN_' + 'x'.repeat(30) }) }; };
  let authUrl; const openExternal = async (u) => { authUrl = new URL(u); const red = authUrl.searchParams.get('redirect_uri');
    assert.equal(await hit(red + '/?code=BADSTATE&state=nope'), 200); // wrong state is ignored, flow keeps waiting
    setTimeout(() => hit(red + '/?code=THECODE&state=' + authUrl.searchParams.get('state')), 10); };
  const tok = await getAccessToken({ provider: 'google', clientId: 'cid', clientSecret: 'sec', openExternal, fetchFn, timeoutMs: 5000 });
  assert.match(tok, /^ACCESS_TOKEN_/); assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256'); assert.match(authUrl.searchParams.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(seen.body.get('code'), 'THECODE'); assert.equal(seen.body.get('client_secret'), 'sec');
  const want = crypto.createHash('sha256').update(seen.body.get('code_verifier')).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); assert.equal(authUrl.searchParams.get('code_challenge'), want);
});
test('Microsoft uses localhost redirect and no secret; denial, missing client and timeout are reported', async () => {
  let u; const fetchFn = async (url, o) => ({ ok: true, json: async () => ({ access_token: 'T'.repeat(40) }), o });
  await getAccessToken({ provider: 'microsoft', clientId: 'c', openExternal: async (x) => { u = new URL(x); setTimeout(() => hit(u.searchParams.get('redirect_uri') + '/?code=C&state=' + u.searchParams.get('state')), 5); }, fetchFn, timeoutMs: 5000 });
  assert.match(u.searchParams.get('redirect_uri'), /^http:\/\/localhost:\d+$/);
  await assert.rejects(getAccessToken({ provider: 'google', clientId: '', openExternal() {} }), { code: 'NO_CLIENT' });
  await assert.rejects(getAccessToken({ provider: 'x', clientId: 'c', openExternal() {} }), { code: 'BAD_PROVIDER' });
  await assert.rejects(getAccessToken({ provider: 'google', clientId: 'c', openExternal: async (x) => { const q = new URL(x); setTimeout(() => hit(q.searchParams.get('redirect_uri') + '/?error=access_denied'), 5); }, fetchFn }), { code: 'OAUTH_DENIED' });
  await assert.rejects(getAccessToken({ provider: 'google', clientId: 'c', openExternal() {}, fetchFn, timeoutMs: 80 }), { code: 'OAUTH_TIMEOUT' });
  await assert.rejects(getAccessToken({ provider: 'google', clientId: 'c', openExternal: async (x) => { const q = new URL(x); setTimeout(() => hit(q.searchParams.get('redirect_uri') + '/?code=C&state=' + q.searchParams.get('state')), 5); }, fetchFn: async () => ({ ok: false, json: async () => ({}) }) }), { code: 'OAUTH_FAILED' });
});

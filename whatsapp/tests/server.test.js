'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { demo } = require('../src/demo');

const raw = (port, { method = 'GET', path: p = '/', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(c).toString() })); });
  req.on('error', reject); req.end(body);
});

test('server: auth, forged requests, roles, files', async (t) => {
  const d = await demo({ port: 0 }); t.after(async () => { await d.server.close(); fs.rmSync(path.join(os.tmpdir(), 'cdchat-demo'), { recursive: true, force: true }); });
  const port = d.server.port(); const host = `127.0.0.1:${port}`;
  const post = (p, data, cookie, extra = {}) => raw(port, { method: 'POST', path: p, headers: { 'content-type': 'application/json', 'x-cd': '1', ...(cookie ? { cookie } : {}), ...extra }, body: JSON.stringify(data) });
  const get = (p, cookie, extra = {}) => raw(port, { path: p, headers: { ...(cookie ? { cookie } : {}), ...extra } });

  assert.equal((await get('/', null, { host: 'evil.example' })).status, 421, 'DNS rebinding');
  const page = await get('/'); assert.equal(page.status, 200); assert.match(page.headers['content-security-policy'], /script-src 'self'/);
  assert.equal((await get('/api/chats')).status, 401);
  assert.equal((await get('/fonts/../chat.js')).status !== 200, true);
  assert.equal((await get('/core/chat.js')).status, 401);
  assert.equal((await raw(port, { method: 'POST', path: '/api/login', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 403, 'no custom header');
  assert.equal((await post('/api/login', {}, null, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await post('/api/setup', { name: 'x', password: 'secret1' })).status, 403, 'setup only once');

  const login = await post('/api/login', { name: 'demo', password: 'demo123' }); assert.equal(login.status, 200);
  const cookie = login.headers['set-cookie'][0].split(';')[0]; assert.match(login.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/);
  const agent = (await post('/api/login', { name: 'زهراء', password: 'demo123' })).headers['set-cookie'][0].split(';')[0];
  assert.equal((await get('/api/chats?tab=all', agent)).status, 200);
  for (const p of ['/api/settings', '/api/users', '/api/qr']) assert.equal((await get(p, agent)).status, 403, p);
  for (const p of ['/api/settings', '/api/users', '/api/unlink', '/api/quick', '/api/quick/delete', '/api/reconnect']) assert.equal((await post(p, {}, agent)).status, 403, p);
  assert.equal((await get('/api/chats?tab=zzz', cookie)).status, 400);
  assert.equal((await post('/api/send', { jid: 'x', text: 'x' }, cookie)).status, 400);
  assert.equal((await raw(port, { method: 'POST', path: '/api/send', headers: { 'content-type': 'application/json', 'x-cd': '1', cookie }, body: '{' })).status, 400);
  assert.ok(!(await get('/api/state', cookie)).text.includes('scrypt'));

  // media: served with its type, never as a page
  const jid = '964770000003@s.whatsapp.net'; const j = '9647700000003@s.whatsapp.net';
  d.engine.emit('messages', [{ jid: j, id: 'evil', fromMe: false, ts: Date.now(), type: 'document', text: 'a', media: { mime: 'text/html', name: '../../x.html', size: 4 }, raw: '{}' }]);
  const m = await get(`/api/media?jid=${encodeURIComponent(j)}&id=evil`, cookie);
  assert.equal(m.status, 200); assert.equal(m.headers['content-type'], 'application/octet-stream'); assert.match(m.headers['content-disposition'], /^attachment/); assert.ok(!m.headers['content-disposition'].includes('/'));
  assert.equal((await get(`/api/media?jid=${encodeURIComponent(j)}&id=evil`)).status, 401);
  assert.equal((await get(`/api/media?jid=${encodeURIComponent(jid)}&id=nope`, cookie)).status, 404);

  // five wrong passwords lock the name for a while
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/login', { name: 'demo', password: 'no' })).status, 401);
  assert.equal((await post('/api/login', { name: 'demo', password: 'demo123' })).status, 429);

  const out = await post('/api/logout', {}, cookie); assert.equal(out.status, 200);
  assert.equal((await get('/api/state', cookie)).status, 401);
  assert.ok(host);
});

test('server: spraying names does not reset the lock, and a broken cached file does not crash', async (t) => {
  const d = await demo({ port: 0 }); const dir = path.join(os.tmpdir(), 'cdchat-demo');
  t.after(async () => { await d.server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const port = d.server.port();
  const post = (p, data) => raw(port, { method: 'POST', path: p, headers: { 'content-type': 'application/json', 'x-cd': '1' }, body: JSON.stringify(data) });
  const cookie = (await post('/api/login', { name: 'demo', password: 'demo123' })).headers['set-cookie'][0].split(';')[0];
  const jid = '9647700000003@s.whatsapp.net';
  d.engine.emit('messages', [{ jid, id: 'z', fromMe: false, ts: Date.now(), type: 'audio', media: { mime: 'audio/ogg' }, raw: '{}' }]);
  fs.mkdirSync(path.join(dir, require('node:crypto').createHash('sha256').update(`${jid} z`).digest('hex')), { recursive: true });
  await raw(port, { path: `/api/media?jid=${encodeURIComponent(jid)}&id=z`, headers: { cookie } }).catch(() => {});
  let evaluated = 0;
  for (let i = 0; i < 60; i++) if ((await post('/api/login', { name: `n${i}`, password: 'x' })).status === 401) evaluated++;
  assert.equal(evaluated, 20);
});

test('server: password change keeps the person signed in', async (t) => {
  const d = await demo({ port: 0 }); t.after(() => d.server.close());
  const port = d.server.port();
  const post = (p, data, cookie) => raw(port, { method: 'POST', path: p, headers: { 'content-type': 'application/json', 'x-cd': '1', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(data) });
  const c = (r) => r.headers['set-cookie'][0].split(';')[0];
  const one = c(await post('/api/login', { name: 'زهراء', password: 'demo123' }));
  assert.equal((await post('/api/password', { current: 'bad', password: 'newpass1' }, one)).status, 400, 'a typo must not sign the screen out');
  assert.equal((await post('/api/password', { current: 'demo123', password: '1' }, one)).status, 400);
  const changed = await post('/api/password', { current: 'demo123', password: 'newpass1' }, one); assert.equal(changed.status, 200);
  assert.equal((await raw(port, { path: '/api/state', headers: { cookie: c(changed) } })).status, 200);
  assert.equal((await raw(port, { path: '/api/state', headers: { cookie: one } })).status, 401);
});

test('engine adapter: message shapes and advert detection', async () => {
  const B = await import('@whiskeysockets/baileys');
  const { normalize, adOf } = require('../src/engine/baileys');
  const jid = '9647700000001@s.whatsapp.net';
  const wrap = (message) => ({ key: { id: '1', remoteJid: jid, fromMe: false }, message, messageTimestamp: 1700000000, pushName: 'P' });
  assert.equal(normalize(B, wrap({ conversation: 'hi' }), jid).text, 'hi');
  assert.equal(normalize(B, wrap({ ephemeralMessage: { message: { extendedTextMessage: { text: 'e' } } } }), jid).text, 'e');
  const img = normalize(B, wrap({ imageMessage: { mimetype: 'image/jpeg', caption: 'c', fileLength: 10, mediaKey: Buffer.from('k') } }), jid);
  assert.equal(img.type, 'image'); assert.equal(img.media.size, 10); assert.deepEqual(JSON.parse(img.raw, B.BufferJSON.reviver).message.imageMessage.mediaKey, Buffer.from('k'));
  assert.equal(normalize(B, wrap({ reactionMessage: { text: '+' } }), jid), null);
  assert.equal(normalize(B, wrap({ protocolMessage: {} }), jid), null);
  const ad = normalize(B, wrap({ extendedTextMessage: { text: 'x', contextInfo: { externalAdReply: { sourceType: 'ad', title: 'T', sourceUrl: 'https://fb.me/x' } } } }), jid);
  assert.equal(ad.ad.title, 'T');
  assert.ok(adOf({ entryPointConversionSource: 'ctwa_ad' }));
  assert.equal(adOf({ externalAdReply: { sourceType: 'post', title: 'link preview' } }), null);
  assert.equal(adOf({ conversionSource: 'global_search_new_chat' }), null);
});

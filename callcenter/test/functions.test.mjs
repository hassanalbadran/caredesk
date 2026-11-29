import test from 'node:test';
import assert from 'node:assert';
import { onRequestPost as login } from '../functions/auth/login.js';
import { onRequestPost as change } from '../functions/auth/password.js';
import { onRequest as proxy } from '../functions/api/[[path]].js';
import { hashPassword, newSalt, signToken } from '../functions/_lib.js';

const kv = () => { const m = new Map(); return { get: async (k, t) => (m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); }, m }; };
const post = (url, body, token) => new Request('https://cc.test' + url, { method: 'POST', body: JSON.stringify(body), headers: token ? { Authorization: 'Bearer ' + token } : {} });
async function setup() {
  const USERS = kv(); const salt = newSalt(); await USERS.put('user:sara@call.co', JSON.stringify({ name: 'Sara', salt, hash: await hashPassword('Temp-1234', salt), must: true }));
  return { USERS, SESSION_SECRET: 's3cret', CENTERS: JSON.stringify([{ id: 'babil', name: 'مركز بابل', url: 'https://babil.example/', key: 'cdk_KEYB' }, { id: 'najaf', name: 'مركز النجف', url: 'https://najaf.example', key: 'cdk_KEYN' }]) };
}

test('login: wrong domain/password rejected, lock after 5 fails, temp password forces a change', async () => {
  const env = await setup();
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'x@gmail.com', password: 'a' }), env })).status, 401);
  for (let i = 0; i < 5; i++) assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'bad' }), env })).status, 401);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-1234' }), env })).status, 429);
  env.USERS.m.delete('rl:sara@call.co');
  const r = await (await login({ request: post('/auth/login', { email: 'SARA@call.co', password: 'Temp-1234' }), env })).json(); assert.ok(r.ok && r.must && r.name === 'Sara' && r.token);
  // while must=true the proxy is closed
  assert.strictEqual((await proxy({ request: new Request('https://cc.test/api/centers', { headers: { Authorization: 'Bearer ' + r.token } }), env, params: { path: ['centers'] } })).status, 403);
  // change password: short / same / wrong old / ok
  assert.strictEqual((await change({ request: post('/auth/password', { oldPassword: 'Temp-1234', newPassword: 'short' }, r.token), env })).status, 400);
  assert.strictEqual((await change({ request: post('/auth/password', { oldPassword: 'Temp-1234', newPassword: 'Temp-1234' }, r.token), env })).status, 400);
  assert.strictEqual((await change({ request: post('/auth/password', { oldPassword: 'nope', newPassword: 'Brand-new-9' }, r.token), env })).status, 401);
  const c = await (await change({ request: post('/auth/password', { oldPassword: 'Temp-1234', newPassword: 'Brand-new-9' }, r.token), env })).json(); assert.ok(c.ok && !c.must);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-1234' }), env })).status, 401);
  assert.ok((await (await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Brand-new-9' }), env })).json()).ok);
});

test('proxy: needs a valid token, hides keys, forces the agent name, whitelists routes', async () => {
  const env = await setup(); const tok = await signToken(env.SESSION_SECRET, { e: 'sara@call.co', n: 'Sara', m: false, exp: Date.now() + 1e5 }); const H = { Authorization: 'Bearer ' + tok };
  const calls = []; globalThis.fetch = async (u, init) => { calls.push({ u: String(u), init }); return new Response(JSON.stringify({ ok: true, data: [] }), { status: 200 }); };
  const go = (method, path, body, headers = H) => proxy({ request: new Request('https://cc.test/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, params: { path: path.split('?')[0].split('/') } });
  assert.strictEqual((await go('GET', 'centers', null, {})).status, 401);
  assert.strictEqual((await go('GET', 'centers', null, { Authorization: 'Bearer x.y' })).status, 401);
  const exp = await signToken(env.SESSION_SECRET, { e: 'a@call.co', n: 'A', m: false, exp: Date.now() - 1 }); assert.strictEqual((await go('GET', 'centers', null, { Authorization: 'Bearer ' + exp })).status, 401);
  const cs = await (await go('GET', 'centers')).json(); assert.deepStrictEqual(cs.data, [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }]); assert.ok(!JSON.stringify(cs).includes('cdk_'));
  await go('GET', 'najaf/appointments?date=2026-12-01'); assert.strictEqual(calls[0].u, 'https://najaf.example/api/appointments?date=2026-12-01'); assert.strictEqual(calls[0].init.headers.Authorization, 'Bearer cdk_KEYN');
  await go('POST', 'babil/appointments', { patientName: 'x', date: '2026-12-01', agent: 'Spoofed', addedBy: 'Spoofed', type: 'evil' }); const sent = JSON.parse(calls[1].init.body);
  assert.strictEqual(calls[1].u, 'https://babil.example/api/appointments'); assert.deepStrictEqual([sent.agent, sent.addedBy, sent.type], ['Sara', undefined, undefined]); assert.strictEqual(calls[1].init.headers.Authorization, 'Bearer cdk_KEYB');
  assert.strictEqual((await go('GET', 'babil/secrets')).status, 405); assert.strictEqual((await go('DELETE', 'babil/appointments/3')).status, 405); assert.strictEqual((await go('GET', 'mosul/doctors')).status, 404);
  globalThis.fetch = async () => { throw new Error('down'); }; assert.strictEqual((await go('GET', 'babil/doctors')).status, 502);
});

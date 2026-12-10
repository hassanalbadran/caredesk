import test from 'node:test';
import assert from 'node:assert';
import { onRequestPost as login } from '../functions/auth/login.js';
import { onRequestGet as health } from '../functions/auth/health.js';
import { onRequest as proxy } from '../functions/api/[[path]].js';
import { signToken, parseAgents, getCenters } from '../functions/_lib.js';

const post = (url, body, token) => new Request('https://cc.test' + url, { method: 'POST', body: JSON.stringify(body), headers: token ? { Authorization: 'Bearer ' + token } : {} });
const env = () => ({ SESSION_SECRET: 's3cret-s3cret-s3cret', AGENTS: 'sara@call.co|Temp-1234|Sara Ali\nomar@call.co|Pw#9|Omar; lina@call.co|x|Lina', BABIL_URL: 'https://babil.example/', BABIL_KEY: 'cdk_KEYB', NAJAF_URL: 'https://najaf.example', NAJAF_KEY: 'cdk_KEYN' });

test('parse agents and centers from plain variables', () => {
  assert.deepStrictEqual(parseAgents(env()).map((a) => [a.email, a.name]), [['sara@call.co', 'Sara Ali'], ['omar@call.co', 'Omar'], ['lina@call.co', 'Lina']]);
  assert.deepStrictEqual(getCenters(env()).map((c) => c.id), ['babil', 'najaf']);
  assert.deepStrictEqual(getCenters({ CENTERS: '[{"id":"x","name":"X","url":"u","key":"k"}]', BABIL_URL: 'u', BABIL_KEY: 'k' }).map((c) => c.id), ['x', 'babil']);
  assert.deepStrictEqual(getCenters({ CENTERS: 'not json' }), []);
});

test('health shows what is configured but never a secret', async () => {
  const j = await (await health({ env: env() })).json(); assert.ok(j.sessionSecret); assert.deepStrictEqual(j.agents, ['sara@call.co', 'omar@call.co', 'lina@call.co']);
  assert.strictEqual(j.centers.length, 2); assert.ok(!JSON.stringify(j).includes('cdk_') && !JSON.stringify(j).includes('Temp-1234') && !JSON.stringify(j).includes('s3cret'));
});

test('login: wrong password rejected, lock after 5 fails, right password gives a token with the agent name', async () => {
  const e = env();
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'x@gmail.com', password: 'a' }), env: e })).status, 401);
  for (let i = 0; i < 5; i++) assert.strictEqual((await login({ request: post('/auth/login', { email: 'omar@call.co', password: 'bad' }), env: e })).status, 401);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'omar@call.co', password: 'Pw#9' }), env: e })).status, 429);
  const r = await (await login({ request: post('/auth/login', { email: ' SARA@call.co ', password: 'Temp-1234' }), env: e })).json(); assert.ok(r.ok && !r.must && r.name === 'Sara Ali' && r.token);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-12345' }), env: e })).status, 401);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-1234' }), env: { ...e, SESSION_SECRET: '' } })).status, 500);
});

test('proxy: needs a valid token, hides keys, forces the agent name, whitelists routes', async () => {
  const e = env(); const tok = await signToken(e.SESSION_SECRET, { e: 'sara@call.co', n: 'Sara', m: false, exp: Date.now() + 1e5 }); const H = { Authorization: 'Bearer ' + tok };
  const calls = []; globalThis.fetch = async (u, init) => { calls.push({ u: String(u), init }); return new Response(JSON.stringify({ ok: true, data: [] }), { status: 200 }); };
  const go = (method, path, body, headers = H) => proxy({ request: new Request('https://cc.test/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env: e, params: { path: path.split('?')[0].split('/') } });
  assert.strictEqual((await go('GET', 'centers', null, {})).status, 401);
  assert.strictEqual((await go('GET', 'centers', null, { Authorization: 'Bearer x.y' })).status, 401);
  const exp = await signToken(e.SESSION_SECRET, { e: 'a@call.co', n: 'A', m: false, exp: Date.now() - 1 }); assert.strictEqual((await go('GET', 'centers', null, { Authorization: 'Bearer ' + exp })).status, 401);
  const cs = await (await go('GET', 'centers')).json(); assert.deepStrictEqual(cs.data, [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }]); assert.ok(!JSON.stringify(cs).includes('cdk_'));
  await go('GET', 'najaf/appointments?date=2026-12-01'); assert.strictEqual(calls[0].u, 'https://najaf.example/api/appointments?date=2026-12-01'); assert.strictEqual(calls[0].init.headers.Authorization, 'Bearer cdk_KEYN');
  await go('POST', 'babil/appointments', { patientName: 'x', date: '2026-12-01', agent: 'Spoofed', addedBy: 'Spoofed', type: 'evil' }); const sent = JSON.parse(calls[1].init.body);
  assert.strictEqual(calls[1].u, 'https://babil.example/api/appointments'); assert.deepStrictEqual([sent.agent, sent.addedBy, sent.type], ['Sara', undefined, undefined]);
  assert.strictEqual((await go('GET', 'babil/secrets')).status, 405); assert.strictEqual((await go('DELETE', 'babil/appointments/3')).status, 405); assert.strictEqual((await go('GET', 'mosul/doctors')).status, 404);
  globalThis.fetch = async () => { throw new Error('down'); }; assert.strictEqual((await go('GET', 'babil/doctors')).status, 502);
});

test('hub queue diagnostics expose online/queued/device status and reject unknown centres', async () => {
  const e = { SESSION_SECRET: 's3cret-s3cret-s3cret', HUB_URL: 'https://hub.example', HUB_KEY: 'hk' }; const tok = await signToken(e.SESSION_SECRET, { e: 'sara@call.co', n: 'Sara', m: false, exp: Date.now() + 1e5 });
  globalThis.fetch = async (u) => String(u).endsWith('/v1/centers') ? new Response(JSON.stringify({ data: [{ id: 'babil', name: 'Babil' }] })) : new Response(JSON.stringify({ ok: true, data: { online: false, queued: 4, queueLimit: 50, devices: [{ name: 'PC-A', live: false }] } }));
  const go = (path) => proxy({ request: new Request('https://cc.test/api/' + path, { headers: { Authorization: 'Bearer ' + tok } }), env: e, params: { path: path.split('/') } });
  assert.strictEqual((await go('babil/status')).status, 200); assert.deepStrictEqual((await (await go('babil/status')).json()).data.devices.map((x) => x.name), ['PC-A']);
  assert.strictEqual((await go('unknown/status')).status, 404);
});

test('hub mode: centres and bookings go through the hub with only HUB_URL + HUB_KEY', async () => {
  const e = { SESSION_SECRET: 's3cret-s3cret-s3cret', HUB_URL: 'https://hub.example/', HUB_KEY: 'hk' }; const tok = await signToken(e.SESSION_SECRET, { e: 'sara@call.co', n: 'Sara', m: false, exp: Date.now() + 1e5 }); const H = { Authorization: 'Bearer ' + tok };
  const calls = []; globalThis.fetch = async (u, init) => { calls.push({ u: String(u), init }); if (String(u).endsWith('/v1/centers')) return new Response(JSON.stringify({ ok: true, data: [{ id: 'babil', name: 'مركز بابل' }] }), { status: 200 }); return new Response(JSON.stringify({ ok: true, queued: true }), { status: 202 }); };
  const go = (method, path, body) => proxy({ request: new Request('https://cc.test/api/' + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined }), env: e, params: { path: path.split('/') } });
  assert.deepStrictEqual((await (await go('GET', 'centers')).json()).data, [{ id: 'babil', name: 'مركز بابل' }]); assert.strictEqual(calls[0].init.headers['X-Hub-Key'], 'hk');
  const r = await go('POST', 'babil/appointments', { patientName: 'x', agent: 'Spoof' }); assert.strictEqual(r.status, 202); assert.strictEqual(calls[1].u, 'https://hub.example/v1/c/babil/api/appointments'); assert.strictEqual(JSON.parse(calls[1].init.body).agent, 'Sara');
  assert.strictEqual((await go('GET', 'Bad!/doctors')).status, 404); assert.strictEqual((await go('DELETE', 'babil/appointments/1')).status, 405);
});

test('hub registry: login/active/password go through the hub, old AGENTS variable is the fallback', async () => {
  const { _resetCache } = await import('../functions/_store.js');
  const { onRequestPost: pw } = await import('../functions/auth/password.js'); const { onRequestGet: agList, onRequestPost: agPost } = await import('../functions/auth/agents.js');
  _resetCache(); const e = { ...env(), HUB_URL: 'https://hub.test', HUB_KEY: 'hk' }; const seen = []; let mode = 'ok';
  globalThis.fetch = async (u, init) => { const p = new URL(String(u)).pathname; seen.push([p, init.method, init.headers]); if (mode === 'down') throw new Error('net');
    if (p === '/v1/agents/login') { const b = JSON.parse(init.body); if (mode === 'empty') return new Response(JSON.stringify({ ok: false, code: 'NO_AGENTS' }), { status: 404 }); return b.password === 'good-pass' ? new Response(JSON.stringify({ ok: true, name: 'سارة' })) : new Response(JSON.stringify({ ok: false, code: 'BAD' }), { status: 401 }); }
    if (p === '/v1/agents/check') return new Response(JSON.stringify({ ok: true, active: false }));
    if (p === '/v1/agents/password') return new Response(JSON.stringify({ ok: true }));
    return new Response(JSON.stringify({ ok: true, data: [] })); };
  const r = await (await login({ request: post('/auth/login', { email: 'x@y.co', password: 'good-pass' }), env: e })).json(); assert.ok(r.ok && r.name === 'سارة'); assert.strictEqual(seen[0][2]['X-Hub-Key'], 'hk');
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'x@y.co', password: 'nope-pass' }), env: e })).status, 401);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-1234' }), env: e })).status, 401); // a hub account list is authoritative: the old variable cannot override a refusal
  mode = 'empty'; assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-1234' }), env: e })).status, 200); // nobody registered yet -> AGENTS still works
  mode = 'down'; assert.strictEqual((await login({ request: post('/auth/login', { email: 'sara@call.co', password: 'Temp-1234' }), env: e })).status, 200); // hub unreachable -> AGENTS fallback
  mode = 'ok'; const tok = await signToken(e.SESSION_SECRET, { e: 'x@y.co', n: 'X', m: false, exp: Date.now() + 1e5 });
  const act = await proxy({ request: new Request('https://cc.test/api/centers', { headers: { Authorization: 'Bearer ' + tok } }), env: e, params: { path: ['centers'] } }); assert.strictEqual(act.status, 401); // disabled in the registry
  const ch = await (await pw({ request: post('/auth/password', { oldPassword: 'good-pass', newPassword: 'newpass1' }, tok), env: e })).json(); assert.ok(ch.ok && ch.token);
  assert.strictEqual((await pw({ request: post('/auth/password', { oldPassword: 'good-pass', newPassword: 'x' }, tok), env: e })).status, 400);
  assert.strictEqual((await agList({ request: new Request('https://cc.test/auth/agents'), env: e })).status, 401); // no admin key typed
  const ad = await agPost({ request: new Request('https://cc.test/auth/agents', { method: 'POST', headers: { 'X-Admin-Key': 'ak' }, body: JSON.stringify({ email: 'a@b.co', password: 'secret1' }) }), env: e }); assert.strictEqual(ad.status, 200);
  const last = seen[seen.length - 1]; assert.strictEqual(last[2]['X-Admin-Key'], 'ak'); assert.strictEqual(last[2]['X-Hub-Key'], undefined);
  _resetCache();
});

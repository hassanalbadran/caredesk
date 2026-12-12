import test from 'node:test';
import assert from 'node:assert';
import { onRequestPost as login } from '../functions/auth/login.js';
import { onRequestGet as me } from '../functions/auth/me.js';
import { onRequestPost as api } from '../functions/api/[[path]].js';
import { signToken, mint } from '../functions/_lib.js';
import { onRequest as admin } from '../functions/th-admin/api/[[path]].js';

const env = { SESSION_SECRET: 'sss', HUB_URL: 'https://hub.test', HUB_KEY: 'k' };
const calls = []; let hubReply = () => ({ status: 200, body: { ok: true } });
globalThis.fetch = async (url, init = {}) => { const u = new URL(url); const b = init.body ? JSON.parse(init.body) : undefined; calls.push({ path: u.pathname + u.search, key: init.headers && init.headers['X-Hub-Key'], admin: init.headers && init.headers['X-Admin-Key'], method: init.method, body: b }); const r = hubReply(u.pathname, b); return new Response(JSON.stringify(r.body), { status: r.status }); };
const post = (path, b, token) => new Request('https://app.test' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(b) });
const get = (path, token) => new Request('https://app.test' + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} });

test('login returns a one-year token and only the centres the account is linked to', async () => {
  hubReply = (p) => p === '/v1/centers' ? { status: 200, body: { data: [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }] } } : { status: 200, body: { ok: true, name: 'سارة', links: [{ center: 'najaf', kind: 'therapist', id: 3 }] } };
  const r = await login({ request: post('/auth/login', { email: ' Sara@X.com ', password: 'secret1' }), env }); const j = await r.json(); assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(j.centers, [{ id: 'najaf', name: 'مركز النجف' }]); assert.strictEqual(calls.find((c) => c.path.includes('login')).body.email, 'sara@x.com'); assert.strictEqual(calls.find((c) => c.path.includes('login')).key, 'k');
  const p = JSON.parse(Buffer.from(j.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); assert.ok(p.exp - Date.now() > 360 * 864e5);
});
test('wrong password, unlinked account and missing config are refused cleanly', async () => {
  hubReply = () => ({ status: 401, body: { ok: false } }); assert.strictEqual((await login({ request: post('/auth/login', { email: 'a@x.com', password: 'bad' }), env })).status, 401);
  hubReply = () => ({ status: 200, body: { ok: true, name: 'x', links: [] } }); assert.strictEqual((await login({ request: post('/auth/login', { email: 'b@x.com', password: 'secret1' }), env })).status, 403);
  assert.strictEqual((await login({ request: post('/auth/login', { email: 'a@x.com', password: 'x' }), env: { ...env, HUB_URL: '' } })).status, 500);
});
test('api: needs a token, only whitelisted commands, the account (not the request) decides who is asking', async () => {
  const t = await mint(env, { email: 'sara@x.com', name: 'سارة' }); calls.length = 0; hubReply = () => ({ status: 200, body: { ok: true, data: { sessions: [] } } });
  assert.strictEqual((await api({ request: post('/api/thToday?center=najaf', {}), env, params: { path: ['thToday'] } })).status, 401);
  assert.strictEqual((await api({ request: post('/api/backup?center=najaf', {}, t), env, params: { path: ['backup'] } })).status, 404);
  assert.strictEqual((await api({ request: post('/api/thToday', {}, t), env, params: { path: ['thToday'] } })).status, 400);
  const r = await api({ request: post('/api/thAct?center=najaf', { id: '12', action: 'add', minutes: 9999, therapistId: 77, email: 'evil@x.com' }, t), env, params: { path: ['thAct'] } }); assert.strictEqual(r.status, 200);
  const sent = calls.at(-1).body; assert.deepStrictEqual(sent, { email: 'sara@x.com', center: 'najaf', cmd: 'thAct', args: { id: 12, action: 'add', minutes: 120 } });
  assert.strictEqual((await api({ request: post('/api/thAct?center=najaf', { id: 1, action: 'delete' }, t), env, params: { path: ['thAct'] } })).status, 400);
  hubReply = () => ({ status: 401, body: { ok: false } }); assert.strictEqual((await api({ request: post('/api/thToday?center=najaf', {}, t), env, params: { path: ['thToday'] } })).status, 401); // account switched off on the hub
});
test('me: signs out switched-off accounts, survives a hub outage, renews an old token', async () => {
  const old = await signToken(env.SESSION_SECRET, { e: 'sara@x.com', n: 'سارة', iat: Date.now() - 40 * 864e5, exp: Date.now() + 300 * 864e5 });
  hubReply = (p) => p === '/v1/centers' ? { status: 200, body: { data: [] } } : { status: 200, body: { ok: true, active: true, links: [{ center: 'babil' }] } };
  const j = await (await me({ request: get('/auth/me', old), env })).json(); assert.ok(j.token && j.token !== old); assert.deepStrictEqual(j.centers, [{ id: 'babil', name: 'babil' }]);
  const fresh = await mint(env, { email: 'sara@x.com', name: 's' }); assert.strictEqual((await (await me({ request: get('/auth/me', fresh), env })).json()).token, undefined);
  hubReply = () => ({ status: 401, body: { ok: false, active: false } }); assert.strictEqual((await me({ request: get('/auth/me', fresh), env })).status, 401);
  const dead = globalThis.fetch; globalThis.fetch = async () => { throw new Error('down'); }; const o = await (await me({ request: get('/auth/me', fresh), env })).json(); assert.ok(o.ok && o.offline); globalThis.fetch = dead;
});

test('values pasted into the dashboard are cleaned: stray spaces/newlines/quotes in the key, a URL without https, TH_KEY preferred over HUB_KEY', async () => {
  calls.length = 0; hubReply = (p) => p === '/v1/centers' ? { status: 200, body: { data: [] } } : { status: 200, body: { ok: true, name: 'x', links: [{ center: 'babil', id: 1 }] } };
  const dirty = { SESSION_SECRET: 'sss', HUB_URL: ' "hub.test/" \n', HUB_KEY: 'old\n', TH_KEY: ' "th-key"\r\n' };
  const r = await login({ request: post('/auth/login', { email: 'a@x.com', password: 'secret1' }), env: dirty }); assert.strictEqual(r.status, 200);
  assert.ok(calls.length && calls.every((c) => c.key === 'th-key'), JSON.stringify(calls.map((c) => c.key))); assert.strictEqual(calls[0].path, '/v1/therapists/login');
  const only = await login({ request: post('/auth/login', { email: 'a@x.com', password: 'secret1' }), env: { SESSION_SECRET: 's', HUB_URL: 'https://hub.test', HUB_KEY: ' k \n' } }); assert.strictEqual(only.status, 200); assert.strictEqual(calls.at(-1).key, 'k');
});
test('an unreachable hub answers 502 with a short reason and no secrets', async () => {
  const keep = globalThis.fetch; globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  const r = await login({ request: post('/auth/login', { email: 'a@x.com', password: 'secret1' }), env }); const j = await r.json(); globalThis.fetch = keep;
  assert.strictEqual(r.status, 502); assert.match(j.detail, /TypeError: fetch failed/); assert.ok(!JSON.stringify(j).includes(env.HUB_KEY + env.SESSION_SECRET));
});
test('th-admin: needs the admin key, forwards it to the hub, only the five owner routes, sanitises the account body', async () => {
  const A = (path, method, key, b) => admin({ request: new Request('https://app.test' + path, { method, headers: { ...(key ? { 'X-Admin-Key': key } : {}), 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }), env, params: { path: path.replace('/th-admin/api/', '').split('?')[0].split('/') } });
  calls.length = 0; assert.strictEqual((await A('/th-admin/api/accounts', 'GET', '')).status, 401); assert.strictEqual(calls.length, 0);
  hubReply = () => ({ status: 200, body: { ok: true, data: [{ email: 'a@x.com' }] } }); const l = await A('/th-admin/api/accounts', 'GET', 'adm'); assert.strictEqual(l.status, 200); assert.deepStrictEqual([calls[0].path, calls[0].admin, calls[0].method], ['/v1/therapists', 'adm', 'GET']);
  await A('/th-admin/api/accounts', 'POST', 'adm', { email: ' Sara@X.com ', name: 'سارة', password: 'secret1', active: true, links: [{ center: 'babil', id: '7', kind: 'secretary' }, { center: 'BAD CENTRE', id: 2 }, { center: 'najaf', id: 0 }], isAdmin: true });
  const w = calls.at(-1); assert.deepStrictEqual([w.path, w.method], ['/v1/therapists', 'POST']); assert.deepStrictEqual(w.body, { email: 'sara@x.com', name: 'سارة', active: true, password: 'secret1', links: [{ center: 'babil', kind: 'therapist', id: 7 }] });
  await A('/th-admin/api/accounts', 'DELETE', 'adm', { email: 'Sara@x.com' }); assert.deepStrictEqual([calls.at(-1).method, calls.at(-1).body], ['DELETE', { email: 'sara@x.com' }]);
  await A('/th-admin/api/staff?center=najaf', 'GET', 'adm'); assert.strictEqual(calls.at(-1).path, '/v1/therapists/staff?center=najaf'); assert.strictEqual((await A('/th-admin/api/staff?center=../x', 'GET', 'adm')).status, 400);
  assert.strictEqual((await A('/th-admin/api/backup', 'GET', 'adm')).status, 404);
  hubReply = () => ({ status: 401, body: { ok: false, error: 'unauthorized' } }); const bad = await A('/th-admin/api/accounts', 'GET', 'nope'); assert.strictEqual(bad.status, 401); assert.match((await bad.json()).error, /غير صحيح/);
});

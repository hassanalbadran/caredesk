import test from 'node:test';
import assert from 'node:assert';
import worker, { Registry } from '../src/index.js';
import { AgentsCore } from '../src/agents.js';
import { RoomCore, ARCHIVE_DAYS } from '../src/core.js';

const mem = (store = new Map()) => ({ store, get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { let n = 0; for (const x of [].concat(k)) n += store.delete(x) ? 1 : 0; return n; },
  list: async ({ prefix = '', start, end, limit = 1e9 } = {}) => new Map([...store.keys()].filter((k) => k.startsWith(prefix) && (!start || k >= start) && (!end || k < end)).sort().slice(0, limit).map((k) => [k, store.get(k)])) });

test('agents: create, login, wrong password, lockout, disable, change password, delete', async () => {
  let clock = 1000; const a = new AgentsCore({ storage: mem(), now: () => clock, iterations: 1000 });
  assert.strictEqual((await a.login('a@x.com', 'whatever')).body.code, 'NO_AGENTS'); // nobody registered yet -> the caller may fall back to the old variable
  assert.strictEqual((await a.upsert({ email: 'Sara@X.com ', name: 'سارة', password: 'secret1' })).status, 200);
  assert.strictEqual((await a.upsert({ email: 'bad', password: 'secret1' })).status, 400);
  assert.strictEqual((await a.upsert({ email: 'new@x.com', name: 'n' })).status, 400); // a new agent needs a password
  const ok = await a.login('sara@x.com', 'secret1'); assert.strictEqual(ok.status, 200); assert.strictEqual(ok.body.name, 'سارة');
  assert.strictEqual((await a.login('sara@x.com', 'nope')).status, 401); assert.strictEqual((await a.login('ghost@x.com', 'secret1')).status, 401);
  assert.ok(!JSON.stringify(await a.list()).includes('hash')); // never exposes the hash
  for (let i = 0; i < 5; i++) await a.login('sara@x.com', 'bad' + i);
  assert.strictEqual((await a.login('sara@x.com', 'secret1')).status, 429); clock += 16 * 60000; assert.strictEqual((await a.login('sara@x.com', 'secret1')).status, 200);
  await a.upsert({ email: 'sara@x.com', active: false }); assert.strictEqual((await a.login('sara@x.com', 'secret1')).status, 401); assert.strictEqual((await a.isActive('sara@x.com')).active, false);
  await a.upsert({ email: 'sara@x.com', active: true, password: 'secret2' }); assert.strictEqual((await a.login('sara@x.com', 'secret1')).status, 401); assert.strictEqual((await a.login('sara@x.com', 'secret2')).status, 200);
  assert.strictEqual((await a.changePassword('sara@x.com', 'wrong', 'newpass1')).status, 401); assert.strictEqual((await a.changePassword('sara@x.com', 'secret2', 'newpass1')).status, 200); assert.strictEqual((await a.login('sara@x.com', 'newpass1')).status, 200);
  assert.strictEqual((await a.isActive('stranger@x.com')).active, false); assert.strictEqual((await a.remove('sara@x.com')).status, 200); assert.strictEqual((await a.isActive('stranger@x.com')).open, true); // empty registry = open (never lock people out)
});

test('agents HTTP routes: login needs the call-centre key, admin needs ADMIN_KEY', async () => {
  const state = { storage: mem() }; const reg = new Registry(state, {}); reg.core.it = 1000;
  const env = { HUB_KEY: 'cc-key', ADMIN_KEY: 'adm-key', LINK_SECRET: 's', CENTERS: 'babil:B', REGISTRY: { idFromName: () => 'a', get: () => ({ fetch: (r) => reg.fetch(r) }) } };
  const rq = (path, method, headers, body) => worker.fetch(new Request('https://hub.test' + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  assert.strictEqual((await rq('/v1/agents', 'POST', {}, { email: 'a@x.com', password: 'secret1' })).status, 401);
  assert.strictEqual((await rq('/v1/agents', 'POST', { 'X-Hub-Key': 'cc-key' }, { email: 'a@x.com', password: 'secret1' })).status, 401); // the call-centre key must not manage accounts
  assert.strictEqual((await rq('/v1/agents', 'POST', { 'X-Admin-Key': 'adm-key' }, { email: 'a@x.com', name: 'Ali', password: 'secret1' })).status, 200);
  const list = await (await rq('/v1/agents', 'GET', { 'X-Admin-Key': 'adm-key' })).json(); assert.deepStrictEqual(list.data.map((x) => x.email), ['a@x.com']);
  assert.strictEqual((await rq('/v1/agents/login', 'POST', { 'X-Admin-Key': 'adm-key' }, { email: 'a@x.com', password: 'secret1' })).status, 401); // login is for the site only
  const l = await rq('/v1/agents/login', 'POST', { 'X-Hub-Key': 'cc-key' }, { email: 'a@x.com', password: 'secret1' }); assert.strictEqual(l.status, 200); assert.strictEqual((await l.json()).name, 'Ali');
  assert.strictEqual((await rq('/v1/agents/login', 'POST', { 'X-Hub-Key': 'cc-key' }, { email: 'a@x.com', password: 'x' })).status, 401);
  assert.strictEqual((await (await rq('/v1/agents/check?email=a@x.com', 'GET', { 'X-Hub-Key': 'cc-key' })).json()).active, true);
  assert.strictEqual((await rq('/v1/agents', 'DELETE', { 'X-Admin-Key': 'adm-key' }, { email: 'a@x.com' })).status, 200);
  assert.strictEqual((await rq('/v1/agents', 'GET', { 'X-Admin-Key': 'wrong' })).status, 401);
  assert.strictEqual((await worker.fetch(new Request('https://hub.test/v1/agents', { headers: { 'X-Admin-Key': 'x' } }), { ...env, ADMIN_KEY: undefined })).status, 401);
});

function room() { // a room whose "desktop" answers from `live.rows`
  const st = mem(); const live = { on: true, rows: [] }; let clock = Date.parse('2026-12-10T10:00:00Z');
  const core = new RoomCore({ sockets: () => (live.on ? [{ ws: {}, info: { lastSeen: clock } }] : []), touch: () => {}, storage: st, now: () => clock });
  core.roundTrip = async (f) => ({ status: 200, json: { ok: true, data: live.rows.filter((x) => (!f.path.includes('date=') || f.path.includes('date=' + x.date)) ) } });
  return { core, live, st, tick: (ms) => { clock += ms; } };
}
const row = (id, date, extra = {}) => ({ id, date, patient_name: 'P' + id, status: 'booked', seq: id, doctor_id: 1, ...extra });

test('archive: live reads are mirrored; when the clinic is off the call-centre still sees them (plus pending)', async () => {
  const r = room(); r.live.rows = [row(1, '2026-12-11'), row(2, '2026-12-11'), row(3, '2026-12-12')];
  await r.core.call('GET', 'api/appointments?date=2026-12-11'); await r.core.call('GET', 'api/appointments?from=2026-12-12&to=2026-12-12');
  r.live.on = false;
  const off = await r.core.call('GET', 'api/appointments?date=2026-12-11'); assert.strictEqual(off.status, 200); assert.ok(off.json.offline && off.json.archive); assert.deepStrictEqual(off.json.data.map((x) => x.id), [1, 2]);
  assert.deepStrictEqual((await r.core.call('GET', 'api/appointments?from=2026-12-11&to=2026-12-13')).json.data.map((x) => x.id), [1, 2, 3]);
  await r.core.call('POST', 'api/appointments', { patientName: 'Waiting', date: '2026-12-11', clientId: 'cid-000001', callCenterId: 'callcenter' }, 'cc');
  const mix = (await r.core.call('GET', 'api/appointments?date=2026-12-11')).json.data; assert.strictEqual(mix.length, 3); assert.strictEqual(mix[0].status, 'pending'); // pending first, then the archive
});

test('archive: a deleted/changed row is updated, filtered queries and pending rows never pollute it, writes only on change', async () => {
  const r = room(); r.live.rows = [row(1, '2026-12-11'), row(2, '2026-12-11')];
  await r.core.call('GET', 'api/appointments?date=2026-12-11'); let puts = 0; const put = r.st.put; r.st.put = async (k, v) => { puts++; return put(k, v); };
  await r.core.call('GET', 'api/appointments?date=2026-12-11'); assert.strictEqual(puts, 0); // nothing changed -> nothing written
  puts = 0; await r.core.call('GET', 'api/appointments?date=2026-12-11'); assert.strictEqual(puts, 0);
  r.live.rows = [row(1, '2026-12-11', { status: 'arrived' })]; await r.core.call('GET', 'api/appointments?date=2026-12-11'); // row 2 deleted at the clinic, row 1 changed
  r.live.on = false; const d = (await r.core.call('GET', 'api/appointments?date=2026-12-11')).json.data; assert.deepStrictEqual(d.map((x) => [x.id, x.status]), [[1, 'arrived']]);
  r.live.on = true; r.live.rows = [row(9, '2026-12-11')]; await r.core.call('GET', 'api/appointments?date=2026-12-11&doctor_id=5'); // filtered: must not replace the day
  r.live.on = false; assert.deepStrictEqual((await r.core.call('GET', 'api/appointments?date=2026-12-11')).json.data.map((x) => x.id), [1]);
  assert.strictEqual((await r.core.call('GET', 'api/appointments?date=2026-12-11&doctor_id=5')).json.data.length, 0); // unknown filter: no archive served
});

test('archive: rows older than the retention window are pruned', async () => {
  const r = room(); r.live.rows = [row(1, '2025-11-20')]; await r.core.call('GET', 'api/appointments?date=2025-11-20'); assert.strictEqual([...(await r.st.list({ prefix: 'ap:' })).keys()].length, 1);
  r.tick(20 * 864e5); r.live.rows = [row(2, '2026-12-11')]; await r.core.call('GET', 'api/appointments?date=2026-12-11');
  assert.strictEqual([...(await r.st.list({ prefix: 'ap:' })).keys()].some((k) => k.includes('2025-11-20')), false); assert.ok(ARCHIVE_DAYS >= 365);
});

test('offline call-centre booking gets a provisional queue number that continues the clinic\'s last numbers, and is kept for delivery', async () => {
  const r = room(); r.live.rows = [row(1, '2026-12-11', { seq: 4 }), row(2, '2026-12-11', { seq: 5 })];
  await r.core.call('GET', 'api/appointments?date=2026-12-11'); r.live.on = false;
  const b = (n, extra = {}) => r.core.call('POST', 'api/appointments', { patientName: 'N' + n, date: '2026-12-11', doctorId: 1, clientId: 'cid-00000' + n, callCenterId: 'callcenter', ...extra }, 'cc');
  const a1 = await b(1), a2 = await b(2); assert.strictEqual(a1.json.data.seq, 6); assert.strictEqual(a2.json.data.seq, 7); assert.ok(a1.json.data.provisional);
  assert.strictEqual((await b(1)).json.data.seq, 6); // retry of the same booking keeps its number
  assert.strictEqual((await b(3, { doctorId: 2 })).json.data.seq, 1); // another doctor: own numbering
  assert.strictEqual((await b(4, { type: 'therapy', doctorId: 0 })).json.data.seq, null); // therapy has no queue number
  const q = await r.core.queueSnapshot(); assert.strictEqual(q.queued, 4); const stored = (await r.st.get('q')).find((x) => x.qid === 'cid-000001'); assert.strictEqual(stored.body.preferredSeq, 6);
  const shown = (await r.core.call('GET', 'api/appointments?date=2026-12-11')).json.data; assert.deepStrictEqual(shown.filter((x) => x.status === 'pending' && x.doctor_id === 1).map((x) => x.seq).sort(), [6, 7]);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: 'Walk', date: '2026-12-11', doctorId: 1 })).json.data.seq, null); // ordinary (non call-centre) bookings are not numbered here
});

test('therapist accounts: linked to a staff profile per centre; the app can only run its own whitelisted commands for that profile', async () => {
  const state = { storage: mem() }; const reg = new Registry(state, {}); reg.core.it = 1000; const sent = [];
  const env = { HUB_KEY: 'cc-key', ADMIN_KEY: 'adm-key', LINK_SECRET: 's', CENTERS: 'babil:B,najaf:N', REGISTRY: { idFromName: (n) => n, get: () => ({ fetch: (r) => reg.fetch(r) }) },
    ROOM: { idFromName: (n) => n, get: (id) => ({ fetch: async (r) => { sent.push({ id, role: r.headers.get('X-Role'), body: JSON.parse(await r.text()) }); return new Response(JSON.stringify({ ok: true, data: { fine: 1 } }), { headers: { 'Content-Type': 'application/json' } }); } }) } };
  const rq = (path, method, headers, body) => worker.fetch(new Request('https://hub.test' + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const ADM = { 'X-Admin-Key': 'adm-key' }, CC = { 'X-Hub-Key': 'cc-key' };
  assert.strictEqual((await rq('/v1/therapists', 'POST', CC, { email: 't@x.com', password: 'secret1' })).status, 401); // the site key cannot create accounts
  assert.strictEqual((await rq('/v1/therapists', 'POST', ADM, { email: 't@x.com', name: 'سارة', password: 'secret1', links: [{ center: 'babil', kind: 'therapist', id: 7 }, { center: 'najaf', id: 3 }, { center: 'BAD CENTER', id: 1 }] })).status, 200);
  const list = (await (await rq('/v1/therapists', 'GET', ADM)).json()).data; assert.deepStrictEqual(list[0].links.map((l) => l.center + ':' + l.id), ['babil:7', 'najaf:3']);
  const login = await (await rq('/v1/therapists/login', 'POST', CC, { email: 't@x.com', password: 'secret1' })).json(); assert.ok(login.ok); assert.strictEqual(login.links.length, 2);
  assert.strictEqual((await rq('/v1/therapists/login', 'POST', ADM, { email: 't@x.com', password: 'secret1' })).status, 401);
  // commands: therapistId always comes from the account's link for that centre
  const ok = await rq('/v1/th', 'POST', CC, { email: 't@x.com', center: 'najaf', cmd: 'thToday', args: { therapistId: 999, x: 1 } }); assert.strictEqual(ok.status, 200);
  assert.deepStrictEqual([sent[0].id, sent[0].role, sent[0].body.cmd, sent[0].body.args.therapistId, sent[0].body.args.who], ['najaf', 'th', 'thToday', 3, 'سارة']);
  assert.strictEqual((await rq('/v1/th', 'POST', CC, { email: 't@x.com', center: 'babil', cmd: 'backup' })).status, 403); // not whitelisted
  assert.strictEqual((await rq('/v1/th', 'POST', CC, { email: 't@x.com', center: 'karbala', cmd: 'thToday' })).status, 403); // not linked there
  assert.strictEqual((await rq('/v1/th', 'POST', ADM, { email: 't@x.com', center: 'babil', cmd: 'thToday' })).status, 401); // only the site
  await rq('/v1/therapists', 'POST', ADM, { email: 't@x.com', active: false }); assert.strictEqual((await rq('/v1/th', 'POST', CC, { email: 't@x.com', center: 'babil', cmd: 'thToday' })).status, 401); // switching an account off stops it at once
  await rq('/v1/therapists', 'POST', ADM, { email: 't@x.com', active: true }); assert.strictEqual((await rq('/v1/th', 'POST', CC, { email: 't@x.com', center: 'babil', cmd: 'thToday' })).status, 200); assert.strictEqual(sent.length, 2); // links survive an edit that does not mention them
  assert.strictEqual((await rq('/v1/th', 'POST', CC, { email: 'nobody@x.com', center: 'babil', cmd: 'thToday' })).status, 401);
});

test('therapist /check tells the site whether an account may still sign in', async () => {
  const state = { storage: mem() }; const reg = new Registry(state, {}); reg.core.it = 1000;
  const env = { HUB_KEY: 'cc-key', ADMIN_KEY: 'adm-key', LINK_SECRET: 's', CENTERS: 'babil:B', REGISTRY: { idFromName: () => 'a', get: () => ({ fetch: (r) => reg.fetch(r) }) } };
  const rq = (path, method, headers, body) => worker.fetch(new Request('https://hub.test' + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  await rq('/v1/therapists', 'POST', { 'X-Admin-Key': 'adm-key' }, { email: 't@x.com', name: 'س', password: 'secret1', links: [{ center: 'babil', id: 2 }] });
  const ok = await (await rq('/v1/therapists/check?email=t@x.com', 'GET', { 'X-Hub-Key': 'cc-key' })).json(); assert.deepStrictEqual([ok.active, ok.links[0].id], [true, 2]);
  assert.strictEqual((await rq('/v1/therapists/check?email=t@x.com', 'GET', {})).status, 401); assert.strictEqual((await rq('/v1/therapists/check?email=zz@x.com', 'GET', { 'X-Hub-Key': 'cc-key' })).status, 401);
});

test('TH_KEY opens only the therapist routes and the centre list, never the clinic or call-centre routes', async () => {
  const state = { storage: mem() }; const reg = new Registry(state, {}); reg.core.it = 1000;
  const env = { HUB_KEY: 'cc-key', TH_KEY: 'th-key', ADMIN_KEY: 'adm-key', LINK_SECRET: 's', CENTERS: 'babil:B', REGISTRY: { idFromName: () => 'a', get: () => ({ fetch: (r) => reg.fetch(r) }) }, ROOM: { idFromName: (n) => n, get: () => ({ fetch: async () => new Response('{"ok":true}') }) } };
  const rq = (path, method, headers, body) => worker.fetch(new Request('https://hub.test' + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  await rq('/v1/therapists', 'POST', { 'X-Admin-Key': 'adm-key' }, { email: 't@x.com', name: 'س', password: 'secret1', links: [{ center: 'babil', id: 2 }] });
  assert.strictEqual((await rq('/v1/therapists/login', 'POST', { 'X-Hub-Key': 'th-key' }, { email: 't@x.com', password: 'secret1' })).status, 200);
  assert.strictEqual((await rq('/v1/centers', 'GET', { 'X-Hub-Key': 'th-key' })).status, 200);
  for (const [path, m] of [['/v1/c/babil/queue', 'GET'], ['/v1/c/babil/api/appointments', 'GET'], ['/v1/c/babil/cmd', 'POST'], ['/v1/agents/login', 'POST'], ['/v1/therapists', 'GET']]) assert.strictEqual((await rq(path, m, { 'X-Hub-Key': 'th-key' }, m === 'POST' ? {} : undefined)).status, 401, path);
});

test('/v1/therapists/staff: admin only, known centre only, asks the centre\'s clinic PC for its staff profiles', async () => {
  const state = { storage: mem() }; const reg = new Registry(state, {}); const seen = [];
  const env = { HUB_KEY: 'cc-key', TH_KEY: 'th-key', ADMIN_KEY: 'adm-key', LINK_SECRET: 's', CENTERS: 'babil:B', REGISTRY: { idFromName: () => 'a', get: () => ({ fetch: (r) => reg.fetch(r) }) }, ROOM: { idFromName: (n) => n, get: (id) => ({ fetch: async (r) => { seen.push([id, new URL(r.url).pathname, r.headers.get('X-Role'), await r.text()]); return new Response('{"ok":true,"data":{"therapists":[]}}'); } }) } };
  const rq = (path, headers) => worker.fetch(new Request('https://hub.test' + path, { method: 'GET', headers }), env);
  for (const h of [{}, { 'X-Hub-Key': 'cc-key' }, { 'X-Hub-Key': 'th-key' }, { 'X-Admin-Key': 'wrong' }]) assert.strictEqual((await rq('/v1/therapists/staff?center=babil', h)).status, 401); assert.strictEqual(seen.length, 0);
  assert.strictEqual((await rq('/v1/therapists/staff?center=nope', { 'X-Admin-Key': 'adm-key' })).status, 404);
  assert.strictEqual((await rq('/v1/therapists/staff?center=babil', { 'X-Admin-Key': 'adm-key' })).status, 200); assert.deepStrictEqual(seen, [['babil', '/cmd', 'adm', '{"cmd":"thStaff","args":{}}']]);
});

test('centre manager login: e-mail + the centre code gives a token for that centre only; wrong codes lock out', async () => {
  const state = { storage: mem() }; const reg = new Registry(state, {}); const sent = [];
  const env = { HUB_KEY: 'cc-key', ADMIN_KEY: 'adm-key', LINK_SECRET: 's', CENTERS: 'babil:B,najaf:N', CENTER_CODES: 'babil:BAB-1234,najaf:NAJ-9876', CENTER_ADMINS: 'najaf:boss@x.com', REGISTRY: { idFromName: (n) => n, get: () => ({ fetch: (r) => reg.fetch(r) }) },
    ROOM: { idFromName: (n) => n, get: (id) => ({ fetch: async (r) => { sent.push([id, new URL(r.url).pathname, r.headers.get('X-Role')]); return new Response(JSON.stringify({ ok: true, data: {} }), { headers: { 'Content-Type': 'application/json' } }); } }) } };
  const rq = (path, method, headers, body, ip = '1.1.1.1') => worker.fetch(new Request('https://hub.test' + path, { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const ok = await rq('/v1/admin/login', 'POST', {}, { email: 'Mgr@X.com', code: 'BAB-1234' }); assert.strictEqual(ok.status, 200); const j = await ok.json(); assert.strictEqual(j.center, 'babil');
  const B = { Authorization: 'Bearer ' + j.token };
  const cs = await (await rq('/v1/centers', 'GET', B)).json(); assert.deepStrictEqual(cs.data.map((c) => c.id), ['babil']); // only its own centre
  assert.strictEqual((await rq('/v1/c/babil/cmd', 'POST', B, { cmd: 'live', args: {} })).status, 200);
  assert.strictEqual((await rq('/v1/c/najaf/cmd', 'POST', B, { cmd: 'live', args: {} })).status, 401); // never another centre
  assert.strictEqual((await rq('/v1/agents', 'GET', B)).status, 401); // and not the staff accounts
  assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'a@x.com', code: 'NAJ-9876' })).status, 401); // allow-list for najaf: this e-mail is not on it
  assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'BOSS@x.com', code: 'NAJ-9876' })).status, 200);
  assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'a@x.com', code: 'nope-nope' }, '9.9.9.9')).status, 401);
  assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'not-an-email', code: 'BAB-1234' })).status, 400);
  for (let i = 0; i < 8; i++) await rq('/v1/admin/login', 'POST', {}, { email: 'a@x.com', code: 'wrong-' + i }, '8.8.8.8');
  assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'a@x.com', code: 'BAB-1234' }, '8.8.8.8')).status, 429); // that address is locked even with the right code
  assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'a@x.com', code: 'BAB-1234' }, '2.2.2.2')).status, 200); // others are not
  env.CENTER_CODES = ''; assert.strictEqual((await rq('/v1/admin/login', 'POST', {}, { email: 'a@x.com', code: 'BAB-1234' })).status, 503);
});

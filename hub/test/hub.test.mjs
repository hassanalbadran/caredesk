import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { RoomCore, LIVE_MS } from '../src/core.js';
import worker, { Room } from '../src/index.js';
import { verify, authorize } from '../src/auth.js';
const { create } = createRequire(import.meta.url)('../../src/main/link.js');

// ---- in-memory room + a fake "desktop" built from the REAL link client, wired through fake sockets ----
function room() {
  const store = new Map(); const socks = []; const pushes = []; let clock = 1000;
  const core = new RoomCore({ sockets: () => socks.map((s) => ({ ws: s, info: s.att })), touch: (ws, p) => Object.assign(ws.att, p), storage: { get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); }, list: async ({ prefix = '', start = '', limit = Infinity } = {}) => new Map([...store.entries()].filter(([k]) => k.startsWith(prefix) && (!start || k >= start)).sort(([a], [b]) => a.localeCompare(b)).slice(0, limit)) }, push: async (d) => { pushes.push(d); }, now: () => clock });
  return { core, socks, pushes, store, tick: (ms) => { clock += ms; }, now: () => clock };
}
const WSLAST = {};
function desktop(r, handle, command, snapshot) {
  class FakeWS { // the hub side of the socket is `peer`
    constructor() { WSLAST.ws = this; this.readyState = 0; this.peer = { att: { connectedAt: r.now(), lastSeen: r.now() }, send: (d) => queueMicrotask(() => this.onmessage && this.onmessage({ data: d })) }; r.socks.push(this.peer); queueMicrotask(() => { this.readyState = 1; this.onopen && this.onopen(); }); }
    send(d) { queueMicrotask(() => r.core.onMessage(this.peer, d)); }
    close() { this.readyState = 3; r.socks.splice(r.socks.indexOf(this.peer), 1); this.onclose && this.onclose({ code: 1000 }); }
  }
  const timers = [], ivs = []; const link = create({ hubUrl: 'https://hub.test', getToken: async () => 'tok', handle, command, name: () => 'PC-1', version: () => '1.2.0', snapshot, WS: FakeWS, setTimeoutFn: (f) => { timers.push(f); return timers.length; }, clearTimeoutFn: () => {}, setIntervalFn: (f) => { ivs.push(f); return ivs.length; }, clearIntervalFn: () => {} });
  return { link, timers, ivs };
}
const wait = () => new Promise((r) => setTimeout(r, 5));
async function signedToken(secret, payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return body + '.' + sig;
}

test('sync API stores timestamped patient and booking changes, applies LWW, preserves tombstones, and pages by cursor', async () => {
  const r = room();
  const first = await r.core.syncPost({ changes: [
    { entity: 'patients', id: 12, op: 'upsert', updatedAt: 100, data: { name: 'A', updated_at: 100 } },
    { entity: 'bookings', id: 44, op: 'upsert', updatedAt: 110, data: { patient_id: 12, updated_at: 110 } },
  ] });
  assert.deepStrictEqual(first, { status: 200, body: { accepted: 2, applied: 2, cursor: 2 } });
  const stale = await r.core.syncPost({ changes: [{ entity: 'patients', id: 12, op: 'upsert', updatedAt: 90, data: { name: 'stale' } }] });
  assert.strictEqual(stale.body.applied, 0); assert.strictEqual(stale.body.cursor, 2);
  const newer = await r.core.syncPost({ changes: [{ entity: 'patients', id: 12, op: 'upsert', updatedAt: 120, data: { name: 'new', updated_at: 120 } }] });
  assert.strictEqual(newer.body.cursor, 3);
  const del = await r.core.syncPost({ changes: [{ entity: 'bookings', id: 44, op: 'delete', updatedAt: 130 }] });
  assert.strictEqual(del.body.cursor, 4);
  const page1 = await r.core.syncGet(0, 2);
  assert.deepStrictEqual(page1.changes.map((x) => [x.entity, x.id, x.op]), [['patients', 12, 'upsert'], ['bookings', 44, 'upsert']]);
  assert.strictEqual(page1.cursor, 2); assert.strictEqual(page1.latestCursor, 4); assert.strictEqual(page1.hasMore, true);
  const page2 = await r.core.syncGet(page1.cursor, 2);
  assert.deepStrictEqual(page2.changes.map((x) => [x.entity, x.id, x.op, x.updatedAt]), [['patients', 12, 'upsert', 120], ['bookings', 44, 'delete', 130]]);
  assert.strictEqual(page2.cursor, 4); assert.strictEqual(page2.hasMore, false);
  assert.deepStrictEqual(await r.core.syncGet(4, 10), { changes: [], cursor: 4, latestCursor: 4, hasMore: false });
});

test('stale sync batches do not emit redundant sync notifications', async () => {
  const r = room(); const sent = []; const sock = { att: { lastSeen: r.now(), connectedAt: r.now() }, send: (m) => sent.push(JSON.parse(m)) }; r.socks.push(sock);
  await r.core.syncPost({ changes: [{ entity: 'patients', id: 1, op: 'upsert', updatedAt: 100, data: { name: 'A' } }] });
  assert.strictEqual(sent.filter((m) => m.t === 'sync:available').length, 1);
  await r.core.syncPost({ changes: [{ entity: 'patients', id: 1, op: 'upsert', updatedAt: 90, data: { name: 'stale' } }] });
  assert.strictEqual(sent.filter((m) => m.t === 'sync:available').length, 1);
});

test('sync API validates change shapes and limits without writing partial batches', async () => {
  const r = room();
  const bad = await r.core.syncPost({ changes: [
    { entity: 'patients', id: 1, op: 'upsert', updatedAt: 1, data: { name: 'valid' } },
    { entity: 'secretaries', id: 2, op: 'delete', updatedAt: 2 },
  ] });
  assert.strictEqual(bad.status, 400); assert.strictEqual(bad.body.index, 1);
  assert.strictEqual((await r.core.syncGet(0)).latestCursor, 0);
  assert.strictEqual((await r.core.syncPost({ changes: [] })).status, 400);
  assert.strictEqual((await r.core.syncPost({ changes: [{ entity: 'patients', id: 0, op: 'delete', updatedAt: 1 }] })).status, 400);
  assert.strictEqual((await r.core.syncPost({ changes: [{ entity: 'patients', id: 1, op: 'delete', updatedAt: -1 }] })).status, 400);
});

test('sync HTTP route authorizes clinic accounts, denies call-centre keys, and serves GET/POST deltas', async () => {
  const storage = new Map(); const sockets = [];
  const state = { storage: { get: async (k) => storage.get(k), put: async (k, v) => storage.set(k, v), list: async ({ prefix = '', start = '', limit = Infinity } = {}) => new Map([...storage.entries()].filter(([k]) => k.startsWith(prefix) && (!start || k >= start)).sort(([a], [b]) => a.localeCompare(b)).slice(0, limit)), deleteAlarm: async () => {} }, getWebSockets: () => sockets, acceptWebSocket() {} };
  const env = { LINK_SECRET: 'secret', HUB_KEY: 'call-centre-key', CENTERS: 'babil:Babil', ROOM: { idFromName: (id) => id, get: () => ({ fetch: (req) => new Room(state, env).fetch(req), queueSnapshot: async () => new Room(state, env).core.queueSnapshot() }) } };
  const req = async (roleToken, method, path, body) => worker.fetch(new Request('https://hub.test' + path, { method, headers: { Authorization: 'Bearer ' + roleToken, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const own = await signedToken('secret', { k: 'own', c: 'babil', exp: Date.now() + 60000 });
  const dev = await signedToken('secret', { k: 'dev', c: 'babil', exp: Date.now() + 60000 });
  const adm = await signedToken('secret', { k: 'adm', exp: Date.now() + 60000 });
  const ccPost = await worker.fetch(new Request('https://hub.test/v1/c/babil/sync', { method: 'POST', headers: { 'X-Hub-Key': 'call-centre-key', 'Content-Type': 'application/json' }, body: JSON.stringify({ changes: [{ entity: 'patients', id: 1, op: 'delete', updatedAt: 1 }] }) }), env);
  assert.strictEqual(ccPost.status, 403);
  const qstatus = await worker.fetch(new Request('https://hub.test/v1/c/babil/queue', { headers: { 'X-Hub-Key': 'call-centre-key' } }), env); assert.strictEqual(qstatus.status, 200); assert.strictEqual((await qstatus.json()).data.queued, 0);
  const up = await req(own, 'POST', '/v1/c/babil/sync', { changes: [{ entity: 'patients', id: 1, op: 'upsert', updatedAt: 10, data: { name: 'Ali' } }] });
  assert.strictEqual(up.status, 200); assert.strictEqual((await up.json()).cursor, 1);
  const devPost = await req(dev, 'POST', '/v1/c/babil/sync', { changes: [{ entity: 'patients', id: 2, op: 'upsert', updatedAt: 11, data: { name: 'Sara' } }] });
  assert.strictEqual(devPost.status, 200);
  const get = await req(adm, 'GET', '/v1/c/babil/sync?since=0'); const payload = await get.json();
  assert.deepStrictEqual(payload.data.changes.map((x) => [x.entity, x.id, x.data.name]), [['patients', 1, 'Ali'], ['patients', 2, 'Sara']]);
  assert.strictEqual((await req(own, 'GET', '/v1/c/babil/sync?since=nope')).status, 400);
  const wrongCenter = await req(own, 'GET', '/v1/c/najaf/sync?since=0'); assert.strictEqual(wrongCenter.status, 404);
});

test('call-centre request reaches the desktop and the answer comes back', async () => {
  const r = room(); const seen = []; const d = desktop(r, async (m, p, b) => { seen.push([m, p, b]); return { status: 201, json: { ok: true, data: { id: 7, seq: 4, missing: [] } } }; }, async () => ({}));
  d.link.start(); await wait(); assert.strictEqual(r.core.live().length, 1); assert.strictEqual(r.socks[0].att.name, 'PC-1');
  const res = await r.core.call('POST', 'api/appointments', { patientName: 'x' }); assert.deepStrictEqual([res.status, res.json.data.seq], [201, 4]); assert.deepStrictEqual(seen[0], ['POST', 'api/appointments', { patientName: 'x' }]);
  assert.strictEqual((await r.core.status()).online, true);
});

test('commands: ok, failing command, unknown error does not crash', async () => {
  const r = room(); const d = desktop(r, async () => ({ status: 200, json: {} }), async (c, a) => { if (c === 'boom') throw new Error('nope'); return { echo: c, a }; });
  d.link.start(); await wait();
  assert.deepStrictEqual((await r.core.cmd('stats', { x: 1 })).json, { ok: true, data: { echo: 'stats', a: { x: 1 } } });
  const bad = await r.core.cmd('boom'); assert.strictEqual(bad.status, 400); assert.strictEqual(bad.json.error, 'nope');
});

test('offline queue is capped at 50; ordinary traffic reserves 20 call-centre places, CC overflow is rejected with count', async () => {
  const r = room();
  r.core.callCenterIds.add('callcenter');
  for (let i = 0; i < 30; i++) assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: `Clinic ${i}`, date: '2026-12-01' })).status, 202);
  const ordinaryOverflow = await r.core.call('POST', 'api/appointments', { patientName: 'Clinic extra', date: '2026-12-01' }); assert.strictEqual(ordinaryOverflow.status, 429); assert.strictEqual(ordinaryOverflow.json.queued, 30);
  for (let i = 0; i < 20; i++) assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: `CC ${i}`, date: '2026-12-01', source: 'callcenter', callCenterId: 'callcenter' })).status, 202);
  const full = await r.core.call('POST', 'api/appointments', { patientName: 'CC extra', date: '2026-12-01', source: 'callcenter', callCenterId: 'callcenter' }); assert.strictEqual(full.status, 429); assert.strictEqual(full.json.queued, 50); assert.strictEqual((await r.core.queueSnapshot()).queueLimit, 50);
});

test('connected clinic flushes a call-centre booking immediately without holding the queue mutex', async () => {
  let core; const delivered = [], frames = []; const peer = { att: { connectedAt: 1000, lastSeen: 1000 }, send: (raw) => { const frame = JSON.parse(raw); frames.push(frame); if (frame.t === 'req') queueMicrotask(() => core.onMessage(peer, JSON.stringify({ t: 'res', id: frame.id, status: 201, json: { ok: true } }))); } };
  const store = new Map(); core = new (await import('../src/core.js')).RoomCore({ sockets: () => [{ ws: peer, info: peer.att }], touch: () => {}, storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) }, callCenterIds: ['callcenter'], now: () => 1000 });
  const res = await core.call('POST', 'api/appointments', { patientName: 'Priority', date: '2026-12-01', source: 'callcenter', callCenterId: 'callcenter', clientId: 'cc-client-0001' });
  const flushed = await core.flush();
  for (let i = 0; i < 30 && frames.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.strictEqual(res.status, 202); assert.strictEqual(flushed, 1); assert.strictEqual(frames.filter((x) => x.t === 'req').length, 1); assert.strictEqual(frames.find((x) => x.t === 'req').body.patientName, 'Priority'); assert.strictEqual((await core.status()).queued, 0);
});

test('offline: reads fail with 503, bookings are queued and delivered when the PC reconnects', async () => {
  const r = room(); assert.strictEqual((await r.core.call('GET', 'api/doctors')).status, 503);
  const q = await r.core.call('POST', 'api/appointments', { patientName: 'Ali', date: '2026-12-01' }); assert.strictEqual(q.status, 202); assert.ok(q.json.queued); assert.strictEqual((await r.core.status()).queued, 1);
  assert.strictEqual((await r.core.call('PATCH', 'api/appointments/3', {})).status, 503); // edits are never queued
  const got = []; const d = desktop(r, async (m, p, b) => { got.push(b); return { status: 201, json: { ok: true } }; }, async () => ({})); d.link.start(); await wait(); await wait(); await wait();
  assert.strictEqual(got.length, 1); assert.strictEqual(got[0].patientName, 'Ali'); assert.ok(got[0].queuedAt); assert.strictEqual((await r.core.status()).queued, 0);
  assert.ok((await r.core.events()).some((e) => e.name === 'queued.delivered'));
});

test('offline cache: doctors synced once, call-centre still reads them, books, and sees its own pending rows', async () => {
  const r = room(); r.core.callCenterIds.add('callcenter'); let docs = [{ id: 2, name: 'د. علي', start: '09:00', end: '14:00', days_off: ['fri'], est_min: 15 }];
  const d = desktop(r, async () => ({ status: 201, json: { ok: true } }), async () => ({}), () => docs); d.link.start(); await wait(); await wait();
  assert.strictEqual((await r.core.call('GET', 'api/doctors')).json.cached, undefined); // live device -> goes through (fake desktop answers), not the cache
  d.link.stop(); await r.core.onClose(); assert.strictEqual(r.core.live().length, 0);
  const g = await r.core.call('GET', 'api/doctors'); assert.strictEqual(g.status, 200); assert.ok(g.json.cached); assert.deepStrictEqual(g.json.data[0], { id: 2, name: 'د. علي', start: '09:00', end: '14:00', days_off: ['fri'], est_min: 15 });
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { name: 'x' })).status, 400); // no date
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: 'x', date: '1/2/2026' })).status, 400);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: 'Sara', date: '2026-12-05', doctorId: 2, phone: '07', source: 'callcenter', callCenterId: 'callcenter' })).status, 202);
  const l = await r.core.call('GET', 'api/appointments?date=2026-12-05'); assert.strictEqual(l.json.data.length, 1); assert.strictEqual(l.json.data[0].status, 'pending'); assert.strictEqual(l.json.data[0].patient_name, 'Sara'); assert.deepStrictEqual(l.json.data[0].missing, []);
  assert.strictEqual((await r.core.call('GET', 'api/appointments?date=2026-12-06')).json.data.length, 0);
  assert.strictEqual((await r.core.call('GET', 'api/appointments?from=2026-12-01&to=2026-12-31')).json.data.length, 1);
  assert.strictEqual((await r.core.call('GET', 'api/patients')).status, 503);
});

test('offline queue is capped at 50 and reserves 20 positions for call-centre requests', async () => {
  const r = room(); r.core.callCenterIds.add('callcenter');
  for (let i = 0; i < 30; i++) assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: `Clinic ${i}`, date: '2026-12-08' })).status, 202);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: 'Clinic overflow', date: '2026-12-08' })).status, 429);
  for (let i = 0; i < 20; i++) assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: `CC ${i}`, date: '2026-12-08', source: 'callcenter', callCenterId: 'callcenter' })).status, 202);
  assert.strictEqual((await r.core.status()).queued, 50);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: 'CC overflow', date: '2026-12-08', source: 'callcenter', callCenterId: 'callcenter' })).status, 429);
  const snap = await r.core.queueSnapshot(); assert.strictEqual(snap.queued, 50); assert.strictEqual(snap.queueLimit, 50); assert.strictEqual(snap.online, false);
});

test('offline cache: unknown clinic that never connected says needsFirstConnect', async () => {
  const r = room(); const g = await r.core.call('GET', 'api/doctors'); assert.strictEqual(g.status, 503); assert.ok(g.json.needsFirstConnect);
});

test('link client sends doctors on connect and again only when they change', async () => {
  const r = room(); let docs = [{ id: 1, name: 'A' }]; const d = desktop(r, async () => ({ status: 200, json: {} }), async () => ({}), () => docs);
  d.link.start(); await wait(); await wait(); const first = await r.store.get('doctors'); assert.strictEqual(first.list[0].name, 'A');
  d.ivs.at(-1)(); await wait(); assert.strictEqual((await r.store.get('doctors')).list.length, 1); // heartbeat, nothing changed -> no new sync frame
  docs = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]; d.ivs.at(-1)(); await wait(); await wait(); assert.strictEqual((await r.store.get('doctors')).list.length, 2); // changed -> synced
  await r.core.onMessage(r.socks[0], JSON.stringify({ t: 'sync', doctors: 'junk' })); assert.strictEqual((await r.store.get('doctors')).list.length, 2); // malformed frame ignored
});

test('queued bookings are delivered strictly in the order received, once each, with a clientId (no duplicates, no reordering)', async () => {
  const r = room(); const book = (n, extra = {}) => r.core.call('POST', 'api/appointments', { patientName: n, date: '2026-12-05', ...extra });
  await book('first'); r.tick(5); await book('second', { clientId: 'cid-12345678' }); r.tick(5); const dup = await book('second', { clientId: 'cid-12345678' }); assert.ok(dup.json.duplicate); r.tick(5); await book('third');
  assert.strictEqual((await r.core.status()).queued, 3);
  const got = []; const d = desktop(r, async (m, p, b) => { await new Promise((ok) => setTimeout(ok, got.length === 0 ? 20 : 1)); got.push([b.patientName, b.clientId]); return { status: 201, json: { ok: true } }; }, async () => ({}));
  d.link.start(); for (let i = 0; i < 15 && got.length < 3; i++) await new Promise((ok) => setTimeout(ok, 10));
  assert.deepStrictEqual(got.map((x) => x[0]), ['first', 'second', 'third']); assert.strictEqual(got[1][1], 'cid-12345678'); assert.ok(got[0][1] && got[2][1]); assert.strictEqual((await r.core.status()).queued, 0);
  await r.core.flush(); assert.strictEqual(got.length, 3); // nothing left to resend
});

test('stale heartbeat = offline; heartbeat revives; events + push + offline alarm', async () => {
  const r = room(); const d = desktop(r, async () => ({ status: 200, json: {} }), async () => ({})); d.link.start(); await wait();
  r.tick(LIVE_MS + 1); assert.strictEqual(r.core.live().length, 0); await r.core.onMessage(r.socks[0], JSON.stringify({ t: 'hb' })); assert.strictEqual(r.core.live().length, 1);
  d.link.event('error', { type: 'error', title: 'تنبيه', body: 'E801' }, true); d.link.event('booking', { id: 1 }, false); await wait();
  assert.strictEqual(r.pushes.length, 1); assert.strictEqual(r.pushes[0].title, 'تنبيه'); assert.strictEqual((await r.core.events()).length, 2);
  d.link.stop(); await r.core.onClose(); await r.core.checkOffline('babil'); assert.strictEqual(r.pushes.at(-1).type, 'offline'); assert.ok(r.store.get('last'));
});

test('no answer within the timeout -> 504', async () => {
  const r = room(); r.socks.push({ att: { connectedAt: 1, lastSeen: 1000 }, send() {} });
  assert.strictEqual((await r.core.roundTrip({ t: 'req', method: 'GET', path: 'api/doctors' }, 20)).status, 504);
});

test('link client reconnects after a dropped connection and never connects without a token', async () => {
  const r = room(); const d = desktop(r, async () => ({ status: 200, json: {} }), async () => ({})); d.link.start(); await wait(); assert.strictEqual(d.link.state, 'online');
  WSLAST.ws.readyState = 3; r.socks.splice(0); WSLAST.ws.onclose({ code: 1006 }); assert.strictEqual(d.link.state, 'offline'); assert.strictEqual(d.timers.length, 1);
  d.timers.shift()(); await wait(); assert.strictEqual(d.link.state, 'online'); assert.strictEqual(r.core.live().length, 1);
  d.link.stop(); assert.strictEqual(d.link.state, 'off');
  const r2 = room(); const L = create({ hubUrl: 'https://h', getToken: async () => null, handle: async () => ({}), command: async () => ({}), name: () => 'x', version: () => '1', WS: class { constructor() { throw new Error('must not connect'); } }, setTimeoutFn: () => 1, clearTimeoutFn() {}, setIntervalFn: () => 1, clearIntervalFn() {} });
  L.start(); await wait(); assert.strictEqual(L.state, 'no-token'); assert.strictEqual(r2.socks.length, 0);
});

test('tokens: valid / tampered / expired / wrong kind; hub key only for call-centre', async () => {
  const enc = new TextEncoder(); const mint = async (secret, o) => { const body = Buffer.from(JSON.stringify(o)).toString('base64url'); const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return body + '.' + [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(body)))].map((x) => x.toString(16).padStart(2, '0')).join(''); };
  const env = { LINK_SECRET: 'sss', HUB_KEY: 'hubk' }; const good = await mint('sss', { k: 'own', c: 'babil', exp: Date.now() + 1e5 });
  assert.ok(await verify('sss', good)); assert.strictEqual(await verify('other', good), null); assert.strictEqual(await verify('sss', good.slice(0, -2) + '00'), null); assert.strictEqual(await verify('sss', await mint('sss', { k: 'own', exp: 1 })), null);
  const rq = (h) => new Request('https://x/', { headers: h });
  assert.deepStrictEqual(await authorize(rq({ Authorization: 'Bearer ' + good }), env, 'babil'), { role: 'own', center: 'babil' }); assert.strictEqual(await authorize(rq({ Authorization: 'Bearer ' + good }), env, 'najaf'), null);
  assert.strictEqual((await authorize(rq({ Authorization: 'Bearer ' + await mint('sss', { k: 'adm', exp: Date.now() + 1e5 }) }), env, 'najaf')).role, 'adm');
  assert.strictEqual((await authorize(rq({ 'X-Hub-Key': 'hubk' }), env, 'najaf')).role, 'cc'); assert.strictEqual(await authorize(rq({ 'X-Hub-Key': 'nope' }), env, 'najaf'), null);
  assert.strictEqual(await authorize(rq({ Authorization: 'Bearer ' + await mint('sss', { k: 'dev', c: 'babil', exp: Date.now() + 1e5 }) }), env, 'babil'), null); // a desktop token cannot call the API
});

test('plane webhook: secret registered by the PC over the socket, signature verified, forwarded; dropped when offline', async () => {
  const { createHmac } = await import('node:crypto'); const r = room(); const seen = [];
  const d = desktop(r, async (m, p, b) => { seen.push([m, p, b]); return { status: 200, json: { ok: true } }; }, async () => ({})); const sec = 'secret-12345678';
  const body = JSON.stringify({ event_id: 'e1', data: { id: 'x' } }); const sig = createHmac('sha256', sec).update(body).digest('hex');
  assert.strictEqual((await r.core.planeWebhook(body, sig)).status, 401); // no secret known yet
  d.link.start(); await wait(); WSLAST.ws.send(JSON.stringify({ t: 'plane', secret: sec })); await wait();
  assert.strictEqual((await r.core.planeWebhook(body, 'bad')).status, 401);
  assert.strictEqual((await r.core.planeWebhook(body, sig)).status, 200); assert.deepStrictEqual(seen.at(-1), ['POST', 'api/plane/webhook', JSON.parse(body)]);
  d.link.stop(); const off = await r.core.planeWebhook(body, sig); assert.strictEqual(off.status, 200); assert.ok(off.json.offline);
});

test('centre config: first PC uploads, second PC pulls it, newer version is pushed to the others, an older one is rejected', async () => {
  const r = room(); const got1 = [], got2 = [];
  const mk = (got) => { const d = desktop(r, async () => ({ status: 200, json: {} }), async () => ({})); d.link = create({ hubUrl: 'https://hub.test', getToken: async () => 'tok', handle: async () => ({ status: 200, json: {} }), command: async () => ({}), name: () => 'PC', version: () => '1', WS: undefined, onCfg: (b) => got.push(b) }); return d; };
  void mk; // the shared fake socket helper does not take onCfg, so drive frames by hand
  const d1 = desktop(r, async () => ({ status: 200, json: {} }), async () => ({})); d1.link.start(); await wait(); const ws1 = WSLAST.ws;
  const d2 = desktop(r, async () => ({ status: 200, json: {} }), async () => ({})); d2.link.start(); await wait(); const ws2 = WSLAST.ws;
  ws1.onmessage = (e) => got1.push(JSON.parse(e.data)); ws2.onmessage = (e) => got2.push(JSON.parse(e.data));
  ws1.send(JSON.stringify({ t: 'cfgpull' })); await wait(); assert.deepStrictEqual(got1.at(-1), { t: 'cfg', bundle: null });
  ws1.send(JSON.stringify({ t: 'cfgput', name: 'PC-1', bundle: { v: 1, data: { settings: { a: 1 }, tables: {} } } })); await wait();
  assert.strictEqual(got2.at(-1).bundle.v, 1); ws2.send(JSON.stringify({ t: 'cfgpull' })); await wait(); assert.strictEqual(got2.at(-1).bundle.data.settings.a, 1);
  ws2.send(JSON.stringify({ t: 'cfgput', bundle: { v: 2, data: { settings: { a: 2 }, tables: {} } } })); await wait(); assert.strictEqual(got1.at(-1).bundle.v, 2);
  ws1.send(JSON.stringify({ t: 'cfgput', bundle: { v: 1, data: { settings: { a: 9 }, tables: {} } } })); await wait(); assert.strictEqual(got1.at(-1).bundle.v, 2); assert.strictEqual(got1.at(-1).bundle.data.settings.a, 2);
});

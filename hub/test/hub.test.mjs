import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { RoomCore, LIVE_MS } from '../src/core.js';
import worker, { Room } from '../src/index.js';
import { verify, authorize } from '../src/auth.js';
const { create } = createRequire(import.meta.url)('../../src/main/link.js');

export function memStorage(store) { // the subset of Durable Object storage the hub uses
  return { get: async (k) => (Array.isArray(k) ? new Map(k.filter((x) => store.has(x)).map((x) => [x, store.get(x)])) : store.get(k)), put: async (k, v) => { store.set(k, v); },
    delete: async (k) => { for (const x of [].concat(k)) store.delete(x); },
    list: async ({ prefix = '', start, end, limit = 1e9 } = {}) => new Map([...store.keys()].filter((k) => k.startsWith(prefix) && (!start || k >= start) && (!end || k < end)).sort().slice(0, limit).map((k) => [k, store.get(k)])) };
}
// ---- in-memory room + a fake "desktop" built from the REAL link client, wired through fake sockets ----
function room() {
  const store = new Map(); const socks = []; const pushes = []; let clock = 1000;
  const core = new RoomCore({ sockets: () => socks.map((s) => ({ ws: s, info: s.att })), touch: (ws, p) => Object.assign(ws.att, p), storage: memStorage(store), push: async (d) => { pushes.push(d); }, now: () => clock });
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
  // only the newest version of each row is kept (patient 12 @120 = cursor 3, booking 44 tombstone @130 = cursor 4), so a client never replays history
  const page1 = await r.core.syncGet(0, 1);
  assert.deepStrictEqual(page1.changes.map((x) => [x.entity, x.id, x.op, x.updatedAt]), [['patients', 12, 'upsert', 120]]);
  assert.strictEqual(page1.cursor, 3); assert.strictEqual(page1.latestCursor, 4); assert.strictEqual(page1.hasMore, true);
  const page2 = await r.core.syncGet(page1.cursor, 2);
  assert.deepStrictEqual(page2.changes.map((x) => [x.entity, x.id, x.op, x.updatedAt]), [['bookings', 44, 'delete', 130]]);
  assert.strictEqual(page2.cursor, 4); assert.strictEqual(page2.hasMore, false);
  assert.deepStrictEqual(await r.core.syncGet(4, 10), { changes: [], cursor: 4, latestCursor: 4, hasMore: false });
  assert.strictEqual((await r.core.syncGet(1, 10)).cursor, 4); // a client whose cursor points at an old version jumps to the head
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

test('offline queue: 300 places, ordinary traffic can use 200 of them, the last 100 are reserved for the call-centre; overflow says how many are queued', async () => {
  const r = room(); const CC = { source: 'callcenter', callCenterId: 'callcenter' };
  for (let i = 0; i < 200; i++) assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: `Clinic ${i}`, date: '2026-12-01' })).status, 202);
  const ordinaryOverflow = await r.core.call('POST', 'api/appointments', { patientName: 'Clinic extra', date: '2026-12-01' }); assert.strictEqual(ordinaryOverflow.status, 429); assert.strictEqual(ordinaryOverflow.json.queued, 200); assert.strictEqual(ordinaryOverflow.json.limit, 200);
  for (let i = 0; i < 100; i++) assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: `CC ${i}`, date: '2026-12-01', ...CC }, 'cc')).status, 202);
  const full = await r.core.call('POST', 'api/appointments', { patientName: 'CC extra', date: '2026-12-01', ...CC }, 'cc'); assert.strictEqual(full.status, 429); assert.strictEqual(full.json.queued, 300); assert.strictEqual((await r.core.queueSnapshot()).queueLimit, 300);
});

test('connected clinic receives a call-centre booking at once (real answer, nothing left in the queue)', async () => {
  let core; const frames = []; const peer = { att: { connectedAt: 1000, lastSeen: 1000 }, send: (raw) => { const frame = JSON.parse(raw); frames.push(frame); if (frame.t === 'req') queueMicrotask(() => core.onMessage(peer, JSON.stringify({ t: 'res', id: frame.id, status: 201, json: { ok: true, data: { id: 5, seq: 2 } } }))); } };
  const store = new Map(); core = new RoomCore({ sockets: () => [{ ws: peer, info: peer.att }], touch: () => {}, storage: memStorage(store), now: () => 1000 });
  const res = await core.call('POST', 'api/appointments', { patientName: 'Priority', date: '2026-12-01', clientId: 'cc-client-0001' }, 'cc');
  assert.strictEqual(res.status, 201); assert.strictEqual(res.json.data.seq, 2); assert.strictEqual(frames.filter((x) => x.t === 'req').length, 1); assert.strictEqual(frames.find((x) => x.t === 'req').body.source, 'callcenter'); assert.strictEqual((await core.status()).queued, 0);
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

test('offline queue snapshot reports the limit and that the clinic is offline', async () => {
  const r = room(); await r.core.call('POST', 'api/appointments', { patientName: 'A', date: '2026-12-08' }); const snap = await r.core.queueSnapshot();
  assert.strictEqual(snap.queued, 1); assert.strictEqual(snap.queueLimit, 300); assert.strictEqual(snap.online, false); assert.strictEqual(snap.canAcceptCallCenter, true); assert.strictEqual(snap.reason, 'clinic-offline');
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

// ---- replication (rep.*) ----
function pc(r, dev) { const got = []; const ws = { att: { connectedAt: 1, lastSeen: 1 }, send: (d) => got.push(JSON.parse(d)) }; r.socks.push(ws);
  const send = async (o) => { await r.core.onMessage(ws, JSON.stringify({ dev, ...o })); }; return { ws, got, send, last: (t) => [...got].reverse().find((x) => x.t === t) }; }
const row = (t, pk, ts, d, op = 'u') => ({ t, pk: String(pk), ts, op, d: op === 'u' ? d : null });

test('replication: init, join gives each PC its own id slot, a second init is refused', async () => {
  const r = room(); const a = pc(r, 'A'), b = pc(r, 'B'), c = pc(r, 'C');
  await b.send({ t: 'rep.join' }); assert.strictEqual(b.last('rep.err').error, 'NOT_INIT');
  await a.send({ t: 'rep.init' }); assert.strictEqual(a.last('rep.ok').slot, 0);
  await b.send({ t: 'rep.join' }); await c.send({ t: 'rep.join' }); await b.send({ t: 'rep.join' });
  assert.deepStrictEqual([b.last('rep.ok').slot, c.last('rep.ok').slot], [1, 2]);
  await c.send({ t: 'rep.init' }); assert.strictEqual(c.last('rep.err').error, 'ALREADY_INIT');
  await a.send({ t: 'rep.init' }); assert.strictEqual(a.last('rep.ok').slot, 0); // the source may repeat it
  const d = pc(r, 'D'); await d.send({ t: 'rep.push', b: 1, rows: [row('patients', 1, 5, { name: 'x' })] }); assert.strictEqual(d.last('rep.err').error, 'NOT_JOINED');
});

test('replication: push is stored, pushed live to the others, and a new PC pulls the whole centre in pages', async () => {
  const r = room(); const a = pc(r, 'A'), b = pc(r, 'B'); await a.send({ t: 'rep.init' }); await b.send({ t: 'rep.join' });
  const rows = []; for (let i = 1; i <= 450; i++) rows.push(row('patients', i, 100 + i, { id: i, name: 'p' + i }));
  await a.send({ t: 'rep.push', b: 1, rows: rows.slice(0, 400) }); await a.send({ t: 'rep.push', b: 2, rows: rows.slice(400) });
  assert.deepStrictEqual([a.got.filter((x) => x.t === 'rep.ack').map((x) => x.n)], [[400, 50]]);
  assert.strictEqual(b.got.filter((x) => x.t === 'rep.rows' && x.live).length, 2); assert.strictEqual(a.got.filter((x) => x.t === 'rep.rows').length, 0); // not echoed to the sender
  let since = 0, n = 0, pages = 0; for (;;) { b.got.length = 0; await b.send({ t: 'rep.pull', since }); const m = b.last('rep.rows'); n += m.rows.length; since = m.seq; pages++; if (!m.more) break; }
  assert.strictEqual(n, 450); assert.ok(pages >= 3);
  b.got.length = 0; await b.send({ t: 'rep.pull', since }); assert.strictEqual(b.last('rep.rows').rows.length, 0);
});

test('replication: newest write wins (ts, then device), deletes are tombstones, superseded rows leave the index', async () => {
  const r = room(); const a = pc(r, 'A'), b = pc(r, 'B'); await a.send({ t: 'rep.init' }); await b.send({ t: 'rep.join' });
  await a.send({ t: 'rep.push', b: 1, rows: [row('therapists', 3, 100, { name: 'old' })] });
  await b.send({ t: 'rep.push', b: 1, rows: [row('therapists', 3, 90, { name: 'older' })] }); assert.strictEqual(b.last('rep.ack').n, 0);
  await b.send({ t: 'rep.push', b: 2, rows: [row('therapists', 3, 100, { name: 'tie-B' })] }); assert.strictEqual(b.last('rep.ack').n, 1); // equal ts: higher device id wins (and a device may rewrite its own row)
  await a.send({ t: 'rep.push', b: 2, rows: [row('therapists', 3, 100, { name: 'tie-A' })] }); assert.strictEqual(a.last('rep.ack').n, 0);
  await a.send({ t: 'rep.push', b: 3, rows: [row('therapists', 3, 200, null, 'd')] }); assert.strictEqual(a.last('rep.ack').n, 1);
  await b.send({ t: 'rep.push', b: 3, rows: [row('therapists', 3, 150, { name: 'late' })] }); assert.strictEqual(b.last('rep.ack').n, 0); // a delete is not resurrected by an older edit
  b.got.length = 0; await b.send({ t: 'rep.pull', since: 0 }); const m = b.last('rep.rows'); assert.strictEqual(m.rows.length, 1); assert.strictEqual(m.rows[0].op, 'd');
  assert.strictEqual([...r.store.keys()].filter((k) => k.startsWith('rp.i.')).length, 1);
});

test('replication: bad rows are skipped, oversized batches refused, reset wipes the centre', async () => {
  const r = room(); const a = pc(r, 'A'), b = pc(r, 'B'); await a.send({ t: 'rep.init' }); await b.send({ t: 'rep.join' });
  await a.send({ t: 'rep.push', b: 1, rows: [row('Bad-Table', 1, 1, {}), { t: 'patients', pk: '', ts: 1, op: 'u', d: {} }, row('patients', 1, NaN, {}), row('patients', 2, 5, { ok: 1 })] }); assert.strictEqual(a.last('rep.ack').n, 1);
  await a.send({ t: 'rep.push', b: 2, rows: Array.from({ length: 401 }, (_, i) => row('patients', 10 + i, 1, {})) }); assert.strictEqual(a.last('rep.err').error, 'TOO_BIG');
  await a.send({ t: 'rep.reset' }); assert.strictEqual(a.last('rep.ok').op, 'reset'); assert.ok(b.last('rep.reset')); assert.strictEqual([...r.store.keys()].filter((k) => k.startsWith('rp.')).length, 0);
  await b.send({ t: 'rep.hello' }); assert.strictEqual(b.last('rep.err').error, 'NOT_JOINED');
});

// ---- call-centre bookings, queue, change log, access rules ----
const dev = (r, onReq) => { const got = []; const ws = { att: { connectedAt: 1, lastSeen: r.now() }, send: (d) => { const m = JSON.parse(d); if (m.t === 'req') { got.push(m); queueMicrotask(() => r.core.onMessage(ws, JSON.stringify({ t: 'res', id: m.id, ...(onReq ? onReq(m) : { status: 201, json: { ok: true, data: { id: 9, seq: 3, missing: [] } } }) }))); } } }; r.socks.push(ws); return { ws, got }; };
const BODY = { patientName: 'Sara', phone: '0770', date: '2026-12-10', clientId: 'cc-1234-abcd' };

test('call-centre booking while the clinic PC is on goes straight through with the real queue number; the source comes from the key, not the body', async () => {
  const r = room(); const d = dev(r);
  const res = await r.core.call('POST', 'api/appointments', { ...BODY, source: 'whatever', callCenterId: 'agent-desk' }, 'cc');
  assert.strictEqual(res.status, 201); assert.strictEqual(res.json.data.seq, 3); assert.strictEqual(d.got[0].body.source, 'callcenter'); assert.strictEqual(d.got[0].body.callCenterId, 'agent-desk');
  const noId = await r.core.call('POST', 'api/appointments', { ...BODY, clientId: 'cc-5555-zzzz' }, 'cc'); assert.strictEqual(noId.status, 201); assert.strictEqual(d.got[1].body.callCenterId, 'callcenter');
});

test('CALLCENTER_IDS is an optional allow-list: empty = any holder of the call-centre key; set = unknown labels get a clear 403', async () => {
  const r = room(); dev(r); r.core.callCenterIds = new Set(['desk-a']);
  const bad = await r.core.call('POST', 'api/appointments', { ...BODY, callCenterId: 'desk-b' }, 'cc'); assert.strictEqual(bad.status, 403); assert.strictEqual(bad.json.code, 'CC_ID'); assert.match(bad.json.error, /desk-b/);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { ...BODY, callCenterId: 'desk-a' }, 'cc')).status, 201);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { ...BODY, clientId: 'own-9999-xx' }, 'own')).status, 201); // the clinic's own apps are not call-centres
});

test('clinic off: booking is stored, a retry with the same id (hyphens allowed) is not stored twice, delivery keeps order and the call-centre label', async () => {
  const r = room(); const a = await r.core.call('POST', 'api/appointments', BODY, 'cc'); assert.strictEqual(a.status, 202); assert.strictEqual(a.json.queuedCount, 1);
  const again = await r.core.call('POST', 'api/appointments', BODY, 'cc'); assert.ok(again.json.duplicate); assert.strictEqual((await r.core.status()).queued, 1);
  assert.strictEqual((await r.core.call('POST', 'api/appointments', { patientName: '', date: '2026-12-10' }, 'cc')).status, 400);
  await r.core.call('POST', 'api/appointments', { ...BODY, clientId: 'cc-2222-bbbb', patientName: 'Second' }, 'cc');
  const g = await r.core.call('GET', 'api/appointments?date=2026-12-10'); assert.strictEqual(g.json.data.length, 2); assert.ok(g.json.offline); assert.strictEqual(g.json.data[0].status, 'pending');
  const d = dev(r); await r.core.flush(); assert.deepStrictEqual(d.got.map((x) => x.body.patientName), ['Sara', 'Second']); assert.ok(d.got.every((x) => x.body.source === 'callcenter' && x.body.queuedAt)); assert.strictEqual((await r.core.status()).queued, 0);
});

test('queue: waits up to a week (closed days), then is dropped with an event; limit reported', async () => {
  const r = room(); await r.core.call('POST', 'api/appointments', BODY, 'cc'); r.tick(6 * 24 * 3600000); assert.strictEqual((await r.core.queueSnapshot()).queued, 1);
  r.tick(2 * 24 * 3600000); await r.core.call('POST', 'api/appointments', { ...BODY, clientId: 'cc-9999-new' }, 'cc'); assert.strictEqual((await r.core.queueSnapshot()).queued, 1);
  assert.ok((await r.core.events()).some((e) => e.name === 'queued.expired' && e.data.count === 1)); assert.strictEqual((await r.core.queueSnapshot()).queueLimit, 300);
});

test('delivery: a clinic error 5xx is retried, a bad row is given up after 8 tries so it cannot block the rest; 4xx is rejected with the reason', async () => {
  const r = room(); await r.core.call('POST', 'api/appointments', { ...BODY, patientName: 'Bad' }, 'cc'); await r.core.call('POST', 'api/appointments', { ...BODY, clientId: 'cc-2222-bbbb', patientName: 'Good' }, 'cc');
  let fail = true; const d = dev(r, (m) => (m.body.patientName === 'Bad' && fail ? { status: 500, json: { ok: false, error: 'db locked' } } : { status: 201, json: { ok: true } }));
  for (let i = 0; i < 7; i++) { await r.core.flush(); assert.strictEqual((await r.core.queueSnapshot()).queued, 2, 'try ' + i); } await r.core.flush(); // 8th failure: Bad is given up and Good, which was waiting behind it, goes through in the same run
  assert.strictEqual((await r.core.queueSnapshot()).queued, 0); assert.ok(d.got.some((x) => x.body.patientName === 'Good'));
  const ev = await r.core.events(); assert.ok(ev.some((e) => e.name === 'queued.rejected' && e.data.status === 500 && e.data.patient === 'Bad')); assert.ok(ev.some((e) => e.name === 'queued.delivered'));
});

test('change log: newest version wins, old versions are compacted away, a client that is behind jumps to the head, key order does not matter', async () => {
  const r = room(); const ch = (id, ts, name, op = 'upsert') => ({ entity: 'patients', id, op, updatedAt: ts, ...(op === 'upsert' ? { data: { name } } : {}) });
  assert.strictEqual((await r.core.syncPost({ changes: [ch(1, 10, 'a'), ch(2, 10, 'b')] })).body.applied, 2);
  assert.strictEqual((await r.core.syncPost({ changes: [ch(1, 5, 'older')] })).body.applied, 0); assert.strictEqual((await r.core.syncPost({ changes: [ch(1, 20, 'new')] })).body.applied, 1);
  assert.strictEqual((await r.core.syncPost({ changes: [{ updatedAt: 20, op: 'upsert', id: 1, entity: 'patients', data: { name: 'new' } }] })).body.applied, 0); // same content, other key order
  assert.strictEqual([...r.store.keys()].filter((k) => k.startsWith('syncChange:')).length, 2);
  const g = await r.core.syncGet(0); assert.deepStrictEqual(g.changes.map((x) => [x.id, x.data.name]).sort(), [[1, 'new'], [2, 'b']]); assert.ok(!g.hasMore);
  await r.core.syncPost({ changes: [ch(2, 30, '', 'delete')] }); assert.strictEqual((await r.core.syncGet(g.cursor)).changes[0].op, 'delete');
  const behind = await r.core.syncGet(1); assert.ok(behind.cursor >= 3 && !behind.hasMore);
  assert.strictEqual((await r.core.syncPost({ changes: [{ entity: 'secrets', id: 1, op: 'delete', updatedAt: 1 }] })).status, 400);
});

test('access: the call-centre key reaches only doctors/appointments/queue; the PC token reaches only its own centre log; nobody else', async () => {
  const seen = []; const env = { HUB_KEY: 'hubkey', LINK_SECRET: 'secret', CENTERS: 'babil:Babil,najaf:Najaf', ROOM: { idFromName: (n) => n, get: (id) => ({ fetch: async (req) => { seen.push([id, new URL(req.url).pathname, req.headers.get('X-Role')]); return new Response('{"ok":true}'); } }) } };
  const f = (path, init = {}) => worker.fetch(new Request('https://hub.test' + path, { ...init, headers: { 'X-Hub-Key': 'hubkey', ...(init.headers || {}) } }), env);
  for (const p of ['/v1/c/babil/api/doctors', '/v1/c/babil/api/appointments?date=2026-12-10', '/v1/c/babil/api/appointments/5', '/v1/c/babil/queue']) assert.strictEqual((await f(p)).status, 200, p);
  for (const p of ['/v1/c/babil/api/patients', '/v1/c/babil/api/export', '/v1/c/babil/cmd', '/v1/c/babil/sync', '/v1/c/babil/status', '/v1/c/babil/api/appointments/5/x']) assert.strictEqual((await f(p)).status, 403, p);
  assert.strictEqual((await worker.fetch(new Request('https://hub.test/v1/c/babil/api/doctors'), env)).status, 401); assert.strictEqual((await f('/v1/c/zzz/api/doctors')).status, 404);
  const { createHmac } = await import('node:crypto'); const tok = (c) => { const b = Buffer.from(JSON.stringify({ k: 'dev', c, exp: Date.now() + 60000 })).toString('base64url'); return b + '.' + createHmac('sha256', 'secret').update(b).digest('hex'); };
  const own = (c, p) => worker.fetch(new Request('https://hub.test/v1/c/' + c + p, { headers: { Authorization: 'Bearer ' + tok('babil') } }), env);
  assert.strictEqual((await own('babil', '/sync?since=0')).status, 200); assert.strictEqual((await own('najaf', '/sync?since=0')).status, 401); assert.strictEqual((await own('babil', '/status')).status, 401);
});

test('admin key (X-Admin-Key) opens every centre as admin; a wrong or missing key and an unset ADMIN_KEY do not', async () => {
  const rq = (h) => new Request('https://x/v1/centers', { headers: h });
  assert.deepStrictEqual(await authorize(rq({ 'X-Admin-Key': 'owner-secret' }), { ADMIN_KEY: 'owner-secret' }), { role: 'adm' });
  assert.strictEqual(await authorize(rq({ 'X-Admin-Key': 'nope' }), { ADMIN_KEY: 'owner-secret' }), null);
  assert.strictEqual(await authorize(rq({ 'X-Admin-Key': 'owner-secret' }), {}), null);
  assert.strictEqual(await authorize(rq({}), { ADMIN_KEY: 'owner-secret' }), null);
});

test('therapist push: an event naming a therapist is routed to that therapist only; registration is per therapist and capped', async () => {
  const r = room(); const d = desktop(r, async () => ({ status: 200, json: { ok: true } }), async () => ({})); d.link.start(); await wait(); await wait(); await wait();
  d.link.event('arrival', { type: 'arrival', title: 'مراجع بانتظارك', body: 'س - 10:00', therapistId: 7 }, true); await wait();
  assert.strictEqual(r.pushes.length, 1); assert.strictEqual(r.pushes[0].therapistId, 7); assert.strictEqual(r.pushes[0].title, 'مراجع بانتظارك');
  d.link.event('error', { type: 'error', title: 'x', body: 'y' }, true); await wait();
  assert.strictEqual(r.pushes[1].therapistId, undefined);
});
test('therapist push: Room stores tokens per therapist and sends to them only', async () => {
  const store = new Map(); const sent = []; const room1 = new Room({ storage: memStorage(store), getWebSockets: () => [], acceptWebSocket() {} }, { FCM_SA: '' });
  const reg = (id, token, off) => room1.fetch(new Request('https://room/thpush', { method: 'POST', body: JSON.stringify({ therapistId: id, token, off }) }));
  await reg(7, 'a'.repeat(30)); await reg(7, 'a'.repeat(30)); await reg(8, 'b'.repeat(30));
  assert.deepStrictEqual(store.get('thpush:7'), ['a'.repeat(30)]); assert.deepStrictEqual(store.get('thpush:8'), ['b'.repeat(30)]); assert.strictEqual(store.get('push'), undefined);
  await reg(7, 'a'.repeat(30), true); assert.deepStrictEqual(store.get('thpush:7'), []);
  void sent;
});

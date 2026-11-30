import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { RoomCore, LIVE_MS } from '../src/core.js';
import { verify, authorize } from '../src/auth.js';
const { create } = createRequire(import.meta.url)('../../src/main/link.js');

// ---- in-memory room + a fake "desktop" built from the REAL link client, wired through fake sockets ----
function room() {
  const store = new Map(); const socks = []; const pushes = []; let clock = 1000;
  const core = new RoomCore({ sockets: () => socks.map((s) => ({ ws: s, info: s.att })), touch: (ws, p) => Object.assign(ws.att, p), storage: { get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); } }, push: async (d) => { pushes.push(d); }, now: () => clock });
  return { core, socks, pushes, store, tick: (ms) => { clock += ms; }, now: () => clock };
}
const WSLAST = {};
function desktop(r, handle, command) {
  class FakeWS { // the hub side of the socket is `peer`
    constructor() { WSLAST.ws = this; this.readyState = 0; this.peer = { att: { connectedAt: r.now(), lastSeen: r.now() }, send: (d) => queueMicrotask(() => this.onmessage && this.onmessage({ data: d })) }; r.socks.push(this.peer); queueMicrotask(() => { this.readyState = 1; this.onopen && this.onopen(); }); }
    send(d) { queueMicrotask(() => r.core.onMessage(this.peer, d)); }
    close() { this.readyState = 3; r.socks.splice(r.socks.indexOf(this.peer), 1); this.onclose && this.onclose({ code: 1000 }); }
  }
  const timers = []; const link = create({ hubUrl: 'https://hub.test', getToken: async () => 'tok', handle, command, name: () => 'PC-1', version: () => '1.2.0', WS: FakeWS, setTimeoutFn: (f) => { timers.push(f); return timers.length; }, clearTimeoutFn: () => {}, setIntervalFn: () => 1, clearIntervalFn: () => {} });
  return { link, timers };
}
const wait = () => new Promise((r) => setTimeout(r, 5));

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

test('offline: reads fail with 503, bookings are queued and delivered when the PC reconnects', async () => {
  const r = room(); assert.strictEqual((await r.core.call('GET', 'api/doctors')).status, 503);
  const q = await r.core.call('POST', 'api/appointments', { patientName: 'Ali', date: '2026-12-01' }); assert.strictEqual(q.status, 202); assert.ok(q.json.queued); assert.strictEqual((await r.core.status()).queued, 1);
  assert.strictEqual((await r.core.call('PATCH', 'api/appointments/3', {})).status, 503); // edits are never queued
  const got = []; const d = desktop(r, async (m, p, b) => { got.push(b); return { status: 201, json: { ok: true } }; }, async () => ({})); d.link.start(); await wait(); await wait(); await wait();
  assert.strictEqual(got.length, 1); assert.strictEqual(got[0].patientName, 'Ali'); assert.ok(got[0].queuedAt); assert.strictEqual((await r.core.status()).queued, 0);
  assert.ok((await r.core.events()).some((e) => e.name === 'queued.delivered'));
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

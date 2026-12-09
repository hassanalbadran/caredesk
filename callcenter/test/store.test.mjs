import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { onRequest as proxy } from '../functions/api/[[path]].js';
import { onRequestPost as login } from '../functions/auth/login.js';
import { onRequestGet as health } from '../functions/auth/health.js';
import { signToken } from '../functions/_lib.js';
import { _resetCache } from '../functions/_store.js';

// ---- Google stubs: Code (Store.gs) runs for real on in-memory sheets ----
function mkSheet(name) { const s = { name, rows: [] }; const grow = (r, c) => { while (s.rows.length < r) s.rows.push([]); s.rows.forEach((x) => { while (x.length < c) x.push(''); }); };
  s.getLastRow = () => s.rows.length; s.getMaxRows = () => 1000; s.setFrozenRows = () => {}; s.appendRow = (a) => s.rows.push(a.slice());
  s.getRange = (r, c, n = 1, m = 1) => { const R = { getValues: () => { grow(r + n - 1, c + m - 1); return s.rows.slice(r - 1, r - 1 + n).map((x) => x.slice(c - 1, c - 1 + m)); }, setValues: (v) => { grow(r + n - 1, c + m - 1); v.forEach((row, i) => row.forEach((val, j) => { s.rows[r - 1 + i][c - 1 + j] = val; })); return R; }, clearContent: () => { for (let i = 0; i < n; i++) if (s.rows[r - 1 + i]) for (let j = 0; j < m; j++) s.rows[r - 1 + i][c - 1 + j] = ''; return R; }, setFontWeight: () => R, setNumberFormat: () => R }; return R; }; return s; }
const book = { sheets: [], getSheetByName: (n) => book.sheets.find((x) => x.name === n) || null, insertSheet: (n) => { const s = mkSheet(n); book.sheets.push(s); return s; }, getUrl: () => 'x' };
const props = {}; let clock = Date.now();
const sb = { console, Logger: { log() {} }, PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, SpreadsheetApp: { openById: () => book },
  Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d) => { const x = new Date(d.getTime() + 3 * 3600000).toISOString(); return x.slice(0, 10) + ' ' + x.slice(11, 19); }, DigestAlgorithm: { SHA_256: 'sha' }, Charset: { UTF_8: 'u' }, computeDigest: (a, v) => [...crypto.createHash('sha256').update(v).digest()].map((x) => (x > 127 ? x - 256 : x)) },
  ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) }, ScriptApp: { getService: () => ({ getUrl: () => 'u' }) } };
vm.createContext(sb); vm.runInContext(fs.readFileSync(new URL('../gas/Store.gs', import.meta.url), 'utf8') + ';this.doPost=doPost;this.setup=setup;this.housekeeping=housekeeping;', sb); sb.setup();
const KEY = props.API_KEY;
const storeCall = async (payload) => JSON.parse(sb.doPost({ postData: { contents: JSON.stringify({ ...payload, k: KEY }) } }).t);

// ---- fake hub + store on the network ----
let hub = { mode: 'live', rows: [], docs: [], queued: [] }; const hubCalls = [];
globalThis.fetch = async (u, init = {}) => {
  u = String(u);
  if (u.startsWith('https://store.test')) { const r = sb.doPost({ postData: { contents: init.body } }); return new Response(r.t, { status: 200 }); }
  hubCalls.push(u); if (hub.mode === 'down') throw new Error('down');
  const path = new URL(u).pathname.replace(/^\/v1\/c\/[^/]+\/api\//, '');
  if (new URL(u).pathname.endsWith('/queue')) return new Response(JSON.stringify({ ok: true, data: { online: hub.mode === 'live', queued: hub.queued.length, queueLimit: 50, devices: [] } }), { status: 200 });
  if (init.method === 'POST') return new Response(JSON.stringify({ ok: true, queued: true, data: { id: null } }), { status: 202 });
  if (path === 'doctors') return hub.mode === 'live' ? new Response(JSON.stringify({ ok: true, data: hub.docs }), { status: 200 }) : new Response(JSON.stringify({ ok: false, error: 'offline', needsFirstConnect: true }), { status: 503 });
  if (hub.mode === 'live') return new Response(JSON.stringify({ ok: true, data: hub.rows }), { status: 200 });
  return new Response(JSON.stringify({ ok: true, data: hub.queued, offline: true }), { status: 200 });
};
const env = () => ({ SESSION_SECRET: 's3cret-s3cret-s3cret', HUB_URL: 'https://hub.test', HUB_KEY: 'hk', STORE_URL: 'https://store.test/exec', STORE_KEY: KEY, AGENTS: 'env@call.co|Env-1|Env Agent' });
const E = env(), later = [];
const tok = (e = 'sara@call.co') => signToken(E.SESSION_SECRET, { e, n: 'Sara', m: false, exp: Date.now() + 1e6 });
const go = async (method, path, body, who) => { const r = await proxy({ request: new Request('https://cc.test/api/' + path, { method, headers: { Authorization: 'Bearer ' + await tok(who) }, body: body ? JSON.stringify(body) : undefined }), env: E, params: { path: path.split('?')[0].split('/') }, waitUntil: (p) => later.push(p) }); const j = await r.json(); await Promise.all(later.splice(0)); return { s: r.status, j }; };
const row = (id, name, extra = {}) => ({ id, doctor_id: 1, patient_name: name, phone: '0770' + id, age: 30, address: 'الحلة', date: '2026-12-08', seq: id, status: 'booked', wait_seconds: 0, added_by: 'Omar', missing: [], kind: 'doctor', time: '', ...extra });
const Q = '/appointments?from=2026-12-01&to=2026-12-31';

test('login from the sheet; env AGENTS only when the sheet is empty or unreachable', async () => {
  const L = (email, password) => login({ request: new Request('https://cc.test/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }), env: E }).then((r) => r.json().then((j) => [r.status, j]));
  assert.strictEqual((await L('env@call.co', 'Env-1'))[0], 200, 'sheet empty -> env fallback');
  const ag = book.getSheetByName('CC_Agents'); ag.rows.push(['sara@call.co', 'Pw-Sara1', 'Sara Ali', '', ''], ['old@call.co', 'x', 'Old', '0', ''], ['h@call.co', 'sha256:' + crypto.createHash('sha256').update('hashed1').digest('hex'), 'Hashed', '1', '']);
  const ok = await L(' SARA@call.co', 'Pw-Sara1'); assert.ok(ok[1].ok && ok[1].name === 'Sara Ali');
  assert.strictEqual((await L('sara@call.co', 'wrong'))[0], 401); assert.strictEqual((await L('old@call.co', 'x'))[0], 401, 'inactive');
  assert.strictEqual((await L('h@call.co', 'hashed1'))[0], 200, 'sha256 code'); assert.strictEqual((await L('env@call.co', 'Env-1'))[0], 401, 'once the sheet has agents, env is not a back door');
  const h = await (await health({ env: E })).json(); assert.ok(h.store.ok && h.store.agentsInSheet === 3 && !JSON.stringify(h).includes('Pw-Sara1'));
});

test('agent removed from the sheet loses access within a minute', async () => {
  _resetCache(); assert.strictEqual((await go('GET', 'babil/doctors', null, 'sara@call.co')).s, 200);
  assert.strictEqual((await go('GET', 'babil/doctors', null, 'ghost@call.co')).s, 401);
});

test('booking store index upserts without duplicate rows and marks delivered queue IDs gone', async () => {
  _resetCache();
  const initial = row('cc-one', 'Agent booking', { pending: true, date: '2026-12-15' });
  const direct = await storeCall({ op: 'put', center: 'babil', rows: [initial] }); assert.ok(direct.ok);
  const before = book.getSheetByName('CC_Bookings').rows.length;
  await storeCall({ op: 'put', center: 'babil', rows: [initial] }); assert.strictEqual(book.getSheetByName('CC_Bookings').rows.length, before);
  const marked = await storeCall({ op: 'markDelivered', center: 'babil', ids: ['cc-one'] }); assert.strictEqual(marked.marked, 1);
  const listed = await storeCall({ op: 'get', center: 'babil', from: '2026-12-01', to: '2026-12-31' }); assert.ok(!listed.rows.some((x) => x.id === 'cc-one'));
  book.getSheetByName('CC_Bookings').rows.splice(1); // leave the shared fake sheet clean for the next tests (header only)
});

test('live polls are mirrored to the sheet; unchanged polls do not write again', async () => {
  _resetCache(); hub = { mode: 'live', rows: [row(1, 'علي'), row(2, 'سارة'), row(3, 'عمر')], docs: [{ id: 1, name: 'د. زيد' }], queued: [] };
  const r = await go('GET', 'babil' + Q); assert.ok(r.j.ok && r.j.data.length === 3 && !r.j.offline);
  assert.strictEqual(book.getSheetByName('CC_Bookings').rows.length, 4);
  const before = JSON.stringify(book.getSheetByName('CC_Bookings').rows); await go('GET', 'babil' + Q); assert.strictEqual(JSON.stringify(book.getSheetByName('CC_Bookings').rows), before);
  await go('GET', 'babil/doctors');
});

test('clinic PC off at midnight: the call-centre still sees every stored booking + the doctors, and can still book', async () => {
  hub = { mode: 'offline', rows: [], docs: [], queued: [{ id: 'cid-0001', patient_name: 'جديد', date: '2026-12-08', doctor_id: 1, status: 'pending', pending: true, seq: null, missing: [], phone: '0771', age: null, address: '', time: '', kind: 'doctor' }] };
  const r = await go('GET', 'babil' + Q); assert.ok(r.j.offline && r.j.archive); assert.deepStrictEqual(r.j.data.map((x) => x.patient_name).sort(), ['جديد', 'سارة', 'علي', 'عمر'].sort());
  const d = await go('GET', 'babil/doctors'); assert.ok(d.j.cached && d.j.data[0].name === 'د. زيد');
  const day = await go('GET', 'babil/appointments?date=2026-12-08'); assert.strictEqual(day.j.data.length, 4);
  hub.mode = 'down'; const dn = await go('GET', 'babil' + Q); assert.ok(dn.j.offline && dn.j.data.length >= 3, 'hub unreachable -> archive too'); hub.mode = 'offline';
  const p = await go('POST', 'babil/appointments', { patientName: 'مراجع ليلي', phone: '07709990000', doctorId: 1, date: '2026-12-09', clientId: 'cid-night-1' }); assert.strictEqual(p.s, 202);
  hub.queued = []; // the hub's 24h queue lost it (or restarted) — the archive keeps it
  const after = await go('GET', 'babil' + Q); const night = after.j.data.find((x) => x.patient_name === 'مراجع ليلي'); assert.ok(night && night.pending && night.status === 'pending');
});

test('clinic reconnects: delivered booking appears as a real row; pending copy and removed bookings disappear', async () => {
  hub.mode = 'live'; hub.docs = [{ id: 1, name: 'د. زيد' }];
  hub.rows = [row(1, 'علي'), row(3, 'عمر', { status: 'arrived' }), row(4, 'مراجع ليلي', { clientId: 'cid-night-1', source: 'callcenter', phone: '07709990000', date: '2026-12-09', seq: 1 })]; // سارة cancelled/deleted at the clinic, عمر edited
  const live = await go('GET', 'babil' + Q); assert.strictEqual(live.j.data.length, 3);
  hub.mode = 'offline'; hub.queued = [];
  const off = (await go('GET', 'babil' + Q)).j.data; assert.deepStrictEqual(off.map((x) => x.patient_name).sort(), ['علي', 'عمر', 'مراجع ليلي'].sort(), 'no duplicate pending copy, deleted row gone');
  assert.strictEqual(off.find((x) => x.patient_name === 'عمر').status, 'arrived', 'edits are mirrored');
  assert.ok(!off.find((x) => x.patient_name === 'مراجع ليلي').pending);
});

test('other centres are isolated; errors pass through; store outage never breaks live service', async () => {
  hub.mode = 'offline'; hub.queued = []; assert.strictEqual((await go('GET', 'najaf' + Q)).j.data.length, 0);
  hub.mode = 'live'; const e2 = { ...E, STORE_URL: 'https://store.test/exec', STORE_KEY: 'wrong' }; _resetCache();
  const r = await proxy({ request: new Request('https://cc.test/api/babil' + Q, { headers: { Authorization: 'Bearer ' + await tok() } }), env: e2, params: { path: ['babil', 'appointments'] } }); assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).data.length, 3);
});

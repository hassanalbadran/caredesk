'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const api = require('../src/main/callapi');

async function boot() {
  const db = new DB(':memory:'); const svc = new Service(db); const A = { id: svc.saveSecretary({ name: 'Admin', role: 'god' }), name: 'Admin' };
  const doc = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد', start: '16:00', end: '20:00', days_off: [5], est_min: 10, fee: 15000 } }, A);
  const rk = api.newKey(), ak = api.newKey(), ek = api.newKey(); const events = [];
  const keys = [{ id: 'r', name: 'Read', scopes: ['read'], hash: api.hashKey(rk) }, { id: 'a', name: 'Call Center', scopes: ['read', 'add'], hash: api.hashKey(ak) }, { id: 'e', name: 'Editor', scopes: ['read', 'edit'], hash: api.hashKey(ek) }];
  const srv = api.create({ svc: () => svc, keys: () => keys, onChange: (e) => events.push(e) }); await srv.start({ port: 38501 });
  const call = (method, path, key, body) => new Promise((ok) => { const r = http.request({ host: '127.0.0.1', port: 38501, path, method, headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' } }, (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => ok({ code: res.statusCode, body: d ? JSON.parse(d) : null })); }); if (body) r.write(JSON.stringify(body)); r.end(); });
  return { db, svc, A, doc, rk, ak, ek, events, srv, call };
}

test('auth, scopes and doctor list (no fee leaked)', async () => {
  const o = await boot();
  assert.strictEqual((await o.call('GET', '/api/doctors')).code, 401); assert.strictEqual((await o.call('GET', '/api/doctors', 'cdk_wrong')).code, 401);
  const r = await o.call('GET', '/api/doctors', o.rk); assert.strictEqual(r.code, 200); assert.deepStrictEqual(r.body.data[0], { id: o.doc, name: 'د. زيد', start: '16:00', end: '20:00', days_off: [5], est_min: 10 });
  assert.strictEqual((await o.call('POST', '/api/appointments', o.rk, { patientName: 'x', date: '2026-12-01' })).code, 403);
  assert.strictEqual((await o.call('PATCH', '/api/appointments/1', o.ak, { phone: '1' })).code, 403);
  await o.srv.stop();
});

test('add: complete booking vs missing info is flagged; agent name saved; list shows it', async () => {
  const o = await boot();
  let r = await o.call('POST', '/api/appointments', o.ak, { doctorId: o.doc, patientName: 'علي', phone: '07701234567', age: 30, address: 'الحلة', date: '2026-12-01', agent: 'Sara' });
  assert.strictEqual(r.code, 201); assert.deepStrictEqual(r.body.data.missing, []); assert.strictEqual(r.body.data.seq, 4);
  r = await o.call('POST', '/api/appointments', o.ak, { patientName: 'سارة', phone: '0780', date: '2026-12-01' });
  assert.strictEqual(r.code, 201); assert.deepStrictEqual(r.body.data.missing, ['doctor', 'age', 'address']);
  const l = await o.call('GET', '/api/appointments?date=2026-12-01', o.rk); assert.strictEqual(l.body.data.length, 2);
  const a = l.body.data.find((x) => x.patient_name === 'علي'), b = l.body.data.find((x) => x.patient_name === 'سارة');
  assert.strictEqual(a.added_by, 'Sara'); assert.strictEqual(b.added_by, 'Call Center'); assert.strictEqual(b.doctor_id, 0); assert.deepStrictEqual(b.missing, ['doctor', 'age', 'address']);
  assert.strictEqual(o.events.length, 2); assert.strictEqual(o.events[1].missing.length, 3);
  await o.srv.stop();
});

test('validation, completing a flagged booking through PATCH, range limits', async () => {
  const o = await boot();
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { date: '2026-12-01' })).code, 400);
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { patientName: 'x' })).code, 400);
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { patientName: 'x', date: '2026-12-01', doctorId: 999 })).code, 400);
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { patientName: 'x', date: '2026-12-01', age: 400 })).code, 400);
  assert.strictEqual((await o.call('GET', '/api/appointments?from=2026-01-01&to=2026-12-31', o.rk)).code, 400);
  const id = (await o.call('POST', '/api/appointments', o.ak, { patientName: 'نقص', date: '2026-12-02' })).body.data.id;
  assert.strictEqual((await o.call('PATCH', '/api/appointments/' + id, o.ek, { doctorId: o.doc, age: 22, address: 'النجف', phone: '0770' })).code, 200);
  const row = (await o.call('GET', '/api/appointments?date=2026-12-02&doctorId=' + o.doc, o.rk)).body.data[0]; assert.deepStrictEqual([row.missing, row.age, row.doctor_id, row.seq], [[], 22, o.doc, 4]);
  assert.strictEqual((await o.call('PATCH', '/api/appointments/9999', o.ek, { age: 1 })).code, 404);
  await o.srv.stop();
});

test('ten wrong keys lock the address out; keys are matched by hash only', async () => {
  const o = await boot(); for (let i = 0; i < 10; i++) await o.call('GET', '/api/doctors', 'cdk_bad' + i);
  assert.strictEqual((await o.call('GET', '/api/doctors', o.rk)).code, 429); await o.srv.stop();
  assert.ok(!JSON.stringify(api.hashKey(o.rk)).includes(o.rk));
});

test('therapy request (no doctor) and doctor appointment with a time slot', async () => {
  const o = await boot();
  let r = await o.call('POST', '/api/appointments', o.ak, { type: 'therapy', patientName: 'مريض علاج', phone: '0770', date: '2026-12-01', doctorId: o.doc }); assert.strictEqual(r.code, 201); assert.deepStrictEqual(r.body.data.missing, []);
  r = await o.call('POST', '/api/appointments', o.ak, { type: 'therapy', patientName: 'بلا هاتف', date: '2026-12-01' }); assert.deepStrictEqual(r.body.data.missing, ['phone']);
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { doctorId: o.doc, patientName: 'a', date: '2026-12-01', time: '15:30' })).code, 400);   // before 16:00
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { doctorId: o.doc, patientName: 'a', date: '2026-12-01', time: '20:00' })).code, 400);   // end is exclusive
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { doctorId: o.doc, patientName: 'a', date: '2026-12-01', time: '9am' })).code, 400);
  assert.strictEqual((await o.call('POST', '/api/appointments', o.ak, { doctorId: o.doc, patientName: 'ok', phone: '0771', age: 20, address: 'x', date: '2026-12-01', time: '16:10' })).code, 201);
  const l = (await o.call('GET', '/api/appointments?date=2026-12-01', o.rk)).body.data; const th = l.find((x) => x.patient_name === 'مريض علاج'); assert.deepStrictEqual([th.kind, th.doctor_id], ['therapy', 0]); assert.strictEqual(l.find((x) => x.patient_name === 'ok').time, '16:10');
  await o.srv.stop();
});

test('internal (CareDesk Link): same routes and validation without a socket or key', async () => {
  const o = await boot();
  let r = await o.srv.internal('GET', 'api/doctors'); assert.strictEqual(r.status, 200); assert.strictEqual(r.json.data[0].name, 'د. زيد');
  r = await o.srv.internal('POST', 'api/appointments', { doctorId: o.doc, patientName: 'علي', phone: '07701234567', date: '2026-12-01', agent: 'Sara' }); assert.strictEqual(r.status, 201); assert.deepStrictEqual(r.json.data.missing.sort(), ['address', 'age']);
  r = await o.srv.internal('POST', 'api/appointments', { date: '2026-12-01' }); assert.strictEqual(r.status, 400);
  r = await o.srv.internal('GET', 'api/appointments?date=2026-12-01'); assert.strictEqual(r.json.data.length, 1); assert.strictEqual(r.json.data[0].added_by, 'Sara');
  r = await o.srv.internal('PATCH', 'api/appointments/' + r.json.data[0].id, { age: 30 }); assert.strictEqual(r.status, 200);
  assert.strictEqual((await o.srv.internal('GET', 'api/nothing')).status, 404);
  await o.srv.stop();
});

test('PATCH can change only the status (phone / hub): arrived then finished, bad status ignored', async () => {
  const o = await boot(); const add = await o.srv.internal('POST', 'api/appointments', { doctorId: o.doc, patientName: 'علي', phone: '07701234567', date: '2026-12-01', agent: 'Sara' }); const id = add.json.data.id;
  assert.strictEqual((await o.srv.internal('PATCH', 'api/appointments/' + id, { status: 'arrived' })).status, 200);
  assert.strictEqual((await o.srv.internal('GET', 'api/appointments?date=2026-12-01')).json.data[0].status, 'arrived');
  await o.srv.internal('PATCH', 'api/appointments/' + id, { status: 'finished' }); assert.strictEqual((await o.srv.internal('GET', 'api/appointments?date=2026-12-01')).json.data[0].status, 'finished');
  await o.srv.internal('PATCH', 'api/appointments/' + id, { status: 'weird' }); assert.strictEqual((await o.srv.internal('GET', 'api/appointments?date=2026-12-01')).json.data[0].status, 'finished');
  await o.srv.stop();
});

test('agents booking at the same instant: unique queue numbers in arrival order, double tap = one booking, drag & drop re-order is lossless', async () => {
  const o = await boot(); const D = '2026-12-10'; const post = (n, extra = {}) => o.srv.internal('POST', 'api/appointments', { patientName: n, phone: '0770', date: D, doctorId: o.doc, ...extra });
  const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => post('P' + i, { agent: 'A' + (i % 3) }))); // 3 agents + the clinic desk, all at once
  assert.ok(rs.every((r) => r.status === 201)); assert.deepStrictEqual(rs.map((r) => r.json.data.seq), Array.from({ length: 12 }, (_, i) => i + 4)); /* 3 blank slots by default */ assert.strictEqual(new Set(rs.map((r) => r.json.data.id)).size, 12);
  const desk = o.svc.addDoctorAppt({ doctorId: o.doc, patientName: 'Desk', date: D }, o.A); assert.strictEqual(desk.seq, 16); // the secretary adding at the same time gets the next number, nobody is overwritten
  const a = await post('Twice', { clientId: 'cid-aaaa-1111' }); const b = await post('Twice', { clientId: 'cid-aaaa-1111' }); assert.strictEqual(a.json.data.id, b.json.data.id); assert.ok(b.json.data.duplicate); assert.strictEqual(o.svc.listDoctorAppts({ doctorId: o.doc, date: D }).length, 14);
  // two agents move different people at the same moment: both moves apply, no row lost or duplicated, the set of numbers is unchanged
  const ids = rs.map((r) => r.json.data.id); const before = o.svc.listDoctorAppts({ doctorId: o.doc, date: D }).map((r) => r.seq).join();
  const mv = await Promise.all([o.srv.internal('PATCH', 'api/appointments/' + ids[5], { beforeId: ids[0] }), o.srv.internal('PATCH', 'api/appointments/' + ids[2], { beforeId: ids[0] }), o.srv.internal('PATCH', 'api/appointments/' + ids[0], { beforeId: null })]);
  assert.ok(mv.every((r) => r.status === 200 && Array.isArray(r.json.order)));
  const after = o.svc.listDoctorAppts({ doctorId: o.doc, date: D }); assert.strictEqual(after.map((r) => r.seq).join(), before); assert.strictEqual(new Set(after.map((r) => r.id)).size, 14);
  assert.deepStrictEqual(after.map((r) => r.id), [ids[5], ids[2], ids[1], ids[3], ids[4], ...ids.slice(6), desk.id, a.json.data.id, ids[0]]); assert.strictEqual((await o.srv.internal('PATCH', 'api/appointments/99999', { beforeId: null })).status, 404);
  await o.srv.stop();
});

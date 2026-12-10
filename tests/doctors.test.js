'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const { exportBackup, importBackup } = require('../src/core/backup');

function setup() {
  const db = new DB(':memory:'); let clock = new Date(2026, 10, 28, 9, 0).getTime();
  const svc = new Service(db, { now: () => clock }); svc.tick = (s) => { clock += s * 1000; };
  const A = { id: svc.saveSecretary({ name: 'Admin', role: 'god' }), name: 'Admin' };
  const doc = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد', start: '16:00', end: '20:00', days_off: [5], est_min: 10, fee: 15000 } }, A);
  return { db, svc, A, doc };
}

test('doctor CRUD through the catalog; soft delete keeps history', () => {
  const { svc, A, doc } = setup();
  const d = svc.getCatalog().doctors[0]; assert.deepStrictEqual([d.name, d.start, d.end, d.days_off, d.est_min, d.fee], ['د. زيد', '16:00', '20:00', [5], 10, 15000]);
  svc.saveCatalog({ kind: 'doctor', item: { id: doc, name: 'د. زيد ناجي', est_min: 12, days_off: [4, 5] } }, A);
  assert.strictEqual(svc.listDoctors()[0].name, 'د. زيد ناجي'); assert.deepStrictEqual(svc.listDoctors()[0].days_off, [4, 5]);
  const a = svc.addDoctorAppt({ doctorId: doc, patientName: 'علي', date: '2026-11-28' }, A);
  svc.deleteCatalog({ kind: 'doctor', id: doc }, A);
  assert.strictEqual(svc.listDoctors().length, 0); assert.strictEqual(svc.listDoctors({ all: true }).length, 1);
  assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-28' }).length, 1); assert.ok(a.id);
  assert.throws(() => svc.saveCatalog({ kind: 'doctor', item: { name: '  ' } }, A), /name required/);
  assert.throws(() => svc.addDoctorAppt({ doctorId: doc, patientName: 'x' }, A), /doctor not found/);
});

test('call-centre source is explicit and call-centre appointments sort ahead of clinic-origin entries', () => {
  const T = Date.UTC(2026,11,9,8,0); const db = new DB(':memory:'); const svc = new Service(db, { now: () => T }); const actor = { id: svc.saveSecretary({ name: 'Admin', role: 'admin' }), name: 'Admin' };
  const doc = svc.saveCatalog({ kind: 'doctor', item: { name: 'Doctor' } }, actor); const date = '2026-12-09';
  const local = svc.addDoctorAppt({ doctorId: doc, patientName: 'Local slot', date, source: 'clinic' }, actor);
  const cc = svc.addDoctorAppt({ doctorId: doc, patientName: 'Call centre slot', date, source: 'callcenter' }, actor);
  const rows = db.all("SELECT patient_name,seq,source,priority_seq FROM doctor_appointments WHERE doctor_id=? AND date=? ORDER BY CASE source WHEN 'callcenter' THEN 0 ELSE 1 END,COALESCE(priority_seq,seq),created_at,id", doc, date);
  assert.deepStrictEqual(rows.map((x) => x.patient_name), ['Call centre slot', 'Local slot']);
  assert.strictEqual(rows.find((x) => x.source === 'callcenter').priority_seq, cc.seq);
  assert.ok(local.seq > 0);
});
test('queue numbering starts after the blank slots and is per doctor per day', () => {
  const { svc, A, doc } = setup(); const doc2 = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. ثانٍ' } }, A);
  assert.strictEqual(svc.addDoctorAppt({ doctorId: doc, patientName: 'a', date: '2026-11-28' }, A).seq, 4);   // default 3 blank
  assert.strictEqual(svc.addDoctorAppt({ doctorId: doc, patientName: 'b', date: '2026-11-28' }, A).seq, 5);
  assert.strictEqual(svc.addDoctorAppt({ doctorId: doc2, patientName: 'c', date: '2026-11-28' }, A).seq, 4);
  assert.strictEqual(svc.addDoctorAppt({ doctorId: doc, patientName: 'd', date: '2026-11-29' }, A).seq, 4);
  svc.saveSettings({ patch: { doctorQueue: { blankSlots: 0 } } }, A);
  assert.strictEqual(svc.addDoctorAppt({ doctorId: doc2, patientName: 'e', date: '2026-12-01' }, A).seq, 1);
  const r = svc.addDoctorAppt({ doctorId: doc, patientName: 'f', date: '2026-11-27' }, A); assert.strictEqual(r.dayOff, true); // Friday = day off: warning only
});

test('status flow red -> yellow (timer runs) -> green (timer frozen), survives days', () => {
  const { svc, A, doc } = setup(); const { id } = svc.addDoctorAppt({ doctorId: doc, patientName: 'علي', phone: '0770', age: '30', address: 'الحلة', addedBy: 'Call center: Sara' }, A);
  let r = svc.listDoctorAppts({ doctorId: doc, date: svc.today() })[0]; assert.strictEqual(r.status, 'booked'); assert.strictEqual(r.age, 30); assert.strictEqual(r.added_by, 'Call center: Sara');
  svc.setDoctorApptStatus({ id, status: 'arrived' }, A); svc.tick(90);
  assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: svc.today() })[0].wait_seconds, 90);
  svc.tick(30); r = svc.setDoctorApptStatus({ id, status: 'finished' }, A); assert.strictEqual(r.wait_seconds, 120);
  svc.tick(86400 * 3); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-28' })[0].wait_seconds, 120); // frozen
  svc.setDoctorApptStatus({ id, status: 'booked' }, A); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-28' })[0].wait_seconds, 0);
  assert.throws(() => svc.setDoctorApptStatus({ id, status: 'x' }, A), /bad status/);
});

test('update, move, archive, delete', () => {
  const { svc, A, doc } = setup(); const { id } = svc.addDoctorAppt({ doctorId: doc, patientName: 'a', date: '2026-11-28' }, A); svc.addDoctorAppt({ doctorId: doc, patientName: 'b', date: '2026-11-29' }, A);
  svc.updateDoctorAppt({ id, phone: '0771', age: 41 }, A); let r = svc.listDoctorAppts({ doctorId: doc, from: '2026-11-28', to: '2026-11-30' })[0]; assert.strictEqual(r.phone, '0771'); assert.strictEqual(r.seq, 4);
  svc.updateDoctorAppt({ id, date: '2026-11-29' }, A); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-29' }).find((x) => x.id === id).seq, 5);
  svc.archiveDoctorAppt({ id }, A); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-29' }).length, 1); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-29', includeArchived: true }).length, 2);
  svc.deleteDoctorAppt({ id }, A); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-29', includeArchived: true }).length, 1);
});

test('secretary without edit rights cannot delete; backup round-trips doctors and queue', () => {
  const { db, svc, A, doc } = setup(); svc.addDoctorAppt({ doctorId: doc, patientName: 'علي', date: '2026-11-28' }, A);
  const sec = svc.saveSecretary({ name: 'Sec', role: 'secretary' }, A);
  assert.throws(() => svc.call('deleteDoctorAppt', { id: 1 }, { id: sec }), /forbidden/);
  const { buffer, fileName } = exportBackup(db); db.run('DELETE FROM doctors'); db.run('DELETE FROM doctor_appointments');
  importBackup(db, buffer, fileName); assert.strictEqual(svc.listDoctors().length, 1); assert.strictEqual(svc.listDoctorAppts({ doctorId: doc, date: '2026-11-28' }).length, 1);
});

test('doctor visit flow: arrived -> in_room -> away (test) -> back -> in_room -> finished; wait and consultation are counted separately', () => {
  let T = 1e12; const db = new (require('../src/core/db').DB)(':memory:'); const svc = new (require('../src/core/service').Service)(db, { now: () => T }); const A = { id: svc.saveSecretary({ name: 'A', role: 'admin' }), name: 'A' };
  const d = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. ريا', active: 1 } }, A); const a = svc.addDoctorAppt({ doctorId: d, patientName: 'س', phone: '0770', age: 5, address: 'x', date: '2026-12-07' }, A);
  const id = a.id; const S = (s) => svc.setDoctorApptStatus({ id, status: s }, A);
  S('arrived'); T += 300e3; let r = S('in_room'); assert.strictEqual(r.wait_seconds, 300); T += 120e3; r = S('away'); assert.strictEqual(r.consult_seconds, 120); assert.strictEqual(r.away_count, 1);
  T += 600e3; assert.strictEqual(svc.listDoctorAppts({ doctorId: d, date: '2026-12-07' })[0].wait_seconds, 300); S('arrived'); T += 60e3; r = S('in_room'); assert.strictEqual(r.wait_seconds, 360);
  T += 180e3; r = S('finished'); assert.deepStrictEqual([r.wait_seconds, r.consult_seconds], [360, 300]); T += 999e3; assert.strictEqual(svc.listDoctorAppts({ doctorId: d, date: '2026-12-07' })[0].consult_seconds, 300);
});

test('call-centre booking taken offline keeps its announced number; clinic rows on/after it move down, never another call-centre row', () => {
  const { svc, doc, A } = setup(); const date = '2026-12-11'; const add = (n, source, preferredSeq) => svc.addDoctorAppt({ doctorId: doc, patientName: n, date, source, preferredSeq }, A);
  const c1 = add('clinic-1', 'clinic'), c2 = add('clinic-2', 'clinic'), b = c1.seq; assert.strictEqual(c2.seq, b + 1); // numbering starts after the blank slots
  const cc = add('cc-A', 'callcenter', b + 1); assert.strictEqual(cc.seq, b + 1); // wanted number is taken by a clinic row -> call-centre wins
  const seqs = () => Object.fromEntries(svc.listDoctorAppts({ doctorId: doc, date }).map((r) => [r.patient_name, r.seq - b])); assert.deepStrictEqual(seqs(), { 'clinic-1': 0, 'cc-A': 1, 'clinic-2': 2 });
  assert.strictEqual(add('cc-B', 'callcenter', b + 3).seq, b + 3); // free number: taken as is
  assert.strictEqual(add('cc-C', 'callcenter', b + 1).seq, b + 4); // belongs to another call-centre booking: never stolen, goes to the end
  assert.deepStrictEqual(seqs(), { 'clinic-1': 0, 'cc-A': 1, 'clinic-2': 2, 'cc-B': 3, 'cc-C': 4 });
  assert.strictEqual(add('clinic-3', 'clinic', b).seq, b + 5); // clinic bookings ignore the hint
  assert.strictEqual(add('cc-D', 'callcenter', b).seq, b); assert.deepStrictEqual(seqs(), { 'cc-D': 0, 'cc-A': 1, 'clinic-1': 2, 'cc-B': 3, 'cc-C': 4, 'clinic-2': 5, 'clinic-3': 6 });
});

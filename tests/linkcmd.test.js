'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { DB } = require('../src/core/db'); const { Service } = require('../src/core/service'); const { create } = require('../src/main/linkcmd');
test('manager views are read-only snapshots of the centre', () => {
  const T = new Date(2026, 11, 7, 9, 0).getTime(); const db = new DB(':memory:'); const svc = new Service(db, { now: () => T }); const A = { id: svc.saveSecretary({ name: 'A', role: 'god' }), name: 'A' };
  const ty = svc.saveCatalog({ kind: 'type', item: { name: 'ليزر', duration_min: 30 } }, A); const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'أحمد', days: [1], active: 1, deviceIds: [] } }, A);
  const p = db.run("INSERT INTO patients(name,phone,updated_at) VALUES('علي','0770',1)").lastInsertRowid;
  db.run("INSERT INTO bookings(patient_id,type_id,therapist_id,date,time,end_time,seq,total,status) VALUES(?,?,?,?,?,?,1,3,'booked')", p, ty, th, '2026-12-07', '09:30', '10:00');
  db.run("INSERT INTO audit_log(ts,actor,action) VALUES(1,'A','x')");
  const c = create(svc); const d = c.day({ date: '2026-12-07' });
  assert.strictEqual(d.sessions.length, 1); assert.strictEqual(d.sessions[0].therapist, 'أحمد'); assert.strictEqual(d.counts.total, 1);
  assert.strictEqual(c.day({ date: 'bad' }).date, '2026-12-07'); assert.strictEqual(c.month({ ym: '2026-12' }).days[0].n, 1);
  assert.strictEqual(c.patients({ q: 'عل' }).patients[0].sessions, 1); assert.strictEqual(c.patients({ q: "'; DROP" }).patients.length, 0);
  assert.strictEqual(c.patient({ id: p }).sessions.length, 1); assert.throws(() => c.patient({ id: 999 }));
  const t = c.team({ date: '2026-12-07' }); assert.strictEqual(t.therapists[0].today, 1); assert.ok(c.activity({}).items.length >= 1);
});

test('manager phone: staff attendance, doctor queue timers and the day journal', () => {
  let T = new Date(2026, 11, 7, 9, 0).getTime(); const db = new DB(':memory:'); const svc = new Service(db, { now: () => T }); const A = { id: svc.saveSecretary({ name: 'A', role: 'admin' }), name: 'A' };
  const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'أحمد', active: 1, deviceIds: [], schedule: { 1: [['08:00', '14:00']] } } }, A);
  const dr = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد', active: 1 } }, A);
  svc.staffCheck({ kind: 'therapist', id: th, action: 'in' }, A);
  const id = svc.addDoctorAppt({ doctorId: dr, date: '2026-12-07', patientName: 'علي', phone: '0770' }, A).id; svc.setDoctorApptStatus({ id, status: 'arrived' }, A); T += 125000;
  const c = create(svc); const s = c.staff({ date: '2026-12-07' }); const x = s.staff.find((r) => r.name === 'أحمد');
  assert.strictEqual(x.status, 'in'); assert.ok(x.in); assert.strictEqual(x.ranges, '08:00–14:00');
  const q = c.doctors({ date: '2026-12-07' }); assert.strictEqual(q.items[0].doctor, 'د. زيد'); assert.strictEqual(q.items[0].status, 'arrived'); assert.ok(q.items[0].wait >= 125);
  const h = c.history({ date: '2026-12-07' }); assert.ok(h.events.length >= 2); assert.strictEqual(c.history({ date: 'bad' }).date, '2026-12-07');
});

test('admin monitor: live board, clashes found, one-tap fix moves only the later session, call-centre list', () => {
  const T = new Date(2026, 11, 7, 10, 0).getTime(); const db = new DB(':memory:'); const svc = new Service(db, { now: () => T }); const A = { id: svc.saveSecretary({ name: 'A', role: 'god' }), name: 'A' };
  const ty = svc.saveCatalog({ kind: 'type', item: { name: 'ليزر', duration_min: 30 } }, A); const dv = svc.saveCatalog({ kind: 'device', item: { name: 'جهاز 1', typeIds: [ty] } }, A);
  const mk = (n, time, end, status) => { const p = db.run('INSERT INTO patients(name,phone,updated_at) VALUES(?,?,1)', n, '0770').lastInsertRowid; return db.run("INSERT INTO bookings(patient_id,type_id,device_id,date,time,end_time,seq,total,status) VALUES(?,?,?,?,?,?,1,1,?)", p, ty, dv, '2026-12-07', time, end, status).lastInsertRowid; };
  const a = mk('علي', '09:00', '09:30', 'booked'); const b = mk('سعد', '11:00', '11:30', 'booked'); const c2 = mk('حسن', '11:15', '11:45', 'booked'); mk('نور', '09:30', '10:00', 'arrived');
  const c = create(svc); const l = c.live({ date: '2026-12-07' });
  assert.strictEqual(l.counts.total, 4); assert.strictEqual(l.counts.waiting, 1); assert.strictEqual(l.counts.late, 1); assert.strictEqual(l.late[0].patient, 'علي'); assert.ok(l.devices[0].total === 4);
  const k = c.conflicts({ date: '2026-12-07' }); assert.strictEqual(k.items.length, 1); assert.strictEqual(k.items[0].kind, 'device'); assert.strictEqual(k.items[0].b.id, c2);
  const fx = c.fixConflict({ id: c2 }); assert.strictEqual(fx.ok, true); assert.strictEqual(c.conflicts({ date: '2026-12-07' }).items.length, 0);
  assert.strictEqual(db.get('SELECT time FROM bookings WHERE id=?', b).time, '11:00'); assert.notStrictEqual(db.get('SELECT time FROM bookings WHERE id=?', c2).time, '11:15');
  db.run("UPDATE bookings SET status='in_session' WHERE id=?", a); assert.throws(() => c.fixConflict({ id: a }), /LOCKED/);
  assert.deepStrictEqual(c.ccnotes().items, []);
});

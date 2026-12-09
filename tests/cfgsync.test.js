'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const cs = require('../src/main/cfgsync');

const mk = () => { const db = new DB(':memory:'); const svc = new Service(db); const A = { id: svc.saveSecretary({ name: 'A', role: 'admin' }), name: 'A' }; return { db, svc, A }; };

test('setup once on laptop 1, laptop 2 downloads it: catalogs with the same ids, weekly schedules, clinic settings; patients are not copied', () => {
  const a = mk(), b = mk(); let hub = null; const sent = [];
  const A = cs.create({ db: a.db, put: (x) => { hub = x; sent.push(x.v); }, pull: () => {} }); const B = cs.create({ db: b.db, put: (x) => { hub = x; }, pull: () => {} });
  const ty = a.svc.saveCatalog({ kind: 'type', item: { name: 'ليزر', duration_min: 40, price: 25000 } }, a.A); const dv = a.svc.saveCatalog({ kind: 'device', item: { name: 'جهاز 1', typeIds: [ty] } }, a.A);
  a.svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [dv], schedule: { 1: [['09:00', '12:00'], ['14:00', '16:00']] } } }, a.A); a.svc.saveSettings({ patch: { clinic: { name: 'مركز بابل', address: 'الحلة' } } }, a.A);
  assert.strictEqual(A.tick().action, 'wait'); A.onBundle(null); assert.strictEqual(A.tick().action, 'pushed'); assert.strictEqual(A.tick().action, 'same');
  assert.strictEqual(B.onBundle(hub).action, 'applied'); const cat = b.svc.getCatalog();
  assert.deepStrictEqual(cat.types.find((x) => x.id === ty).name, 'ليزر'); assert.deepStrictEqual(cat.devices[0].typeIds, [ty]); assert.deepStrictEqual(cat.therapists.find((x) => x.name === 'سارة').schedule[1], [['09:00', '12:00'], ['14:00', '16:00']]); assert.deepStrictEqual(cat.therapists.find((x) => x.name === 'سارة').deviceIds, [dv]);
  assert.strictEqual(b.svc.getSettings().clinic.name, 'مركز بابل'); assert.strictEqual(B.tick().action, 'same'); // no echo back
  // an edit on laptop 2 becomes version 2 and reaches laptop 1; an older bundle never overwrites a newer local one
  b.svc.saveCatalog({ kind: 'type', item: { id: ty, name: 'ليزر 2', duration_min: 40 } }, b.A); assert.strictEqual(B.tick().v, 2); assert.strictEqual(A.onBundle(hub).action, 'applied'); assert.strictEqual(a.svc.getCatalog().types[0].name, 'ليزر 2');
  assert.strictEqual(A.onBundle({ v: 1, data: { settings: {}, tables: {} } }).action, 'none'); assert.strictEqual(a.db.get('SELECT COUNT(*) n FROM patients').n, 0);
});
test('two devices sync only centre configuration, not patients, bookings, staff accounts, audit or personal settings', () => {
  const a = mk(), b = mk(); let hub = null;
  const A = cs.create({ db: a.db, put: (x) => { hub = x; }, pull: () => {} });
  const B = cs.create({ db: b.db, put: (x) => { hub = x; }, pull: () => {} });
  const typeId = a.svc.saveCatalog({ kind: 'type', item: { name: 'Shared type', duration_min: 30 } }, a.A);
  const doctorId = a.svc.saveCatalog({ kind: 'doctor', item: { name: 'Shared doctor', start: '09:00', end: '13:00' } }, a.A);
  const patientId = a.svc.savePatient({ patient: { name: 'Local patient', phone: '07700000000' }, bookings: [{ type_id: typeId, date: '2026-12-09', time: '09:00' }] }, a.A).id;
  a.svc.addDoctorAppt({ doctorId, patientName: 'Local queue patient', date: '2026-12-09' }, a.A);
  a.svc.saveSecretary({ name: 'Local staff' }, a.A);
  a.db.setSetting('account', { username: 'device-a-account' });
  a.db.run('INSERT INTO audit_log(ts,actor,action) VALUES(?,?,?)', Date.now(), 'A', 'local-only');
  a.svc.saveSettings({ patch: { theme: 'dark', clinic: { name: 'Shared clinic' } } }, a.A);
  A.onBundle(null); assert.strictEqual(A.tick().action, 'pushed');
  assert.strictEqual(B.onBundle(hub).action, 'applied');
  const cat = b.svc.getCatalog();
  assert.ok(cat.types.some((x) => x.id === typeId));
  assert.ok(cat.doctors.some((x) => x.id === doctorId && x.name === 'Shared doctor'));
  assert.strictEqual(b.svc.getSettings().clinic.name, 'Shared clinic');
  assert.notStrictEqual(b.svc.getSettings().theme, 'dark');
  assert.strictEqual(b.svc.searchPatients({ q: 'Local patient', status: 'all' }).length, 0);
  assert.strictEqual(b.db.get('SELECT COUNT(*) n FROM bookings').n, 0);
  assert.strictEqual(b.db.get('SELECT COUNT(*) n FROM doctor_appointments').n, 0);
  assert.strictEqual(a.db.get('SELECT COUNT(*) n FROM bookings WHERE patient_id=?', patientId).n, 1);
  assert.strictEqual(a.db.get('SELECT COUNT(*) n FROM doctor_appointments').n, 1);
  assert.strictEqual(b.db.get('SELECT COUNT(*) n FROM secretaries WHERE name=?', 'Local staff').n, 0);
  assert.strictEqual(b.db.get('SELECT COUNT(*) n FROM audit_log WHERE action=?', 'local-only').n, 0);
  assert.strictEqual(b.db.getSetting('account', null), null);
  assert.ok(patientId > 0);
});
test('a brand-new PC does not publish its defaults before it has asked the hub', () => {
  const b = mk(); const out = []; const B = cs.create({ db: b.db, put: (x) => out.push(x), pull: () => {} }); b.svc.saveSettings({ patch: { clinic: { name: 'x' } } }, b.A); assert.strictEqual(B.tick().action, 'wait'); assert.strictEqual(out.length, 0);
});

const test = require('node:test');
const assert = require('node:assert');
const { pickPatient } = require('../src/core/match');
const { Service } = require('../src/core/service');
const { DB } = require('../src/core/db');

test('which file a doctor booking belongs to', () => {
  const P = [{ id: 1, name: 'علي حسين كاظم', phone: '07801111111' }, { id: 2, name: 'زهراء حسين كاظم', phone: '07801111111' }, { id: 3, name: 'سارة محمد', phone: '07802222222' }];
  assert.equal(pickPatient(P, { name: 'زهراء حسين كاظم', phone: '07801111111' }), 2, 'shared family number: the name decides');
  assert.equal(pickPatient(P, { name: 'حيدر حسين كاظم', phone: '07801111111' }), null, 'another relative gets an own file');
  assert.equal(pickPatient(P, { name: 'علي حسين كاظم' }), 1);
  assert.equal(pickPatient(P, { name: 'على حسين كاظم الربيعي' }), 1);
  assert.equal(pickPatient(P, { name: 'سارة محمد', phone: '07809999999' }), null, 'two words and another number: not sure enough');
  assert.equal(pickPatient(P, { name: 'سارة' }), null);
});

function setup() {
  const db = new DB(':memory:'); const svc = new Service(db);
  const A = { id: svc.saveSecretary({ name: 'Admin', role: 'god' }), name: 'Admin' };
  const doc = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد' } }, A);
  return { db, svc, A, doc };
}

test('every doctor booking lands on a patient file, call-centre ones too, and the file remembers the visits', () => {
  const { db, svc, A, doc } = setup();
  svc.addDoctorAppt({ doctorId: doc, patientName: 'كرار جبار عبد', source: 'callcenter', phone: '07803333333' }, null);
  svc.addDoctorAppt({ doctorId: doc, patientName: 'كرار جبار عبد', age: 40 }, A);
  const people = db.all('SELECT * FROM patients'); assert.equal(people.length, 1); assert.equal(people[0].age, 40);
  assert.equal(svc.getPatient({ id: people[0].id }).visits.length, 2);
  assert.equal(svc.similarPatients({ name: 'كرار جبار' }).matches[0].visits, 2);
  assert.equal(svc.lookupPatients({ q: 'كرار' }).items[0].visits, 2);
  assert.equal(svc.lookupPatients({ q: '0780333' }).items.length, 1);
});

test('bookings made before are linked once; a deleted patient is not brought back', () => {
  const { db, svc, A, doc } = setup();
  const r = svc.addDoctorAppt({ doctorId: doc, patientName: 'منى علي حسن' }, A);
  db.run('UPDATE doctor_appointments SET patient_id=NULL'); db.run('DELETE FROM patients'); db.setSetting('seed.apptPatients', false);
  assert.equal(svc._linkDoctorPatients(), 1); assert.ok(svc.getDoctorAppt({ id: r.id }).patient_id);
  db.run('UPDATE doctor_appointments SET patient_id=NULL'); db.run('DELETE FROM patients');
  assert.equal(svc._linkDoctorPatients(), 0); assert.equal(db.all('SELECT id FROM patients').length, 0);
});

test('delete all clears the alerts and they do not come back the same day', () => {
  const { svc } = setup();
  svc._notify('dropped_call', { patientId: 1, date: svc.today() }); svc._notify('dropped_call', { patientId: 2, date: '2000-01-01' });
  svc._expireNotifications(); assert.equal(svc.listNotifications().length, 1);
  assert.equal(svc.resolveAllNotifications().n, 1);
  svc._notify('dropped_call', { patientId: 1, date: svc.today() }); assert.equal(svc.listNotifications().length, 0);
});

test('wrong PIN five times locks that name for a while, the right PIN afterwards works and clears it', () => {
  const { db, svc } = setup(); const id = svc.saveSecretary({ name: 'S', code: '4826', role: 'secretary' });
  for (let i = 0; i < 5; i++) assert.equal(svc.loginSecretary({ id, code: '0000' }).ok, false);
  const r = svc.loginSecretary({ id, code: '4826' }); assert.equal(r.ok, false); assert.equal(r.locked, 1);
  db.setSetting('lock.pin.' + id, { n: 0, until: Date.now() - 1000, rounds: 1 });
  assert.equal(svc.loginSecretary({ id, code: '4826' }).ok, true); assert.equal(db.getSetting('lock.pin.' + id).rounds, 0);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const P = require('../src/core/perms');

const methods = () => Object.getOwnPropertyNames(Service.prototype).filter((n) => n !== 'constructor' && n !== 'call' && n !== 'today' && !n.startsWith('_') && typeof Service.prototype[n] === 'function');
function boot() {
  const db = new DB(':memory:'); const svc = new Service(db, { now: () => Date.parse('2026-03-02T10:00:00') });
  const adminId = svc.saveSecretary({ name: 'مدير', role: 'admin' }, null), A = { id: adminId, name: 'مدير' };
  const as = (perms, name = 'u' + Math.random()) => ({ id: svc.saveSecretary({ name, role: 'secretary', perms: ['v2', ...perms] }, A), name });
  const type = svc.saveCatalog({ kind: 'type', item: { name: 'علاج', duration_min: 30, price: 15000 } }, A);
  const { id: pid } = svc.savePatient({ patient: { name: 'سلام كريم', phone: '07700000001' }, bookings: [{ type_id: type, date: '2026-03-03', time: '10:00' }] }, A);
  const bid = db.get('SELECT id FROM bookings WHERE patient_id=?', pid).id;
  const docId = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. علي', start: '09:00', end: '17:00', fee: 25000 } }, A);
  return { db, svc, A, as, type, pid, bid, docId };
}
const preset = (id) => P.PRESETS.find((p) => p.id === id).perms;
const refused = (svc, m, a, u, need) => assert.throws(() => svc.call(m, a, u), (e) => e.code === 'FORBIDDEN' && (!need || e.need === need), m);

test('every service method is listed: nothing is open by accident', () => {
  for (const m of methods()) assert.ok(P.RULES[m] || P.OPEN.has(m), 'no permission rule for ' + m);
  for (const m of Object.keys(P.RULES)) assert.ok(methods().includes(m), 'rule for a method that does not exist: ' + m);
  for (const [m, r] of Object.entries(P.RULES)) if (typeof r !== 'function') for (const k of [].concat(r)) assert.ok(P.ALL.includes(k), m + ' needs unknown ' + k);
  for (const k of Object.values(P.SYS_NEED).flat()) assert.ok(P.ALL.includes(k), k);
  for (const p of P.PRESETS) assert.deepStrictEqual(P.prune(p.perms).sort(), [...p.perms].sort(), 'preset ' + p.id);
});

test('an account with nothing ticked can do nothing at all', () => {
  const { svc, as } = boot(); const u = as([]);
  assert.deepStrictEqual(svc._perms(u), []);
  for (const m of Object.keys(P.RULES)) { if (P.SOFT[m]) continue; refused(svc, m, { patch: { clinic: {} }, patient: {} }, u); }
  assert.deepStrictEqual(svc.call('listNotifications', {}, u), []);
  assert.deepStrictEqual(svc.call('getCatalog', {}, u).secretaries, []);
});

test('doctor bookings only: no sessions, no tools, no payroll', () => {
  const { svc, A, as, pid, bid, docId, type } = boot(); const u = as(preset('doctor'));
  const r = svc.call('addDoctorAppt', { doctorId: docId, patientName: 'زينب حسن', phone: '07700000002' }, u); assert.ok(r.id);
  assert.strictEqual(svc.call('listDoctorAppts', { doctorId: docId, date: '2026-03-02' }, u).length, 1);
  svc.call('setDoctorApptStatus', { id: r.id, status: 'arrived' }, u);
  refused(svc, 'deleteDoctorAppt', { id: r.id }, u, 'doctor.delete');
  for (const [m, a] of [['listBookings', {}], ['addBooking', { patientId: pid, typeId: type, date: '2026-03-04', hour: 10 }], ['setAttendance', { id: bid, attended: true }], ['cancelBooking', { id: bid }], ['moveBooking', { id: bid }],
    ['homeMonth', { ym: '2026-03' }], ['payrollMonth', { ym: '2026-03' }], ['staffDay', {}], ['listAudit', {}], ['dayStats', {}], ['saveSettings', { patch: { clinic: {} } }], ['exportPatients', {}]]) refused(svc, m, a, u);
  const p = svc.call('getPatient', { id: pid }, u); assert.strictEqual(p.bookings.length, 0); assert.strictEqual(p.stats.upcoming, 0);
  const ses = as(preset('sessions'));
  assert.strictEqual(svc.call('listDoctorAppts', { doctorId: docId }, ses).length, 0);
  svc.call('addDoctorAppt', { doctorId: docId, patientName: 'مكالمة طبيب', source: 'callcenter', ccAlert: true }, A);
  svc.call('addDoctorAppt', { kind: 'therapy', patientName: 'مكالمة علاج', phone: '07700000003', source: 'callcenter', ccAlert: true }, A);
  assert.deepStrictEqual(svc.call('listCcAlerts', {}, ses).map((x) => x.kind), ['therapy']);
  assert.deepStrictEqual(svc.call('listCcAlerts', {}, u).map((x) => x.kind), ['doctor']);
});

test('sessions secretary: books and marks attendance, cannot delete anything', () => {
  const { svc, as, pid, bid, type, docId, db } = boot(); const u = as(preset('sessions'));
  svc.call('addBooking', { patientId: pid, typeId: type, date: '2026-03-04', hour: 11 }, u);
  svc.call('updateBooking', { id: bid, note: 'x' }, u);
  svc.call('setAttendance', { id: bid, attended: true }, u);
  refused(svc, 'cancelBooking', { id: bid }, u, 'sessions.cancel'); refused(svc, 'deletePatient', { id: pid }, u, 'patients.delete');
  refused(svc, 'archivePatient', { id: pid }, u, 'patients.state'); refused(svc, 'addDoctorAppt', { doctorId: docId, patientName: 'x' }, u, 'doctor.add');
  refused(svc, 'removeHoliday', { date: '2026-03-05' }, u, 'calendar.closures');
  assert.strictEqual(svc.call('getPatient', { id: pid }, u).visits.length, 0);
  assert.strictEqual(db.get('SELECT status FROM bookings WHERE id=?', bid).status, 'attended');
});

test('edit and move are separate, and saving a patient needs the matching right', () => {
  const { svc, as, bid, pid, type } = boot(); const edit = as(['today.view', 'sessions.edit']), add = as(['patients.add']);
  svc.call('updateBooking', { id: bid, note: 'hello' }, edit);
  refused(svc, 'updateBooking', { id: bid, date: '2026-03-09' }, edit, 'sessions.move');
  svc.call('savePatient', { patient: { name: 'جديد', phone: '0771' } }, add);
  refused(svc, 'savePatient', { patient: { id: pid, name: 'y' } }, add, 'patients.edit');
  refused(svc, 'savePatient', { patient: { name: 'z' }, bookings: [{ type_id: type, date: '2026-03-05', time: '09:00' }] }, add, 'sessions.add');
});

test('an action is dead while its page is closed', () => {
  const { svc, as, docId } = boot(); const u = as(['doctor.add', 'sessions.cancel', 'payroll.edit']);
  assert.deepStrictEqual(svc._perms(u), []);
  refused(svc, 'addDoctorAppt', { doctorId: docId, patientName: 'x' }, u);
});

test('older accounts keep their work but lose the leaks', () => {
  const sec = P.upgrade(['view_today', 'mark_attendance', 'add_patient', 'edit_patient', 'reschedule', 'view_calendar', 'use_tools', 'print', 'settings_look', 'manual_tags']);
  for (const k of preset('secretary')) assert.ok(sec.includes(k), 'old secretary lost ' + k);
  for (const k of ['sessions.cancel', 'patients.delete', 'doctor.delete', 'payroll.view', 'settings.staff', 'money.view']) assert.ok(!sec.includes(k), k);
  const noTools = P.upgrade(['view_today', 'view_calendar']);
  assert.deepStrictEqual(noTools, ['today.view', 'calendar.view', 'doctor.view', 'wa.view']);
});

test('the list kept for older PCs of the centre is never wider than what was ticked', () => {
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 2000; i++) {
    const keys = P.prune(P.ALL.filter(() => rnd() < [0.25, 0.6, 0.95][i % 3])); const old = P.store(['v2', ...keys]).filter((x) => x !== 'v2' && (x === 'print' || !x.includes('.')));
    if (!old.length) continue; for (const k of P.upgrade(old)) assert.ok(keys.includes(k), `${k} gained from ${old.join()}`);
  }
});

test('managing staff never gives more than one has, and the last full manager stays', () => {
  const { svc, A, as, db } = boot(); const boss = as(['today.view', 'settings.staff'], 'boss');
  const above = (a) => assert.throws(() => svc.call('saveSecretary', a, boss), /STAFF_ABOVE/);
  above({ name: 'n', role: 'admin' }); above({ id: A.id, name: 'مدير', role: 'admin', code: '1' }); above({ name: 'n', perms: ['v2', 'payroll.view'] });
  above({ id: boss.id, name: 'boss', perms: ['v2', 'today.view', 'settings.staff', 'history.view'] });
  above({ name: 'legacy', role: 'secretary', perms: [] }); // an empty old-style list means the full secretary preset
  const id = svc.call('saveSecretary', { name: 'ok', perms: ['v2', 'today.view'] }, boss); assert.deepStrictEqual(svc._perms({ id }), ['today.view']);
  assert.throws(() => svc.call('saveSecretary', { id: A.id, name: 'مدير', role: 'secretary' }, A), /LAST_ADMIN/);
  assert.throws(() => svc.call('saveSecretary', { id: A.id, name: 'مدير', role: 'admin', active: 0 }, A), /LAST_ADMIN/);
  assert.strictEqual(db.get('SELECT active FROM secretaries WHERE id=?', A.id).active, 1);
});

test('prices stay hidden, and saving a form without seeing them keeps them', () => {
  const { svc, as, docId, db } = boot(); const u = as(['settings.clinic']);
  const d = svc.call('getCatalog', {}, u).doctors.find((x) => x.id === docId); assert.strictEqual(d.fee, null);
  svc.call('saveCatalog', { kind: 'doctor', item: { ...d, name: 'د. علي ٢' } }, u);
  assert.strictEqual(db.get('SELECT fee FROM doctors WHERE id=?', docId).fee, 25000);
});

test('desktop commands: backup, export, printing and connections are checked too', () => {
  const has = (list) => (k) => list.includes(k);
  assert.strictEqual(P.sysMissing('importBackup', {}, has(preset('secretary'))), 'settings.backup');
  assert.strictEqual(P.sysMissing('exportPatients', {}, has(preset('supervisor'))), 'settings.data');
  assert.strictEqual(P.sysMissing('phonePin', {}, has(preset('supervisor'))), 'settings.system');
  assert.strictEqual(P.sysMissing('diagnose', { fix: false }, has([])), null);
  assert.strictEqual(P.sysMissing('diagnose', { fix: true }, has([])), 'settings.diag');
  assert.strictEqual(P.sysMissing('print', {}, has(preset('secretary'))), null);
  assert.strictEqual(P.sysMissing('info', {}, has([])), null);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');

function boot() {
  let T = new Date(2026, 11, 7, 8, 0).getTime(); // Monday 08:00
  const db = new DB(':memory:'); const svc = new Service(db, { now: () => T }); const A = { id: svc.saveSecretary({ name: 'Admin', role: 'admin' }), name: 'Admin' };
  return { db, svc, A, adv: (m) => { T += m * 60000; } };
}
test('split-shift schedule: morning + evening on Monday, nothing on Tuesday; derives simple fields and limits booking', () => {
  const { svc, A } = boot(); const ty = svc.saveCatalog({ kind: 'type', item: { name: 'ليزر', duration_min: 30 } }, A);
  const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'أحمد', active: 1, deviceIds: [], schedule: { 1: [['14:00', '16:30'], ['09:00', '12:00']], 3: [['09:00', '11:00']] } } }, A);
  const t = svc.getCatalog().therapists.find((x) => x.id === th); assert.deepStrictEqual(t.days, [1, 3]); assert.deepStrictEqual([t.start, t.end], ['09:00', '16:30']); assert.deepStrictEqual(t.schedule[1], [['09:00', '12:00'], ['14:00', '16:30']]);
  const ok = (date, time) => !svc.slotCheck({ date, time, typeId: ty, therapistId: th, patientId: null }).issues.some((i) => i.kind === 'therapist_off');
  assert.ok(ok('2026-12-07', '09:00')); assert.ok(!ok('2026-12-07', '13:00')); assert.ok(ok('2026-12-07', '15:00')); assert.ok(!ok('2026-12-08', '09:00')); assert.ok(ok('2026-12-09', '09:30'));
});
test('attendance register: late arrival, two shifts a day, absent day, month view with sessions', () => {
  const { svc, A, adv } = boot(); const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [], schedule: { 1: [['08:00', '12:00'], ['16:00', '20:00']] } } }, A);
  adv(25); svc.staffCheck({ kind: 'therapist', id: th, action: 'in' }, A); // 08:25 => 25 min late
  let d = svc.staffDay({ date: '2026-12-07' }).find((x) => x.id === th); assert.strictEqual(d.status, 'in'); assert.strictEqual(d.late, 25); assert.deepStrictEqual(d.ranges, [['08:00', '12:00'], ['16:00', '20:00']]);
  adv(200); svc.staffCheck({ kind: 'therapist', id: th, action: 'out' }, A); adv(280); svc.staffCheck({ kind: 'therapist', id: th, action: 'in' }, A); svc.staffCheck({ kind: 'therapist', id: th, action: 'in' }, A);
  d = svc.staffDay({ date: '2026-12-07' }).find((x) => x.id === th); assert.strictEqual(d.att.length, 2);
  const m = svc.staffMonth({ kind: 'therapist', id: th, ym: '2026-11' }); assert.strictEqual(m.totals.absent, 5); assert.strictEqual(m.days['2026-11-30'].status, 'absent'); assert.strictEqual(m.days['2026-11-29'].status, 'off');
});
test('permanent history: day and month views list what happened, for patients, doctors and staff', () => {
  const { svc, A } = boot(); const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'علي', active: 1, deviceIds: [] } }, A); const d = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. ريا', active: 1 } }, A);
  const a = svc.addDoctorAppt({ doctorId: d, patientName: 'س', phone: '0770', age: 5, address: 'x', date: '2026-12-07' }, A); svc.setDoctorApptStatus({ id: a.id, status: 'arrived' }, A); svc.staffCheck({ kind: 'therapist', id: th, action: 'in' }, A);
  const h = svc.historyDay({ date: '2026-12-07' }); assert.ok(h.events.some((e) => e.action === 'doctor.appt.status') && h.events.some((e) => e.action === 'staff.in')); assert.strictEqual(h.doctors[0].status, 'arrived');
  assert.strictEqual(svc.historyDay({ date: '2026-12-07', scope: 'doctors' }).events.every((e) => /^doctor\./.test(e.action)), true); const mo = svc.historyMonth({ ym: '2026-12' }); assert.ok(mo.days['2026-12-07'].total >= 3 && mo.days['2026-12-07'].staff === 1);
});

test('admin keeps every permission even if an old custom permission list is stored (moveBooking was refused with E803)', () => {
  const { DB } = require('../src/core/db'); const { Service } = require('../src/core/service'); const db = new DB(':memory:'); const svc = new Service(db);
  const id = svc.saveSecretary({ name: 'مدير', role: 'admin', perms: ['view_today', 'edit_patient'] }, { id: 0, name: 'x' }); const actor = { id, name: 'مدير' };
  assert.ok(svc._perms(actor).includes('sessions.move') && svc._perms(actor).includes('history.view'));
  assert.doesNotThrow(() => { try { svc.call('moveBooking', { id: 999999, date: '2026-12-07', hour: '10:00', deviceId: 1 }, actor); } catch (e) { if (e.code === 'FORBIDDEN') throw e; } });
});
test('a refused call says which permission it lacked, so screens that only read data are not reported as attacks (E803)', () => {
  const { DB } = require('../src/core/db'); const { Service } = require('../src/core/service'); const db = new DB(':memory:'); const svc = new Service(db);
  const id = svc.saveSecretary({ name: 'سكرتير', role: 'secretary', perms: ['view_today'] }, { id: 0, name: 'x' }); const actor = { id, name: 'سكرتير' };
  let e1; try { svc.call('monthCalendar', { month: '2026-12' }, actor); } catch (e) { e1 = e; }
  assert.strictEqual(e1.code, 'FORBIDDEN'); assert.strictEqual(e1.need, 'calendar.view');
  let e2; try { svc.call('deleteCatalog', { kind: 'tag', id: 1 }, actor); } catch (e) { e2 = e; }
  assert.strictEqual(e2.need, 'settings.clinic');
});

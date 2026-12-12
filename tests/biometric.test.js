'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const at = (date, hm) => { const [y, m, d] = date.split('-').map(Number); const [h, mi, s = 0] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi, s).getTime(); };
function boot() {
  const db = new DB(':memory:'); const svc = new Service(db, { now: () => at('2026-12-10', '12:00') }); const A = { id: svc.saveSecretary({ name: 'Admin', role: 'admin' }), name: 'Admin' };
  const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [] } }, A); const th2 = svc.saveCatalog({ kind: 'therapist', item: { name: 'علي', active: 1, deviceIds: [] } }, A);
  return { svc, A, th, th2 };
}
test('punches of a linked number become in / out, a second shift starts a new row, double scans are ignored', () => {
  const { svc, A, th } = boot(); svc.bioLink({ kind: 'therapist', staff_id: th, bio_id: '12' }, A);
  const r = svc.bioIngest({ device: 'k40', punches: [{ bio_id: '12', ts: at('2026-12-07', '08:55:03') }, { bio_id: '12', ts: at('2026-12-07', '08:55:40') }, { bio_id: '12', ts: at('2026-12-07', '12:01') }, { bio_id: '12', ts: at('2026-12-07', '16:00') }, { bio_id: '12', ts: at('2026-12-07', '20:10') }] }, A);
  assert.strictEqual(r.checked, 4, 'the 37-second repeat is not counted'); const rows = svc.db.all('SELECT in_at,out_at FROM staff_attendance WHERE staff_id=? ORDER BY in_at', th);
  assert.deepStrictEqual(rows.map((x) => [x.in_at, x.out_at]), [[at('2026-12-07', '08:55:03'), at('2026-12-07', '12:01')], [at('2026-12-07', '16:00'), at('2026-12-07', '20:10')]]);
});
test('feeding the same punches again changes nothing', () => {
  const { svc, A, th } = boot(); svc.bioLink({ kind: 'therapist', staff_id: th, bio_id: '12' }, A); const p = [{ bio_id: '12', ts: at('2026-12-07', '09:00') }, { bio_id: '12', ts: at('2026-12-07', '15:00') }];
  svc.bioIngest({ device: 'k40', punches: p }, A); const again = svc.bioIngest({ device: 'k40', punches: p }, A); assert.strictEqual(again.added, 0); assert.strictEqual(again.duplicate, 2);
  assert.strictEqual(svc.db.all('SELECT * FROM staff_attendance').length, 1);
});
test('unknown numbers wait; linking them later replays what they scanned', () => {
  const { svc, A, th } = boot(); const r = svc.bioIngest({ device: 'k40', punches: [{ bio_id: '77', ts: at('2026-12-08', '09:02') }, { bio_id: '77', ts: at('2026-12-08', '15:01') }] }, A);
  assert.deepStrictEqual(r.unknown, ['77']); assert.strictEqual(svc.bioUnknown({ days: 30 })[0].bio_id, '77'); assert.strictEqual(svc.db.all('SELECT * FROM staff_attendance').length, 0);
  svc.bioLink({ kind: 'therapist', staff_id: th, bio_id: '77' }, A); assert.strictEqual(svc.bioReplay({ bio_id: '77' }, A).applied, 2); assert.strictEqual(svc.bioUnknown({ days: 30 }).length, 0);
  assert.strictEqual(svc.db.get('SELECT out_at FROM staff_attendance').out_at, at('2026-12-08', '15:01'));
});
test('a device number belongs to one person: linking it again moves it, and one person has one number', () => {
  const { svc, A, th, th2 } = boot(); svc.bioLink({ kind: 'therapist', staff_id: th, bio_id: '5' }, A); svc.bioLink({ kind: 'therapist', staff_id: th2, bio_id: '5' }, A);
  assert.strictEqual(svc.bioList().find((x) => x.id === th).bio_id, null); assert.strictEqual(svc.bioList().find((x) => x.id === th2).bio_id, '5');
  svc.bioLink({ kind: 'therapist', staff_id: th2, bio_id: '6' }, A); assert.strictEqual(svc.db.all('SELECT * FROM staff_biometric').length, 1);
});
test('biometric late arrival flows into payroll', () => {
  const { svc, A, th } = boot(); svc.saveCatalog({ kind: 'therapist', item: { id: th, name: 'سارة', active: 1, deviceIds: [], schedule: { 1: [['09:00', '15:00']] } } }, A);
  svc.staffPaySave({ kind: 'therapist', id: th, base: 300000 }, A); svc.bioLink({ kind: 'therapist', staff_id: th, bio_id: '9' }, A);
  svc.bioIngest({ device: 'k40', punches: [{ bio_id: '9', ts: at('2026-12-07', '09:45') }, { bio_id: '9', ts: at('2026-12-07', '15:00') }] }, A);
  const r = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' }); const late = r.lines.find((l) => l.key === 'late'); assert.ok(late && late.minutes === 45, JSON.stringify(r.lines.map((l) => l.key)));
});

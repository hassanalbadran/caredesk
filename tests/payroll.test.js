'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');

// Wed 2026-12-30 is after the December cycle (25 Nov -> 24 Dec 2026) so every day of it is in the past.
function boot(now = new Date(2026, 11, 30, 12, 0).getTime()) {
  let T = now; const db = new DB(':memory:'); const svc = new Service(db, { now: () => T });
  const A = { id: svc.saveSecretary({ name: 'Admin', role: 'admin' }), name: 'Admin' };
  // Sunday..Thursday 09:00-15:00 (5 working days a week, Fri+Sat off)
  const sch = {}; for (const d of [0, 1, 2, 3, 4]) sch[d] = [['09:00', '15:00']];
  const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [], schedule: sch } }, A);
  return { svc, A, th, set: (t) => { T = t; } };
}
const at = (date, hm) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
function present(svc, th, date, inHm, outHm) { svc.db.run('INSERT INTO staff_attendance(kind,staff_id,date,in_at,out_at,by) VALUES(?,?,?,?,?,?)', 'therapist', th, date, at(date, inHm), outHm ? at(date, outHm) : null, 't'); }
function workdays(svc, from, to) { const o = []; for (let d = from; d <= to; d = require('../src/core/util').addDays(d, 1)) { const w = new Date(d + 'T12:00:00Z').getUTCDay(); if (w <= 4) o.push(d); } return o; }

test('cycle runs 25th -> 24th and the month label is the month it ends in', () => {
  const { svc } = boot(); const c = svc.payrollCycle('2026-12'); assert.deepStrictEqual([c.from, c.to, c.days], ['2026-11-25', '2026-12-24', 30]);
  const j = svc.payrollCycle('2026-01'); assert.deepStrictEqual([j.from, j.to], ['2025-12-25', '2026-01-24']);
  svc.savePayrollPolicy({ patch: { cycleStart: 1 } }); assert.deepStrictEqual([svc.payrollCycle('2026-02').from, svc.payrollCycle('2026-02').to], ['2026-02-01', '2026-02-28']);
  assert.strictEqual(svc._ymOfDate('2026-02-10'), '2026-02');
});
test('full month with perfect attendance: base only, line by line', () => {
  const { svc, A, th } = boot(); svc.staffPaySave({ kind: 'therapist', id: th, base: 900000 }, A);
  for (const d of workdays(svc, '2026-11-25', '2026-12-24')) present(svc, th, d, '09:00', '15:00');
  const r = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' });
  assert.strictEqual(r.totals.net, 900000); assert.deepStrictEqual(r.lines.map((l) => l.key), ['base']); assert.strictEqual(r.factor, 1);
});
test('pro-rating when someone starts mid-cycle, then absence, late arrival, overtime, bonus and advance are all itemised', () => {
  const { svc, A, th } = boot(); svc.staffPaySave({ kind: 'therapist', id: th, base: 900000, hire_date: '2026-12-10' }, A);
  const days = workdays(svc, '2026-12-10', '2026-12-24'); // 11 working days from the 10th
  const all = workdays(svc, '2026-11-25', '2026-12-24').length; const r0 = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' });
  assert.strictEqual(r0.lines[0].fullWork, all); assert.strictEqual(r0.lines[0].effWork, days.length);
  days.forEach((d, i) => { if (i === 2) return; /* absent */ present(svc, th, d, i === 3 ? '09:40' : '09:00', '15:00'); });
  svc.payAdjustSave({ kind: 'therapist', staff_id: th, date: '2026-12-15', type: 'overtime', hours: 2 }, A);
  svc.payAdjustSave({ kind: 'therapist', staff_id: th, date: '2026-12-16', type: 'bonus', amount: 50000 }, A);
  svc.payAdjustSave({ kind: 'therapist', staff_id: th, date: '2026-12-17', type: 'advance', amount: 100000 }, A);
  const r = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' }); const L = Object.fromEntries(r.lines.map((l) => [l.key, l]));
  const dayRate = 900000 / all; const baseEarned = Math.round(900000 * days.length / all);
  assert.strictEqual(L.base.amount, baseEarned); assert.strictEqual(L.absent.days, 1); assert.strictEqual(L.absent.amount, Math.round(dayRate));
  assert.strictEqual(L.late.minutes, 40); assert.strictEqual(L.late.amount, Math.round(40 * dayRate / 360)); // 40 late minutes at day rate / 360 working minutes
  assert.strictEqual(L.overtime.amount, Math.round(2 * (dayRate / 6) * 1.5)); assert.strictEqual(L.bonus.amount, 50000); assert.strictEqual(L.advance.amount, 100000);
  const sumLines = r.lines.reduce((s, l) => s + l.sign * l.amount, 0); assert.strictEqual(sumLines, r.totals.net, 'the lines add up exactly to the net');
  assert.ok(r.totals.net % 250 === 0, 'rounded to the policy step');
});
test('leave: paid costs nothing, unpaid costs a day; lateness inside the grace period is free', () => {
  const { svc, A, th } = boot(); svc.staffPaySave({ kind: 'therapist', id: th, base: 600000 }, A); const wd = workdays(svc, '2026-11-25', '2026-12-24');
  wd.forEach((d, i) => { if (i < 2) return; present(svc, th, d, i === 5 ? '09:08' : '09:00', '15:00'); });
  svc.leaveSave({ kind: 'therapist', staff_id: th, from: wd[0], type: 'paid' }, A); svc.leaveSave({ kind: 'therapist', staff_id: th, from: wd[1], type: 'unpaid' }, A);
  const r = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' }); const keys = r.lines.map((l) => l.key);
  assert.ok(keys.includes('unpaid_leave') && !keys.includes('absent') && !keys.includes('late'), keys.join());
  assert.strictEqual(r.info.paidLeave, 1); assert.strictEqual(r.lines.find((l) => l.key === 'unpaid_leave').days, 1);
});
test('closing a cycle freezes it; reopening restores live figures; closed cycles refuse edits', () => {
  const { svc, A, th } = boot(); svc.staffPaySave({ kind: 'therapist', id: th, base: 300000 }, A); for (const d of workdays(svc, '2026-11-25', '2026-12-24')) present(svc, th, d, '09:00', '15:00');
  assert.strictEqual(svc.payrollClose({ ym: '2026-12' }, A).net, 300000); svc.staffPaySave({ kind: 'therapist', id: th, base: 999999 }, A);
  assert.strictEqual(svc.payrollMonth({ ym: '2026-12' }).rows[0].totals.net, 300000); assert.ok(svc.payrollMonth({ ym: '2026-12' }).closed);
  assert.throws(() => svc.payAdjustSave({ kind: 'therapist', staff_id: th, date: '2026-12-10', type: 'bonus', amount: 1 }, A), /closed/);
  svc.payrollReopen({ ym: '2026-12' }, A); assert.strictEqual(svc.payrollMonth({ ym: '2026-12' }).rows[0].totals.net, 1000000);
});
test('payroll data needs its own permission', () => {
  const { svc } = boot(); const id = svc.saveSecretary({ name: 'سكرتير', role: 'secretary' }, { id: 0, name: 'x' }); const sec = { id, name: 'سكرتير' };
  assert.throws(() => svc.call('payrollMonth', { ym: '2026-12' }, sec), (e) => e.code === 'FORBIDDEN' && e.need === 'view_payroll');
});
test('a person with no attendance at all in the cycle is warned about, not charged a month of absence', () => {
  const { svc, A, th } = boot(); svc.staffPaySave({ kind: 'therapist', id: th, base: 900000 }, A);
  const r = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' });
  assert.ok(r.warnings.includes('no_attendance')); assert.strictEqual(r.totals.net, 900000); assert.ok(!r.lines.some((l) => l.key === 'absent'));
  present(svc, th, '2026-12-01', '09:00', '15:00'); const r2 = svc.payrollStaff({ kind: 'therapist', id: th, ym: '2026-12' });
  assert.ok(r2.lines.some((l) => l.key === 'absent') && !r2.warnings.includes('no_attendance'));
});

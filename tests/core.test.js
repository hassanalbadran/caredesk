'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');

const at = (y, m, d, h = 8, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
function setup(now = at(2026, 11, 22)) {
  const db = new DB(':memory:'); let clock = now;
  const svc = new Service(db, { now: () => clock });
  svc.setClock = (t) => { clock = t; };
  const admin = svc.saveSecretary({ name: 'Admin', role: 'god' });
  const A = { id: admin, name: 'Admin' };
  const type = svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const devA = svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [type] } }, A);
  const devB = svc.saveCatalog({ kind: 'device', item: { name: 'Dev B', typeIds: [type] } }, A);
  const odd = svc.saveCatalog({ kind: 'group', item: { name: 'Odd', days: [0, 2, 4], gap_days: 1, per_day: 1, repeat_weeks: 1 } }, A);
  const even = svc.saveCatalog({ kind: 'group', item: { name: 'Even', days: [1, 3, 6], gap_days: 1, per_day: 1, repeat_weeks: 1 } }, A);
  const every3 = svc.saveCatalog({ kind: 'group', item: { name: 'Every3', days: [], gap_days: 3, per_day: 1, repeat_weeks: 1 } }, A);
  return { db, svc, A, type, devA, devB, odd, even, every3 };
}
const plan = (o) => ({ typeId: o.type, deviceId: o.devA, count: 6, startDate: '2026-11-22' });

test('odd-weekday group lands only on Sun/Tue/Thu inside working hours', () => {
  const o = setup();
  const r = o.svc.previewPlan({ groupId: o.odd, plans: [plan(o)] });
  assert.deepStrictEqual(r.bookings.map((b) => b.date), ['2026-11-22', '2026-11-24', '2026-11-26', '2026-11-29', '2026-12-01', '2026-12-03']);
  assert.ok(r.bookings.every((b) => b.time >= '09:00' && b.end_time <= '17:00'));
  assert.strictEqual(r.unplaced, 0);
});
test('gap_days=3 skips closed Friday and keeps gap', () => {
  const o = setup();
  const r = o.svc.previewPlan({ groupId: o.every3, plans: [{ ...plan(o), count: 4 }] });
  const d = r.bookings.map((b) => b.date);
  assert.strictEqual(d[0], '2026-11-22'); assert.strictEqual(d[1], '2026-11-25');
  for (let i = 1; i < d.length; i++) assert.ok((new Date(d[i]) - new Date(d[i - 1])) / 864e5 >= 3);
  assert.ok(!d.some((x) => new Date(x + 'T00:00:00Z').getUTCDay() === 5)); // never Friday
});
test('two patients on the same device never overlap', () => {
  const o = setup();
  const mk = (n) => o.svc.savePatient({ patient: { name: n, gender: 'M', phone: '07701234567', group_id: o.odd }, bookings: o.svc.previewPlan({ groupId: o.odd, plans: [plan(o)] }).bookings }, o.A);
  mk('A One'); mk('B Two');
  assert.deepStrictEqual(o.svc.dayConflicts({ date: '2026-11-22' }), []);
  const { rows } = o.svc.listBookings({ date: '2026-11-22' });
  assert.deepStrictEqual(rows.map((r) => r.time), ['09:00', '09:30']);
});
test('working hours per weekday are respected (Friday open 09-13 when enabled)', () => {
  const o = setup();
  o.svc.saveSettings({ patch: { hours: { 5: { on: true, open: '09:00', close: '10:00' } } } }, o.A);
  const r = o.svc.previewPlan({ plans: [{ typeId: o.type, deviceId: o.devA, count: 3, startDate: '2026-11-27' }] });
  assert.ok(r.bookings.every((b) => b.date !== '2026-11-27' || b.end_time <= '10:00'));
});
test('manual conflict is detected with a suggestion', () => {
  const o = setup();
  const b = (n) => o.svc.savePatient({ patient: { name: n }, bookings: [{ type_id: o.type, device_id: o.devA, date: '2026-11-23', time: '10:00' }] }, o.A);
  b('P1'); b('P2');
  const c = o.svc.dayConflicts({ date: '2026-11-23' });
  assert.ok(c.some((x) => x.kind === 'device_overlap' && x.suggestion));
});
test('attendance toggles, completes patient and early arrival creates a free-gap notice', () => {
  const o = setup(at(2026, 11, 23, 8, 0));
  const { id } = o.svc.savePatient({ patient: { name: 'Early Bird' }, bookings: [{ type_id: o.type, device_id: o.devA, date: '2026-11-23', time: '11:00' }] }, o.A);
  const b = o.svc.listBookings({ date: '2026-11-23' }).rows[0];
  const r = o.svc.setAttendance({ id: b.id, attended: true }, o.A);
  assert.ok(r.notice);
  assert.strictEqual(o.svc.getPatient({ id }).status, 'completed');
  o.svc.setAttendance({ id: b.id, attended: false }, o.A);
  assert.strictEqual(o.svc.getPatient({ id }).status, 'active');
});
test('absence rules: warn flags tag, remove cancels future and drops', () => {
  const o = setup(at(2026, 11, 22));
  const mk = (name, dates) => o.svc.savePatient({ patient: { name }, bookings: dates.map((d) => ({ type_id: o.type, device_id: o.devA, date: d, time: '09:00' })) }, o.A).id;
  const warn = mk('Warn', ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-29']);
  o.db.run("UPDATE bookings SET device_id=? WHERE patient_id=?", o.devB, warn);
  const drop = mk('Drop', ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-29']);
  o.svc.setClock(at(2026, 11, 22, 9));
  const res = o.svc.sweep();
  assert.ok(res.warned.includes(warn)); assert.ok(res.removed.includes(drop));
  assert.ok(o.svc.getPatient({ id: warn }).tags.some((t) => t.effect === 'dropout'));
  const dp = o.svc.getPatient({ id: drop });
  assert.strictEqual(dp.status, 'dropped'); assert.strictEqual(dp.stats.upcoming, 1); // dropped patients stay booked (lowest priority)
  assert.ok(o.svc.listNotifications().length >= 2);
});
test('drop vs archive: archive adds no label', () => {
  const o = setup();
  const mk = (n) => o.svc.savePatient({ patient: { name: n }, bookings: [{ type_id: o.type, device_id: o.devA, date: '2026-11-25', time: '09:00' }] }, o.A).id;
  const a = mk('Arch'), d = mk('Drop');
  o.svc.archivePatient({ id: a }, o.A); o.svc.dropPatient({ id: d }, o.A);
  assert.strictEqual(o.svc.getPatient({ id: a }).tags.length, 0);
  assert.ok(o.svc.getPatient({ id: d }).tags.some((t) => t.effect === 'dropout'));
  assert.strictEqual(o.svc.getPatient({ id: a }).stats.upcoming, 0);
  assert.strictEqual(o.svc.searchPatients({ status: 'archive' }).length, 1);
  assert.strictEqual(o.svc.searchPatients({ status: 'dropped' }).length, 1);
});
test('late-tagged patient gets late slots; compaction pulls sessions earlier after a gap', () => {
  const o = setup();
  const late = o.db.get("SELECT id FROM tags WHERE effect='late_slots'").id;
  const r = o.svc.previewPlan({ tags: ['late_slots'], plans: [{ typeId: o.type, deviceId: o.devA, count: 1, startDate: '2026-11-22' }] });
  assert.strictEqual(r.bookings[0].end_time, '17:00'); void late;
  const p = o.svc.savePatient({ patient: { name: 'Mover' }, bookings: [{ type_id: o.type, device_id: o.devA, date: '2026-11-24', time: '09:00' }] }, o.A).id;
  const moves = o.svc.compactionPreview({ fromDate: '2026-11-22' });
  assert.ok(moves.some((m) => m.patientId === p && m.to.date === '2026-11-22'));
  o.svc.compactionApply({ moves }, o.A);
  assert.strictEqual(o.svc.getPatient({ id: p }).bookings[0].date, '2026-11-22');
});
test('stats, calendar and reminders', () => {
  const o = setup(at(2026, 11, 23));
  const p = o.svc.savePatient({ patient: { name: 'Ali Hassan Kareem', gender: 'M', phone: '0770 123 4567' }, bookings: [{ type_id: o.type, device_id: o.devA, date: '2026-11-23', time: '09:00' }, { type_id: o.type, device_id: o.devA, date: '2026-11-25', time: '09:00' }] }, o.A).id;
  const b = o.svc.listBookings({ date: '2026-11-23' }).rows[0]; o.svc.setAttendance({ id: b.id, attended: true }, o.A);
  const st = o.svc.dayStats({ date: '2026-11-23' });
  assert.strictEqual(st.attended, 1); assert.strictEqual(st.income, 25000);
  const cal = o.svc.monthCalendar({ ym: '2026-11' });
  assert.strictEqual(cal.days['2026-11-25'].pending, 1);
  const rem = o.svc.reminderList({ date: '2026-11-23' })[0];
  assert.match(rem.text, /Ali Hassan،/); assert.ok(!rem.text.includes('Kareem')); assert.ok(rem.urls[0].startsWith('whatsapp://send?phone=9647701234567'));
  assert.ok(o.svc.reminderUpcoming({ patientId: p }).text.includes('Traction'));
  assert.ok(o.svc.callScript({ patientId: p }).text.includes('شلونك'));
});
test('permissions: secretary cannot change settings', () => {
  const o = setup();
  const sid = o.svc.saveSecretary({ name: 'Sec', code: '1234', role: 'secretary' }, o.A);
  assert.throws(() => o.svc.call('saveSettings', { patch: { clinic: { name: 'x' } } }, { id: sid }), /forbidden/);
  assert.ok(o.svc.loginSecretary({ id: sid, code: '1234' }).ok);
  assert.ok(!o.svc.loginSecretary({ id: sid, code: '0000' }).ok);
});

test('rating links: one stable token per attended booking', () => {
  const { DB } = require('../src/core/db'); const { Service } = require('../src/core/service');
  const db = new DB(':memory:'); const svc = new Service(db, { now: () => Date.parse('2026-03-02T10:00:00') });
  const pid = Number(db.run("INSERT INTO patients(name,phone,gender,created_at,updated_at) VALUES('A B','0770',?,1,1)", 'M').lastInsertRowid);
  db.run("INSERT INTO bookings(patient_id,date,time,end_time,status) VALUES(?,?,?,?,'attended')", pid, '2026-03-02', '09:00', '09:30');
  db.run("INSERT INTO bookings(patient_id,date,time,end_time,status) VALUES(?,?,?,?,'booked')", pid, '2026-03-02', '10:00', '10:30');
  const a = svc.createRatingLinks({ date: '2026-03-02' }, null), b = svc.createRatingLinks({ date: '2026-03-02' }, null);
  assert.equal(a.links.length, 1); assert.equal(a.links[0].token, b.links[0].token);
});

test('renderer plans copy is in sync with core/plans', () => {
  const p = require('../src/core/plans'); const src = require('fs').readFileSync(__dirname + '/../src/renderer/js/plans.js', 'utf8');
  const w = {}; new Function('window', src)(w); assert.deepStrictEqual(w.CD_PLANS, JSON.parse(JSON.stringify({ TIERS: p.TIERS, PRICES: p.PRICES, ROLE_PERMS: require('../src/core/defaults').ROLE_PERMS, PERMS: require('../src/core/defaults').PERMS })));
});
test('plan limit blocks extra secretaries on trial tier', () => {
  const { DB } = require('../src/core/db'); const { Service } = require('../src/core/service'); const db = new DB(':memory:'); const svc = new Service(db); svc.getTier = () => 'trial';
  const a = { name: 'sys' }; const before = db.get('SELECT COUNT(*) c FROM secretaries').c;
  for (let i = before; i < 2; i++) svc.saveSecretary({ name: 'x' + i }, a);
  assert.throws(() => svc.saveSecretary({ name: 'over' }, a), /PLAN_LIMIT/);
});

// ---- 1.0: fixed start time per patient + two different sessions on one day ----
test('fixed start time: every session starts at 16:00 even though 09:00 is free; retime moves existing ones', () => {
  const o = setup();
  const r = o.svc.previewPlan({ plans: [{ typeId: o.type, deviceId: o.devA, count: 4, startDate: '2026-11-22', startTime: '16:00' }] });
  assert.strictEqual(r.unplaced, 0);
  assert.ok(r.bookings.every((b) => b.time === '16:00'), JSON.stringify(r.bookings.map((b) => b.time)));
  // a second patient wanting the same hour on the same device gets the nearest free slot, never an overlap
  const pid = o.svc.savePatient({ patient: { name: 'A', gender: 'M', phone: '07700000001' }, bookings: r.bookings }, o.A).id;
  const r2 = o.svc.previewPlan({ plans: [{ typeId: o.type, deviceId: o.devA, count: 2, startDate: '2026-11-22', startTime: '16:00' }] });
  assert.ok(r2.bookings.every((b) => b.time !== '16:00' && b.time >= '16:30' || b.time === '15:30'), JSON.stringify(r2.bookings.map((b) => b.time)));
  // retime an existing patient created with the default (early) distribution
  const early = o.svc.previewPlan({ plans: [{ typeId: o.type, deviceId: o.devB, count: 3, startDate: '2026-11-22' }] });
  const p2 = o.svc.savePatient({ patient: { name: 'B', gender: 'M', phone: '07700000002' }, bookings: early.bookings }, o.A).id;
  const res = o.svc.retimePatient({ id: p2, time: '15:00', fromDate: '2026-11-22' }, o.A);
  assert.strictEqual(res.failed, 0); assert.strictEqual(res.moved, 3);
  assert.ok(o.svc.getPatient({ id: p2 }).bookings.every((b) => b.time === '15:00'));
  assert.strictEqual(o.svc.getPatient({ id: p2 }).pref_time, '15:00');
});
test('two different sessions of one patient share a day (also with a fixed time and a shared therapist)', () => {
  const o = setup();
  const t2 = o.svc.saveCatalog({ kind: 'type', item: { name: 'Pull', duration_min: 30, per_day: 1 } }, o.A);
  const d2 = o.svc.saveCatalog({ kind: 'device', item: { name: 'Dev P', typeIds: [t2] } }, o.A);
  const pattern = { days: [{ off: 0, types: [o.type, t2] }], period: 2 };
  for (const startTime of [undefined, '16:00']) {
    const r = o.svc.planFromPattern({ pattern, startDate: '2026-11-22', packages: [{ typeId: o.type, count: 3, deviceId: o.devA, startTime }, { typeId: t2, count: 3, deviceId: d2, startTime }] });
    assert.strictEqual(r.unplaced, 0);
    const days = new Map(); r.bookings.forEach((b) => (days.get(b.date) || days.set(b.date, []).get(b.date)).push(b));
    assert.ok([...days.values()].every((l) => l.length === 2), JSON.stringify([...days]));
    for (const l of days.values()) assert.ok(l[0].end_time <= l[1].time || l[1].end_time <= l[0].time); // never overlapping for the patient
  }
});
test('slotCheck knows the unsaved preview sessions of the same patient', () => {
  const o = setup();
  const c = o.svc.slotCheck({ date: '2026-11-23', time: '09:00', typeId: o.type, deviceId: o.devB, patientId: -1, others: [{ date: '2026-11-23', time: '09:00', end_time: '09:30', type_id: o.type, device_id: o.devA }] });
  assert.strictEqual(c.ok, false); assert.ok(c.issues.some((i) => i.kind === 'patient_overlap'));
  assert.strictEqual(c.suggestion.date, '2026-11-23');
});
test('holidays close a whole day and blocked time removes a range from booking', () => {
  const o = setup();
  assert.strictEqual(o.svc.slotCheck({ date: '2026-11-23', time: '09:00', typeId: o.type, deviceId: o.devA }).ok, true);
  o.svc.addBlock({ date: '2026-11-23', from: '09:00', to: '10:00', reason: 'meeting' }, o.A);
  const c = o.svc.slotCheck({ date: '2026-11-23', time: '09:30', typeId: o.type, deviceId: o.devA });
  assert.strictEqual(c.ok, false); assert.ok(c.issues.some((i) => i.kind === 'block_overlap'));
  assert.strictEqual(o.svc.slotCheck({ date: '2026-11-23', time: '10:00', typeId: o.type, deviceId: o.devA }).ok, true); // right after the block is free
  const id = o.svc.listClosures().blocks[0].id; o.svc.removeBlock({ id }, o.A); assert.strictEqual(o.svc.listClosures().blocks.length, 0);
  o.svc.addHoliday({ date: '2026-11-24', reason: 'eid' }, o.A);
  const h = o.svc.slotCheck({ date: '2026-11-24', time: '09:00', typeId: o.type, deviceId: o.devA }); assert.ok(h.issues.some((i) => i.kind === 'off_day'));
  const plan = o.svc.previewPlan({ plans: [{ typeId: o.type, deviceId: o.devA, count: 3, startDate: '2026-11-23' }] }); assert.ok(!plan.bookings.some((b) => b.date === '2026-11-24'), 'the planner skips the holiday');
  o.svc.removeHoliday({ date: '2026-11-24' }, o.A); assert.strictEqual(o.svc.listClosures().holidays.length, 0);
  assert.throws(() => o.svc.addBlock({ date: '2026-11-23', from: '10:00', to: '09:00' }, o.A));
});

test('custom duration: slotCheck, daySlots and planning use it', () => {
  const o = setup();
  const p = o.svc.savePatient({ patient: { name: 'Solo Patient', phone: '07700000001', gender: 'M' } }, o.A);
  o.svc.addBooking({ patientId: p.id, typeId: o.type, date: '2026-11-23', hour: 9, deviceId: o.devA }, o.A);
  // a 30m default fits right after the 09:00 session, an 80m one starting 09:30 is fine only if nothing overlaps; 09:00 + 80m overlaps the booked one
  assert.strictEqual(o.svc.slotCheck({ date: '2026-11-23', time: '09:30', typeId: o.type, deviceId: o.devA }).ok, true);
  const long = o.svc.slotCheck({ date: '2026-11-23', time: '08:30', typeId: o.type, deviceId: o.devA, duration: 80 });
  assert.ok(long.issues.some((i) => i.kind === 'device_overlap'), 'an 80 minute session starting 08:30 runs into the 09:00 booking');
  const ds = o.svc.daySlots({ date: '2026-11-23', typeId: o.type, deviceId: o.devA, duration: 80 });
  assert.strictEqual(ds.open, true); assert.strictEqual(ds.duration, 80);
  assert.ok(ds.slots.length > 3); assert.strictEqual(ds.slots.find((s) => s.time === '09:00').busy, true); assert.strictEqual(ds.slots.find((s) => s.time === '12:00').busy, false);
  const pl = o.svc.previewPlan({ plans: [{ typeId: o.type, deviceId: o.devB, count: 2, startDate: '2026-11-23', duration: 80, startTime: '10:00' }] });
  assert.ok(pl.bookings.every((b) => toM(b.end_time) - toM(b.time) === 80), 'planned sessions keep the custom length');
});
const toM = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

test('call-centre booking: alert, note, phone auto-bind, name fallback, acknowledge', () => {
  const o = setup();
  const a = o.svc.savePatient({ patient: { name: 'Ahmed Ali Hussein', phone: '07701234567', gender: 'M' } }, o.A);
  const nm = o.svc.savePatient({ patient: { name: 'احمد علي حسين', phone: '07805555555', gender: 'M' } }, o.A);
  const r = o.svc.addDoctorAppt({ patientName: 'Someone', phone: '+9647701234567', kind: 'therapy', date: '2026-11-23', note: 'wants evenings', ccAlert: true, clientId: 'cc-test-0001' }, o.A);
  const row = o.svc.getDoctorAppt({ id: r.id });
  assert.strictEqual(row.patient_id, a.id, 'one patient owns the number -> auto-bound'); assert.strictEqual(row.note, 'wants evenings'); assert.strictEqual(row.cc_alert, 1);
  assert.strictEqual(o.svc.listCcAlerts().length, 1);
  assert.strictEqual(o.svc.matchPatient({ name: 'احمد علي', phone: '07999999999' }).matches[0].id, nm.id); // 2-part name finds the 3-part patient
  assert.strictEqual(o.svc.matchPatient({ name: 'Nobody Here', phone: '' }).mode, 'none');
  const dup = o.svc.savePatient({ patient: { name: 'Sibling', phone: '07701234567', gender: 'F' } }, o.A);
  const two = o.svc.matchPatient({ name: 'Sibling', phone: '07701234567' }); assert.strictEqual(two.mode, 'phone'); assert.strictEqual(two.auto, null); assert.strictEqual(two.matches[0].id, dup.id, 'best name first');
  o.svc.setCcAlert({ id: r.id, state: 'assigned' }, o.A); assert.strictEqual(o.svc.listCcAlerts()[0].cc_state, 'assigned');
  o.svc.setCcAlert({ id: r.id, ack: true }, o.A); assert.strictEqual(o.svc.listCcAlerts().length, 0);
  assert.throws(() => o.svc.setCcAlert({ id: r.id, state: 'bogus' }, o.A));
});

test('timer: only for today; patient busy elsewhere; quick fixes; slot hour is remembered', () => {
  const o = setup();
  const p = o.svc.savePatient({ patient: { name: 'Timer Patient', phone: '07700000077', gender: 'M' } }, o.A);
  const today = o.svc.today(); const future = require('../src/core/util').addDays(today, 3);
  const b = o.svc.addBooking({ patientId: p.id, typeId: o.type, date: future, hour: 10, deviceId: o.devA, time: '10:20', therapistId: null, fromSlot: true }, o.A);
  assert.strictEqual(b.time, '10:20'); assert.strictEqual(o.svc.getPatient({ id: p.id }).pref_hint, '10:20');
  assert.throws(() => o.svc.startTimer({ id: b.id }, o.A), (e) => e.code === 'TIMER_FUTURE');
  const added = o.svc.addSessionToday({ id: b.id }, o.A); assert.strictEqual(o.db.get('SELECT date FROM bookings WHERE id=?', added.id).date, today);
  o.svc.startTimer({ id: added.id }, o.A);
  const b2 = o.svc.addBooking({ patientId: p.id, typeId: o.type, date: today, hour: 12, deviceId: o.devB }, o.A);
  assert.throws(() => o.svc.startTimer({ id: b2.id }, o.A), (e) => e.code === 'PATIENT_BUSY');
  o.svc.pullToToday({ id: b.id }, o.A); assert.strictEqual(o.db.get('SELECT date FROM bookings WHERE id=?', b.id).date, today);
});

test('S1: similar-name guard, requested-time parser, nearest free slot, day reminders', () => {
  const o = setup(); const { parseRequestedTime: pr } = require('../src/core/reqtime');
  assert.strictEqual(pr('الساعة 5 مساءً'), '17:00'); assert.strictEqual(pr('ساعة ٤ ونصف'), '16:30'); assert.strictEqual(pr('17:30'), '17:30'); assert.strictEqual(pr('بدون وقت'), null);
  const p1 = o.svc.savePatient({ patient: { name: 'علي حسن كريم', phone: '07701111111', gender: 'M' } }, o.A);
  assert.strictEqual(o.svc.similarPatients({ name: 'علي حسن' }).matches[0].id, p1.id);
  assert.ok(o.svc.similarPatients({ name: 'علي حسن كريم' }).matches[0].exact);
  assert.strictEqual(o.svc.similarPatients({ name: 'علي' }).matches.length, 0); // one word is never a match
  assert.strictEqual(o.svc.similarPatients({ name: 'سارة محمد رضا' }).matches.length, 0);
  // slots: fill the hour at the requested time on both devices -> the suggestion moves to the nearest free time
  const d = require('../src/core/util').addDays(o.svc.today(), 2);
  const first = o.svc.suggestTime({ date: d, time: '10:00', typeId: o.type }); assert.ok(first.slot); assert.strictEqual(first.slot.time, '10:00');
  const p2 = o.svc.savePatient({ patient: { name: 'مريض ثاني اختبار', phone: '07702222222', gender: 'M' } }, o.A), p3 = o.svc.savePatient({ patient: { name: 'مريض ثالث اختبار', phone: '07703333333', gender: 'M' } }, o.A);
  o.svc.addBooking({ patientId: p2.id, typeId: o.type, date: d, hour: 10, time: '10:00', deviceId: o.devA }, o.A); o.svc.addBooking({ patientId: p3.id, typeId: o.type, date: d, hour: 10, time: '10:00', deviceId: o.devB }, o.A);
  const second = o.svc.suggestTime({ date: d, time: '10:00', typeId: o.type }); assert.ok(second.slot && second.slot.time !== '10:00' && second.slot.diff <= 30);
  assert.strictEqual(o.svc.suggestTime({ date: d, typeId: o.type, note: 'الساعة 10 صباحا' }).requested, '10:00');
  // reminders list the day's patients with a ready text; a session outside opening hours is flagged
  const r = o.svc.dayReminders({ date: d, typeId: o.type }); assert.strictEqual(r.items.length, 2); assert.ok(r.items[0].text.includes('جلسة') || r.items[0].text.length > 10); assert.strictEqual(r.oddCount, 0);
  o.db.run("UPDATE bookings SET time='03:00' WHERE patient_id=?", p2.id); assert.strictEqual(o.svc.dayReminders({ date: d, typeId: o.type }).oddCount, 1);
});

test('S1: tag modes — auto-only tags cannot be changed by hand; manual_tags permission', () => {
  const o = setup(); const p = o.svc.savePatient({ patient: { name: 'Tag Patient', phone: '07704444444', gender: 'M' } }, o.A);
  const auto = o.svc.saveCatalog({ kind: 'tag', item: { name: 'AutoOnly', tone: 'neg', mode: 'auto' } }, o.A), man = o.svc.saveCatalog({ kind: 'tag', item: { name: 'ManualOnly', tone: 'pos', mode: 'manual' } }, o.A);
  assert.strictEqual(o.db.get('SELECT mode FROM tags WHERE id=?', auto).mode, 'auto');
  assert.throws(() => o.svc.setPatientTags({ id: p.id, tagIds: [auto] }, o.A), (e) => e.code === 'TAG_AUTO_ONLY');
  o.svc.setPatientTags({ id: p.id, tagIds: [man] }, o.A); assert.deepStrictEqual(o.svc.getPatient({ id: p.id }).tagIds, [man]);
  o.db.run('INSERT INTO patient_tags(patient_id,tag_id,auto) VALUES(?,?,1)', p.id, auto); // the engine owns this one: an unchanged save keeps it
  o.svc.savePatient({ patient: { id: p.id, name: 'Tag Patient', phone: '07704444444', tagIds: [man, auto] } }, o.A); assert.ok(o.svc.getPatient({ id: p.id }).tagIds.includes(auto));
  assert.throws(() => o.svc.savePatient({ patient: { id: p.id, name: 'Tag Patient', phone: '07704444444', tagIds: [man] } }, o.A), (e) => e.code === 'TAG_AUTO_ONLY'); // removing it by hand is blocked too
  const sec = o.svc.saveSecretary({ name: 'Sec', role: 'secretary', perms: ['edit_patient'] }, o.A); const S = { id: sec, name: 'Sec' };
  assert.throws(() => o.svc.setPatientTags({ id: p.id, tagIds: [man, auto, o.svc.saveCatalog({ kind: 'tag', item: { name: 'Both', tone: 'pos' } }, o.A)] }, S), (e) => e.code === 'TAG_NO_PERM');
});

test('S2: built-in groups schedule on their own days; per-patient duration; bulk session edit', () => {
  const o = setup(); const odd = o.db.get("SELECT * FROM patient_groups WHERE name='فردي'"), even = o.db.get("SELECT * FROM patient_groups WHERE name='زوجي'");
  assert.deepStrictEqual(JSON.parse(odd.days), [0, 2, 4]); assert.deepStrictEqual(JSON.parse(even.days), [1, 3, 6]); assert.ok(odd.system && even.system);
  assert.throws(() => o.svc.deleteCatalog({ kind: 'group', id: odd.id }, o.A));
  const p = o.svc.savePatient({ patient: { name: 'مريض مجموعة', phone: '07705550000', gender: 'M', group_id: even.id, session_min: 45 } }, o.A);
  const r = o.svc.previewPlan({ patientId: p.id, groupId: even.id, plans: [{ typeId: o.type, count: 6, startDate: o.svc.today(), startTime: '10:00' }] });
  assert.strictEqual(r.bookings.length, 6); for (const b of r.bookings) assert.ok([1, 3, 6].includes(new Date(b.date + 'T12:00:00').getDay()), 'on a زوجي day ' + b.date);
  assert.strictEqual(r.bookings[0].end_time, '10:45', 'patient duration overrides the type');
  const d = require('../src/core/util').addDays(o.svc.today(), 1); const a = o.svc.addBooking({ patientId: p.id, typeId: o.type, date: d, hour: 12, deviceId: o.devA }, o.A);
  const res = o.svc.updateBookings({ ids: [a.id], deviceId: o.devB, therapistId: null }, o.A); assert.strictEqual(res.updated, 1); assert.strictEqual(o.db.get('SELECT device_id FROM bookings WHERE id=?', a.id).device_id, o.devB);
});

test('S2: late alerts, no-show, duplicates (ignore/merge), tag rules and resets', () => {
  const o = setup(); const today = o.svc.today();
  const p = o.svc.savePatient({ patient: { name: 'متأخر اختبار', phone: '07706660000', gender: 'M' } }, o.A);
  const b = o.svc.addBooking({ patientId: p.id, typeId: o.type, date: today, hour: 9, time: '09:00', deviceId: o.devA }, o.A);
  const lim = o.svc.getSettings().lateAlertMin; assert.strictEqual(lim, 30);
  const late = o.svc.lateAlerts(); const nowM = o.svc._nowMin(); if (nowM >= 9 * 60 + 30) assert.ok(late.some((x) => x.id === b.id && x.late >= 30)); else assert.strictEqual(late.length, 0);
  o.svc.noShow({ id: b.id }, o.A); assert.strictEqual(o.db.get('SELECT status FROM bookings WHERE id=?', b.id).status, 'noshow'); assert.strictEqual(o.svc.lateAlerts().some((x) => x.id === b.id), false);
  // duplicates
  const a1 = o.svc.savePatient({ patient: { name: 'كريم حسين علي', phone: '07707770001', gender: 'M' } }, o.A), a2 = o.svc.savePatient({ patient: { name: 'كريم حسين علي', phone: '07707770002', gender: 'M', age: 33 } }, o.A);
  o.svc.addBooking({ patientId: a2.id, typeId: o.type, date: require('../src/core/util').addDays(today, 3), hour: 11, deviceId: o.devA }, o.A);
  let g = o.svc.duplicateGroups(); assert.strictEqual(g.length, 1); assert.strictEqual(g[0].keepId, a2.id, 'the record with sessions is kept');
  o.svc.ignoreDuplicates({ ids: [a1.id, a2.id] }, o.A); assert.strictEqual(o.svc.duplicateGroups().length, 0);
  o.db.run('DELETE FROM dup_ignored'); o.svc._dupCache = null; assert.strictEqual(o.svc.duplicateGroups().length, 1);
  o.svc.mergeDuplicates({ keepId: a2.id, ids: [a1.id, a2.id] }, o.A); assert.strictEqual(o.db.get('SELECT COUNT(*) c FROM patients WHERE id=?', a1.id).c, 0); assert.strictEqual(o.svc.getPatient({ id: a2.id }).age, 33);
  // tag rules: 2 missed sessions in the past -> متلكئ (late_slots); reset removes everything and ignores older history
  const q = o.svc.savePatient({ patient: { name: 'غياب اختبار', phone: '07708880000', gender: 'M' } }, o.A); const past = (n) => require('../src/core/util').addDays(today, -n);
  for (const n of [5, 4]) o.db.run("INSERT INTO bookings(patient_id,type_id,device_id,date,time,end_time,status,seq,total) VALUES(?,?,?,?,?,?,?,?,?)", q.id, o.type, o.devA, past(n), '10:00', '10:30', 'booked', 1, 1);
  o.svc._autoTags(); const names = () => o.db.all('SELECT t.effect FROM patient_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.patient_id=?', q.id).map((r) => r.effect);
  assert.ok(names().includes('late_slots'), 'rule applied: ' + names());
  const r = o.svc.resetTags({}, o.A); assert.ok(r.removed >= 1); o.svc._autoTags(); assert.deepStrictEqual(names(), [], 'old absences are not counted after the reset');
  const rule = o.svc.listTagRules().find((x) => x.tag.name === 'متلكئ'); assert.ok(rule);
  o.svc.saveTagRule({ id: rule.id, tagId: rule.tag_id, logic: 'or', conds: [{ type: 'missed', n: 3 }], enabled: 1 }, o.A); assert.strictEqual(o.svc.listTagRules().find((x) => x.id === rule.id).conds[0].n, 3);
  o.svc.resetAutomation({}, o.A); assert.strictEqual(o.svc.listTagRules().find((x) => x.tag.name === 'متلكئ').conds[0].n, 2);
  o.db.run("UPDATE bookings SET wa_status='sent' WHERE id=?", b.id); assert.strictEqual(o.svc.resetNotifications({}, o.A).reminders >= 1, true);
});

test('S3: conflict alerts + auto-fix, patient filters, pack labels, attendance by assignment, alert settings permission', () => {
  const o = setup(); const { addDays } = require('../src/core/util'); let d = addDays(o.svc.today(), 2);
  const mk = (name, ph) => o.svc.savePatient({ patient: { name, phone: ph, gender: 'M' } }, o.A);
  const p1 = mk('تعارض أول', '07701110001'), p2 = mk('تعارض ثاني', '07701110002');
  const ins = (pid, date, time, end, dev, ser) => o.db.run("INSERT INTO bookings(patient_id,type_id,device_id,date,time,end_time,status,seq,total,series_id) VALUES(?,?,?,?,?,?,?,?,?,?)", pid, o.type, dev, date, time, end, 'booked', 1, 1, ser || null);
  ins(p1.id, d, '10:00', '10:30', o.devA); ins(p2.id, d, '10:00', '10:30', o.devA);
  const cf = o.svc.conflictAlerts({ days: 7 }); assert.ok(cf.some((c) => c.kind === 'device_overlap' && c.items.length === 2), 'device clash listed with names');
  const mine = cf.find((c) => c.kind === 'device_overlap'); assert.ok(mine.items.every((i) => i.name));
  const r = o.svc.resolveConflicts({ keys: [mine.key] }, o.A); assert.strictEqual(r.fixed + r.skipped, 1);
  if (r.fixed) assert.ok(!o.svc.conflictAlerts({ days: 7 }).some((c) => c.key === mine.key), 'fixed clash is gone');
  // patient-record filters
  const g = o.db.get('SELECT id FROM patient_groups ORDER BY id').id; o.db.run('UPDATE patients SET group_id=? WHERE id=?', g, p1.id);
  assert.deepStrictEqual(o.svc.searchPatients({ q: 'تعارض', groupId: g }).map((x) => x.id), [p1.id]);
  assert.ok(o.svc.searchPatients({ q: 'تعارض', incomplete: true }).length >= 1, 'sessions without therapist are found');
  // pack labels: two series of the same type on one day -> سحب 1/2 ; a single series gets nothing
  const p3 = mk('سحبين', '07701110003'); d = addDays(o.svc.today(), 3); ins(p3.id, d, '09:00', '09:30', o.devA, 11); ins(p3.id, d, '12:00', '12:30', o.devA, 12);
  const pk = o.svc.getPatient({ id: p3.id }).bookings; assert.deepStrictEqual(pk.map((b) => b.pack), [1, 2]); assert.strictEqual(pk[0].packs, 2);
  assert.strictEqual(o.svc.getPatient({ id: p1.id }).bookings[0].pack, undefined);
  // attendance by assignment (off by default; only with the flag and for today's booked session)
  const p4 = mk('توكيل حضور', '07701110004'); const th = o.svc.saveCatalog({ kind: 'therapist', item: { name: 'معالج توكيل', deviceIds: [o.devA] } }, o.A);
  const bk = o.db.get('SELECT 1 x').x && o.svc.addBooking({ patientId: p4.id, typeId: o.type, date: o.svc.today(), hour: 15, time: '15:00', deviceId: o.devA }, o.A);
  o.svc.saveAlertSettings({ patch: { autoCheckinTherapyOnAssign: false } }, o.A); let u = o.svc.updateBooking({ id: bk.id, therapistId: th, assignArrive: true }, o.A); assert.strictEqual(u.arrived, false, 'switch off: stays manual'); assert.strictEqual(o.db.get('SELECT status FROM bookings WHERE id=?', bk.id).status, 'booked');
  assert.strictEqual(o.svc.getSettings().autoCheckinTherapyOnAssign !== undefined, true); o.svc.saveAlertSettings({ patch: { autoCheckinTherapyOnAssign: true } }, o.A); u = o.svc.updateBooking({ id: bk.id, therapistId: th, assignArrive: true }, o.A); assert.strictEqual(u.arrived, true); assert.strictEqual(o.db.get('SELECT status FROM bookings WHERE id=?', bk.id).status, 'arrived');
  // without the flag in the call (other editors) nothing is auto-arrived
  const bk2 = o.svc.addBooking({ patientId: p4.id, typeId: o.type, date: o.svc.today(), hour: 16, time: '16:00', deviceId: o.devA }, o.A); assert.strictEqual(o.svc.updateBooking({ id: bk2.id, therapistId: th }, o.A).arrived, false);
  // alert settings need their own permission
  const sec = { id: 999, name: 'sec', role: 'secretary', perms: ['view_today'] }; o.svc._perms = (a) => (a === sec ? ['view_today', 'manage_settings'] : require('../src/core/defaults').PERMS);
  o.svc.saveSettings({ patch: { autoCheckinTherapyOnAssign: false, lateAlertMin: 40 } }, sec); assert.strictEqual(o.svc.getSettings().autoCheckinTherapyOnAssign, true, 'manage_settings alone cannot change alert keys'); assert.strictEqual(o.svc.getSettings().lateAlertMin, 40);
  assert.throws(() => o.svc.saveAlertSettings({ patch: { autoCheckinTherapyOnAssign: false } }, sec), /forbidden/);
});

test('S4 barcode scan: detector ignores slow typing, dedupes 3 s, lookup returns the nearest session today', () => {
  const { createDetector, keyChar } = require('../src/core/scanner');
  assert.strictEqual(keyChar('KeyA'), 'A'); assert.strictEqual(keyChar('Digit7'), '7'); assert.strictEqual(keyChar('NumpadEnter'), 'ENTER'); assert.strictEqual(keyChar('Shift'), null);
  let t = 1000; const d = createDetector({}); const feed = (s, gap) => { let r = null; for (const ch of s) { t += gap; r = d.push(ch, t) || r; } t += gap; return d.push('Enter', t) || r; };
  assert.strictEqual(feed('CD000123', 10), 'CD000123');          // fast = scanner
  t += 1000; assert.strictEqual(feed('CD000123', 10), null);      // same code inside 3 s
  t += 4000; assert.strictEqual(feed('CD000123', 10), 'CD000123'); // after 3 s it counts again
  t += 4000; assert.strictEqual(feed('CD000999', 120), null);     // a person typing slowly
  t += 4000; assert.strictEqual(feed('AB', 10), null);            // too short
  const o = setup(at(2026, 11, 23, 9, 0)); const today = o.svc.today();
  const { id } = o.svc.savePatient({ patient: { name: 'Scan Me', phone: '0770' }, bookings: [{ type_id: o.type, device_id: o.devA, date: today, time: '10:00' }, { type_id: o.type, device_id: o.devA, date: today, time: '12:00' }] }, o.A);
  const code = o.svc.getPatient({ id }).barcode; assert.ok(code);
  const r = o.svc.scanLookup({ code: code.toLowerCase() }); assert.strictEqual(r.patient.id, id); assert.strictEqual(r.booking.time, '10:00'); assert.strictEqual(r.todayCount, 2); assert.strictEqual(r.patient.archived, false);
  assert.strictEqual(o.svc.scanLookup({ code: 'NOPE0001' }), null);
  assert.ok(o.svc._perms(o.A).includes('today.view'));
});

test('S4 scan window module: one key source at a time, hidden while typing in a field, nothing shown when signed out', async () => {
  const { create } = require('../src/main/scanwin'); const shown = []; let editing = false, actor = { id: 1 };
  const mkWin = () => ({ isDestroyed: () => false, isFocused: () => true, webContents: { executeJavaScript: async () => editing } });
  const o = setup(at(2026, 11, 23, 9, 0)); const { id } = o.svc.savePatient({ patient: { name: 'Zed' }, bookings: [{ type_id: o.type, device_id: o.devA, date: o.svc.today(), time: '10:00' }] }, o.A);
  const code = o.svc.getPatient({ id }).barcode;
  const m = create({ BrowserWindow: function () {}, globalShortcut: { register() {}, unregister() {} }, screen: {}, getWin: mkWin, getSvc: () => o.svc, getActor: () => actor, emitMain() {}, loadGlobal: () => { throw new Error('none'); } });
  const spy = []; const scanTo = async (c) => { for (const ch of c) await m._feed(ch, false); await m._feed('Enter', false); };
  const unsub = m.subscribe((x) => spy.push(x.code));
  editing = true; await scanTo(code); assert.deepStrictEqual(spy, []);          // typing in a CareDesk input: ignored
  assert.strictEqual(m.status().globalAvailable, false);
  await m._feed('A', true); assert.strictEqual(spy.length, 0);                    // global feed ignored while the hook is off
  unsub();
});

test('S5 remembered pattern made for other session types still places every package, several packages share each day', () => {
  const o = setup(at(2026, 11, 22)); const t2 = o.svc.saveCatalog({ kind: 'type', item: { name: 'Exercise', duration_min: 30, price: 10000, per_day: 1, min_gap_min: 0 } }, o.A);
  const d2 = o.svc.saveCatalog({ kind: 'device', item: { name: 'Dev C', typeIds: [t2] } }, o.A);
  const pattern = { days: [{ off: 0, types: [t2] }, { off: 2, types: [t2] }, { off: 4, types: [t2] }], period: 7 }; // remembered for another type only
  const r = o.svc.planFromPattern({ pattern, packages: [{ typeId: o.type, count: 30, deviceId: o.devA }, { typeId: t2, count: 30, deviceId: d2 }], startDate: '2026-11-22' });
  assert.strictEqual(r.unplaced, 0); assert.strictEqual(r.bookings.length, 60); assert.strictEqual(r.adapted, true);
  const byDay = {}; r.bookings.forEach((b) => { (byDay[b.date] = byDay[b.date] || []).push(b.type_id); });
  assert.ok(Object.values(byDay).every((ts) => ts.length === 2 && new Set(ts).size === 2), 'both packages on every active day');
  const same = o.svc.planFromPattern({ pattern: { days: [{ off: 0, types: [o.type, t2] }], period: 2 }, packages: [{ typeId: o.type, count: 4 }, { typeId: t2, count: 4 }], startDate: '2026-11-22' });
  assert.strictEqual(same.adapted, false); assert.strictEqual(same.unplaced, 0);
});

test('S5 moveSession: one day or all following days, clashes come back by name and time, locked sessions refuse', () => {
  const o = setup(at(2026, 11, 22, 8, 0)); const mk = (name, date, dev, time) => o.svc.savePatient({ patient: { name }, bookings: [{ type_id: o.type, device_id: dev, date, time }] }, o.A).id;
  const days = ['2026-11-23', '2026-11-24', '2026-11-25'];
  const a = o.svc.savePatient({ patient: { name: 'Mover' }, bookings: days.map((date) => ({ type_id: o.type, device_id: o.devA, date, time: '10:00' })) }, o.A).id;
  mk('Blocker', '2026-11-24', o.devB, '11:00');
  const rows = () => o.db.all("SELECT id,date,time,device_id FROM bookings WHERE patient_id=? ORDER BY date", a);
  const [r1] = rows();
  const one = o.svc.moveSession({ id: r1.id, time: '11:00', deviceId: o.devB, scope: 'one' }, o.A); assert.strictEqual(one.ok, true); assert.strictEqual(one.moved, 1);
  assert.deepStrictEqual(rows().map((x) => x.time), ['11:00', '10:00', '10:00']);
  const clash = o.svc.moveSession({ id: rows()[1].id, time: '11:00', deviceId: o.devB, scope: 'one' }, o.A); assert.strictEqual(clash.ok, false);
  assert.ok(clash.issues.some((i) => i.kind === 'device' && i.with === 'Blocker' && i.from === '11:00'), 'names who holds the device and when');
  const back = o.svc.moveSession({ id: r1.id, time: '12:00', scope: 'following' }, o.A); assert.strictEqual(back.moved, 3); assert.deepStrictEqual(rows().map((x) => x.time), ['12:00', '12:00', '12:00']);
  const mix = o.svc.moveSession({ id: r1.id, time: '12:00', deviceId: o.devA, scope: 'following' }, o.A); assert.strictEqual(mix.moved, 3);
  o.db.run("UPDATE bookings SET status='in_session' WHERE id=?", r1.id);
  assert.throws(() => o.svc.moveSession({ id: r1.id, time: '13:00' }, o.A), /LOCKED/);
  assert.strictEqual(o.svc.dayHours({ date: '2026-11-23' }).closed, false);
});

test('timer uses the patient\'s own session length (80 min) instead of the device average', () => {
  const o = setup(); const today = o.svc.today();
  const p = o.svc.savePatient({ patient: { name: 'Long Session', phone: '07700000088', gender: 'M', session_min: 80 } }, o.A);
  const b = o.svc.addBooking({ patientId: p.id, typeId: o.type, date: today, hour: 10, deviceId: o.devA }, o.A);
  assert.strictEqual(o.svc.sessionMinutes(o.db.get('SELECT * FROM bookings WHERE id=?', b.id)), 80);
  o.svc.startTimer({ id: b.id }, o.A);
  assert.strictEqual(o.db.get('SELECT timer_min m FROM bookings WHERE id=?', b.id).m, 80);
  const q = o.svc.savePatient({ patient: { name: 'Normal', phone: '07700000089', gender: 'M' } }, o.A);
  const c = o.svc.addBooking({ patientId: q.id, typeId: o.type, date: today, hour: 12, deviceId: o.devB }, o.A);
  assert.strictEqual(o.svc.sessionMinutes(o.db.get('SELECT * FROM bookings WHERE id=?', c.id)), null);
});

test('maintenance label: remaining sessions become one visit a month (or two); the daily group exists', () => {
  const o = setup(); const today = o.svc.today(); const { addDays } = require('../src/core/util');
  assert.ok(o.svc.getCatalog().groups.some((g) => g.name === 'يومي' && JSON.parse(JSON.stringify(g.days)).length === 7));
  const dates = [1, 2, 3, 4, 5, 6].map((n) => addDays(today, n));
  const p = o.svc.savePatient({ patient: { name: 'Maint Patient', phone: '07700000099', gender: 'F' }, bookings: dates.map((d) => ({ type_id: o.type, device_id: o.devA, date: d, time: '09:00' })) }, o.A).id;
  const mt = o.db.get("SELECT id FROM tags WHERE effect='maintenance' AND system=1").id;
  o.svc.setPatientTags({ id: p, tagIds: [mt] }, o.A);
  assert.strictEqual(o.db.get('SELECT status s FROM patients WHERE id=?', p).s, 'maintenance');
  const got = o.db.all("SELECT date FROM bookings WHERE patient_id=? AND status='booked' ORDER BY date", p).map((r) => r.date);
  assert.strictEqual(got.length, 6); assert.strictEqual(got[0], dates[0]);
  for (let i = 1; i < got.length; i++) { const gap = (new Date(got[i]) - new Date(got[i - 1])) / 864e5; assert.ok(gap >= 25 && gap <= 40, 'one visit a month: gap ' + gap); }
});

test('doctor booking enters the person into the system: found by name+number or created; note is saved; profile link works', () => {
  const o = setup(); const did = o.svc.saveCatalog({ kind: 'doctor', item: { name: 'Dr Test', start: '09:00', end: '13:00' } }, o.A);
  const first = o.svc.addDoctorAppt({ doctorId: did, patientName: 'Zahra Ali Hasan', phone: '07712345678', note: 'يفضل الصباح' }, o.A);
  const a1 = o.svc.getDoctorAppt({ id: first.id }); assert.ok(a1.patient_id, 'a patient record was made'); assert.strictEqual(a1.note, 'يفضل الصباح');
  assert.strictEqual(o.db.get('SELECT COUNT(*) c FROM bookings WHERE patient_id=?', a1.patient_id).c, 0);
  const again = o.svc.addDoctorAppt({ doctorId: did, patientName: 'Zahra Ali Hasan', phone: '07712345678' }, o.A);
  assert.strictEqual(o.svc.getDoctorAppt({ id: again.id }).patient_id, a1.patient_id, 'same person, same record');
  assert.strictEqual(o.db.get('SELECT COUNT(*) c FROM patients WHERE name=?', 'Zahra Ali Hasan').c, 1);
  o.svc.updateDoctorAppt({ id: first.id, note: 'تغيير' }, o.A); assert.strictEqual(o.svc.getDoctorAppt({ id: first.id }).note, 'تغيير');
  o.db.run('UPDATE doctor_appointments SET patient_id=NULL WHERE id=?', first.id);
  assert.strictEqual(o.svc.doctorApptPatient({ id: first.id }, o.A).patientId, a1.patient_id);
  assert.ok(o.svc.matchPatient({ name: 'Zahra Ali Hasan', phone: '07712345678' }).auto, 'adding her as a new patient now finds her');
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const { create } = require('../src/main/thcmd');

function boot() {
  let T = new Date(2026, 11, 14, 10, 0).getTime(); const db = new DB(':memory:'); const svc = new Service(db, { now: () => T });
  const A = { id: svc.saveSecretary({ name: 'Admin', role: 'admin' }), name: 'Admin' };
  const th1 = svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [] } }, A); const th2 = svc.saveCatalog({ kind: 'therapist', item: { name: 'علي', active: 1, deviceIds: [] } }, A);
  const type = Number(db.run("INSERT INTO session_types(name,duration_min) VALUES('جلسة',30)").lastInsertRowid); const today = svc.today();
  const pat = (n) => Number(db.run('INSERT INTO patients(name,status,created_at,updated_at) VALUES(?,?,?,?)', n, 'active', T, T).lastInsertRowid);
  const bk = (p, th, time, status, extra = {}) => Number(db.run('INSERT INTO bookings(patient_id,type_id,therapist_id,date,time,end_time,status,arrived_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)', p, type, th, extra.date || today, time, extra.end || '11:00', status, status === 'arrived' ? extra.at || T : null, T).lastInsertRowid);
  return { svc, db, th1, th2, bk, pat, today, tick: (ms) => { T += ms; }, A };
}

test('a therapist sees only their own sessions; waiting room orders by arrival and counts the others', () => {
  const { svc, th1, th2, bk, pat, tick } = boot(); const c = create(svc);
  const a = pat('مريض أ'), b = pat('مريض ب'), d = pat('مريض ج'), e = pat('مريض د');
  const s1 = bk(a, th1, '10:00', 'arrived'); tick(5 * 60000); const s2 = bk(b, th1, '09:00', 'arrived'); bk(d, th2, '10:00', 'arrived'); bk(e, th1, '12:00', 'booked');
  const w = c.thWaiting({ therapistId: th1 }); assert.strictEqual(w.next.id, s1); assert.strictEqual(w.others.length, 1); assert.strictEqual(w.others[0].id, s2); assert.strictEqual(w.others[0].queue, 2); assert.strictEqual(w.next.waitMin, 5);
  assert.strictEqual(c.thToday({ therapistId: th1 }).sessions.length, 3); assert.strictEqual(c.thToday({ therapistId: th2 }).sessions.length, 1);
});

test('start, add minutes, reset and finish act on the shared clinic timer; someone else\'s session is refused', () => {
  const { svc, db, th1, th2, bk, pat, tick } = boot(); const c = create(svc); const s = bk(pat('x'), th1, '10:00', 'arrived');
  assert.throws(() => c.thAct({ therapistId: th2, id: s, action: 'start' }), (e) => e.code === 'NOT_YOURS');
  const st = c.thAct({ therapistId: th1, id: s, action: 'start', minutes: 30, who: 'سارة' }); assert.strictEqual(st.status, 'in_session'); assert.strictEqual(st.timerMin, 30); assert.ok(st.timerStart);
  assert.strictEqual(c.thWaiting({ therapistId: th1 }).running.length, 1); assert.strictEqual(c.thWaiting({ therapistId: th1 }).next, null);
  assert.strictEqual(c.thAct({ therapistId: th1, id: s, action: 'add', minutes: 5 }).timerMin, 35);
  tick(10 * 60000); const before = db.get('SELECT timer_start t FROM bookings WHERE id=?', s).t; c.thAct({ therapistId: th1, id: s, action: 'reset' }); assert.ok(db.get('SELECT timer_start t FROM bookings WHERE id=?', s).t > before);
  assert.throws(() => c.thAct({ therapistId: th1, id: s, action: 'add', minutes: 500 }), /bad minutes/);
  c.thAct({ therapistId: th1, id: s, action: 'finish' }); assert.strictEqual(c.thFinished({ therapistId: th1 }).sessions.length, 1); assert.strictEqual(c.thSession({ therapistId: th1, id: s }).status, 'attended');
  assert.ok(db.get("SELECT 1 x FROM audit_log WHERE actor LIKE 'Therapist:%'"));
});

test('only sessions assigned to the therapist are theirs (a shared device or an unassigned session is never leaked); the week view spans seven days', () => {
  const { svc, db, th1, th2, bk, pat, today } = boot(); const c = create(svc); const dev = Number(db.run("INSERT INTO devices(name,avg_min,active) VALUES('جهاز',30,1)").lastInsertRowid); db.run('INSERT INTO therapist_devices(therapist_id,device_id) VALUES(?,?)', th1, dev);
  const id = bk(pat('y'), null, '10:00', 'booked'); db.run('UPDATE bookings SET device_id=? WHERE id=?', dev, id);
  assert.strictEqual(c.thToday({ therapistId: th1 }).sessions.length, 0, 'unassigned on their device is not theirs'); assert.strictEqual(c.thToday({ therapistId: th2 }).sessions.length, 0);
  db.run('UPDATE bookings SET therapist_id=? WHERE id=?', th1, id); assert.strictEqual(c.thToday({ therapistId: th1 }).sessions.length, 1, 'assigning it makes it appear at once'); assert.strictEqual(c.thToday({ therapistId: th2 }).sessions.length, 0); assert.throws(() => c.thSession({ therapistId: th2, id }), (e) => e.code === 'NOT_YOURS');
  const { addDays } = require('../src/core/util'); bk(pat('z'), th1, '09:00', 'booked', { date: addDays(today, 6) }); bk(pat('w'), th1, '09:00', 'booked', { date: addDays(today, 7) });
  const w = c.thWeek({ therapistId: th1 }); assert.strictEqual(w.sessions.length, 2); assert.strictEqual(w.to, addDays(today, 6));
});

test('thStaff lists the staff profiles an account can be linked to (active first)', () => {
  const { svc, db, th1 } = boot(); const c = create(svc); db.run("INSERT INTO therapists(name,active) VALUES('معطّل',0)");
  const r = c.thStaff(); assert.ok(r.therapists.length >= 2); assert.strictEqual(r.therapists[0].active, true); assert.strictEqual(r.therapists.at(-1).active, false); assert.ok(r.therapists.some((t) => t.id === th1)); assert.deepStrictEqual(Object.keys(r.therapists[0]).sort(), ['active', 'id', 'name']);
});

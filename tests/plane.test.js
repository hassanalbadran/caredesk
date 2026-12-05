'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const { Plane } = require('../src/core/plane');

function boot() {
  let T = new Date(2026, 11, 7, 9, 0).getTime(); // Monday
  const db = new DB(':memory:'); const svc = new Service(db, { now: () => T }); const A = { id: svc.saveSecretary({ name: 'Admin', role: 'god' }), name: 'Admin' };
  const calls = []; let n = 0;
  const f = async (url, o) => { calls.push({ url, method: o.method, body: o.body ? JSON.parse(o.body) : null, key: o.headers['X-API-Key'] }); n++; return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'item' + n }) }; };
  const plane = new Plane(svc, { fetch: f, sleep: async () => {}, perMin: 6000 }); svc.onEvent = (a, e, i, d) => plane.onEvent(a, e, i, d);
  const cat = svc.getCatalog(); const ty = svc.saveCatalog({ kind: 'type', item: { name: 'ليزر', duration_min: 30 } }, A);
  const t1 = svc.saveCatalog({ kind: 'therapist', item: { name: 'أحمد', days: [1, 2], start: '09:00', end: '13:00', active: 1, deviceIds: [] } }, A);
  const t2 = svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', days: [1], start: '09:00', end: '13:00', active: 1, deviceIds: [] } }, A);
  const dayRows = (d) => db.all('SELECT * FROM bookings WHERE date=?', d);
  const pid = db.run("INSERT INTO patients(name,phone) VALUES('علي','07700000000')").lastInsertRowid; const pid2 = db.run("INSERT INTO patients(name) VALUES('منى')").lastInsertRowid;
  const mk = (p, th, time, end) => db.run("INSERT INTO bookings(patient_id,type_id,therapist_id,date,time,end_time,seq,total,status) VALUES(?,?,?,?,?,?,1,1,'booked')", p, ty, th, '2026-12-07', time, end).lastInsertRowid;
  return { db, svc, A, plane, calls, t1, t2, ty, pid, pid2, mk, adv: (m) => { T += m * 60000; }, dayRows };
}
const cfg = (o) => o.plane.saveCfg({ enabled: true, workspace: 'ws', projectId: 'pr', apiKey: 'K', states: { waiting: 'sw', arrived: 'sa', inSession: 'si', done: 'sd' }, users: { [o.t1]: 'u-ahmad' } });

test('morning creates unassigned Arabic items; arrival assigns + state; timer/finish update state', async () => {
  const o = boot(); cfg(o); const b = o.mk(o.pid, o.t1, '09:30', '10:00');
  const r = await o.plane.morning('2026-12-07'); assert.strictEqual(r.created, 1);
  assert.ok(o.calls[0].url.endsWith('/api/v1/workspaces/ws/projects/pr/work-items/')); assert.strictEqual(o.calls[0].key, 'K');
  assert.match(o.calls[0].body.name, /علي — 09:30/); assert.ok(!o.calls[0].body.assignees); assert.strictEqual(o.calls[0].body.state, 'sw');
  assert.strictEqual((await o.plane.morning('2026-12-07')).skipped, 1); // idempotent
  o.svc.markArrived({ id: b }, o.A); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  const pa = o.calls.find((c) => c.method === 'PATCH' && c.body.state === 'sa'); assert.deepStrictEqual(pa.body, { state: 'sa', assignees: ['u-ahmad'] });
  o.svc.startTimer({ id: b }, o.A); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  assert.ok(o.calls.some((c) => c.method === 'PATCH' && c.body.state === 'si'));
});
test('webhook starts the timer once and dedupes event ids', async () => {
  const o = boot(); cfg(o); const b = o.mk(o.pid, o.t1, '09:30', '10:00'); await o.plane.morning('2026-12-07'); const item = o.db.get('SELECT item_id FROM plane_items').item_id;
  o.svc.markArrived({ id: b }, o.A);
  const ev = { event_id: 'e1', data: { id: item, state: { id: 'si' } } };
  assert.strictEqual(o.plane.webhook(ev).action, 'start'); assert.strictEqual(o.db.get('SELECT status FROM bookings WHERE id=?', b).status, 'in_session');
  assert.ok(o.plane.webhook(ev).duplicate);
  assert.strictEqual(o.plane.webhook({ event_id: 'e2', data: { id: item, state: 'sd' } }).action, 'finish'); assert.strictEqual(o.db.get('SELECT status FROM bookings WHERE id=?', b).status, 'attended');
});
test('therapist day off alert + reassignment; free slots', () => {
  const o = boot(); cfg(o); const a = o.mk(o.pid, o.t2, '10:00', '10:30'); const b = o.mk(o.pid2, o.t2, '11:00', '11:30'); // Monday: both work -> use Tuesday check via dow
  assert.deepStrictEqual(o.plane.offToday('2026-12-07'), []);
  o.db.run('UPDATE bookings SET date=? WHERE id IN (?,?)', '2026-12-08', a, b); const off = o.plane.offToday('2026-12-08'); assert.strictEqual(off.length, 1); assert.strictEqual(off[0].name, 'سارة');
  o.plane.dayOffCheck('2026-12-08'); assert.ok(o.db.get("SELECT 1 x FROM notifications WHERE kind='therapist_off'"));
  const fs = o.plane.freeSlots('2026-12-08'); assert.strictEqual(fs.length, 1); assert.strictEqual(fs[0].name, 'أحمد'); assert.deepStrictEqual(fs[0].gaps, [{ start: '09:00', end: '13:00' }]);
  const opts = o.plane.reassignOptions('2026-12-08', o.t2); assert.strictEqual(opts.length, 2); assert.ok(opts[0].options.some((x) => x.id === o.t1));
  const r = o.plane.reassign({ ids: [a, b], toTherapistId: o.t1 }, o.A); assert.strictEqual(r.moved.length, 2); assert.strictEqual(o.db.get('SELECT therapist_id t FROM bookings WHERE id=?', a).t, o.t1);
});
test('late alerts are logged once, permanently; snapshots keep the day as it was', () => {
  const o = boot(); cfg(o); const b = o.mk(o.pid, o.t1, '09:00', '09:30'); o.plane.snapshot('2026-12-07', 'morning');
  assert.strictEqual(o.plane.lateScan().length, 0); o.adv(15); assert.strictEqual(o.plane.lateScan().length, 1); assert.strictEqual(o.plane.lateScan().length, 0);
  assert.strictEqual(o.plane.lateLog('2026-12-07')[0].kind, 'patient_late'); assert.ok(o.db.get("SELECT 1 x FROM notifications WHERE kind='late_alert'"));
  o.svc.markArrived({ id: b }, o.A); o.adv(12); assert.strictEqual(o.plane.lateScan()[0].kind, 'waiting_long');
  o.svc.updateBooking({ id: b, time: '10:00' }, o.A); const s = o.plane.snapshots('2026-12-07'); assert.ok(s.length >= 2);
  assert.strictEqual(o.plane.snapshotGet(s[0].id).data.rows[0].time, '09:00'); assert.strictEqual(o.plane.snapshotGet(s[s.length - 1].id).data.rows[0].time, '10:00');
  assert.strictEqual(o.plane.summary('2026-12-07').late.length, 2);
});

function fakePlane() { // tiny in-memory Plane: just enough REST to exercise the one-click setup
  const db = { projects: [], states: [], webhooks: [], projMembers: [] }; const members = [{ id: 'u1', display_name: 'أحمد', email: 'a@x.com' }, { id: 'u2', display_name: 'Sara Ali', email: 's@x.com' }, { id: 'u9', display_name: 'سكرتيرة', email: 'sec@x.com' }]; let n = 0; const log = [];
  const f = async (url, o) => {
    const p = new URL(url).pathname.replace('/api/v1/workspaces/ws/', ''); const body = o.body ? JSON.parse(o.body) : null; log.push(o.method + ' ' + p); const ok = (j) => ({ ok: true, status: 200, text: async () => JSON.stringify(j), headers: { get: () => null } });
    if (p === 'projects/') return o.method === 'GET' ? ok({ results: db.projects }) : (db.projects.push({ id: 'P1', ...body }), ok(db.projects.at(-1)));
    if (p === 'members/') return ok(members.map((m) => ({ member: m })));
    if (p === 'webhooks/') return o.method === 'GET' ? ok({ results: db.webhooks }) : (db.webhooks.push({ id: 'w' + ++n, ...body, secret_key: 'plane_wh_secret_1' }), ok(db.webhooks.at(-1)));
    if (p === 'projects/P1/states/') return o.method === 'GET' ? ok({ results: db.states }) : (db.states.push({ id: 's' + ++n, ...body }), ok(db.states.at(-1)));
    if (p === 'projects/P1/members/') return o.method === 'GET' ? ok(db.projMembers.map((id) => ({ member: id }))) : (db.projMembers.push(body.member_id), ok({}));
    return { ok: false, status: 404, text: async () => '{}', headers: { get: () => null } };
  };
  return { f, db, log };
}
test('one-click setup creates project, 4 ordered states, matches therapists by name, creates webhook; second run changes nothing', async () => {
  const o = boot(); const fp = fakePlane(); const plane = new Plane(o.svc, { fetch: fp.f, sleep: async () => {}, perMin: 6000 }); plane.saveCfg({ workspace: 'ws', apiKey: 'K' });
  const r = await plane.setup({ hubUrl: 'https://hub.x', center: 'babil' }); assert.ok(r.ok, JSON.stringify(r.steps));
  const c = plane.cfg(); assert.strictEqual(c.projectId, 'P1'); assert.deepStrictEqual(fp.db.states.map((x) => [x.name, x.group]), [['بانتظار الحضور', 'backlog'], ['وصل المريض', 'unstarted'], ['قيد الجلسة', 'started'], ['مكتملة', 'completed']]);
  assert.ok(c.states.waiting && c.states.done); assert.strictEqual(c.users[o.t1], 'u1'); assert.ok(!c.users[o.t2] || c.users[o.t2] === 'u2'); // "سارة" vs "Sara Ali": no Latin/Arabic guess; left for manual
  assert.strictEqual(fp.db.webhooks[0].url, 'https://hub.x/plane/babil'); assert.strictEqual(c.webhookSecret, 'plane_wh_secret_1'); assert.ok(fp.db.projMembers.includes('u1'));
  const before = fp.log.filter((x) => x.startsWith('POST')).length; const r2 = await plane.setup({ hubUrl: 'https://hub.x', center: 'babil' }); assert.ok(r2.ok); assert.strictEqual(fp.log.filter((x) => x.startsWith('POST')).length, before);
});
test('setup reports a failing step but still finishes the others', async () => {
  const o = boot(); const fp = fakePlane(); const plane = new Plane(o.svc, { fetch: fp.f, sleep: async () => {}, perMin: 6000 }); plane.saveCfg({ workspace: 'ws', apiKey: 'K' });
  const r = await plane.setup({}); assert.strictEqual(r.ok, false); assert.strictEqual(r.steps.find((x) => x.name === 'Webhook').ok, false); assert.ok(r.steps.find((x) => x.name === 'الحالات الأربع').ok);
});
test('request budget: bulk stays under 60% of the minute, live requests jump the queue, 429 waits and retries', async () => {
  const o = boot(); let T = 0; const sent = []; let first429 = true;
  const f = async (url, op) => { sent.push({ t: T, m: op.method }); if (op.method === 'PATCH' && first429) { first429 = false; return { ok: false, status: 429, text: async () => '{}', headers: { get: () => '5' } }; } return { ok: true, status: 200, text: async () => '{"id":"i"}', headers: { get: () => null } }; };
  const plane = new Plane(o.svc, { fetch: f, now: () => T, sleep: async (ms) => { T += ms; }, perMin: 60 }); plane.saveCfg({ workspace: 'ws', projectId: 'P', apiKey: 'K', enabled: true });
  const bulk = Array.from({ length: 100 }, () => plane.req('POST', 'work-items/', {}, 'low')); const live = plane.req('PATCH', 'work-items/x/', {}, 'high'); await Promise.all([...bulk, live]);
  assert.ok(sent.filter((x) => x.m === 'PATCH').length === 2); assert.strictEqual(sent[0].m, 'PATCH'); // live request went first, 429 retried once
  for (let i = 0; i < sent.length; i++) { const w = sent.filter((x) => x.t >= sent[i].t && x.t < sent[i].t + 60000).length; assert.ok(w <= 60, 'window ' + w); }
  const lows = sent.filter((x) => x.m === 'POST'); for (let i = 0; i < lows.length; i++) { const w = lows.filter((x) => x.t >= lows[i].t && x.t < lows[i].t + 60000).length; assert.ok(w <= 36, 'bulk window ' + w); }
});

test('two Plane accounts (morning / evening shift): each therapist goes to his own account, own key, own webhook secret; day + week lists per therapist', async () => {
  const { Planes } = require('../src/core/planes'); const o = boot(); const calls = []; let n = 0;
  const f = async (url, op) => { calls.push({ url, method: op.method, body: op.body ? JSON.parse(op.body) : null, key: op.headers['X-API-Key'] }); const my = ++n; return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'w' + my }), headers: { get: () => null } }; };
  const P = new Planes(o.svc, { fetch: f, sleep: async () => {}, perMin: 6000 });
  P.main().saveCfg({ enabled: true, workspace: 'wsA', projectId: 'prA', apiKey: 'KA', webhookSecret: 'secret-A-1234', states: { waiting: 'sw', arrived: 'sa', inSession: 'si', done: 'sd' }, users: { [o.t1]: 'uA' } });
  const id = P.addAccount('الشفت المسائي'); P.get(id).saveCfg({ workspace: 'wsB', projectId: 'prB', apiKey: 'KB', webhookSecret: 'secret-B-1234', states: { waiting: 'bw', arrived: 'ba', inSession: 'bi', done: 'bd' }, users: { [o.t2]: 'uB' }, therapists: [o.t2] });
  assert.strictEqual(P.ownerOf(o.t1), 'main'); assert.strictEqual(P.ownerOf(o.t2), id); assert.deepStrictEqual(P.secrets().sort(), ['secret-A-1234', 'secret-B-1234']);
  o.mk(o.pid, o.t1, '09:30', '10:00'); const b2 = o.mk(o.pid2, o.t2, '10:00', '10:30'); const r = await P.morning('2026-12-07');
  assert.deepStrictEqual([r.created, r.lists], [2, 2]);
  assert.ok(calls.filter((c) => c.url.includes('/wsA/')).every((c) => c.key === 'KA')); assert.ok(calls.filter((c) => c.url.includes('/wsB/')).every((c) => c.key === 'KB'));
  assert.ok(calls.some((c) => c.url.includes('/wsB/') && c.body && /سارة/.test(c.body.name) && /قائمة اليوم/.test(c.body.name) && c.body.assignees[0] === 'uB'));
  assert.ok(!calls.some((c) => c.url.includes('/wsA/') && c.body && /سارة/.test(c.body.name)));
  // arrival in account B updates B's item + refreshes B's list only
  calls.length = 0; o.svc.onEvent = (a, e, i, d) => P.onEvent(a, e, i, d); o.svc.markArrived({ id: b2 }, o.A); await new Promise((r) => setTimeout(r, 20));
  assert.ok(calls.length >= 2 && calls.every((c) => c.url.includes('/wsB/'))); assert.ok(calls.some((c) => c.method === 'PATCH' && c.body.description_html && /حضر/.test(c.body.description_html)));
  // webhook is routed by item id to the owning account (state ids of B)
  const it = o.db.get('SELECT item_id FROM plane_items WHERE booking_id=?', b2).item_id; const wr = P.webhook({ event_id: 'x1', data: { id: it, state: { id: 'bi' } } }); assert.strictEqual(wr.action, 'start', JSON.stringify([wr, o.db.all('SELECT * FROM plane_items'), o.db.get('SELECT status FROM bookings WHERE id=?', b2)]));
  // week list + "everyone, name by name"
  calls.length = 0; const w = await P.sendAll('week', '2026-12-07'); assert.deepStrictEqual(w.sent.sort(), ['أحمد', 'سارة'].sort()); assert.ok(calls.filter((c) => c.method === 'POST').every((c) => /قائمة الأسبوع/.test(c.body.name)));
});

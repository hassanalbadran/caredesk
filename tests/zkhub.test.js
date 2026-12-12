'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const zkhub = require('../src/main/zkhub');
const at = (date, hm) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
const NOW = at('2026-12-10', '12:00');

function rig({ stored = [] } = {}) {
  const db = new DB(':memory:'); const svc = new Service(db, { now: () => NOW }); const A = { id: svc.saveSecretary({ name: 'Admin', role: 'admin' }), name: 'Admin' };
  const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [] } }, A);
  db.saveSettings({ zkDevices: [{ id: 'd1', name: 'Reception', ip: '10.0.0.5', port: 4370 }] });
  const events = []; let cb = null;
  const fake = { connect: async () => fake, disconnect: async () => {}, punches: async () => stored, users: async () => [{ uid: 1, name: 'Sara', bio_id: '12' }], live: async (f) => { cb = f; } };
  const hub = zkhub.create({ db, svc, emit: (ch, p) => events.push([ch, p]), make: () => fake, scan: async () => [{ ip: '10.0.0.5', port: 4370, locked: false }], probe: async (d) => ({ ...d, serial: 'SN1', name: 'K40' }), now: () => NOW, setTimer: () => 0, clearTimer: () => {} });
  return { db, svc, A, th, hub, events, punch: (p) => cb(p) };
}
const wait = () => new Promise((r) => setImmediate(r));

test('enrolment: the first unknown number scanned after "start" is linked to the chosen person, and earlier scans of it are applied', async () => {
  const { svc, A, th, hub, events, punch } = rig();
  svc.bioIngest({ device: 'd1', punches: [{ bio_id: '12', ts: at('2026-12-09', '09:00') }, { bio_id: '12', ts: at('2026-12-09', '15:00') }] }, A); // scanned before it was linked
  await hub.enrollStart({ kind: 'therapist', id: th }); await wait(); assert.strictEqual(hub.status().enroll.name, 'سارة');
  punch({ bio_id: '12', ts: NOW });
  assert.strictEqual(svc.bioOwner('12').staff_id, th); assert.strictEqual(hub.status().enroll, null);
  const done = events.find((e) => e[0] === 'zk:enrolled')[1]; assert.strictEqual(done.bio_id, '12'); assert.strictEqual(svc.db.all('SELECT * FROM staff_attendance WHERE staff_id=?', th).length, 1);
});
test('enrolment never steals a number that already belongs to someone else', async () => {
  const { svc, A, th, hub, events, punch } = rig(); const other = svc.saveCatalog({ kind: 'therapist', item: { name: 'علي', active: 1, deviceIds: [] } }, A); svc.bioLink({ kind: 'therapist', staff_id: other, bio_id: '7' }, A);
  await hub.enrollStart({ kind: 'therapist', id: th }); await wait(); punch({ bio_id: '7', ts: NOW });
  assert.strictEqual(svc.bioOwner('7').staff_id, other); assert.ok(hub.status().enroll, 'still waiting'); assert.ok(events.some((e) => e[0] === 'zk:enrolled' && e[1].conflict));
});
test('only the collector PC turns live punches into attendance; catching up skips punches older than 70 days', async () => {
  const old = at('2026-09-01', '09:00'); const { svc, A, th, hub, punch, db } = rig({ stored: [{ bio_id: '5', ts: old }, { bio_id: '5', ts: at('2026-12-08', '09:00') }] });
  svc.bioLink({ kind: 'therapist', staff_id: th, bio_id: '5' }, A); await hub.setCollector(true); await wait();
  const base = svc.db.all('SELECT * FROM staff_attendance').length; assert.strictEqual(base, 1, 'connecting caught up on the 8 December punch only');
  db.setSetting('zk.collector', false); punch({ bio_id: '5', ts: NOW }); assert.strictEqual(svc.db.all('SELECT * FROM staff_attendance').length, base, 'not the collector: ignored');
  db.setSetting('zk.collector', true); punch({ bio_id: '5', ts: at('2026-12-10', '09:05') }); assert.ok(svc.db.get('SELECT * FROM staff_attendance WHERE date=?', '2026-12-10'));
  const r = await hub.pull('d1'); assert.deepStrictEqual([r.total, r.used, r.added], [2, 1, 0], 'second pull adds nothing');
});
test('scan lists what it found and marks devices already saved', async () => {
  const { hub } = rig(); const f = await hub.scan(); assert.deepStrictEqual([f[0].ip, f[0].serial, f[0].known], ['10.0.0.5', 'SN1', true]);
});

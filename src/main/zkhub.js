'use strict';
// Runs the fingerprint terminals for this centre: finding them, keeping a live connection, catching up on punches made while the PC was off, and "enrolment":
// the admin picks a person, the person scans a finger, the first unknown number that arrives is linked to them.
// Exactly one PC per centre should be the collector (otherwise every punch would be applied once per PC).
const zkLib = require('../core/zk');
const KEEP_DAYS = 70; // older punches on the device are history, not payroll
const ENROLL_MS = 3 * 60 * 1000;

function create({ db, svc, emit = () => {}, make = (c) => new zkLib.ZKClient(c), scan = zkLib.scan, probe = zkLib.probe, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  const devices = () => (db.getSetting('s.zkDevices', []) || []).filter((d) => d && d.ip);
  const collector = () => !!db.getSetting('zk.collector', false);
  const live = new Map(); // device id -> { client, state, error, lastPunch, lastPull, timer }
  let enroll = null; let stopped = true;
  const st = (d) => { const l = live.get(d.id); return { id: d.id, name: d.name, ip: d.ip, port: d.port || 4370, state: l ? l.state : 'off', error: l ? l.error || null : null, lastPunch: l ? l.lastPunch || null : null, lastPull: l ? l.lastPull || null : null }; };
  const status = () => ({ collector: collector(), devices: devices().map(st), enroll: enroll ? { kind: enroll.kind, id: enroll.id, name: enroll.name, until: enroll.until, linked: enroll.linked || null } : null });
  const push = () => emit('zk:state', status());

  function onPunch(d, p) {
    const l = live.get(d.id); if (l) l.lastPunch = p.ts;
    if (enroll && !svc.bioOwner(p.bio_id)) { // enrolment: this number is new, so it is the person who just scanned
      try { svc.bioLink({ kind: enroll.kind, staff_id: enroll.id, bio_id: p.bio_id, name_on_device: '' }, null); const r = svc.bioReplay({ bio_id: p.bio_id }, null); enroll.linked = { bio_id: p.bio_id, replayed: r.applied }; emit('zk:enrolled', { kind: enroll.kind, id: enroll.id, name: enroll.name, bio_id: p.bio_id }); const e = enroll; enroll = null; clearTimer(e.timer); if (!collector()) setTimer(() => stop(), 0); } catch (err) { emit('zk:enrolled', { error: String(err.message) }); }
      push(); return;
    }
    if (enroll && svc.bioOwner(p.bio_id) && !(svc.bioOwner(p.bio_id).kind === enroll.kind && svc.bioOwner(p.bio_id).staff_id === enroll.id)) emit('zk:enrolled', { conflict: svc.bioOwner(p.bio_id), bio_id: p.bio_id }); // already belongs to someone else: keep waiting
    if (collector()) { try { svc.bioIngest({ device: d.id, punches: [p] }, null); emit('zk:punch', { bio_id: p.bio_id, ts: p.ts }); } catch { /* a bad punch never stops the stream */ } }
  }
  async function pull(d, client) {
    const c = client || make({ ip: d.ip, port: d.port || 4370, key: d.commKey || 0, timeout: 8000 }); const own = !client;
    try { if (own) await c.connect(); const all = await c.punches(); const from = now() - KEEP_DAYS * 864e5; const rows = all.filter((p) => p.ts >= from); const r = svc.bioIngest({ device: d.id, punches: rows }, null); const l = live.get(d.id); if (l) l.lastPull = now(); return { total: all.length, used: rows.length, ...r }; }
    finally { if (own) await c.disconnect(); }
  }
  async function connectLive(d, attempt = 0) {
    if (stopped) return; const l = live.get(d.id) || {}; live.set(d.id, l); l.state = 'connecting'; l.error = null; push();
    const c = make({ ip: d.ip, port: d.port || 4370, key: d.commKey || 0, timeout: 6000 }); l.client = c;
    const retry = (why) => { l.state = 'offline'; l.error = why; push(); try { c.disconnect(); } catch { /* gone */ } if (!stopped) l.timer = setTimer(() => connectLive(d, attempt + 1), Math.min(120000, 10000 * (attempt + 1))); };
    try {
      await c.connect(); if (collector()) await pull(d, c).catch(() => {}); await c.live((p) => onPunch(d, p), (e) => retry(String((e && e.message) || 'closed')));
      l.state = 'online'; l.error = null; push(); l.sweep = setInterval(() => { if (collector()) pull(d, c).catch(() => {}); }, 10 * 60000); if (l.sweep.unref) l.sweep.unref();
    } catch (e) { retry(e.code === 'AUTH' ? 'AUTH' : String(e.message || 'no reply')); }
  }
  function start() { stopped = false; if (!collector() && !enroll) return; for (const d of devices()) if (!live.has(d.id) || live.get(d.id).state === 'off') connectLive(d); }
  async function stop() { stopped = true; for (const [, l] of live) { clearTimer(l.timer); clearInterval(l.sweep); try { await l.client.disconnect(); } catch { /* gone */ } } live.clear(); push(); }
  async function restart() { await stop(); start(); }

  return {
    status, start, stop, restart,
    scan: async () => { const found = await scan(); const known = new Set(devices().map((d) => d.ip)); return Promise.all(found.map(async (f) => ({ ...(await probe(f)), known: known.has(f.ip) }))); },
    test: async (d) => probe({ ip: d.ip, port: d.port || 4370, key: d.commKey || 0 }),
    pull: async (id) => { const d = devices().find((x) => x.id === id); if (!d) throw new Error('unknown device'); return pull(d); },
    users: async (id) => { const d = devices().find((x) => x.id === id); if (!d) throw new Error('unknown device'); const c = make({ ip: d.ip, port: d.port || 4370, key: d.commKey || 0, timeout: 8000 }); try { await c.connect(); return await c.users(); } finally { await c.disconnect(); } },
    setCollector: async (on) => { db.setSetting('zk.collector', !!on); await restart(); return status(); },
    enrollStart: async ({ kind, id }) => {
      const row = svc._staffRow(kind, id); if (!row) throw new Error('not found'); if (!devices().length) throw Object.assign(new Error('no devices'), { code: 'NO_DEVICES' });
      if (enroll) clearTimer(enroll.timer); enroll = { kind, id, name: row.name, until: now() + ENROLL_MS }; enroll.timer = setTimer(() => { enroll = null; emit('zk:enrolled', { timeout: true }); push(); }, ENROLL_MS);
      stopped = false; for (const d of devices()) if (!live.has(d.id) || live.get(d.id).state === 'off') connectLive(d); push(); return status();
    },
    enrollCancel: async () => { if (enroll) { clearTimer(enroll.timer); enroll = null; } if (!collector()) await stop(); push(); return status(); },
  };
}
module.exports = { create };

'use strict';
// Full-data replication between the PCs of one centre (see hub/src/repl.js for the relay side).
//  · every change to a replicated table is noted by a trigger in _rep_dirty (table, key, time, change counter)
//  · pending rows are sent to the hub as complete rows; rows from the other PCs are applied with triggers muted
//  · ids: each PC creates new rows only inside its own range (slot × 1e9), so two PCs can never invent the same id
//  · conflicts: the newest change wins (time, then device id); a deleted row stays deleted (tombstone)
const { KEYS } = require('../main/cfgsync');
const SLOT = 1e9;
const MS = "CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
const TABLES = { // table -> key columns
  settings: ['key'], secretaries: ['id'], session_types: ['id'], devices: ['id'], device_types: ['device_id', 'type_id'], therapists: ['id'], therapist_devices: ['therapist_id', 'device_id'],
  patient_groups: ['id'], tags: ['id'], patients: ['id'], patient_tags: ['patient_id', 'tag_id'], bookings: ['id'], notifications: ['id'], audit_log: ['id'], doctors: ['id'],
  doctor_appointments: ['id'], day_snapshots: ['id'], staff_attendance: ['id'], rating_links: ['id'],
  staff_pay: ['id'], pay_adjust: ['id'], staff_leave: ['id'], pay_runs: ['id'], staff_biometric: ['id'], zk_punches: ['id'],
};
const SKEYS = KEYS.map((k) => 's.' + k); // only the centre-wide settings travel; licence, link, ports, look & feel stay per PC
const sq = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const SETW = `key IN (${SKEYS.map(sq).join(',')})`;
const where = (t) => (t === 'settings' ? ` WHERE ${SETW}` : '');
const pkExpr = (t, pre) => TABLES[t].map((c) => `${pre}${c}`).join("||'|'||");
const ID_TABLES = Object.keys(TABLES).filter((t) => TABLES[t].length === 1 && TABLES[t][0] === 'id');

function install(db) {
  const h = db.h;
  h.exec('CREATE TABLE IF NOT EXISTS _rep_dirty(t TEXT NOT NULL, pk TEXT NOT NULL, ts INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(t,pk)); CREATE TABLE IF NOT EXISTS _rep_ctl(apply INTEGER NOT NULL); INSERT INTO _rep_ctl SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM _rep_ctl)');
  for (const t of Object.keys(TABLES)) {
    const note = (pre) => `INSERT INTO _rep_dirty(t,pk,ts) VALUES('${t}',${pkExpr(t, pre)},${MS}) ON CONFLICT(t,pk) DO UPDATE SET ts=excluded.ts, n=n+1;`;
    const cond = (pre) => `WHEN (SELECT apply FROM _rep_ctl)=0${t === 'settings' ? ` AND ${pre}key IN (${SKEYS.map(sq).join(',')})` : ''}`;
    h.exec(`CREATE TRIGGER IF NOT EXISTS _rep_i_${t} AFTER INSERT ON ${t} ${cond('NEW.')} BEGIN ${note('NEW.')} END;
      CREATE TRIGGER IF NOT EXISTS _rep_u_${t} AFTER UPDATE ON ${t} ${cond('NEW.')} BEGIN ${note('NEW.')} ${TABLES[t].some((c) => c !== 'id') ? '' : `INSERT INTO _rep_dirty(t,pk,ts) SELECT '${t}',${pkExpr(t, 'OLD.')},${MS} WHERE ${pkExpr(t, 'OLD.')}!=${pkExpr(t, 'NEW.')} ON CONFLICT(t,pk) DO UPDATE SET ts=excluded.ts, n=n+1;`} END;
      CREATE TRIGGER IF NOT EXISTS _rep_d_${t} AFTER DELETE ON ${t} ${cond('OLD.')} BEGIN ${note('OLD.')} END;`);
  }
}
function uninstall(db) {
  const h = db.h; db.rewrite = null;
  for (const t of Object.keys(TABLES)) for (const k of ['i', 'u', 'd']) h.exec(`DROP TRIGGER IF EXISTS _rep_${k}_${t}`);
  h.exec('DROP TABLE IF EXISTS _rep_dirty; DROP TABLE IF EXISTS _rep_ctl');
}
const muted = (db, f) => { db.h.exec('UPDATE _rep_ctl SET apply=1'); try { return f(); } finally { db.h.exec('UPDATE _rep_ctl SET apply=0'); } };
function markAll(db) { for (const t of Object.keys(TABLES)) db.h.exec(`INSERT OR REPLACE INTO _rep_dirty(t,pk,ts,n) SELECT '${t}',${pkExpr(t, '')},${MS},1 FROM ${t}${where(t)}`); }
function wipe(db) { muted(db, () => { for (const t of Object.keys(TABLES)) db.h.exec(`DELETE FROM ${t}${where(t)}`); db.h.exec('DELETE FROM _rep_dirty'); }); }
const pending = (db) => { try { return db.get('SELECT COUNT(*) c FROM _rep_dirty').c; } catch { return 0; } };

// new rows get ids inside this PC's own range (INSERT INTO t(cols) VALUES(...) -> INSERT INTO t(id,cols) VALUES(<id>,...))
function idRewriter(db, slot) {
  const re = /^(\s*INSERT\s+(?:OR\s+\w+\s+)?INTO\s+)(\w+)(\s*\()([^)]*)(\)\s*VALUES\s*\()/i; const lo = slot * SLOT, hi = lo + SLOT;
  return (sql) => {
    const m = re.exec(sql); if (!m || !ID_TABLES.includes(m[2]) || /(^|,)\s*id\s*(,|$)/i.test(m[4])) return sql;
    const mx = db.get(`SELECT MAX(id) m FROM ${m[2]} WHERE id>=? AND id<?`, lo, hi); const id = (mx && mx.m != null ? mx.m : lo) + 1;
    return `${m[1]}${m[2]}${m[3]}id,${m[4]}${m[5]}${id},${sql.slice(m[0].length)}`;
  };
}
// next batch of pending changes as complete rows (a vanished row becomes a delete)
function collect(db, maxRows = 200, maxBytes = 600000) {
  const rows = [], keys = []; let bytes = 0;
  for (const d of db.all('SELECT t,pk,ts,n FROM _rep_dirty ORDER BY ts LIMIT ?', maxRows)) {
    if (!TABLES[d.t]) { keys.push(d); continue; } const cols = TABLES[d.t], parts = d.pk.split('|'); let r;
    try { r = db.get(`SELECT * FROM ${d.t} WHERE ${cols.map((c) => `${c}=?`).join(' AND ')}`, ...parts.map((x, i) => (cols[i] === 'key' ? x : Number(x)))); } catch { r = null; }
    const row = r ? { t: d.t, pk: d.pk, ts: d.ts, op: 'u', d: r } : { t: d.t, pk: d.pk, ts: d.ts, op: 'd', d: null }; const sz = JSON.stringify(row).length;
    if (rows.length && bytes + sz > maxBytes) break; rows.push(row); keys.push(d); bytes += sz;
  }
  return { rows, keys };
}
const settle = (db, keys) => db.tx(() => { for (const k of keys) db.run('DELETE FROM _rep_dirty WHERE t=? AND pk=? AND n=?', k.t, k.pk, k.n); });
// rows from the hub -> local tables (triggers muted). Own echoes and rows we changed more recently are skipped.
function applyRows(db, rows, ownDev) {
  let n = 0;
  muted(db, () => db.tx(() => {
    for (const r of rows) {
      const cols = TABLES[r.t]; if (!cols || r.dev === ownDev) continue; const dirty = db.get('SELECT ts FROM _rep_dirty WHERE t=? AND pk=?', r.t, r.pk);
      if (dirty) { if (dirty.ts >= r.ts) continue; db.run('DELETE FROM _rep_dirty WHERE t=? AND pk=?', r.t, r.pk); }
      try {
        if (r.t === 'settings' && !SKEYS.includes(r.pk)) continue; const parts = r.pk.split('|'), cond = cols.map((c) => `${c}=?`).join(' AND '), args = parts.map((x, i) => (cols[i] === 'key' ? x : Number(x)));
        if (r.op === 'd') db.run(`DELETE FROM ${r.t} WHERE ${cond}`, ...args);
        else { const have = new Set(db.all(`PRAGMA table_info(${r.t})`).map((c) => c.name)); const ks = Object.keys(r.d).filter((k) => have.has(k)); db.run(`INSERT OR REPLACE INTO ${r.t}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`, ...ks.map((k) => (r.d[k] === undefined ? null : r.d[k]))); }
        n++;
      } catch { /* a row that does not fit this PC's schema is skipped, never blocks the rest */ }
    }
  }));
  return n;
}

// ---- engine: state in settings 'repl' = {on, role, slot, since, dev, lost} ; transport-agnostic (send(obj), onFrame(m)) ----
function engine({ db, send, onApplied = () => {}, onPulled = () => {}, log = () => {} }) {
  let busy = null, pulling = false, again = false, ready = false, err = null, batch = 200;
  const st = () => db.getSetting('repl', {}), save = (p) => db.setSetting('repl', { ...st(), ...p });
  const dev = () => { let d = st().dev; if (!d) { d = 'pc-' + require('node:crypto').randomBytes(5).toString('hex'); save({ dev: d }); } return d; };
  const arm = (slot) => { install(db); db.rewrite = idRewriter(db, slot); };
  const self = {
    dev, status() { const s = st(); return { on: !!s.on, role: s.role || null, slot: s.slot ?? null, since: s.since || 0, pending: s.on ? pending(db) : 0, ready, pulling, error: err, lost: !!s.lost, joining: !!s.joining }; },
    resume() { const s = st(); if (s.on) arm(s.slot); }, // after app start
    begin(role) { err = null; send({ t: role === 'source' ? 'rep.init' : 'rep.join', dev: dev() }); }, // the answer arrives in onFrame; the caller then confirms with commit()
    start() { const s = st(); if (!s.on) return; ready = false; busy = null; pulling = false; send({ t: 'rep.hello', dev: dev() }); },
    stop() { ready = false; busy = null; pulling = false; },
    push() {
      const s = st(); if (!s.on || !ready || busy) return; const { rows, keys } = collect(db, batch); if (!rows.length) { if (keys.length) settle(db, keys); return; }
      busy = { b: Date.now() + '.' + Math.random().toString(36).slice(2, 6), keys }; send({ t: 'rep.push', dev: dev(), b: busy.b, rows });
    },
    pull() { const s = st(); if (!s.on || !ready) return; if (pulling) { again = true; return; } pulling = true; send({ t: 'rep.pull', dev: dev(), since: s.since || 0 }); },
    onFrame(m) {
      const s = st();
      if (m.t === 'rep.reset') { self.turnOff(true); return { reset: true }; }
      if (m.t === 'rep.err') {
        if (m.op === 'hello' || m.error === 'NOT_JOINED') { self.turnOff(true); return { lost: true }; }
        if (m.op === 'push' && m.error === 'TOO_BIG') { batch = Math.max(1, batch >> 1); busy = null; return {}; }
        err = m.error; return { error: m.error, op: m.op };
      }
      if (m.t === 'rep.ok') {
        if (m.op === 'hello') { ready = true; err = null; self.pull(); self.push(); }
        return { ok: m.op, slot: m.slot, seq: m.seq };
      }
      if (m.t === 'rep.ack') { if (busy && busy.b === m.b) { settle(db, busy.keys); busy = null; if (pending(db)) self.push(); } return {}; }
      if (m.t === 'rep.rows' && s.on) {
        const n = applyRows(db, m.rows || [], dev()); if (n) onApplied(n);
        if (m.live) { self.pull(); return { applied: n }; }
        if (m.seq > (s.since || 0)) save({ since: m.seq });
        if (m.more || again) { again = false; pulling = false; self.pull(); } else { pulling = false; try { onPulled(self.status()); } catch { /* ui only */ } } return { applied: n };
      }
      return {};
    },
    // enable after the hub accepted init/join. source: upload everything; join: this PC's own data is replaced by the centre's
    commit(role, slot) { save({ on: true, role, slot, since: 0, lost: false }); arm(slot); if (role === 'join') wipe(db); else markAll(db); self.start(); },
    turnOff(lost) { save({ on: false, lost: !!lost }); ready = false; busy = null; pulling = false; uninstall(db); },
  };
  return self;
}
module.exports = { TABLES, SKEYS, install, uninstall, markAll, wipe, pending, idRewriter, collect, settle, applyRows, engine, SLOT };

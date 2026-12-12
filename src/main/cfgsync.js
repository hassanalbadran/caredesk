'use strict';
// One setup per centre: the clinic profile, hours, session types, devices, therapists (+ their weekly schedule), doctors, groups, tags and messages are
// kept in the hub as ONE versioned bundle; every other PC of the same centre downloads it (and uploads its own later edits). Patients and bookings are not part of it.
const crypto = require('node:crypto');
const KEYS = ['countryCode', 'currency', 'slotStep', 'hours', 'absenceWarnAfter', 'absenceRemoveAfter', 'lateTagPolicy', 'doctorQueue', 'autoTags', 'laggardMisses', 'committedStreak', 'timerWarnMin', 'sessionPatterns', 'payroll', 'zkDevices', 'ratingBase', 'reminderGapMin', 'clinic', 'receipt', 'msg', 'sessionLine'];
const TABLES = { session_types: ['id'], devices: ['id'], device_types: null, therapists: ['id'], therapist_devices: null, patient_groups: ['id'], tags: ['id'], doctors: ['id'] }; // null = pure link table: replaced as a whole
const hashOf = (d) => crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex').slice(0, 24);

function collect(db) {
  const settings = {}; for (const k of KEYS) { const r = db.get('SELECT value FROM settings WHERE key=?', 's.' + k); if (r) settings[k] = JSON.parse(r.value); }
  const tables = {}; for (const t of Object.keys(TABLES)) tables[t] = db.all(`SELECT * FROM ${t} ORDER BY ${TABLES[t] ? 'id' : '1,2'}`);
  return { settings, tables };
}
function apply(db, data) {
  if (!data || typeof data !== 'object') throw new Error('bad bundle');
  db.tx(() => {
    for (const [k, v] of Object.entries(data.settings || {})) if (KEYS.includes(k)) db.setSetting('s.' + k, v);
    for (const [t, pk] of Object.entries(TABLES)) {
      const rows = (data.tables || {})[t]; if (!Array.isArray(rows)) continue; const cols = db.all(`PRAGMA table_info(${t})`).map((c) => c.name);
      if (!pk) { db.run(`DELETE FROM ${t}`); for (const r of rows) db.run(`INSERT OR IGNORE INTO ${t}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, ...cols.map((c) => (r[c] === undefined ? null : r[c]))); continue; }
      const ex = new Set(db.all(`PRAGMA table_info(${t})`).map((c) => c.name)); const use = cols.filter((c) => ex.has(c));
      for (const r of rows) db.run(`INSERT INTO ${t}(${use.join(',')}) VALUES(${use.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${use.filter((c) => c !== 'id').map((c) => `${c}=excluded.${c}`).join(',')}`, ...use.map((c) => (r[c] === undefined ? null : r[c])));
    }
  });
}
// state machine used by the app: call tick() after edits and every minute; call onBundle(b) when the hub sends one
function create({ db, put, pull, onApplied = () => {} }) {
  let synced = false; const meta = () => ({ v: db.getSetting('cfg.v', 0), hash: db.getSetting('cfg.hash', '') });
  const save = (v, h) => { db.setSetting('cfg.v', v); db.setSetting('cfg.hash', h); };
  return {
    onBundle(b) { // hub answer: null = nothing stored yet -> this PC may publish; otherwise take it when it is newer than ours
      synced = true; if (!b || !b.data) return { action: 'none' }; const m = meta();
      if (Number(b.v) > m.v) { apply(db, b.data); save(Number(b.v), hashOf(collect(db))); onApplied(b); return { action: 'applied', v: Number(b.v) }; }
      return { action: 'none' };
    },
    tick() { // local edits -> new version
      if (!synced) return { action: 'wait' }; const data = collect(db); const h = hashOf(data); const m = meta(); if (h === m.hash) return { action: 'same' };
      const v = m.v + 1; save(v, h); put({ v, data }); return { action: 'pushed', v };
    },
    start() { synced = false; pull(); },
    status() { return { ...meta(), synced }; },
  };
}
module.exports = { collect, apply, create, hashOf, KEYS, TABLES };

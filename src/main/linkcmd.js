'use strict';
// Views for the manager phone (via CareDesk Link). Read-only, except fixConflict (admin monitor: moves one booked session to a free time). A phone can only reach the centre its account is assigned to (the hub enforces that).
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const { toMin, fromMin } = require('../core/util');
const lim = (n, d, max) => Math.max(1, Math.min(max, Number(n) || d));

function create(svc) {
  const db = svc.db;
  const dayRows = (date) => db.all(`SELECT b.id,b.time,b.end_time end,b.status,b.seq,b.total,b.arrived_at arrivedAt,b.timer_start timerStart,b.timer_min timerMin,
      p.id patientId,p.name patient,p.phone,t.name type,d.name device,th.name therapist FROM bookings b JOIN patients p ON p.id=b.patient_id
      LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE b.date=? AND b.status!='cancelled' ORDER BY b.time,b.id`, date);
  return {
    // ---- admin monitor (the owner's phone): live board, conflicts with a one-tap fix, call-centre bookings that need attention ----
    live({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today(); const now = svc.now(); const rows = dayRows(d); const nowMin = d === svc.today() ? (() => { const x = new Date(now); return x.getHours() * 60 + x.getMinutes(); })() : -1;
      const late = rows.filter((r) => r.status === 'booked' && nowMin >= 0 && toMin(r.time) + 10 <= nowMin);
      const waiting = rows.filter((r) => r.status === 'arrived').map((r) => ({ ...r, waitMin: r.arrivedAt ? Math.max(0, Math.round((now - r.arrivedAt) / 60000)) : 0 }));
      const running = rows.filter((r) => r.status === 'in_session').map((r) => { const planned = (r.timerMin || (toMin(r.end) - toMin(r.time))) * 60; const left = r.timerStart ? planned - Math.floor((now - r.timerStart) / 1000) : null; return { ...r, leftSec: left }; });
      const by = (k) => { const m = new Map(); for (const r of rows) { const n = r[k] || '-'; const o = m.get(n) || { name: n, total: 0, done: 0, running: 0 }; o.total++; if (r.status === 'attended') o.done++; if (r.status === 'in_session') o.running++; m.set(n, o); } return [...m.values()].sort((a, b) => b.total - a.total); };
      const dq = db.all("SELECT status,COUNT(*) n FROM doctor_appointments WHERE date=? AND archived=0 GROUP BY status", d);
      return { date: d, now, counts: { total: rows.length, booked: rows.filter((r) => r.status === 'booked').length, waiting: waiting.length, running: running.length, done: rows.filter((r) => r.status === 'attended').length, late: late.length }, waiting, running, late, therapists: by('therapist'), devices: by('device'), doctorQueue: dq }; },
    conflicts({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today(); const days = DATE.test(date || '') ? [d] : Array.from({ length: 7 }, (_, i) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + i); return x.toISOString().slice(0, 10); });
      const out = [];
      for (const day of days) { const rows = dayRows(day).filter((r) => r.status !== 'attended').map((r) => ({ ...r, s: toMin(r.time), e: toMin(r.end) }));
        for (const [key, label] of [['device', 'device'], ['therapist', 'therapist'], ['patientId', 'patient']]) {
          const g = new Map(); for (const r of rows) { const k = r[key]; if (!k) continue; (g.get(k) || g.set(k, []).get(k)).push(r); }
          for (const list of g.values()) { list.sort((a, b) => a.s - b.s); for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i]; if (b.s < a.e) out.push({ date: day, kind: label, name: key === 'patientId' ? a.patient : a[key], a: { id: a.id, patient: a.patient, time: a.time, end: a.end, device: a.device, status: a.status }, b: { id: b.id, patient: b.patient, time: b.time, end: b.end, device: b.device, status: b.status } }); } } } }
      return { date: d, items: out.slice(0, 100) }; },
    // one-tap fix: move the later session of a clash to the nearest free time the same day (never touches a session that already started)
    fixConflict({ id } = {}) { const b = db.get('SELECT * FROM bookings WHERE id=?', Number(id)); if (!b) throw new Error('not found'); if (b.status === 'attended' || b.status === 'in_session') throw new Error('LOCKED_BOOKING');
      const { findSlot } = require('../core/scheduler'); const dur = toMin(b.end_time) - toMin(b.time); const slot = findSlot(svc._ctx(b.date), { date: b.date, duration: dur, deviceId: b.device_id, therapistId: b.therapist_id, patientId: b.patient_id, target: toMin(b.time), ignore: [b.id] });
      if (!slot) return { ok: false, error: 'NO_SLOT' }; const r = svc.moveSession({ id: b.id, time: slot.time, scope: 'one' }, { name: 'Admin app' }); return r.ok === false ? { ok: false, error: 'STILL_CLASHES', issues: r.issues } : { ok: true, time: slot.time }; },
    ccnotes() { const today = svc.today(); const rows = db.all("SELECT a.*,dr.name doctor FROM doctor_appointments a LEFT JOIN doctors dr ON dr.id=a.doctor_id WHERE a.archived=0 AND a.date>=? AND (a.source='callcenter' OR a.missing IS NOT NULL AND a.missing!='') ORDER BY a.date,a.id LIMIT 100", today).map((r) => ({ ...svc._dappt(r), doctor: r.doctor }));
      return { items: rows.map((r) => ({ id: r.id, date: r.date, patient: r.patient_name, phone: r.phone, doctor: r.doctor || '', source: r.source, status: r.status, missing: r.missing })) }; },
    day({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today(); const rows = dayRows(d); const doc = db.all('SELECT a.id,a.patient_name patient,a.phone,a.status,a.seq,dr.name doctor FROM doctor_appointments a JOIN doctors dr ON dr.id=a.doctor_id WHERE a.date=? AND a.archived=0 ORDER BY dr.name,a.seq', d);
      return { date: d, now: svc.now(), sessions: rows, doctorQueue: doc, counts: { total: rows.length, arrived: rows.filter((r) => r.status !== 'booked').length, done: rows.filter((r) => r.status === 'attended').length } }; },
    month({ ym } = {}) { const m = /^\d{4}-\d{2}$/.test(ym || '') ? ym : svc.today().slice(0, 7); return { ym: m, days: db.all("SELECT date,COUNT(*) n,SUM(status='attended') done FROM bookings WHERE date LIKE ? AND status!='cancelled' GROUP BY date", m + '-%') }; },
    patients({ q, limit } = {}) { const like = '%' + String(q || '').replace(/[%_]/g, '') + '%'; const today = svc.today();
      return { patients: db.all(`SELECT p.id,p.name,p.phone,p.age,p.gender,p.status,(SELECT COUNT(*) FROM bookings b WHERE b.patient_id=p.id AND b.status!='cancelled') sessions,
        (SELECT MIN(date||' '||time) FROM bookings b WHERE b.patient_id=p.id AND b.status='booked' AND b.date>=?) next FROM patients p WHERE (p.name LIKE ? OR p.phone LIKE ?) ORDER BY p.updated_at DESC,p.id DESC LIMIT ?`, today, like, like, lim(limit, 50, 200)) }; },
    patient({ id }) { const p = db.get('SELECT id,name,phone,phone2,age,gender,address,notes,status FROM patients WHERE id=?', Number(id)); if (!p) throw new Error('not found');
      return { patient: p, sessions: db.all(`SELECT b.id,b.date,b.time,b.status,b.seq,b.total,t.name type,d.name device,th.name therapist FROM bookings b LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE b.patient_id=? AND b.status!='cancelled' ORDER BY b.date DESC,b.time DESC LIMIT 100`, p.id) }; },
    team({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today();
      return { date: d, therapists: db.all("SELECT th.id,th.name,th.start,th.end,th.days,(SELECT COUNT(*) FROM bookings b WHERE b.therapist_id=th.id AND b.date=? AND b.status!='cancelled') today FROM therapists th WHERE th.active=1 ORDER BY th.name", d),
        devices: db.all("SELECT dv.id,dv.name,(SELECT COUNT(*) FROM bookings b WHERE b.device_id=dv.id AND b.date=? AND b.status!='cancelled') today FROM devices dv WHERE dv.active=1 ORDER BY dv.name", d),
        doctors: db.all("SELECT dr.id,dr.name,dr.start,dr.end,(SELECT COUNT(*) FROM doctor_appointments a WHERE a.doctor_id=dr.id AND a.date=? AND a.archived=0) today FROM doctors dr WHERE dr.active=1 ORDER BY dr.name", d) }; },
    // attendance + sessions per therapist/doctor for one day
    staff({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today(); return { date: d, staff: svc.staffDay({ date: d }).map((x) => ({ kind: x.kind, id: x.id, name: x.name, status: x.status, late: x.late, ranges: x.ranges.map((r) => r.join('–')).join(' ، '), in: x.att[0] ? x.att[0].in : null, out: x.att.length ? x.att[x.att.length - 1].out : null, sessions: x.sessions.length, done: x.done })) }; },
    // doctor queues with the live wait / consultation timers
    doctors({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today(); const names = {}; for (const r of db.all('SELECT id,name FROM doctors')) names[r.id] = r.name;
      return { date: d, items: db.all('SELECT * FROM doctor_appointments WHERE date=? AND archived=0 ORDER BY doctor_id,seq', d).map((r) => svc._dappt(r)).map((a) => ({ id: a.id, doctor: names[a.doctor_id] || '', seq: a.seq, patient: a.patient_name, phone: a.phone || null, status: a.status, wait: a.wait_seconds, consult: a.consult_seconds, away: a.away_count || 0 })) }; },
    // the permanent journal of one day (events, attendance, doctor visits)
    history({ date } = {}) { const d = DATE.test(date || '') ? date : svc.today(); const h = svc.historyDay({ date: d }); return { date: d, events: h.events.slice(-200).reverse().map((e) => ({ ts: e.ts, actor: e.actor, action: e.action, entity: e.entity || null })), snapshots: h.snapshots.length }; },
    activity({ limit, before } = {}) { return { items: db.all('SELECT id,ts,actor,action,entity,entity_id entityId,detail FROM audit_log WHERE id<? ORDER BY id DESC LIMIT ?', Number(before) > 0 ? Number(before) : 9e15, lim(limit, 60, 200)) }; },
  };
}
module.exports = { create };

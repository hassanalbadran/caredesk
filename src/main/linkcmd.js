'use strict';
// Read-only views for the manager's phone (via CareDesk Link). Nothing here writes. A phone can only reach the centre its account is assigned to (the hub enforces that).
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const lim = (n, d, max) => Math.max(1, Math.min(max, Number(n) || d));

function create(svc) {
  const db = svc.db;
  const dayRows = (date) => db.all(`SELECT b.id,b.time,b.end_time end,b.status,b.seq,b.total,b.arrived_at arrivedAt,b.timer_start timerStart,b.timer_min timerMin,
      p.id patientId,p.name patient,p.phone,t.name type,d.name device,th.name therapist FROM bookings b JOIN patients p ON p.id=b.patient_id
      LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE b.date=? AND b.status!='cancelled' ORDER BY b.time,b.id`, date);
  return {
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

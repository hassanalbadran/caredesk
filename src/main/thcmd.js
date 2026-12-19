'use strict';
// Commands for the Therapist app (phone/tablet). The hub fills in therapistId from the signed-in account, so a therapist can only ever see and touch their own sessions.
// A session belongs to a therapist when it is assigned to them, or it is unassigned and runs on a device they work with.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const toMin = (hm) => { const [h, m] = String(hm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

function create(svc) {
  const db = svc.db;
  // A session is the therapist's only when it is assigned to them (never by device: a shared device must not leak other therapists' patients).
  const mine = (tid) => `b.therapist_id=${Number(tid) | 0}`;
  const rows = (tid, where, ...args) => db.all(`SELECT b.id,b.date,b.time,b.end_time end,b.status,b.seq,b.total,b.arrived_at arrivedAt,b.attended_at attendedAt,b.timer_start timerStart,b.timer_min timerMin,
      p.id patientId,p.name patient,t.name type,d.name device FROM bookings b JOIN patients p ON p.id=b.patient_id LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id
      WHERE ${mine(tid)} AND b.status!='cancelled' AND ${where} ORDER BY b.date,b.time,b.id`, ...args);
  const slim = (r) => ({ id: r.id, date: r.date, time: r.time, end: r.end, status: r.status, seq: r.seq, total: r.total, patient: r.patient, type: r.type || '', device: r.device || '' });
  const need = (tid, id) => { const b = db.get(`SELECT b.* FROM bookings b WHERE b.id=? AND ${mine(tid)}`, Number(id)); if (!b) throw Object.assign(new Error('not found'), { code: 'NOT_YOURS' }); return b; };
  const timer = (b) => ({ id: b.id, status: b.status, timerStart: b.timer_start || null, timerMin: b.timer_min || null, now: svc.now() });
  return {
    // the staff profiles an account can be linked to (used by the owner's admin page, never by a therapist: the hub does not whitelist it for them)
    thStaff() { return { therapists: db.all('SELECT id,name,active FROM therapists ORDER BY active DESC,name,id').map((t) => ({ id: t.id, name: t.name, active: !!t.active })) }; },
    // seven days from `from`, refreshed by the app every few hours
    thWeek({ therapistId, from } = {}) { const f = DATE.test(from || '') ? from : svc.today(); const { addDays } = require('../core/util'); const to = addDays(f, 6);
      return { from: f, to, now: svc.now(), sessions: rows(therapistId, 'b.date>=? AND b.date<=?', f, to).map(slim) }; },
    thToday({ therapistId } = {}) { const t = svc.today(); return { date: t, now: svc.now(), sessions: rows(therapistId, 'b.date=?', t).map((r) => ({ ...slim(r), arrived: r.status === 'arrived' || r.status === 'in_session' || r.status === 'attended' })) }; },
    // the patients who have arrived and are waiting, oldest arrival first. `next` is the one to call in; the rest are the badge.
    thWaiting({ therapistId } = {}) { const t = svc.today(); const n = svc.now();
      const list = rows(therapistId, "b.date=? AND b.status='arrived'", t).sort((a, b) => (a.arrivedAt || 0) - (b.arrivedAt || 0)).map((r, i) => ({ ...slim(r), queue: i + 1, waitMin: r.arrivedAt ? Math.max(0, Math.floor((n - r.arrivedAt) / 60000)) : 0 }));
      const running = rows(therapistId, "b.date=? AND b.status='in_session'", t).map((r) => ({ ...slim(r), timerStart: r.timerStart, timerMin: r.timerMin }));
      return { now: n, next: list[0] || null, others: list.slice(1), running }; },
    thFinished({ therapistId } = {}) { const t = svc.today(); return { date: t, sessions: rows(therapistId, "b.date=? AND b.status='attended'", t).sort((a, b) => (b.attendedAt || 0) - (a.attendedAt || 0)).map((r) => ({ ...slim(r), attendedAt: r.attendedAt })) }; },
    thSession({ therapistId, id } = {}) { const b = need(therapistId, id); const r = rows(therapistId, 'b.id=?', b.id)[0]; const type = db.get('SELECT duration_min FROM session_types WHERE id=?', b.type_id); return { ...slim(r), plannedMin: b.timer_min || svc.sessionMinutes(b) || (type && type.duration_min) || 30, ...timer(b) }; },
    // start | finish | reset | add (minutes) — the timer lives in the clinic database, so the secretary's screen and the therapist's phone always agree
    thAct({ therapistId, id, action, minutes, who } = {}) { const b = need(therapistId, id); const A = { id: 0, name: 'Therapist: ' + String(who || therapistId).slice(0, 40) };
      if (action === 'start') { if (b.status === 'attended') throw new Error('already finished'); svc.startTimer({ id: b.id, minutes: Number(minutes) || undefined }, A); }
      else if (action === 'finish') svc.finishSession({ id: b.id }, A);
      else if (action === 'reset') { if (b.status !== 'in_session') throw new Error('not running'); svc.restartTimer({ id: b.id }, A); }
      else if (action === 'add') { if (b.status !== 'in_session') throw new Error('not running'); const m = Math.round(Number(minutes)); if (!(m >= -60 && m <= 120) || !m) throw new Error('bad minutes'); svc.setTimerMinutes({ id: b.id, minutes: Math.max(1, (b.timer_min || 30) + m) }, A); }
      else throw new Error('unknown action');
      return timer(need(therapistId, id)); },
  };
}
module.exports = { create, toMin };

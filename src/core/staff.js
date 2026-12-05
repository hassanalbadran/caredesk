'use strict';
// Staff (therapists + doctors): detailed working time, attendance register (check-in / check-out), month view with sessions, permanent history.
// Mixed into Service.prototype.
const { toMin, fromMin, dow, workRanges, addDays } = require('./util');
const { dayWindow } = require('./scheduler');
const pad = (n) => String(n).padStart(2, '0');
const monthDays = (ym) => { const [y, m] = ym.split('-').map(Number); return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`); };

module.exports = {
  _staffRow(kind, id) { return this.db.get(kind === 'doctor' ? 'SELECT * FROM doctors WHERE id=?' : 'SELECT * FROM therapists WHERE id=?', id); },
  _staffRanges(kind, row, date) { return workRanges(row, date, dayWindow(this.getSettings(), date), kind); },
  _minOf(ms) { return this._minutesOfDay(ms); },
  staffList() {
    return [...this.db.all('SELECT id,name,active FROM therapists ORDER BY id').map((x) => ({ kind: 'therapist', ...x })), ...this.db.all('SELECT id,name,active FROM doctors ORDER BY id').map((x) => ({ kind: 'doctor', ...x }))].filter((x) => x.active !== 0);
  },
  // IN / OUT: a person may have several shifts a day (morning + evening) -> one row per shift
  staffCheck({ kind, id, action = 'in', date = this.today() }, actor) {
    if (!['therapist', 'doctor'].includes(kind) || !this._staffRow(kind, id)) throw new Error('not found'); const now = this.now(); const open = this.db.get('SELECT * FROM staff_attendance WHERE kind=? AND staff_id=? AND date=? AND out_at IS NULL ORDER BY id DESC', kind, id, date);
    if (action === 'in') { if (open) return { ok: true, already: true }; this.db.run('INSERT INTO staff_attendance(kind,staff_id,date,in_at,by) VALUES(?,?,?,?,?)', kind, id, date, now, actor && actor.name || null); }
    else { if (!open) return { ok: true, already: true }; this.db.run('UPDATE staff_attendance SET out_at=? WHERE id=?', now, open.id); }
    this._log(actor, 'staff.' + action, kind, id, { date }); return { ok: true };
  },
  _staffDayInfo(kind, row, date) {
    const ranges = this._staffRanges(kind, row, date); const att = this.db.all('SELECT * FROM staff_attendance WHERE kind=? AND staff_id=? AND date=? ORDER BY in_at', kind, row.id, date);
    const first = att[0]; const late = first && ranges[0] ? Math.max(0, this._minOf(first.in_at) - ranges[0][0]) : 0; const isToday = date === this.today(); const nowM = this._minOf(this.now());
    const status = att.some((x) => !x.out_at) ? 'in' : !ranges.length ? (att.length ? 'extra' : 'off') : att.length ? (att.some((a) => !a.out_at) ? 'in' : 'out') : date < this.today() ? 'absent' : isToday && nowM > ranges[0][0] + 15 ? 'late_absent' : 'expected';
    const sessions = kind === 'therapist'
      ? this.db.all("SELECT b.id,b.time,b.end_time,b.status,p.name patient FROM bookings b JOIN patients p ON p.id=b.patient_id WHERE b.therapist_id=? AND b.date=? AND b.status!='cancelled' ORDER BY b.time", row.id, date)
      : this.db.all('SELECT id,seq,patient_name patient,status,time FROM doctor_appointments WHERE doctor_id=? AND date=? AND archived=0 ORDER BY seq', row.id, date);
    return { kind, id: row.id, name: row.name, date, ranges: ranges.map(([a, b]) => [fromMin(a), fromMin(b)]), att: att.map((a) => ({ in: a.in_at, out: a.out_at })), late, status, sessions, done: sessions.filter((x) => ['attended', 'finished'].includes(x.status)).length };
  },
  staffDay({ date = this.today() } = {}) { return this.staffList().map((s) => this._staffDayInfo(s.kind, this._staffRow(s.kind, s.id), date)); },
  // a month for one person: per day expected / present / late / sessions — drawn as coloured squares, kept forever
  staffMonth({ kind, id, ym }) {
    const row = this._staffRow(kind, id); if (!row) throw new Error('not found'); const days = {};
    for (const d of monthDays(ym)) { const x = this._staffDayInfo(kind, row, d); days[d] = { status: x.status, late: x.late, ranges: x.ranges, sessions: x.sessions.length, done: x.done, in: x.att[0] ? x.att[0].in : null }; }
    const v = Object.values(days); return { kind, id, name: row.name, ym, days, totals: { worked: v.filter((x) => ['in', 'out', 'extra'].includes(x.status)).length, absent: v.filter((x) => x.status === 'absent').length, late: v.filter((x) => x.late > 0).length, sessions: v.reduce((n, x) => n + x.sessions, 0), done: v.reduce((n, x) => n + x.done, 0) } };
  },
  // permanent journal: month grid of event counts + everything that happened on a day (audit log never expires)
  historyMonth({ ym }) {
    const [a, b] = [`${ym}-01`, `${ym}-31`]; const ts = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getTime(); };
    const rows = this.db.all('SELECT ts,action FROM audit_log WHERE ts>=? AND ts<?', ts(a), ts(a) + 32 * 864e5); const out = {};
    for (const r of rows) { const d = new Date(r.ts); const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; if (!k.startsWith(ym)) continue; const o = out[k] || (out[k] = { total: 0, patients: 0, doctors: 0, staff: 0 }); o.total++; if (/^doctor\./.test(r.action)) o.doctors++; else if (/^staff\.(in|out)$/.test(r.action)) o.staff++; else o.patients++; }
    return { ym, days: out };
  },
  historyDay({ date, scope = 'all' }) {
    const [y, m, d] = date.split('-').map(Number); const from = new Date(y, m - 1, d).getTime(); const rows = this.db.all('SELECT * FROM audit_log WHERE ts>=? AND ts<? ORDER BY ts', from, from + 864e5).filter((r) => scope === 'all' || (scope === 'doctors' ? /^doctor\./.test(r.action) : scope === 'staff' ? /^staff\.(in|out)$/.test(r.action) : !/^(doctor\.|staff\.(in|out))/.test(r.action)));
    const snaps = this.db.all('SELECT id,ts,reason FROM day_snapshots WHERE date=? ORDER BY id', date).map((x) => ({ ...x }));
    return { date, events: rows.map((r) => ({ ts: r.ts, actor: r.actor, action: r.action, entity: r.entity, id: r.entity_id, detail: r.detail ? (() => { try { return JSON.parse(r.detail); } catch { return r.detail; } })() : null })), snapshots: snaps, staff: this.staffDay({ date }), doctors: this.db.all('SELECT a.*,d.name doctor FROM doctor_appointments a LEFT JOIN doctors d ON d.id=a.doctor_id WHERE a.date=? ORDER BY a.doctor_id,a.seq', date).map((a) => ({ doctor: a.doctor, seq: a.seq, patient: a.patient_name, status: a.status, wait: a.wait_seconds, consult: a.consult_seconds })) };
  },
};

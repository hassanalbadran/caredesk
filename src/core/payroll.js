'use strict';
// Payroll: one cycle per month (default 25th -> 24th), every figure explained line by line.
//   net = base earned (pro-rated) + overtime + bonuses - absences - unpaid leave - late arrivals - manual deductions - advances (+ rounding)
// Mixed into Service.prototype. Amounts are whole currency units (IQD has no sub-unit in daily use).
const { addDays, diffDays } = require('./util');
const pad = (n) => String(n).padStart(2, '0');
const POLICY = { cycleStart: 25, graceMin: 10, lateMode: 'minute', absentDeduct: true, dayBasis: 'workdays', overtimeMultiplier: 1.5, round: 250 };
const TYPES = ['overtime', 'bonus', 'deduction', 'advance'];
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const clampDay = (y, m, d) => Math.min(d, new Date(y, m, 0).getDate());

module.exports = {
  payrollPolicy() { return { ...POLICY, ...(this.getSettings().payroll || {}) }; },
  savePayrollPolicy({ patch }, actor) {
    const cur = this.payrollPolicy(); const n = { ...cur };
    for (const [k, v] of Object.entries(patch || {})) {
      if (!(k in POLICY)) continue;
      if (k === 'cycleStart') n[k] = Math.min(28, Math.max(1, Math.round(+v) || 25));
      else if (k === 'lateMode') n[k] = v === 'none' ? 'none' : 'minute';
      else if (k === 'dayBasis') n[k] = v === '30' ? '30' : 'workdays';
      else if (k === 'absentDeduct') n[k] = !!v;
      else n[k] = Math.max(0, +v || 0);
    }
    this.db.saveSettings({ payroll: n }); this._log(actor, 'payroll.policy', 'settings', null, patch); return n;
  },
  // cycle labelled "2026-12" runs from the 25th of November to the 24th of December
  payrollCycle(ym) {
    const [y, m] = ym.split('-').map(Number); const cs = this.payrollPolicy().cycleStart; const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1;
    const from = cs === 1 ? iso(y, m, 1) : iso(py, pm, clampDay(py, pm, cs)); const to = cs === 1 ? iso(y, m, new Date(y, m, 0).getDate()) : iso(y, m, clampDay(y, m, cs - 1));
    return { ym, from, to, days: diffDays(from, to) + 1 };
  },
  staffPayGet({ kind, id }) { return this.db.get('SELECT * FROM staff_pay WHERE kind=? AND staff_id=?', kind, id) || { kind, staff_id: id, base: 0, hire_date: null, end_date: null, note: '' }; },
  staffPaySave({ kind, id, base, hire_date = null, end_date = null, note = '' }, actor) {
    if (!this._staffRow(kind, id)) throw new Error('not found'); const b = Math.max(0, Math.round(+base || 0));
    const ex = this.db.get('SELECT id FROM staff_pay WHERE kind=? AND staff_id=?', kind, id);
    if (ex) this.db.run('UPDATE staff_pay SET base=?,hire_date=?,end_date=?,note=? WHERE id=?', b, hire_date || null, end_date || null, note, ex.id);
    else this.db.run('INSERT INTO staff_pay(kind,staff_id,base,hire_date,end_date,note) VALUES(?,?,?,?,?,?)', kind, id, b, hire_date || null, end_date || null, note);
    this._log(actor, 'payroll.pay', kind, id, { base: b }); return this.staffPayGet({ kind, id });
  },
  _cycleClosed(ym) { return !!this.db.get('SELECT 1 x FROM pay_runs WHERE ym=? LIMIT 1', ym); },
  _ymOfDate(date) { const cs = this.payrollPolicy().cycleStart; const [y, m, d] = date.split('-').map(Number); if (cs === 1 || d < cs) return `${y}-${pad(m)}`; return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; },
  payAdjustSave({ id, kind, staff_id, date = this.today(), type, amount = null, hours = null, note = '' }, actor) {
    if (!TYPES.includes(type)) throw new Error('bad type'); if (!this._staffRow(kind, staff_id)) throw new Error('not found');
    if (this._cycleClosed(this._ymOfDate(date))) throw Object.assign(new Error('cycle closed'), { code: 'CYCLE_CLOSED' });
    const a = amount === null || amount === '' ? null : Math.round(+amount); const hr = hours === null || hours === '' ? null : +hours;
    if (a === null && hr === null) throw new Error('amount or hours'); if ((a !== null && !(a >= 0)) || (hr !== null && !(hr >= 0))) throw new Error('bad number');
    const by = actor ? actor.name : '';
    if (id) this.db.run('UPDATE pay_adjust SET date=?,type=?,amount=?,hours=?,note=? WHERE id=?', date, type, a, hr, note, id);
    else id = this.db.run('INSERT INTO pay_adjust(kind,staff_id,date,type,amount,hours,note,by,ts) VALUES(?,?,?,?,?,?,?,?,?)', kind, staff_id, date, type, a, hr, note, by, this.now()).lastInsertRowid;
    this._log(actor, 'payroll.adjust', kind, staff_id, { type, amount: a, hours: hr, date }); return { ok: true, id: Number(id) };
  },
  payAdjustDelete({ id }, actor) {
    const r = this.db.get('SELECT * FROM pay_adjust WHERE id=?', id); if (!r) return { ok: true }; if (this._cycleClosed(this._ymOfDate(r.date))) throw Object.assign(new Error('cycle closed'), { code: 'CYCLE_CLOSED' });
    this.db.run('DELETE FROM pay_adjust WHERE id=?', id); this._log(actor, 'payroll.adjust.del', r.kind, r.staff_id, { type: r.type, amount: r.amount }); return { ok: true };
  },
  // leave days: one row per day; "paid" costs nothing, "unpaid" costs a day's pay
  leaveSave({ kind, staff_id, from, to = null, type = 'paid', note = '' }, actor) {
    if (!['paid', 'unpaid'].includes(type)) throw new Error('bad type'); if (!this._staffRow(kind, staff_id)) throw new Error('not found'); const end = to || from; if (end < from) throw new Error('bad range');
    if (diffDays(from, end) > 62) throw new Error('range too long'); let n = 0;
    for (let d = from; d <= end; d = addDays(d, 1)) { if (this._cycleClosed(this._ymOfDate(d))) throw Object.assign(new Error('cycle closed'), { code: 'CYCLE_CLOSED' }); }
    this.db.tx(() => { for (let d = from; d <= end; d = addDays(d, 1)) { const ex = this.db.get('SELECT id FROM staff_leave WHERE kind=? AND staff_id=? AND date=?', kind, staff_id, d); if (ex) this.db.run('UPDATE staff_leave SET type=?,note=? WHERE id=?', type, note, ex.id); else this.db.run('INSERT INTO staff_leave(kind,staff_id,date,type,note,by) VALUES(?,?,?,?,?,?)', kind, staff_id, d, type, note, actor ? actor.name : ''); n++; } });
    this._log(actor, 'payroll.leave', kind, staff_id, { from, to: end, type }); return { ok: true, days: n };
  },
  leaveDelete({ id }, actor) {
    const r = this.db.get('SELECT * FROM staff_leave WHERE id=?', id); if (!r) return { ok: true }; if (this._cycleClosed(this._ymOfDate(r.date))) throw Object.assign(new Error('cycle closed'), { code: 'CYCLE_CLOSED' });
    this.db.run('DELETE FROM staff_leave WHERE id=?', id); this._log(actor, 'payroll.leave.del', r.kind, r.staff_id, { date: r.date }); return { ok: true };
  },

  // The full explanation for one person and one cycle.
  payrollStaff({ kind, id, ym }) {
    const row = this._staffRow(kind, id); if (!row) throw new Error('not found');
    const pol = this.payrollPolicy(); const cyc = this.payrollCycle(ym); const pay = this.staffPayGet({ kind, id }); const base = pay.base || 0; const today = this.today();
    const warnings = []; if (!base) warnings.push('no_base');
    const snap = this.db.get('SELECT data FROM pay_runs WHERE ym=? AND kind=? AND staff_id=?', ym, kind, id);
    if (snap) { const o = JSON.parse(snap.data); o.closed = true; return o; }
    // scheduled days in the full cycle -> day rate; effective days (hire / leave date) -> pro-rating
    const all = []; for (let d = cyc.from; d <= cyc.to; d = addDays(d, 1)) all.push({ date: d, ranges: this._staffRanges(kind, row, d) });
    const scheduled = all.filter((x) => x.ranges.length); const fullWork = scheduled.length;
    const effFrom = pay.hire_date && pay.hire_date > cyc.from ? pay.hire_date : cyc.from; const effTo = pay.end_date && pay.end_date < cyc.to ? pay.end_date : cyc.to;
    const inEff = (d) => d >= effFrom && d <= effTo; const effWork = scheduled.filter((x) => inEff(x.date)).length; const effCal = effTo >= effFrom ? diffDays(effFrom, effTo) + 1 : 0;
    const factor = fullWork ? effWork / fullWork : effCal / cyc.days;
    const divisor = pol.dayBasis === '30' ? 30 : (fullWork || 30); const dayRate = base / divisor;
    const avgDayMin = fullWork ? scheduled.reduce((s, x) => s + x.ranges.reduce((a, [p, q]) => a + (q - p), 0), 0) / fullWork : 480; const hourRate = dayRate / (avgDayMin / 60 || 8);
    const leaves = new Map(this.db.all('SELECT * FROM staff_leave WHERE kind=? AND staff_id=? AND date>=? AND date<=?', kind, id, cyc.from, cyc.to).map((r) => [r.date, r]));
    const att = this.db.all('SELECT * FROM staff_attendance WHERE kind=? AND staff_id=? AND date>=? AND date<=? ORDER BY in_at', kind, id, cyc.from, cyc.to); const attBy = {}; for (const a of att) (attBy[a.date] || (attBy[a.date] = [])).push(a);
    const days = []; let absentDays = 0, unpaidDays = 0, paidLeave = 0, lateMin = 0, lateAmt = 0, shiftMissAmt = 0, shiftMissMin = 0, extraMin = 0;
    for (const x of all) {
      if (!inEff(x.date) || !x.ranges.length) { if (leaves.has(x.date) && inEff(x.date)) days.push({ date: x.date, status: 'leave_off', leave: leaves.get(x.date).type }); continue; }
      const dayMin = x.ranges.reduce((s, [p, q]) => s + (q - p), 0); const minRate = dayRate / dayMin; const a = attBy[x.date] || []; const lv = leaves.get(x.date); const d = { date: x.date, status: 'ok', late: 0, miss: 0, leave: lv ? lv.type : null };
      if (x.date > today) { d.status = 'future'; days.push(d); continue; }
      if (!a.length) {
        if (lv) { d.status = lv.type === 'paid' ? 'paid_leave' : 'unpaid_leave'; if (lv.type === 'paid') paidLeave++; else unpaidDays++; }
        else if (x.date === today) d.status = 'pending';
        else { d.status = 'absent'; absentDays++; }
        days.push(d); continue;
      }
      let first = true;
      for (const [p, q] of x.ranges) {
        const hit = a.find((r) => { const m = this._minOf(r.in_at); return m >= p - 180 && m <= q; });
        if (!hit) { if (x.date < today) { const mm = q - p; d.miss += mm; shiftMissMin += mm; shiftMissAmt += mm * minRate; } continue; }
        const late = Math.max(0, this._minOf(hit.in_at) - p); if (late > pol.graceMin && pol.lateMode === 'minute') { d.late += late; lateMin += late; lateAmt += late * minRate; }
        if (hit.out_at) { const over = this._minOf(hit.out_at) - q; if (over >= 30 && p === x.ranges[x.ranges.length - 1][0]) extraMin += over; }
        first = false;
      }
      if (d.late) d.status = 'late'; if (d.miss && !d.late) d.status = 'short'; days.push(d);
    }
    // adjustments inside the cycle
    const adj = this.db.all('SELECT * FROM pay_adjust WHERE kind=? AND staff_id=? AND date>=? AND date<=? ORDER BY date,id', kind, id, cyc.from, cyc.to);
    const items = adj.map((r) => { let amount = r.amount; if (amount === null && r.hours !== null) amount = Math.round(r.hours * hourRate * (r.type === 'overtime' ? pol.overtimeMultiplier : 1)); return { id: r.id, date: r.date, type: r.type, hours: r.hours, amount: amount || 0, note: r.note, by: r.by }; });
    const sum = (t) => items.filter((i) => i.type === t).reduce((s, i) => s + i.amount, 0); const R = (v) => Math.round(v);
    const lines = []; const baseEarned = R(base * factor);
    lines.push({ key: 'base', amount: baseEarned, sign: 1, base, factor, effWork, fullWork, effDays: effCal, cycleDays: cyc.days });
    if (sum('overtime')) lines.push({ key: 'overtime', amount: sum('overtime'), sign: 1, items: items.filter((i) => i.type === 'overtime') });
    if (sum('bonus')) lines.push({ key: 'bonus', amount: sum('bonus'), sign: 1, items: items.filter((i) => i.type === 'bonus') });
    if (absentDays && !att.length) warnings.push('no_attendance'); // nothing was ever recorded for this person this cycle: that is missing data, not a month of absence
    if (att.length && absentDeductible(pol, absentDays)) lines.push({ key: 'absent', amount: R(absentDays * dayRate), sign: -1, days: absentDays, dayRate: R(dayRate) });
    if (unpaidDays) lines.push({ key: 'unpaid_leave', amount: R(unpaidDays * dayRate), sign: -1, days: unpaidDays, dayRate: R(dayRate) });
    if (lateAmt) lines.push({ key: 'late', amount: R(lateAmt), sign: -1, minutes: lateMin, grace: pol.graceMin });
    if (shiftMissAmt) lines.push({ key: 'short', amount: R(shiftMissAmt), sign: -1, minutes: shiftMissMin });
    if (sum('deduction')) lines.push({ key: 'deduction', amount: sum('deduction'), sign: -1, items: items.filter((i) => i.type === 'deduction') });
    if (sum('advance')) lines.push({ key: 'advance', amount: sum('advance'), sign: -1, items: items.filter((i) => i.type === 'advance') });
    const additions = lines.filter((l) => l.sign > 0).reduce((s, l) => s + l.amount, 0); const deductions = lines.filter((l) => l.sign < 0).reduce((s, l) => s + l.amount, 0);
    let net = additions - deductions; const step = pol.round || 0; const rounded = step > 1 ? Math.round(net / step) * step : net; if (rounded !== net) lines.push({ key: 'rounding', amount: Math.abs(rounded - net), sign: rounded > net ? 1 : -1, step });
    if (rounded < 0) warnings.push('negative'); net = rounded;
    return { kind, id, name: row.name, ym, period: { from: cyc.from, to: cyc.to }, currency: this.getSettings().currency || '', base, hire_date: pay.hire_date, end_date: pay.end_date, factor, dayRate: R(dayRate), hourRate: R(hourRate), lines, totals: { additions, deductions, net }, days, items, info: { extraMin, absentDays, unpaidDays, paidLeave, lateMin }, warnings, closed: false };
  },
  payrollMonth({ ym }) {
    const rows = this.staffList().filter((s) => s.active !== 0 || this.db.get('SELECT 1 x FROM staff_pay WHERE kind=? AND staff_id=? AND base>0', s.kind, s.id)).map((s) => this.payrollStaff({ kind: s.kind, id: s.id, ym }));
    const tot = rows.reduce((a, r) => { a.net += r.totals.net; a.additions += r.totals.additions; a.deductions += r.totals.deductions; return a; }, { net: 0, additions: 0, deductions: 0 });
    return { ym, cycle: this.payrollCycle(ym), closed: this._cycleClosed(ym), rows, totals: tot, currency: this.getSettings().currency || '', policy: this.payrollPolicy() };
  },
  // closing freezes every figure of the cycle (later edits to rates or attendance no longer change what was paid)
  payrollClose({ ym }, actor) {
    if (this._cycleClosed(ym)) return { ok: true, already: true }; const m = this.payrollMonth({ ym }); const ts = this.now();
    this.db.tx(() => { for (const r of m.rows) { const snap = { ...r, closed: true }; this.db.run('INSERT INTO pay_runs(ym,kind,staff_id,net,data,closed_at,by) VALUES(?,?,?,?,?,?,?)', ym, r.kind, r.id, r.totals.net, JSON.stringify(snap), ts, actor ? actor.name : ''); } });
    this._log(actor, 'payroll.close', 'payroll', ym, { net: m.totals.net, people: m.rows.length }); return { ok: true, net: m.totals.net };
  },
  payrollReopen({ ym }, actor) { this.db.run('DELETE FROM pay_runs WHERE ym=?', ym); this._log(actor, 'payroll.reopen', 'payroll', ym, {}); return { ok: true }; }
};
function absentDeductible(pol, n) { return n > 0 && pol.absentDeduct; }

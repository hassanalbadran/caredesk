'use strict';
// Date/time helpers. All dates are ISO 'YYYY-MM-DD' strings, times 'HH:MM'. UTC math avoids DST/timezone drift.
const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const fromMin = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay(); // 0=Sunday
const diffDays = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
const todayISO = (now = Date.now()) => {
  const d = new Date(now); // local calendar date of the machine
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const monthRange = (ym) => { // 'YYYY-MM' -> [first,last]
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`];
};
const overlap = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;
const json = (v, d) => { try { return v == null ? d : JSON.parse(v); } catch { return d; } };
// Working time of a therapist/doctor on one date: [[startMin,endMin],...]. `schedule` = {"0":[["09:00","13:00"],["16:00","20:00"]],...} (0=Sunday) wins;
// without it the old fields apply (therapist days+start/end, doctor days_off+start/end). dayWin = {open,close} of the centre (minutes) or null when closed.
const parse = (v, f) => { if (v && typeof v === 'object') return v; try { return v ? JSON.parse(v) : f; } catch { return f; } };
function workRanges(row, date, dayWin, kind = 'therapist') {
  const sc = parse(row && row.schedule, null);
  if (sc && Object.keys(sc).length) return (sc[dow(date)] || []).map(([a, b]) => [toMin(a), toMin(b)]).filter(([a, b]) => b > a);
  if (!dayWin) return [];
  if (kind === 'doctor') { const off = parse(row.days_off, []).map(Number); if (off.includes(dow(date))) return []; } else { const d = parse(row.days, []).map(Number); if (d.length && !d.includes(dow(date))) return []; }
  return [[row.start ? toMin(row.start) : dayWin.open, row.end ? toMin(row.end) : dayWin.close]];
}
module.exports = { workRanges, toMin, fromMin, addDays, dow, diffDays, todayISO, monthRange, overlap, json };

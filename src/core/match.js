'use strict';
// Patient matching for call-centre bookings: exact phone first, then a forgiving name comparison (2-part vs 3-part names, small typos).
const { sameNumber } = require('./callerid');

function norm(s) {
  let x = String(s || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي').replace(/[^\p{L}\p{N}\s]/gu, ' ');
  x = x.replace(/(^|\s)(عبد|ابو|ام)\s+(?=\S)/g, '$1$2'); // "عبد الله" == "عبدالله"
  return x.split(/\s+/).filter(Boolean);
}
function lev(a, b) {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function tokSim(a, b) {
  if (a === b) return 1; const m = Math.min(a.length, b.length); if (m < 4) return 0;
  const d = lev(a, b); if (d <= 1) return 0.85; if (d <= 2 && m >= 7) return 0.7; return 0;
}
// 0..1. Every token of the shorter name must be found in the longer one; a different first name or a different token count costs a little.
function nameScore(a, b) {
  const x = norm(a), y = norm(b); if (!x.length || !y.length) return 0; if (x.join(' ') === y.join(' ')) return 1;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x]; if (s.length < 2) return 0; // a single word is far too ambiguous
  const used = new Set(); let sum = 0;
  for (const tk of s) { let best = 0, at = -1; l.forEach((u, i) => { if (used.has(i)) return; const v = tokSim(tk, u); if (v > best) { best = v; at = i; } }); if (best < 0.7) return 0; used.add(at); sum += best; }
  let sc = sum / s.length; if (tokSim(s[0], l[0]) < 0.7) sc *= 0.75; if (s.length !== l.length) sc *= 0.92; return +sc.toFixed(3);
}
// patients: [{id,name,phone,phone2,age}] -> { mode:'phone'|'name'|'none', auto:id|null, matches:[{id,name,phone,age,score,by}] }
function matchPatients(patients, { name = '', phone = '' }) {
  const row = (p, by) => ({ id: p.id, name: p.name, phone: p.phone || p.phone2 || '', age: p.age == null ? null : p.age, status: p.status, score: nameScore(name, p.name), by });
  if (String(phone || '').replace(/\D/g, '').length >= 5) {
    const hit = patients.filter((p) => sameNumber(p.phone, phone) || sameNumber(p.phone2, phone)).map((p) => row(p, 'phone')).sort((a, b) => b.score - a.score || a.id - b.id);
    if (hit.length) return { mode: 'phone', auto: hit.length === 1 ? hit[0].id : null, matches: hit.slice(0, 10) };
  }
  const by = patients.map((p) => row(p, 'name')).filter((r) => r.score >= 0.6).sort((a, b) => b.score - a.score || a.id - b.id).slice(0, 5);
  return by.length ? { mode: 'name', auto: null, matches: by } : { mode: 'none', auto: null, matches: [] };
}
// Which existing patient is the person of a doctor booking? Returns an id, or null for "a new person".
function pickPatient(patients, { name = '', phone = '' }) {
  const x = norm(name); if (!x.length) return null; const key = x.join(' ');
  const rows = patients.map((p) => { const y = norm(p.name); return { p, y, sc: nameScore(name, p.name), same: y.join(' ') === key }; });
  const best = (list) => (list.length ? list.sort((a, b) => b.sc - a.sc || a.p.id - b.p.id)[0].p.id : null);
  const hasPhone = String(phone || '').replace(/\D/g, '').length >= 7;
  const sameNo = (p) => sameNumber(p.phone, phone) || sameNumber(p.phone2, phone);
  if (hasPhone) { // a family often shares one number: the name has to agree too
    const fit = best(rows.filter((r) => sameNo(r.p) && (r.sc >= 0.6 || r.same || ((x.length === 1 || r.y.length === 1) && r.y[0] === x[0]))));
    if (fit) return fit;
  }
  if (x.length < 2) return null; // one word is far too ambiguous without the number
  const conflict = (p) => hasPhone && !!(p.phone || p.phone2) && !sameNo(p);
  const exact = best(rows.filter((r) => r.same && (x.length >= 3 || !conflict(r.p))));
  if (exact) return exact;
  const near = rows.filter((r) => x.length >= 3 && r.sc >= 0.85 && !conflict(r.p));
  return near.length === 1 ? near[0].p.id : null;
}
module.exports = { norm, nameScore, matchPatients, pickPatient };

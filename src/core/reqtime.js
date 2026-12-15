'use strict';
// Pull a requested time ("5:30", "الساعة 5 مساءً", "at 4pm") out of free text typed by the call centre. Returns 'HH:MM' or null.
const AR = '٠١٢٣٤٥٦٧٨٩';
function parseRequestedTime(text, { openHour = 8 } = {}) {
  const s = String(text || '').replace(/[٠-٩]/g, (c) => AR.indexOf(c)).replace(/[،,]/g, ' ');
  const pm = /(مساء|مساءا|عصرا|عصر|ظهرا|ظهر|بعد الظهر|ليلا|pm|p\.m)/i.test(s), am = /(صباحا|صباح|فجرا|am|a\.m)/i.test(s);
  let m = s.match(/(\d{1,2})\s*[:٫.]\s*(\d{2})/);
  let h, mi = 0;
  if (m) { h = Number(m[1]); mi = Number(m[2]); } else {
    m = s.match(/(?:الساعة|ساعة|الساعه|at|@)\s*(\d{1,2})(?:\s*(?:و\s*)?(نصف|ونصف|ربع|وربع))?/i) || s.match(/(\d{1,2})\s*(?:pm|am|مساء|صباحا|عصرا|ظهرا)/i);
    if (!m) return null; h = Number(m[1]); if (m[2]) mi = /نصف/.test(m[2]) ? 30 : 15;
  }
  if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi < 60)) return null;
  if (pm && h < 12) h += 12; else if (!am && !pm && h > 0 && h < Math.max(openHour, 7)) h += 12; // "5" in a clinic that opens at 8 means 17:00
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}
module.exports = { parseRequestedTime };

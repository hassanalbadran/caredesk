'use strict';
/* Availability picker: month with a load dot per day (green plenty / yellow limited / red almost full) + clickable time chips for the chosen day.
   Used inside the package rows of the patient window and the manual calendar arrangement window, so the secretary never has to leave them to check the calendar. */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  'av.title': 'التوفر', 'av.pickDay': 'اختر يوماً لعرض الأوقات المتاحة', 'av.closed': 'اليوم مغلق (عطلة أو خارج أيام العمل)', 'av.noSlots': 'لا توجد أوقات تتسع لهذه المدة في هذا اليوم', 'av.key': 'أخضر: متاح، أصفر: محدود، أحمر: شبه ممتلئ', 'av.busy': 'مشغول: يتداخل مع حجز موجود',
  'av.dur': 'المدة (دقيقة)', 'av.durHint': 'الافتراضي حسب نوع الجلسة', 'av.overlap': 'ملاحظة: هذه الجلسة ({n} د) تتداخل مع حجوزات موجودة. سينتظر المريض.', 'av.block': 'ملاحظة: الوقت يتداخل مع وقت محجوب.', 'av.outside': 'ملاحظة: الوقت خارج ساعات العمل.', 'av.offDay': 'ملاحظة: اليوم مغلق.', 'av.thOff': 'ملاحظة: المعالج غير متاح في هذا الوقت.', 'av.long': 'مدة أطول من المعتاد ({n} د)', 'av.check': 'عرض التوفر',
}, {
  'av.title': 'Availability', 'av.pickDay': 'Pick a day to see the free times', 'av.closed': 'Closed (holiday or non-working day)', 'av.noSlots': 'No time fits this duration on this day', 'av.key': 'Green: plenty, yellow: limited, red: almost full', 'av.busy': 'Busy: overlaps an existing booking',
  'av.dur': 'Duration (min)', 'av.durHint': 'Defaults to the session type', 'av.overlap': 'Note: this session ({n} min) overlaps existing bookings. The patient will wait.', 'av.block': 'Note: the time overlaps blocked time.', 'av.outside': 'Note: the time is outside working hours.', 'av.offDay': 'Note: the day is closed.', 'av.thOff': 'Note: the therapist is not available at this time.', 'av.long': 'Longer than usual ({n} min)', 'av.check': 'Show availability',
});
const isOpen = (iso) => { const hr = CD.S.hours && CD.S.hours[new Date(iso + 'T12:00:00').getDay()]; return !!(hr && hr.on) && !(CD.S.holidays || []).some((x) => x.date === iso); };

// o: { get() -> {typeId, deviceId, therapistId, patientId, duration}, date, time, calendar (default true), onPick({date, time}) }
CD.availPicker = (o) => {
  const today = CD.iso(); const st = { date: o.date || '', time: o.time || '' };
  const cur = new Date((st.date && st.date >= today ? st.date : today) + 'T12:00:00'); cur.setDate(1);
  const loads = new Map(); let seq = 0;
  const cal = h('.av-cal'), chips = h('.av-chips'), note = h('small.dim.av-note');
  const root = h('.av', o.calendar === false ? null : cal, note, chips);
  const loadMonth = () => {
    const y = cur.getFullYear(), m = cur.getMonth(), n = new Date(y, m + 1, 0).getDate(); const ds = [];
    for (let d = 1; d <= n; d++) { const iso = CD.iso(new Date(y, m, d, 12)); if (iso >= today && !loads.has(iso) && isOpen(iso)) ds.push(iso); }
    if (ds.length) { ds.forEach((d) => loads.set(d, 'green')); CD.call('dayLoads', { dates: ds }).then((r) => { ds.forEach((d) => loads.set(d, (r[d] || {}).level || 'green')); drawCal(); }).catch(() => {}); }
  };
  const drawCal = () => {
    if (o.calendar === false) return; loadMonth();
    const y = cur.getFullYear(), m = cur.getMonth(), lead = new Date(y, m, 1).getDay(), n = new Date(y, m + 1, 0).getDate(); const cells = [];
    for (let i = 0; i < 7; i++) cells.push(h('.av-dn', new Date(2023, 0, 1 + i).toLocaleDateString(CD.lang === 'ar' ? 'ar-IQ' : 'en-GB', { weekday: 'narrow' })));
    for (let i = 0; i < lead; i++) cells.push(h('span'));
    for (let d = 1; d <= n; d++) {
      const iso = CD.iso(new Date(y, m, d, 12)); const off = iso < today || !isOpen(iso); const lv = off ? 'closed' : (loads.get(iso) || 'green');
      cells.push(h('button.av-d', { type: 'button', disabled: off, class: (iso === st.date ? 'on ' : '') + (iso === today ? 'today' : ''), title: off ? '' : CD.lvText(lv), onclick: () => pick(iso, '') }, String(d), h('i.av-dot', { class: 'lv-' + lv })));
    }
    const nav = (k) => { cur.setMonth(cur.getMonth() + k); drawCal(); };
    CD.mount(cal, h('.av-hd', h('button.btn.ico.sm', { type: 'button', onclick: () => nav(CD.lang === 'ar' ? 1 : -1), html: ic(CD.lang === 'ar' ? 'right' : 'left') }), h('b', cur.toLocaleDateString(CD.lang === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' })), h('button.btn.ico.sm', { type: 'button', onclick: () => nav(CD.lang === 'ar' ? -1 : 1), html: ic(CD.lang === 'ar' ? 'left' : 'right') })), h('.av-grid', cells), h('small.dim', t('av.key')));
  };
  const drawChips = async () => {
    if (!st.date) { note.textContent = t('av.pickDay'); return CD.mount(chips); }
    const mine = ++seq; const g = o.get();
    const r = await CD.call('daySlots', { date: st.date, typeId: g.typeId, deviceId: g.deviceId || null, therapistId: g.therapistId || null, patientId: g.patientId || null, duration: g.duration || undefined }).catch(() => null);
    if (mine !== seq || !r) return;
    if (!r.open) { note.textContent = t('av.closed'); return CD.mount(chips); }
    if (!r.slots.length) { note.textContent = t('av.noSlots'); return CD.mount(chips); }
    note.textContent = `${CD.fmtD(st.date)} · ${r.duration} ${CD.lang === 'ar' ? 'د' : 'min'} · ${t('av.busy')}`;
    CD.mount(chips, r.slots.map((s) => h('button.av-chip', { type: 'button', class: (s.busy ? 'busy ' : '') + (s.time === st.time ? 'on' : ''), title: s.busy ? t('av.busy') : '', onclick: () => pick(st.date, s.time) }, CD.fmtT(s.time))));
  };
  const pick = (date, time) => { st.date = date; if (time !== undefined) st.time = time; drawCal(); drawChips(); if (o.onPick) o.onPick({ date: st.date, time: st.time }); };
  root.setDate = (date) => { st.date = date; if (date) { const d = new Date(date + 'T12:00:00'); if (d.getMonth() !== cur.getMonth() || d.getFullYear() !== cur.getFullYear()) { cur.setFullYear(d.getFullYear(), d.getMonth(), 1); } } drawCal(); drawChips(); };
  root.setTime = (time) => { st.time = time || ''; drawChips(); };
  root.refresh = () => { drawCal(); drawChips(); };
  drawCal(); drawChips(); return root;
};

// Non-blocking warning for a chosen date/time/duration: resolves to a pill element (or null when nothing overlaps)
CD.overlapNote = async ({ date, time, typeId, deviceId, therapistId, patientId, duration }) => {
  if (!date || !time || !typeId) return null;
  const r = await CD.call('slotCheck', { date, time, typeId, deviceId: deviceId || null, therapistId: therapistId || null, patientId: patientId || null, duration: duration || undefined }).catch(() => null);
  if (!r || r.ok) return null;
  const k = r.issues.map((i) => i.kind); const n = duration || '';
  const msg = k.some((x) => x.endsWith('_overlap') && x !== 'block_overlap') ? t('av.overlap', { n: n || '' }) : k.includes('block_overlap') ? t('av.block') : k.includes('off_day') ? t('av.offDay') : k.includes('outside_hours') ? t('av.outside') : k.includes('therapist_off') ? t('av.thOff') : null;
  return msg ? h('span.pill.warn', ic('warn', 's'), msg) : null;
};

// Small clock mark for a session that runs longer than its type's standard length (null when it does not)
CD.longMark = (b) => {
  if (!b || !b.time || !b.end_time) return null; const ty = b.duration_min ? { duration_min: b.duration_min } : ((CD.catalogCache && CD.catalogCache.types) || []).find((x) => x.id === b.type_id); if (!ty || !ty.duration_min) return null;
  const [a1, a2] = b.time.split(':').map(Number), [b1, b2] = b.end_time.split(':').map(Number); const len = (b1 * 60 + b2) - (a1 * 60 + a2);
  return len > ty.duration_min ? h('span.av-long', { title: t('av.long', { n: len }), html: ic('clock', 's') }) : null;
};
})();

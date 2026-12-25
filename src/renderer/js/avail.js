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

// New-patient name guard: a similar name blocks Save until the user opens that profile or confirms a new person with a full 4-part name.
CD.addDict({ 'ng.exists': 'هذا الاسم موجود مسبقًا:', 'ng.sess': 'جلسة', 'ng.visits': 'زيارة طبيب', 'ng.same': 'هو نفس الشخص', 'ng.new': 'شخص جديد فعلاً', 'ng.four': 'اكتب الاسم الرباعي كاملًا (أربعة أجزاء) للمتابعة.', 'ng.exact': 'يوجد مراجع بنفس الاسم تمامًا. أضف ما يميّزه أو افتح ملفه.', 'ng.blocked': 'الاسم مشابه لمراجع موجود — أكّد أنه شخص جديد أو افتح ملفه.', 'ng.q': 'هل تقصد نفس الشخص؟' },
  { 'ng.exists': 'This name already exists:', 'ng.sess': 'sessions', 'ng.visits': 'doctor visits', 'ng.same': 'Same person', 'ng.new': 'Really a new person', 'ng.four': 'Type the full 4-part name to continue.', 'ng.exact': 'A patient with exactly this name exists. Add a distinguishing part or open their profile.', 'ng.blocked': 'The name is similar to an existing patient — confirm a new person or open their profile.', 'ng.q': 'Do you mean the same person?' });
CD.nameGuard = (input, { excludeId = null, onSame, onChange } = {}) => {
  const box = h('div', { style: { display: 'grid', gap: '8px' } }); let matches = [], confirmed = false, seq = 0, timer = null;
  const toks = () => String(input.value || '').trim().split(/\s+/).filter(Boolean).length;
  const ok = () => !matches.length || (confirmed && toks() >= 4 && !matches.some((m) => m.exact));
  const draw = () => {
    if (!matches.length) { CD.mount(box, []); onChange && onChange(true); return; }
    const exact = matches.some((m) => m.exact), need4 = confirmed && toks() < 4;
    CD.mount(box, [h('.card.ins.ng', { style: { padding: '10px', display: 'grid', gap: '8px', border: '1px solid var(--bad, #c0392b)' } },
      ...matches.map((m) => h('div', { style: { display: 'grid', gap: '6px' } },
        h('.row.wrap', { style: { gap: '8px', alignItems: 'center' } }, ic('warn', 's'), h('span', `${t('ng.exists')} `, h('b', m.name), ` — ${m.phone || '—'} — ${m.sessions} ${t('ng.sess')}${m.visits ? ` — ${m.visits} ${t('ng.visits')}` : ''}`)),
        h('small.dim', t('ng.q')),
        h('.row.wrap', { style: { gap: '8px' } }, h('button.btn.sm.pri', { onclick: () => onSame && onSame(m.id) }, ic('users', 's'), t('ng.same')), confirmed ? null : h('button.btn.sm', { onclick: () => { confirmed = true; draw(); input.focus(); } }, t('ng.new'))))),
      exact ? h('small', { style: { color: 'var(--bad, #c0392b)' } }, t('ng.exact')) : (need4 ? h('small', { style: { color: 'var(--bad, #c0392b)' } }, t('ng.four')) : (!confirmed ? h('small', { style: { color: 'var(--bad, #c0392b)' } }, t('ng.blocked')) : null)))]);
    onChange && onChange(ok());
  };
  const run = async () => { const my = ++seq; const v = input.value.trim(); if (v.split(/\s+/).filter(Boolean).length < 2) { matches = []; confirmed = false; draw(); return; } const r = await CD.call('similarPatients', { name: v, excludeId }).catch(() => ({ matches: [] })); if (my !== seq) return; matches = r.matches || []; if (!matches.length) confirmed = false; draw(); };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); if (matches.length) draw(); });
  return { el: box, ok, check: run, state: () => ({ matches, confirmed }) };
};
})();

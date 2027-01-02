'use strict';
/* Right-click building blocks shared by the floor, today list, patients list, calendar and therapist profiles. */
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'mn.assignedArr': 'تم التوكيل وتسجيل الحضور' }, { 'mn.assignedArr': 'Assigned and marked as arrived' });
CD.addDict({
  'mn.assign': 'تعيين لمعالج', 'mn.unassigned': 'بدون معالج', 'mn.assigned': 'تم التعيين', 'mn.tag': 'إضافة وسم طبي', 'mn.noTags': 'لا توجد وسوم', 'mn.tagDone': 'تم تحديث الوسوم', 'mn.note': 'إضافة ملاحظة', 'mn.noteTitle': 'ملاحظة الجلسة', 'mn.noteSaved': 'حُفظت الملاحظة',
  'mn.print': 'طباعة وصل', 'mn.archive': 'أرشفة المريض', 'mn.copy': 'نسخ الجلسة', 'mn.cut': 'قص الجلسة', 'mn.profile': 'ملف المريض', 'mn.copyPhone': 'نسخ رقم الهاتف',
  'mn.block': 'حجب وقت', 'mn.blockTitle': 'حجب وقت', 'mn.from': 'من', 'mn.to': 'إلى', 'mn.reason': 'السبب (اختياري)', 'mn.blocked': 'تم حجب الوقت', 'mn.unblock': 'إلغاء حجب هذا الوقت', 'mn.unblocked': 'أُلغي الحجب',
  'mn.holiday': 'إضافة عطلة لهذا اليوم', 'mn.holidayTitle': 'عطلة رسمية', 'mn.holidayDone': 'أُضيفت العطلة', 'mn.holidayOff': 'إلغاء عطلة هذا اليوم', 'mn.holidayOffDone': 'أُلغيت العطلة', 'mn.holidayWarn': 'في هذا اليوم {n} جلسة محجوزة، ستظهر ضمن التعارضات لتنقلها.',
  'mn.addHere': 'إضافة جلسة هنا', 'mn.assignPat': 'تعيين مريض', 'mn.assignPatDone': 'عُيّن {n} جلسة لـ {t}', 'mn.assignPatNone': 'لا توجد جلسات قادمة لهذا المريض', 'mn.schedule': 'عرض جدول المعالج', 'mn.copyDone': 'نُسخ'
}, {
  'mn.assign': 'Assign to therapist', 'mn.unassigned': 'No therapist', 'mn.assigned': 'Assigned', 'mn.tag': 'Add medical tag', 'mn.noTags': 'No tags yet', 'mn.tagDone': 'Tags updated', 'mn.note': 'Add note', 'mn.noteTitle': 'Session note', 'mn.noteSaved': 'Note saved',
  'mn.print': 'Print receipt', 'mn.archive': 'Archive patient', 'mn.copy': 'Copy session', 'mn.cut': 'Cut session', 'mn.profile': 'Patient profile', 'mn.copyPhone': 'Copy phone number',
  'mn.block': 'Block time', 'mn.blockTitle': 'Block time', 'mn.from': 'From', 'mn.to': 'To', 'mn.reason': 'Reason (optional)', 'mn.blocked': 'Time blocked', 'mn.unblock': 'Remove this block', 'mn.unblocked': 'Block removed',
  'mn.holiday': 'Add a holiday for this day', 'mn.holidayTitle': 'Holiday', 'mn.holidayDone': 'Holiday added', 'mn.holidayOff': 'Remove this day\'s holiday', 'mn.holidayOffDone': 'Holiday removed', 'mn.holidayWarn': 'This day has {n} booked session(s); they will show up as conflicts so you can move them.',
  'mn.addHere': 'Add session here', 'mn.assignPat': 'Assign patient', 'mn.assignPatDone': '{n} session(s) assigned to {t}', 'mn.assignPatNone': 'This patient has no upcoming sessions', 'mn.schedule': 'View therapist schedule', 'mn.copyDone': 'copied'
});
const cat = async () => CD.catalogCache || (CD.catalogCache = await CD.call('getCatalog'));
const settings = async () => { CD.S = await CD.call('getSettings'); return CD.S; };
const done = (fn) => (typeof fn === 'function' ? fn() : CD.refresh());

// ---- session / patient ------------------------------------------------------------------------------
CD.clipSession = (mode, b) => { CD.clip = { mode, id: b.id, name: b.patient_name }; CD.toast(`${b.patient_name} — ${t(mode === 'cut' ? 'ctx.clipCut' : 'ctx.clipCopy')}`); };
CD.noteDialog = ({ title, value = '', onSave }) => CD.dialog({ title, cls: 'sm', body: h('textarea.in#mn-note', { rows: 5, style: { width: '100%' } }, value),
  foot: (close) => [h('button.btn', { onclick: close }, t('cancel')), h('button.btn.pri', { onclick: () => CD.try(async () => { await onSave(document.getElementById('mn-note').value.trim()); close(); }) }, ic('save', 's'), t('save'))] });
const assignSub = (b, onDone) => { const cur = b.therapist_id || null; const list = ((CD.catalogCache || {}).therapists || []).filter((x) => x.active !== 0 && (!b.device_id || !(x.deviceIds || []).length || x.deviceIds.includes(b.device_id)));
  const go = (id) => CD.try(async () => { const r = await CD.call('updateBooking', { id: b.id, therapistId: id, assignArrive: true }); CD.toast(t(r && r.arrived ? 'mn.assignedArr' : 'mn.assigned')); done(onDone); });
  return { icon: 'steth', need: 'sessions.edit', label: t('mn.assign'), sub: [...list.map((x) => ({ icon: cur === x.id ? 'check' : null, label: x.name, onclick: () => go(x.id) })), { sep: 1 }, { icon: cur ? 'x' : 'check', label: t('mn.unassigned'), onclick: () => go(null) }] }; };
const tagSub = (patientId, current, onDone) => { const has = new Set((current || []).map((x) => x.id)); const all = ((CD.catalogCache || {}).tags || []).filter((x) => !x.system && x.mode !== 'auto');
  return { icon: 'tag', need: 'patients.tags', label: t('mn.tag'), sub: all.length ? all.map((g) => ({ icon: has.has(g.id) ? 'check' : null, label: CD.lang === 'en' && g.name_en ? g.name_en : g.name, onclick: () => CD.try(async () => { const ids = new Set(has); if (ids.has(g.id)) ids.delete(g.id); else ids.add(g.id); await CD.call('setPatientTags', { id: patientId, tagIds: [...ids] }); CD.toast(t('mn.tagDone')); done(onDone); }) })) : [{ label: t('mn.noTags'), disabled: true }] }; };
const archive = (patientId, onDone) => ({ need: 'patients.state', icon: 'archive', label: t('mn.archive'), danger: true, onclick: async () => { if (await CD.confirm(t('archQ'), { danger: true })) CD.try(async () => { await CD.call('archivePatient', { id: patientId }); done(onDone); }); } });
// extra items for any booking row (the caller already has its own open / start / move items)
CD.sessionExtra = (b, onDone) => { cat();
  return [assignSub(b, onDone), tagSub(b.patient_id, b.tags, onDone), { icon: 'pencil', need: 'sessions.edit', label: t('mn.note'), onclick: () => CD.noteDialog({ title: `${t('mn.noteTitle')} — ${b.patient_name}`, value: b.note || '', onSave: async (note) => { await CD.call('updateBooking', { id: b.id, note }); CD.toast(t('mn.noteSaved')); done(onDone); } }) },
    { icon: 'printer', need: 'print', label: t('mn.print'), onclick: () => CD.printMenu(b.patient_id) }, archive(b.patient_id, onDone)]; };
// the full menu of a session row that has none of its own (the "today" list)
CD.sessionMenu = (b, { onDone } = {}) => [{ icon: 'users', label: t('mn.profile'), onclick: () => CD.openProfile(b.patient_id) }, { sep: 1 }, ...CD.sessionExtra(b, onDone), { sep: 1 },
  { icon: 'save', need: 'sessions.add', label: t('mn.copy'), onclick: () => CD.clipSession('copy', b) }, { icon: 'x', need: 'sessions.move', label: t('mn.cut'), onclick: () => CD.clipSession('cut', b) }];
CD.patientMenu = (p, { status = 'active', act, reload } = {}) => { cat(); return [
  { icon: 'users', label: t('mn.profile'), onclick: () => CD.openProfile(p.id) }, { icon: 'pencil', need: 'patients.edit', label: t('editAll'), onclick: () => CD.editPatient(p.id) }, p.phone && { icon: 'save', label: t('mn.copyPhone'), onclick: () => CD.sys('copyText', { text: p.phone }).then(() => CD.toast(`${p.phone} — ${t('mn.copyDone')}`)).catch(() => {}) },
  p.phone && { icon: 'chat', need: 'wa.send', label: t('wa'), onclick: () => CD.waPatient(p.id) }, p.phone && { icon: 'phone', label: t('call'), onclick: () => CD.callPatient(p.id) }, { sep: 1 },
  tagSub(p.id, p.tags, reload), { icon: 'printer', need: 'print', label: t('mn.print'), onclick: () => CD.printMenu(p.id) }, { sep: 1 },
  CD.can('patients.state') && (status === 'active' ? [{ icon: 'userx', label: t('drop'), onclick: () => act('dropPatient', p.id, 'dropQ') }, archive(p.id, reload)] : { icon: 'refresh', label: t('restore'), onclick: () => act('restorePatient', p.id) })].flat(); };

// ---- empty slot / day --------------------------------------------------------------------------------
const blockDialog = ({ date, hour = 9, onDone }) => { const pad = (n) => String(Math.max(0, Math.min(23, n))).padStart(2, '0') + ':00';
  const from = h('input.in', { type: 'time', value: pad(hour) }), to = h('input.in', { type: 'time', value: pad(hour + 1) }), why = h('input.in', { placeholder: t('mn.reason') });
  CD.dialog({ title: `${t('mn.blockTitle')} · ${CD.fmtD(date)}`, cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, h('.grid.g2', h('label.fld', h('span', t('mn.from')), from), h('label.fld', h('span', t('mn.to')), to)), why),
    foot: (close) => [h('button.btn', { onclick: close }, t('cancel')), h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('addBlock', { date, from: from.value, to: to.value, reason: why.value }); await settings(); close(); CD.toast(t('mn.blocked')); done(onDone); }) }, t('mn.block'))] }); };
const holidayDialog = ({ date, onDone }) => CD.try(async () => { const n = (await CD.call('listBookings', { date, showAll: true }).catch(() => [])).filter((x) => x.status !== 'cancelled').length; const why = h('input.in', { placeholder: t('mn.reason') });
  CD.dialog({ title: `${t('mn.holidayTitle')} · ${CD.fmtD(date)}`, cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, why, n ? h('small.dim', t('mn.holidayWarn', { n })) : null),
    foot: (close) => [h('button.btn', { onclick: close }, t('cancel')), h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('addHoliday', { date, reason: why.value }); await settings(); close(); CD.toast(t('mn.holidayDone')); done(onDone); }) }, t('mn.holiday'))] }); });
// closures of one day: block / unblock / holiday. `hour` (optional) pre-fills the block window and finds the block under the pointer
CD.closureItems = ({ date, hour, onDone }) => { if (!CD.can('calendar.closures')) return []; const S = CD.S || {}; const holiday = (S.holidays || []).find((x) => x.date === date);
  const hit = hour == null ? null : (S.blocks || []).find((k) => k.date === date && Number(k.from.slice(0, 2)) <= hour && (Number(k.to.slice(0, 2)) + (k.to.slice(3) !== '00' ? 1 : 0)) > hour);
  return [!holiday && { icon: 'clock', label: t('mn.block'), onclick: () => blockDialog({ date, hour: hour == null ? 9 : hour, onDone }) },
    hit && { icon: 'x', label: t('mn.unblock'), onclick: () => CD.try(async () => { await CD.call('removeBlock', { id: hit.id }); await settings(); CD.toast(t('mn.unblocked')); done(onDone); }) },
    holiday ? { icon: 'refresh', label: t('mn.holidayOff'), onclick: () => CD.try(async () => { await CD.call('removeHoliday', { date }); await settings(); CD.toast(t('mn.holidayOffDone')); done(onDone); }) } : { icon: 'calendar', label: t('mn.holiday'), onclick: () => holidayDialog({ date, onDone }) }].filter(Boolean); };

// ---- therapist profile --------------------------------------------------------------------------------
CD.therapistAssignPatient = (s, onDone) => CD.pickPatient((r) => CD.try(async () => { const p = await CD.call('getPatient', { id: r.id }); const today = CD.iso(); const ids = (p.bookings || []).filter((b) => b.date >= today && ['booked', 'arrived', 'in_session'].includes(b.eff)).map((b) => b.id);
  if (!ids.length) return CD.toast(t('mn.assignPatNone'), 'bad'); for (const id of ids) await CD.call('updateBooking', { id, therapistId: s.id, assignArrive: true }); CD.toast(t('mn.assignPatDone', { n: ids.length, t: s.name })); done(onDone); }));
CD.therapistSchedule = (s) => CD.go('today', { date: CD.iso(), therapistId: s.id });
})();

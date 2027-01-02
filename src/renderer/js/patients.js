'use strict';
(() => {
const { h, t, ic, $ } = CD;
CD.addDict({ 'pd.sessMin': 'مدة جلسة المراجع (دقيقة، تتجاوز مدة النوع)', 'pd.stdPh': 'مدة النوع', 'pd.effective': 'المدة الفعلية', 'pd.min': 'د', 'pd.fromPkg': 'من الحزمة', 'pd.fromPat': 'من المراجع', 'pd.fromType': 'من نوع الجلسة' }, { 'pd.sessMin': 'Patient session length (min, overrides the type)', 'pd.stdPh': 'Type length', 'pd.effective': 'Effective length', 'pd.min': 'min', 'pd.fromPkg': 'from the package', 'pd.fromPat': 'from the patient', 'pd.fromType': 'from the session type' });
CD.addDict({ 'tg.auto': 'تلقائي فقط', 'tg.manual': 'يدوي فقط' }, { 'tg.auto': 'Automatic only', 'tg.manual': 'Manual only' });
CD.addDict({ 'ed.title': 'تعديل المراجع', 'ed.tabData': 'بيانات المراجع', 'ed.tabSess': 'الجلسات', 'pf.fGroup': 'كل المجموعات', 'pf.fTag': 'كل الأوسمة', 'pf.fInc': 'جلسات بلا جهاز/معالج', 'pf.fReset': 'مسح الفلاتر', 'pf.fCount': '{n} مراجع', 'prefHint': 'ساعة مفضّلة مقترحة (من آخر حجز بنقرة): {t}', 'prefHintUse': 'استخدم الاقتراح' }, { 'ed.title': 'Edit patient', 'ed.tabData': 'Patient data', 'ed.tabSess': 'Sessions', 'pf.fGroup': 'All groups', 'pf.fTag': 'All tags', 'pf.fInc': 'Sessions without device/therapist', 'pf.fReset': 'Clear filters', 'pf.fCount': '{n} patients', 'prefHint': 'Suggested preferred time (from last slot click): {t}', 'prefHintUse': 'Use suggestion' });
CD.addDict({
  'pat.title': 'المرضى', 'pat.add': 'إضافة مريض', 'pat.active': 'النشطون', 'pat.dropped': 'المنقطعون', 'pat.archive': 'الأرشيف', 'pat.subActive': 'مرضى بجلسات جارية', 'pat.subDropped': 'أُزيلوا من الجدول لانقطاعهم', 'pat.subArchive': 'أكملوا جلساتهم أو أُرشفوا',
  age: 'العمر', gender: 'الجنس', male: 'ذكر', female: 'أنثى', phone2: 'هاتف ثانٍ', address: 'العنوان', notes: 'ملاحظات', group: 'المجموعة', tags: 'الوسوم', 'pat.basic': 'البيانات الأساسية', 'pat.sessions': 'الجلسات', 'pat.import': 'استيراد من e-clinic', 'pat.importHint': 'آخر ٥ مرضى + بحث بالاسم أو الهاتف', 'pat.imported': 'تم استيراد البيانات', 'pat.noEclinic': 'ربط e-clinic غير مفعّل (الإعدادات ← الربط).',
  count: 'عدد الجلسات', startTime: 'ساعة البدء (اختياري)', prefTime: 'ساعة ثابتة لجلسات المريض', prefHelp: 'اتركها فارغة للتوزيع التلقائي. عند تحديدها تبدأ كل جلسة في هذه الساعة، وإن كانت مشغولة تُوضع أقرب ساعة فارغة.', retimeAll: 'تطبيق على كل جلساته القادمة', retimeConfirm: 'نقل كل الجلسات القادمة لهذا المريض إلى الساعة {t}؟', retimeDone: 'نُقلت {n} جلسة', retimeFailed: ' · تعذّر نقل {f} (لا مكان فارغ)', replaceHint: 'بدل الإضافة: ألغِ جلساته القادمة واستبدلها بالجدول الجديد', startDate: 'تبدأ من', addPkg: 'إضافة حزمة جلسات', pkg: 'حزمة', previewPlan: 'توزيع تلقائي', unplaced: 'تعذّر وضع {n} جلسة (لا فراغ كافٍ)', saved: 'تم الحفظ', 'pat.hintLate': 'هذا المريض متلكئ — أُعطي مواعيد متأخرة تلقائياً.', 'pat.hintDrop': 'تنبيه: مريض معرّض للانقطاع.', 'pat.hintWas': 'سبق أن انقطع هذا المريض.',
  drop: 'انقطاع', archiveB: 'أرشفة', restore: 'استعادة', delPatient: 'حذف المريض نهائياً', dropQ: 'تسجيل انقطاع وإزالة المريض من الجدول؟', archQ: 'أرشفة المريض وإلغاء جميع مواعيده؟', delQ: 'حذف المريض وكل سجلاته نهائياً؟', 'prof.stats': 'الإحصاءات', 'prof.sessions': 'جميع الجلسات', 'prof.visits': 'حجوزات الطبيب', 'prof.turn': 'دور', 'prof.attended': 'حضر', 'prof.missed': 'غاب', 'prof.upcoming': 'قادمة', 'prof.streak': 'غياب متتالٍ', 'prof.barcode': 'الباركود', 'prof.call': 'نص المكالمة', bookedSt: 'محجوز', slotBad: 'الموعد متعارض', req: 'الاسم والهاتف مطلوبان', none2: 'لا نتائج'
}, {
  'pat.title': 'Patients', 'pat.add': 'Add patient', 'pat.active': 'Active', 'pat.dropped': 'Dropped out', 'pat.archive': 'Archive', 'pat.subActive': 'Patients with ongoing sessions', 'pat.subDropped': 'Removed from schedule for absence', 'pat.subArchive': 'Completed or archived',
  age: 'Age', gender: 'Gender', male: 'Male', female: 'Female', phone2: 'Second phone', address: 'Address', notes: 'Notes', group: 'Group', tags: 'Tags', 'pat.basic': 'Basic info', 'pat.sessions': 'Sessions', 'pat.import': 'Import from e-clinic', 'pat.importHint': 'Last 5 patients + search by name or phone', 'pat.imported': 'Data imported', 'pat.noEclinic': 'e-clinic link is off (Settings → Integration).',
  count: 'Sessions', startTime: 'Start time (optional)', prefTime: 'Fixed hour for this patient', prefHelp: 'Leave empty for automatic distribution. When set, every session starts at this hour; if it is taken the nearest free hour is used.', retimeAll: 'Apply to all upcoming sessions', retimeConfirm: 'Move all upcoming sessions of this patient to {t}?', retimeDone: '{n} sessions moved', retimeFailed: ' · {f} could not be moved (no free place)', replaceHint: 'Instead of adding: cancel his upcoming sessions and replace them with the new schedule', startDate: 'Start from', addPkg: 'Add session package', pkg: 'Package', previewPlan: 'Auto-distribute', unplaced: '{n} sessions could not be placed (no free time)', saved: 'Saved', 'pat.hintLate': 'Often-late patient — given late slots automatically.', 'pat.hintDrop': 'Warning: patient at risk of dropping out.', 'pat.hintWas': 'This patient dropped out before.',
  drop: 'Drop out', archiveB: 'Archive', restore: 'Restore', delPatient: 'Delete patient permanently', dropQ: 'Mark as dropped out and remove from schedule?', archQ: 'Archive patient and cancel all appointments?', delQ: 'Permanently delete the patient and all records?', 'prof.stats': 'Statistics', 'prof.sessions': 'All sessions', 'prof.visits': 'Doctor bookings', 'prof.turn': 'turn', 'prof.attended': 'Attended', 'prof.missed': 'Missed', 'prof.upcoming': 'Upcoming', 'prof.streak': 'Missed in a row', 'prof.barcode': 'Barcode', 'prof.call': 'Call script', bookedSt: 'Booked', slotBad: 'Slot conflicts', req: 'Name and phone are required', none2: 'No results'
});
const fld = (label, input) => h('label.fld', h('span', label), input);
const rowBtn = (i, tip, fn, cls = '') => h('button.btn.ico.sm', { class: cls, 'data-tip': t(tip), ...(i === 'trash' ? { 'data-label': t('dq.cap.trash') } : {}), onclick: fn, html: ic(i, 's') });

CD.views.patients = (root) => {
  let q = ''; const box = h('div'); let acc; const F = { groupId: '', tagId: '', incomplete: false }; const cnt = h('small.dim');
  const section = (status, id, icon, title, sub) => ({ id, icon, title: t(title), sub: t(sub), open: status === 'active', body: () => { const wrap = h('div'); sec[status] = () => load(wrap, status); load(wrap, status); return wrap; } });
  const sec = {};
  async function load(wrap, status) {
    const rows = await CD.call('searchPatients', { q, status, limit: 200, groupId: F.groupId || null, tagId: F.tagId || null, incomplete: F.incomplete }).catch(() => []); if (status === 'active') cnt.textContent = t('pf.fCount', { n: rows.length });
    CD.mount(wrap, rows.length ? h('table.tbl', h('tbody', rows.map((p) => CD.onCtx(h('tr', h('td', h('b', p.name), ' ', CD.tagChips(p.tags)), h('td.dim', { style: { direction: 'ltr', textAlign: 'start' } }, p.phone), h('td.dim', p.barcode),
      h('td', h('.row.capt', rowBtn('eye', 'profile', () => CD.openProfile(p.id)), CD.can('patients.edit') ? rowBtn('pencil', 'editAll', () => CD.editPatient(p.id)) : null, CD.can('wa.send') ? rowBtn('chat', 'wa', () => CD.waPatient(p.id)) : null, p.phone ? rowBtn('phone', 'call', () => CD.callPatient(p.id)) : null,
        !CD.can('patients.state') ? null : status === 'active' ? [rowBtn('userx', 'drop', () => act('dropPatient', p.id, 'dropQ')), rowBtn('archive', 'archiveB', () => act('archivePatient', p.id, 'archQ'))] : rowBtn('refresh', 'restore', () => act('restorePatient', p.id)), CD.can('patients.delete') ? rowBtn('trash', 'delPatient', () => act('deletePatient', p.id, 'delQ'), 'bad') : null))), () => CD.patientMenu(p, { status, act, reload: () => load(wrap, status) }))))) : CD.empty(q || F.groupId || F.tagId || F.incomplete ? { icon: 'search', title: t('em.patNoMatch'), hint: t('em.patNoMatchHint'), actions: [h('button.btn', { onclick: () => { qi.value = ''; q = ''; clr.click(); } }, ic('x', 's'), t('pf.fReset'))] } : status !== 'active' ? { icon: 'users', title: t('em.patSecNone') } : { icon: 'users', title: t('em.patNone'), hint: t('em.patNoneHint'), actions: CD.can('patients.add') ? [h('button.btn.pri', { onclick: () => CD.editPatient(null, () => draw()) }, ic('plus', 's'), t('pat.add'))] : [] }));
  }
  const act = (m, id, q2) => CD.try(async () => { if (q2 && !(await CD.confirm(t(q2), { danger: true }))) return; const r = await CD.call(m, { id }); Object.values(sec).forEach((f) => f()); CD.badge(); if (r && r.cancelled != null) { const mv = await CD.call('compactionPreview', { fromDate: CD.iso() }); if (mv.length) CD.showGap({ gaps: [] }); } });
  const draw = () => { acc = CD.accordion([section('active', 'a', 'users', 'pat.active', 'pat.subActive'), section('dropped', 'd', 'userx', 'pat.dropped', 'pat.subDropped'), section('archive', 'r', 'archive', 'pat.archive', 'pat.subArchive')], { key: 'patients' }); CD.mount(box, acc); };
  let qt; const qi = h('input.in', { placeholder: t('search'), style: { maxWidth: '280px' }, oninput: (e) => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value; draw(); }, 200); } });
  const gSel = h('select.in', { 'data-f': 'group', style: { maxWidth: '170px' }, onchange: (e) => { F.groupId = e.target.value; draw(); } }, h('option', { value: '' }, t('pf.fGroup')));
  const tSel = h('select.in', { 'data-f': 'tag', style: { maxWidth: '170px' }, onchange: (e) => { F.tagId = e.target.value; draw(); } }, h('option', { value: '' }, t('pf.fTag')));
  const inc = h('label.row', { style: { gap: '6px', fontSize: '13px' } }, h('input', { type: 'checkbox', 'data-f': 'inc', onchange: (e) => { F.incomplete = e.target.checked; draw(); } }), t('pf.fInc'));
  const clr = h('button.btn.sm.flat', { type: 'button', onclick: () => { F.groupId = ''; F.tagId = ''; F.incomplete = false; gSel.value = ''; tSel.value = ''; inc.firstChild.checked = false; draw(); } }, ic('x', 's'), t('pf.fReset'));
  CD.call('getCatalog').then((c) => { c.groups.forEach((g) => gSel.append(h('option', { value: g.id }, g.name))); c.tags.forEach((g) => tSel.append(h('option', { value: g.id }, g.name))); }).catch(() => {});
  CD.mount(root, h('.hd', h('h1.h1', t('pat.title')), h('.sp'), qi, CD.can('patients.add') ? h('button.btn.pri', { onclick: () => CD.editPatient(null, () => draw()) }, ic('plus', 's'), t('pat.add')) : null), h('.row.wrap', { style: { gap: '10px', alignItems: 'center', marginBottom: '8px' } }, gSel, tSel, inc, clr, h('.sp'), cnt), box); draw();
};

// ---- profile ------------------------------------------------------------------------------
CD.addDict({ 'pf.next': 'القادمة', 'pf.of': 'من', 'pf.done': 'مكتملة', 'pf.noSess': 'لا جلسات' }, { 'pf.next': 'Next', 'pf.of': 'of', 'pf.done': 'done', 'pf.noSess': 'No sessions' });
// sessions grouped by type: progress bar + colored date chips (green attended, red missed, grey upcoming)
const sessGroups = (list) => {
  if (!list.length) return h('p.dim', t('pf.noSess')); const by = new Map(); list.forEach((b) => { const k = (b.type_name || '—') + (b.pack ? ' — ' + CD.packTag(b) : ''); (by.get(k) || by.set(k, []).get(k)).push(b); });
  return h('div', { style: { display: 'grid', gap: '10px' } }, [...by.entries()].map(([name, rows]) => { const done = rows.filter((b) => b.eff === 'attended').length, nxt = rows.find((b) => b.eff === 'booked');
    return h('.card.inset', { style: { padding: '10px 12px', display: 'grid', gap: '8px' } }, h('.row', h('b', name), h('.sp'), nxt ? h('small.dim', `${t('pf.next')}: ${CD.fmtD(nxt.date)} ${CD.fmtT(nxt.time)}`) : null, h('span.pill', `${done} ${t('pf.of')} ${rows.length}`)),
      h('div', { style: { height: '6px', borderRadius: '6px', background: 'var(--surf2)', overflow: 'hidden' } }, h('div', { style: { width: (rows.length ? done / rows.length * 100 : 0) + '%', height: '100%', background: 'var(--acc)' } })),
      h('.row.wrap', { style: { gap: '6px' } }, rows.map((b) => h('span.sdot', { class: b.eff === 'attended' ? 'ok' : b.eff === 'missed' ? 'bad' : '', 'data-tip': `${b.seq}/${b.total} · ${CD.fmtD(b.date)} ${CD.fmtT(b.time)}${b.device_name ? ' · ' + b.device_name : ''}` }, h('b', b.seq), h('small', b.date.slice(5)))))); }));
};
CD.sessGroups = sessGroups;
CD.openProfile = (id) => CD.try(async () => {
  const p = await CD.call('getPatient', { id }); if (!p) return;
  const hints = p.hints.map((x) => h('span.pill.warn', ic('warn', 's'), t({ late: 'pat.hintLate', dropout: 'pat.hintDrop', was_dropped: 'pat.hintWas' }[x])));
  const stat = (k, v, c = '') => h('.stat', { class: c }, h('small', t(k)), h('b', { style: { fontSize: '20px' } }, v));
  const svg = await CD.sys('barcodeSvg', { code: p.barcode }).catch(() => '');
  const call = CD.can('wa.send', 'tools.calls') ? await CD.call('callScript', { patientId: id }).catch(() => null) : null;
  const eff = { attended: ['ok', 'prof.attended'], missed: ['bad', 'prof.missed'], booked: ['', 'bookedSt'] };
  const items = [
    { id: 'info', icon: 'info', title: t('pat.basic'), open: true, body: () => h('div', { style: { display: 'grid', gap: '12px' } },
      h('.pf-head', h('.pf-av', { style: { '--c': `hsl(${(p.id * 67 + 150) % 360} 45% 38%)` } }, (p.name || '?').trim().slice(0, 1)), h('div', { style: { display: 'grid', gap: '4px', minWidth: 0 } }, h('b', { style: { fontSize: '18px' } }, p.name), h('.dim', `${p.age ? p.age + ' · ' : ''}${p.gender === 'F' ? t('female') : t('male')}`), h('.row.wrap', { style: { gap: '6px' } }, CD.tagChips(p.tags), hints))),
      h('.pf-facts', h('span', ic('phone', 's'), ' ', p.phone || '—', p.phone ? h('button.btn.ico.sm', { 'data-tip': t('call'), onclick: () => CD.callPhone(p.phone), html: ic('phone', 's') }) : null), p.phone2 ? h('span', ic('phone', 's'), ' ', p.phone2, h('button.btn.ico.sm', { 'data-tip': t('call'), onclick: () => CD.callPhone(p.phone2), html: ic('phone', 's') })) : null, p.address ? h('span', p.address) : null), p.notes ? h('p.pf-note', p.notes) : null,
      CD.can(CD.SES) ? h('.grid.g4', stat('prof.attended', p.stats.attended, 'ok'), stat('prof.missed', p.stats.missed, 'bad'), stat('prof.upcoming', p.stats.upcoming), stat('prof.streak', p.stats.streak, p.stats.streak ? 'bad' : '')) : null) },
    CD.can(CD.SES) ? { id: 'sess', icon: 'calendar', title: t('prof.sessions'), open: true, badge: p.bookings.length, body: () => sessGroups(p.bookings) } : null,
    p.visits.length ? { id: 'visits', icon: 'steth', title: t('prof.visits'), open: true, badge: p.visits.length, body: () => h('div.pf-visits', p.visits.map((v) => h('div.row.wrap', h('b', CD.fmtD(v.date)), h('span', v.doctor_name || '—'), h('small.dim', `${t('prof.turn')} ${v.seq}${v.time ? ' · ' + CD.fmtT(v.time) : ''}`), v.note ? h('small', v.note) : null))) } : null,
    { id: 'bc', icon: 'barcode', title: t('prof.barcode'), sub: p.barcode, body: () => h('div', { style: { background: '#fff', padding: '10px', borderRadius: '10px', display: 'inline-block' }, html: svg }) },
    call ? { id: 'call', icon: 'phone', title: t('prof.call'), body: () => h('p', { style: { margin: 0, whiteSpace: 'pre-wrap' } }, call.text) } : null
  ].filter(Boolean);
  CD.dialog({ title: p.name, cls: 'wide flat', body: CD.accordion(items), foot: (close) => [CD.can('print') ? h('button.btn', { onclick: () => CD.printMenu(id) }, ic('printer', 's'), t('print')) : null, CD.can('wa.send') ? h('button.btn', { onclick: () => CD.waPatient(id) }, ic('chat', 's'), t('wa')) : null, CD.can('patients.edit') ? h('button.btn', { onclick: () => { close(); CD.editPatient(id); } }, ic('pencil', 's'), t('editAll')) : null, h('button.btn.pri', { onclick: () => close() }, t('close'))] });
});

// ---- existing sessions: edit device / therapist / type in place (one by one or in bulk) — nothing is redistributed ----
function sessEditor(P, cat) {
  const act = (a) => a.filter((x) => x.active); const today = CD.iso(); let past = false; const sel = new Set(); const box = h('div', { style: { display: 'grid', gap: '8px' } });
  const all = (P.bookings || []).filter((b) => b.status !== 'cancelled');
  const opts = (list, cur, keep) => [keep ? h('option', { value: '' }, keep) : h('option', { value: '' }, '—'), ...act(list).map((x) => h('option', { value: x.id, selected: cur === x.id }, x.name))];
  const apply = (ids, patch) => CD.try(async () => { const r = await CD.call('updateBookings', { ids, ...patch }); CD.toast(r.conflicts ? t('se.savedConf', { n: r.conflicts }) : t('se.saved', { n: r.updated })); for (const b of all) if (ids.includes(b.id)) { if ('deviceId' in patch) b.device_id = patch.deviceId; if ('therapistId' in patch) b.therapist_id = patch.therapistId; if ('typeId' in patch) b.type_id = patch.typeId; } draw(); });
  const draw = () => {
    const rows = all.filter((b) => past || b.date >= today); const bd = h('select.in', opts(cat.devices, null, t('se.keep'))), bt = h('select.in', opts(cat.therapists, null, t('se.keep')));
    const ids = () => (sel.size ? [...sel] : rows.map((b) => b.id)); const pick = (sl) => (sl.value === '' ? undefined : Number(sl.value));
    const bulk = h('.card.ins', { style: { padding: '10px', display: 'grid', gap: '8px' } }, h('small.dim', t('se.bulkHelp')), h('.row.wrap', { style: { gap: '8px', alignItems: 'end' } }, h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', t('device')), bd), h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', t('therapist')), bt),
      h('button.btn.sm', { type: 'button', onclick: () => { const patch = {}; if (pick(bd) !== undefined) patch.deviceId = pick(bd); if (pick(bt) !== undefined) patch.therapistId = pick(bt); if (!Object.keys(patch).length) return CD.toast(t('se.pickOne'), 'bad'); apply(ids(), patch); } }, ic('check', 's'), sel.size ? t('se.applySel', { n: sel.size }) : t('se.applyAll', { n: rows.length }))));
    const head = h('.row.wrap', { style: { gap: '8px', alignItems: 'center' } }, h('b', t('se.title')), h('small.dim', t('se.count', { n: rows.length })), h('.sp'), h('label.chk.row', h('input', { type: 'checkbox', checked: past, onchange: (e) => { past = e.target.checked; sel.clear(); draw(); } }), t('se.showPast')));
    const list = rows.length ? h('div', { style: { display: 'grid', gap: '4px', maxHeight: '38vh', overflow: 'auto' } }, rows.map((b) => h('.row', { style: { gap: '8px', alignItems: 'center', padding: '4px 6px', borderBottom: '1px solid var(--line)' } },
      h('input', { type: 'checkbox', checked: sel.has(b.id), 'aria-label': t('se.select'), onchange: (e) => { e.target.checked ? sel.add(b.id) : sel.delete(b.id); draw(); } }),
      h('span', { style: { minWidth: '92px' } }, CD.fmtD(b.date)), h('span', { style: { minWidth: '54px' }, dir: 'ltr' }, b.time ? CD.fmtT(b.time) : '—'), h('small.dim', { style: { minWidth: '70px' } }, b.type_name || ''),
      h('select.in', { style: { flex: 1, minWidth: '110px' }, 'aria-label': t('device'), onchange: (e) => apply([b.id], { deviceId: e.target.value ? Number(e.target.value) : null }) }, opts(cat.devices, b.device_id)),
      h('select.in', { style: { flex: 1, minWidth: '110px' }, 'aria-label': t('therapist'), onchange: (e) => apply([b.id], { therapistId: e.target.value ? Number(e.target.value) : null }) }, opts(cat.therapists, b.therapist_id))))) : h('small.dim', t('se.none'));
    CD.mount(box, [head, bulk, list]);
  };
  draw(); return box;
}
CD.addDict({ 'se.title': 'الجلسات الحالية', 'se.count': '{n} جلسة', 'se.showPast': 'إظهار الماضية', 'se.none': 'لا توجد جلسات قادمة', 'se.keep': '— بلا تغيير —', 'se.bulkHelp': 'غيّر الجهاز أو المعالج لعدة جلسات دفعة واحدة دون إعادة توزيع. حدّد صفوفًا أو اتركها فتُطبَّق على كل المعروض.', 'se.applySel': 'تطبيق على المحدد ({n})', 'se.applyAll': 'تطبيق على الكل ({n})', 'se.pickOne': 'اختر جهازًا أو معالجًا أولًا', 'se.saved': 'تم تعديل {n} جلسة', 'se.savedConf': 'تم التعديل، لكن يوجد {n} تعارض في الجدول', 'se.select': 'تحديد الجلسة', 'se.addNew': 'إضافة جلسات جديدة', 'pd.details': 'تفاصيل', 'pd.lessDetails': 'إخفاء التفاصيل' },
  { 'se.title': 'Existing sessions', 'se.count': '{n} sessions', 'se.showPast': 'Show past', 'se.none': 'No upcoming sessions', 'se.keep': '— no change —', 'se.bulkHelp': 'Change the device or therapist of many sessions at once without redistributing. Tick rows, or leave none ticked to apply to everything shown.', 'se.applySel': 'Apply to selected ({n})', 'se.applyAll': 'Apply to all ({n})', 'se.pickOne': 'Pick a device or therapist first', 'se.saved': '{n} sessions updated', 'se.savedConf': 'Updated, but {n} conflicts in the schedule', 'se.select': 'Select session', 'se.addNew': 'Add new sessions', 'pd.details': 'Details', 'pd.lessDetails': 'Hide details' });

// ---- editor (add / edit everything) ---------------------------------------------------------
CD.editPatient = (id, done, opts = {}) => CD.try(async () => {
  if (!CD.can(id ? 'patients.edit' : 'patients.add')) return CD.toast(t('err.FORBIDDEN'), 'bad');
  const PRE = opts.slot || {}; const SL = PRE.date ? PRE : null; // opened from a clicked time slot: type, date, time and device are already known
  const cat = await CD.call('getCatalog'); const P = id ? await CD.call('getPatient', { id }) : { name: PRE.name || '', gender: 'M', phone: PRE.phone || '', tagIds: [] };
  const act = (a) => a.filter((x) => x.active); const f = {};
  for (const k of ['name', 'age', 'phone', 'phone2', 'address']) f[k] = h('input.in', { value: P[k] ?? '', type: k === 'age' ? 'number' : 'text' });
  CD.splitPaste(f.name, f.phone);
  f.pref = h('input.in', { type: 'time', value: P.pref_time || '' }); f.sm = h('input.in', { type: 'number', min: 5, max: 480, step: 5, value: P.session_min || '', placeholder: t('pd.stdPh') }); f.notes = h('textarea.in', { rows: 2 }, P.notes || ''); f.gender = h('select.in', h('option', { value: 'M', selected: P.gender !== 'F' }, t('male')), h('option', { value: 'F', selected: P.gender === 'F' }, t('female')));
  f.group = h('select.in', h('option', { value: '' }, '—'), act(cat.groups).map((g) => h('option', { value: g.id, selected: P.group_id === g.id }, g.name)));
  const FIELDS = ['name', 'age', 'phone', 'phone2', 'address', 'pref', 'sm', 'notes', 'gender', 'group']; const PF = (!id && opts.prefill) || {};
  if (PF.values) for (const k of FIELDS) if (PF.values[k]) f[k].value = PF.values[k];
  const tagBox = cat.tags.map((g) => { const locked = g.mode === 'auto' || !CD.can('patients.tags'); const c = h('input', { type: 'checkbox', checked: (P.tagIds || []).includes(g.id), disabled: locked, style: locked ? { display: 'none' } : {} }); c.dataset.id = g.id; return h('label.chk.row', c, CD.tagChips([g]), g.mode === 'auto' ? h('small.dim', t('tg.auto')) : (g.mode === 'manual' ? h('small.dim', t('tg.manual')) : null)); });
  let rows = []; const pkgs = []; const warn = h('div');
  const replace = h('input', { type: 'checkbox', checked: false }); // adding sessions is the default; replacing is opt-in
  const fixRest = async (i) => {
    const keep = rows.slice(0, i + 1), rest = rows.slice(i + 1); if (!rest.length) return; const g = new Map();
    for (const r of rest) { const k = [r.type_id, r.device_id || '', r.therapist_id || ''].join('|'); g.set(k, { typeId: r.type_id, deviceId: r.device_id || null, therapistId: r.therapist_id || null, startTime: f.pref.value || undefined, count: (g.has(k) ? g.get(k).count : 0) + 1 }); }
    const from = CD.addDays(keep[keep.length - 1].date, 1); const res = await CD.call('previewPlan', { patientId: id || null, groupId: f.group.value ? Number(f.group.value) : null, tags: effectsNow(), plans: [...g.values()].map((x) => ({ ...x, startDate: from })) });
    rows.splice(0, rows.length, ...keep, ...res.bookings); rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)); rows.forEach((r, n) => { r.seq = n + 1; r.total = rows.length; }); CD.mount(warn, res.unplaced ? h('span.pill.warn', ic('warn', 's'), t('unplaced', { n: res.unplaced })) : null);
  };
  const preview = CD.schedCal({ get: () => rows, types: cat.types, patientId: id || null, fixRest }); const drawPreview = () => preview.redraw();
  const newPkg = (init) => {
    const s = { type: h('select.in', act(cat.types).map((x) => h('option', { value: x.id }, x.name))), count: h('input.in', { type: 'number', min: 1, value: 12 }), start: h('input.in', { type: 'date', value: CD.iso() }),
      dev: h('select.in', h('option', { value: '' }, '—'), act(cat.devices).map((x) => h('option', { value: x.id }, x.name))), th: h('select.in', h('option', { value: '' }, '—'), act(cat.therapists).map((x) => h('option', { value: x.id }, x.name))), time: h('input.in', { type: 'time', value: f.pref.value || '' }), dur: h('input.in', { type: 'number', min: 5, max: 480, step: 5 }), note: h('div'), eff: h('small.dim') };
    if (init) { if (init.typeId) s.type.value = String(init.typeId); if (init.count) s.count.value = init.count; if (init.date) s.start.value = init.date; if (init.deviceId) s.dev.value = String(init.deviceId); if (init.time) s.time.value = init.time; }
    const stdDur = () => Number(f.sm.value) > 0 ? Number(f.sm.value) : ((cat.types.find((x) => x.id === Number(s.type.value)) || {}).duration_min || 30); const curDur = () => Number(s.dur.value) > 0 ? Number(s.dur.value) : stdDur();
    const syncDur = () => { s.dur.placeholder = String(stdDur()); s.eff.textContent = `${t('pd.effective')}: ${curDur()} ${t('pd.min')} — ${Number(s.dur.value) > 0 ? t('pd.fromPkg') : Number(f.sm.value) > 0 ? t('pd.fromPat') : t('pd.fromType')}`; }; f.sm.addEventListener('input', () => syncDur()); s.dur.addEventListener('input', () => syncDur()); syncDur();
    const check = async () => CD.mount(s.note, await CD.overlapNote({ date: s.start.value, time: s.time.value, typeId: Number(s.type.value), deviceId: s.dev.value ? Number(s.dev.value) : null, therapistId: s.th.value ? Number(s.th.value) : null, patientId: id || null, duration: curDur() }));
    s.picker = CD.availPicker({ date: s.start.value, time: s.time.value, get: () => ({ typeId: Number(s.type.value), deviceId: s.dev.value ? Number(s.dev.value) : null, therapistId: s.th.value ? Number(s.th.value) : null, patientId: id || null, duration: curDur() }), onPick: ({ date, time }) => { s.start.value = date; if (time) s.time.value = time; if (CD.lvPaint) paintLv(); check(); } });
    const again = () => { s.picker.setDate(s.start.value); s.picker.setTime(s.time.value); check(); };
    s.type.addEventListener('change', () => { syncDur(); again(); }); s.dev.addEventListener('change', again); s.th.addEventListener('change', again); s.dur.addEventListener('input', again); s.start.addEventListener('change', again); s.time.addEventListener('change', again);
    const paint = () => { if (s.start.value && CD.lvPaint) CD.lvPaint(s.start.value, { type: s.type, dev: s.dev }); }; const paintLv = paint; s.start.addEventListener('change', paint); paint();
    ['count', 'start', 'type', 'dev', 'th', 'time'].forEach((k) => s[k].addEventListener('change', () => { if (typeof autoPlan === 'function') autoPlan(); })); pkgs.push(s); return s;
  };
  const pkgItem = (s, n) => ({ id: 'p' + n, icon: 'list', title: t('pkg') + ' ' + n, open: true, body: () => [h('.grid.g3', fld(t('type'), s.type), fld(t('count'), s.count), fld(t('startDate'), s.start), fld(t('device'), s.dev), fld(t('therapist'), s.th), fld(t('startTime'), s.time), fld(t('av.dur'), s.dur)), s.eff, s.note, h('details.av-box', h('summary', ic('calendar', 's'), t('av.check')), s.picker)] });
  const pkgHost = h('div'); const drawPkgs = () => CD.mount(pkgHost, CD.accordion(pkgs.map((s, i) => pkgItem(s, i + 1))));
  if (!id && act(cat.types).length && CD.can('sessions.add')) { newPkg(PF.pkg || (SL ? { typeId: SL.typeId, count: 1, date: SL.date, deviceId: SL.deviceId, time: SL.time || (SL.hour != null ? String(SL.hour).padStart(2, '0') + ':00' : '') } : undefined)); }
  const plan = () => CD.try(async () => {
    if (!pkgs.length) { newPkg(); drawPkgs(); }
    const tagIds = tagBox.map((l) => l.querySelector('input')).filter((c) => c.checked).map((c) => Number(c.dataset.id)); const effects = cat.tags.filter((g) => tagIds.includes(g.id)).map((g) => g.effect);
    const r = await CD.call('previewPlan', { patientId: id || null, groupId: f.group.value ? Number(f.group.value) : null, tags: effects, plans: pkgs.map((s) => ({ typeId: Number(s.type.value), count: Number(s.count.value) || 1, startDate: s.start.value, deviceId: s.dev.value ? Number(s.dev.value) : null, therapistId: s.th.value ? Number(s.th.value) : null, startTime: s.time.value || undefined, duration: Number(s.dur.value) > 0 ? Number(s.dur.value) : undefined })) });
    rows = r.bookings; drawPreview(); CD.mount(warn, r.unplaced ? h('span.pill.warn', ic('warn', 's'), t('unplaced', { n: r.unplaced })) : null);
  });
  f.pref.addEventListener('change', () => pkgs.forEach((s) => { s.time.value = f.pref.value; }));
  // choosing a group (فردي / زوجي) lays out the whole package on that group's days right away and shows the table below
  let apT = null; const autoPlan = () => { if (id || !f.group.value || !CD.can('sessions.add')) return; clearTimeout(apT); apT = setTimeout(() => plan(), 250); };
  f.group.addEventListener('change', autoPlan); f.pref.addEventListener('change', autoPlan); f.sm.addEventListener('change', autoPlan);
  const effectsNow = () => { const ids = tagBox.map((l) => l.querySelector('input')).filter((c) => c.checked).map((c) => Number(c.dataset.id)); return cat.tags.filter((g) => ids.includes(g.id)).map((g) => g.effect); };
  const startNow = () => { const d = pkgs[0] && pkgs[0].start.value; return d && d >= CD.iso() ? d : CD.iso(); };
  const applyPlanned = (r) => { rows = r.bookings; drawPreview(); CD.mount(warn, r.unplaced ? h('span.pill.warn', ic('warn', 's'), t('unplaced', { n: r.unplaced })) : null); };
  const openPlanner = () => { if (!pkgs.length) { newPkg(); drawPkgs(); } CD.sessionPlanner({ packages: CD.packagesOf(pkgs), startDate: startNow(), tags: effectsNow(), patientId: id || null, onApply: (r) => { applyPlanned(r); loadPatterns(); } }); };
  const patSel = h('select.in', { style: { maxWidth: '340px' }, 'data-tip': t('pl.usePattern') }); let saved = [];
  const loadPatterns = async () => { saved = await CD.call('patternList').catch(() => []); CD.mount(patSel, [h('option', { value: '' }, t('pl.prevPatterns')), ...saved.map((x, i) => h('option', { value: i }, x.name))]); };
  patSel.onchange = () => { const x = saved[Number(patSel.value)]; if (!x) return; patSel.value = ''; CD.try(async () => { if (!pkgs.length) { newPkg(); drawPkgs(); } const r = await CD.call('planFromPattern', { patientId: id || null, pattern: x.pattern, packages: CD.packagesOf(pkgs), startDate: startNow(), tags: effectsNow() }); await CD.call('rememberPattern', { pattern: x.pattern }); applyPlanned(r); loadPatterns(); }); };
  loadPatterns();
  const imp = () => {
    const q = h('input.in', { placeholder: t('search') }), out = h('div', { style: { display: 'grid', gap: '6px' } });
    const run = async () => CD.try(async () => { const list = await CD.sys('eclinicQuery', { q: q.value, limit: 5 }); CD.mount(out, list.length ? list.map((x) => h('button.btn', { onclick: () => { f.name.value = x.name || ''; f.phone.value = x.phone || ''; f.age.value = x.age || ''; f.gender.value = x.gender === 'F' ? 'F' : 'M'; f.address.value = x.address || ''; P.ext_ref = x.ext_ref; CD.toast(t('pat.imported')); d2.close_(); } }, `${x.name} · ${x.phone || ''}`)) : h('p.dim', t('none2'))); });
    const d2 = CD.dialog({ title: t('pat.import'), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, CD.help(t('pat.importHint')), h('.row', q, h('button.btn', { onclick: run }, ic('search', 's'))), out) }); run();
  };
  let closeEd = () => {}, saveBtn = null; const guard = id ? null : CD.nameGuard(f.name, { onChange: (v) => { if (saveBtn) saveBtn.disabled = !v; }, onSame: (pid) => { closeEd(); CD.openProfile(pid); } });
  const save = (close) => CD.try(async () => {
    if (!f.name.value.trim() || !f.phone.value.trim()) throw new Error(t('req'));
    if (guard) { await guard.check(); if (!guard.ok()) throw new Error(t('ng.blocked')); }
    if (SL && !rows.length && pkgs[0] && Number(pkgs[0].count.value) > 1) await plan(); // more than one session from a clicked slot: lay the whole package out like everywhere else
    const tagIds = tagBox.map((l) => l.querySelector('input')).filter((c) => c.checked).map((c) => Number(c.dataset.id));
    const r = await CD.call('savePatient', { patient: { id: id || undefined, name: f.name.value.trim(), age: f.age.value ? Number(f.age.value) : null, gender: f.gender.value, phone: CD.nd(f.phone.value.trim()), phone2: CD.nd(f.phone2.value.trim()), address: f.address.value, notes: f.notes.value, ext_ref: P.ext_ref, group_id: f.group.value ? Number(f.group.value) : null, pref_time: f.pref.value || null, session_min: f.sm.value ? Number(f.sm.value) : null, tagIds }, bookings: rows.length ? rows : null, replaceFuture: replace.checked && rows.length > 0 });
    if (SL && pkgs[0] && !rows.length) { const q = pkgs[0]; await CD.call('addBooking', { patientId: r.id, typeId: Number(q.type.value), date: q.start.value, hour: Number((q.time.value || '09:00').slice(0, 2)), time: q.time.value || undefined, deviceId: q.dev.value ? Number(q.dev.value) : null, therapistId: q.th.value ? Number(q.th.value) : null, fromSlot: true }); }
    CD.toast(t('saved')); close(); done && done(r && r.id); CD.refresh(); return r;
  });
  const retimeRow = h('.row', h('button.btn.sm', { onclick: () => CD.try(async () => { if (!f.pref.value) return CD.toast(t('prefTime'), 'bad'); if (!(await CD.confirm(t('retimeConfirm', { t: CD.fmtT(f.pref.value) })))) return; const r = await CD.call('retimePatient', { id, time: f.pref.value }); CD.toast(t('retimeDone', { n: r.moved }) + (r.failed ? t('retimeFailed', { f: r.failed }) : ''), r.failed ? 'bad' : ''); CD.refresh(); }) }, ic('clock', 's'), t('retimeAll')));
  const items = [
    { id: 'basic', icon: 'users', title: t('pat.basic'), open: true, body: () => { const more = h('div', { style: { display: 'none', gap: '10px' } }, h('.row', h('button.btn.sm', { type: 'button', onclick: imp }, ic('download', 's'), t('pat.import'))), h('.grid.g2', fld(t('age'), f.age), fld(t('gender'), f.gender), fld(t('phone2'), f.phone2), fld(t('address'), f.address), fld(t('pd.sessMin'), f.sm)), fld(t('notes'), f.notes));
      const lnk = h('button.btn.flat.sm', { type: 'button', style: { justifySelf: 'start' }, onclick: () => { const on = more.style.display === 'none'; more.style.display = on ? 'grid' : 'none'; lnk.textContent = on ? t('pd.lessDetails') : t('pd.details'); } }, t('pd.details'));
      return h('div', { style: { display: 'grid', gap: '10px' } }, SL ? h('small.dim', t('fl.captured')) : null, h('.grid.g2', fld(t('name'), f.name), fld(t('phoneL'), f.phone), fld(t('group'), f.group), fld(t('prefTime'), f.pref)), guard ? guard.el : null, h('small.dim', t('prefHelp')), (P.pref_hint && !P.pref_time) ? h('.row', { style: { gap: '8px', alignItems: 'center' } }, h('small.dim', t('prefHint', { t: CD.fmtT(P.pref_hint) })), h('button.btn.sm', { onclick: () => { f.pref.value = P.pref_hint; f.pref.dispatchEvent(new Event('change')); } }, t('prefHintUse'))) : null, id && CD.can('sessions.move') ? retimeRow : null, lnk, more); } },
    { id: 'tags', icon: 'star', title: t('tags'), body: () => h('.perm', tagBox) },
    { id: 'sess', icon: 'calendar', title: t('pat.sessions'), open: true, body: () => h('div', { style: { display: 'grid', gap: '10px' } }, id && CD.can('sessions.edit') ? sessEditor(P, cat) : null, !CD.can('sessions.add') ? null : [id ? h('b', t('se.addNew')) : null, pkgHost, h('.row', h('button.btn.sm', { onclick: () => { newPkg(); drawPkgs(); } }, ic('plus', 's'), t('addPkg')), h('button.btn.pri.sm', { onclick: openPlanner }, ic('calendar', 's'), t('plr.title')), patSel, id && CD.can('sessions.move') ? h('label.chk.row', replace, t('replaceHint')) : null), warn, preview]) }
  ].filter((x) => x.id !== 'sess' || CD.can(id ? ['sessions.add', 'sessions.edit'] : 'sessions.add'));
  drawPkgs();
  // existing patient: two tabs (data / sessions); both stay mounted so unsaved edits are kept when switching. New patient + slot mode: one unified form.
  let edBody = CD.accordion(items);
  if (id && !SL && items.some((x) => x.id === 'sess')) {
    const accD = CD.accordion(items.filter((x) => x.id !== 'sess')), accS = CD.accordion(items.filter((x) => x.id === 'sess')); accS.style.display = 'none';
    const tabs = h('.seg', { 'data-tabs': 'edit' }); const show = (k) => { accD.style.display = k === 'data' ? '' : 'none'; accS.style.display = k === 'sess' ? '' : 'none'; CD.mount(tabs, [['data', t('ed.tabData')], ['sess', t('ed.tabSess')]].map(([x, l]) => h('button', { type: 'button', 'data-tab': x, class: x === k ? 'on' : '', onclick: () => show(x) }, l))); };
    show('data'); edBody = h('div', { style: { display: 'grid', gap: '10px' } }, tabs, accD, accS);
  }
  CD.dialog({ title: id ? `${t('ed.title')} — ${P.name}` : t('pat.add'), cls: 'wide flat', body: edBody, foot: (close) => { closeEd = close; saveBtn = h('button.btn.pri', { onclick: () => save(close) }, ic('save', 's'), t('save')); return [h('button.btn', { onclick: () => close() }, t('cancel')), id ? h('button.btn', { onclick: () => CD.printMenu(id) }, ic('printer', 's'), t('print')) : null, saveBtn]; } });
  if (PF.values && PF.values.name) f.name.dispatchEvent(new Event('input'));
});

})();

'use strict';
/* Call-centre alerts: persistent cards (never auto-dismissed, must be acknowledged) that sit above the short toasts.
   Flow: booking arrives -> match the caller to a patient (phone, then name) -> assign a session -> four quick actions -> Done. */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  'al.suggest': 'اقتراح وقت', 'al.sg.title': 'اقتراح وقت', 'al.sg.req': 'الوقت المطلوب', 'al.sg.none': 'لم يُذكر وقت', 'al.sg.near': 'أقرب وقت متاح', 'al.sg.apply': 'تطبيق الاقتراح', 'al.sg.full': 'لا توجد ساعات متاحة — جرب اليوم التالي', 'al.sg.closed': 'العيادة مغلقة في هذا اليوم — جرب اليوم التالي', 'al.sg.next': 'اليوم التالي', 'al.sg.prev': 'اليوم السابق', 'al.sg.dev': 'الجهاز', 'al.sg.link': 'اربط الطلب بمراجع أولًا', 'al.sg.type': 'نوع الجلسة', 'al.sg.exact': 'مطابق للوقت المطلوب', 'al.sg.diff': 'يبعد {n} دقيقة عن المطلوب',
  'al.min': 'طي / فتح', 'al.title': 'حجز من الكول سنتر', 'al.titleTh': 'طلب جلسة علاجية', 'al.titleDoc': 'حجز طبيب', 'al.name': 'الاسم', 'al.phone': 'الهاتف', 'al.notes': 'ملاحظات', 'al.copy': 'نسخ', 'al.search': 'بحث عن مراجع (لتصحيح الاسم)',
  'al.bound': 'مربوط بالمراجع', 'al.open': 'فتح الملف', 'al.pickPhone': 'عدة مراجعين بنفس الرقم، اختر الاسم', 'al.pickName': 'مطابقة محتملة بالاسم، اختر للتأكيد', 'al.pick': 'اختيار…', 'al.create': 'إنشاء مراجع جديد بهذه البيانات',
  'al.assign': 'تعيين جلسة', 'al.assigned': 'تم تعيين الجلسة', 'al.call': 'اتصال (MicroSIP)', 'al.wa': 'محادثة واتساب', 'al.tpl': 'إرسال قالب الموعد', 'al.done': 'تم (إغلاق)', 'al.noSess': 'لم تُحجز جلسة بعد لهذا المراجع',
  'al.when': 'الموعد', 'al.seq': 'التسلسل', 'al.sp.title': 'بحث عن مراجع', 'al.sp.ph': 'اكتب الاسم أو الرقم', 'al.sp.none': 'لا نتائج', 'al.docTpl': 'تم تأكيد حجزك بتاريخ {date}، رقمك في الدور {n}.', 'al.tplNone': 'اربط الحجز بمراجع أولاً', 'al.waNone': 'لا يوجد رقم هاتف',
}, {
  'al.suggest': 'Suggest time', 'al.sg.title': 'Suggest a time', 'al.sg.req': 'Requested time', 'al.sg.none': 'No time mentioned', 'al.sg.near': 'Nearest free time', 'al.sg.apply': 'Apply suggestion', 'al.sg.full': 'No free hours — try the next day', 'al.sg.closed': 'The clinic is closed that day — try the next day', 'al.sg.next': 'Next day', 'al.sg.prev': 'Previous day', 'al.sg.dev': 'Device', 'al.sg.link': 'Link the request to a patient first', 'al.sg.type': 'Session type', 'al.sg.exact': 'Matches the requested time', 'al.sg.diff': '{n} min from the request',
  'al.min': 'Collapse / expand', 'al.title': 'Call-centre booking', 'al.titleTh': 'Therapy session request', 'al.titleDoc': 'Doctor booking', 'al.name': 'Name', 'al.phone': 'Phone', 'al.notes': 'Notes', 'al.copy': 'Copy', 'al.search': 'Search a patient (fix the name)',
  'al.bound': 'Linked to patient', 'al.open': 'Open profile', 'al.pickPhone': 'Several patients share this number, pick the name', 'al.pickName': 'Possible name matches, pick to confirm', 'al.pick': 'Choose…', 'al.create': 'Create new patient with this info',
  'al.assign': 'Assign session', 'al.assigned': 'Session assigned', 'al.call': 'Call (MicroSIP)', 'al.wa': 'WhatsApp chat', 'al.tpl': 'Send appointment template', 'al.done': 'Done (dismiss)', 'al.noSess': 'No session booked for this patient yet',
  'al.when': 'When', 'al.seq': 'Queue no.', 'al.sp.title': 'Find a patient', 'al.sp.ph': 'Type a name or number', 'al.sp.none': 'No results', 'al.docTpl': 'Your booking is confirmed for {date}, your queue number is {n}.', 'al.tplNone': 'Link the booking to a patient first', 'al.waNone': 'No phone number',
});
const cards = new Map(); // appointment id -> { a, el }
const lane = () => CD.stack().firstChild;
const small = (icon, tip, fn) => h('button.btn.ico.sm.flat', { type: 'button', 'data-tip': tip, 'aria-label': tip, onclick: fn, html: ic(icon, 's') });

async function matches(a) { return CD.call('matchPatient', { name: a.patient_name, phone: a.phone || '' }).catch(() => ({ mode: 'none', matches: [] })); }

function searchDialog(a, onPick) {
  const q = h('input.in', { placeholder: t('al.sp.ph'), value: a.patient_name || '', style: { width: '100%' } }), list = h('div', { style: { display: 'grid', gap: '6px', maxHeight: '40vh', overflow: 'auto' } });
  const run = async () => { const rows = await CD.call('searchPatients', { q: q.value, status: 'all', limit: 30 }).catch(() => []); CD.mount(list, rows.length ? rows.map((r) => h('button.btn.flat', { style: { justifyContent: 'space-between' }, onclick: () => { d.close_(); onPick(r); } }, h('b', r.name), h('span.dim', r.phone || ''))) : h('small.dim', t('al.sp.none'))); };
  let tm = 0; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(run, 180); });
  const d = CD.dialog({ title: t('al.sp.title'), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, q, list) }); run(); setTimeout(() => q.select(), 60); return d;
}

async function bind(a, patientId) { const r = await CD.try(() => CD.call('setCcAlert', { id: a.id, patientId })); if (r) { Object.assign(a, r); draw(a.id); } return r; }
async function markAssigned(a) { const n = await CD.call('patientNext', { patientId: a.patient_id }).catch(() => ({ count: 0 })); if (!n.count) return CD.toast(t('al.noSess'), 'bad'); const r = await CD.try(() => CD.call('setCcAlert', { id: a.id, state: 'assigned' })); if (r) { Object.assign(a, r); draw(a.id); CD.refresh(); } }
const dismiss = async (a) => { const r = await CD.try(() => CD.call('setCcAlert', { id: a.id, ack: true })); if (!r) return; const c = cards.get(a.id); if (c) c.el.remove(); cards.delete(a.id); CD.stackPlace(); if (CD.route.name === 'doctors') CD.refresh(); };

function actions(a) {
  const phone = a.phone || '';
  const tpl = () => CD.try(async () => {
    if (a.kind === 'doctor') { if (!phone) return CD.toast(t('al.waNone'), 'bad'); return CD.sys('whatsapp', { phone, text: t('al.docTpl', { date: CD.fmtD(a.date), n: a.seq }) }); }
    if (!a.patient_id) return CD.toast(t('al.tplNone'), 'bad');
    const r = await CD.call('reminderUpcoming', { patientId: a.patient_id }); const to = phone || (r.phones || [])[0]; if (!to) return CD.toast(t('al.waNone'), 'bad'); return CD.sys('whatsapp', { phone: to, text: r.text });
  });
  const btn = (icon, label, fn, cls = '') => h('button.btn.sm' + cls, { type: 'button', disabled: false, onclick: fn }, ic(icon, 's'), label);
  return h('.al-acts', btn('phone', t('al.call'), () => (phone ? CD.callPhone(phone) : CD.toast(t('al.waNone'), 'bad'))), CD.can('wa.send') ? [btn('chat', t('al.wa'), () => (phone ? CD.sys('whatsapp', { phone, text: '' }).catch((e) => CD.toast(e.message, 'bad')) : CD.toast(t('al.waNone'), 'bad'))), btn('send', t('al.tpl'), tpl)] : null, btn('check', t('al.done'), () => dismiss(a), '.pri'));
}


function suggestDialog(a) {
  CD.try(async () => {
    const cat = CD.catalogCache || (CD.catalogCache = await CD.call('getCatalog')); const types = cat.types.filter((x) => x.active !== 0); if (!types.length) return;
    let date = a.date || CD.iso(); if (date < CD.iso()) date = CD.iso();
    const typeSel = h('select.in', types.map((x) => h('option', { value: x.id }, x.name))); const body = h('div', { style: { display: 'grid', gap: '10px' } });
    const run = async () => {
      const r = await CD.call('suggestTime', { date, typeId: Number(typeSel.value), patientId: a.patient_id || null, note: `${a.note || ''} ${a.time || ''}` }); const sl = r.slot;
      const nav = h('.row', { style: { gap: '8px', alignItems: 'center' } }, small(CD.lang === 'ar' ? 'right' : 'left', t('al.sg.prev'), () => { if (date > CD.iso()) { date = CD.addDays(date, -1); run(); } }), h('b', { style: { flex: 1, textAlign: 'center' } }, CD.fmtD(date)), small(CD.lang === 'ar' ? 'left' : 'right', t('al.sg.next'), () => { date = CD.addDays(date, 1); run(); }));
      CD.mount(body, [h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', t('al.sg.type')), typeSel), nav,
        h('.al-row', h('small.dim', t('al.sg.req')), h('b.al-v', r.requested ? CD.fmtT(r.requested) : t('al.sg.none'))),
        sl ? h('.card.ins', { style: { padding: '10px', display: 'grid', gap: '6px' } }, h('small.dim', t('al.sg.near')), h('b', { style: { fontSize: '22px' } }, CD.fmtT(sl.time)), h('small.dim', `${t('al.sg.dev')}: ${sl.deviceName} · ${r.requested && sl.diff ? t('al.sg.diff', { n: sl.diff }) : t('al.sg.exact')}`),
          h('button.btn.pri', { type: 'button', onclick: () => { if (!a.patient_id) return CD.toast(t('al.sg.link'), 'bad'); d.close_(); CD.addSessionDialog({ date, hour: Number(sl.time.slice(0, 2)), time: sl.time, typeId: r.typeId, deviceId: sl.deviceId, patientId: a.patient_id, onDone: () => markAssigned(a) }); } }, ic('check', 's'), t('al.sg.apply')))
          : h('.card.ins', { style: { padding: '10px', display: 'grid', gap: '6px' } }, h('b', { style: { color: 'var(--bad, #c0392b)' } }, r.open ? t('al.sg.full') : t('al.sg.closed')), h('button.btn.sm', { type: 'button', onclick: () => { date = CD.addDays(date, 1); run(); } }, ic(CD.lang === 'ar' ? 'left' : 'right', 's'), t('al.sg.next')))]);
    };
    typeSel.addEventListener('change', run); const d = CD.dialog({ title: `${t('al.sg.title')} — ${a.patient_name}`, cls: 'sm', body }); await run();
  });
}
async function matchBlock(a) {
  const m = await matches(a); const box = h('.al-match');
  const bound = a.patient_id ? m.matches.find((x) => x.id === a.patient_id) || null : null;
  if (a.patient_id) {
    const nm = bound ? bound.name : '#' + a.patient_id;
    CD.mount(box, h('.row', h('span.pill.ok', ic('check', 's'), `${t('al.bound')}: ${nm}`), h('.sp'), h('button.btn.sm.flat', { type: 'button', onclick: () => CD.openProfile(a.patient_id) }, t('al.open'))));
    return box;
  }
  if (m.mode === 'none') { if (CD.can('patients.add')) CD.mount(box, h('button.btn.sm', { type: 'button', onclick: () => CD.quickPatient({ name: a.patient_name, phone: a.phone || '', onDone: (pid) => pid && bind(a, pid) }) }, ic('plus', 's'), t('al.create'))); return box; }
  const sel = h('select.in', h('option', { value: '' }, t('al.pick')), m.matches.map((x) => h('option', { value: x.id }, `${x.name}${x.phone ? ' · ' + x.phone : ''}${x.age != null ? ' · ' + x.age : ''}`)));
  sel.addEventListener('change', () => { if (sel.value) bind(a, Number(sel.value)); });
  CD.mount(box, h('small.dim', m.mode === 'phone' ? t('al.pickPhone') : t('al.pickName')), sel, m.mode === 'name' && CD.can('patients.add') ? h('button.btn.sm.flat', { type: 'button', onclick: () => CD.quickPatient({ name: a.patient_name, phone: a.phone || '', onDone: (pid) => pid && bind(a, pid) }) }, ic('plus', 's'), t('al.create')) : null);
  return box;
}

async function draw(id) {
  const c = cards.get(id); if (!c) return; const a = c.a; const assigned = a.cc_state === 'assigned' || a.kind === 'doctor';
  const title = a.kind === 'therapy' ? t('al.titleTh') : t('al.titleDoc');
  const row = (label, val, extra) => h('.al-row', h('small.dim', label), h('b.al-v', val), extra || null);
  if (c.min) { CD.mount(c.el, [h('.al-hd', h('span.al-ic', { html: ic('phone', 's') }), h('b', a.patient_name), h('.sp'), small('down', t('al.min'), () => { c.min = false; draw(id); }))]); return; }
  const body = [
    h('.al-hd', h('span.al-ic', { html: ic('phone', 's') }), h('b', c.min ? a.patient_name : title), h('.sp'), c.min ? null : h('small.dim', a.by || a.added_by || ''), assigned && a.kind === 'therapy' ? h('span.pill.ok', t('al.assigned')) : null, small(c.min ? 'down' : 'up', t('al.min'), () => { c.min = !c.min; draw(id); })),
    row(t('al.name'), a.patient_name, h('.al-tools', small('copy', t('al.copy'), () => CD.copy(a.patient_name)), small('search', t('al.search'), () => searchDialog(a, (r) => bind(a, r.id))))),
    a.phone ? row(t('al.phone'), h('span', { dir: 'ltr' }, a.phone), h('.al-tools', small('copy', t('al.copy'), () => CD.copy(a.phone)))) : null,
    a.kind === 'doctor' ? row(t('al.when'), `${CD.fmtD(a.date)} · ${t('al.seq')} ${a.seq}`) : null,
    a.note ? h('.al-note', h('small.dim', t('al.notes')), h('div', a.note)) : null,
    a.kind === 'therapy' || !assigned ? await matchBlock(a) : null,
  ];
  if (a.kind === 'therapy' && !assigned) body.push(h('.al-acts', CD.can('sessions.add') ? h('button.btn.sm.pri', { type: 'button', disabled: !a.patient_id, onclick: () => (CD.can('patients.edit') ? CD.editPatient(a.patient_id, () => markAssigned(a)) : CD.addSessionDialog({ date: a.date && a.date > CD.iso() ? a.date : CD.iso(), hour: new Date().getHours(), patientId: a.patient_id, onDone: () => markAssigned(a) })) }, ic('calendar', 's'), t('al.assign')) : null, CD.can('sessions.add') && h('button.btn.sm', { type: 'button', onclick: () => suggestDialog(a) }, ic('clock', 's'), t('al.suggest')), h('button.btn.sm.flat', { type: 'button', onclick: () => dismiss(a) }, t('al.done'))));
  else body.push(actions(a));
  CD.mount(c.el, body);
}

CD.alerts = {
  filter() { for (const [id, c] of cards) if (!CD.alertOn(c.a.kind === 'doctor' ? 'doctor' : 'therapy')) { c.el.remove(); cards.delete(id); } CD.stackFilter(); },
  async add(a, live) {
    if (!a || !a.cc_alert) return; const cat = a.kind === 'doctor' ? 'doctor' : 'therapy';
    if (!CD.alertOn(cat)) { if (live) CD.toast(`${a.kind === 'therapy' ? t('al.titleTh') : t('al.titleDoc')}: ${a.patient_name}`); return; } // setting off: a short toast only
    if (cards.has(a.id)) { cards.get(a.id).a = a; return draw(a.id); } const el = h('.ns-card', { 'data-id': a.id, 'data-cat': cat, role: 'alert' }); cards.set(a.id, { a, el }); lane().append(el); await draw(a.id); CD.stackFilter(); },
  async load() { if (!CD.user) return; const rows = await CD.call('listCcAlerts').catch(() => []); const keep = new Set(rows.map((r) => r.id)); for (const [id, c] of cards) if (!keep.has(id)) { c.el.remove(); cards.delete(id); } for (const r of rows) await CD.alerts.add(r); CD.stackPlace(); },
  clear() { cards.forEach((c) => c.el.remove()); cards.clear(); CD.stackPlace(); },
  async arrived(e) { const a = await CD.call('getDoctorAppt', { id: e.id }).catch(() => null); if (a && a.cc_alert) { await CD.alerts.add(a, true); try { CD.beep && CD.beep('ok'); } catch { /* ok */ } } },
};
const base = CD.enterApp; CD.enterApp = async (...x) => { await base(...x); CD.alerts.load(); };
const out = CD.logout; CD.logout = async (...x) => { CD.alerts.clear(); return out(...x); };
})();

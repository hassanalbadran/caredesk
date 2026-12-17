'use strict';
/* Barcode card (floating window, never takes focus). Shows who was scanned, their nearest session today and the quick actions. */
CD.addDict({
  'sc.notfound': 'لم يتم العثور على مراجع بهذا الباركود', 'sc.close': 'إغلاق', 'sc.noSess': 'لا توجد جلسة اليوم', 'sc.sess': 'أقرب جلسة اليوم', 'sc.more': 'جلسات اليوم: {n}',
  'sc.arrive': 'تسجيل حضور', 'sc.timer': 'بدء المؤقت', 'sc.add': 'إضافة جلسة', 'sc.doc': 'حجز طبيب', 'sc.open': 'فتح الملف', 'sc.arrived': 'تم تسجيل الحضور', 'sc.started': 'بدأ المؤقت', 'sc.fail': 'تعذّر التنفيذ',
  'sc.st.booked': 'محجوز', 'sc.st.arrived': 'حاضر', 'sc.st.in_session': 'في الجلسة', 'sc.st.attended': 'تمت', 'sc.archived': 'ملف مؤرشف'
}, {
  'sc.notfound': 'No patient found for this barcode', 'sc.close': 'Close', 'sc.noSess': 'No session today', 'sc.sess': 'Nearest session today', 'sc.more': 'Sessions today: {n}',
  'sc.arrive': 'Check in', 'sc.timer': 'Start timer', 'sc.add': 'Add session', 'sc.doc': 'Doctor visit', 'sc.open': 'Open file', 'sc.arrived': 'Checked in', 'sc.started': 'Timer started', 'sc.fail': 'Could not do that',
  'sc.st.booked': 'Booked', 'sc.st.arrived': 'Arrived', 'sc.st.in_session': 'In session', 'sc.st.attended': 'Done', 'sc.archived': 'Archived file'
});
(() => {
  const { h, t, ic } = CD; const root = document.getElementById('scn'); let cur = null;
  const close = () => window.cd.sys('scanClose', {}).catch(() => {});
  const act = (a) => window.cd.sys('scanAct', { act: a, patientId: cur && cur.patient && cur.patient.id, bookingId: cur && cur.booking && cur.booking.id }).catch(() => {});
  const call = async (m, a) => { const r = await window.cd.call(m, a); if (!r.ok) throw new Error(r.error || r.code); return r.data; };
  const x = () => h('button.scn-x', { type: 'button', title: t('sc.close'), 'aria-label': t('sc.close'), onclick: close, html: ic('x', 's') });
  function draw(d) {
    cur = d; root.textContent = '';
    if (!d.found) { root.append(h('.scn.scn-nf', h('span.scn-nfi', { html: ic('search', 's') }), h('div', h('b', t('sc.notfound')), h('div.dim.ltr', d.code)), x())); return; }
    const p = d.patient, b = d.booking, can = new Set(d.can || []); const msg = h('.scn-msg.dim', { 'aria-live': 'polite' });
    const state = b ? h('span.scn-pill.st-' + b.status, t('sc.st.' + b.status)) : null;
    const btn = (key, icon, fn, primary, ok) => ok === false ? null : h('button.btn' + (primary ? '.pri' : ''), { type: 'button', 'data-k': key, onclick: fn }, h('span', { html: ic(icon, 's') }), t(key));
    const run = async (fn, okKey) => { try { await fn(); msg.textContent = t(okKey); msg.className = 'scn-msg ok'; } catch (e) { msg.textContent = t('sc.fail') + (e.message ? ' — ' + e.message : ''); msg.className = 'scn-msg bad'; } };
    const canArrive = b && b.status === 'booked' && can.has('mark_attendance'), canTimer = b && (b.status === 'booked' || b.status === 'arrived') && can.has('mark_attendance');
    root.append(h('.scn',
      h('.scn-h', h('div.scn-who', h('b.scn-nm', p.name), p.archived ? h('span.scn-pill', t('sc.archived')) : null, h('div.dim.ltr', [p.phone, p.barcode].filter(Boolean).join('  ·  '))), x()),
      h('.scn-s', b ? [h('div.dim', t('sc.sess')), h('div.scn-row', h('b.ltr', CD.fmtT(b.time)), h('span', [b.typeName, b.deviceName, b.therapistName].filter(Boolean).join(' · ')), state), d.todayCount > 1 ? h('div.dim', t('sc.more', { n: d.todayCount })) : null] : h('div.dim', t('sc.noSess'))),
      msg,
      h('.scn-a',
        canArrive ? btn('sc.arrive', 'check', () => run(async () => { await call('markArrived', { id: b.id }); b.status = 'arrived'; state.className = 'scn-pill st-arrived'; state.textContent = t('sc.st.arrived'); root.querySelector('[data-k="sc.arrive"]').remove(); }, 'sc.arrived'), true) : null,
        canTimer ? btn('sc.timer', 'clock', () => run(async () => { await call('startTimer', { id: b.id }); b.status = 'in_session'; state.className = 'scn-pill st-in_session'; state.textContent = t('sc.st.in_session'); root.querySelectorAll('[data-k="sc.arrive"],[data-k="sc.timer"]').forEach((n) => n.remove()); }, 'sc.started')) : null,
        btn('sc.add', 'plus', () => act('session'), false, can.has('edit_patient')),
        btn('sc.doc', 'steth', () => act('doctor'), false, can.has('add_patient')),
        btn('sc.open', 'user', () => act('profile'))
      )));
  }
  window.cd.on('scan:data', (d) => draw(d));
  (async () => { try { CD.S = await CD.call('getSettings'); CD.applyLook(); } catch { /* defaults */ } })();
})();

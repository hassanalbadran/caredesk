'use strict';
/* v1.4.8 polish: one focus ring, keyboard shortcuts (+ F1 sheet), and the three page states every screen needs: empty, loading, error.
   Single-letter shortcuts are deliberately avoided: a barcode scanner types letters and digits. */
(() => {
  const { h, t, ic } = CD;
  CD.addDict({
    'em.loadFail': 'تعذّر تحميل الصفحة', 'em.reload': 'إعادة التحميل', 'em.loading': 'جارٍ التحميل',
    'em.patNone': 'لا يوجد مرضى بعد', 'em.patNoneHint': 'أضف أول مريض ليظهر هنا ويمكنك حجز جلساته.', 'em.patNoMatch': 'لا يوجد مرضى يطابقون بحثك', 'em.patNoMatchHint': 'جرّب كلمة أقصر أو امسح المرشحات.', 'em.patSecNone': 'لا يوجد أحد في هذا القسم',
    'em.dayNone': 'لا جلسات بهذه المرشحات', 'em.dayNoneHint': 'غيّر اليوم أو المرشحات، أو أضف حجزًا من التقويم.', 'em.toCal': 'الانتقال إلى التقويم',
    'ks.title': 'اختصارات لوحة المفاتيح', 'ks.nav': 'الانتقال إلى القسم رقم 1 إلى 9، و0 للعاشر (بترتيب القائمة الجانبية)', 'ks.find': 'البحث في الصفحة الحالية', 'ks.add': 'إضافة مريض', 'ks.help': 'هذه القائمة', 'ks.esc': 'إغلاق النافذة أو البطاقة أو تخطي الجولة', 'ks.zoom': 'تكبير وتصغير الواجهة / الحجم الافتراضي', 'ks.close': 'إغلاق'
  }, {
    'em.loadFail': 'Could not load this page', 'em.reload': 'Reload', 'em.loading': 'Loading',
    'em.patNone': 'No patients yet', 'em.patNoneHint': 'Add the first patient to see them here and book their sessions.', 'em.patNoMatch': 'No patients match your search', 'em.patNoMatchHint': 'Try a shorter word or clear the filters.', 'em.patSecNone': 'Nobody in this section',
    'em.dayNone': 'No sessions match these filters', 'em.dayNoneHint': 'Change the day or the filters, or add a booking from the calendar.', 'em.toCal': 'Go to the calendar',
    'ks.title': 'Keyboard shortcuts', 'ks.nav': 'Go to section 1 to 9, and 0 for the tenth (side menu order)', 'ks.find': 'Search the current page', 'ks.add': 'Add a patient', 'ks.help': 'This list', 'ks.esc': 'Close a window or card, or skip the tour', 'ks.zoom': 'Zoom the interface in / out / reset', 'ks.close': 'Close'
  });

  // ---- page states
  CD.empty = ({ icon = 'info', title, hint, actions = [] }) => h('section.empty-st', { role: 'status' }, h('span.empty-ic', { html: ic(icon, 'l') }), h('b', title), hint ? h('p.dim', hint) : null, actions.length ? h('.row', { style: { justifyContent: 'center' } }, actions) : null);
  CD.skeleton = (rows = 5) => h('.skel', { role: 'status', 'aria-busy': 'true', 'aria-label': t('em.loading') }, Array.from({ length: rows }, (_, i) => h('i', { style: { width: (96 - (i % 3) * 14) + '%' } })));
  CD.pageError = (v, e) => { try { console.error(e); } catch { /* ignore */ } v.replaceChildren(CD.empty({ icon: 'warn', title: t('em.loadFail'), hint: (e && e.message) || '', actions: [h('button.btn.pri', { onclick: () => CD.refresh() }, ic('refresh', 's'), t('em.reload'))] })); };

  // ---- keyboard
  const navBtns = () => [...document.querySelectorAll('.rail button[id^=nav-]')];
  const tag = () => { navBtns().forEach((b, i) => { if (i < 10 && !(b.dataset.tip || '').includes('Alt+')) b.dataset.tip = (b.dataset.tip || '') + ' (Alt+' + ((i + 1) % 10) + ')'; }); };
  const find = () => { const f = () => { const el = document.querySelector('#main input.in'); if (el) { el.focus(); el.select(); return true; } return false; }; if (!f()) { CD.go('patients'); setTimeout(f, 300); } };
  CD.shortcuts = () => {
    const rows = [['Alt + 1 … 9, 0', 'ks.nav'], ['Ctrl + K', 'ks.find'], ['Alt + N', 'ks.add'], ['Esc', 'ks.esc'], ['Ctrl + / −  ·  Ctrl + 0', 'ks.zoom'], ['F1', 'ks.help']];
    const d = CD.dialog({ title: t('ks.title'), cls: 'sm', body: h('table.tbl', h('tbody', rows.map(([k, l]) => h('tr', h('td', h('kbd', k)), h('td', t(l)))))), foot: [h('button.btn.pri', { onclick: () => d.close() }, t('ks.close'))] });
  };
  addEventListener('keydown', (e) => {
    if (!CD.user || e.defaultPrevented || (CD.tutorial && CD.tutorial.active())) return;
    if (e.key === 'F1') { e.preventDefault(); if (!document.querySelector('dialog[open]')) CD.shortcuts(); return; }
    if (document.querySelector('dialog[open]')) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if (m) { const b = navBtns()[(Number(m[1]) + 9) % 10]; if (b) { e.preventDefault(); b.click(); b.focus(); } return; }
      if (e.code === 'KeyN' && CD.perms.includes('add_patient')) { e.preventDefault(); CD.editPatient(null, () => CD.refresh()); }
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') { e.preventDefault(); find(); }
  });
  const baseLayout = CD.layout; CD.layout = (...a) => { const r = baseLayout(...a); tag(); return r; };
})();

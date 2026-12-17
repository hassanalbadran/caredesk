'use strict';
/* v0.1.1 extras: quick account menu, developer panel (F12), guided tour, sign-out screen, trial watermark, permission notes. */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  'qm.theme': 'الثيم', 'qm.lang': 'اللغة', 'qm.font': 'حجم الخط', 'qm.tour': 'جولة تعريفية', 'qm.settings': 'كل الإعدادات', 'qm.license': 'الاشتراك والحساب', 'qm.switch': 'تبديل المستخدم', 'qm.plan': 'الباقة',
  'tour.next': 'التالي', 'tour.prev': 'السابق', 'tour.skip': 'تخطي', 'tour.done': 'ابدأ العمل', 'tour.of': '{a} من {b}', 'tour.replay': 'إعادة الجولة التعريفية', 
  'so.title': 'تم تسجيل الخروج', 'so.acct': 'الدخول بحساب CareDesk',
  'dev.title': 'أدوات المطوّر', 'dev.code': 'رمز الدخول', 'dev.bad': 'الرمز غير صحيح', 'dev.net': 'الشبكة', 'dev.offline': 'فصل الشبكة (وضع بلا إنترنت)', 'dev.hb': 'اتصال بالخادم الآن', 'dev.errors': 'سجل الأخطاء', 'dev.clear': 'مسح السجل', 'dev.copy': 'نسخ التشخيص', 'dev.tools': 'فتح أدوات Chromium', 'dev.state': 'حالة النظام', 'dev.noerr': 'لا أخطاء', 'dev.open': 'فتح',
  'wm.text': 'نسخة تجريبية · CareDesk',
  'pd.view_today': 'رؤية جلسات اليوم والمرضى.', 'pd.mark_attendance': 'تسجيل حضور المريض والتراجع عنه.', 'pd.add_patient': 'إضافة مرضى جدد وتوزيع جلساتهم.', 'pd.edit_patient': 'تعديل بيانات المريض وجدول جلساته.', 'pd.delete_patient': 'حذف مريض أو نقله للأرشيف نهائياً.', 'pd.view_calendar': 'فتح التقويم وإحصائياته.', 'pd.view_stats': 'رؤية الإحصائيات ولوحة المدير.', 'pd.view_income': 'رؤية المبالغ المالية (الأسعار والدخل والخسارة).', 'pd.reschedule': 'سحب الجلسات بين الساعات والأيام.', 'pd.cancel_session': 'حذف جلسة من الجدول.', 'pd.settings_look': 'تغيير المظهر واللغة والتحديث فقط، دون باقي الإعدادات.', 'pd.import_export': 'استيراد وتصدير أسماء المرضى.', 'pd.diagnostics': 'زر التشخيص والإصلاح التلقائي.', 'pd.use_tools': 'استخدام الأدوات: واتساب، روابط التقييم.', 'pd.print': 'طباعة الوصولات.', 'pd.manage_settings': 'تغيير إعدادات البرنامج والعيادة والجلسات.', 'pd.manage_staff': 'إضافة السكرتارية وتعديل صلاحياتهم.', 'pd.backup': 'تصدير واستيراد النسخ الاحتياطية.', 'pd.view_audit': 'رؤية سجل النشاطات (من فعل ماذا ومتى).',
  'ra.title': 'ربط منصة التقييم (API)', 'ra.base': 'رابط المنصة (https)', 'ra.token': 'رمز الربط', 'ra.on': 'تفعيل الربط', 'ra.help': 'يتطلب باقة Pro أو أعلى. أدخل رابط المنصة والرمز الذي تعطيك إياه، وعند إنشاء روابط التقييم يُرسل الطلب للمنصة وتعود الروابط جاهزة.', 'ra.pro': 'هذه الميزة لباقة Pro وأعلى'
}, {
  'qm.theme': 'Theme', 'qm.lang': 'Language', 'qm.font': 'Font size', 'qm.tour': 'Guided tour', 'qm.settings': 'All settings', 'qm.license': 'Subscription & account', 'qm.switch': 'Switch user', 'qm.plan': 'Plan',
  'tour.next': 'Next', 'tour.prev': 'Back', 'tour.skip': 'Skip', 'tour.done': 'Start working', 'tour.of': '{a} of {b}', 'tour.replay': 'Replay guided tour', 
  'so.title': 'Signed out', 'so.acct': 'Sign in with CareDesk account',
  'dev.title': 'Developer tools', 'dev.code': 'Access code', 'dev.bad': 'Wrong code', 'dev.net': 'Network', 'dev.offline': 'Cut network (offline mode)', 'dev.hb': 'Contact server now', 'dev.errors': 'Error log', 'dev.clear': 'Clear log', 'dev.copy': 'Copy diagnostics', 'dev.tools': 'Open Chromium DevTools', 'dev.state': 'System state', 'dev.noerr': 'No errors', 'dev.open': 'Open',
  'wm.text': 'Trial version · CareDesk',
  'pd.view_today': 'See today’s sessions and patients.', 'pd.mark_attendance': 'Mark a patient attended and undo it.', 'pd.add_patient': 'Add new patients and distribute their sessions.', 'pd.edit_patient': 'Edit patient data and session schedule.', 'pd.delete_patient': 'Delete a patient or archive permanently.', 'pd.view_calendar': 'Open the calendar and its statistics.', 'pd.view_stats': 'See statistics and the manager dashboard.', 'pd.view_income': 'See money amounts (prices, income, loss).', 'pd.reschedule': 'Drag sessions between hours and days.', 'pd.cancel_session': 'Delete a session from the schedule.', 'pd.settings_look': 'Change appearance, language and updates only — nothing else in Settings.', 'pd.import_export': 'Import and export patient names.', 'pd.diagnostics': 'Diagnostics and auto-repair button.', 'pd.use_tools': 'Use tools: WhatsApp, rating links.', 'pd.print': 'Print receipts.', 'pd.manage_settings': 'Change app, clinic and session settings.', 'pd.manage_staff': 'Add staff and edit their permissions.', 'pd.backup': 'Export and import backups.', 'pd.view_audit': 'See the activity log (who did what, when).',
  'ra.title': 'Rating platform link (API)', 'ra.base': 'Platform URL (https)', 'ra.token': 'Link token', 'ra.on': 'Enable link', 'ra.help': 'Requires Pro or higher. Enter the platform URL and the token it gives you; when you create rating links the request goes to the platform and ready links come back.', 'ra.pro': 'This feature needs Pro or higher'
});

// ---- error capture (shown in the developer panel) ----
CD.errLog = CD.errLog || [];
const logErr = (m) => { CD.errLog.push({ at: new Date().toLocaleTimeString(), m: String(m).slice(0, 400) }); if (CD.errLog.length > 200) CD.errLog.shift(); };
window.addEventListener('error', (e) => logErr(e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
window.addEventListener('unhandledrejection', (e) => logErr('Promise: ' + (e.reason && e.reason.message || e.reason)));

// ---- permission notes + role presets (used by Settings > staff) ----
CD.permNote = (p) => CD.help(t('pd.' + p));
CD.rolePreset = (role) => ((window.CD_PLANS.ROLE_PERMS || {})[role] || []).slice();

// ---- rating platform API (Pro+) ----
CD.ratingApiForm = (save) => {
  const c = (CD.S && CD.S.ratingApi) || {}; const pro = CD.lic && CD.lic.tier !== 'trial';
  const on = h('input.switch', { type: 'checkbox', checked: !!c.enabled, disabled: !pro }), base = h('input.in', { value: c.base || '', placeholder: 'https://…', style: { direction: 'ltr' }, disabled: !pro }), tok = h('input.in', { type: 'password', value: c.token || '', style: { direction: 'ltr' }, disabled: !pro });
  return h('div', { style: { display: 'grid', gap: '10px' } }, h('.row', h('b', t('ra.title')), CD.help(t('ra.help')), pro ? null : h('span.pill.warn', t('ra.pro'))), h('label.chk.row', on, t('ra.on')),
    h('label.fld', h('span', t('ra.base')), base), h('label.fld', h('span', t('ra.token')), tok),
    h('button.btn.pri', { disabled: !pro, onclick: () => save({ ratingApi: { enabled: on.checked, base: base.value.trim(), token: tok.value.trim() } }) }, ic('save', 's'), t('save')));
};
CD.ratingPush = async (links) => {
  const c = (CD.S && CD.S.ratingApi) || {}; if (!c.enabled || !CD.lic || CD.lic.tier === 'trial') return links;
  const r = await CD.sys('ratingApi', { base: c.base, token: c.token, items: links.map((l) => ({ token: l.token, name: l.name, date: l.date })) });
  if (!r.ok) { CD.toast('API: ' + r.code, 'bad'); return links; }
  return links.map((l) => (r.links[l.token] ? { ...l, url: r.links[l.token] } : l));
};

// ---- sign-out screen ----
CD.logout = async () => {
  await CD.call('logout'); CD.user = null; CD.showScreen();
  const list = await CD.call('listSecretaries').catch(() => []);
  if (!list.length) { const a = await CD.call('autoLogin'); return a.ok ? CD.enterApp() : CD.Auth.picker(a.pick || []); }
  CD.Auth.picker(list, true);
};

// ---- quick account menu ----
CD.quickMenu = (anchor) => {
  const st = CD.lic || {}; const S = CD.S || {};
  const save = (patch) => CD.try(async () => { CD.S = await CD.call('saveSettings', { patch }); CD.applyLook(); });
  const themes = h('.seg', ['dark', 'light', 'sand', 'ocean'].map((k) => h('button', { class: S.theme === k ? 'on' : '', onclick: async (ev) => { await save({ theme: k }); themes.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === ev.target)); } }, t('th.' + k))));
  const langs = h('.seg', ['ar', 'en'].map((l) => h('button', { class: CD.lang === l ? 'on' : '', onclick: async () => { await save({ lang: l }); CD.setLang(l); CD.layout(); CD.go(CD.route.name, CD.route.arg); } }, l === 'ar' ? 'العربية' : 'English')));
  const fs = h('input', { type: 'range', min: 0.85, max: 1.3, step: 0.05, value: S.fontScale || 1, onchange: (e) => save({ fontScale: Number(e.target.value) }) });
  const row = (lbl, el) => h('div', { style: { display: 'grid', gap: '4px' } }, h('small.dim', lbl), el);
  const item = (icon, lbl, fn) => h('button.btn.flat.sm', { style: { justifyContent: 'flex-start', width: '100%' }, onclick: () => { document.querySelectorAll('.pop').forEach((p) => { try { p.hidePopover(); } catch { /* ok */ } }); fn(); } }, ic(icon, 's'), lbl);
  CD.popover(anchor, h('div', { style: { display: 'grid', gap: '10px', minWidth: '230px' } },
    h('b', (CD.user && CD.user.name) || ''), CD.PAID ? h('small.dim', t('qm.plan') + ': ' + (st.tier || 'trial').toUpperCase() + (st.daysLeft != null ? ' · ' + st.daysLeft + 'd' : '')) : null,
    row(t('qm.theme'), themes), row(t('qm.lang'), langs), row(t('qm.font'), fs),
    item('settings', t('qm.settings'), () => CD.go('settings')), CD.PAID ? item('lock', t('qm.license'), () => CD.go('settings', 'license')) : item('lock', t('set.account'), () => CD.go('settings', 'license')),
    item('tools', t('dg.open'), () => CD.diagPanel()), item('info', t('qm.tour'), () => CD.tour(true)), item('users', t('qm.switch'), CD.logout)));
};
const baseRender = CD.renderMeta;
CD.renderMeta = () => { baseRender(); const m = document.getElementById('ttl-meta'); if (m && !m.dataset.q) { m.dataset.q = 1; m.classList.add('clk'); m.addEventListener('click', () => CD.quickMenu(m)); } };

// ---- trial watermark on printed receipts ----
const baseReceipt = CD.renderReceiptHTML;
CD.renderReceiptHTML = (...a) => {
  const html = baseReceipt(...a);
  if (!CD.lic || CD.lic.tier !== 'trial') return html;
  const wm = `<div style="position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;z-index:9"><div style="transform:rotate(-30deg);font:700 7mm Arial,sans-serif;color:rgba(0,0,0,.13);white-space:nowrap;letter-spacing:1mm">${t('wm.text')}</div></div>`;
  return html.includes('</body>') ? html.replace('</body>', wm + '</body>') : html + wm;
};

// the guided tour lives in tutorial.js

// ---- developer panel (F12 + code) ----
CD.devPanel = async () => {
  const code = h('input.in', { type: 'password', autocomplete: 'off', placeholder: t('dev.code'), style: { direction: 'ltr' } });
  const go = async (close) => { const r = await CD.sys('devUnlock', { code: code.value }).catch(() => ({})); if (!r.ok) return CD.toast(t('dev.bad'), 'bad'); close(); open(); };
  CD.dialog({ title: t('dev.title'), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, code), foot: (close) => [h('button.btn.pri', { onclick: () => go(close) }, t('dev.open'))] });
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('dialog[open] .df .btn.pri').click(); }); setTimeout(() => code.focus(), 50);
  async function open() {
    const net = await CD.sys('devState').catch(() => ({})); const off = h('input.switch', { type: 'checkbox', checked: !!net.offline, onchange: (e) => CD.sys('devNet', { offline: e.target.checked }).then((r) => CD.toast(r.offline ? 'OFFLINE' : 'ONLINE')) });
    const info = h('pre', { style: { margin: 0, fontSize: '11px', direction: 'ltr', whiteSpace: 'pre-wrap', maxHeight: '160px', overflow: 'auto' } });
    const errs = h('pre', { style: { margin: 0, fontSize: '11px', direction: 'ltr', whiteSpace: 'pre-wrap', maxHeight: '180px', overflow: 'auto', color: 'var(--bad)' } });
    const refresh = async () => { const [l, i] = await Promise.all([CD.sys('license'), CD.sys('info')]); info.textContent = JSON.stringify({ license: l, app: i, lang: CD.lang, route: CD.route, user: CD.user && CD.user.name }, null, 1); errs.textContent = CD.errLog.length ? CD.errLog.map((x) => x.at + '  ' + x.m).join('\n') : t('dev.noerr'); };
    CD.dialog({ title: t('dev.title'), body: h('div', { style: { display: 'grid', gap: '14px' } },
      h('.row', h('b', t('dev.net')), h('.sp'), h('label.chk.row', off, t('dev.offline'))),
      h('.row', h('button.btn.sm', { onclick: () => CD.try(async () => { await CD.sys('heartbeat'); await refresh(); CD.toast('OK'); }) }, ic('refresh', 's'), t('dev.hb')), h('button.btn.sm', { onclick: () => CD.sys('devtools') }, ic('tools', 's'), t('dev.tools'))),
      h('b', t('dev.state')), info, h('.row', h('b', t('dev.errors')), h('.sp'), h('button.btn.sm', { onclick: () => { CD.errLog.length = 0; refresh(); } }, t('dev.clear')), h('button.btn.sm', { onclick: () => CD.copy(info.textContent + '\n\n' + errs.textContent) }, t('dev.copy'))), errs) });
    refresh();
  }
};
window.addEventListener('keydown', (e) => { if (e.key === 'F12') { e.preventDefault(); if (!document.querySelector('dialog[open]')) CD.devPanel(); } });
})();

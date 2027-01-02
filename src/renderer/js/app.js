'use strict';
(() => {
const { h, t, ic, $ } = CD;
CD.addDict({
  'nav.newBooking': 'إضافة مراجع', 'nav.today': 'اليوم', 'nav.whatsapp': 'واتساب', 'nav.patients': 'سجل المراجعين', 'nav.calendar': 'الكالندر', 'nav.tools': 'الأدوات', 'nav.alerts': 'التنبيهات', 'nav.settings': 'الإعدادات',
  welcomeUser: 'أهلاً {name}', logout: 'تسجيل الخروج', daysLeft: 'متبقٍ {n} يوم', lifetime: 'شكراً لك — ترخيص مدى الحياة', trial: 'تجربة مجانية', trialLeft: 'تجربة: متبقٍ {n} يوم', expSoon: 'ينتهي اشتراكك قريباً ({n} يوم) — جدّد لتجنب التوقف.', noUpdate: 'أنت على أحدث إصدار', checkUpdate: 'التحقق من التحديثات', confirmEmailHint: 'بريدك غير مؤكَّد — أكّده لحماية حسابك.', 
  minimize: 'تصغير', maximize: 'تكبير', closeApp: 'إغلاق', syncBusy: 'جارٍ المزامنة…', syncDone: 'متزامن', syncOffline: 'المزامنة متوقفة مؤقتاً'
}, {
  'nav.newBooking': 'Add patient', 'nav.today': 'Today', 'nav.whatsapp': 'WhatsApp', 'nav.patients': 'Patient records', 'nav.calendar': 'Calendar', 'nav.tools': 'Tools', 'nav.alerts': 'Alerts', 'nav.settings': 'Settings',
  welcomeUser: 'Welcome {name}', logout: 'Sign out', daysLeft: '{n} days left', lifetime: 'Thank you — lifetime licence', trial: 'Free trial', trialLeft: 'Trial: {n} days left', expSoon: 'Your subscription ends soon ({n} days) — renew to avoid interruption.', noUpdate: 'You are up to date', checkUpdate: 'Check for updates', confirmEmailHint: 'Your email is not confirmed — confirm it to secure your account.', 
  minimize: 'Minimize', maximize: 'Maximize', closeApp: 'Close', syncBusy: 'Syncing…', syncDone: 'Up to date', syncOffline: 'Sync paused offline'
});
CD.addDict({ 'noAccess.title': 'ما عندك صلاحية لهذه الصفحة', 'noAccess.hint': 'اطلب من مدير العيادة يفعّلها لحسابك من الإعدادات ثم الموظفين', 'noAccess.back': 'ارجع لصفحتي', 'err.FORBIDDEN': 'ما عندك صلاحية لهذا الإجراء', 'err.STAFF_ABOVE': 'ما تكدر تنطي أو تعدّل صلاحيات أعلى من صلاحياتك', 'err.LAST_ADMIN': 'لازم يبقى مدير واحد على الأقل بصلاحية كاملة' },
  { 'noAccess.title': 'You cannot open this page', 'noAccess.hint': 'Ask the clinic manager to allow it for your account in Settings, Staff', 'noAccess.back': 'Back to my page', 'err.FORBIDDEN': 'You do not have permission for this', 'err.STAFF_ABOVE': 'You cannot give or change permissions above your own', 'err.LAST_ADMIN': 'At least one full manager must remain' });
CD.views = {}; CD.perms = []; CD.route = { name: 'today', arg: null };
// the side rail holds the daily pages only; every other page is reached from Tools
const NAV = [['today', 'calendar'], ['calendar', 'today'], ['doctors', 'steth'], ['whatsapp', 'chat'], ['tools', 'tools'], ['settings', 'settings']];
// true when the person holds any one of the keys (core/perms.js); no key = everyone
CD.can = (...keys) => !keys.length || keys.flat().some((k) => CD.perms.includes(k));
CD.SES = ['today.view', 'calendar.view'];
CD.TOOL_PAGES = [['patients', 'users', 'patients.view'], ['staff', 'check', 'staff.view'], ['payroll', 'wallet', 'payroll.view'], ['history', 'refresh', 'history.view']];
CD.toolPages = () => CD.TOOL_PAGES.filter(([, , p]) => CD.can(p));
CD.TOOL_PANELS = ['tools.stats', 'tools.calls', 'tools.rating', 'tools.absent'];
// one table decides both what the side rail shows and which pages may be opened at all
const PAGE_NEEDS = { today: ['today.view'], calendar: ['calendar.view'], type: ['calendar.view'], device: ['calendar.view'], doctors: ['doctor.view'], whatsapp: ['wa.view'], patients: ['patients.view'], staff: ['staff.view'], payroll: ['payroll.view'], history: ['history.view'], tools: ['patients.view', 'staff.view', 'payroll.view', 'history.view', ...CD.TOOL_PANELS] };
CD.canOpen = (name) => !PAGE_NEEDS[name] || CD.can(PAGE_NEEDS[name]);
CD.home = () => ['calendar', 'today', 'doctors', 'whatsapp', 'patients', 'staff', 'payroll', 'history', 'tools'].find((p) => CD.canOpen(p)) || 'settings';
const navShown = ([k]) => CD.canOpen(k);
const clinicName = () => (CD.S.clinic && CD.S.clinic.name) || '';

CD.layout = () => {
  const app = $('#app'); app.classList.remove('locked');
  app.replaceChildren(
    h('.title', h('b', 'CareDesk'), h('span.dim#ttl-clinic', clinicName() ? '· ' + clinicName() : ''), h('span.sync-state#sync-state', { role: 'status', 'aria-live': 'polite', hidden: true }), h('.sp'), h('.meta#ttl-meta'),
      CD.bell(), h('button.wb#upd', { 'data-tip': t('checkUpdate'), onclick: () => CD.checkUpdate(), html: ic('refresh', 's') }),
      h('button.wb', { 'data-tip': t('minimize'), onclick: () => CD.sys('win', { op: 'min' }), html: ic('minus', 's') }),
      h('button.wb', { 'data-tip': t('maximize'), onclick: () => CD.sys('win', { op: 'max' }), html: ic('max', 's') }),
      h('button.wb.x', { 'data-tip': t('closeApp'), onclick: () => CD.sys('win', { op: 'close' }), html: ic('x', 's') })),
    h('.body', h('nav.rail#rail', CD.can('patients.add') && CD.addPatient ? h('button.rail-new', { type: 'button', 'data-act': 'new-booking', onclick: () => CD.addPatient() }, ic('plus'), h('span', t('nav.newBooking'))) : null,
      NAV.filter(navShown).map(([k, i]) => h('button', { id: 'nav-' + k, 'data-tip': t('nav.' + k), 'data-label': t('nav.' + k), onclick: () => CD.go(k), html: ic(i) })), h('.sp'),
      h('button#nav-logout-btn', { 'data-tip': t('logout'), 'data-label': t('logout'), onclick: CD.logout, html: ic('logout') })), h('main#main')),
    h('.foot', h('span#foot-user'), h('.sp'), h('span#foot-note'), h('span#foot-ver', 'CareDesk')));
  const rail = $('#rail'); // folds as soon as something is chosen; names come back after the pointer leaves
  rail.addEventListener('click', (e) => { if (e.detail && e.target.closest('button')) rail.classList.add('shut'); }); rail.addEventListener('mouseleave', () => rail.classList.remove('shut'));
  CD.renderMeta();
};
CD.renderMeta = () => {
  const st = CD.lic || {}, m = $('#ttl-meta'); if (!m) return; let lab = '';
  if (!CD.PAID) lab = ''; else if (st.status === 'active' && st.expiresAt == null) lab = t('lifetime');
  else if (st.status === 'trial') lab = t('trialLeft', { n: st.daysLeft }); else if (st.daysLeft != null) lab = t('daysLeft', { n: st.daysLeft });
  m.replaceChildren(...[h('span', (CD.user ? CD.user.name : '')), lab ? h('span.pill', { class: st.warn ? 'warn' : 'ok' }, lab) : null].filter(Boolean));
  const f = $('#foot-user'); if (f && CD.user) f.textContent = t('welcomeUser', { name: CD.user.name });
  const n = $('#foot-note'); if (n) n.textContent = (CD.PAID && st.warn) ? t('expSoon', { n: st.daysLeft }) : '';
  if (n && CD.account && !CD.account.emailVerified) n.textContent = (n.textContent ? n.textContent + ' · ' : '') + t('confirmEmailHint');
  const c = $('#ttl-clinic'); if (c) c.textContent = clinicName() ? '· ' + clinicName() : '';
};
CD.go = (name, arg) => {
  CD.route = { name, arg }; const lit = CD.TOOL_PAGES.some(([k]) => k === name) ? 'tools' : name; document.querySelectorAll('.rail button').forEach((b) => b.classList.toggle('on', b.id === 'nav-' + lit));
  const main = $('#main'); main.replaceChildren(); const v = h('.view'); main.append(v);
  if (!CD.canOpen(name)) { v.append(CD.empty({ icon: 'lock', title: t('noAccess.title'), hint: t('noAccess.hint'), actions: CD.home() !== name ? [h('button.btn.pri', { type: 'button', onclick: () => CD.go(CD.home()) }, t('noAccess.back'))] : [] })); return; }
  let r; try { r = (CD.views[name] || (() => {}))(v, arg); } catch (e) { CD.pageError(v, e); }
  if (r && r.then) { const sk = CD.skeleton(); const tm = setTimeout(() => { if (!v.childElementCount) v.append(sk); }, 200); r.then(() => { clearTimeout(tm); sk.remove(); }, (e) => { clearTimeout(tm); if (CD.route.name === name) CD.pageError(v, e); }); }
  if (CD.stackFilter) CD.stackFilter();
};
CD.refresh = () => CD.go(CD.route.name, CD.route.arg);
CD.logout = async () => { await CD.call('logout'); CD.user = null; CD.afterAuth(); };

CD.enterApp = async (target) => {
  const me = await CD.call('whoami'); CD.user = me.actor; CD.perms = me.perms; CD.role = me.role;
  CD.S = await CD.call('getSettings'); CD.applyLook(); CD.loadCustomFonts(); CD.account = await CD.sys('account');
  CD.layout(); CD.go(target && !target.startsWith('settings.') ? target : target ? 'settings' : CD.home(), target && target.startsWith('settings.') ? target.split('.')[1] : null);
  if (localStorage.getItem('cd.justRegistered')) { localStorage.removeItem('cd.justRegistered'); CD.thanksDialog(); }
  CD.badge(); CD.timerWatch(); CD.startUpdateWatch(); CD.sys('info').then((i) => { const f = document.getElementById('foot-ver'); if (f) f.textContent = 'CareDesk v' + i.version; }).catch(() => {}); CD.call('sweep').then(CD.badge).catch(() => {});
};
CD.afterAuth = async (target) => {
  const r = await CD.call('whoami').catch(() => null);
  if (r) return CD.enterApp(target);
  const a = await CD.call('autoLogin'); if (a.ok) return CD.enterApp(target);
  CD.mount($('#app'), h('div#screen')); $('#app').classList.add('locked'); CD.Auth.picker(a.pick);
};
CD.showScreen = () => { const app = $('#app'); app.classList.add('locked'); app.replaceChildren(h('.title', h('b', 'CareDesk'), h('.sp'), h('button.wb.x', { onclick: () => CD.sys('win', { op: 'close' }), html: ic('x', 's') })), h('div#screen', { style: { overflow: 'auto' } })); };
CD.onLocked = () => { CD.showScreen(); CD.sys('license').then((st) => CD.Auth.lock(st)); };
CD.boot = async () => {
  if (CD.popoutKind) return CD.popoutBoot();
  CD.showScreen(); const st = await CD.sys('license'); CD.lic = st; CD.edition = await CD.sys('edition').catch(() => ({ paid: false })); CD.PAID = !!CD.edition.paid;
  if (!st.canUse) { CD.applyLook(); return CD.Auth.lock(st); }
  CD.S = await CD.call('getSettings').catch(() => ({ lang: 'ar', theme: 'system', customCursor: true })); CD.applyLook();
  const acc = await CD.sys('account');
  if (!acc && !localStorage.getItem('cd.welcomed')) return CD.Auth.welcome();
  CD.afterAuth();
};
window.addEventListener('DOMContentLoaded', () => {
  CD.applyLook = CD.applyLook || (() => {}); CD.setLang('ar'); CD.applyCursor(true);
  window.cd.on('sync:state', (s) => { const el = $('#sync-state'); if (!el) return; el.hidden = false; el.classList.toggle('busy', s.state === 'syncing'); el.classList.toggle('offline', s.state === 'offline'); el.textContent = s.state === 'syncing' ? t('syncBusy') : s.state === 'offline' ? t('syncOffline') : t('syncDone'); });
  window.cd.on('data:changed', (e) => { if (!CD.user) return; if (e && e.profile) CD.openProfile(e.profile); else if (!document.querySelector('dialog[open]')) CD.refresh(); CD.badge(); }); // saved in a detached window
  window.cd.on('call:incoming', (r) => { if (CD.incomingCall) CD.incomingCall(r); });
  window.cd.on('cfg:applied', () => { CD.toast('تم تحديث إعدادات المركز من جهاز آخر'); CD.refresh(); });
  window.cd.on('scan:act', (r) => { if (!CD.user || !r) return; if (r.act === 'profile') CD.openProfile(r.patientId); else if (r.act === 'session') CD.addSessionDialog({ date: CD.iso(), patientId: r.patientId }); else if (r.act === 'doctor') CD.try(async () => { const p = await CD.call('getPatient', { id: r.patientId }); const pt = p.patient || p; CD.doctorApptForm({ name: pt.name, phone: pt.phone }); }); });
  window.cd.on('dq:changed', (e) => { if (e && e.kind === 'add' && CD.user) CD.alerts.arrived(e); if (CD.route.name === 'doctors') CD.refresh(); });
  window.cd.on('license:changed', (st) => { CD.lic = st; if (!st.canUse) CD.onLocked(); else CD.renderMeta(); });
  window.cd.on('notify', () => CD.badge());
  setInterval(() => { if (CD.user && CD.lic) CD.badge(); }, 60000);
  CD.boot();
});

})();

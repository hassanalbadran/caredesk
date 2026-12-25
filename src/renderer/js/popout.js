/* Detach a form into its own window (with "pin above all apps"). The same forms run in both places. */
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'po.detach': 'نافذة منفصلة', 'po.pin': 'تثبيت فوق كل التطبيقات', 'po.pinned': 'مثبّتة فوق الكل', 'po.open': 'النافذة المنفصلة مفتوحة أصلاً', 'po.next': 'تم الحفظ — النموذج جاهز للتالي' },
  { 'po.detach': 'Own window', 'po.pin': 'Keep above all apps', 'po.pinned': 'Pinned above all', 'po.open': 'That window is already open', 'po.next': 'Saved — ready for the next one' });
CD.popoutKind = new URLSearchParams(location.search).get('popout') || '';

// the side rail opens a pinned window directly, without opening the form inside the app first
CD.addDict({ 'po.float': 'نافذة عائمة', 'po.fPatient': 'مراجع جديد', 'po.fSession': 'حجز جلسة', 'po.fDoctor': 'حجز طبيب' }, { 'po.float': 'Floating window', 'po.fPatient': 'New patient', 'po.fSession': 'Book a session', 'po.fDoctor': 'Doctor booking' });
CD.floatMenu = (e) => {
  const open = (kind) => CD.try(async () => { const r = await CD.sys('popOpen', { kind, data: kind === 'patient' ? {} : { date: CD.iso() } }); if (r && r.existing) CD.toast(t('po.open')); });
  CD.ctx(e, [{ icon: 'plus', label: t('po.fPatient'), onclick: () => open('patient') }, { icon: 'cal', label: t('po.fSession'), onclick: () => open('session') }, { icon: 'user', label: t('po.fDoctor'), onclick: () => open('doctor') }]);
};

// header button on a form dialog: moves it (with what was typed) into its own window
CD.popBtn = (popout, close) => h('button.btn.sm.po-btn', { type: 'button', 'data-act': 'popout', onclick: () => CD.try(async () => {
  const r = await CD.sys('popOpen', { kind: popout.kind, data: popout.data() }); if (r && r.existing) return CD.toast(t('po.open')); close();
}) }, ic('popout', 's'), h('span', t('po.detach')));

// a row copied from a spreadsheet ("name <tab> phone") pasted into the name box fills both
CD.splitPaste = (nameEl, phoneEl) => nameEl.addEventListener('paste', (e) => {
  const raw = ((e.clipboardData && e.clipboardData.getData('text')) || '').trim(); if (!/[\t\n]/.test(raw)) return;
  const parts = raw.split(/[\t\r\n]+/).map((x) => x.trim()).filter(Boolean); const digits = (x) => CD.nd(x).replace(/[\s()+-]/g, '');
  const phone = parts.find((x) => /^\d{7,15}$/.test(digits(x))); const name = parts.find((x) => /\p{L}/u.test(x)); if (!name) return;
  e.preventDefault(); nameEl.value = name; nameEl.dispatchEvent(new Event('input', { bubbles: true }));
  if (phone) { const d = digits(phone); phoneEl.value = /^7\d{9}$/.test(d) ? '0' + d : d; phoneEl.dispatchEvent(new Event('input', { bubbles: true })); } // spreadsheets drop the leading 0
});

if (!CD.popoutKind) return;
let saved = false;
const pinBtn = () => {
  let on = false;
  const b = h('button.btn.sm.po-pin', { type: 'button', 'data-act': 'pin', 'aria-pressed': 'false' });
  const paint = () => { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('pri', on); b.innerHTML = ic('pin', 's'); b.append(h('span', t(on ? 'po.pinned' : 'po.pin'))); };
  const set = async (v) => { on = !!(await CD.sys('popPin', { on: v })); try { localStorage.setItem('cd.popPin', v ? '1' : '0'); } catch { /* ignore */ } paint(); };
  b.onclick = () => CD.try(() => set(!on)); paint();
  // pinned unless the person turned it off: staying in front of Excel is the reason to detach a form
  let want = true; try { want = localStorage.getItem('cd.popPin') !== '0'; } catch { /* ignore */ }
  if (want) CD.try(() => set(true));
  return b;
};
// the first dialog opened by openForm() fills the window; closing it either starts a fresh one (after a save) or closes the window
CD.popAdopt = (d) => { d.classList.add('popmain'); const dh = d.querySelector('.dh'); dh.insertBefore(pinBtn(), dh.lastElementChild); document.title = 'CareDesk — ' + dh.querySelector('h3').textContent; };
CD.popClosed = () => { if (!saved) return CD.sys('popClose'); CD.toast(t('po.next')); openForm({}); };
let keep = {}; // what the next empty form should remember (same doctor, same day)
const openForm = (data) => {
  saved = false; CD.popWant = true; const d = { ...keep, ...data };
  if (CD.popoutKind === 'patient') CD.editPatient(null, null, { slot: d.slot, prefill: d });
  else if (CD.popoutKind === 'session') { keep = { date: d.date, hour: d.hour, typeId: d.typeId, deviceId: d.deviceId }; CD.addSessionDialog({ quick: true, ...d, date: d.date || CD.iso(), hour: d.hour ?? new Date().getHours() }); }
  else { keep = { doctorId: d.doctorId, date: d.date }; CD.doctorApptForm(d); }
};
CD.popoutBoot = async () => {
  document.body.classList.add('popout');
  const st = await CD.sys('license'); if (!st.canUse) return CD.sys('popClose'); CD.lic = st;
  CD.edition = await CD.sys('edition').catch(() => ({ paid: false })); CD.PAID = !!CD.edition.paid;
  const me = await CD.call('whoami'); if (!me) return CD.sys('popClose'); CD.user = me.actor; CD.perms = me.perms; CD.role = me.role;
  CD.S = await CD.call('getSettings'); CD.applyLook(); CD.loadCustomFonts();
  // this window has no pages, bell or watchers of its own: the main window keeps doing those
  CD.go = () => {}; CD.refresh = () => {}; CD.badge = async () => {}; CD.timerWatch = async () => {};
  CD.openProfile = (id) => CD.sys('popChanged', { profile: id });
  const call = CD.call; CD.call = async (m, a) => { const r = await call(m, a); if (/^(savePatient|addBooking|addDoctorAppt|moveBooking)$/.test(m)) { saved = true; CD.sys('popChanged', {}).catch(() => {}); } return r; };
  CD.mount(document.getElementById('app'), h('main#main'));
  openForm(await CD.sys('popData'));
};
})();

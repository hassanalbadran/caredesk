/* "Add patient" opens in its own window, always pinned above other apps, so a name can be copied from Excel while the form stays in view. */
(() => {
const { h, t } = CD;
CD.addDict({ 'po.next': 'تم الحفظ — النموذج جاهز للتالي' }, { 'po.next': 'Saved — ready for the next one' });
CD.popoutKind = new URLSearchParams(location.search).get('popout') || '';

// the side rail button: one press, no options. If the window cannot open, the same form opens inside the app
CD.addPatient = () => CD.sys('popOpen', { kind: 'patient', data: {} }).catch(() => CD.editPatient(null, () => CD.refresh()));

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
// the first dialog opened by openForm() fills the window; closing it either starts a fresh one (after a save) or closes the window
CD.popAdopt = (d) => { d.classList.add('popmain'); document.title = 'CareDesk — ' + d.querySelector('.dh h3').textContent; CD.sys('popPin', { on: true }).catch(() => {}); };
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

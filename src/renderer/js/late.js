'use strict';
// Urgent late-patient alerts: a booked patient who has not arrived 30 min (setting) after the start. Always on top of the notification stack, never auto-dismissed;
// it clears itself when the patient arrives / the session is marked / moved. Quick actions: call, WhatsApp, no-show, reschedule.
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'lt.title': 'تنبيه عاجل: مراجع متأخر', 'lt.late': 'متأخر {n} دقيقة عن موعد {time}', 'lt.call': 'اتصال', 'lt.wa': 'واتساب', 'lt.noshow': 'لم يحضر', 'lt.resched': 'إعادة جدولة', 'lt.noPhone': 'لا يوجد رقم هاتف', 'lt.msg': 'مرحبًا {name}، لاحظنا أنك لم تصل بعد لموعد جلستك الساعة {time}. هل ستحضر اليوم؟', 'lt.done': 'تم تسجيل عدم الحضور', 'lt.rs.title': 'إعادة جدولة جلسة متأخرة', 'lt.rs.move': 'نقل الجلسة', 'lt.rs.date': 'اليوم', 'lt.rs.near': 'أقرب وقت متاح', 'lt.rs.none': 'لا توجد ساعات متاحة في هذا اليوم', 'lt.rs.ok': 'نُقلت الجلسة' },
  { 'lt.title': 'Urgent: patient is late', 'lt.late': '{n} min late for {time}', 'lt.call': 'Call', 'lt.wa': 'WhatsApp', 'lt.noshow': 'No-show', 'lt.resched': 'Reschedule', 'lt.noPhone': 'No phone number', 'lt.msg': 'Hello {name}, we noticed you have not arrived for your {time} session yet. Are you coming today?', 'lt.done': 'Marked as no-show', 'lt.rs.title': 'Reschedule a late session', 'lt.rs.move': 'Move session', 'lt.rs.date': 'Day', 'lt.rs.near': 'Nearest free time', 'lt.rs.none': 'No free hours on this day', 'lt.rs.ok': 'Session moved' });
const cards = new Map(); const seen = new Set(); let timer = null;
const lane = () => CD.stack().firstChild;

function reschedule(b) {
  CD.try(async () => {
    let date = CD.iso(); const dayIn = h('input.in', { type: 'date', value: date, min: date }); const body = h('div', { style: { display: 'grid', gap: '10px' } });
    const run = async () => {
      date = dayIn.value || date; const r = await CD.call('suggestTime', { date, typeId: b.typeId, patientId: b.patientId, time: date === CD.iso() ? new Date().toTimeString().slice(0, 5) : null }); const sl = r.slot;
      CD.mount(body, [h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', t('lt.rs.date')), dayIn),
        sl ? h('.card.ins', { style: { padding: '10px', display: 'grid', gap: '6px' } }, h('small.dim', t('lt.rs.near')), h('b', { style: { fontSize: '22px' } }, CD.fmtT(sl.time)), h('small.dim', sl.deviceName),
          h('button.btn.pri', { type: 'button', onclick: () => CD.try(async () => { await CD.call('moveBooking', { id: b.id, date, hour: Number(sl.time.slice(0, 2)), deviceId: sl.deviceId }); CD.toast(t('lt.rs.ok')); d.close_(); poll(); }) }, ic('check', 's'), t('lt.rs.move')))
          : h('.card.ins', { style: { padding: '10px' } }, h('b', { style: { color: 'var(--bad, #c0392b)' } }, t('lt.rs.none')))]);
    };
    dayIn.addEventListener('change', run); const d = CD.dialog({ title: `${t('lt.rs.title')} — ${b.name}`, cls: 'sm', body }); await run();
  });
}

function draw(b) {
  const el = cards.get(b.id).el; const phone = b.phone;
  const btn = (icon, label, fn, cls = '') => h('button.btn.sm' + cls, { type: 'button', onclick: fn }, ic(icon, 's'), label);
  CD.mount(el, [h('.ns-h', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, ic('warn', 's'), h('b', t('lt.title'))),
    h('div', { style: { display: 'grid', gap: '2px' } }, h('b', b.name), h('small', t('lt.late', { n: b.late, time: CD.fmtT(b.time) })), h('small.dim', `${b.typeName}${b.deviceName ? ' · ' + b.deviceName : ''}`)),
    h('.al-acts', btn('phone', t('lt.call'), () => (phone ? CD.callPhone(phone) : CD.toast(t('lt.noPhone'), 'bad'))), CD.can('wa.send') ? btn('chat', t('lt.wa'), () => (phone ? CD.sys('whatsapp', { phone, text: t('lt.msg', { name: b.name, time: CD.fmtT(b.time) }) }).catch((e) => CD.toast(e.message, 'bad')) : CD.toast(t('lt.noPhone'), 'bad'))) : null,
      CD.can('sessions.attend') ? btn('x', t('lt.noshow'), () => CD.try(async () => { await CD.call('noShow', { id: b.id }); CD.toast(t('lt.done')); poll(); })) : null, CD.can('sessions.move') ? btn('calendar', t('lt.resched'), () => reschedule(b)) : null)]);
}

async function poll() {
  if (!CD.user || !CD.perms || !CD.can(CD.SES)) return;
  const rows = await CD.call('lateAlerts').catch(() => null); if (!rows) return; const ids = new Set(rows.map((r) => r.id));
  for (const [id, c] of cards) if (!ids.has(id) || !CD.alertOn('late')) { c.el.remove(); cards.delete(id); }
  for (const b of rows) {
    if (!CD.alertOn('late')) { if (!seen.has(b.id)) { seen.add(b.id); CD.toast(`${t('lt.title')}: ${b.name}`, 'bad'); } continue; } // setting off: one short toast, the bell list keeps it
    if (!cards.has(b.id)) { const el = h('.ns-card.ns-late', { 'data-late': b.id, 'data-cat': 'late', role: 'alert' }); cards.set(b.id, { el }); lane().prepend(el); } draw(b);
  }
  CD.stackFilter();
}
CD.late = { poll, reschedule, actions: (b, after) => { const phone = b.phone; const bt = (icon, label, fn) => h('button.btn.sm', { type: 'button', onclick: fn }, ic(icon, 's'), label); return h('.row', { style: { gap: '6px', flexWrap: 'wrap' } }, bt('phone', t('lt.call'), () => (phone ? CD.callPhone(phone) : CD.toast(t('lt.noPhone'), 'bad'))), CD.can('wa.send') ? bt('chat', t('lt.wa'), () => (phone ? CD.sys('whatsapp', { phone, text: t('lt.msg', { name: b.name, time: CD.fmtT(b.time) }) }).catch((e) => CD.toast(e.message, 'bad')) : CD.toast(t('lt.noPhone'), 'bad'))) : null, CD.can('sessions.attend') ? bt('x', t('lt.noshow'), () => CD.try(async () => { await CD.call('noShow', { id: b.id }); CD.toast(t('lt.done')); poll(); if (after) after(); })) : null, CD.can('sessions.move') ? bt('calendar', t('lt.resched'), () => reschedule(b)) : null); }, stop: () => { clearInterval(timer); timer = null; for (const c of cards.values()) c.el.remove(); cards.clear(); CD.stackPlace(); }, start: () => { poll(); if (!timer) timer = setInterval(poll, 30000); } };
const base = CD.enterApp; CD.enterApp = async (...x) => { await base(...x); CD.late.start(); };
const out = CD.logout; CD.logout = async (...x) => { CD.late.stop(); return out(...x); };
window.addEventListener('dq:changed', () => { if (timer) poll(); });
})();

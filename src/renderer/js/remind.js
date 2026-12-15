'use strict';
// Day reminders: right-click a session type inside a calendar day -> list everyone booked -> send the WhatsApp text one by one.
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'rm.item': 'إرسال تذكيرات', 'rm.title': 'تذكيرات', 'rm.next': 'التالي', 'rm.sent': 'تم الإرسال', 'rm.none': 'لا توجد جلسات لإرسال تذكيرها', 'rm.odd': 'تنبيه: بعض الجلسات تبدو في وقت غير معتاد — تأكد من صحة الأوقات قبل الإرسال.', 'rm.nophone': 'لا يوجد رقم', 'rm.send': 'إرسال', 'rm.progress': 'تم إرسال {a} من {b}', 'rm.oddTip': 'وقت غير معتاد', 'rm.done': 'اكتملت التذكيرات' },
  { 'rm.item': 'Send reminders', 'rm.title': 'Reminders', 'rm.next': 'Next', 'rm.sent': 'Sent', 'rm.none': 'No sessions to remind', 'rm.odd': 'Warning: some sessions look like they are at an unusual time — check the times before sending.', 'rm.nophone': 'No number', 'rm.send': 'Send', 'rm.progress': '{a} of {b} sent', 'rm.oddTip': 'Unusual time', 'rm.done': 'All reminders sent' });

CD.dayReminders = ({ date, typeId }) => CD.try(async () => {
  const r = await CD.call('dayReminders', { date, typeId }); const sent = new Set(r.items.filter((i) => i.sent).map((i) => i.bookingId)); const body = h('div', { style: { display: 'grid', gap: '10px' } });
  const send = async (i) => { if (!i.phone) return CD.toast(t('rm.nophone'), 'bad'); await CD.sys('whatsapp', { phone: i.phone, text: i.text }).catch((e) => CD.toast(e.message, 'bad')); await CD.call('setWaStatus', { ids: [i.bookingId], status: 'sent' }); sent.add(i.bookingId); draw(); };
  const nextItem = () => r.items.find((i) => !sent.has(i.bookingId) && i.phone);
  const draw = () => {
    const nx = nextItem(); const left = r.items.filter((i) => !sent.has(i.bookingId)).length;
    CD.mount(body, [r.oddCount ? h('.card.ins', { style: { padding: '8px 10px', display: 'flex', gap: '8px', alignItems: 'center', border: '1px solid var(--bad, #c0392b)' } }, ic('warn', 's'), h('small', t('rm.odd'))) : null,
      !r.items.length ? h('p.dim', t('rm.none')) : h('div', { style: { display: 'grid', gap: '6px', maxHeight: '48vh', overflow: 'auto' } }, r.items.map((i) => h('.card.ins.rm-row', { style: { padding: '8px 10px', display: 'flex', gap: '10px', alignItems: 'center', opacity: sent.has(i.bookingId) ? 0.65 : 1 } },
        h('div', { style: { flex: 1, minWidth: 0, display: 'grid', gap: '2px' } }, h('b', i.name), h('small.dim', { dir: 'ltr', style: { textAlign: CD.lang === 'ar' ? 'right' : 'left' } }, `${i.phone || t('rm.nophone')}`), h('small.dim', `${i.time ? CD.fmtT(i.time) : '—'} · ${i.typeName}`)),
        i.odd ? h('span', { 'data-tip': t('rm.oddTip'), html: ic('warn', 's') }) : null,
        sent.has(i.bookingId) ? h('span.pill.ok', ic('check', 's'), t('rm.sent')) : h('button.btn.sm', { type: 'button', disabled: !i.phone, onclick: () => send(i) }, ic('send', 's'), t('rm.send'))))),
      h('.row', { style: { gap: '8px', alignItems: 'center' } }, h('small.dim', t('rm.progress', { a: r.items.length - left, b: r.items.length })), h('.sp'), h('button.btn.pri', { type: 'button', disabled: !nx, onclick: () => nx && send(nx) }, ic(CD.lang === 'ar' ? 'left' : 'right', 's'), nx ? t('rm.next') : t('rm.done')))]);
  };
  CD.dialog({ title: `${t('rm.title')} — ${CD.fmtD(date)} — ${r.typeName}`, cls: 'sm', body }); draw();
});
})();

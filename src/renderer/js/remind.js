'use strict';
// WhatsApp reminders, one by one: a session type of a day, or one doctor's queue. The message of the next person is shown (and can be
// edited) before it opens in WhatsApp; nothing is sent by the app itself, the secretary presses send inside WhatsApp.
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'rm.item': 'إرسال تذكيرات', 'rm.title': 'تذكيرات', 'rm.next': 'إرسال للتالي', 'rm.sent': 'تم الإرسال', 'rm.none': 'لا توجد جلسات لإرسال تذكيرها', 'rm.noneDoc': 'لا يوجد مراجعون لتذكيرهم في هذا اليوم', 'rm.odd': 'تنبيه: بعض الجلسات تبدو في وقت غير معتاد — تأكد من صحة الأوقات قبل الإرسال.', 'rm.nophone': 'لا يوجد رقم', 'rm.send': 'إرسال', 'rm.again': 'إعادة', 'rm.skip': 'تخطي', 'rm.progress': 'تم إرسال {a} من {b}', 'rm.oddTip': 'وقت غير معتاد', 'rm.done': 'اكتملت التذكيرات', 'rm.to': 'التالي: {name}', 'rm.msg': 'نص الرسالة', 'rm.how': 'تُفتح الرسالة جاهزة في واتساب، اضغط إرسال هناك ثم ارجع إلى هنا', 'rm.doctor': 'تذكير المراجعين', 'rm.one': 'إرسال تذكير', 'rm.turn': 'دور' },
  { 'rm.item': 'Send reminders', 'rm.title': 'Reminders', 'rm.next': 'Send to next', 'rm.sent': 'Sent', 'rm.none': 'No sessions to remind', 'rm.noneDoc': 'Nobody to remind on this day', 'rm.odd': 'Warning: some sessions look like they are at an unusual time — check the times before sending.', 'rm.nophone': 'No number', 'rm.send': 'Send', 'rm.again': 'Again', 'rm.skip': 'Skip', 'rm.progress': '{a} of {b} sent', 'rm.oddTip': 'Unusual time', 'rm.done': 'All reminders sent', 'rm.to': 'Next: {name}', 'rm.msg': 'Message', 'rm.how': 'The message opens ready in WhatsApp: press send there, then come back here', 'rm.doctor': 'Remind patients', 'rm.one': 'Send reminder', 'rm.turn': 'Turn' });

// items: [{key, name, phone, sub, sent, odd, text}]; mark(item) records that it was sent
const dialog = ({ title, items, odd, empty, mark }) => {
  const skipped = new Set(); const body = h('div.rm'); let edited = null;
  const send = async (i, text) => {
    if (!i.phone) return CD.toast(t('rm.nophone'), 'bad');
    try { await CD.sys('whatsapp', { phone: i.phone, text: text ?? i.text }); } catch (e) { return CD.toast(e.message, 'bad'); }
    await CD.try(() => mark(i)); i.sent = true; skipped.delete(i.key); draw();
  };
  const draw = () => {
    const nx = items.find((i) => !i.sent && i.phone && !skipped.has(i.key)) || null; const done = items.filter((i) => i.sent).length;
    edited = nx ? h('textarea.in', { rows: 5, 'aria-label': t('rm.msg') }, nx.text) : null;
    CD.mount(body, [odd ? h('.card.ins.rm-odd', ic('warn', 's'), h('small', t('rm.odd'))) : null,
      !items.length ? h('p.dim', empty) : h('.rm-bar', h('progress', { max: items.length, value: done, 'aria-label': t('rm.progress', { a: done, b: items.length }) }), h('small.dim', t('rm.progress', { a: done, b: items.length }))),
      nx ? h('section.rm-next', h('.row', h('b', t('rm.to', { name: nx.name })), h('.sp'), h('bdi.dim', { dir: 'ltr' }, nx.phone)), edited,
        h('small.dim', t('rm.how')), h('.row', h('button.btn.pri', { type: 'button', 'data-act': 'rm-next', onclick: () => send(nx, edited.value) }, ic('send', 's'), t('rm.next')), h('button.btn', { type: 'button', 'data-act': 'rm-skip', onclick: () => { skipped.add(nx.key); draw(); } }, t('rm.skip'))))
        : items.length ? h('p.rm-done', ic('check', 's'), t('rm.done')) : null,
      items.length ? h('.rm-list', items.map((i) => h('.rm-row', { class: i.sent ? 'sent' : '' },
        h('div', h('b', i.name), h('small.dim', [i.sub, i.phone || t('rm.nophone')].filter(Boolean).join(' · '))),
        i.odd ? h('span', { 'data-tip': t('rm.oddTip'), html: ic('warn', 's') }) : null, i.sent ? h('span.pill.ok', ic('check', 's'), t('rm.sent')) : null,
        h('button.btn.sm.flat', { type: 'button', disabled: !i.phone, onclick: () => send(i) }, ic('send', 's'), t(i.sent ? 'rm.again' : 'rm.send'))))) : null]);
  };
  CD.dialog({ title, cls: 'sm', body }); draw();
};

CD.dayReminders = ({ date, typeId }) => CD.try(async () => {
  const r = await CD.call('dayReminders', { date, typeId });
  dialog({ title: `${t('rm.title')} — ${CD.fmtD(date)} — ${r.typeName}`, odd: r.oddCount, empty: t('rm.none'), mark: (i) => CD.call('setWaStatus', { ids: [i.key], status: 'sent' }),
    items: r.items.map((i) => ({ key: i.bookingId, name: i.name, phone: i.phone, sub: `${i.time ? CD.fmtT(i.time) : '—'} · ${i.typeName}`, sent: i.sent, odd: i.odd, text: i.text })) });
});
const markDoc = (i) => CD.call('markDoctorReminder', { id: i.key });
const docItem = (i) => ({ key: i.id, name: i.name, phone: i.phone, sub: `${t('rm.turn')} ${i.seq}${i.time ? ' · ' + CD.fmtT(i.time) : ''}`, sent: i.sent, text: i.text });
CD.doctorReminders = ({ doctorId, date }, onClose) => CD.try(async () => {
  const r = await CD.call('doctorReminders', { doctorId, date });
  dialog({ title: `${t('rm.title')} — ${r.doctor} — ${CD.fmtD(date)}`, empty: t('rm.noneDoc'), mark: async (i) => { await markDoc(i); onClose && onClose(); }, items: r.items.map(docItem) });
});
// one person, from the right-click menu or the row button
CD.doctorReminder = (id, after) => CD.try(async () => {
  const i = (await CD.call('doctorReminders', { id })).items[0]; if (!i) return; if (!i.phone) return CD.toast(t('rm.nophone'), 'bad');
  await CD.sys('whatsapp', { phone: i.phone, text: i.text }); await markDoc({ key: i.id }); CD.toast(t('rm.sent')); after && after();
});
})();

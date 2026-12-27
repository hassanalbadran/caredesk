'use strict';
// `npm run demo`: the real server and screens with made-up conversations, no WhatsApp. Login: demo / demo123
const os = require('node:os');
const path = require('node:path');
const { Chat } = require('./core/chat');
const { createServer } = require('./server');
const { FakeEngine } = require('./engine/fake');

async function demo({ port = 3861 } = {}) {
  const engine = new FakeEngine(); const chat = new Chat({ engine }); chat.gap = 0;
  chat.saveUser({ name: 'demo', password: 'demo123', role: 'admin' }); chat.saveUser({ name: 'زهراء', password: 'demo123' });
  chat.saveQuick({ title: 'أوقات الدوام', text: 'أهلاً {الاسم}، دوامنا من 2 ظهراً إلى 8 مساءً عدا الجمعة.' });
  chat.saveQuick({ title: 'العنوان', text: 'العيادة في شارع 40، مقابل الصيدلية المركزية.' });
  await engine.start();
  const now = Date.now(); const min = 60e3; const j = (n) => `96477000000${n}@s.whatsapp.net`; let i = 0;
  const msg = (jid, fromMe, text, ago, extra = {}) => ({ jid, id: 'D' + (++i), fromMe, text, ts: now - ago * min, type: 'text', ...extra });
  engine.emit('history', { chats: [], messages: [msg(j(1), false, 'السلام عليكم', 3000), msg(j(1), true, 'وعليكم السلام، تفضل', 2990), msg(j(2), true, 'تذكير بموعد مراجعتك غداً', 1500)] });
  engine.emit('messages', [
    msg(j(3), false, 'مرحبا، شفت الإعلان. شكد سعر الجلسة؟', 6, { senderName: 'أم علي', ad: { title: 'جلسات العلاج الطبيعي', url: '' } }),
    msg(j(1), false, 'دكتور أكدر أأجل موعد باجر؟', 14, { senderName: 'حيدر كاظم' }),
    msg(j(4), false, 'شكراً جزيلاً', 90, { senderName: 'سجاد' }), msg(j(4), true, 'العفو، سلامتك', 85),
    msg('120363000000000001@g.us', false, 'وصل الجهاز الجديد', 40, { senderName: 'علي' }),
    msg(j(5), true, 'أهلاً، حجزك يوم الأحد', 200), msg(j(3), false, '', 5, { type: 'audio', media: { mime: 'audio/ogg', seconds: 12 }, raw: '{}', senderName: 'أم علي' }),
  ]);
  engine.emit('names', [{ jid: '120363000000000001@g.us', name: 'كادر العيادة' }, { jid: j(2), name: 'مريم حسن' }, { jid: j(5), name: 'كرار' }]);
  const server = createServer({ chat, mediaDir: path.join(os.tmpdir(), 'cdchat-demo'), version: 'demo', port });
  await server.listen();
  return { chat, engine, server, url: `http://127.0.0.1:${server.port()}/` };
}
module.exports = { demo };
if (require.main === module) demo().then((d) => console.log(`${d.url}  (demo / demo123)`));

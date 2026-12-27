'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Chat, normalizePhone } = require('../src/core/chat');
const { FakeEngine } = require('../src/engine/fake');

const A = '9647700000001@s.whatsapp.net'; const B = '9647700000002@s.whatsapp.net';
async function make({ at = new Date(2026, 11, 26, 12).getTime() } = {}) {
  let now = at; const engine = new FakeEngine(); const chat = new Chat({ engine, now: () => now }); chat.gap = 0;
  const admin = chat.setup('admin', 'secret1').user; await engine.start();
  return { chat, engine, admin, tick: (ms) => { now += ms; }, time: () => now };
}
let n = 0;
const msg = (t, jid, fromMe, extra = {}) => ({ jid, id: 'm' + (++n), fromMe, text: 'x', type: 'text', ts: t.time(), ...extra });

test('phone numbers: Iraqi and Arabic digits are normalised', () => {
  assert.equal(normalizePhone('0770 123 4567'), '9647701234567');
  assert.equal(normalizePhone('٠٧٧٠١٢٣٤٥٦٧'), '9647701234567');
  assert.equal(normalizePhone('+964 770 123 4567'), '9647701234567');
  assert.equal(normalizePhone('00964770123 4567'), '9647701234567');
  assert.equal(normalizePhone('123'), null);
});

test('login, sessions, roles', async () => {
  const t = await make(); const { chat } = t;
  assert.throws(() => chat.setup('b', 'secret1'), /سابقاً/);
  assert.throws(() => chat.login('admin', 'wrong'), /غير صحيحة/);
  const s = chat.login('admin', 'secret1'); assert.equal(chat.session(s.token).role, 'admin');
  assert.equal(chat.session('0'.repeat(64)), null);
  t.tick(15 * 86400e3); assert.equal(chat.session(s.token), null, 'expires');
  assert.throws(() => chat.saveUser({ id: t.admin.id, name: 'admin', role: 'agent' }), /مدير واحد/);
  const id = chat.saveUser({ name: 'agent', password: 'secret1' }); const a = chat.login('agent', 'secret1');
  chat.saveUser({ id, name: 'agent', active: false }); assert.equal(chat.session(a.token), null, 'disabled account is logged out');
});

test('never-replied and responders are told apart', async () => {
  const t = await make(); const { chat, engine, admin } = t;
  await chat.send(admin, A, 'تذكير');
  assert.equal(chat.list({ tab: 'never' }).length, 1); assert.equal(chat.list()[0].never, true);
  engine.emit('messages', [msg(t, A, false)]);
  assert.equal(chat.list({ tab: 'never' }).length, 0);
  const c = chat.list({ tab: 'waiting' })[0]; assert.equal(c.waiting, true); assert.equal(c.unread, 1);
  chat.update(A, { done: true }); assert.equal(chat.list({ tab: 'waiting' }).length, 0);
  t.tick(1000); engine.emit('messages', [msg(t, A, false)]); assert.equal(chat.list({ tab: 'waiting' }).length, 1, 'a new message reopens it');
});

test('advert arrivals get their own tab and come first', async () => {
  const t = await make(); const { chat, engine } = t;
  engine.emit('messages', [msg(t, A, false, { ad: { title: 'إعلان', url: '' } })]); t.tick(60000);
  engine.emit('messages', [msg(t, B, false)]);
  assert.deepEqual(chat.list({ tab: 'ads' }).map((c) => c.jid), [A]);
  assert.deepEqual(chat.list({ tab: 'waiting' }).map((c) => c.jid), [A, B]);
  assert.equal(chat.counts().ads, 1);
});

test('daily limit on new conversations: replies are never blocked', async () => {
  const t = await make(); const { chat, engine, admin } = t; chat.saveSettings({ dailyNewLimit: 2 });
  engine.emit('messages', [msg(t, '9647700000009@s.whatsapp.net', false)]);
  await chat.send(admin, '9647700000009@s.whatsapp.net', 'رد'); assert.equal(chat.quota().today, 0, 'answering costs nothing');
  await chat.send(admin, A, 'x'); await chat.send(admin, A, 'again'); assert.equal(chat.quota().today, 1);
  await chat.send(admin, B, 'x'); assert.equal(chat.quota().level, 'full');
  await assert.rejects(chat.start(admin, '07700000003', 'x'), /الحد اليومي/);
  await chat.send(admin, A, 'follow-up still allowed');
  t.tick(86400e3); assert.equal(chat.quota().today, 0); await chat.start(admin, '07700000003', 'x');
});

test('a message started from the phone counts, imported history does not', async () => {
  const t = await make(); const { chat, engine } = t;
  engine.emit('history', { chats: [], messages: [msg(t, A, true)] });
  assert.equal(chat.quota().today, 0);
  engine.emit('messages', [msg(t, B, true)]); assert.equal(chat.quota().today, 1);
});

test('WhatsApp quota: warning, capped and reachout lock', async () => {
  const t = await make(); const { chat, engine, admin } = t;
  engine.emit('cap', { total_quota: 100, used_quota: 85, capping_status: 'NONE' }); assert.equal(chat.quota().level, 'warn');
  engine.emit('cap', { total_quota: 100, used_quota: 100, capping_status: 'CAPPED', cycle_end_timestamp: String(Math.floor((t.time() + 86400e3) / 1000)) });
  await assert.rejects(chat.send(admin, A, 'x'), /حد واتساب/);
  t.tick(2 * 86400e3); assert.equal(chat.quota().waFull, false, 'a finished cycle no longer blocks');
  engine.emit('lock', { active: true, until: t.time() + 1000 }); await assert.rejects(chat.send(admin, A, 'x'), /قيّد/);
  t.tick(2000); await chat.send(admin, A, 'x');
});

test('nothing is stored when sending fails or WhatsApp is offline', async () => {
  const t = await make(); const { chat, engine, admin } = t;
  engine.broken = true; await assert.rejects(chat.send(admin, A, 'x'), /تعذّر الإرسال/);
  engine.broken = false; engine.emit('state', { status: 'connecting' }); await assert.rejects(chat.send(admin, A, 'x'), /غير متصل/);
  assert.equal(chat.list().length, 0); assert.equal(chat.quota().today, 0);
  await assert.rejects(chat.send(admin, 'status@broadcast', 'x'), /غير صالحة/);
});

test('who sent it is recorded, even if WhatsApp echoes first', async () => {
  const t = await make(); const { chat, engine, admin } = t;
  engine.send = async (jid) => { engine.emit('messages', [{ jid, id: 'echo', fromMe: true, text: 'x', type: 'text', ts: t.time() }]); return { id: 'echo', ts: t.time() }; };
  await chat.send(admin, A, 'x');
  const d = chat.open(A); assert.equal(d.messages.length, 1); assert.equal(d.messages[0].staff, 'admin'); assert.equal(d.chat.assignee, admin.id);
});

test('hidden-id chat merges into the phone chat', async () => {
  const t = await make(); const { chat, engine } = t;
  engine.emit('messages', [msg(t, '555@lid', false, { senderName: 'حيدر' })]); engine.emit('messages', [msg(t, A, true)]);
  engine.emit('lid', { lid: '555@lid', pn: A });
  const l = chat.list(); assert.equal(l.length, 1); assert.equal(l[0].jid, A); assert.equal(l[0].never, false); assert.equal(chat.open(A).messages.length, 2);
});

test('linking a different number removes the old conversations', async () => {
  const t = await make(); const { chat, engine } = t;
  engine.emit('messages', [msg(t, A, false)]);
  engine.emit('state', { status: 'online', me: { id: '9647700000000:5@s.whatsapp.net' } }); assert.equal(chat.list().length, 1, 'same number, other device id');
  engine.emit('state', { status: 'online', me: { id: '9647800000000@s.whatsapp.net' } }); assert.equal(chat.list().length, 0);
  assert.equal(chat.users().length, 1, 'staff stay');
});

test('search by name and by local phone format; wildcards are literal', async () => {
  const t = await make(); const { chat, engine } = t;
  engine.emit('messages', [msg(t, A, false, { senderName: 'حيدر' })]);
  assert.equal(chat.list({ q: 'حيد' }).length, 1); assert.equal(chat.list({ q: '0770000' }).length, 1);
  assert.equal(chat.list({ q: '%' }).length, 0);
});

test('late, refused and renamed: what arrives out of order does not undo newer state', async () => {
  const t = await make(); const { chat, engine, admin } = t;
  engine.emit('messages', [msg(t, A, false)]); chat.update(A, { done: true });
  t.tick(3600e3); engine.emit('messages', [msg(t, A, false)]); // the PC was off; the adapter now passes these as new
  assert.equal(chat.counts().waiting, 1);
  engine.send = async () => ({ id: 'late', ts: t.time() - 180e3 }); // this computer's clock is slow
  await chat.send(admin, A, 'رد'); assert.equal(chat.counts().waiting, 0); assert.equal(chat.open(A).messages.at(-1).id, 'late');
  engine.emit('messages', [msg(t, A, false, { ts: t.time() - 7200e3 })]); assert.equal(chat.counts().waiting, 0, 'an older message does not reopen');
  engine.emit('status', { jid: A, id: 'late', status: 0 }); assert.equal(chat.open(A).messages.at(-1).status, 0, 'refused is shown');
  engine.emit('status', { jid: A, id: 'late', status: 2 }); assert.equal(chat.open(A).messages.at(-1).status, 0);
  engine.emit('names', [{ jid: A, name: 'محفوظ' }]); engine.emit('names', [{ jid: A, name: 'push', weak: true }]); assert.equal(chat.list()[0].name, 'محفوظ');
  assert.equal(chat.open(A, -1).messages.length, 1);
});

test('merging a hidden-id chat keeps the new-conversation count', async () => {
  const t = await make(); const { chat, engine } = t;
  engine.emit('messages', [msg(t, '5@lid', true)]); assert.equal(chat.quota().today, 1);
  engine.emit('lid', { lid: '5@lid', pn: B }); assert.equal(chat.quota().today, 1);
});

test('a send that never returns does not block the next one', async () => {
  const t = await make(); const { chat, engine, admin } = t; chat.sendTimeout = 20;
  const real = engine.send.bind(engine); engine.send = () => new Promise(() => {});
  await assert.rejects(chat.send(admin, A, 'x'), /تأخر الإرسال/);
  engine.send = real; await chat.send(admin, A, 'y');
});

'use strict';
// CareDesk Chat screens. Everything that came from WhatsApp is added as text nodes, never as HTML.
const IC = {
  send: '<path d="M14 6 4 12l10 6v-4h6v-4h-6z"/>', back: '<path d="m9 6 6 6-6 6"/>', gear: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  sun: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', quick: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', check: '<path d="m4 12 5 5L20 6"/>', checks: '<path d="m2 12 5 5L18 6"/><path d="m13 17 9-11"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3z"/>',
};
const ic = (n, cls = '') => { const t = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); t.setAttribute('class', `i ${cls}`); t.setAttribute('viewBox', '0 0 24 24'); t.setAttribute('aria-hidden', 'true'); t.innerHTML = IC[n]; return t; };
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = !!v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
const $ = (s, root = document) => root.querySelector(s);

const S = { me: null, state: null, tab: 'all', q: '', list: null, jid: null, chat: null, limit: 150, drafts: new Map(), sending: new Set(), viewers: {}, quick: [], cid: null, view: 'inbox' };
const app = $('#app');

async function api(path, data) {
  let res;
  try { res = await fetch(path, data === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-cd': '1' }, body: JSON.stringify(data) }); }
  catch { throw new Error('لا يوجد اتصال ببرنامج CareDesk Chat على حاسوب العيادة'); }
  const out = await res.json().catch(() => ({}));
  if (res.status === 401 && S.me && path !== '/api/login') { S.me = null; S.events?.close(); authView(false); }
  if (!res.ok) throw new Error(out.message || 'حدث خطأ غير متوقع');
  return out;
}
let toastT = null;
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => { t.textContent = ''; }, 6000); };
const attempt = async (fn) => { try { await fn(); return true; } catch (e) { toast(e.message); return false; } };

const pad = (n) => String(n).padStart(2, '0');
const clock = (ts) => { const d = new Date(ts); return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'ص' : 'م'}`; };
const dayOf = (ts) => { const d = new Date(ts); const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400e3); return days === 0 ? 'اليوم' : days === 1 ? 'أمس' : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
const shortWhen = (ts) => (dayOf(ts) === 'اليوم' ? clock(ts) : dayOf(ts));
const theme = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* private window */ } };
try { theme(localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')); } catch { theme('dark'); }

// ---- sign in ----
function authView(setup, local = true) {
  app.removeAttribute('aria-busy');
  if (setup && !local) return app.replaceChildren(h('div', { class: 'center' }, h('h1', {}, 'لم يكتمل الإعداد'), h('p', {}, 'أنشئ حساب المدير أولاً من حاسوب العيادة نفسه.')));
  const name = h('input', { class: 'in', autocomplete: 'username', required: true });
  const pass = h('input', { class: 'in', type: 'password', autocomplete: setup ? 'new-password' : 'current-password', required: true, minlength: setup ? 6 : null });
  const err = h('p', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn pri' }, setup ? 'إنشاء حساب المدير' : 'تسجيل الدخول');
  app.replaceChildren(h('form', { class: 'card auth', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try { S.me = (await api(setup ? '/api/setup' : '/api/login', { name: name.value, password: pass.value })).user; await start(); } catch (x) { err.textContent = x.message; btn.disabled = false; }
  } },
    h('h2', {}, setup ? 'أهلاً بك في CareDesk Chat' : 'CareDesk Chat'),
    setup ? h('p', { class: 'dim' }, 'هذا حساب المدير: يربط الرقم ويضيف الموظفين.') : null,
    h('label', { class: 'fld' }, 'اسم المستخدم', name), h('label', { class: 'fld' }, setup ? 'كلمة المرور (ستة أحرف على الأقل)' : 'كلمة المرور', pass), err, btn));
  name.focus();
}

// ---- frame ----
function shell() {
  app.removeAttribute('aria-busy'); S.view = 'inbox';
  app.replaceChildren(
    h('header', { class: 'top' },
      h('b', {}, 'CareDesk Chat'), h('span', { class: 'tag dim', id: 'conn' }, 'جاري الاتصال'),
      h('button', { class: 'quota', id: 'quota', title: 'تفاصيل الحصة', onclick: quotaDialog }),
      h('span', { class: 'sp' }),
      h('button', { class: 'btn flat', onclick: passwordDialog, title: 'تغيير كلمة المرور' }, S.me.name),
      S.me.role === 'admin' ? h('button', { class: 'btn ico', title: 'الإعدادات', 'aria-label': 'الإعدادات', onclick: settingsView }, ic('gear')) : null,
      h('button', { class: 'btn ico', title: 'فاتح أو داكن', 'aria-label': 'فاتح أو داكن', onclick: () => theme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light') }, ic('sun')),
      h('button', { class: 'btn ico', title: 'تسجيل الخروج', 'aria-label': 'تسجيل الخروج', onclick: () => attempt(async () => { await api('/api/logout', {}); S.me = null; S.events?.close(); S.jid = null; S.chat = null; S.drafts.clear(); authView(false); }) }, ic('out'))),
    h('div', { id: 'banner' }),
    h('div', { id: 'body', class: 'split' }));
}
function inbox() {
  S.view = 'inbox';
  const body = $('#body'); body.className = 'split' + (S.jid ? ' open' : '');
  body.replaceChildren(
    h('aside', { class: 'listpane', 'aria-label': 'المحادثات' },
      h('div', { class: 'listtop' },
        h('div', { class: 'row' }, h('input', { class: 'in sp', type: 'search', placeholder: 'ابحث بالاسم أو الرقم', 'aria-label': 'بحث', value: S.q, id: 'q', oninput: debounce((e) => { S.q = e.target.value; loadList(); }, 200) }),
          h('button', { class: 'btn ico', title: 'محادثة جديدة', 'aria-label': 'محادثة جديدة', onclick: newDialog }, ic('plus'))),
        h('div', { class: 'tabs', role: 'tablist', id: 'tabs' })),
      h('ul', { class: 'list', id: 'list' }, h('li', { class: 'skl' }, h('i', { class: 'sk' }), h('i', { class: 'sk' }), h('i', { class: 'sk' }))),
      h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'never' }), 'ما رد أبداً'), h('span', {}, h('i'), 'يرد علينا'))),
    h('main', { class: 'conv', id: 'conv' }));
  drawTabs(); drawList(); loadList(); if (S.jid) openChat(S.jid); else drawIdle();
}
const TABS = [['all', 'الكل'], ['waiting', 'بانتظار الرد'], ['ads', 'الإعلانات'], ['never', 'ما ردّوا'], ['groups', 'الكروبات']];
function drawTabs() {
  const el = $('#tabs'); if (!el) return; const c = S.state?.counts || {};
  el.replaceChildren(...TABS.map(([id, label]) => h('button', { role: 'tab', 'aria-selected': String(S.tab === id), onclick: () => { S.tab = id; S.list = null; drawTabs(); drawList(); loadList(); } }, label, c[id] ? h('b', {}, c[id]) : null)));
}
async function loadList() {
  const key = `${S.tab} ${S.q}`;
  await attempt(async () => { const list = await api(`/api/chats?tab=${S.tab}&q=${encodeURIComponent(S.q)}`); if (key === `${S.tab} ${S.q}`) { S.list = list; drawList(); } });
}
const EMPTY = {
  all: ['ماكو محادثات بعد', 'تظهر هنا محادثات رقم العيادة بعد ربطه.'], waiting: ['لا أحد بانتظار رد', 'كل من راسلكم تم الرد عليه.'],
  ads: ['ماكو مراجعين من الإعلانات', 'من يراسلكم من إعلان ممول يظهر هنا وله الأولوية.'], never: ['الكل رد', 'تظهر هنا الأرقام التي راسلتموها وما ردت أبداً.'], groups: ['ماكو كروبات', 'تظهر هنا كروبات الرقم.'],
};
function drawList() {
  const el = $('#list'); if (!el) return;
  if (!S.list) return;
  if (!S.list.length) {
    const [t, p] = S.q ? ['لا توجد نتائج', `ماكو محادثة تطابق «${S.q}» في هذا التبويب.`] : EMPTY[S.tab];
    return el.replaceChildren(h('li', { class: 'empty' }, h('h2', {}, t), h('p', {}, p),
      S.q ? h('button', { class: 'btn', onclick: () => { S.q = ''; $('#q').value = ''; loadList(); } }, 'مسح البحث') : S.tab === 'all' ? h('button', { class: 'btn pri', onclick: newDialog }, 'بدء محادثة') : h('button', { class: 'btn', onclick: () => { S.tab = 'all'; S.list = null; drawTabs(); loadList(); } }, 'عرض كل المحادثات')));
  }
  const staff = (id) => S.state?.staff.find((u) => u.id === id)?.name;
  const focused = document.activeElement?.dataset?.jid;
  el.replaceChildren(...S.list.map((c) => h('li', {}, h('button', { class: `item${c.group ? '' : c.never ? ' never' : ' replies'}${c.waiting && !c.group ? ' waiting' : ''}`, 'data-jid': c.jid, 'aria-current': c.jid === S.jid ? 'true' : null, onclick: () => openChat(c.jid) },
    h('span', { class: 'av', 'aria-hidden': 'true' }, [...c.name][0]),
    h('span', { class: 'mid' },
      h('span', { class: 'l1' }, h('strong', {}, c.name), c.pinned ? ic('pin', 's') : null, h('time', {}, shortWhen(c.lastTs))),
      h('span', { class: 'l2' }, (c.lastFromMe ? 'نحن: ' : '') + c.lastText),
      h('span', { class: 'l3' }, c.unread ? h('span', { class: 'count', title: 'رسائل غير مقروءة' }, c.unread) : null, c.never ? h('span', { class: 'tag warn' }, 'ما رد') : null, c.waiting && !c.group ? h('span', { class: 'tag info' }, 'بانتظار ردنا') : null, c.ad ? h('span', { class: 'tag ok' }, 'إعلان') : null, c.assignee ? h('span', { class: 'tag dim' }, staff(c.assignee) || '') : null))))));
  if (focused) el.querySelector(`[data-jid="${CSS.escape(focused)}"]`)?.focus();
}

// ---- conversation ----
function drawIdle() {
  const el = $('#conv'); if (!el) return; const st = S.state?.conn.status; const admin = S.me.role === 'admin';
  if (st === 'qr') {
    return el.replaceChildren(h('div', { class: 'center' }, h('h2', {}, 'اربط رقم العيادة'),
      admin ? [qrBox(), h('ol', { class: 'steps' }, h('li', {}, 'افتح واتساب في هاتف العيادة'), h('li', {}, 'الإعدادات ثم «الأجهزة المرتبطة» ثم «ربط جهاز»'), h('li', {}, 'وجّه الكاميرا على الرمز')), h('p', { class: 'dim' }, 'جرّبه أولاً على رقم غير رسمي: هذا ربط غير معتمد من واتساب وقد يُحظر الرقم.')]
        : h('p', {}, 'اطلب من المدير ربط رقم العيادة.')));
  }
  el.replaceChildren(h('div', { class: 'center' }, h('h2', {}, 'اختر محادثة'), h('p', { class: 'dim' }, 'اختر محادثة من القائمة، أو ابدأ محادثة برقم جديد.'), h('button', { class: 'btn', onclick: newDialog }, ic('plus'), 'محادثة جديدة')));
}
function qrBox() {
  const box = h('div', { class: 'qr' }, 'جاري تجهيز الرمز');
  attempt(async () => { const { image } = await api('/api/qr'); if (image) box.replaceChildren(h('img', { src: image, alt: 'رمز ربط واتساب' })); });
  return box;
}
async function openChat(jid) {
  const same = S.jid === jid; if (!same) { S.jid = jid; S.limit = 150; S.chat = null; }
  $('#body')?.classList.add('open'); drawList();
  if (!same) $('#conv')?.replaceChildren(h('div', { class: 'skl' }, h('i', { class: 'sk' }), h('i', { class: 'sk' }), h('i', { class: 'sk' })));
  api('/api/view', { cid: S.cid, jid }).catch(() => {});
  try {
    const d = await api(`/api/chat?jid=${encodeURIComponent(jid)}&limit=${S.limit}`); if (S.jid !== jid) return;
    S.chat = d; drawChat();
    if (d.chat.unread && !document.hidden) api('/api/read', { jid }).catch(() => {});
  } catch (e) { if (same && S.chat) toast(e.message); else if (S.jid === jid) $('#conv')?.replaceChildren(h('div', { class: 'center' }, h('h2', {}, 'تعذّر فتح المحادثة'), h('p', {}, e.message), h('button', { class: 'btn', onclick: () => { S.jid = null; openChat(jid); } }, 'إعادة المحاولة'))); }
}
function closeChat() { S.jid = null; S.chat = null; $('#body').classList.remove('open'); api('/api/view', { cid: S.cid, jid: null }).catch(() => {}); drawList(); drawIdle(); }
function headerNodes() {
  const c = S.chat.chat; const mine = c.assignee === S.me.id; const others = (S.viewers[c.jid] || []).filter((n) => n !== S.me.name);
  const set = (p) => attempt(() => api('/api/chat', { jid: c.jid, ...p }));
  return [
    h('button', { class: 'btn ico back', 'aria-label': 'رجوع للقائمة', onclick: closeChat }, ic('back')),
    h('div', { class: 'who' }, h('strong', {}, c.name), h('span', { class: 'row' },
      c.phone ? h('span', { class: 'dim ltr' }, '+' + c.phone) : null,
      c.group ? h('span', { class: 'tag dim' }, 'كروب') : c.never ? h('span', { class: 'tag warn' }, 'ما رد أبداً') : h('span', { class: 'tag ok' }, 'يرد علينا'),
      c.ad ? h('span', { class: 'tag info', title: c.ad.title }, c.ad.title ? `من إعلان: ${c.ad.title.slice(0, 40)}` : 'من إعلان') : null,
      others.length ? h('span', { class: 'tag bad', role: 'status' }, `مفتوحة أيضاً عند ${others.join('، ')}`) : null)),
    h('div', { class: 'acts' },
    h('button', { class: 'btn', onclick: () => set({ assignee: mine ? null : S.me.id }) }, mine ? 'اترك المحادثة' : 'استلم المحادثة'),
    c.waiting ? h('button', { class: 'btn', title: 'لا تحتاج رداً', onclick: () => set({ done: true }) }, ic('check'), 'منتهية') : null,
    h('button', { class: 'btn ico', title: 'معلومات وملاحظة', 'aria-label': 'معلومات وملاحظة', onclick: infoDialog }, ic('info'))),
  ];
}
const mediaUrl = (m) => `/api/media?jid=${encodeURIComponent(S.jid)}&id=${encodeURIComponent(m.id)}`;
function body(m) {
  const text = m.text ? h('p', {}, m.text) : null;
  if (m.type === 'text') return text;
  if (m.type === 'location') return h('a', { class: 'btn', href: `https://maps.google.com/?q=${encodeURIComponent(m.text)}`, target: '_blank', rel: 'noopener noreferrer' }, 'فتح الموقع على الخريطة');
  if (m.type === 'contact') return h('p', {}, `جهة اتصال: ${m.text}`);
  const label = { image: 'عرض الصورة', sticker: 'عرض الملصق', video: 'تشغيل الفيديو', audio: `تشغيل الرسالة الصوتية${m.media?.seconds ? ` (${Math.floor(m.media.seconds / 60)}:${pad(m.media.seconds % 60)})` : ''}`, document: 'تنزيل الملف' }[m.type];
  if (!label || !m.media) return h('p', { class: 'dim' }, 'رسالة لا يدعمها التطبيق بعد، افتحها من الهاتف');
  if (m.type === 'document') return h('div', {}, text, h('a', { class: 'btn', href: mediaUrl(m), download: '' }, label));
  const holder = h('div', {}, h('button', { class: 'btn', onclick: () => {
    const src = mediaUrl(m);
    const el = m.type === 'audio' ? h('audio', { controls: true, src, autoplay: true }) : m.type === 'video' ? h('video', { controls: true, src, autoplay: true }) : h('img', { src, alt: m.text || 'صورة من المحادثة' });
    el.addEventListener('error', () => holder.replaceChildren(h('p', { class: 'err' }, 'تعذّر تنزيل الملف، افتحه من الهاتف')), { once: true });
    holder.replaceChildren(el);
  } }, label));
  return h('div', {}, holder, text);
}
const tick = (m) => (!m.fromMe ? null : m.status === 0 ? h('span', { class: 'failed' }, 'لم تُرسل') : m.status >= 4 ? h('span', { class: 'read', title: 'قُرئت' }, ic('checks', 's')) : m.status === 3 ? h('span', { title: 'وصلت' }, ic('checks', 's')) : m.status === 2 || !m.status ? h('span', { title: 'أُرسلت' }, ic('check', 's')) : h('span', { title: 'جاري الإرسال' }, ic('clock', 's')));
function messageNodes() {
  const out = []; let day = '';
  if (S.chat.more) out.push(h('button', { class: 'btn day', onclick: () => { S.limit += 150; openChat(S.jid); } }, 'عرض رسائل أقدم'));
  for (const m of S.chat.messages) {
    const d = dayOf(m.ts); if (d !== day) { day = d; out.push(h('div', { class: 'day' }, d)); }
    out.push(h('div', { class: `msg${m.fromMe ? ' mine' : ''}`, 'data-id': m.id },
      !m.fromMe && S.chat.chat.group && m.sender ? h('div', { class: 'from' }, m.sender) : null, body(m),
      h('div', { class: 'meta' }, m.fromMe ? h('span', {}, m.staff || 'من الهاتف') : null, h('time', {}, clock(m.ts)), tick(m))));
  }
  return out;
}
// redraw keeps what the agent is doing: the draft, the focus, an image already opened, and the scroll position
function drawChat() {
  const el = $('#conv'); if (!el || !S.chat) return;
  const same = el.dataset.jid === S.jid && $('.msgs', el);
  if (!same) {
    el.dataset.jid = S.jid;
    el.replaceChildren(h('div', { class: 'chead' }), h('div', { class: 'msgs', tabindex: '0', 'aria-label': 'الرسائل' }), h('div', { class: 'senderr', role: 'alert', hidden: true }), composer());
  }
  $('.chead', el).replaceChildren(...headerNodes());
  const box = $('.msgs', el); const stick = !same || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const opened = new Map([...box.querySelectorAll('.msg')].filter((n) => $('img,video,audio', n)).map((n) => [n.dataset.id, n]));
  const nodes = messageNodes().map((n) => { const old = opened.get(n.dataset.id); if (old) { $('.meta', old).replaceWith($('.meta', n)); return old; } return n; });
  const before = box.scrollHeight - box.scrollTop;
  box.replaceChildren(...nodes);
  box.scrollTop = stick ? box.scrollHeight : box.scrollHeight - before;
}
function composer() {
  const jid = S.jid; const box = h('div', { class: 'quickbox', hidden: true });
  const area = h('textarea', { class: 'in sp', rows: '1', placeholder: 'اكتب رسالة، أو / للردود الجاهزة', 'aria-label': 'الرسالة', value: S.drafts.get(jid) || '' });
  const send = h('button', { class: 'btn pri ico', title: 'إرسال (Enter)', 'aria-label': 'إرسال' }, ic('send'));
  const grow = () => { area.style.height = 'auto'; area.style.height = Math.min(140, area.scrollHeight + 2) + 'px'; };
  const fill = (t) => { const name = S.chat.chat.customName || S.chat.chat.name; area.value = t.replaceAll('{الاسم}', /^\d+$/.test(name) ? '' : name); S.drafts.set(jid, area.value); box.hidden = true; grow(); area.focus(); };
  const showQuick = (filter) => {
    const list = S.quick.filter((r) => !filter || r.title.includes(filter) || r.text.includes(filter));
    box.replaceChildren(...(list.length ? list.map((r) => h('button', { type: 'button', onclick: () => fill(r.text) }, h('strong', {}, r.title), h('span', {}, r.text))) : [h('p', {}, S.quick.length ? 'ماكو رد بهذا الاسم' : 'ماكو ردود جاهزة بعد. يضيفها المدير من الإعدادات.')]));
    box.hidden = false;
  };
  send.disabled = S.sending.has(jid);
  // the screen may have been rebuilt while we waited (another chat opened and back), so look the box up again
  const current = () => (S.jid === jid ? $('.composer textarea') : null);
  const submit = async () => {
    const text = area.value.trim(); if (!text || S.sending.has(jid)) return;
    S.sending.add(jid); send.disabled = true; const err = $('.senderr'); err.hidden = true;
    try {
      await api('/api/send', { jid, text });
      if (S.drafts.get(jid)?.trim() === text) { S.drafts.delete(jid); const box = current(); if (box) { box.value = ''; box.style.height = 'auto'; } }
    } catch (e) { const at = S.jid === jid ? $('.senderr') : null; if (at) { at.textContent = e.message; at.hidden = false; } else toast(e.message); }
    S.sending.delete(jid); const btn = S.jid === jid ? $('.composer .pri') : null; if (btn) btn.disabled = false;
  };
  area.addEventListener('input', () => { S.drafts.set(jid, area.value); grow(); if (area.value.startsWith('/')) showQuick(area.value.slice(1).trim()); else box.hidden = true; });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') box.hidden = true;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!box.hidden && area.value.startsWith('/')) $('button', box)?.click(); else submit(); }
  });
  send.addEventListener('click', submit);
  return h('div', { class: 'composer' }, box, h('button', { class: 'btn ico', title: 'الردود الجاهزة', 'aria-label': 'الردود الجاهزة', onclick: () => { if (box.hidden) showQuick(''); else box.hidden = true; } }, ic('quick')), area, send);
}

// ---- dialogs ----
function dialog(title, content, { ok, action, danger } = {}) {
  const err = h('p', { class: 'err', role: 'alert' });
  const btn = ok ? h('button', { class: `btn ${danger ? 'bad' : 'pri'}` }, ok) : null;
  const d = h('dialog', { onclose: () => d.remove() }, h('form', { onsubmit: async (e) => {
    e.preventDefault(); if (!action) return d.close(); err.textContent = ''; btn.disabled = true;
    try { await action(); d.close(); } catch (x) { err.textContent = x.message; btn.disabled = false; }
  } }, h('h2', {}, title), content, err, h('div', { class: 'row' }, btn, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, ok ? 'إلغاء' : 'إغلاق'))));
  document.body.append(d); d.showModal(); return d;
}
function newDialog() {
  const phone = h('input', { class: 'in ltr', inputmode: 'tel', placeholder: '07XXXXXXXXX', required: true });
  const text = h('textarea', { class: 'in', rows: '4', required: true });
  const q = S.state?.quota;
  dialog('محادثة جديدة', [h('label', { class: 'fld' }, 'رقم الهاتف', phone), h('label', { class: 'fld' }, 'أول رسالة', text),
    q ? h('p', { class: 'dim' }, `تُحسب من المحادثات الجديدة: ${q.today} من ${q.limit} اليوم.`) : null],
  { ok: 'إرسال الرسالة', action: async () => { const r = await api('/api/new', { phone: phone.value, text: text.value }); S.tab = 'all'; S.q = ''; if (S.view === 'inbox') { inbox(); openChat(r.jid); } } });
}
function infoDialog() {
  const c = S.chat.chat;
  const name = h('input', { class: 'in', value: c.customName, placeholder: c.name }); const note = h('textarea', { class: 'in', rows: '4', value: c.note }); const pin = h('input', { type: 'checkbox', checked: c.pinned });
  dialog(c.name, [h('label', { class: 'fld' }, 'اسم يظهر للموظفين', name), h('label', { class: 'fld' }, 'ملاحظة داخلية (لا تُرسل للمراجع)', note), h('label', { class: 'chk row' }, pin, 'تثبيت المحادثة أعلى القائمة'),
    c.ad ? h('p', { class: 'dim' }, `وصل من إعلان${c.ad.title ? `: ${c.ad.title}` : ''} يوم ${dayOf(c.ad.at)}`) : null],
  { ok: 'حفظ', action: () => api('/api/chat', { jid: c.jid, name: name.value, note: note.value, pinned: pin.checked }) });
}
function quotaDialog() {
  const content = h('div', {});
  const draw = () => {
    const q = S.state.quota; const wa = q.wa;
    content.replaceChildren(h('ul', { class: 'lines' },
      h('li', {}, 'محادثات جديدة اليوم', h('span', { class: 'sp' }), h('b', {}, `${q.today} من ${q.limit}`)),
      h('li', {}, 'محادثات جديدة هذا الشهر', h('span', { class: 'sp' }), h('b', {}, q.month)),
      h('li', {}, 'رسائل أرسلناها اليوم', h('span', { class: 'sp' }), h('b', {}, q.sentToday)),
      h('li', {}, 'رسائل وصلتنا اليوم', h('span', { class: 'sp' }), h('b', {}, q.receivedToday)),
      h('li', {}, 'حصة واتساب نفسه', h('span', { class: 'sp' }), h('b', {}, wa && wa.total > 0 ? `${wa.used} من ${wa.total}` : 'لم يرسلها لهذا الرقم')),
      wa?.cycleEnd ? h('li', {}, 'تتجدد حصة واتساب يوم', h('span', { class: 'sp' }), h('b', {}, dayOf(wa.cycleEnd))) : null),
      h('p', { class: 'dim' }, 'الحصة تخص بدء محادثة مع رقم جديد. الرد على من راسلكم لا يُحسب. الحد اليومي من التطبيق للحماية من الحظر.'),
      h('button', { type: 'button', class: 'btn', onclick: () => attempt(async () => { S.state.quota = await api('/api/quota', {}); draw(); drawTop(); }) }, 'تحديث من واتساب'));
  };
  draw(); dialog('حصة الرسائل', content);
}
function passwordDialog() {
  const cur = h('input', { class: 'in', type: 'password', autocomplete: 'current-password', required: true }); const next = h('input', { class: 'in', type: 'password', autocomplete: 'new-password', minlength: '6', required: true });
  dialog('تغيير كلمة المرور', [h('label', { class: 'fld' }, 'الحالية', cur), h('label', { class: 'fld' }, 'الجديدة (ستة أحرف على الأقل)', next)],
    { ok: 'حفظ كلمة المرور', action: async () => { await api('/api/password', { current: cur.value, password: next.value }); toast('تغيّرت كلمة المرور'); S.events.close(); listen(); } });
}

// ---- settings (manager) ----
async function settingsView() {
  S.view = 'settings'; S.jid = null; api('/api/view', { cid: S.cid, jid: null }).catch(() => {});
  const el = $('#body'); el.className = 'page'; el.replaceChildren(h('div', {}, h('div', { class: 'skl' }, h('i', { class: 'sk' }), h('i', { class: 'sk' }))));
  let s; let users; let quick;
  try { [s, users, quick] = await Promise.all([api('/api/settings'), api('/api/users'), api('/api/quick')]); }
  catch (e) { return el.replaceChildren(h('div', {}, h('p', { class: 'err' }, e.message), h('button', { class: 'btn', onclick: settingsView }, 'إعادة المحاولة'))); }
  if (S.view !== 'settings') return;
  const save = (p, msg = 'تم الحفظ') => attempt(async () => { await api('/api/settings', p); toast(msg); });
  const c = S.state.conn;
  const limit = h('input', { class: 'in', type: 'number', min: '1', max: '1000', value: s.dailyNewLimit });
  const toggle = (key, label, after) => h('label', { class: 'chk row' }, h('input', { type: 'checkbox', checked: s[key], onchange: async (e) => { if (await save({ [key]: e.target.checked })) after?.(); else e.target.checked = !e.target.checked; } }), label);
  const userForm = (u) => {
    const name = h('input', { class: 'in', value: u?.name || '', required: true }); const pass = h('input', { class: 'in', type: 'password', autocomplete: 'new-password', minlength: '6', required: !u });
    const role = h('select', { class: 'in' }, h('option', { value: 'agent' }, 'موظف'), h('option', { value: 'admin' }, 'مدير')); role.value = u?.role || 'agent';
    const active = h('input', { type: 'checkbox', checked: u ? u.active : true });
    dialog(u ? `تعديل ${u.name}` : 'موظف جديد', [h('label', { class: 'fld' }, 'اسم المستخدم', name), h('label', { class: 'fld' }, u ? 'كلمة مرور جديدة (اتركها فارغة للإبقاء)' : 'كلمة المرور', pass), h('label', { class: 'fld' }, 'الصلاحية', role), u ? h('label', { class: 'chk row' }, active, 'الحساب فعّال') : null],
      { ok: u ? 'حفظ التعديل' : 'إضافة الموظف', action: async () => { await api('/api/users', { id: u?.id, name: name.value, password: pass.value, role: role.value, active: active.checked }); settingsView(); } });
  };
  const quickForm = (r) => {
    const title = h('input', { class: 'in', value: r?.title || '', required: true }); const text = h('textarea', { class: 'in', rows: '5', value: r?.text || '', required: true });
    dialog(r ? 'تعديل الرد' : 'رد جاهز جديد', [h('label', { class: 'fld' }, 'العنوان', title), h('label', { class: 'fld' }, 'النص (اكتب {الاسم} ليوضع اسم المراجع)', text)],
      { ok: 'حفظ الرد', action: async () => { await api('/api/quick', { id: r?.id, title: title.value, text: text.value }); settingsView(); } });
  };
  el.replaceChildren(h('div', {},
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => inbox() }, ic('back'), 'رجوع للمحادثات')),
    h('section', { class: 'card' }, h('h2', {}, 'رقم العيادة'),
      c.status === 'online' ? h('p', {}, `مربوط: ${c.name} `, h('span', { class: 'ltr' }, '+' + c.me)) : h('p', {}, CONN[c.status]?.[0] || 'غير متصل'),
      c.status === 'qr' ? h('button', { class: 'btn pri', onclick: () => inbox() }, 'عرض رمز الربط') : null,
      h('div', { class: 'row' },
        ['replaced', 'banned', 'off'].includes(c.status) ? h('button', { class: 'btn', onclick: () => attempt(() => api('/api/reconnect', {})) }, 'إعادة الاتصال') : null,
        c.status === 'online' ? h('button', { class: 'btn bad', onclick: () => dialog('فك ربط الرقم', h('p', {}, 'يتوقف الإرسال والاستلام حتى تربط من جديد. إذا ربطت رقماً مختلفاً تُمسح محادثات الرقم السابق من هذا الحاسوب.'), { ok: 'فك الربط', danger: true, action: async () => { await api('/api/unlink', {}); inbox(); } }) }, 'فك ربط الرقم') : null)),
    h('section', { class: 'card' }, h('h2', {}, 'الحماية من الحظر'),
      h('label', { class: 'fld' }, 'أقصى عدد محادثات جديدة باليوم', limit), h('div', {}, h('button', { class: 'btn', onclick: () => save({ dailyNewLimit: Number(limit.value) }) }, 'حفظ الحد')),
      h('p', { class: 'dim' }, 'لرقم جديد ابدأ بـ 20 أو أقل. لا يوجد إرسال جماعي في التطبيق.'),
      toggle('markRead', 'تظهر للمراجع علامة القراءة عند فتح محادثته')),
    h('section', { class: 'card' }, h('h2', {}, 'الموظفون'),
      h('ul', { class: 'lines' }, users.map((u) => h('li', {}, h('strong', {}, u.name), h('span', { class: 'tag dim' }, u.role === 'admin' ? 'مدير' : 'موظف'), u.active ? null : h('span', { class: 'tag bad' }, 'موقوف'), h('span', { class: 'sp' }), h('button', { class: 'btn', onclick: () => userForm(u) }, 'تعديل')))),
      h('div', {}, h('button', { class: 'btn pri', onclick: () => userForm() }, 'إضافة موظف'))),
    h('section', { class: 'card' }, h('h2', {}, 'الردود الجاهزة'),
      quick.length ? h('ul', { class: 'lines' }, quick.map((r) => h('li', {}, h('strong', {}, r.title), h('span', { class: 'sp' }), h('button', { class: 'btn', onclick: () => quickForm(r) }, 'تعديل'),
        h('button', { class: 'btn bad', onclick: () => dialog(`حذف الرد «${r.title}»`, h('p', {}, r.text), { ok: 'حذف الرد', danger: true, action: async () => { await api('/api/quick/delete', { id: r.id }); settingsView(); } }) }, 'حذف'))))
        : h('p', { class: 'dim' }, 'أضف الأجوبة المتكررة مثل العنوان وأوقات الدوام، ويستعملها الموظف بضغطة.'),
      h('div', {}, h('button', { class: 'btn pri', onclick: () => quickForm() }, 'إضافة رد'))),
    h('section', { class: 'card' }, h('h2', {}, 'دخول الموظفين من أجهزتهم'),
      toggle('lan', 'السماح بالدخول من أجهزة شبكة العيادة', () => setTimeout(settingsView, 900)),
      s.lan ? [h('p', {}, 'يفتح الموظف هذا العنوان في متصفح هاتفه أو حاسوبه وهو على واي فاي العيادة:'), h('ul', { class: 'lines' }, s.urls.length ? s.urls.map((u) => h('li', {}, h('span', { class: 'ltr' }, u))) : h('li', {}, 'لا توجد شبكة متصلة الآن'))] : null,
      h('p', { class: 'dim' }, 'الاتصال داخل الشبكة غير مشفّر: استعمله على واي فاي العيادة الخاص فقط، وليس على شبكة يدخلها المراجعون.')),
    h('section', { class: 'card' }, h('h2', {}, 'البرنامج'), toggle('autoStart', 'التشغيل مع بدء ويندوز'), h('p', { class: 'dim' }, `إغلاق النافذة يبقي البرنامج يعمل بجانب الساعة. الإصدار ${S.state.version}`))));
}

// ---- live state ----
const CONN = { online: ['متصل', 'ok'], connecting: ['جاري الاتصال بواتساب', 'dim'], qr: ['بانتظار ربط الرقم', 'warn'], off: ['غير متصل', 'bad'], logged_out: ['انفك الربط', 'warn'], replaced: ['الربط مفتوح في مكان آخر', 'bad'], banned: ['واتساب رفض هذا الرقم', 'bad'] };
function drawTop() {
  const s = S.state; if (!s) return;
  const conn = $('#conn'); const [label, tone] = CONN[s.conn.status] || CONN.off; conn.textContent = label; conn.className = `tag ${tone}`;
  const q = s.quota; const el = $('#quota'); el.className = `quota ${q.level === 'ok' ? '' : q.level}`;
  const fill = h('i'); fill.style.width = Math.min(100, (q.today / q.limit) * 100) + '%';
  el.replaceChildren(h('span', {}, 'محادثات جديدة اليوم', h('b', {}, `${q.today} من ${q.limit}`)), h('div', { class: 'meter' }, fill));
  const banners = [];
  if (s.conn.status !== 'online') banners.push(h('div', { class: `banner ${tone === 'bad' ? 'bad' : 'warn'}`, role: 'status' }, label + '. الإرسال متوقف حالياً.' + (s.conn.status === 'connecting' ? ' إذا طال الانتظار تأكد من الإنترنت على حاسوب العيادة.' : ''), s.conn.status === 'qr' && S.me.role === 'admin' ? h('button', { class: 'btn', onclick: () => { S.jid = null; inbox(); } }, 'عرض رمز الربط') : null));
  if (q.lock) banners.push(h('div', { class: 'banner bad', role: 'status' }, `واتساب قيّد بدء المحادثات الجديدة${q.lock.until ? ` حتى ${dayOf(q.lock.until)} ${clock(q.lock.until)}` : ''}. ردّوا على المحادثات الموجودة فقط.`));
  else if (q.waFull) banners.push(h('div', { class: 'banner bad', role: 'status' }, 'وصلتم حد واتساب للمحادثات الجديدة.'));
  else if (q.level === 'full') banners.push(h('div', { class: 'banner bad', role: 'status' }, 'وصلتم الحد اليومي للمحادثات الجديدة.'));
  else if (q.level === 'warn') banners.push(h('div', { class: 'banner warn', role: 'status' }, 'اقتربتم من حد المحادثات الجديدة.'));
  $('#banner').replaceChildren(...banners);
  const waiting = s.counts.waiting; document.title = waiting ? `(${waiting}) CareDesk Chat` : 'CareDesk Chat';
}
async function loadState() {
  const before = S.state?.conn.status;
  await attempt(async () => { S.state = await api('/api/state'); drawTop(); drawTabs(); if (S.view === 'inbox' && !S.jid && (before !== S.state.conn.status || S.state.conn.status === 'qr')) drawIdle(); });
}
const debounce = (fn, ms) => { let t = null; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const refresh = debounce(() => { loadState(); if (S.view === 'inbox') loadList(); }, 250);
const refreshChat = debounce(() => { if (S.view === 'inbox' && S.jid) openChat(S.jid); }, 150);
function listen() {
  S.events = new EventSource('/api/events');
  S.events.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (ev.type === 'hello') { S.cid = ev.cid; S.viewers = ev.viewers; if (S.jid) api('/api/view', { cid: S.cid, jid: S.jid }).catch(() => {}); refresh(); refreshChat(); return; }
    if (ev.type === 'presence') { S.viewers = ev.viewers; if (S.chat && $('.chead')) $('.chead').replaceChildren(...headerNodes()); return; }
    if (ev.type === 'quick') return void api('/api/quick').then((r) => { S.quick = r; }).catch(() => {});
    // two chats of one person were joined: follow the one that stays
    if (ev.from && ev.from === S.jid) { if (S.drafts.has(ev.from)) S.drafts.set(ev.to, S.drafts.get(ev.from)); S.jid = ev.to; }
    refresh(); if (ev.type === 'sync' || ev.jid === S.jid) refreshChat();
    if (ev.incoming && (document.hidden || ev.jid !== S.jid) && window.Notification?.permission === 'granted') new Notification('رسالة جديدة', { body: 'وصلت رسالة على رقم العيادة', tag: ev.jid });
  };
  const stream = S.events;
  stream.onerror = () => {
    const c = $('#conn'); if (c) { c.textContent = 'انقطع الاتصال بحاسوب العيادة'; c.className = 'tag bad'; }
    // the browser gives up after an error answer (session ended); check and either sign in again or reconnect
    if (stream.readyState === EventSource.CLOSED) setTimeout(async () => { if (S.events !== stream || !S.me) return; try { const me = await api('/api/me'); if (!me.user) { S.me = null; return authView(false); } } catch { /* still away */ } listen(); }, 3000);
  };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && S.jid) refreshChat(); });
async function start() {
  shell(); inbox();
  await loadState(); api('/api/quick').then((r) => { S.quick = r; }).catch(() => {});
  if (S.view === 'inbox' && !S.jid) drawIdle();
  listen();
  if (window.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
}
(async () => {
  try { const me = await api('/api/me'); if (me.setup) return authView(true, me.local); if (!me.user) return authView(false); S.me = me.user; await start(); }
  catch (e) { app.replaceChildren(h('div', { class: 'center' }, h('h1', {}, 'تعذّر فتح CareDesk Chat'), h('p', {}, e.message), h('button', { class: 'btn pri', onclick: () => location.reload() }, 'إعادة المحاولة'))); }
})();

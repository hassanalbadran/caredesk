'use strict';
// Owner page: create therapist accounts, link each to a centre and to a staff profile of that centre. The admin key is typed here, kept only for this tab (sessionStorage) and sent to /th-admin/api, which forwards it to the hub.
(() => {
  const T = { title: 'حسابات المعالجين', key: 'مفتاح الإدارة', enter: 'دخول', exit: 'خروج', add: 'حساب جديد', edit: 'تعديل', del: 'حذف', off: 'تعطيل', on: 'تفعيل', save: 'حفظ الحساب', cancel: 'إلغاء', name: 'الاسم', email: 'البريد الإلكتروني', pass: 'كلمة المرور', gen: 'توليد', active: 'الحساب فعّال', none: 'غير مربوط', empty: 'لا توجد حسابات معالجين بعد', inactive: 'معطّل', manual: 'رقم الملف', refresh: 'تحديث' };
  const root = document.getElementById('root'), live = document.getElementById('live');
  let KEY = ''; try { KEY = sessionStorage.getItem('thadm') || ''; } catch { /* private mode */ }
  const S = { accounts: null, centers: [], staff: {}, staffErr: {} };
  const ICON = { plus: 'M12 5v14M5 12h14', edit: 'M4 20h4l10-10-4-4L4 16zM13 7l4 4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', key: 'M14 10a4 4 0 1 0-3.5 4L21 14v3h-3v3h-3v-3M9 10h.01', out: 'M10 4H5v16h5M16 8l4 4-4 4M20 12H9', sync: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5' };
  const ic = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[n]); s.appendChild(p); return s; };
  const h = (tag, props, ...kids) => { const [t, ...cls] = tag.split('.'); const e = document.createElement(t); if (cls.length) e.className = cls.join(' '); if (props && (props instanceof Node || Array.isArray(props) || typeof props !== 'object')) { kids.unshift(props); props = null; }
    for (const [k, v] of Object.entries(props || {})) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); return e; };
  const say = (m) => { live.textContent = ''; setTimeout(() => { live.textContent = m; }, 30); };
  const cname = (id) => (S.centers.find((c) => c.id === id) || {}).name || id;
  const staffName = (c, id) => { const l = S.staff[c]; const x = l && l.find((t) => t.id === id); return x ? x.name : '#' + id; };

  class AuthErr extends Error {}
  async function api(path, method = 'GET', body) {
    const r = await fetch('/th-admin/api/' + path, { method, headers: { 'X-Admin-Key': KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null);
    if (r.status === 401) throw new AuthErr((j && j.error) || 'unauthorized');
    if (!r.ok || !j || j.ok === false) { const e = new Error(((j && j.error) || 'تعذر تنفيذ الطلب') + (j && j.detail ? ' (' + j.detail + ')' : '')); e.status = r.status; throw e; }
    return j;
  }

  function gate(msg) {
    const inp = h('input.in', { type: 'password', autocomplete: 'off', required: true, 'aria-label': T.key }), er = h('p.err', { role: 'alert' }, msg || ''), go = h('button.btn.pri.block', { type: 'submit' }, T.enter);
    const f = h('form.card', { onsubmit: async (e) => { e.preventDefault(); KEY = inp.value.trim(); if (!KEY) return; go.disabled = true; er.textContent = ''; try { await load(); try { sessionStorage.setItem('thadm', KEY); } catch { /* ignore */ } } catch (x) { KEY = ''; gate(x.message); } } },
      h('div.logo', 'CareDesk'), h('h1', { style: 'margin:0;font-size:20px' }, T.title), h('label.f', T.key, inp), er, go);
    root.replaceChildren(h('div.gate', f)); inp.focus();
  }

  async function load() {
    root.replaceChildren(h('div.wrap', h('div.skel'), h('div.skel'), h('div.skel')));
    const [a, c] = await Promise.all([api('accounts'), api('centers')]); // accounts first: it is the call that checks the key
    S.accounts = a.data || []; S.centers = c.data || [];
    render(); await Promise.all(S.centers.map(loadStaff)); render();
  }
  async function loadStaff(c) {
    try { const j = await api('staff?center=' + encodeURIComponent(c.id)); S.staff[c.id] = ((j.data || {}).therapists || []); delete S.staffErr[c.id]; }
    catch (e) { if (e instanceof AuthErr) throw e; S.staffErr[c.id] = e.status === 503 || e.status === 504 ? 'جهاز المركز غير متصل الآن' : e.message; }
  }

  function render() {
    const list = S.accounts;
    const body = !list.length ? h('div.card.empty', h('p', { style: 'margin:0;font-weight:700' }, T.empty), h('button.btn.pri', { onclick: () => form() }, ic('plus'), T.add))
      : h('div.rows', list.map(row));
    const warns = S.centers.filter((c) => S.staffErr[c.id]).map((c) => h('p.note.warn', 'تعذر قراءة ملفات الموظفين من ' + c.name + ': ' + S.staffErr[c.id] + '. يمكنك إدخال رقم الملف يدوياً عند الربط.'));
    root.replaceChildren(h('div.wrap',
      h('div.bar', h('h1', T.title), h('span.pill', String(list.length)), h('span.sp'),
        h('button.btn.ghost.sm', { onclick: refresh }, ic('sync'), T.refresh), h('button.btn.pri.sm', { onclick: () => form() }, ic('plus'), T.add), h('button.btn.ghost.sm', { onclick: logout }, ic('out'), T.exit)),
      warns, body));
  }
  async function refresh() { try { await load(); say('تم التحديث'); } catch (e) { if (e instanceof AuthErr) return logout(e.message); render(); say(e.message); } }
  function logout(msg) { KEY = ''; try { sessionStorage.removeItem('thadm'); } catch { /* ignore */ } gate(typeof msg === 'string' ? msg : ''); }

  function row(a) {
    const chips = (a.links || []).map((l) => h('span.pill' + (S.staff[l.center] && !S.staff[l.center].some((t) => t.id === l.id) ? '.warn' : '.acc'), cname(l.center) + ': ' + staffName(l.center, l.id)));
    return h('div.arow' + (a.active ? '' : '.off'),
      h('div', h('div.nm', a.name || a.email), h('div.em', a.email), a.active ? null : h('span.pill.warn', T.inactive)),
      h('div.chips', chips.length ? chips : h('span.dim', T.none)),
      h('div.acts', h('button.btn.sm', { onclick: () => form(a) }, ic('edit'), T.edit), h('button.btn.sm.ghost', { onclick: () => toggle(a) }, a.active ? T.off : T.on), h('button.btn.sm.ghost', { onclick: () => remove(a) }, ic('trash'), T.del)));
  }
  async function toggle(a) { try { await api('accounts', 'POST', { email: a.email, active: !a.active }); await load(); say(a.active ? 'تم تعطيل الحساب' : 'تم تفعيل الحساب'); } catch (e) { fail(e); } }
  const fail = (e) => { if (e instanceof AuthErr) return logout(e.message); say(e.message); alert(e.message); };

  function remove(a) {
    const d = h('dialog.dlg', { 'aria-labelledby': 'dh' }, h('form', { method: 'dialog' }, h('h2', { id: 'dh' }, 'حذف حساب ' + (a.name || a.email) + '؟'), h('p.hint', 'يُحذف الحساب نهائياً ويفقد صاحبه الدخول. لا يتأثر أي شيء في بيانات المركز.'),
      h('div.foot', h('button.btn.ghost', { value: 'no' }, T.cancel), h('button.btn.bad', { value: 'yes', onclick: async (e) => { e.preventDefault(); d.close(); try { await api('accounts', 'DELETE', { email: a.email }); await load(); say('تم حذف الحساب'); } catch (x) { fail(x); } } }, 'حذف الحساب'))));
    d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
  }

  const pwgen = () => { const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = crypto.getRandomValues(new Uint8Array(10)); return [...b].map((x) => A[x % A.length]).join(''); };

  function form(a) {
    const isNew = !a, links = {}; for (const l of (a && a.links) || []) links[l.center] = l.id;
    const name = h('input.in', { id: 'f-name', value: a ? a.name || '' : '', maxlength: 60, required: true, style: 'direction:rtl' });
    const email = h('input.in', { id: 'f-mail', type: 'email', value: a ? a.email : '', required: true, disabled: !isNew, autocomplete: 'off' });
    const pass = h('input.in', { id: 'f-pass', type: 'text', autocomplete: 'off', minlength: 6, maxlength: 200, required: isNew, placeholder: isNew ? '' : 'اتركه فارغاً للإبقاء على الحالية' });
    const act = h('input', { type: 'checkbox', checked: a ? a.active : true });
    const er = h('p.err', { role: 'alert' }), sv = h('button.btn.pri', { type: 'submit' }, T.save);
    const sel = {};
    const lk = S.centers.map((c) => {
      const list = S.staff[c.id]; const cur = links[c.id];
      let ctl;
      if (list) {
        ctl = h('select.in', { 'aria-label': 'ملف المعالج في ' + c.name }, h('option', { value: '' }, T.none), list.filter((t) => t.active || t.id === cur).map((t) => h('option', { value: t.id, selected: t.id === cur }, t.name + (t.active ? '' : ' (غير فعّال)'))),
          cur && !list.some((t) => t.id === cur) ? h('option', { value: cur, selected: true }, '#' + cur) : null);
      } else ctl = h('input.in', { type: 'number', min: 1, step: 1, value: cur || '', placeholder: T.manual, 'aria-label': 'رقم الملف في ' + c.name });
      sel[c.id] = ctl; return h('div.lk', h('b', c.name), ctl);
    });
    const d = h('dialog.dlg', { 'aria-labelledby': 'fh' }, h('form', { onsubmit: async (e) => {
      e.preventDefault(); er.textContent = '';
      const out = { email: email.value.trim().toLowerCase(), name: name.value.trim(), active: act.checked, links: S.centers.map((c) => ({ center: c.id, id: Number(sel[c.id].value) || 0 })).filter((l) => l.id > 0) };
      if (pass.value) out.password = pass.value; if (isNew && (!out.password || out.password.length < 6)) { er.textContent = 'كلمة المرور 6 أحرف على الأقل'; return; }
      sv.disabled = true; try { await api('accounts', 'POST', out); d.close(); await load(); say(isNew ? 'تم إنشاء الحساب' : 'تم حفظ التعديلات'); } catch (x) { sv.disabled = false; if (x instanceof AuthErr) { d.close(); return logout(x.message); } er.textContent = x.message; }
    } },
      h('h2', { id: 'fh' }, isNew ? T.add : 'تعديل ' + (a.name || a.email)),
      h('label.f', { for: 'f-name' }, T.name, name), h('label.f', { for: 'f-mail' }, T.email, email),
      h('label.f', { for: 'f-pass' }, T.pass, h('div.row2', pass, h('button.btn.ghost.sm', { type: 'button', onclick: () => { pass.value = pwgen(); pass.focus(); pass.select(); } }, ic('key'), T.gen))),
      h('p.hint', 'أعطِ المعالج كلمة المرور بنفسك؛ لا تُحفظ هنا ولا يمكن عرضها لاحقاً.'),
      h('div.f', h('b', 'الربط بملف المعالج في كل مركز'), lk), h('p.hint', 'اترك المركز "غير مربوط" إن كان المعالج لا يعمل فيه.'),
      h('label.chk', act, T.active), er,
      h('div.foot', h('button.btn.ghost', { type: 'button', onclick: () => d.close() }, T.cancel), sv)));
    d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
  }

  (async () => { if (!KEY) return gate(); try { await load(); } catch (e) { if (e instanceof AuthErr) return logout(e.message); root.replaceChildren(h('div.wrap', h('p.note.bad', e.message), h('button.btn.pri.sm', { onclick: () => location.reload() }, T.refresh))); } })();
})();

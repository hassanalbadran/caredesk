/* عارض الاستبيان — مشترك بين صفحة التعبئة ومعاينة الإدارة. يعتمد على ui.js */
const RazyForm = (() => {
  const MSG = { req: 'هذا الحقل مطلوب', number: 'أدخل رقماً صحيحاً', range: 'القيمة خارج المدى المسموح', email: 'أدخل بريداً إلكترونياً صحيحاً', phone: 'أدخل رقم هاتف صحيحاً (07XXXXXXXXX)', date: 'اختر تاريخاً صحيحاً', time: 'اختر وقتاً صحيحاً', dup: 'هذه القيمة مسجلة مسبقاً', CLOSED: 'هذا الاستبيان مغلق حالياً', NOT_FOUND: 'الاستبيان غير موجود', TOO_BIG: 'الإجابات طويلة جداً' };
  const dg = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  function field(q, st) {
    const id = 'f_' + q.id, set = (v) => { st[q.id] = v; };
    const inp = (type, extra = {}) => E('input', { class: 'in', id, type, autocomplete: 'off', oninput: (e) => set(e.target.value), ...extra });
    switch (q.type) {
      case 'short': return inp('text', { maxlength: 200 });
      case 'long': return E('textarea', { class: 'in', id, maxlength: 3000, oninput: (e) => set(e.target.value) });
      case 'number': return inp('text', { inputmode: 'decimal', class: 'in ltr' });
      case 'email': return inp('email', { inputmode: 'email', class: 'in ltr', autocapitalize: 'none', spellcheck: 'false' });
      case 'phone': return inp('tel', { inputmode: 'tel', class: 'in ltr', placeholder: '07XXXXXXXXX' });
      case 'date': return inp('date', { class: 'in ltr' });
      case 'time': return inp('time', { class: 'in ltr' });
      case 'dropdown': return E('select', { class: 'in', id, onchange: (e) => set(e.target.value) }, E('option', { value: '' }, 'اختر…'), q.options.map((o) => E('option', { value: o }, o)));
      case 'choice': return E('div', { class: 'opts', role: 'radiogroup', 'aria-labelledby': 'l_' + q.id }, q.options.map((o) => E('label', { class: 'opt' }, E('input', { type: 'radio', name: id, value: o, onchange: () => set(o) }), E('span', {}, o))));
      case 'multi': { st[q.id] = []; return E('div', { class: 'opts' }, q.options.map((o) => E('label', { class: 'opt' }, E('input', { type: 'checkbox', value: o, onchange: (e) => { const a = st[q.id]; if (e.target.checked) a.push(o); else a.splice(a.indexOf(o), 1); } }), E('span', {}, o)))); }
      case 'scale': return E('div', { class: 'scale', role: 'radiogroup', 'aria-labelledby': 'l_' + q.id }, q.options[0] ? E('small', {}, q.options[0]) : null,
        [1, 2, 3, 4, 5].map((n) => E('label', { class: 'opt' }, E('input', { type: 'radio', name: id, value: n, onchange: () => set(n) }), E('span', {}, String(n)))), q.options[1] ? E('small', {}, q.options[1]) : null);
    }
    return E('span');
  }
  function local(q, v) { // نفس منطق الخادم تقريباً (الخادم هو المرجع)
    const empty = v == null || v === '' || (Array.isArray(v) && !v.length); if (empty) return q.required ? 'req' : '';
    const s = String(v).trim();
    if (q.type === 'number') { const n = Number(dg(s)); if (!isFinite(n)) return 'number'; if ((q.min != null && n < q.min) || (q.max != null && n > q.max)) return 'range'; }
    if (q.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return 'email';
    if (q.type === 'phone') { const p = dg(s).replace(/[\s\-()]/g, ''); if (!/^(\+?964|00964)?7\d{9}$/.test(p) && !/^07\d{9}$/.test(p) && !/^\+?\d{8,15}$/.test(p)) return 'phone'; }
    return '';
  }
  function render(mount, form, o = {}) {
    const st = {}, rows = {}, hp = E('input', { name: 'hp', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);opacity:0' });
    const mark = (id, code) => { const r = rows[id]; if (!r) return; r.row.classList.toggle('bad', !!code); r.msg.textContent = code ? (MSG[code] || 'قيمة غير صحيحة') : ''; };
    const btn = E('button', { class: 'btn wide', type: 'submit' }, o.preview ? 'إرسال (معاينة فقط)' : 'إرسال');
    const body = form.questions.map((q) => {
      if (q.type === 'title') return E('div', { class: 'sec-h' }, E('h2', {}, q.label), q.help ? E('div', { class: 'hint' }, q.help) : null);
      const msg = E('div', { class: 'msg', 'aria-live': 'polite' });
      const row = E('div', { class: 'q' }, E('label', { class: 'lbl', id: 'l_' + q.id, for: 'f_' + q.id }, q.label, q.required ? E('span', { class: 'req', 'aria-hidden': 'true' }, '*') : E('small', {}, ' (اختياري)')), q.help ? E('div', { class: 'hint' }, q.help) : null, field(q, st), msg);
      rows[q.id] = { row, msg }; return row;
    });
    const f = E('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); let first = null;
      for (const q of form.questions) { if (q.type === 'title') continue; const c = local(q, st[q.id]); mark(q.id, c); if (c && !first) first = q.id; }
      if (first) { const el = $('#f_' + first) || rows[first].row; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { el.focus({ preventScroll: true }); } catch (x) { /* noop */ } return; }
      if (o.preview) { toast('هذه معاينة فقط — لم يُرسل شيء'); return; }
      btn.disabled = true; btn.textContent = 'جارٍ الإرسال…';
      let r; try { r = await o.submit({ slug: form.slug, a: st, hp: hp.value }); } catch (x) { r = { ok: false, err: 'NET' }; }
      if (r.ok) { mount.replaceChildren(E('div', { class: 'done' }, E('div', { class: 'tick' }, ic('check')), E('h1', {}, 'تم الإرسال'), E('p', { class: 'cap' }, r.msg || form.success))); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      btn.disabled = false; btn.textContent = 'إرسال';
      if (r.q && rows[r.q]) { mark(r.q, r.err); rows[r.q].row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else toast(MSG[r.err] || 'تعذر الإرسال، تحقق من الاتصال وحاول مجدداً');
    } }, body, hp, E('div', { style: 'padding-top:12px' }, btn));
    mount.replaceChildren(E('h1', {}, form.title), form.caption ? E('p', { class: 'cap' }, form.caption) : null, f);
  }
  return { render, MSG };
})();

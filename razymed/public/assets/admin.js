/* لوحة إدارة الاستبيانات — /forms/admin */
const TYPES = { short: 'إجابة قصيرة', long: 'فقرة', number: 'رقم', email: 'بريد إلكتروني', phone: 'رقم هاتف', date: 'تاريخ', time: 'وقت', choice: 'اختيار واحد', dropdown: 'قائمة منسدلة', multi: 'اختيارات متعددة', scale: 'تقييم من 1 إلى 5', title: 'عنوان قسم' };
const WITH_OPTS = ['choice', 'dropdown', 'multi'];
const STATUS = { draft: 'مسودة', open: 'منشور', closed: 'مغلق' };
const app = $('#app');
let site = { name: 'الرازي ميد', hasLogo: false, ver: '0' }, cur = null, dirty = false, tab = 'q';
const uid = () => 'q' + Math.random().toString(36).slice(2, 8);
const pubLink = (s) => location.origin + '/f/' + s;
const fmtDate = (s) => String(s || '').replace('T', ' ').slice(0, 16);
const errText = (r) => ({ LOGIN: 'انتهت الجلسة، سجّل الدخول من جديد', NOT_CONFIGURED: 'الإعدادات ناقصة: أضف GAS_URL و GAS_KEY في Cloudflare', GAS_BAD_RESPONSE: 'الخادم (Google Script) لم يرد بشكل صحيح — راجع النشر', AUTH: 'مفتاح GAS_KEY غير مطابق لـ API_KEY', SLUG_TAKEN: 'الرابط مستخدم أو قصير جداً — اختر رابطاً آخر', BAD_LOGO: 'الصورة غير مقبولة', TOO_BIG: 'الحجم كبير جداً' }[r.err] || ('تعذّر التنفيذ (' + (r.err || '؟') + ')'));
async function call(op, body) { const r = await api('admin/' + op, body); if (r.status === 401) { showLogin(); throw new Error('LOGIN'); } if (!r.ok) { toast(errText(r)); throw new Error(r.err || 'ERR'); } return r; }

function dlg(title, content, actions) {
  const d = E('dialog', {}, E('h2', {}, title), content, E('div', { class: 'acts' }, actions.map((a) => E('button', { class: 'btn ' + (a.cls || ''), type: 'button', onclick: async () => { if (a.fn) { const keep = await a.fn(d); if (keep === false) return; } d.close(); } }, a.t))));
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d;
}
const confirmDlg = (msg, ok = 'حذف') => new Promise((res) => { let v = false; const d = dlg('تأكيد', E('p', {}, msg), [{ t: 'إلغاء', cls: 'ghost' }, { t: ok, cls: 'danger', fn: () => { v = true; } }]); d.addEventListener('close', () => res(v)); });

// ---------------- الدخول ----------------
function header(extra) {
  return E('div', { class: 'top' }, E('div', { class: 'logo' }, E('img', { src: logoSrc(site.ver), alt: '', width: 32, height: 32 })), E('b', {}, 'إدارة الاستبيانات'), extra);
}
function showLogin(msg) {
  const pw = E('input', { class: 'in ltr', type: 'password', autocomplete: 'current-password', 'aria-label': 'كلمة المرور', placeholder: 'كلمة المرور' }), err = E('div', { class: 'msg', 'aria-live': 'polite' }, msg || '');
  const go = async (e) => { e.preventDefault(); b.disabled = true; const r = await api('login', { password: pw.value }); b.disabled = false; if (r.ok) return boot(); err.textContent = r.err === 'NOT_CONFIGURED' ? 'لم تُضبط ADMIN_PASSWORD و SESSION_SECRET في Cloudflare' : r.err === 'BAD' ? 'كلمة المرور غير صحيحة' : 'تعذّر الدخول'; pw.select(); };
  const b = E('button', { class: 'btn wide', type: 'submit' }, ic('lock'), 'دخول');
  app.replaceChildren(E('div', { class: 'login' }, E('form', { class: 'card', onsubmit: go }, E('div', { style: 'display:grid;justify-items:center' }, E('div', { class: 'logo', style: 'width:84px;height:84px;border-radius:22px;box-shadow:0 0 0 3px var(--sand)' }, E('img', { src: logoSrc(site.ver), alt: '' }))), E('h1', { style: 'text-align:center;font-size:1.3rem' }, 'إدارة الاستبيانات'), pw, err, b)));
  pw.focus();
}

// ---------------- القائمة ----------------
async function showList() {
  cur = null; dirty = false;
  app.replaceChildren(header(E('button', { class: 'btn ghost sm', onclick: siteDlg }, ic('cog'), 'الموقع'), E('button', { class: 'btn ghost sm', onclick: async () => { await api('logout', {}); showLogin(); } }, ic('out'), 'خروج')), E('div', { class: 'page' }, E('p', { class: 'notice' }, 'جارٍ التحميل…')));
  let r; try { r = await call('forms'); } catch (e) { return; }
  const list = r.forms.map((f) => E('div', { class: 'fc' },
    E('h3', { onclick: () => openForm(f.id) }, f.title),
    E('div', { class: 'meta' }, E('span', { class: 'chip ' + f.status }, STATUS[f.status]), E('span', {}, f.count + ' رد'), E('span', {}, 'آخر تعديل: ' + fmtDate(f.updated))),
    f.status === 'open' ? linkRow(f.slug) : null,
    E('div', { class: 'acts' }, E('button', { class: 'btn sm', onclick: () => openForm(f.id) }, ic('edit'), 'تعديل'), E('button', { class: 'btn ghost sm', onclick: () => openForm(f.id, 'r') }, ic('table'), 'الردود'))));
  app.querySelector('.page').replaceChildren(
    E('div', { class: 'bar' }, E('h1', { style: 'font-size:1.3rem' }, 'استبياناتي'), E('span', { class: 'sp' }), E('button', { class: 'btn', onclick: newDlg }, ic('plus'), 'استبيان جديد')),
    r.forms.length ? E('div', { class: 'grid' }, list) : E('div', { class: 'empty' }, E('p', {}, 'لا توجد استبيانات بعد. أنشئ أول استبيان وانشره لتحصل على رابط تشاركه.'), E('button', { class: 'btn', onclick: newDlg }, ic('plus'), 'استبيان جديد')));
}
function linkRow(slug) {
  const url = pubLink(slug);
  return E('div', { class: 'link' }, E('code', {}, url), E('button', { class: 'btn sm', onclick: async () => { await copyText(url); toast('تم نسخ الرابط'); } }, ic('copy'), 'نسخ'), E('a', { class: 'btn ghost sm', href: url, target: '_blank', rel: 'noopener', 'aria-label': 'فتح' }, ic('ext')));
}

// ---------------- جديد ----------------
const TEMPLATES = {
  blank: () => ({ title: 'استبيان بلا عنوان', caption: '', questions: [{ id: uid(), type: 'short', label: 'سؤال بلا عنوان', required: false }] }),
  staff: () => ({ title: 'يرجى ملء بياناتكم بشكل صحيح', caption: 'نستخدم هذه البيانات لتسجيلكم ودعوتكم. تأكدوا من صحة البريد الإلكتروني (Gmail).', success: 'تم تسجيل بياناتكم بنجاح، شكراً لكم.', questions: [
    { id: 'center', type: 'choice', label: 'المركز', required: true, options: ['بابل', 'النجف'] },
    { id: 'name', type: 'short', label: 'الاسم الثلاثي', required: true },
    { id: 'age', type: 'number', label: 'العمر', required: false, min: 16, max: 80 },
    { id: 'phone', type: 'phone', label: 'رقم الهاتف', required: true },
    { id: 'email', type: 'email', label: 'بريد Gmail المتاح على هاتفك', help: 'يُستخدم لإرسال الدعوة', required: true },
    { id: 'dayoff', type: 'dropdown', label: 'يوم العطلة الأسبوعي', required: false, options: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'] },
    { id: 'from', type: 'time', label: 'بداية الدوام المعتاد', required: false },
    { id: 'to', type: 'time', label: 'نهاية الدوام المعتاد', required: false }], unique: 'email' })
};
function newDlg() {
  const mk = (k) => async (d) => { const t = TEMPLATES[k](); t.status = 'draft'; try { const r = await call('formSave', { form: t }); d.close(); openForm(r.form.id); } catch (e) { /* toast shown */ } return false; };
  const pick = E('div', { class: 'pick' }, E('button', { onclick: (e) => mk('blank')(e.target.closest('dialog')) }, E('b', {}, 'استبيان فارغ'), E('small', {}, 'ابدأ من سؤال واحد')), E('button', { onclick: (e) => mk('staff')(e.target.closest('dialog')) }, E('b', {}, 'تسجيل الكادر'), E('small', {}, 'المركز، الاسم، الهاتف، Gmail، يوم العطلة وساعات الدوام')));
  dlg('استبيان جديد', pick, [{ t: 'إغلاق', cls: 'ghost' }]);
}

// ---------------- إعدادات الموقع ----------------
function siteDlg() {
  let logo = null; const nm = E('input', { class: 'in', value: site.name, maxlength: 60 }), prev = E('div', { class: 'lg-prev' }, E('img', { src: logoSrc(site.ver), alt: '' }));
  const file = E('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { logo = await shrink(f); prev.firstChild.src = logo; } catch (x) { toast('تعذّرت قراءة الصورة'); } } });
  const body = E('div', { style: 'display:grid;gap:12px' }, E('div', { class: 'row' }, E('label', { class: 'lbl' }, 'اسم الموقع'), nm), E('div', {}, E('label', { class: 'lbl' }, 'شعار المركز', E('small', {}, ' (يظهر كصورة مصغرة عند مشاركة الروابط)')), E('div', { class: 'bar' }, prev, E('button', { class: 'btn ghost sm', type: 'button', onclick: () => file.click() }, ic('up2'), 'رفع شعار'), file)));
  dlg('إعدادات الموقع', body, [{ t: 'إلغاء', cls: 'ghost' }, { t: 'حفظ', fn: async () => { const p = { name: nm.value }; if (logo) p.logo = logo; try { site = await call('settingsSave', p); toast('تم الحفظ'); (cur ? renderEditor : showList)(); } catch (e) { return false; } } }]);
}
function shrink(file, max = 512) { // مربع ≤512px؛ PNG ثم WebP ثم تصغير حتى ≤120KB
  return new Promise((res, rej) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); let s = max; const draw = (t, q) => { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); const k = Math.min(s / im.width, s / im.height), w = im.width * k, h = im.height * k; x.drawImage(im, (s - w) / 2, (s - h) / 2, w, h); return c.toDataURL(t, q); };
    for (;;) { let o = draw('image/png'); if (o.length <= 120000) return res(o); o = draw('image/webp', 0.85); if (o.length <= 120000 && o.startsWith('data:image/webp')) return res(o); if (s <= 160) return rej(new Error('big')); s = Math.round(s * 0.8); } }; im.onerror = rej; im.src = u; });
}

// ---------------- المحرر ----------------
async function openForm(id, t) {
  if (dirty && !(await confirmDlg('لديك تعديلات غير محفوظة. تجاهلها؟', 'تجاهل'))) return;
  try { cur = (await call('formGet', { id })).form; } catch (e) { return; } dirty = false; tab = t || 'q'; renderEditor();
}
const mark = () => { dirty = true; const b = $('#save'); if (b) b.disabled = false; };
async function save() {
  if (!cur) return; const b = $('#save'); b.disabled = true;
  try { const r = await call('formSave', { form: cur }); cur = r.form; dirty = false; toast('تم الحفظ'); renderEditor(); } catch (e) { b.disabled = false; }
}
function renderEditor() {
  const tabs = E('div', { class: 'tabs', role: 'tablist' }, [['q', 'list', 'الأسئلة'], ['s', 'cog', 'الإعدادات'], ['p', 'eye', 'معاينة'], ['r', 'table', 'الردود']].map(([k, i, l]) => E('button', { role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; renderEditor(); } }, ic(i), l)));
  const st = E('div', { class: 'seg', role: 'group', 'aria-label': 'الحالة' }, Object.entries(STATUS).map(([k, l]) => E('button', { 'aria-pressed': String(cur.status === k), onclick: () => { cur.status = k; mark(); renderEditor(); } }, l)));
  const body = $('#ebody'); const holder = E('div', { id: 'ebody' });
  app.replaceChildren(header(E('button', { class: 'btn ghost sm', onclick: async () => { if (dirty && !(await confirmDlg('لديك تعديلات غير محفوظة. تجاهلها؟', 'تجاهل'))) return; showList(); } }, ic('back'), 'القائمة')),
    E('div', { class: 'page' }, E('div', { class: 'bar' }, st, E('span', { class: 'sp' }), E('button', { class: 'btn', id: 'save', disabled: !dirty, onclick: save }, ic('check'), 'حفظ')), cur.status === 'open' && !dirty ? linkRow(cur.slug) : null, cur.status === 'open' && dirty ? E('p', { class: 'hint' }, 'احفظ التعديلات ليصل الرابط بآخر نسخة.') : null, E('div', { style: 'height:12px' }), tabs, holder));
  ({ q: tabQ, s: tabS, p: tabP, r: tabR })[tab](holder);
}
function tabQ(h) {
  const list = E('div');
  const draw = () => {
    list.replaceChildren(...cur.questions.map((q, i) => {
      const lab = E('input', { class: 'in', value: q.label, placeholder: q.type === 'title' ? 'عنوان القسم' : 'نص السؤال', 'aria-label': 'نص السؤال', oninput: (e) => { q.label = e.target.value; mark(); } });
      const type = E('select', { class: 'in', 'aria-label': 'نوع السؤال', onchange: (e) => { q.type = e.target.value; if (WITH_OPTS.includes(q.type) && !(q.options || []).length) q.options = ['خيار 1', 'خيار 2']; if (q.type === 'title') q.required = false; if (cur.unique === q.id && !['short', 'email', 'phone', 'number'].includes(q.type)) cur.unique = ''; mark(); draw(); } }, Object.entries(TYPES).map(([k, l]) => E('option', { value: k, selected: q.type === k }, l)));
      const mv = (d) => () => { const j = i + d; [cur.questions[i], cur.questions[j]] = [cur.questions[j], cur.questions[i]]; mark(); draw(); };
      const extra = [];
      if (q.type !== 'title') extra.push(E('input', { class: 'in', value: q.help || '', placeholder: 'وصف صغير تحت السؤال (اختياري)', 'aria-label': 'وصف', oninput: (e) => { q.help = e.target.value; mark(); } }));
      else extra.push(E('input', { class: 'in', value: q.help || '', placeholder: 'وصف القسم (اختياري)', 'aria-label': 'وصف', oninput: (e) => { q.help = e.target.value; mark(); } }));
      if (WITH_OPTS.includes(q.type)) extra.push(E('textarea', { class: 'in', rows: 4, 'aria-label': 'الخيارات', placeholder: 'كل خيار في سطر', oninput: (e) => { q.options = e.target.value.split('\n'); mark(); } }, (q.options || []).join('\n')));
      if (q.type === 'scale') { const o = q.options || ['', '']; extra.push(E('div', { class: 'two' }, E('input', { class: 'in', value: o[0] || '', placeholder: 'تسمية الطرف الأدنى (مثل: سيئ)', oninput: (e) => { q.options = [e.target.value, (q.options || [])[1] || '']; mark(); } }), E('input', { class: 'in', value: o[1] || '', placeholder: 'تسمية الطرف الأعلى (مثل: ممتاز)', oninput: (e) => { q.options = [(q.options || [])[0] || '', e.target.value]; mark(); } }))); }
      if (q.type === 'number') extra.push(E('div', { class: 'two' }, E('label', { class: 'hint' }, 'أقل قيمة (اختياري)', E('input', { class: 'in ltr', inputmode: 'numeric', value: q.min ?? '', oninput: (e) => { q.min = e.target.value === '' ? null : Number(e.target.value); mark(); } })), E('label', { class: 'hint' }, 'أعلى قيمة (اختياري)', E('input', { class: 'in ltr', inputmode: 'numeric', value: q.max ?? '', oninput: (e) => { q.max = e.target.value === '' ? null : Number(e.target.value); mark(); } }))));
      return E('div', { class: 'qc ' + (q.type === 'title' ? 'title' : '') }, E('div', { class: 'qh' }, lab, type), extra,
        E('div', { class: 'qf' }, q.type === 'title' ? E('span') : E('label', { class: 'sw' }, E('input', { type: 'checkbox', checked: !!q.required, onchange: (e) => { q.required = e.target.checked; mark(); } }), 'مطلوب'),
          E('div', { class: 'acts' }, E('button', { class: 'ib', disabled: i === 0, onclick: mv(-1), 'aria-label': 'للأعلى', title: 'للأعلى' }, ic('up')), E('button', { class: 'ib', disabled: i === cur.questions.length - 1, onclick: mv(1), 'aria-label': 'للأسفل', title: 'للأسفل' }, ic('down')),
            E('button', { class: 'ib', onclick: () => { const c = JSON.parse(JSON.stringify(q)); c.id = uid(); cur.questions.splice(i + 1, 0, c); mark(); draw(); }, 'aria-label': 'تكرار', title: 'تكرار' }, ic('dup')),
            E('button', { class: 'ib d', onclick: () => { if (cur.unique === q.id) cur.unique = ''; cur.questions.splice(i, 1); mark(); draw(); }, 'aria-label': 'حذف', title: 'حذف' }, ic('trash')))));
    }));
  };
  draw();
  const add = (type) => () => { cur.questions.push({ id: uid(), type, label: type === 'title' ? 'عنوان قسم' : 'سؤال بلا عنوان', required: false, options: WITH_OPTS.includes(type) ? ['خيار 1', 'خيار 2'] : undefined }); mark(); draw(); list.lastChild.querySelector('input').select(); list.lastChild.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  h.replaceChildren(list, E('div', { class: 'acts' }, E('button', { class: 'btn', onclick: add('short') }, ic('plus'), 'سؤال'), E('button', { class: 'btn ghost', onclick: add('title') }, ic('plus'), 'عنوان قسم'), E('select', { class: 'in', style: 'width:auto', 'aria-label': 'إضافة نوع آخر', onchange: (e) => { if (e.target.value) { add(e.target.value)(); e.target.value = ''; } } }, E('option', { value: '' }, 'نوع آخر…'), Object.entries(TYPES).filter(([k]) => k !== 'short' && k !== 'title').map(([k, l]) => E('option', { value: k }, l)))));
}
function tabS(h) {
  const t = (k, ph, lines) => E(lines ? 'textarea' : 'input', { class: 'in', rows: lines, value: cur[k] || '', placeholder: ph, oninput: (e) => { cur[k] = e.target.value; mark(); } }, lines ? cur[k] || '' : null);
  const uq = cur.questions.filter((q) => ['short', 'email', 'phone', 'number'].includes(q.type));
  const slug = E('input', { class: 'in ltr', value: cur.slug, maxlength: 40, oninput: (e) => { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); cur.slug = e.target.value; mark(); } });
  h.replaceChildren(E('div', { class: 'set' },
    E('div', { class: 'row' }, E('label', { class: 'lbl' }, 'عنوان الاستبيان', E('small', {}, ' (يظهر أيضاً عند مشاركة الرابط)')), t('title', 'عنوان الاستبيان')),
    E('div', { class: 'row' }, E('label', { class: 'lbl' }, 'وصف قصير', E('small', {}, ' (يظهر تحت العنوان وفي معاينة الرابط)')), t('caption', 'وصف اختياري', 3)),
    E('div', { class: 'row' }, E('label', { class: 'lbl' }, 'رسالة ما بعد الإرسال'), t('success', 'تم استلام ردكم. شكراً لكم.')),
    E('div', { class: 'row' }, E('label', { class: 'lbl' }, 'منع التكرار', E('small', {}, ' (لا يُقبل رد ثانٍ بنفس القيمة)')), E('select', { class: 'in', onchange: (e) => { cur.unique = e.target.value; mark(); } }, E('option', { value: '' }, 'بدون منع'), uq.map((q) => E('option', { value: q.id, selected: cur.unique === q.id }, q.label)))),
    E('div', { class: 'row' }, E('label', { class: 'lbl' }, 'آخر جزء من الرابط', E('small', {}, ' (أحرف إنجليزية صغيرة وأرقام وشرطة، 3 أحرف فأكثر)')), slug, E('div', { class: 'hint ltr' }, location.origin + '/f/…')),
    E('div', {}, E('button', { class: 'btn danger', onclick: async () => { if (!(await confirmDlg('سيُحذف الاستبيان وكل ردوده نهائياً. متأكد؟'))) return; try { await call('formDelete', { id: cur.id }); dirty = false; toast('تم الحذف'); showList(); } catch (e) { /* toast */ } } }, ic('trash'), 'حذف الاستبيان'))));
}
function tabP(h) {
  const m = E('div', { class: 'card pv' }); RazyForm.render(m, { ...cur, slug: cur.slug }, { preview: true }); h.replaceChildren(m);
}
async function tabR(h) {
  if (dirty) { h.replaceChildren(E('p', { class: 'notice' }, 'احفظ التعديلات أولاً لعرض الردود بأعمدة محدّثة.')); }
  const hold = E('p', { class: 'notice' }, 'جارٍ التحميل…'); h.append(hold);
  let r; try { r = await call('results', { id: cur.id }); } catch (e) { hold.textContent = 'تعذّر تحميل الردود'; return; }
  const qs = cur.questions.filter((q) => q.type !== 'title'), extra = []; r.rows.forEach((x) => Object.keys(x.a).forEach((k) => { if (!qs.some((q) => q.id === k) && !extra.some((e) => e.id === k)) extra.push({ id: k, label: x.a[k].l + ' (محذوف)' }); }));
  const cols = qs.concat(extra), val = (x, c) => { const v = x.a[c.id] && x.a[c.id].v; return Array.isArray(v) ? v.join('، ') : v == null ? '' : v; };
  const del = async (rid) => { if (!(await confirmDlg('حذف هذا الرد نهائياً؟'))) return; try { await call('respDelete', { rid }); toast('تم الحذف'); renderEditor(); } catch (e) { /* toast */ } };
  const xl = () => { if (!window.XLSX) return toast('مكتبة التصدير لم تُحمَّل بعد، أعد المحاولة'); const aoa = [['التاريخ'].concat(cols.map((c) => c.label))].concat(r.rows.map((x) => [fmtDate(x.ts)].concat(cols.map((c) => String(val(x, c)))))); const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = aoa[0].map(() => ({ wch: 22 })); const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الردود'); XLSX.writeFile(wb, (cur.slug || 'responses') + '.xlsx'); };
  const mirror = async (e) => { const b = e.currentTarget; b.disabled = true; try { const m = await call('mirror', { id: cur.id }); window.open(m.url, '_blank', 'noopener'); toast('تم تحديث ورقة Google Sheets'); } catch (x) { /* toast */ } b.disabled = false; };
  const stats = qs.filter((q) => ['choice', 'dropdown', 'multi', 'scale'].includes(q.type)).map((q) => {
    const keys = q.type === 'scale' ? ['1', '2', '3', '4', '5'] : q.options, n = {}; keys.forEach((k) => n[k] = 0);
    r.rows.forEach((x) => { const v = x.a[q.id] && x.a[q.id].v; (Array.isArray(v) ? v : v == null ? [] : [v]).forEach((k) => { if (n[k] != null) n[k]++; }); });
    const mx = Math.max(1, ...Object.values(n)); return E('div', { class: 'stat' }, E('b', {}, q.label), keys.map((k) => E('div', { class: 'br' }, E('span', {}, k), E('span', {}, E('i', { style: 'width:' + (n[k] / mx * 100) + '%' })), E('span', {}, n[k]))));
  });
  hold.remove();
  h.append(...[E('div', { class: 'bar' }, E('b', {}, r.rows.length + ' رد'), E('span', { class: 'sp' }), E('button', { class: 'btn sm', onclick: xl, disabled: !r.rows.length }, ic('down2'), 'تصدير Excel'), E('button', { class: 'btn ghost sm', onclick: mirror }, ic('ext'), 'نسخ إلى Google Sheets')),
    r.rows.length ? [E('div', { class: 'tw' }, E('table', {}, E('thead', {}, E('tr', {}, E('th', {}, 'التاريخ'), cols.map((c) => E('th', {}, c.label)), E('th', {}))), E('tbody', {}, r.rows.map((x) => E('tr', {}, E('td', {}, fmtDate(x.ts)), cols.map((c) => E('td', { title: String(val(x, c)) }, String(val(x, c)))), E('td', {}, E('button', { class: 'ib d', onclick: () => del(x.rid), 'aria-label': 'حذف الرد' }, ic('trash')))))))), E('div', { style: 'height:16px' }), stats] : E('div', { class: 'empty' }, E('p', {}, 'لا توجد ردود بعد. شارك رابط الاستبيان بعد نشره.'))].flat(Infinity));
}

// ---------------- تشغيل ----------------
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && cur) { e.preventDefault(); if (dirty) save(); } });
async function boot() {
  const me = await api('me').catch(() => ({ ok: false }));
  const s = await api('site').catch(() => null); if (s && s.name) site = s;
  if (!me.ok) return showLogin();
  try { const r = await call('settingsGet'); site = r; } catch (e) { return; }
  showList();
}
boot();

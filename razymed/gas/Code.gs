/** الرازي ميد — واجهة بيانات (Google Apps Script)
 *  لا تُفتح للجمهور: موقع Cloudflare هو الذي يستدعيها بمفتاح سري (API_KEY). كل الطلبات بلا المفتاح تُرفض.
 *  النشر: Deploy ▸ New deployment ▸ Web app ▸ Execute as: Me ▸ Who has access: Anyone
 *  أول مرة: شغّل setup() ووافق على الصلاحيات، ثم انسخ GAS_URL و GAS_KEY من Execution log إلى متغيرات Cloudflare.
 */
const SHEET_ID_DEFAULT = '1ErBGij1xW7vYLkrh1uWg2k8Uebyj5DfdKARjQLi5FUY';
const TZ = 'Asia/Baghdad';
const FH = ['id', 'slug', 'status', 'title', 'created', 'updated', 'json'];
const RH = ['rid', 'formId', 'ts', 'json'];
const QTYPES = ['short', 'long', 'number', 'email', 'phone', 'date', 'time', 'choice', 'dropdown', 'multi', 'scale', 'title'];
const WITH_OPTS = ['choice', 'dropdown', 'multi'];
const P_ = () => PropertiesService.getScriptProperties();

// ---------- الدخول ----------
function doGet() { return out_({ ok: true, service: 'razymed', ready: !!P_().getProperty('API_KEY') }); }
function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, err: 'BAD_JSON' }); }
  const key = P_().getProperty('API_KEY'); if (!key || b.k !== key) return out_({ ok: false, err: 'AUTH' });
  const fn = OPS[b.op]; if (!fn) return out_({ ok: false, err: 'BAD_OP' });
  try { return out_(Object.assign({ ok: true }, fn(b))); } catch (x) { return out_({ ok: false, err: String(x && x.message || x).slice(0, 120) }); }
}
const out_ = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
function setup() {
  const p = P_(); if (!p.getProperty('API_KEY')) p.setProperty('API_KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  forms_(); resp_(); set_();
  Logger.log('GAS_KEY (ضعه في Cloudflare): ' + p.getProperty('API_KEY'));
  Logger.log('GAS_URL: ' + ScriptApp.getService().getUrl());
  Logger.log('Sheet: ' + ss_().getUrl());
}
function resetKey() { P_().deleteProperty('API_KEY'); setup(); }

// ---------- الجداول ----------
const ss_ = () => SpreadsheetApp.openById(P_().getProperty('SS') || SHEET_ID_DEFAULT);
function sheet_(name, head) {
  const ss = ss_(); let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@'); /* نص صريح: يمنع تحويل التاريخ/الأرقام تلقائياً */ sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); sh.setFrozenRows(1); if (name.indexOf('R-') === 0) sh.setRightToLeft(true); }
  return sh;
}
const forms_ = () => sheet_('RM_Forms', FH), resp_ = () => sheet_('RM_Responses', RH), set_ = () => sheet_('RM_Settings', ['key', 'value']);
const rows_ = (sh, n) => { const last = sh.getLastRow(); return last > 1 ? sh.getRange(2, 1, last - 1, n).getValues() : []; };
const now_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
const rid_ = (n) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
const parse_ = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

// ---------- الإعدادات (الاسم + الشعار) ----------
function getSet_(k) { const r = rows_(set_(), 2).find((x) => x[0] === k); return r ? String(r[1]) : ''; }
function putSet_(k, v) {
  const sh = set_(), last = sh.getLastRow(), vals = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [], i = vals.findIndex((x) => x[0] === k);
  if (i >= 0) sh.getRange(i + 2, 2).setValue(v); else sh.appendRow([k, v]);
}
function delSet_(prefix) { const sh = set_(); for (let r = sh.getLastRow(); r >= 2; r--) if (String(sh.getRange(r, 1).getValue()).indexOf(prefix) === 0) sh.deleteRow(r); }
function logo_() { const n = Number(getSet_('logo_n') || 0); let s = ''; for (let i = 0; i < n; i++) s += getSet_('logo_' + i); return s; }

// ---------- التحقق من التصميم ----------
function normQ_(q, seen) {
  if (!q || QTYPES.indexOf(q.type) < 0) return null;
  let id = String(q.id || '').replace(/[^\w-]/g, '').slice(0, 20); if (!id || seen[id]) id = 'q' + rid_(6); seen[id] = 1;
  const o = { id: id, type: q.type, label: String(q.label || '').trim().slice(0, 200) || (q.type === 'title' ? 'عنوان قسم' : 'سؤال'), help: String(q.help || '').trim().slice(0, 300), required: q.type !== 'title' && !!q.required };
  if (WITH_OPTS.indexOf(q.type) >= 0) { o.options = (Array.isArray(q.options) ? q.options : []).map((x) => String(x).trim().slice(0, 100)).filter(Boolean).slice(0, 50); if (!o.options.length) o.options = ['خيار 1']; }
  if (q.type === 'number') { if (isFinite(Number(q.min)) && q.min !== '' && q.min != null) o.min = Number(q.min); if (isFinite(Number(q.max)) && q.max !== '' && q.max != null) o.max = Number(q.max); }
  if (q.type === 'scale') o.options = [String(((q.options || [])[0]) || '').slice(0, 40), String(((q.options || [])[1]) || '').slice(0, 40)];
  return o;
}
function normForm_(f, old, others) {
  const seen = {}, qs = (Array.isArray(f.questions) ? f.questions : []).slice(0, 80).map((q) => normQ_(q, seen)).filter(Boolean);
  let slug = String(f.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  if (!slug) slug = old ? old.slug : '';
  if (slug && (slug.length < 3 || others.indexOf(slug) >= 0)) throw new Error('SLUG_TAKEN');
  if (!slug) { do { slug = rid_(7); } while (others.indexOf(slug) >= 0); }
  const uq = qs.find((q) => q.id === f.unique && ['short', 'email', 'phone', 'number'].indexOf(q.type) >= 0);
  return { id: old ? old.id : rid_(8), slug: slug, status: ['draft', 'open', 'closed'].indexOf(f.status) >= 0 ? f.status : 'draft', title: String(f.title || '').trim().slice(0, 150) || 'استبيان بلا عنوان', caption: String(f.caption || '').trim().slice(0, 400), success: String(f.success || '').trim().slice(0, 300) || 'تم استلام ردكم. شكراً لكم.', unique: uq ? uq.id : '', questions: qs };
}
const pub_ = (f) => ({ id: f.id, slug: f.slug, status: f.status, title: f.title, caption: f.caption, success: f.success, questions: f.questions });
function findForm_(by, v) {
  const rows = rows_(forms_(), 7); for (let i = 0; i < rows.length; i++) { if (String(rows[i][by === 'id' ? 0 : 1]) === v) { const f = parse_(rows[i][6]); if (f) return { f: f, row: i + 2 }; } } return null;
}

// ---------- التحقق من الإجابات ----------
const digits_ = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const oneLine_ = (v, n) => String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function check_(q, v) { // يرجع {v} أو {err}
  const empty = v == null || v === '' || (Array.isArray(v) && !v.length);
  if (empty) return q.required ? { err: 'req' } : { v: '' };
  switch (q.type) {
    case 'short': return { v: oneLine_(v, 200) };
    case 'long': return { v: String(v).replace(/\r/g, '').trim().slice(0, 3000) };
    case 'number': { const n = Number(digits_(v)); if (!isFinite(n)) return { err: 'number' }; if ((q.min != null && n < q.min) || (q.max != null && n > q.max)) return { err: 'range' }; return { v: n }; }
    case 'email': { const m = String(v).trim().toLowerCase().slice(0, 120); return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(m) ? { v: m } : { err: 'email' }; }
    case 'phone': { const p = digits_(v).replace(/[\s\-()]/g, '').replace(/^(\+?964|00964)/, '0'); if (/^07\d{9}$/.test(p) || /^\+?\d{8,15}$/.test(p) && p.indexOf('07') !== 0) return { v: p }; return { err: 'phone' }; }
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T00:00:00Z')) ? { v: v } : { err: 'date' };
    case 'time': return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? { v: v } : { err: 'time' };
    case 'choice': case 'dropdown': return q.options.indexOf(v) >= 0 ? { v: v } : { err: 'req' };
    case 'multi': { const l = (Array.isArray(v) ? v : []).filter((x) => q.options.indexOf(x) >= 0); return l.length ? { v: l } : (q.required ? { err: 'req' } : { v: '' }); }
    case 'scale': { const n = Number(v); return n >= 1 && n <= 5 && n % 1 === 0 ? { v: n } : { err: 'req' }; }
  }
  return { v: '' };
}

// ---------- العمليات ----------
const OPS = {
  site: () => ({ name: getSet_('name') || 'الرازي ميد', hasLogo: Number(getSet_('logo_n') || 0) > 0, ver: getSet_('logo_v') || '0' }),
  logo: () => ({ data: logo_() }),
  form: (b) => { const r = findForm_('slug', String(b.slug || '')); if (!r || r.f.status === 'draft') return { form: null }; return { form: pub_(r.f) }; },
  submit: (b) => {
    const r = findForm_('slug', String(b.slug || '')); if (!r) return { ok: false, err: 'NOT_FOUND' }; const f = r.f;
    if (f.status !== 'open') return { ok: false, err: 'CLOSED' };
    const A = b.a || {}, saved = {};
    for (const q of f.questions) { if (q.type === 'title') continue; const c = check_(q, A[q.id]); if (c.err) return { ok: false, err: c.err, q: q.id }; if (c.v !== '') saved[q.id] = { l: q.label, v: c.v }; }
    const json = JSON.stringify(saved); if (json.length > 40000) return { ok: false, err: 'TOO_BIG' };
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const sh = resp_();
      if (f.unique && saved[f.unique]) { const val = String(saved[f.unique].v).toLowerCase(); if (rows_(sh, 4).some((x) => x[1] === f.id && (() => { const o = parse_(x[3]); return o && o[f.unique] && String(o[f.unique].v).toLowerCase() === val; })())) return { ok: false, err: 'dup', q: f.unique }; }
      sh.appendRow([rid_(10), f.id, now_(), json]);
    } finally { lock.releaseLock(); }
    return { msg: f.success };
  },
  forms: () => {
    const cnt = {}; rows_(resp_(), 4).forEach((x) => { cnt[x[1]] = (cnt[x[1]] || 0) + 1; });
    return { forms: rows_(forms_(), 7).map((x) => ({ id: x[0], slug: x[1], status: x[2], title: x[3], updated: String(x[5]), count: cnt[x[0]] || 0 })).reverse() };
  },
  formGet: (b) => { const r = findForm_('id', String(b.id || '')); if (!r) throw new Error('NOT_FOUND'); return { form: r.f }; },
  formSave: (b) => {
    const f = b.form || {}, sh = forms_(), all = rows_(sh, 7), cur = f.id ? findForm_('id', String(f.id)) : null;
    const others = all.filter((x) => !cur || x[0] !== cur.f.id).map((x) => String(x[1]));
    const nf = normForm_(f, cur && cur.f, others), ts = now_();
    if (cur) { nf.created = cur.f.created; nf.updated = ts; sh.getRange(cur.row, 1, 1, 7).setValues([[nf.id, nf.slug, nf.status, nf.title, nf.created, ts, JSON.stringify(nf)]]); }
    else { nf.created = ts; nf.updated = ts; sh.appendRow([nf.id, nf.slug, nf.status, nf.title, ts, ts, JSON.stringify(nf)]); }
    return { form: nf };
  },
  formDelete: (b) => {
    const r = findForm_('id', String(b.id || '')); if (!r) return {}; forms_().deleteRow(r.row);
    const sh = resp_(), rows = rows_(sh, 4); for (let i = rows.length - 1; i >= 0; i--) if (rows[i][1] === r.f.id) sh.deleteRow(i + 2);
    return {};
  },
  results: (b) => {
    const id = String(b.id || ''), rows = rows_(resp_(), 4).filter((x) => x[1] === id).map((x) => ({ rid: x[0], ts: String(x[2]), a: parse_(x[3]) || {} }));
    return { rows: rows.reverse().slice(0, 5000) };
  },
  respDelete: (b) => { const sh = resp_(), rows = rows_(sh, 4), i = rows.findIndex((x) => x[0] === String(b.rid || '')); if (i >= 0) sh.deleteRow(i + 2); return {}; },
  mirror: (b) => {
    const r = findForm_('id', String(b.id || '')); if (!r) throw new Error('NOT_FOUND'); const f = r.f;
    const qs = f.questions.filter((q) => q.type !== 'title'), data = rows_(resp_(), 4).filter((x) => x[1] === f.id).map((x) => ({ ts: x[2], a: parse_(x[3]) || {} }));
    const extra = []; data.forEach((d) => Object.keys(d.a).forEach((k) => { if (!qs.some((q) => q.id === k) && !extra.some((e) => e.id === k)) extra.push({ id: k, l: d.a[k].l + ' (محذوف)' }); }));
    const cols = qs.map((q) => ({ id: q.id, l: q.label })).concat(extra), ss = ss_(), name = 'R-' + f.slug;
    let sh = ss.getSheetByName(name); if (sh) sh.clear(); else { sh = ss.insertSheet(name); sh.setRightToLeft(true); }
    const safe = (v) => { const s = Array.isArray(v) ? v.join('، ') : String(v == null ? '' : v); return /^[=+\-@]/.test(s) ? "'" + s : s; };
    const grid = [['التاريخ'].concat(cols.map((c) => c.l))].concat(data.map((d) => [d.ts].concat(cols.map((c) => d.a[c.id] ? safe(d.a[c.id].v) : ''))));
    sh.getRange(1, 1, grid.length, grid[0].length).setValues(grid); sh.getRange(1, 1, 1, grid[0].length).setFontWeight('bold'); sh.setFrozenRows(1);
    return { url: ss.getUrl() + '#gid=' + sh.getSheetId(), rows: data.length };
  },
  settingsGet: () => ({ name: getSet_('name') || 'الرازي ميد', hasLogo: Number(getSet_('logo_n') || 0) > 0, ver: getSet_('logo_v') || '0' }),
  settingsSave: (b) => {
    if (typeof b.name === 'string') putSet_('name', oneLine_(b.name, 60) || 'الرازي ميد');
    if (typeof b.logo === 'string') {
      delSet_('logo_'); putSet_('logo_v', String(Date.now()));
      if (b.logo === '') putSet_('logo_n', '0');
      else { if (b.logo.length > 170000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(b.logo)) throw new Error('BAD_LOGO'); const n = Math.ceil(b.logo.length / 40000); for (let i = 0; i < n; i++) putSet_('logo_' + i, b.logo.slice(i * 40000, (i + 1) * 40000)); putSet_('logo_n', String(n)); }
    }
    return OPS.settingsGet();
  }
};

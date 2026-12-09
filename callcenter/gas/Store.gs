/** CareDesk · مركز الاتصال — الأرشيف الدائم (Google Apps Script + Google Sheet)
 *  يحفظ: (1) نسخة من حجوزات كل مركز وأطبائه تُحدَّث تلقائياً من التطبيقات، فيبقى الكول سنتر يرى كل شيء حتى لو أُطفئ جهاز المركز؛
 *        (2) الحجوزات المنتظرة للتسليم (لا تضيع بعد 24 ساعة)؛ (3) جدول الموظفين (إيميل + رمز + اسم) يُدار من الشيت.
 *  لا يُفتح للجمهور: موقع Cloudflare يستدعيه بمفتاح سري (API_KEY) — أي طلب بدونه يُرفض.
 *  النشر: Deploy ▸ New deployment ▸ Web app ▸ Execute as: Me ▸ Who has access: Anyone
 *  أول مرة: شغّل setup() ووافق على الصلاحيات، وانسخ STORE_URL و STORE_KEY من Execution log إلى متغيرات Cloudflare.
 */
const SHEET_ID_DEFAULT = '1ErBGij1xW7vYLkrh1uWg2k8Uebyj5DfdKARjQLi5FUY'; // غيّره أو ضع الخاصية SS
const TZ = 'Asia/Baghdad';
const BH = ['key', 'center', 'date', 'doctor', 'status', 'updated', 'gone', 'json'];
const AH = ['email', 'password', 'name', 'active', 'note'];
const MH = ['key', 'value', 'updated'];
const KEEP_DAYS = 400, GONE_DAYS = 30, PENDING_GRACE_MS = 15 * 60000, MAX_ROWS = 3000;
const BOOKING_INDEX_KEY = 'CC_BOOKING_INDEX_V1';
const FIELDS = ['id', 'doctor_id', 'patient_name', 'phone', 'age', 'address', 'date', 'seq', 'status', 'wait_seconds', 'added_by', 'missing', 'kind', 'time', 'pending'];
const P_ = () => PropertiesService.getScriptProperties();
const ss_ = () => SpreadsheetApp.openById(P_().getProperty('SS') || SHEET_ID_DEFAULT);

function doGet() { return out_({ ok: true, service: 'cc-store', ready: !!P_().getProperty('API_KEY') }); }
function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, err: 'BAD_JSON' }); }
  const key = P_().getProperty('API_KEY'); if (!key || b.k !== key) return out_({ ok: false, err: 'AUTH' });
  const fn = OPS[b.op]; if (!fn) return out_({ ok: false, err: 'BAD_OP' });
  try { return out_(Object.assign({ ok: true }, fn(b))); } catch (x) { return out_({ ok: false, err: String(x && x.message || x).slice(0, 120) }); }
}
const out_ = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
function setup() {
  const p = P_(); if (!p.getProperty('API_KEY')) p.setProperty('API_KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  bk_(); ag_(); mt_();
  Logger.log('STORE_KEY (سري — ضعه في Cloudflare): ' + p.getProperty('API_KEY'));
  Logger.log('STORE_URL: ' + ScriptApp.getService().getUrl());
  Logger.log('أضف الموظفين في ورقة CC_Agents (الأعمدة: email | password | name | active). active فارغ أو 1 = مفعّل، 0 = موقوف.');
  Logger.log('Sheet: ' + ss_().getUrl());
}
function resetKey() { P_().deleteProperty('API_KEY'); setup(); }
function installHousekeeping() { ScriptApp.newTrigger('housekeeping').timeBased().everyDays(1).atHour(3).create(); } // اختياري: تنظيف يومي

// ---------- الجداول (كلها نص صريح كي لا يحوّل Sheets التواريخ/الأرقام) ----------
function sheet_(name, head) {
  const ss = ss_(); let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@'); sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
const bk_ = () => sheet_('CC_Bookings', BH), ag_ = () => sheet_('CC_Agents', AH), mt_ = () => sheet_('CC_Meta', MH);
const all_ = (sh, n) => { const last = sh.getLastRow(); return last > 1 ? sh.getRange(2, 1, last - 1, n).getValues() : []; };
const now_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
const ms_ = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(String(s)); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; };
const center_ = (c) => { c = String(c || ''); if (!/^[a-z0-9_-]{2,30}$/.test(c)) throw new Error('BAD_CENTER'); return c; };
const day_ = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? String(d) : '';
function clean_(r) { const o = {}; FIELDS.forEach((f) => { if (r[f] !== undefined) o[f] = r[f]; }); o.missing = Array.isArray(o.missing) ? o.missing.slice(0, 10) : []; ['patient_name', 'address', 'added_by'].forEach((f) => { if (o[f] != null) o[f] = String(o[f]).slice(0, 200); }); return o; }
const norm_ = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();

const OPS = {
  info: () => ({ agents: all_(ag_(), 5).filter((r) => r[0]).length, bookings: Math.max(0, bk_().getLastRow() - 1) }),

  // ---- الموظفون ----
  login: (b) => {
    const rows = all_(ag_(), 5).filter((r) => String(r[0]).trim() && !/^(0|no|false|off)$/i.test(String(r[3]).trim()));
    if (!rows.length) throw new Error('NO_AGENTS'); // الورقة فارغة: Cloudflare يرجع لمتغير AGENTS
    const em = String(b.email || '').trim().toLowerCase(), pw = String(b.password || ''), r = rows.find((x) => String(x[0]).trim().toLowerCase() === em);
    if (!r || !pw || !pwOk_(String(r[1]).trim(), pw)) throw new Error('BAD');
    return { email: em, name: String(r[2]).trim() || em.split('@')[0] };
  },
  agents: () => ({ list: all_(ag_(), 5).filter((r) => String(r[0]).trim() && !/^(0|no|false|off)$/i.test(String(r[3]).trim())).map((r) => String(r[0]).trim().toLowerCase()) }),

  // ---- الأطباء (نسخة آخر اتصال) ----
  doctorsPut: (b) => { const c = center_(b.center), list = (Array.isArray(b.list) ? b.list : []).slice(0, 80); setMeta_('doctors:' + c, JSON.stringify(list)); return {}; },
  doctorsGet: (b) => { const c = center_(b.center), m = getMeta_('doctors:' + c); return m ? { list: JSON.parse(m.value), at: m.updated } : { list: null }; },

  // ---- الحجوزات ----
  markDelivered: (b) => {
    const c = center_(b.center), ids = new Set((Array.isArray(b.ids) ? b.ids : []).map(String)); if (!ids.size || ids.size > 500) return { marked: 0 };
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { const sh = bk_(), rows = all_(sh, 8); let marked = 0; rows.forEach((r, i) => { if (r[1] !== c || r[6] === '1' || !String(r[0]).startsWith(c + '|q:')) return; const id = String(r[0]).slice((c + '|q:').length); if (ids.has(id)) { r[6] = '1'; r[5] = now_(); sh.getRange(i + 2, 1, 1, 8).setValues([r]); marked++; } }); return { marked }; } finally { lock.releaseLock(); }
  },
  // rows: قائمة المركز الكاملة للمدى from..to (تُعتبر الحقيقة: ما اختفى منها يُوسَم gone). مع pending:true تُحفظ كحجز منتظر بدون مدى.
  put: (b) => {
    const c = center_(b.center), rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, MAX_ROWS), from = day_(b.from), to = day_(b.to), ts = now_(), tms = Date.now();
    const lock = LockService.getScriptLock(); lock.waitLock(25000);
    try {
      const sh = bk_(), data = all_(sh, 8); let idx = {}; const props = P_(); let index = parse_(props.getProperty(BOOKING_INDEX_KEY)) || {};
      if (!index || index.version !== 1 || !index.keys || Object.keys(index.keys).length !== data.length) { index = { version: 1, keys: {} }; data.forEach((r, i) => { if (r[0]) index.keys[r[0]] = i; }); }
      for (const [k, i] of Object.entries(index.keys)) if (i >= 0 && i < data.length && data[i][0] === k) idx[k] = i; else delete index.keys[k];
      if (Object.keys(idx).length !== data.filter((r) => r[0]).length) { idx = {}; index = { version: 1, keys: {} }; data.forEach((r, i) => { if (r[0]) { idx[r[0]] = i; index.keys[r[0]] = i; } }); }
      const seen = {}, changed = [], add = []; let nAdd = 0, nUpd = 0, nGone = 0;
      for (const raw of rows) {
        if (!raw || raw.id == null) continue; const r = clean_(raw), d = day_(r.date); if (!d) continue;
        const pend = !!r.pending, key = c + '|' + (pend ? 'q:' : '') + r.id, js = JSON.stringify(r); seen[key] = 1;
        const row = [key, c, d, String(r.doctor_id || ''), String(r.status || ''), ts, '', js];
        if (key in idx) { const o = data[idx[key]]; if (o[7] !== js || o[6] === '1') { row[6] = ''; data[idx[key]] = row; changed.push(idx[key]); nUpd++; } } else { add.push(row); index.keys[key] = data.length + add.length - 1; nAdd++; }
      }
      if (from && to && !rows.some((r) => r && r.pending)) {
        const real = rows.filter((r) => r && !r.pending).map((r) => [norm_(r.patient_name), norm_(r.phone), String(r.date), String(r.doctor_id || '')].join('|'));
        data.forEach((o, i) => {
          if (o[1] !== c || o[6] === '1' || o[2] < from || o[2] > to || seen[o[0]]) return; const isQ = o[0].indexOf('|q:') > 0;
          if (isQ) { const q = parse_(o[7]) || {}, k = [norm_(q.patient_name), norm_(q.phone), String(q.date), String(q.doctor_id || '')].join('|'); if (real.indexOf(k) < 0 && tms - ms_(o[5]) < PENDING_GRACE_MS) return; } // المنتظر يبقى 15 دقيقة ما لم يظهر بصفته حجزاً حقيقياً
          o[6] = '1'; o[5] = ts; changed.push(i); nGone++;
        });
      }
      if (changed.length > 25) sh.getRange(2, 1, data.length, 8).setValues(data); else changed.forEach((i) => sh.getRange(i + 2, 1, 1, 8).setValues([data[i]]));
      if (add.length) sh.getRange(data.length + 2, 1, add.length, 8).setValues(add);
      props.setProperty(BOOKING_INDEX_KEY, JSON.stringify(index));
      return { added: nAdd, updated: nUpd, gone: nGone };
    } finally { lock.releaseLock(); }
  },
  get: (b) => {
    const c = center_(b.center), d = day_(b.date), from = d || day_(b.from), to = d || day_(b.to), sh = bk_(), data = all_(sh, 8), props = P_(); let index = parse_(props.getProperty(BOOKING_INDEX_KEY)) || {};
    if (!index || index.version !== 1 || !index.keys || Object.keys(index.keys).length !== data.length) { index = { version: 1, keys: {} }; data.forEach((r, i) => { if (r[0]) index.keys[r[0]] = i; }); props.setProperty(BOOKING_INDEX_KEY, JSON.stringify(index)); }
    const candidates = new Set(); for (const [key, pos] of Object.entries(index.keys)) { const r = data[pos]; if (r && r[0] === key && r[1] === c && r[6] !== '1' && (!from || r[2] >= from) && (!to || r[2] <= to)) candidates.add(pos); }
    const out = [...candidates].sort((a, b2) => a - b2).map((i) => data[i]).map((r) => { const o = parse_(r[7]) || {}; if (r[0].indexOf('|q:') > 0) { o.pending = true; o.status = 'pending'; } return o; });
    out.sort((a, b2) => String(a.date).localeCompare(String(b2.date)) || (Number(a.doctor_id) || 0) - (Number(b2.doctor_id) || 0) || (a.seq == null ? 1e9 : a.seq) - (b2.seq == null ? 1e9 : b2.seq));
    return { rows: out };
  }
};

function pwOk_(stored, given) { // نص صريح، أو sha256:<hex> إن أردت إخفاء الرمز في الشيت
  if (stored.indexOf('sha256:') === 0) { const h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, given, Utilities.Charset.UTF_8).map((x) => ('0' + (x & 255).toString(16)).slice(-2)).join(''); return h === stored.slice(7).toLowerCase(); }
  return stored === given;
}
const parse_ = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
function getMeta_(k) { const r = all_(mt_(), 3).find((x) => x[0] === k); return r ? { value: String(r[1]), updated: String(r[2]) } : null; }
function setMeta_(k, v) { const sh = mt_(), rows = all_(sh, 3), i = rows.findIndex((x) => x[0] === k); if (i >= 0) sh.getRange(i + 2, 1, 1, 3).setValues([[k, v, now_()]]); else sh.appendRow([k, v, now_()]); }

function housekeeping() { // يحذف المحذوف منذ >30 يوماً والحجوزات الأقدم من 400 يوم
  const sh = bk_(), data = all_(sh, 8), cut = Utilities.formatDate(new Date(Date.now() - KEEP_DAYS * 864e5), TZ, 'yyyy-MM-dd'), gcut = Date.now() - GONE_DAYS * 864e5;
  const keep = data.filter((r) => !(r[2] < cut || (r[6] === '1' && ms_(r[5]) < gcut)));
  if (keep.length === data.length) return; sh.getRange(2, 1, Math.max(1, data.length), 8).clearContent(); if (keep.length) sh.getRange(2, 1, keep.length, 8).setValues(keep);
}

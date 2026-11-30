/**
 * CareDesk licensing & accounts dashboard — Google Apps Script (V8).
 * One-time setup (run from the editor, in this order):
 *   1) setup()                      creates the spreadsheet + sheets (re-run after every update: adds ErrorReports + Notices)
 *   2) setSecret('LICENSE_PRIVATE_KEY', '<paste secrets/license-private.pem>')
 *   3) setAdminPassword('<your strong password>')
 *   4) Deploy > New deployment > Web app (execute as: me, access: anyone). Put the /exec URL in the app's config.
 * Admin page:  <exec-url>?page=admin   (password + e-mail code to the owner's Gmail)
 */
const TRIAL_DAYS = 14, DAY = 86400000, APP_VERSION_KEY = 'LATEST';
const SITE = 'https://github.com/hassanalbadran/caredesk';
const SCHEMA = {
  Accounts: ['id', 'username', 'email', 'phone', 'passHash', 'salt', 'promo', 'status', 'emailVerified', 'seatsPc', 'seatsAndroid', 'createdAt', 'lastLoginAt', 'lang', 'notes', 'tempPass', 'avatar', 'center'],
  SubAccounts: ['subId', 'accountId', 'passHash', 'salt', 'role', 'perms', 'active', 'tempPass', 'createdAt'],
  Devices: ['id', 'accountId', 'fp', 'parts', 'platform', 'name', 'firstSeen', 'lastSeen', 'role', 'active'],
  Licenses: ['id', 'accountId', 'plan', 'startAt', 'expAt', 'source', 'codeId', 'createdAt', 'active', 'warned', 'tier'],
  Codes: ['code', 'plan', 'days', 'seatsPc', 'seatsAndroid', 'note', 'createdAt', 'usedBy', 'usedAt', 'tier'],
  TrialRegistry: ['id', 'fp', 'parts', 'accountId', 'startedAt'],
  Newsletters: ['id', 'subject', 'body', 'kind', 'createdAt', 'sentAt', 'sentCount'],
  BackupRequests: ['id', 'accountId', 'requestedAt', 'status', 'approvedAt'],
  ErrorReports: ['id', 'code', 'name', 'desc', 'solved', 'account', 'version', 'count', 'firstAt', 'lastAt', 'handled'],
  Notices: ['id', 'title', 'body', 'kind', 'createdAt', 'active'],
  Log: ['ts', 'actor', 'action', 'detail']
};
// Error-code catalog (mirrors src/core/diagnose.js CATALOG; keep ids stable). E1xx = data, E8xx = tamper, E9xx = runtime.
const ERROR_CATALOG = [{"code":"E101","name":"DB_INTEGRITY_FAILED","sev":"critical","auto":false,"ar":"قاعدة البيانات تالفة جزئياً","en":"Database file is damaged","steps_ar":["أغلق التطبيق وانسخ ملف قاعدة البيانات احتياطياً.","من الإعدادات ← الحساب والنسخ الاحتياطي استعد آخر نسخة سليمة.","إن تكرر الخطأ اطلب من المطوّر فحص الملف."],"steps_en":["Close the app and copy the database file.","Restore the last good backup from Settings > Account & backup.","If it repeats, send the file to the developer."]},{"code":"E102","name":"ORPHAN_BOOKING","sev":"medium","auto":true,"ar":"جلسات بلا مريض","en":"Sessions without a patient","steps_ar":["يُلغى الحجز اليتيم تلقائياً دون حذف بياناته."],"steps_en":["Orphan sessions are cancelled automatically, nothing is deleted."]},{"code":"E103","name":"STALE_IN_SESSION","sev":"low","auto":true,"ar":"جلسة عالقة «داخل الجلسة» من يوم سابق","en":"Session stuck in progress from a past day","steps_ar":["تُعتبر منتهية وتُسجَّل حضوراً."],"steps_en":["Marked as finished/attended."]},{"code":"E104","name":"DEVICE_DOUBLE_RUNNING","sev":"medium","auto":true,"ar":"مريضان داخل الجلسة على نفس الجهاز","en":"Two patients in session on one device","steps_ar":["تُنهى الجلسة الأقدم تلقائياً."],"steps_en":["The older session is finished automatically."]},{"code":"E105","name":"BAD_TIME_RANGE","sev":"low","auto":true,"ar":"وقت نهاية الجلسة غير صالح","en":"Invalid session end time","steps_ar":["يُعاد حساب النهاية من مدة نوع الجلسة."],"steps_en":["End time is recalculated from the session type duration."]},{"code":"E106","name":"DEVICE_OVERLAP","sev":"medium","auto":false,"ar":"تعارض: جلستان تتداخلان على نفس الجهاز","en":"Two sessions overlap on one device","steps_ar":["افتح الكالندر وحرّك إحدى الجلستين بالسحب إلى ساعة أخرى.","أو استعمل زر «أصلح الباقي تلقائياً»."],"steps_en":["Open Home and drag one of the sessions to another hour.","Or use \"Fix the rest automatically\"."]},{"code":"E107","name":"MISSING_BARCODE","sev":"low","auto":true,"ar":"مريض بلا رقم/باركود","en":"Patient without code","steps_ar":["يُولَّد رقم جديد تلقائياً."],"steps_en":["A new code is generated."]},{"code":"E108","name":"BAD_SETTINGS","sev":"medium","auto":true,"ar":"إعداد غير صالح","en":"Invalid setting value","steps_ar":["يُرجَع الإعداد التالف فقط إلى قيمته الافتراضية."],"steps_en":["Only the broken setting is reset to default."]},{"code":"E109","name":"DANGLING_TAG","sev":"low","auto":true,"ar":"وسم محذوف ما زال مرتبطاً بمريض","en":"Deleted tag still linked","steps_ar":["يُحذف الارتباط فقط."],"steps_en":["Only the link is removed."]},{"code":"E110","name":"DANGLING_DEVICE","sev":"low","auto":true,"ar":"جلسة مرتبطة بجهاز محذوف","en":"Session linked to a deleted device","steps_ar":["يُفصل الجهاز عن الجلسة وتبقى الجلسة."],"steps_en":["The device is unlinked; the session stays."]},{"code":"E113","name":"BAD_TIMER","sev":"low","auto":true,"ar":"مؤقت بقيمة غير صالحة","en":"Timer has an invalid value","steps_ar":["يُصفَّر المؤقت."],"steps_en":["The timer is reset."]},{"code":"E114","name":"BAD_PRICE","sev":"low","auto":true,"ar":"سعر غير صالح","en":"Invalid price","steps_ar":["يُفرَّغ السعر ويُملأ من سعر النوع."],"steps_en":["Price is cleared and refilled from the session type."]},{"code":"E115","name":"NOTIFICATION_BLOAT","sev":"low","auto":true,"ar":"إشعارات قديمة كثيرة","en":"Too many old notifications","steps_ar":["تُحذف الإشعارات المنتهية الأقدم من 30 يوماً فقط."],"steps_en":["Only resolved notifications older than 30 days are pruned."]},{"code":"E801","name":"TAMPER_FILES","sev":"critical","auto":false,"ar":"ملفات التطبيق عُدِّلت","en":"Application files were modified","steps_ar":["أعد تثبيت التطبيق من المصدر الرسمي.","بياناتك لا تتأثر بإعادة التثبيت."],"steps_en":["Reinstall the app from the official source.","Your data is not affected by reinstalling."]},{"code":"E802","name":"DEVTOOLS_BYPASS","sev":"high","auto":false,"ar":"محاولة فتح أدوات المطوّر دون إذن","en":"Unauthorised developer-tools attempt","steps_ar":["أُغلقت الأدوات تلقائياً وسُجّلت المحاولة."],"steps_en":["Tools were closed and the attempt logged."]},{"code":"E803","name":"PERMISSION_BYPASS","sev":"high","auto":false,"ar":"محاولة تنفيذ إجراء بلا صلاحية","en":"Action attempted without permission","steps_ar":["رُفض الإجراء وسُجّلت المحاولة في سجل النشاط.","راجع سجل النشاط لمعرفة الحساب."],"steps_en":["The action was refused and logged in the activity log.","Check the activity log for the account."]},{"code":"E901","name":"UI_EXCEPTION","sev":"medium","auto":false,"ar":"خطأ غير متوقع في الواجهة","en":"Unexpected interface error","steps_ar":["اضغط «فحص وإصلاح» أو Ctrl+Shift+D.","إن تكرر أعد تشغيل التطبيق."],"steps_en":["Press \"Scan & repair\" or Ctrl+Shift+D.","If it repeats, restart the app."]},{"code":"E902","name":"UNHANDLED_PROMISE","sev":"medium","auto":false,"ar":"عملية فشلت دون معالجة","en":"Unhandled failed operation","steps_ar":["اضغط «فحص وإصلاح»."],"steps_en":["Press \"Scan & repair\"."]},{"code":"E903","name":"CALL_FAILED","sev":"medium","auto":false,"ar":"فشل استدعاء داخلي","en":"Internal call failed","steps_ar":["اضغط «فحص وإصلاح» ثم أعد المحاولة."],"steps_en":["Press \"Scan & repair\" and retry."]},{"code":"E904","name":"UPDATE_FAILED","sev":"low","auto":false,"ar":"فشل تنزيل التحديث","en":"Update download failed","steps_ar":["تحقق من الإنترنت وأعد المحاولة من الإعدادات ← حول."],"steps_en":["Check the internet and retry from Settings > About."]}];
const TEXT_COLS = ['id', 'username', 'email', 'phone', 'code', 'subId', 'accountId', 'fp'];

/* ---------- storage helpers ---------- */
const P = (k) => PropertiesService.getScriptProperties().getProperty(k);
function setSecret(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function ss_() { return SpreadsheetApp.openById(P('SS_ID')); }
function setup() {
  let id = P('SS_ID'); const book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('CareDesk Dashboard Data');
  if (!id) setSecret('SS_ID', book.getId());
  if (!P('SESSION_SECRET')) setSecret('SESSION_SECRET', Utilities.getUuid() + Utilities.getUuid());
  Object.keys(SCHEMA).forEach((n) => {
    let s = book.getSheetByName(n) || book.insertSheet(n); const h = SCHEMA[n];
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold'); s.setFrozenRows(1);
    h.forEach((c, i) => { if (TEXT_COLS.indexOf(c) >= 0) s.getRange(2, i + 1, 5000, 1).setNumberFormat('@'); });
  });
  const dflt = book.getSheetByName('Sheet1'); if (dflt && book.getSheets().length > 1) book.deleteSheet(dflt);
  Logger.log('Spreadsheet: ' + book.getUrl());
}
function setAdminPassword(pw) { const salt = Utilities.getUuid(); setSecret('ADMIN_SALT', salt); setSecret('ADMIN_HASH', hashPw_(pw, salt)); }
function all_(n) { const v = ss_().getSheetByName(n).getDataRange().getValues(); const h = v[0]; return v.slice(1).map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => { o[k] = r[j]; }); return o; }).filter((o) => String(o[h[0]]) !== ''); }
function add_(n, o) { ss_().getSheetByName(n).appendRow(SCHEMA[n].map((k) => (o[k] === undefined ? '' : o[k]))); return o; }
function upd_(n, row, patch) { const s = ss_().getSheetByName(n), h = SCHEMA[n]; Object.keys(patch).forEach((k) => { const c = h.indexOf(k); if (c >= 0) s.getRange(row, c + 1).setValue(patch[k]); }); }
function delRow_(n, row) { ss_().getSheetByName(n).deleteRow(row); }
function log_(actor, action, detail) { try { add_('Log', { ts: Date.now(), actor: actor, action: action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail || '') }); } catch (e) { /* never block */ } }
const uid = () => Utilities.getUuid().replace(/-/g, '').slice(0, 10);
const J = (s, d) => { try { return s === '' || s == null ? d : JSON.parse(s); } catch (e) { return d; } };

/* ---------- crypto ---------- */
const hex = (b) => b.map((x) => ((x < 0 ? x + 256 : x)).toString(16).padStart(2, '0')).join('');
function hashPw_(pw, salt) { let h = salt + '|' + pw; for (let i = 0; i < 400; i++) h = hex(Utilities.computeHmacSha256Signature(h, salt)); return h; }
const b64u = (s) => Utilities.base64EncodeWebSafe(s, Utilities.Charset.UTF_8).replace(/=+$/, '');
function signLic_(payload) {
  const p = b64u(JSON.stringify(payload));
  const sig = Utilities.base64Encode(Utilities.computeRsaSha256Signature(p, P('LICENSE_PRIVATE_KEY')));
  return p + '.' + sig;
}
function hmacTok_(obj, ttlMs) { const body = b64u(JSON.stringify(Object.assign({ exp: Date.now() + ttlMs }, obj))); return body + '.' + hex(Utilities.computeHmacSha256Signature(body, P('SESSION_SECRET'))); }
// CareDesk Link tokens: signed with LINK_SECRET (set the SAME value as a secret on the hub). k = dev (desktop) | own (clinic phone) | adm (developer phone)
function linkTok_(obj, ttlMs) { const body = b64u(JSON.stringify(Object.assign({ exp: Date.now() + ttlMs }, obj))); return body + '.' + hex(Utilities.computeHmacSha256Signature(body, P('LINK_SECRET'))); }
function readTok_(t) {
  try { const parts = String(t).split('.'); if (parts[1] !== hex(Utilities.computeHmacSha256Signature(parts[0], P('SESSION_SECRET')))) return null;
    const o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0] + '==')).getDataAsString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}
function rand6_() { return String(Math.floor(100000 + Math.random() * 900000)); }
function tempPw_() { const c = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 10; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }

/* ---------- mail ---------- */
function mailHtml_(o) {
  const rtl = (o.lang || 'ar') === 'ar'; const dir = rtl ? 'rtl' : 'ltr';
  const foot = o.kind === 'promo'
    ? (rtl ? 'تصلك هذه الرسالة لأنك وافقت على تلقي الرسائل الإعلانية. ' : 'You receive this because you opted in to promotional messages. ') + '<a href="' + o.unsub + '" style="color:#235347">' + (rtl ? 'إلغاء الاشتراك' : 'Unsubscribe') + '</a>'
    : (rtl ? 'هذه رسالة خدمة ضرورية لحسابك ولا يمكن إلغاء استقبالها إلا بحذف الحساب بالكامل.' : 'This is a service message required for your account and cannot be unsubscribed from except by deleting the account.');
  return '<div dir="' + dir + '" style="background:#eef6f0;padding:24px;font-family:Segoe UI,Tahoma,Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 18px rgba(5,31,32,.12)">' +
    '<div style="background:#0b2b26;color:#daf1de;padding:18px 24px;font-size:20px;font-weight:700">CareDesk</div>' +
    '<div style="padding:24px;color:#0b2b26;line-height:1.8;font-size:15px"><h2 style="margin:0 0 12px;color:#163832">' + o.title + '</h2>' + o.body + '</div>' +
    '<div style="padding:16px 24px;background:#f4faf6;color:#51685f;font-size:12px;line-height:1.7">' + foot + '<br><a href="' + SITE + '" style="color:#235347">' + SITE + '</a></div></div></div>';
}
function sendMail_(to, subject, o) { MailApp.sendEmail({ to: to, subject: subject, htmlBody: mailHtml_(o), name: 'CareDesk' }); }
function unsubUrl_(acc) { return ScriptApp.getService().getUrl() + '?a=unsub&t=' + encodeURIComponent(hmacTok_({ u: acc.id }, 3650 * DAY)); }

/* ---------- core model ---------- */
const strong = (parts) => ['uuid', 'board', 'bios'].map((k) => (parts || {})[k]).filter(Boolean);
function registryFind_(fp, parts) { const s = strong(parts); return all_('TrialRegistry').filter((r) => r.fp === fp || strong(J(r.parts, {})).some((x) => s.indexOf(x) >= 0))[0] || null; }
function deviceFind_(fp, parts) { const s = strong(parts); return all_('Devices').filter((d) => String(d.active) !== '0' && (d.fp === fp || strong(J(d.parts, {})).some((x) => s.indexOf(x) >= 0)))[0] || null; }
function bestLicense_(accountId) { return all_('Licenses').filter((l) => l.accountId === accountId && String(l.active) !== '0' && (l.expAt === '' || Number(l.expAt) > Date.now())).sort((a, b) => (a.expAt === '' ? 1e18 : Number(a.expAt)) - (b.expAt === '' ? 1e18 : Number(b.expAt))).pop() || null; }
function issueToken_(acc, lic, fp) {
  const exp = lic.expAt === '' ? null : Number(lic.expAt);
  return signLic_({ v: 1, acct: acc ? acc.id : null, fp: fp, plan: lic.plan, tier: lic.plan === 'trial' ? 'trial' : (lic.tier === 'max' ? 'max' : 'pro'), iat: Date.now(), exp: exp, seats: { pc: acc ? Number(acc.seatsPc) : 1, android: acc ? Number(acc.seatsAndroid) : 0 } });
}
function planDays_(plan, days) { return plan === 'monthly' ? 30 : plan === 'yearly' ? 365 : plan === 'lifetime' ? null : plan === 'trial' ? TRIAL_DAYS : Number(days || 30); }
function grant_(accountId, plan, days, source, codeId, tier) {
  const d = planDays_(plan, days); const now = Date.now();
  const cur = bestLicense_(accountId); const base = cur && cur.expAt !== '' && plan !== 'trial' ? Math.max(now, Number(cur.expAt)) : now; // renewals stack
  const lic = { id: uid(), accountId: accountId, plan: plan, startAt: now, expAt: d === null ? '' : base + d * DAY, source: source, codeId: codeId || '', createdAt: now, active: 1, warned: '', tier: plan === 'trial' ? 'trial' : (tier === 'max' ? 'max' : 'pro') };
  add_('Licenses', lic);
  const acc = accountBy_(accountId); if (acc && lic.tier === 'max') { if (Number(acc.seatsPc) < 2) upd_('Accounts', acc._row, { seatsPc: 2 }); if (Number(acc.seatsAndroid) < 1) upd_('Accounts', acc._row, { seatsAndroid: 1 }); }
  return lic;
}
function finishLogin_(acc, sub, r) {
  const plat = r.platform === 'android' ? 'android' : 'pc';
  if (acc.status === 'banned') return { ok: false, code: 'BANNED' };
  if (!seatCheck_(acc, r.fp, r.parts, plat)) return { ok: false, code: 'DEVICE_LIMIT' };
  try { touchDevice_(acc, r.fp, r.parts, r.deviceName, plat, sub ? 'sub' : 'owner'); upd_('Accounts', acc._row, { lastLoginAt: Date.now() }); } catch (e) { log_('server', 'login-bookkeeping', String(e && e.message)); } // bookkeeping must never block a correct login
  let lic = null; try { lic = bestLicense_(acc.id); } catch (e) { log_('server', 'login-license', String(e && e.message)); }
  return { ok: true, serverTime: Date.now(), account: publicAcc(acc), sub: sub ? { id: sub.subId, role: sub.role, perms: J(sub.perms, []), tempPass: String(sub.tempPass) === 'true' } : null,
    session: hmacTok_({ a: acc.id, s: sub ? sub.subId : '' }, 90 * DAY), token: lic ? safeToken_(acc, lic, r.fp) : null, hasLicense: !!lic };
}
// open edition: a missing/invalid licence signing key must not stop anybody from logging in
function safeToken_(acc, lic, fp) { try { return issueToken_(acc, lic, fp); } catch (e) { log_('server', 'login-token', String(e && e.message)); return null; } }
function accountBy_(id) { const k = String(id || '').trim().toLowerCase(); return all_('Accounts').filter((a) => String(a.id) === id || String(a.username).toLowerCase() === k || String(a.email).toLowerCase() === k)[0] || null; }
function seatCheck_(acc, fp, parts, plat) {
  plat = plat === 'android' ? 'android' : 'pc';
  const mine = all_('Devices').filter((d) => d.accountId === acc.id && String(d.active) !== '0' && d.platform === plat);
  const s = strong(parts); if (mine.some((d) => d.fp === fp || strong(J(d.parts, {})).some((x) => s.indexOf(x) >= 0))) return true;
  return mine.length < Number(plat === 'android' ? acc.seatsAndroid : acc.seatsPc);
}
function touchDevice_(acc, fp, parts, name, platform, role) {
  const ex = deviceFind_(fp, parts); const now = Date.now();
  if (ex) { upd_('Devices', ex._row, { lastSeen: now, accountId: acc ? acc.id : ex.accountId, name: name || ex.name }); return ex; }
  return add_('Devices', { id: uid(), accountId: acc ? acc.id : '', fp: fp, parts: JSON.stringify(parts || {}), platform: platform || 'pc', name: name || '', firstSeen: now, lastSeen: now, role: role || 'owner', active: 1 });
}
const publicAcc = (a) => ({ id: a.id, username: a.username, email: a.email, phone: String(a.phone), emailVerified: String(a.emailVerified) === 'true' || a.emailVerified === true, promo: String(a.promo) === 'true' || a.promo === true, tempPass: String(a.tempPass) === 'true' || a.tempPass === true, avatar: a.avatar || '' });

/* ---------- public API (called by the desktop app) ---------- */
const API = {
  // The desktop app / clinic phone asks for a hub token. It only works for a signed-in account that the developer has assigned to a centre.
  linkToken(r) {
    if (!P('LINK_SECRET')) return { ok: false, code: 'LINK_OFF' };
    const s = readTok_(r.session); const a = s && accountBy_(s.a); if (!a || a.status === 'banned') return { ok: false, code: 'AUTH' };
    const c = String(a.center || '').toLowerCase(); if (!/^[a-z0-9_-]{2,30}$/.test(c)) return { ok: false, code: 'NO_CENTER' };
    if (!bestLicense_(a.id)) return { ok: false, code: 'EXPIRED' };
    return { ok: true, center: c, token: linkTok_({ k: r.kind === 'own' ? 'own' : 'dev', c: c, a: a.id }, 14 * DAY) };
  },
  ping() { return { ok: true, serverTime: Date.now() }; },
  latest() { return Object.assign({ ok: true }, J(P(APP_VERSION_KEY), { version: '0.1.0-beta.1', url: '', notes: '' })); },

  // ---- error reports from the app (code + plain description only; never patient data). Deduplicated per code+account+version+day.
  report(r) {
    const code = String(r.code || '').slice(0, 8); if (!/^E\d{3}$/.test(code)) return { ok: false, code: 'BAD_REPORT' };
    const cache = CacheService.getScriptCache(); const day = new Date().toISOString().slice(0, 10); const n = Number(cache.get('rq:' + day) || 0); if (n > 400) return { ok: true }; cache.put('rq:' + day, String(n + 1), 86400);
    const cat = ERROR_CATALOG.filter((c) => c.code === code)[0]; const acct = String(r.account || '').slice(0, 60); const ver = String(r.version || '').slice(0, 30);
    const key = code + '|' + acct + '|' + ver + '|' + day; const ex = all_('ErrorReports').filter((e) => e.key === key || (e.code === code && String(e.account) === acct && String(e.version) === ver && new Date(Number(e.lastAt)).toISOString().slice(0, 10) === day))[0];
    if (ex) { upd_('ErrorReports', ex._row, { count: Number(ex.count || 1) + Number(r.count || 1), lastAt: Date.now(), solved: !!r.solved || ex.solved === true || ex.solved === 'true' }); return { ok: true }; }
    add_('ErrorReports', { id: uid(), code: code, name: cat ? cat.name : String(r.name || ''), desc: String(r.desc || '').slice(0, 300), solved: !!r.solved, account: acct, version: ver, count: Number(r.count || 1), firstAt: Date.now(), lastAt: Date.now(), handled: '' });
    if (/^E8/.test(code)) { try { MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: '⚠ CareDesk tamper alert ' + code + ' — ' + acct, htmlBody: '<p dir="rtl">رُصدت محاولة عبث: <b>' + code + '</b> ' + (cat ? cat.ar : '') + '<br>الحساب: ' + acct + '<br>الإصدار: ' + ver + '<br>' + String(r.desc || '').slice(0, 200).replace(/</g, '&lt;') + '</p>', name: 'CareDesk' }); } catch (x) { /* mail quota */ } }
    return { ok: true };
  },
  // ---- developer notices shown inside the app (bell) — no browser involved
  notices() { return { ok: true, items: all_('Notices').filter((n) => String(n.active) !== 'false' && String(n.active) !== '0').slice(-20).reverse().map((n) => ({ id: String(n.id), title: n.title, body: n.body, kind: n.kind || 'info', ts: Number(n.createdAt) })) }; },
  register(r) {
    const u = String(r.username || '').trim(), em = String(r.email || '').trim().toLowerCase();
    if (!/^[A-Za-z0-9_.]{3,24}$/.test(u)) return { ok: false, code: 'BAD_USERNAME' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || /@hasn\.mr$/.test(em)) return { ok: false, code: 'BAD_EMAIL' };
    if (String(r.password || '').length < 8) return { ok: false, code: 'WEAK_PASSWORD' };
    const dup = all_('Accounts');
    if (dup.some((a) => String(a.username).toLowerCase() === u.toLowerCase())) return { ok: false, code: 'USERNAME_TAKEN' };
    if (dup.some((a) => String(a.email).toLowerCase() === em)) return { ok: false, code: 'EMAIL_TAKEN' };
    const salt = Utilities.getUuid(); const id = uid(); const code = rand6_();
    add_('Accounts', { id: id, username: u, email: em, phone: String(r.phone || ''), passHash: hashPw_(r.password, salt), salt: salt, promo: !!r.promo, status: 'pending_email', emailVerified: false, seatsPc: 1, seatsAndroid: 1, createdAt: Date.now(), lang: r.lang || 'ar', tempPass: false });
    CacheService.getScriptCache().put('v:' + id, code, 300);
    sendMail_(em, code + ' — رمز التحقق CareDesk / verification code', { lang: r.lang, kind: 'service', title: r.lang === 'en' ? 'Confirm your e-mail' : 'تأكيد البريد الإلكتروني', body: '<p>' + (r.lang === 'en' ? 'Your code (valid for 5 minutes):' : 'رمز التحقق الخاص بك (صالح لمدة 5 دقائق):') + '</p><p style="font-size:34px;letter-spacing:8px;font-weight:700;color:#235347;user-select:all">' + code + '</p>' });
    log_('app', 'register', u); return { ok: true, id: id };
  },
  verifyEmail(r) {
    const a = accountBy_(r.id); if (!a) return { ok: false, code: 'NOT_FOUND' };
    const code = CacheService.getScriptCache().get('v:' + a.id);
    if (!code || String(r.code).trim() !== code) return { ok: false, code: 'BAD_CODE' };
    const first = String(a.emailVerified) !== 'true' && a.emailVerified !== true;
    upd_('Accounts', a._row, { emailVerified: true, status: 'active' }); CacheService.getScriptCache().remove('v:' + a.id);
    if (first) { try { const ar = (a.lang || 'ar') !== 'en'; sendMail_(a.email, ar ? 'أهلاً بك في CareDesk 💚 الشروط وكلمة شكر' : 'Welcome to CareDesk 💚 Terms & a thank-you', { lang: a.lang, kind: 'service', title: ar ? 'شكراً لانضمامك' : 'Thank you for joining', body: ar
      ? '<p>أهلاً <b>' + a.username + '</b>، يسعدنا أن CareDesk صار عندك. البرنامج <b>مجاني ومفتوح المصدر</b>، وعملنا عليه ليخفف عنك ازدحام الحجوزات والتذكيرات.</p><p><b>باختصار شروط الاستخدام:</b></p><ul><li>البرنامج مقدّم «كما هو» دون ضمان، وأنت مسؤول عن مراجعة بيانات عيادتك.</li><li>بيانات المرضى تبقى على جهازك ولا تُرسل لأحد؛ يُرسل فقط رمز الخطأ ووصفه دون أسماء.</li><li>خذ نسخة احتياطية دورياً من الإعدادات.</li><li>لا تعدّل ملفات البرنامج أو تتحايل على صلاحياته؛ تُسجَّل هذه المحاولات.</li></ul><p>إن واجهتك مشكلة اضغط Ctrl+Shift+D للفحص والإصلاح التلقائي، أو راسلنا من داخل التطبيق.</p><p>شكراً لثقتك 🌿</p>'
      : '<p>Hi <b>' + a.username + '</b>, we are glad CareDesk is now with you. The app is <b>free and open source</b>, built to ease booking and reminder overload.</p><p><b>Terms in short:</b></p><ul><li>Provided "as is" without warranty; you are responsible for reviewing your clinic data.</li><li>Patient data stays on your device; only an error code and description (no names) may be sent.</li><li>Take regular backups from Settings.</li><li>Do not modify the app files or bypass its permissions; such attempts are logged.</li></ul><p>If something goes wrong press Ctrl+Shift+D for the automatic check and repair, or message us from inside the app.</p><p>Thank you for your trust 🌿</p>' }); } catch (x) { log_('server', 'mail-fail', String(x && x.message)); } }
    return { ok: true };
  },
  resendCode(r) {
    const a = accountBy_(r.id); if (!a) return { ok: false, code: 'NOT_FOUND' }; const c = CacheService.getScriptCache();
    if (c.get('rs:' + a.id)) return { ok: false, code: 'WAIT' }; c.put('rs:' + a.id, '1', 45);
    const code = rand6_(); c.put('v:' + a.id, code, 300);
    sendMail_(a.email, code + ' — رمز التحقق CareDesk / verification code', { lang: a.lang, kind: 'service', title: a.lang === 'en' ? 'Confirm your e-mail' : 'تأكيد البريد الإلكتروني', body: '<p style="font-size:34px;letter-spacing:8px;font-weight:700;color:#235347;user-select:all">' + code + '</p>' });
    return { ok: true };
  },
  login(r) {
    const key = String(r.id || '').toLowerCase(); const cache = CacheService.getScriptCache(); const fails = Number(cache.get('f:' + key) || 0);
    if (fails >= 8) return { ok: false, code: 'LOCKED' };
    let acc = null, sub = null;
    if (/@hasn\.mr$/.test(key)) { sub = all_('SubAccounts').filter((s) => String(s.subId).toLowerCase() === key && String(s.active) !== '0')[0]; if (sub) acc = accountBy_(sub.accountId); }
    else acc = accountBy_(key);
    const rec = sub || acc; const okPw = rec && hashPw_(r.password || '', rec.salt) === rec.passHash;
    if (!okPw) { cache.put('f:' + key, String(fails + 1), 900); return { ok: false, code: 'BAD_LOGIN' }; }
    cache.remove('f:' + key);
    return finishLogin_(acc, sub, r);
  },
  // Sign in with Google / Microsoft. The desktop app does the browser sign-in (PKCE) and sends ONLY the access token; we ask the provider who it belongs to
  // and, for Google, that it was issued to OUR client id. Needs Script Properties OAUTH_GOOGLE_CLIENT_ID / OAUTH_MS_CLIENT_ID (see docs).
  oauthLogin(r) {
    const bad = { ok: false, code: 'BAD_TOKEN' }; const tok = String(r.accessToken || ''); if (tok.length < 20 || tok.length > 4096) return bad;
    const get = (url, auth) => { const x = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: auth ? { Authorization: 'Bearer ' + tok } : {} }); return x.getResponseCode() === 200 ? JSON.parse(x.getContentText()) : null; };
    let email = '', verified = false;
    try {
      if (r.provider === 'google') {
        const cid = P('OAUTH_GOOGLE_CLIENT_ID'); const ti = get('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(tok)); if (!cid || !ti || ti.aud !== cid) return bad;
        const ui = get('https://www.googleapis.com/oauth2/v3/userinfo', true); if (!ui) return bad; email = String(ui.email || '').toLowerCase(); verified = ui.email_verified === true || ui.email_verified === 'true';
      } else if (r.provider === 'microsoft') {
        const cid = P('OAUTH_MS_CLIENT_ID'); const parts = tok.split('.'); if (cid && parts.length === 3) { try { const pl = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString()); if (pl.appid && pl.appid !== cid) return bad; } catch (e) { /* opaque token */ } }
        const me = get('https://graph.microsoft.com/v1.0/me', true); if (!me) return bad; email = String(me.mail || me.userPrincipalName || '').toLowerCase(); verified = !!email;
      } else return { ok: false, code: 'BAD_PROVIDER' };
    } catch (e) { return bad; }
    if (!verified || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || /@hasn\.mr$/.test(email)) return bad;
    let acc = accountBy_(email);
    if (!acc) { // first time: create the account (the provider already proved the e-mail)
      const names = all_('Accounts').map((a) => String(a.username).toLowerCase()); let base = email.split('@')[0].replace(/[^A-Za-z0-9_.]/g, '').slice(0, 18) || 'user'; if (base.length < 3) base += 'usr'; let u = base, n = 1; while (names.indexOf(u.toLowerCase()) >= 0) u = base + (n++);
      const salt = Utilities.getUuid(); add_('Accounts', { id: uid(), username: u, email: email, phone: '', passHash: hashPw_(Utilities.getUuid() + Utilities.getUuid(), salt), salt: salt, promo: false, status: 'active', emailVerified: true, seatsPc: 1, seatsAndroid: 1, createdAt: Date.now(), lang: r.lang || 'ar', tempPass: false });
      acc = accountBy_(email); log_('app', 'register-oauth', u);
    } else if (!acc.emailVerified || String(acc.emailVerified) === 'false') upd_('Accounts', acc._row, { emailVerified: true, status: acc.status === 'pending_email' ? 'active' : acc.status });
    acc = accountBy_(email); if (acc.status === 'banned') return { ok: false, code: 'BANNED' };
    return finishLogin_(acc, null, r);
  },
  trialStart(r) {
    const s = readTok_(r.session); const acc = s && accountBy_(s.a); if (!acc) return { ok: false, code: 'AUTH' };
    const reg = registryFind_(r.fp, r.parts);
    if (reg) {
      const lic = bestLicense_(acc.id);
      if (reg.accountId === acc.id && lic) return { ok: true, serverTime: Date.now(), token: issueToken_(acc, lic, r.fp) };
      if (!reg.accountId) { // trial started offline before sign-up: attach it to this account, keeping the ORIGINAL start date
        const exp = Number(reg.startedAt) + TRIAL_DAYS * DAY; upd_('TrialRegistry', reg._row, { accountId: acc.id });
        if (exp <= Date.now()) return { ok: false, code: 'TRIAL_USED' };
        const lic = { id: uid(), accountId: acc.id, plan: 'trial', startAt: Number(reg.startedAt), expAt: exp, source: 'trial', codeId: '', createdAt: Date.now(), active: 1, warned: '' };
        add_('Licenses', lic); touchDevice_(acc, r.fp, r.parts, r.deviceName, 'pc', 'owner');
        return { ok: true, serverTime: Date.now(), token: issueToken_(acc, lic, r.fp) };
      }
      return { ok: false, code: 'TRIAL_USED' };
    }
    if (!seatCheck_(acc, r.fp, r.parts)) return { ok: false, code: 'DEVICE_LIMIT' };
    add_('TrialRegistry', { id: uid(), fp: r.fp, parts: JSON.stringify(r.parts || {}), accountId: acc.id, startedAt: Date.now() });
    touchDevice_(acc, r.fp, r.parts, r.deviceName, 'pc', 'owner');
    const lic = grant_(acc.id, 'trial', 0, 'trial'); log_('app', 'trial', acc.username);
    return { ok: true, serverTime: Date.now(), token: issueToken_(acc, lic, r.fp) };
  },
  // Heartbeat: works with or without an account (offline provisional trial started locally).
  check(r) {
    const dev = deviceFind_(r.fp, r.parts); const reg = registryFind_(r.fp, r.parts);
    if (dev && dev.accountId) {
      const acc = accountBy_(dev.accountId); if (!acc || acc.status === 'banned') return { ok: false, code: 'BANNED' };
      upd_('Devices', dev._row, { lastSeen: Date.now() }); const lic = bestLicense_(acc.id);
      if (lic) return { ok: true, serverTime: Date.now(), token: issueToken_(acc, lic, r.fp), account: publicAcc(acc) };
      return { ok: false, code: 'EXPIRED' };
    }
    if (reg && reg.accountId) return { ok: false, code: 'TRIAL_USED' };
    if (reg) { const exp = Number(reg.startedAt) + TRIAL_DAYS * DAY; if (exp <= Date.now()) return { ok: false, code: 'TRIAL_USED' }; return { ok: true, serverTime: Date.now(), token: signLic_({ v: 1, acct: null, fp: r.fp, plan: 'trial', tier: 'trial', iat: Date.now(), exp: exp, seats: { pc: 1, android: 0 } }) }; }
    const start = Math.min(Number(r.provisionalStart) || Date.now(), Date.now());
    add_('TrialRegistry', { id: uid(), fp: r.fp, parts: JSON.stringify(r.parts || {}), accountId: '', startedAt: start });
    const exp = start + TRIAL_DAYS * DAY;
    if (exp <= Date.now()) return { ok: false, code: 'TRIAL_USED' };
    return { ok: true, serverTime: Date.now(), token: signLic_({ v: 1, acct: null, fp: r.fp, plan: 'trial', tier: 'trial', iat: Date.now(), exp: exp, seats: { pc: 1, android: 0 } }) };
  },
  forgot(r) {
    const a = accountBy_(r.email); if (!a) return { ok: true }; // do not reveal whether the account exists
    const c = CacheService.getScriptCache(); if (c.get('fg:' + a.id)) return { ok: true }; c.put('fg:' + a.id, '1', 60);
    const code = rand6_(); c.put('rp:' + a.id, code, 600);
    sendMail_(a.email, code + ' — استعادة كلمة المرور / password reset', { lang: a.lang, kind: 'service', title: a.lang === 'en' ? 'Reset your password' : 'استعادة كلمة المرور', body: '<p style="font-size:34px;letter-spacing:8px;font-weight:700;color:#235347;user-select:all">' + code + '</p><p>' + (a.lang === 'en' ? 'Valid for 10 minutes. Ignore this e-mail if you did not ask for it.' : 'صالح لمدة 10 دقائق. تجاهل الرسالة إن لم تطلبها.') + '</p>' });
    return { ok: true };
  },
  resetPassword(r) {
    const a = accountBy_(r.email); const c = CacheService.getScriptCache(); if (!a || c.get('rp:' + a.id) !== String(r.code).trim()) return { ok: false, code: 'BAD_CODE' };
    if (String(r.newPassword || '').length < 8) return { ok: false, code: 'WEAK_PASSWORD' };
    const salt = Utilities.getUuid(); upd_('Accounts', a._row, { passHash: hashPw_(r.newPassword, salt), salt: salt, tempPass: false }); c.remove('rp:' + a.id); return { ok: true };
  },
  changePassword(r) {
    const s = readTok_(r.session); const a = s && accountBy_(s.a); if (!a) return { ok: false, code: 'AUTH' };
    const sub = s.s ? all_('SubAccounts').filter((x) => x.subId === s.s)[0] : null; const rec = sub || a;
    if (hashPw_(r.oldPassword || '', rec.salt) !== rec.passHash) return { ok: false, code: 'BAD_LOGIN' };
    if (String(r.newPassword || '').length < 8) return { ok: false, code: 'WEAK_PASSWORD' };
    const salt = Utilities.getUuid(); const patch = { passHash: hashPw_(r.newPassword, salt), salt: salt, tempPass: false };
    upd_(sub ? 'SubAccounts' : 'Accounts', rec._row, patch); return { ok: true };
  },
  requestBackup(r) { const s = readTok_(r.session); const a = s && accountBy_(s.a); if (!a) return { ok: false, code: 'AUTH' }; add_('BackupRequests', { id: uid(), accountId: a.id, requestedAt: Date.now(), status: 'pending', approvedAt: '' }); return { ok: true }; },
  requestDelete(r) {
    const s = readTok_(r.session); const a = s && accountBy_(s.a); if (!a) return { ok: false, code: 'AUTH' };
    const url = ScriptApp.getService().getUrl() + '?a=del&t=' + encodeURIComponent(hmacTok_({ u: a.id }, 2 * 3600000));
    sendMail_(a.email, 'تأكيد حذف الحساب / Confirm account deletion', { lang: a.lang, kind: 'service', title: a.lang === 'en' ? 'Confirm account deletion' : 'تأكيد حذف الحساب', body: '<p>' + (a.lang === 'en' ? 'Click to permanently delete your account and data (link valid for 2 hours):' : 'اضغط لحذف حسابك وبياناتك نهائياً (الرابط صالح لساعتين):') + '</p><p><a href="' + url + '" style="background:#c0504d;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none">' + (a.lang === 'en' ? 'Delete my data' : 'حذف بياناتي') + '</a></p>' });
    return { ok: true };
  }
};

/* ---------- HTTP entry points ---------- */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const r = JSON.parse(e.postData.contents || '{}');
    if (r.action === 'adm') { const f = String(r.fn || ''); if (!/^adm_[A-Za-z]+$/.test(f) || typeof this[f] !== 'function') return out({ ok: false, code: 'UNKNOWN_ACTION' }); try { return out({ ok: true, data: this[f].apply(null, r.args || []) }); } catch (er) { return out({ ok: false, error: String(er && er.message) }); } }
    const fn = API[r.action];
    if (!fn) return out({ ok: false, code: 'UNKNOWN_ACTION' });
    return out(fn(r));
  } catch (err) { log_('server', 'error', String(err && err.message)); return out({ ok: false, code: 'SERVER_ERROR', error: String(err && err.message).slice(0, 160) }); }
  finally { try { lock.releaseLock(); } catch (x) { /* not held */ } }
}
const out = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
function page_(title, body) { return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:Segoe UI,Tahoma,sans-serif;background:#eef6f0;color:#0b2b26;display:grid;place-items:center;min-height:90vh;margin:0"><div style="background:#fff;padding:32px;border-radius:18px;max-width:440px;text-align:center;box-shadow:0 4px 18px rgba(5,31,32,.12)"><h2>' + title + '</h2><p>' + body + '</p><p><a href="' + SITE + '">' + SITE + '</a></p></div></body>').setTitle('CareDesk'); }
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.a === 'unsub') { const t = readTok_(p.t); if (!t) return page_('الرابط غير صالح / Invalid link', ''); const a = accountBy_(t.u); if (a) upd_('Accounts', a._row, { promo: false }); return page_('تم إلغاء الاشتراك / Unsubscribed', 'لن تصلك الرسائل الإعلانية بعد الآن. رسائل الخدمة الضرورية تبقى مفعّلة.<br>You will no longer receive promotional messages. Essential service messages remain.'); }
  if (p.a === 'del') {
    const t = readTok_(p.t); const a = t && accountBy_(t.u); if (!a) return page_('الرابط غير صالح أو منتهٍ / Invalid or expired link', '');
    all_('SubAccounts').filter((s) => s.accountId === a.id).reverse().forEach((s) => delRow_('SubAccounts', s._row));
    all_('Devices').filter((d) => d.accountId === a.id).reverse().forEach((d) => delRow_('Devices', d._row));
    all_('Licenses').filter((l) => l.accountId === a.id).reverse().forEach((l) => delRow_('Licenses', l._row));
    all_('BackupRequests').filter((b) => b.accountId === a.id).reverse().forEach((b) => delRow_('BackupRequests', b._row));
    delRow_('Accounts', accountBy_(a.id)._row); log_('user', 'delete-account', a.username); // TrialRegistry intentionally kept: deleting never resets a trial
    return page_('تم حذف حسابك / Account deleted', 'حُذفت بياناتك من نظامنا.<br>Your data was removed from our system.');
  }
  if (p.page === 'admin') return HtmlService.createHtmlOutputFromFile('Index').setTitle('CareDesk Admin').addMetaTag('viewport', 'width=device-width,initial-scale=1');
  return page_('CareDesk', 'Clinic bookings &amp; reminders');
}

/* ---------- admin API (every function demands a valid admin token) ---------- */
function adminGuard_(tok) { const t = readTok_(tok); if (!t || t.admin !== true) throw new Error('AUTH'); }
function adm_login(pw) {
  const c = CacheService.getScriptCache(); const f = Number(c.get('adm:f') || 0); if (f >= 5) return { ok: false, code: 'LOCKED' };
  if (!P('ADMIN_HASH') || hashPw_(pw || '', P('ADMIN_SALT')) !== P('ADMIN_HASH')) { c.put('adm:f', String(f + 1), 900); return { ok: false, code: 'BAD_LOGIN' }; }
  const otp = rand6_(); c.put('adm:otp', otp, 300); c.remove('adm:f');
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: otp + ' — CareDesk admin code', htmlBody: mailHtml_({ lang: 'en', kind: 'service', title: 'Admin sign-in', body: '<p style="font-size:34px;letter-spacing:8px;font-weight:700;color:#235347">' + otp + '</p>' }), name: 'CareDesk' });
  return { ok: true };
}
function adm_verify(otp) { const c = CacheService.getScriptCache(); if (!otp || c.get('adm:otp') !== String(otp).trim()) return { ok: false, code: 'BAD_CODE' }; c.remove('adm:otp'); log_('admin', 'login', ''); return { ok: true, token: hmacTok_({ admin: true }, 2 * 3600000) }; }
function planOf_(accId) { const l = bestLicense_(accId); return l ? { plan: l.plan, tier: l.tier || 'pro', expAt: l.expAt === '' ? null : Number(l.expAt) } : { plan: null, expAt: 0 }; }
function adm_accounts(tok, q) {
  adminGuard_(tok); const k = String(q || '').toLowerCase(); const devs = all_('Devices');
  return all_('Accounts').filter((a) => !k || [a.username, a.email, a.phone].join(' ').toLowerCase().indexOf(k) >= 0).map((a) => Object.assign({}, publicAcc(a), planOf_(a.id), { status: a.status, seatsPc: a.seatsPc, seatsAndroid: a.seatsAndroid, createdAt: a.createdAt, lastLoginAt: a.lastLoginAt, devices: devs.filter((d) => d.accountId === a.id && String(d.active) !== '0').length, notes: a.notes }));
}
function adm_account(tok, id) {
  adminGuard_(tok); const a = accountBy_(id); if (!a) return null;
  return { account: Object.assign(publicAcc(a), { status: a.status, seatsPc: a.seatsPc, seatsAndroid: a.seatsAndroid, notes: a.notes, createdAt: a.createdAt }), devices: all_('Devices').filter((d) => d.accountId === a.id), licenses: all_('Licenses').filter((l) => l.accountId === a.id), subs: all_('SubAccounts').filter((s) => s.accountId === a.id).map((s) => ({ subId: s.subId, role: s.role, perms: J(s.perms, []), active: s.active })) };
}
function adm_saveAccount(tok, id, patch) { adminGuard_(tok); const a = accountBy_(id); const ok = {}; ['username', 'email', 'phone', 'seatsPc', 'seatsAndroid', 'status', 'notes', 'avatar', 'center'].forEach((k) => { if (patch[k] !== undefined) ok[k] = patch[k]; }); upd_('Accounts', a._row, ok); log_('admin', 'save-account', a.username); return true; }
function adm_grant(tok, id, plan, days, tier) { adminGuard_(tok); const a = accountBy_(id); const l = grant_(a.id, plan, days, 'admin', '', tier); log_('admin', 'grant', a.username + ' ' + plan + ' ' + (tier || 'pro')); return l; }
function adm_endLicense(tok, licId) { adminGuard_(tok); const l = all_('Licenses').filter((x) => x.id === licId)[0]; if (l) upd_('Licenses', l._row, { active: 0 }); return true; }
function adm_removeDevice(tok, devId) { adminGuard_(tok); const d = all_('Devices').filter((x) => x.id === devId)[0]; if (d) upd_('Devices', d._row, { active: 0 }); return true; }
function adm_tempPassword(tok, id, subId) {
  adminGuard_(tok); const a = accountBy_(id); const pw = tempPw_(); const salt = Utilities.getUuid();
  if (subId) { const s = all_('SubAccounts').filter((x) => x.subId === subId)[0]; upd_('SubAccounts', s._row, { passHash: hashPw_(pw, salt), salt: salt, tempPass: true }); }
  else { upd_('Accounts', a._row, { passHash: hashPw_(pw, salt), salt: salt, tempPass: true }); sendMail_(a.email, 'كلمة مرور مؤقتة / Temporary password', { lang: a.lang, kind: 'service', title: a.lang === 'en' ? 'Temporary password' : 'كلمة مرور مؤقتة', body: '<p style="font-size:24px;font-weight:700;color:#235347;user-select:all">' + pw + '</p><p>' + (a.lang === 'en' ? 'You will be asked to change it after signing in.' : 'سيُطلب منك تغييرها بعد تسجيل الدخول.') + '</p>' }); }
  log_('admin', 'temp-password', subId || a.username); return pw;
}
function adm_createSub(tok, id, short, role, perms) {
  adminGuard_(tok); const a = accountBy_(id); const clean = String(short).toLowerCase().replace(/[^a-z0-9_.]/g, ''); if (clean.length < 2) throw new Error('BAD_NAME');
  const subId = clean + '@hasn.mr'; if (all_('SubAccounts').some((s) => s.subId === subId)) throw new Error('EXISTS');
  const pw = tempPw_(), salt = Utilities.getUuid(); add_('SubAccounts', { subId: subId, accountId: a.id, passHash: hashPw_(pw, salt), salt: salt, role: role === 'admin' ? 'admin' : 'secretary', perms: JSON.stringify(perms || []), active: 1, tempPass: true, createdAt: Date.now() });
  log_('admin', 'create-sub', subId); return { subId: subId, password: pw };
}
function adm_codes(tok) { adminGuard_(tok); return all_('Codes').reverse().slice(0, 300); }
function adm_genCode(tok, plan, days, count, note, seatsPc, tier) {
  adminGuard_(tok); const out2 = []; const alpha = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < Math.min(Number(count) || 1, 50); i++) { let c = ''; for (let k = 0; k < 16; k++) { c += alpha[Math.floor(Math.random() * alpha.length)]; if (k % 4 === 3 && k < 15) c += '-'; } add_('Codes', { code: c, plan: plan, days: days || '', seatsPc: seatsPc || 1, seatsAndroid: 1, note: note || '', createdAt: Date.now(), usedBy: '', usedAt: '', tier: tier === 'max' ? 'max' : 'pro' }); out2.push(c); }
  log_('admin', 'gen-codes', plan + ' x' + out2.length); return out2;
}
function adm_alerts(tok) {
  adminGuard_(tok); const soon = Date.now() + 7 * DAY; const accs = all_('Accounts'); const res = [];
  all_('Licenses').filter((l) => String(l.active) !== '0' && l.expAt !== '' && Number(l.expAt) <= soon).forEach((l) => { const a = accs.filter((x) => x.id === l.accountId)[0]; if (a && !bestLicenseAfter_(l)) res.push({ licId: l.id, tier: l.tier || 'pro', accountId: a.id, username: a.username, email: a.email, plan: l.plan, expAt: Number(l.expAt), expired: Number(l.expAt) < Date.now() }); });
  return res.sort((x, y) => x.expAt - y.expAt);
}
function bestLicenseAfter_(l) { return all_('Licenses').some((x) => x.accountId === l.accountId && x.id !== l.id && String(x.active) !== '0' && (x.expAt === '' || Number(x.expAt) > Number(l.expAt))); }
function adm_offer(tok, accountId, subject, text) { adminGuard_(tok); const a = accountBy_(accountId); sendMail_(a.email, subject, { lang: a.lang, kind: 'promo', unsub: unsubUrl_(a), title: subject, body: '<p>' + String(text).replace(/\n/g, '<br>') + '</p>' }); return true; }
function adm_news(tok) { adminGuard_(tok); return all_('Newsletters').reverse(); }
function adm_saveNews(tok, n) { adminGuard_(tok); if (n.id) { const r = all_('Newsletters').filter((x) => x.id === n.id)[0]; upd_('Newsletters', r._row, { subject: n.subject, body: n.body, kind: n.kind }); return n.id; } const id = uid(); add_('Newsletters', { id: id, subject: n.subject, body: n.body, kind: n.kind, createdAt: Date.now(), sentAt: '', sentCount: 0 }); return id; }
function adm_sendNews(tok, id, testOnly) {
  adminGuard_(tok); const n = all_('Newsletters').filter((x) => x.id === id)[0]; const owner = Session.getEffectiveUser().getEmail();
  const dummy = { id: 'test' }; const body = String(n.body).replace(/\n/g, '<br>');
  if (testOnly) { MailApp.sendEmail({ to: owner, subject: '[TEST] ' + n.subject, htmlBody: mailHtml_({ lang: 'ar', kind: n.kind, unsub: unsubUrl_(dummy), title: n.subject, body: body }), name: 'CareDesk' }); return 1; }
  let sent = 0; const quota = MailApp.getRemainingDailyQuota();
  all_('Accounts').filter((a) => a.status === 'active' && (n.kind === 'service' || a.promo === true || String(a.promo) === 'true')).slice(0, quota).forEach((a) => { try { sendMail_(a.email, n.subject, { lang: a.lang, kind: n.kind, unsub: unsubUrl_(a), title: n.subject, body: body }); sent++; } catch (e) { log_('server', 'mail-fail', a.email); } });
  upd_('Newsletters', n._row, { sentAt: Date.now(), sentCount: sent }); log_('admin', 'send-news', n.subject + ' → ' + sent); return sent;
}
function adm_backups(tok) { adminGuard_(tok); const accs = all_('Accounts'); return all_('BackupRequests').reverse().map((b) => { const a = accs.filter((x) => x.id === b.accountId)[0] || {}; return Object.assign({}, b, { username: a.username, email: a.email }); }); }
function adm_approveBackup(tok, id) {
  adminGuard_(tok); const b = all_('BackupRequests').filter((x) => x.id === id)[0]; const a = accountBy_(b.accountId);
  const data = { account: publicAcc(a), devices: all_('Devices').filter((d) => d.accountId === a.id).map((d) => ({ name: d.name, platform: d.platform, firstSeen: d.firstSeen, lastSeen: d.lastSeen })), licenses: all_('Licenses').filter((l) => l.accountId === a.id), exportedAt: new Date().toISOString() };
  MailApp.sendEmail({ to: a.email, subject: 'نسخة من بياناتك / Your data copy', htmlBody: mailHtml_({ lang: a.lang, kind: 'service', title: a.lang === 'en' ? 'Your data copy' : 'نسخة من بياناتك', body: '<p>' + (a.lang === 'en' ? 'Your requested data copy is attached.' : 'مرفق نسخة بياناتك التي طلبتها.') + '</p>' }), name: 'CareDesk', attachments: [Utilities.newBlob(JSON.stringify(data, null, 2), 'application/json', 'caredesk-account-data.json')] });
  upd_('BackupRequests', b._row, { status: 'approved', approvedAt: Date.now() }); log_('admin', 'approve-backup', a.username); return true;
}
function adm_setLatest(tok, v) { adminGuard_(tok); setSecret(APP_VERSION_KEY, JSON.stringify({ version: v.version, url: v.url, notes: v.notes || '' })); return true; }
function adm_getLatest(tok) { adminGuard_(tok); return J(P(APP_VERSION_KEY), { version: '', url: '', notes: '' }); }
function adm_log(tok) { adminGuard_(tok); return all_('Log').reverse().slice(0, 200); }
function adm_stats(tok) { adminGuard_(tok); const lic = all_('Licenses'); return { accounts: all_('Accounts').length, devices: all_('Devices').filter((d) => String(d.active) !== '0').length, trials: all_('TrialRegistry').length, activeLicenses: lic.filter((l) => String(l.active) !== '0' && (l.expAt === '' || Number(l.expAt) > Date.now())).length, pendingBackups: all_('BackupRequests').filter((b) => b.status === 'pending').length, mailQuota: MailApp.getRemainingDailyQuota() }; }
function adm_errors(tok, onlyOpen) { adminGuard_(tok); let r = all_('ErrorReports'); if (onlyOpen) r = r.filter((e) => !e.handled); return r.sort((a, b) => Number(b.lastAt) - Number(a.lastAt)).slice(0, 300); }
function adm_handleError(tok, id, v) { adminGuard_(tok); const e = all_('ErrorReports').filter((x) => x.id === id)[0]; if (e) upd_('ErrorReports', e._row, { handled: v ? Date.now() : '' }); return true; }
function adm_errorCatalog(tok) { adminGuard_(tok); return ERROR_CATALOG; }
function adm_notices(tok) { adminGuard_(tok); return all_('Notices').reverse(); }
function adm_saveNotice(tok, n) { adminGuard_(tok); if (n.id) { const r = all_('Notices').filter((x) => x.id === n.id)[0]; if (r) upd_('Notices', r._row, { title: n.title, body: n.body, kind: n.kind, active: n.active ? 1 : 0 }); } else add_('Notices', { id: uid(), title: n.title, body: n.body, kind: n.kind || 'info', createdAt: Date.now(), active: 1 }); return true; }
function adm_delNotice(tok, id) { adminGuard_(tok); const r = all_('Notices').filter((x) => x.id === id)[0]; if (r) delRow_('Notices', r._row); return true; }

function adm_setCenter(tok, id, center) { adminGuard_(tok); const a = accountBy_(id); const c = String(center || '').toLowerCase().trim(); if (c && !/^[a-z0-9_-]{2,30}$/.test(c)) throw new Error('BAD_CENTER'); upd_('Accounts', a._row, { center: c }); log_('admin', 'set-center', a.username + ' → ' + c); return true; }
// Token for the developer's phone: sees every centre on the hub. 8 hours; the phone asks again after signing in with the admin password.
function adm_linkToken(tok) { adminGuard_(tok); if (!P('LINK_SECRET')) throw new Error('LINK_OFF'); return linkTok_({ k: 'adm' }, 8 * 3600000); }

'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, session, Menu, Tray, nativeImage, Notification, clipboard, powerSaveBlocker, globalShortcut, screen } = require('electron');
const path = require('path'); const fs = require('fs');
const { DB } = require('../core/db'); const { Service } = require('../core/service');
const { License, getFingerprint, getFingerprintAsync } = require('../core/license');
const { exportBackup, importBackup } = require('../core/backup');
const eclinic = require('../core/eclinic'); const M = require('../core/messages'); const barcode = require('../core/barcode');
const cloud = require('./cloud'); const reporter = require('./reporter'); const diag = require('../core/diagnose'); const crypto = require('crypto');
const pkg = require('../../package.json');
const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../../config/app.json'), 'utf8')); } catch { return {}; } })();
// Open-source community edition: everything unlocked, no trial, no activation. Paid tiers stay in the code (licence.js, plans.js, GAS) and come back by setting "paid": true in config/app.json.
const PAID = cfg.paid === true;
const pubKey = (() => { try { return fs.readFileSync(path.join(__dirname, '../../config/license-public.pem'), 'utf8'); } catch { return ''; } })();
const ALLOWED_EXTERNAL = /^(https:|whatsapp:|tel:|mailto:)/i;

if (process.argv.includes('--safe')) { app.disableHardwareAcceleration(); app.commandLine.appendSwitch('disable-gpu'); } // CareDesk Doctor "Safe mode": no graphics driver involved
// A clinic PC is left open for days: never let Chromium throttle/suspend the window when it is hidden, covered or the screen is off (the UI looked frozen when it came back)
for (const f of ['disable-renderer-backgrounding', 'disable-background-timer-throttling', 'disable-backgrounding-occluded-windows']) app.commandLine.appendSwitch(f);
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// The data lives in %APPDATA%\CareDesk\data: an installer update (or uninstall) replaces the program folder, so data must never sit there.
function dataDir() {
  const d = app.isPackaged ? path.join(app.getPath('userData'), 'data') : path.join(__dirname, '../../data'); fs.mkdirSync(d, { recursive: true }); return d;
}
// Versions <= 1.2.0 kept the database in <install>\data: copy it over once (the old copy is left untouched).
function migrateLegacyData() {
  try {
    if (!app.isPackaged) return; const old = path.join(path.dirname(process.execPath), 'data'), dst = dataDir();
    if (!fs.existsSync(path.join(old, 'caredesk.sqlite')) || fs.existsSync(path.join(dst, 'caredesk.sqlite'))) return;
    fs.cpSync(old, dst, { recursive: true });
  } catch { /* the in-app update backup (restoreIfMissing) is the second chance */ }
}
let win, db, svc, lic, fpInfo, actor = null, importCache = null, rep = null, devUntil = 0, devFails = 0, devLockUntil = 0;
let phoneInst = null; const phone = () => phoneInst || (phoneInst = require('./phonelink').create({ svc, redact: require('../core/service').redactMoney, onEvent: (k, ip) => { try { svc._log({ name: 'Phone' }, 'phone.' + k, 'ip', null, { ip }); } catch { /* ignore */ } } }));
const GAS = () => cfg.gasUrl || String((db && db.settings && db.settings().gasUrl) || ''); // config wins; else the address saved from Settings
const DEV_HASH = 'e48d2866776284d1a08812a4bca3af39c9cf2deea37bb6e00cad136f214524e1'; // sha256('cd-dev-v1:' + code); the code itself is never stored
const report = (code, desc, solved = false) => { try { const c = diag.byCode(code); if (/^E8/.test(code) && linkInst) linkInst.event('error', { type: 'error', title: 'تنبيه أمني ' + code, body: String(desc || c.en).slice(0, 200) }, true); rep && rep.add({ code, name: c.name, desc: desc || c.en, solved, account: (cache.account && cache.account.username) || (actor && actor.name) || '' }); flushReports(); } catch { /* ignore */ } };
const flushReports = () => { if (!rep || !GAS()) return; rep.flush(async (e) => { const r = await cloud.post(GAS(), { action: 'report', code: e.code, name: e.name, desc: e.desc, solved: e.solved, account: e.account, version: e.version, count: e.count, ts: e.ts, fp: fpInfo && fpInfo.fp }); return !!(r && r.ok); }); };

// ---- updates: check -> download in background -> install silently when the app is closed (or on "restart now") ----
const UPD_FILE = () => path.join(require('os').tmpdir(), 'CareDesk-Setup-update.exe');
// test versions carry the purple icon, so nobody mistakes them for the release
const ICON = () => path.join(__dirname, '../../build', isPre(app.getVersion()) ? 'nightly/icon.png' : 'icon.png');
let pending = null, applying = false, sessionEnding = false;
// the user went back to "stable only": a downloaded test version must not install itself any more
function dropHeldBack(channel) { if (channel !== 'all' && pending && isPre(pending.version) && !applying) { pending = null; try { fs.rmSync(UPD_FILE(), { force: true }); } catch { /* ignore */ } } }
async function queryLatest() {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.githubRepo || '')) return { ok: false, code: 'NO_REPO' };
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 12000);
  const channel = db.settings().updateChannel === 'all' ? 'all' : 'stable'; dropHeldBack(channel);
  try { const r = await fetch(`https://api.github.com/repos/${cfg.githubRepo}/releases${channel === 'all' ? '?per_page=30' : '/latest'}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CareDesk' }, signal: ctl.signal }); if (!r.ok) return { ok: false, code: 'HTTP_' + r.status };
    const j = channel === 'all' ? pickRelease(await r.json(), 'all') : await r.json(); if (!j) return { ok: true, version: app.getVersion(), current: app.getVersion(), newer: false };
    const ver = String(j.tag_name || '').replace(/^v/, ''); const asset = (j.assets || []).find((a) => /\.exe$/i.test(a.name));
    return { ok: true, version: ver, pre: isPre(ver), current: app.getVersion(), newer: cmpVer(ver, app.getVersion()) > 0, notes: String(j.body || '').slice(0, 2000), url: asset ? asset.browser_download_url : '', patch: patchInfo(j.assets), size: asset ? asset.size : 0, digest: asset && /^sha256:[0-9a-f]{64}$/i.test(asset.digest || '') ? asset.digest.slice(7).toLowerCase() : '', page: j.html_url }; }
  catch { return { ok: false, code: 'OFFLINE' }; } finally { clearTimeout(tm); }
}
// ---- light updates (asar-only) — see src/main/patch.js ----
const { cmpVer, pickRelease, isPre } = require('./releases');
const patchLib = require('./patch'); const MY_SHELL = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../../config/shell.json'), 'utf8')).shell; } catch { return ''; } })();
const RES_DIR = () => path.dirname(process.resourcesPath ? path.join(process.resourcesPath, 'app.asar') : '');
const LIGHT_UPDATES = false; // asar patch updates disabled: always full installer
const patchInfo = (assets) => (LIGHT_UPDATES && app.isPackaged && process.platform === 'win32' && patchLib.writable(RES_DIR()) ? patchLib.pickPatch(assets, MY_SHELL) : null);
const PATCH_FILE = () => path.join(require('os').tmpdir(), 'CareDesk-patch.asar');
async function fetchPatch(pt) {
  if (!/^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//.test(pt.url || '')) throw new Error('BAD_UPDATE_URL');
  const r = await fetch(pt.url, { redirect: 'follow' }); if (!r.ok) throw new Error('HTTP_' + r.status); const buf = Buffer.from(await r.arrayBuffer());
  if (!patchLib.verifyAsar(buf, pt)) throw new Error('BAD_PATCH'); const f = PATCH_FILE(); fs.writeFileSync(f + '.part', buf); fs.renameSync(f + '.part', f); return f;
}
function applyPatch(restart, version) {
  const target = path.join(process.resourcesPath, 'app.asar'); const man = path.join(path.dirname(process.execPath), 'Doctor', 'install-manifest.json'); let manSrc = '';
  try { const nt = patchLib.bumpManifest(fs.readFileSync(man, 'utf8'), version, fs.statSync(PATCH_FILE()).size); if (nt) { manSrc = path.join(require('os').tmpdir(), 'CareDesk-manifest.json'); fs.writeFileSync(manSrc, nt); } } catch { /* Doctor manifest is optional */ }
  const cmd = path.join(require('os').tmpdir(), 'CareDesk-patch.cmd'); fs.writeFileSync(cmd, patchLib.makeScript({ src: PATCH_FILE(), target, manSrc, manTarget: man, exe: process.execPath, run: !!restart }));
  require('child_process').spawn('cmd.exe', ['/c', cmd], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}
async function fetchInstaller(url, want = {}, onProgress = null) {
  if (!/^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//.test(url || '') || !/\.exe(\?|$)/i.test(url)) throw new Error('BAD_UPDATE_URL');
  const r = await fetch(url, { redirect: 'follow' }); if (!r.ok) throw new Error('HTTP_' + r.status);
  let buf; if (onProgress && r.body && r.body.getReader) { // stream so the app can show a percentage while it works in the background
    const total = Number(r.headers.get('content-length')) || want.size || 0; const parts = []; let got = 0, last = -1; const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; const pct = total ? Math.min(99, Math.floor((got / total) * 100)) : 0; if (pct !== last) { last = pct; onProgress(pct, got, total); } }
    buf = Buffer.concat(parts);
  } else buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 5e6 || buf[0] !== 0x4d || buf[1] !== 0x5a) throw new Error('BAD_INSTALLER'); // a real installer is tens of MB and starts with "MZ"
  if (want.size && buf.length !== want.size) throw new Error('BAD_INSTALLER');
  if (want.digest && crypto.createHash('sha256').update(buf).digest('hex') !== want.digest) throw new Error('BAD_INSTALLER');
  const f = UPD_FILE(); fs.writeFileSync(f + '.part', buf); fs.renameSync(f + '.part', f); return f;
}
// restart=true: install now and reopen the app. restart=false: silent install after the app has closed (never while Windows is shutting down).
function applyUpdate(restart) {
  const isPatch = LIGHT_UPDATES && pending && pending.mode === 'patch'; if (applying || !fs.existsSync(isPatch ? PATCH_FILE() : UPD_FILE())) return false; applying = true;
  if (isPatch) { try { backupForUpdate(); applyPatch(restart, pending.version); } catch (e) { applying = false; report('E901', 'patch update: ' + String(e && e.message).slice(0, 150)); return false; } if (restart) { quitting = true; setTimeout(() => app.quit(), 400); } return true; }
  // "restart now" keeps the app on screen behind a lock: the installer closes it once it is really running, so there is never a quiet gap
  // in which someone clicks the icon again. If the installer never gets going, the app unlocks and says so.
  let timer = null;
  const failed = (why) => { clearTimeout(timer); if (!applying) return; applying = false; quitting = false; report('E901', 'update launch: ' + why); emit('update:failed'); };
  try {
    backupForUpdate(); const args = restart ? ['/S', '--force-run'] : ['/S'];
    const child = require('child_process').spawn(UPD_FILE(), args, { detached: true, stdio: 'ignore' });
    child.on('error', (e) => failed(String(e && e.message).slice(0, 150))); child.unref();
    if (restart) { quitting = true; emit('update:installing'); child.on('exit', (code) => failed('installer exit ' + code)); timer = setTimeout(() => failed('timeout'), 180000); }
  } catch (e) { failed(String(e && e.message).slice(0, 150)); return false; }
  return true;
}
let autoBusy = false;
async function autoUpdateTick() {
  if (autoBusy || !app.isPackaged) return; autoBusy = true;
  try {
    if (db.settings().autoUpdate === false) return;
    const r = await queryLatest(); if (!r.ok || !r.newer || !r.url) return;
    if (!pending || pending.version !== r.version) {
      let done = false; if (r.patch && r.patch.version === r.version) { try { await fetchPatch(r.patch); pending = { version: r.version, notes: r.notes, mode: 'patch' }; done = true; } catch { /* fall back to the full installer */ } }
      if (!done) { await fetchInstaller(r.url, { size: r.size, digest: r.digest }); pending = { version: r.version, notes: r.notes, mode: 'full' }; }
    }
    emit('update:ready', { version: r.version, notes: r.notes });
  } catch { /* try again next round */ } finally { autoBusy = false; }
}

// ---- MicroSIP softphone link (click-to-call + incoming-call popup) ----
const msCfg = () => ({ enabled: false, path: '', port: 3848, prefix: '', ...((db && db.settings().microsip) || {}) });
let msInst = null; const microsip = () => msInst || (msInst = require('./microsip').create({ dir: path.join(app.getPath('userData'), 'microsip'), onIncoming: (n) => onIncomingCall(n), log: () => {} }));
function onIncomingCall(number) {
  const t0 = Date.now(); try { dog().note({ ev: 'call-in' }); } catch { /* ignore */ } setTimeout(() => { try { dog().note({ ev: 'call-in-done', ms: Date.now() - t0 }); } catch { /* ignore */ } }, 0); // health.log shows whether the main process was busy around an incoming call
  if (!db || !svc) return; let r; try { r = svc.callerLookup({ number }); } catch { return; } if (!r.number) return;
  const who = r.matches.length ? r.matches.map((m) => m.name).join(' / ') : 'رقم غير مسجّل · Unknown number';
  try { if (Notification.isSupported()) new Notification({ title: 'CareDesk · ' + r.number, body: who, icon: ICON() }).show(); } catch { /* ignore */ }
  try { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); if (!win.isVisible()) win.showInactive(); win.flashFrame(true); } } catch { /* ignore */ }
  emit('call:incoming', r);
}
// ---- call-centre API (Settings > Doctors > Call-centre API) ----
const apiCfg = () => ({ enabled: false, port: 3850, lan: false, ...((db && db.settings().callApi) || {}) });
const apiKeys = () => (db ? db.getSetting('apikeys', []) : []);
let apiInst = null; const callApi = () => apiInst || (apiInst = require('./callapi').create({ svc: () => svc, keys: apiKeys, touch: (id) => { const k = apiKeys(); const x = k.find((y) => y.id === id); if (x && Date.now() - (x.last || 0) > 60000) { x.last = Date.now(); db.setSetting('apikeys', k); } }, onChange: (e) => { emit('dq:changed', e); try { link().event('booking', e, false); } catch { /* link off */ } } }));
const apiStart = async () => { const c = apiCfg(); if (!c.enabled) { await callApi().stop(); return callApi().status(); } await callApi().stop(); return callApi().start(c); };
// ---- CareDesk Link: one outbound WebSocket to the hub (no tunnel / port / key to hand out). See docs/link.md ----
const linkCfg = () => ({ enabled: true, ...((db && db.settings().link) || {}) }); const linkInfo = { center: '', error: '' };
const linkGetToken = async () => { const r = await cloud.post(GAS(), { action: 'linkToken', session: cache.account && cache.account.session, ...(await devInfo()) }); linkInfo.center = (r && r.center) || ''; linkInfo.error = r && r.ok ? '' : (r && (r.code || (r.offline ? 'OFFLINE' : 'ERR'))) || 'ERR'; if (r && r.ok && linkInfo.center && db) db.setSetting('sync.center', linkInfo.center); return r && r.ok ? r.token : null; };
async function linkCommand(cmd, a) {
  if (cmd === 'ping') return { version: pkg.version, time: Date.now(), clinic: (db.settings().clinic || {}).name || '' };
  if (cmd === 'stats') { const t = svc.today(); return { today: t, bookings: db.get('SELECT COUNT(*) n FROM bookings WHERE date=?', t).n, doctorAppts: db.get('SELECT COUNT(*) n FROM doctor_appointments WHERE date=? AND archived=0', t).n, patients: db.get('SELECT COUNT(*) n FROM patients').n }; }
  if (['day', 'month', 'patients', 'patient', 'team', 'activity', 'staff', 'doctors', 'history', 'live', 'conflicts', 'fixConflict', 'ccnotes'].includes(cmd)) return require('./linkcmd').create(svc)[cmd](a || {}); // read-only manager views
  if (/^th[A-Z]/.test(cmd)) { const th = require('./thcmd').create(svc); if (typeof th[cmd] !== 'function') throw new Error('unknown command'); return th[cmd](a || {}); } // therapist app (the hub supplies therapistId)
  if (cmd === 'notify') { const title = String(a.title || '').slice(0, 80), body = String(a.body || '').slice(0, 300); if (!title) throw new Error('title required'); emit('notify', { title, body }); try { new Notification({ title, body }).show(); } catch { /* no desktop */ } return true; }
  if (cmd === 'backup') { const out = exportBackup(db, { accountId: cache.account ? cache.account.username : 'local', appVersion: pkg.version }); const d = path.join(app.getPath('userData'), 'link-backups'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, out.fileName), out.buffer); for (const f of fs.readdirSync(d).sort().slice(0, -5)) { try { fs.unlinkSync(path.join(d, f)); } catch { /* ignore */ } } return { file: out.fileName, bytes: out.buffer.length }; }
  throw new Error('unknown command');
}
// ---- full replication between the PCs of one centre (core/repl.js). While it is on, the older partial syncs (settings bundle, patients/bookings log) stand down. ----
let replE = null, replWait = null, replT = null, replN = 0; const replOn = () => { try { return !!(db && db.getSetting('repl', {}).on); } catch { return false; } };
let zkInst = null; const zk = () => zkInst || (zkInst = require('./zkhub').create({ db, svc, emit })); // fingerprint terminals
const repl = () => replE || (replE = require('../core/repl').engine({ db, send: (o) => { if (linkInst) link().send(o); }, onApplied: (n) => emit('repl:applied', n), onPulled: () => { emit('repl:state', repl().status()); replPulled(); } }));
const replPulled = () => { const s = db.getSetting('repl', {}); if (!s.joining) return; db.setSetting('repl', { ...s, joining: false }); emit('repl:done'); setTimeout(() => { app.relaunch(); app.exit(0); }, 3000); }; // the first import replaced secretaries, catalogue, everything: restart so the app starts clean on the new data
const onRep = (m) => { if (!db) return; if (replWait && m.op === replWait.op && (m.t === 'rep.ok' || m.t === 'rep.err')) { const w = replWait; replWait = null; w.resolve(m); return; } const r = repl().onFrame(m); if (r && (r.lost || r.reset)) db.setSetting('sync.suppress', false); emit('repl:state', repl().status()); };
const replAsk = (op, send) => new Promise((resolve, reject) => { const t = setTimeout(() => { replWait = null; reject(Object.assign(new Error('HUB_TIMEOUT'), { code: 'HUB_TIMEOUT' })); }, 10000); replWait = { op, resolve: (x) => { clearTimeout(t); resolve(x); } }; send(); });
let cfgS = null; const cfgsync = () => cfgS || (cfgS = require('./cfgsync').create({ db, put: (b) => link().cfgPut(b), pull: () => link().cfgPull(), onApplied: () => emit('cfg:applied') }));
let dataSync = null;
// a patient arrived for a session that has a therapist: tell that therapist's phone (hub routes it by therapistId)
const notifyArrival = (id) => { try { if (!linkInst) return; const r = db.get('SELECT b.therapist_id tid,b.time tm,b.date dt,p.name pn FROM bookings b LEFT JOIN patients p ON p.id=b.patient_id WHERE b.id=?', Number(id)); if (r && r.tid && r.dt === svc.today()) link().event('arrival', { type: 'arrival', title: 'مراجع بانتظارك', body: (r.pn || '') + (r.tm ? ' - ' + r.tm : ''), therapistId: r.tid }, true); } catch { /* push is best effort */ } };
let linkInst = null; const link = () => linkInst || (linkInst = require('./link').create({ hubUrl: cfg.hubUrl || '', blank: () => { try { return db.settings().doctorQueue?.blankSlots; } catch { return 0; } }, getToken: linkGetToken, syncCenter: () => linkInfo.center, fetchFn: fetch, syncEngine: (() => { const eng = dataSync || (dataSync = require('../core/sync').create({ db, center: () => linkInfo.center, request: (...a) => link().syncRequest(...a), onStatus: (st) => emit('sync:state', st) })); return new Proxy(eng, { get: (t, k) => (typeof t[k] !== 'function' || k === 'stop' ? t[k] : (...a) => (replOn() ? (k === 'status' ? { state: 'replication', queued: 0 } : Promise.resolve({ ok: false, code: 'REPL_ACTIVE' })) : t[k](...a))) }); })(), handle: (m, p, b) => callApi().internal(m, p, b), command: linkCommand, onRep, onCfg: (b) => { try { if (replOn()) return; cfgsync().onBundle(b); cfgsync().tick(); } catch { /* optional */ } }, snapshot: () => (db && svc ? svc.listDoctors().filter((d) => d.active !== 0).map((d) => ({ id: d.id, name: d.name, start: d.start, end: d.end, days_off: d.days_off, est_min: d.est_min, schedule: d.schedule || null })) : null), name: () => require('os').hostname(), version: () => pkg.version, onState: (st) => { emit('link:state', st); try { if (replOn()) { if (st.state === 'online') repl().start(); else repl().stop(); } } catch { /* optional */ } } }));
const linkSync = () => { const c = linkCfg(); if (!cfg.hubUrl || !c.enabled || !cache.account || !cache.account.session) return link().stop(); link().start(); };
const perms = require('../core/perms');
const allowed = (name, args) => { const mine = actor ? svc._perms(actor) : []; return perms.sysMissing(name, args, (k) => mine.includes(k)); };
const denied = (need) => Object.assign(new Error('FORBIDDEN'), { code: 'FORBIDDEN', need });
const msStart = async () => { const c = msCfg(); if (!c.enabled) { await microsip().stop(); return microsip().status(); } return microsip().start(c.port); };
const msExe = () => require('./microsip').findExe(msCfg().path);
const cache = { account: null };
const emit = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };

// Device fingerprint. It used to run `reg` + three PowerShell/WMI calls SYNCHRONOUSLY before the window existed: right after a reboot WMI/PowerShell
// need 10-30 s to wake up, so the app looked frozen or "did not open". Now: cached on disk, otherwise computed in the background after the window is up.
const fpCacheFile = () => path.join(dataDir(), 'fp-cache.json');
let fpPromise = null;
function ensureFp() {
  if (fpInfo) return Promise.resolve(fpInfo);
  return fpPromise || (fpPromise = getFingerprintAsync().then((r) => { fpInfo = r; try { fs.writeFileSync(fpCacheFile(), JSON.stringify({ ...r, host: require('os').hostname() })); } catch { /* ignore */ } return r; }));
}
// Older versions kept the data next to the program (an installer replaces that folder). So before every update we keep a safe copy in the user profile
// (VACUUM INTO = consistent copy of the live DB), and on start we put it back if the database file is gone.
const backupDir = () => path.join(app.getPath('userData'), 'update-backup');
function backupForUpdate() {
  try {
    const d = backupDir(); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
    db.h.exec(`VACUUM INTO '${path.join(d, 'caredesk.sqlite').replace(/'/g, "''")}'`);
    const fd = path.join(dataDir(), 'fonts'); if (fs.existsSync(fd)) fs.cpSync(fd, path.join(d, 'fonts'), { recursive: true });
    fs.writeFileSync(path.join(d, 'ok.json'), JSON.stringify({ ts: Date.now(), version: app.getVersion() })); return true;
  } catch (e) { report('E901', 'update backup: ' + String(e && e.message).slice(0, 150)); return false; }
}
function restoreIfMissing() {
  try {
    const d = backupDir(); const dst = path.join(dataDir(), 'caredesk.sqlite');
    if (fs.existsSync(dst) || !fs.existsSync(path.join(d, 'ok.json')) || !fs.existsSync(path.join(d, 'caredesk.sqlite'))) return false;
    fs.copyFileSync(path.join(d, 'caredesk.sqlite'), dst); if (fs.existsSync(path.join(d, 'fonts'))) fs.cpSync(path.join(d, 'fonts'), path.join(dataDir(), 'fonts'), { recursive: true }); return true;
  } catch { return false; }
}
function boot() {
  migrateLegacyData(); restoreIfMissing();
  db = new DB(path.join(dataDir(), 'caredesk.sqlite')); svc = new Service(db); svc.onEvent = (a, e, i, d) => { if (a === 'arrive' && e === 'booking') notifyArrival(i); if (/^(catalog|settings)\./.test(a)) setTimeout(() => { try { if (!replOn()) cfgsync().tick(); } catch { /* link off */ } }, 1500); if (replOn()) { clearTimeout(replT); replT = setTimeout(() => { try { repl().push(); } catch { /* link off */ } }, 800); } }; setInterval(() => { try { if (linkCfg().enabled && !replOn()) cfgsync().tick(); } catch { /* optional */ } }, 60000); try { if (replOn()) repl().resume(); } catch { /* optional */ } setInterval(() => { try { if (replOn() && linkInst) { const e = repl(); e.push(); if (++replN % 12 === 0) e.pull(); } } catch { /* optional */ } }, 5000);
  if (PAID) fpInfo = getFingerprint(); // paid mode seals the licence to the machine and needs it at once
  else { try { const c = JSON.parse(fs.readFileSync(fpCacheFile(), 'utf8')); if (c && c.fp && c.host === require('os').hostname()) fpInfo = { fp: c.fp, parts: c.parts }; } catch { /* first run: computed later */ } }
  lic = new License({ db, fp: fpInfo ? fpInfo.fp : 'pending', publicKey: pubKey }); if (PAID) lic.ensureStarted();
  svc.getTier = () => (PAID ? lic.status().tier || 'trial' : 'max');
  cache.account = db.getSetting('account', null);
  rep = reporter.create(path.join(dataDir(), 'error-queue.json'), { version: pkg.version });
}
const licStatus = () => ({ ...(PAID ? lic.status() : { status: 'active', canUse: true, plan: 'community', tier: 'max', daysLeft: null, expiresAt: null, warn: false }), account: cache.account && { username: cache.account.username, email: cache.account.email, emailVerified: cache.account.emailVerified } });
const devInfo = async () => { const f = await ensureFp(); return { fp: f.fp, parts: f.parts, deviceName: require('os').hostname() }; };

async function heartbeat(force) {
  if (!PAID) return;
  if (!force && !lic.needsCheck(cfg.heartbeatHours * 3600000 || 21600000)) return;
  const prov = lic.blob && lic.blob.provisional ? lic.blob.provisional.startedAt : undefined;
  const res = await cloud.post(GAS(), { action: 'check', ...(await devInfo()), provisionalStart: prov });
  if (res.offline) return;
  lic.applyServer(res); emit('license:changed', licStatus());
}
// Gate: every data call requires a usable licence (self-locks offline when expired).
const gate = () => { if (PAID && !lic.status().canUse) { const e = new Error('LICENSE_LOCKED'); e.code = 'LICENSE_LOCKED'; throw e; } };
const wrap = (fn) => async (_e, ...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, code: e.code || 'ERR', error: String(e.message || e) }; } };

function localActor(name, role, perms) {
  let s = db.get('SELECT * FROM secretaries WHERE name=?', name);
  if (!s) { const id = svc.saveSecretary({ name, role, perms: perms || [] }, null); s = db.get('SELECT * FROM secretaries WHERE id=?', id); }
  return { id: s.id, name: s.name };
}

// barcode scanner card (see scanwin.js): keys come from this window, or from the optional global hook when enabled in Settings
let scanInst = null;
const scan = () => scanInst || (scanInst = require('./scanwin').create({ BrowserWindow, globalShortcut, screen, getWin: () => win, getSvc: () => svc, getActor: () => actor, emitMain: (ch, p) => emit(ch, p) }));
ipcMain.handle('cd:call', wrap((method, args) => {
  gate();
  if (method === 'loginSecretary') { const r = svc.loginSecretary(args || {}); if (r.ok) actor = { id: r.secretary.id, name: r.secretary.name }; return r; }
  if (method === 'logout') { actor = null; if (popInst) popInst.closeAll(); return true; }
  if (method === 'autoLogin') { // first run / single staff without PIN => straight in; otherwise renderer shows the picker
    const list = db.all('SELECT id,name,code_hash FROM secretaries WHERE active=1 ORDER BY id');
    if (!list.length) { actor = localActor('Admin', 'admin'); return { ok: true }; }
    if (list.length === 1 && !list[0].code_hash) { actor = { id: list[0].id, name: list[0].name }; return { ok: true }; }
    return { ok: false, pick: list.map((s) => ({ id: s.id, name: s.name })) };
  }
  if (method === 'whoami') return actor ? { actor, perms: svc._perms(actor), role: db.get('SELECT role FROM secretaries WHERE id=?', actor.id).role } : null;
  if (!actor && !['getSettings', 'getCatalog'].includes(method) && !(method === 'listSecretaries')) { const e = new Error('NOT_SIGNED_IN'); e.code = 'AUTH'; throw e; }
  if (method === 'listSecretaries') return db.all('SELECT id,name,role,active,(code_hash IS NOT NULL) has_code FROM secretaries WHERE active=1 ORDER BY id');
  if (!actor && method === 'getCatalog') return { ...svc.getCatalog(), secretaries: [] }; // the login screen never gets the staff records
  if (!actor && method === 'getSettings') { const s = svc.getSettings(); return s.ratingApi ? { ...s, ratingApi: { ...s.ratingApi, token: '' } } : s; }
  try { return svc.call(method, args, actor); } catch (e) { if (e && e.code === 'FORBIDDEN') { try { svc._log(actor, 'security.forbidden', 'call', method, {}); } catch { /* ignore */ } if (!/\.view$/.test(String(e.need || ''))) report('E803', 'Permission bypass attempt: ' + method); /* a screen that merely loads data the person may not see is not an attack */ } throw e; }
}));

// ---- cloud (accounts, licence) -----------------------------------------------------------
const CLOUD_SLOW = new Set(['oauthLogin', 'register', 'verifyEmail', 'resendCode', 'forgot', 'resetPassword', 'login']);
const CLOUD_PLAIN = new Set(['register', 'verifyEmail', 'resendCode', 'forgot', 'resetPassword', 'ping']);
ipcMain.handle('cd:cloud', wrap(async (action, args = {}) => {
  const body = { action, ...args, lang: db.settings().lang };
  if (!CLOUD_PLAIN.has(action)) { Object.assign(body, await devInfo()); if (cache.account && cache.account.session && !body.session) body.session = cache.account.session; }
  const res = await cloud.post(GAS(), body, CLOUD_SLOW.has(action) ? 60000 : 20000); // Apps Script cold starts / sending the e-mail can take 10-30 s
  if (res.ok && (action === 'login' || action === 'oauthLogin')) {
    const priorCenter = cache.account && cache.account.center;
    cache.account = { ...res.account, session: res.session, sub: res.sub }; db.setSetting('account', cache.account);
    if (linkInst) { link().stop(); linkInst = null; dataSync = null; }
    if (priorCenter !== cache.account.center) { db.setSetting('last_sync_cursor', 0); if (cache.account.center) db.setSetting('sync.center', cache.account.center); }
    if (res.token && PAID) lic.applyServer(res);
    const name = res.sub ? res.sub.id.split('@')[0] : res.account.username; const role = res.sub && res.sub.role === 'secretary' ? 'secretary' : 'admin'; actor = localActor(name, role, res.sub ? res.sub.perms : []);
    db.run('UPDATE secretaries SET role=? WHERE id=?', role, actor.id);
  } else if (PAID && res.ok && ['trialStart', 'redeem'].includes(action) && res.token) lic.applyServer(res);
  else if (res.ok && action === 'verifyEmail' && cache.account) { cache.account.emailVerified = true; db.setSetting('account', cache.account); }
  else if (PAID && !res.ok && res.code && !res.offline) { if (['TRIAL_USED', 'EXPIRED', 'REVOKED', 'DEVICE_LIMIT', 'BANNED'].includes(res.code)) lic.applyServer(res); }
  emit('license:changed', licStatus()); if (res.ok && (action === 'login' || action === 'oauthLogin')) linkSync();
  if (res.session) delete res.session; // session token stays in the main process
  return res;
}));

// ---- system helpers ----------------------------------------------------------------------
const FONT_EXT = /\.(ttf|otf|woff2?)$/i;
const fontsDir = () => { const d = path.join(dataDir(), 'fonts'); try { fs.mkdirSync(d, { recursive: true }); } catch { /* ignore */ } return d; };
// forms detached into their own windows (see popout.js)
let popInst = null;
const popouts = () => popInst || (popInst = require('./popout').create({ BrowserWindow, preload: path.join(__dirname, 'preload.js'), page: path.join(__dirname, '../renderer/index.html'), icon: ICON(),
  log: (m) => { try { fs.appendFileSync(path.join(dataDir(), 'health.log'), JSON.stringify({ t: new Date().toISOString(), ev: m }) + '\n'); } catch { /* ignore */ } },
  onChanged: (c) => { emit('data:changed', c); if (c.profile && win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } } }));
const SYS = {
  popOpen: (a) => { if (!actor) throw Object.assign(new Error('NOT_SIGNED_IN'), { code: 'AUTH' }); return popouts().open(a); },
  popData: (_a, sender) => popouts().data(sender), popPin: (a, sender) => popouts().pin(a, sender), popClose: (_a, sender) => popouts().close(sender), popChanged: (a, sender) => popouts().changed(a, sender),
  // user fonts (e.g. Zanjabeel.ttf, WastedVindey.otf): drop them in <data>/fonts, the file name is the font name
  customFonts: () => { const out = []; try { for (const f of fs.readdirSync(fontsDir()).filter((x) => FONT_EXT.test(x)).slice(0, 12)) { const fp = path.join(fontsDir(), f); if (fs.statSync(fp).size > 6 * 1024 * 1024) continue; const ext = f.split('.').pop().toLowerCase(); const mime = ext === 'woff2' ? 'font/woff2' : ext === 'woff' ? 'font/woff' : ext === 'otf' ? 'font/otf' : 'font/ttf'; out.push({ family: f.replace(FONT_EXT, '').replace(/[_-]+/g, ' ').trim(), url: `data:${mime};base64,` + fs.readFileSync(fp).toString('base64') }); } } catch { /* ignore */ } return out; },
  openFontsDir: () => { shell.openPath(fontsDir()); return true; },
  zoom: ({ f }, sender) => { if (!win || sender !== win.webContents) return 1; const z = Math.max(0.5, Math.min(2, Number(f) || 1)); if (win && !win.isDestroyed()) win.webContents.setZoomFactor(z); return z; },
  oauthAvailable: () => { const o = cfg.oauth || {}; return { google: !!o.googleClientId, microsoft: !!o.microsoftClientId }; },
  oauthToken: ({ provider }) => { const o = cfg.oauth || {}; return require('./oauth').getAccessToken({ provider, clientId: provider === 'google' ? o.googleClientId : o.microsoftClientId, clientSecret: provider === 'google' ? (o.googleClientSecret || '') : '', openExternal: (u) => shell.openExternal(u) }); },
  apiStatus: () => { return { ...callApi().status(), ...apiCfg(), keys: apiKeys().map((k) => ({ id: k.id, name: k.name, scopes: k.scopes, created: k.created, last: k.last || null })) }; },
  apiSet: async ({ enabled, port, lan }) => { const p = Number(port) || 3850; if (p < 1024 || p > 65535) throw Object.assign(new Error('BAD_PORT'), { code: 'BAD_PORT' }); const next = { enabled: !!enabled, port: p, lan: !!lan }; db.setSetting('s.callApi', next);
    try { await apiStart(); } catch (e) { db.setSetting('s.callApi', { ...next, enabled: false }); throw e; } return SYS.apiStatus(); },
  apiKeyCreate: ({ name, scopes }) => { const a = require('./callapi'); const sc = (scopes || []).filter((x) => a.SCOPES.includes(x)); const nm = String(name || '').trim().slice(0, 40); if (!nm || !sc.length) throw new Error('name and scopes required');
    const key = a.newKey(); const list = apiKeys(); list.push({ id: require('crypto').randomBytes(4).toString('hex'), name: nm, scopes: sc, hash: a.hashKey(key), created: Date.now() }); db.setSetting('apikeys', list); return { key, ...SYS.apiStatus() }; }, // the key is shown once, only its hash is stored
  scanStatus: () => { return scan().status(); },
  scanSet: ({ enabled, global }) => { svc.call('saveSettings', { patch: { scanEnabled: !!enabled, scanGlobal: !!global } }, actor); scan().apply(); return scan().status(); },
  scanAct: (a) => scan().act(a || {}),
  scanClose: () => { scan().hide(); return true; },
  scanTest: () => { scan().show({ found: false, code: 'TEST' }); return true; },
  tutGet: () => { const m = db.getSetting('tutorial.progress', {}) || {}; return m[actor ? actor.name : '_'] || null; },
  tutSet: ({ v }) => { const m = db.getSetting('tutorial.progress', {}) || {}; m[actor ? actor.name : '_'] = { i: Math.max(0, Number(v && v.i) || 0), done: !!(v && v.done) }; db.setSetting('tutorial.progress', m); return true; },
  pasteText: () => clipboard.readText().slice(0, 20000),
  copyText: ({ text }) => { clipboard.writeText(String(text == null ? '' : text).slice(0, 200000)); return true; }, // the system clipboard from the main process always works (navigator.clipboard needs focus/permission)
  linkStatus: () => { if (!actor) return { available: false, state: 'not_logged_in' }; if (!svc._perms(actor).includes('settings.system')) throw denied('settings.system'); return { available: !!cfg.hubUrl, enabled: linkCfg().enabled, signedIn: !!(cache.account && cache.account.session), center: linkInfo.center, error: linkInfo.error, role: db.getSetting('sync.role', 'primary'), sync: link().syncStatus(), ...link().status(), cfg: (() => { try { return cfgsync().status(); } catch { return null; } })() }; },
  replStatus: () => !actor ? { available: false, state: 'not_logged_in' } : ({ ...repl().status(), link: linkInst ? link().status().state : 'off', dev: repl().dev() }),
  replStart: async ({ role }) => {
    if (!['source', 'join'].includes(role)) throw Object.assign(new Error('BAD_ROLE'), { code: 'BAD_ROLE' }); if (replOn()) throw Object.assign(new Error('REPL_ALREADY_ON'), { code: 'REPL_ALREADY_ON' });
    if (!linkInst || link().status().state !== 'online') throw Object.assign(new Error('LINK_OFFLINE'), { code: 'LINK_OFFLINE' });
    const op = role === 'source' ? 'init' : 'join'; const ans = await replAsk(op, () => repl().begin(role)); if (ans.t === 'rep.err') throw Object.assign(new Error(ans.error), { code: ans.error });
    if (role === 'join') { const d = path.join(app.getPath('userData'), 'repl-backups'); fs.mkdirSync(d, { recursive: true }); db.snapshot(path.join(d, 'before-join-' + Date.now() + '.sqlite')); } // this PC's own data is replaced: keep a copy first
    db.setSetting('sync.suppress', true); repl().commit(role, ans.slot); if (role === 'join') db.setSetting('repl', { ...db.getSetting('repl', {}), joining: true }); return SYS.replStatus();
  },
  replOff: () => { repl().turnOff(false); db.setSetting('sync.suppress', false); return SYS.replStatus(); },
  replReset: async () => { if (!linkInst || link().status().state !== 'online') throw Object.assign(new Error('LINK_OFFLINE'), { code: 'LINK_OFFLINE' }); const ans = await replAsk('reset', () => link().send({ t: 'rep.reset', dev: repl().dev() })); if (ans.t === 'rep.err') throw Object.assign(new Error(ans.error), { code: ans.error }); if (replOn()) repl().turnOff(false); db.setSetting('sync.suppress', false); return SYS.replStatus(); },
  zkStatus: () => { return zk().status(); },
  zkScan: async () => { return zk().scan(); },
  zkTest: async ({ ip, port, commKey }) => { if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(String(ip || ''))) throw new Error('bad ip'); return zk().test({ ip, port: Number(port) || 4370, commKey: Number(commKey) || 0 }); },
  zkSaveDevices: async ({ devices }) => {
    const list = (Array.isArray(devices) ? devices : []).slice(0, 8).filter((d) => d && /^\d{1,3}(\.\d{1,3}){3}$/.test(String(d.ip || ''))).map((d, i) => ({ id: String(d.id || 'zk' + (i + 1) + '-' + String(d.ip).replace(/\./g, '-')), name: String(d.name || d.ip).slice(0, 40), ip: String(d.ip), port: Number(d.port) || 4370, commKey: Number(d.commKey) || 0 }));
    db.saveSettings({ zkDevices: list }); if (db.getSetting('zk.collector', false)) await zk().restart(); return zk().status();
  },
  zkPull: async ({ id }) => { return zk().pull(String(id)); },
  zkUsers: async ({ id }) => { return zk().users(String(id)); },
  zkCollector: async ({ on }) => { return zk().setCollector(!!on); },
  zkEnrollStart: async ({ kind, id }) => { return zk().enrollStart({ kind, id: Number(id) }); },
  zkEnrollCancel: async () => { return zk().enrollCancel(); },
  linkSet: ({ enabled }) => { db.setSetting('s.link', { enabled: !!enabled }); linkSync(); return SYS.linkStatus(); },
  syncRole: () => db.getSetting('sync.role', 'primary'),
  syncRoleSet: ({ role }) => { if (!['primary', 'receiver'].includes(role)) throw Object.assign(new Error('BAD_SYNC_ROLE'), { code: 'BAD_SYNC_ROLE' }); db.setSetting('sync.role', role); if (linkInst && cache.account && cache.account.session) link().syncNow().catch(() => {}); return role; },
  syncNow: async () => { if (!linkInst) return { ok: false, state: 'offline' }; return link().syncNow(); },
  apiKeyDelete: ({ id }) => { db.setSetting('apikeys', apiKeys().filter((k) => k.id !== id)); return SYS.apiStatus(); },
  msStatus: () => { const c = msCfg(); const exe = msExe(); return { ...microsip().status(), enabled: c.enabled, path: c.path, found: exe, port: c.port, prefix: c.prefix, ini: exe ? require('./microsip').iniPathFor(exe) : '' }; },
  msSet: async ({ enabled, path: p, port, prefix }) => { const old = msCfg(); const next = { enabled: !!enabled, path: String(p || '').slice(0, 400), port: Number(port) || 3848, prefix: String(prefix || '').replace(/\D/g, '').slice(0, 4) };
    if (next.path && !require('./microsip').isMicroSip(next.path)) throw Object.assign(new Error('BAD_PATH'), { code: 'BAD_PATH' }); db.setSetting('s.microsip', next);
    try { await msStart(); } catch (e) { db.setSetting('s.microsip', { ...next, enabled: false }); throw e; } return SYS.msStatus(); },
  msPick: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'MicroSIP', extensions: ['exe'] }] }); return r.canceled ? null : r.filePaths[0]; },
  msInstallHook: () => { const exe = msExe(); if (!exe) throw Object.assign(new Error('NO_MICROSIP'), { code: 'NO_MICROSIP' }); return microsip().installHook(exe); },
  msTest: ({ number }) => { onIncomingCall(String(number || '07700000000')); return true; },
  // remote support (HopToDesk Portable): <install>\Tools\HopToDeskPortable.exe in production, <repo>/tools in development
  remoteAssist: () => { const exe = app.isPackaged ? path.join(path.dirname(app.getPath('exe')), 'Tools', 'HopToDeskPortable.exe') : path.join(__dirname, '../../tools/HopToDeskPortable.exe');
    if (!fs.existsSync(exe)) throw Object.assign(new Error('NO_REMOTE_TOOL'), { code: 'NO_REMOTE_TOOL' });
    return new Promise((res, rej) => { try { const c = require('child_process').spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) }); c.once('error', (e) => rej(Object.assign(new Error('LAUNCH_FAILED'), { code: e.code === 'EACCES' || e.code === 'EPERM' ? 'BLOCKED' : 'LAUNCH_FAILED' }))); c.once('spawn', () => { c.unref(); res(true); }); } catch { rej(Object.assign(new Error('LAUNCH_FAILED'), { code: 'LAUNCH_FAILED' })); } }); },
  dial: async ({ phone }) => { const c = msCfg(); return require('./microsip').dial({ exe: msExe(), number: phone, prefix: c.prefix }); },
  phoneStatus: () => phone().status(),
  phoneSet: async ({ enabled, port }) => { const pl = phone(); db.setSetting('s.phoneLink', { enabled: !!enabled, port: Number(port) || 8765 }); if (enabled) await pl.start(Number(port) || 8765); else await pl.stop(); return pl.status(); },
  phonePin: () => phone().newPin(),
  devUnlock: ({ code }) => {
    if (Date.now() < devLockUntil) return { ok: false, locked: true };
    const ok = crypto.createHash('sha256').update('cd-dev-v1:' + String(code || '')).digest('hex') === DEV_HASH;
    if (ok) { devUntil = Date.now() + 30 * 60000; devFails = 0; return { ok: true }; }
    if (++devFails >= 5) { devFails = 0; devLockUntil = Date.now() + 10 * 60000; report('E802', 'Repeated wrong developer code'); } return { ok: false };
  },
  diagnose: ({ fix }) => { const res = diag.run(db, svc, { fix: !!fix, snapshotDir: path.join(dataDir(), 'safety') }); for (const f of res.findings) report(f.code, `${diag.byCode(f.code).en} (x${f.count})`, f.fixed); return { ...res, catalog: res.findings.map((f) => diag.byCode(f.code)) }; },
  reportError: ({ code, desc, solved }) => { report(String(code || 'E901').slice(0, 6), String(desc || '').slice(0, 300), !!solved); return true; },
  license: () => licStatus(),
  autostart: ({ on }) => { if (on !== undefined) app.setLoginItemSettings({ openAtLogin: !!on, args: ['--hidden'] }); return { on: app.getLoginItemSettings().openAtLogin }; },
  checkUpdates: async () => { const r = await queryLatest(); if (r.ok && r.newer && pending && pending.version === r.version) r.ready = true; return r; },
  downloadUpdate: async ({ url }) => { const f = await fetchInstaller(url, {}, (pct, got, total) => emit('update:progress', { pct, got, total })); emit('update:progress', { pct: 100, done: true }); return { file: path.basename(f) }; },
  installUpdate: () => applyUpdate(true),
  notices: async () => { if (!GAS()) return { ok: false, code: 'NO_SERVER' }; return cloud.post(GAS(), { action: 'notices' }, 10000); },
  edition: () => ({ paid: PAID, version: app.getVersion(), site: cfg.site, repo: cfg.githubRepo || '' }),
  heartbeat: async () => { await heartbeat(true); return licStatus(); },
  account: () => cache.account && { username: cache.account.username, email: cache.account.email, emailVerified: cache.account.emailVerified, sub: cache.account.sub },
  signOut: () => { if (linkInst) { link().stop(); linkInst = null; dataSync = null; } cache.account = null; if (popInst) popInst.closeAll(); actor = null; db.run("DELETE FROM settings WHERE key='account'"); return true; },
  devNet: ({ offline }) => { if (Date.now() > devUntil) { report('E802', 'devNet without unlock'); throw new Error('FORBIDDEN'); } cloud.setOffline(offline); return { offline: cloud.isOffline() }; },
  devState: () => ({ offline: cloud.isOffline() }),
  devtools: () => { if (Date.now() > devUntil) { report('E802', 'devtools requested without unlock'); throw new Error('FORBIDDEN'); } if (win && !win.isDestroyed()) win.webContents.openDevTools({ mode: 'detach' }); return true; },
  ratingApi: async ({ base, token, items }) => {
    const u = String(base || '').trim(); if (!/^https:\/\//.test(u)) return { ok: false, code: 'BAD_URL' };
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
    try { const r = await fetch(u.replace(/\/$/, '') + '/ratings/create', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ items }), signal: ctl.signal }); const j = await r.json().catch(() => ({})); return r.ok ? { ok: true, links: j.links || {} } : { ok: false, code: 'HTTP_' + r.status }; }
    catch { return { ok: false, code: 'OFFLINE' }; } finally { clearTimeout(tm); }
  },
  info: () => ({ version: pkg.version, site: cfg.site, fp: ((fpInfo && fpInfo.fp) || '').slice(0, 12), dataDir: dataDir(), oauth: cfg.oauth }),
  open: (url) => { if (!ALLOWED_EXTERNAL.test(String(url))) throw new Error('BLOCKED_URL'); return shell.openExternal(url); },
  whatsapp: ({ phone, text }) => { const s = db.settings(); return shell.openExternal(M.waUrl(phone, text, s.countryCode)); },
  barcodeSvg: ({ code }) => barcode.svg(String(code)),
  printers: async () => (await win.webContents.getPrintersAsync()).map((p) => ({ name: p.name, isDefault: p.isDefault })),
  print: ({ html, printer, paper, silent = false }) => new Promise((resolve, reject) => {
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => {
      const size = ['A4', 'A5'].includes(paper && paper.name) ? paper.name : { width: Math.round((paper?.w || 80) * 1000), height: Math.round((paper?.h || 200) * 1000) };
      w.webContents.print({ silent, deviceName: printer || undefined, printBackground: true, pageSize: size }, (ok, err) => { w.destroy(); ok ? resolve(true) : reject(new Error(err || 'PRINT_FAILED')); });
    }, reject);
  }),
  importPick: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Patients', extensions: ['csv', 'tsv', 'txt', 'json', 'vcf', 'sql', 'xlsx', 'db', 'sqlite', 'sqlite3'] }, { name: 'All', extensions: ['*'] }] }); if (r.canceled) return null;
    const st = fs.statSync(r.filePaths[0]); if (st.size > 60 * 1024 * 1024) throw new Error('FILE_TOO_BIG'); const p = require('../core/importer').parse(fs.readFileSync(r.filePaths[0]), path.basename(r.filePaths[0]));
    importCache = { rows: p.rows }; return { format: p.format, columns: p.columns, map: p.map, count: p.rows.length, preview: p.rows.slice(0, 6).map((x) => x.map((c) => (c == null ? '' : String(c).slice(0, 60)))), noHeader: p.noHeader, file: path.basename(r.filePaths[0]) };
  },
  importRun: ({ map, skipDuplicates }) => { if (!importCache) throw new Error('NO_IMPORT'); const I = require('../core/importer'); const patients = I.toPatients(importCache.rows, map || {}); importCache = null; return svc.call('importPatients', { patients, skipDuplicates: skipDuplicates !== false }, actor); },
  exportPatients: async ({ format }) => { const I = require('../core/importer'); const rows = svc.call('exportPatients', {}, actor); const out = I.exportAs(format, rows); const r = await dialog.showSaveDialog(win, { defaultPath: 'patients.' + out.ext, filters: [{ name: out.ext, extensions: [out.ext] }] }); if (r.canceled) return null; fs.writeFileSync(r.filePath, out.buffer); return { path: r.filePath, count: rows.length }; },
  exportBackup: async () => {
    const out = exportBackup(db, { accountId: cache.account ? cache.account.username : 'local', appVersion: pkg.version });
    const r = await dialog.showSaveDialog(win, { defaultPath: out.fileName, filters: [{ name: 'CareDesk backup', extensions: ['zip'] }] });
    if (r.canceled) return null; fs.writeFileSync(r.filePath, out.buffer); return r.filePath;
  },
  importBackup: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'CareDesk backup', extensions: ['zip'] }] });
    if (r.canceled) return null; const f = r.filePaths[0]; return importBackup(db, fs.readFileSync(f), path.basename(f));
  },
  pickFile: async ({ ext = ['sqlite', 'db'] } = {}) => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'File', extensions: ext }] }); return r.canceled ? null : r.filePaths[0]; },
  pickImage: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp'] }] }); if (r.canceled) return null; const f = r.filePaths[0]; const buf = fs.readFileSync(f); if (buf.length > 2e6) throw new Error('IMAGE_TOO_LARGE'); const ext = path.extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml'); return `data:image/${ext};base64,${buf.toString('base64')}`; },
  eclinicProbe: ({ path: p }) => eclinic.probe(p), eclinicAutoMap: ({ columns }) => eclinic.autoMap(columns),
  eclinicQuery: ({ q, limit }) => { const s = db.settings().eclinic; if (!s.enabled || !s.path) return []; return eclinic.query(s, { q, limit }); },
  win: ({ op }) => { if (op === 'min') win.minimize(); else if (op === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); else if (op === 'close') win.close(); return win.isMaximized(); }
};
const NEED_LICENSE = new Set(['whatsapp', 'print', 'exportBackup', 'importBackup', 'eclinicQuery', 'eclinicProbe', 'pickImage']);
ipcMain.handle('cd:sys', (e, ...a) => wrap((name, args) => {
  if (!SYS[name]) throw new Error('unknown sys ' + name); if (NEED_LICENSE.has(name)) gate();
  const need = allowed(name, args); if (need && !(name === 'signOut' && !actor)) { if (actor) { try { svc._log(actor, 'security.forbidden', 'sys', name, {}); } catch { /* ignore */ } } throw denied(need); } // signing out stays possible on the login screen
  return SYS[name](args || {}, e.sender);
})(e, ...a));

let tray = null; let quitting = false;
function makeTray() {
  if (tray) return; try {
    tray = new Tray(nativeImage.createFromPath(ICON()).resize({ width: 16, height: 16 })); tray.setToolTip('CareDesk');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'CareDesk', click: () => { win.show(); win.focus(); } }, { type: 'separator' }, { label: 'Exit / خروج', click: () => { quitting = true; app.quit(); } }]));
    tray.on('click', () => { win.show(); win.focus(); });
  } catch { tray = null; }
}
// ---- freeze protection (see watchdog.js): health log in the data folder, window probe + automatic reload, event-loop lag monitor ----
let dogInst = null;
const dog = () => dogInst || (dogInst = require('./watchdog').create({
  file: path.join(dataDir(), 'health.log'), win: () => (win && !win.isDestroyed() && !win.webContents.isLoading() ? win : null),
  probe: () => win.webContents.executeJavaScript('document.readyState', false),
  reload: () => { if (win && !win.isDestroyed()) win.webContents.reload(); }, crash: () => { if (win && !win.isDestroyed()) win.webContents.forcefullyCrashRenderer(); },
  memory: () => { const m = process.memoryUsage(); let rend = 0; try { rend = app.getAppMetrics().reduce((a, x) => a + ((x.memory && x.memory.workingSetSize) || 0), 0) >> 10; } catch { /* ignore */ } return { rssMB: Math.round(m.rss / 1048576), heapMB: Math.round(m.heapUsed / 1048576), appMB: rend }; },
}));
// Start-up window with the animated logo. Test builds only until it is approved: stable builds start exactly as before.
let splash = null, splashAt = 0;
const splashWanted = () => (isPre(app.getVersion()) || process.env.CAREDESK_SPLASH === '1') && !process.argv.includes('--hidden');
function showSplash(then) {
  splash = new BrowserWindow({ width: 440, height: 360, frame: false, resizable: false, maximizable: false, fullscreenable: false, center: true, show: false, backgroundColor: '#051F20', title: 'CareDesk', icon: ICON(), webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  let went = false; const go = () => { if (went) return; went = true; splashAt = Date.now(); then(); };
  splash.once('ready-to-show', () => { splash.show(); setTimeout(go, 120); }); // one painted frame before the database work blocks this process
  splash.on('closed', () => { splash = null; });
  setTimeout(go, 1500); // never hold the app back because of the splash
  splash.loadFile(path.join(__dirname, '../renderer/splash.html'), { query: { v: app.getVersion() } });
}
// show the main window once the logo has had its moment
function reveal() {
  if (!win || win.isDestroyed()) return;
  setTimeout(() => { if (!win || win.isDestroyed()) return; win.show(); if (splash && !splash.isDestroyed()) splash.destroy(); }, splash ? Math.max(0, 1900 - (Date.now() - splashAt)) : 0);
}
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1080, minHeight: 680, frame: false, show: false, backgroundColor: '#051F20', title: 'CareDesk',
    icon: ICON(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, backgroundThrottling: false }
  });
  const hiddenStart = process.argv.includes('--hidden'); win.once('ready-to-show', () => { if (!hiddenStart) reveal(); });
  setTimeout(() => { if (!hiddenStart && win && !win.isDestroyed() && !win.isVisible()) { win.show(); if (splash && !splash.isDestroyed()) splash.destroy(); } }, splashAt ? 8000 : 3000); // never stay invisible, even if the first paint is late
  win.on('closed', () => { if (popInst) popInst.closeAll(); }); // detached forms never outlive the app
  win.on('session-end', () => { sessionEnding = true; }); // Windows is shutting down: never start an installer now
  win.on('minimize', () => { try { if (svc.getSettings().backgroundOnMinimize) { win.hide(); makeTray(); } } catch { /* ignore */ } });
  win.on('close', (e) => { try { if (!quitting && svc.getSettings().backgroundOnClose) { e.preventDefault(); win.hide(); makeTray(); } } catch { /* ignore */ } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (ALLOWED_EXTERNAL.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // developer tools only through the code-protected panel: native shortcuts are blocked, any other opening is closed and reported
  win.webContents.on('before-input-event', (e, i) => { try { scan().onInput(e, i); } catch { /* the scanner never blocks typing */ } const k = String(i.key || '').toLowerCase(); if (i.type === 'keyDown' && i.control && i.shift && !i.alt && i.code === 'KeyD') { e.preventDefault(); emit('diag:open'); return; } if (i.type === 'keyDown' && (k === 'f12' || (i.control && i.shift && ['i', 'j', 'c'].includes(k)))) { e.preventDefault(); if (win.webContents.isDevToolsOpened() && Date.now() > devUntil) win.webContents.closeDevTools(); } });
  win.webContents.on('devtools-opened', () => { if (Date.now() > devUntil) { try { win.webContents.closeDevTools(); } catch { /* ignore */ } report('E802', 'devtools opened outside the unlock flow'); } });
  win.webContents.on('render-process-gone', (_e, d) => { report('E901', 'renderer process gone: ' + (d && d.reason)); dog().onGone(d && d.reason); });
  win.on('unresponsive', () => { try { fs.appendFileSync(path.join(dataDir(), 'health.log'), JSON.stringify({ t: new Date().toISOString(), ev: 'window-unresponsive' }) + '\n'); } catch { /* ignore */ } });
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

process.on('uncaughtException', (e) => { try { report('E901', 'main: ' + String(e && e.message).slice(0, 200)); } catch { /* ignore */ } });
// Release builds ship config/integrity.json (sha256 of every app source file, made by scripts/make-integrity.js). A mismatch means the code was edited after build.
function verifyIntegrity() {
  try {
    if (!app.isPackaged || cfg.integrity === 'off') return true; const f = path.join(__dirname, '../../config/integrity.json'); if (!fs.existsSync(f)) return true;
    const want = JSON.parse(fs.readFileSync(f, 'utf8')); const root = path.join(__dirname, '../..'); const bad = [];
    for (const [rel, h] of Object.entries(want.files || {})) { let got = ''; try { got = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex'); } catch { got = 'missing'; } if (got !== h) bad.push(rel); }
    if (!bad.length) return true;
    report('E801', 'Modified files: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ' +' + (bad.length - 5) : ''));
    if (cfg.integrity === 'warn') return true;
    dialog.showErrorBox('CareDesk', 'تم اكتشاف تعديل في ملفات التطبيق. أعد تثبيته من المصدر الرسمي. بياناتك لم تتأثر.\nApplication files were modified. Please reinstall from the official source. Your data is safe.'); app.quit(); return false;
  } catch { return true; }
}
app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); if (!win.isVisible()) win.show(); win.focus(); } }); // a copy hidden in the tray must come back when the user starts the app again
app.whenReady().then(() => {
  setTimeout(() => { apiStart().catch(() => {}); linkSync(); }, 4000);
  setTimeout(() => { msStart().catch(() => {}); }, 3500); // softphone bridge (only listens when enabled in Settings)
  setTimeout(() => { try { const pl = db.settings().phoneLink; if (pl && pl.enabled) phone().start(pl.port).catch(() => {}); } catch { /* ignore */ } }, 3000);
  Menu.setApplicationMenu(null);
  session.defaultSession.webRequest.onHeadersReceived((d, cb) => cb({ responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': ["default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"] } }));
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'clipboard-read' || p === 'clipboard-sanitized-write'));
  const open = () => { boot(); createWindow(); try { scan().apply(); } catch { /* ignore */ } try { powerSaveBlocker.start('prevent-app-suspension'); dog().start(); } catch { /* ignore */ } };
  if (splashWanted()) showSplash(() => { try { open(); } catch (e) { if (splash && !splash.isDestroyed()) splash.destroy(); throw e; } }); else open();
  setTimeout(() => { if (!verifyIntegrity()) return; }, 2500); // file-integrity scan after the window is up (it reads every source file: slow on a cold disk with antivirus)
  setTimeout(() => { ensureFp().catch(() => {}); }, 1500); // device fingerprint in the background (cached after the first run)
  setTimeout(() => { try { if (!pending) fs.rmSync(UPD_FILE(), { force: true }); } catch { /* ignore */ } }, 15000); // leftover installer from a finished update
  setTimeout(autoUpdateTick, 25000); setInterval(autoUpdateTick, 4 * 3600 * 1000);
  setTimeout(flushReports, 6000); setInterval(flushReports, 30 * 60000);
  setTimeout(() => { try { if (db.getSetting('zk.collector', false)) zk().start(); } catch (e) { report('E0ZK', 'zk start: ' + e.message); } }, 8000); // fingerprint terminals (only on the PC chosen as collector)
  setTimeout(() => heartbeat(false), 3000); setInterval(() => heartbeat(false), 30 * 60000);
  setTimeout(() => { try { svc._linkDoctorPatients(); svc._expireNotifications(); } catch { /* ignore */ } }, 4000); // old doctor bookings get their patient file, stale alerts leave the bell
  // sweep walks every active patient (synchronously): once at start-up, then when the day changes or after 3 hours, never every few minutes
  let sweptDay = '', sweptAt = 0; setInterval(() => { try { const d = new Date().toDateString(); if (d === sweptDay && Date.now() - sweptAt < 3600000) return; if (!PAID || lic.status().canUse) { sweptDay = d; sweptAt = Date.now(); const r = svc.sweep({}, { name: 'system' }); if (r && (r.warned || r.dropped)) emit('notify', r); } } catch { /* ignore */ } }, 15 * 60000);
});
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch { /* ignore */ } });
app.on('quit', () => { try { msInst && msInst.stop(); } catch { /* ignore */ } try { dogInst && dogInst.stop(); } catch { /* ignore */ }
   try { dropHeldBack(db.settings().updateChannel); } catch { /* db already closed: keep what was checked last */ }
   if (pending && !applying && !sessionEnding) applyUpdate(false); }); // closed by the user -> install the downloaded update silently
app.on('window-all-closed', () => { try { db && db.close(); } catch { /* ignore */ } app.quit(); });

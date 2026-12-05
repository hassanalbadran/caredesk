'use strict';
// Plane (open-source project management) bridge. CareDesk stays the source of truth; Plane is the therapists' task board.
// Pure logic: `fetch` is injected so everything is testable without a network.
const { toMin, fromMin, dow, addDays } = require('./util');

const DEF = { enabled: false, baseUrl: 'https://api.plane.so', workspace: '', projectId: '', apiKey: '', webhookSecret: '', states: { waiting: '', arrived: '', inSession: '', done: '' }, users: {}, secretaryUser: '', graceMin: 10, waitAlertMin: 10, minFreeMin: 30, name: '', therapists: [], dayList: true };
const AR = { waiting: 'بانتظار الحضور', arrived: 'وصل المريض', inSession: 'قيد الجلسة', done: 'مكتملة' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

class Plane {
  constructor(svc, { fetch: f = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, perMin = 55, key = 'plane', id = 'main', owner = () => true } = {}) {
    this.key = key; this.id = id; this.owner = owner; this.svc = svc; this.db = svc.db; this.f = f; this.sleep = sleep; this.now = now; this.cap = perMin; this.lowCap = Math.max(5, Math.floor(perMin * 0.6)); // Plane allows 60/min: live actions may use ~55, bulk work only ~33 so a 50-patient morning never starves a real arrival
    this.q = { high: [], low: [] }; this.win = []; this.lastAt = 0; this.pumping = false;
    this.db.h.exec(`CREATE TABLE IF NOT EXISTS plane_items(booking_id INTEGER PRIMARY KEY, item_id TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'waiting', assignee TEXT);
CREATE TABLE IF NOT EXISTS plane_lists(k TEXT PRIMARY KEY, item_id TEXT NOT NULL, acct TEXT);
CREATE TABLE IF NOT EXISTS plane_events(id TEXT PRIMARY KEY, ts INTEGER);
CREATE TABLE IF NOT EXISTS late_log(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, date TEXT NOT NULL, booking_id INTEGER, therapist_id INTEGER, kind TEXT NOT NULL, minutes INTEGER, text TEXT NOT NULL, UNIQUE(booking_id,kind));
CREATE TABLE IF NOT EXISTS day_snapshots(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, date TEXT NOT NULL, reason TEXT, data TEXT NOT NULL);`);
    try { this.db.h.exec("ALTER TABLE plane_items ADD COLUMN acct TEXT DEFAULT 'main'"); } catch { /* column exists */ }
  }
  cfg() { const c = this.db.getSetting(this.key, {}) || {}; return { ...DEF, ...c, states: { ...DEF.states, ...(c.states || {}) }, users: c.users || {} }; }
  saveCfg(p) { const c = this.cfg(); const n = { ...c, ...p, states: { ...c.states, ...(p.states || {}) }, users: p.users ? { ...p.users } : c.users }; this.db.setSetting(this.key, n); return n; }
  ready() { const c = this.cfg(); return !!(c.enabled && c.workspace && c.projectId && c.apiKey); }

  // ---- HTTP: one shared budget (60/min). 'high' = a person is waiting (arrival, setup); 'low' = bulk (morning list). Never more than the budget, 429 => wait and retry.
  wsReq(method, path, body, pri = 'high') { return new Promise((ok, bad) => { this.q[pri === 'low' ? 'low' : 'high'].push({ method, path, body, ok, bad, tries: 0 }); this._pump(); }); }
  req(method, path, body, pri) { return this.wsReq(method, `projects/${this.cfg().projectId}/${path}`, body, pri); }
  budget() { const t = this.now(); return { usedLastMinute: this.win.filter((x) => t - x < 60000).length, limit: this.cap, queued: this.q.high.length + this.q.low.length }; }
  async _pump() {
    if (this.pumping) return; this.pumping = true;
    try {
      while (this.q.high.length || this.q.low.length) {
        const hi = this.q.high.length > 0; const t = this.now(); this.win = this.win.filter((x) => t - x < 60000); const cap = hi ? this.cap : this.lowCap;
        if (this.win.length >= cap) { await this.sleep(this.win[0] + 60000 - t + 50); continue; }
        const gap = this.lastAt + 60000 / cap - t; if (gap > 0) { await this.sleep(gap); if ((this.q.high.length > 0) !== hi) continue; } // a live request may have arrived while waiting
        const it = (hi ? this.q.high : this.q.low).shift(); this.lastAt = this.now(); this.win.push(this.lastAt);
        try { it.ok(await this._do(it)); } catch (e) {
          if (e.status === 429 && it.tries++ < 3) { (hi ? this.q.high : this.q.low).unshift(it); await this.sleep(e.retryAfter || 30000); } else it.bad(e);
        }
      }
    } finally { this.pumping = false; }
  }
  async _do({ method, path, body }) {
    const c = this.cfg(); const url = `${c.baseUrl.replace(/\/+$/, '')}/api/v1/workspaces/${c.workspace}/${path}`;
    const r = await this.f(url, { method, headers: { 'X-API-Key': c.apiKey, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch { /* non-json */ }
    if (!r.ok) { const e = new Error('PLANE_' + r.status + (j && (j.error || j.detail) ? ': ' + (j.error || j.detail) : '')); e.status = r.status; const ra = r.headers && r.headers.get && Number(r.headers.get('retry-after')); e.retryAfter = ra ? ra * 1000 : 0; throw e; }
    return j;
  }

  // ---- Arabic text ----
  title(b) { return `${b.patient_name} — ${b.time}${b.type_name ? ' — ' + b.type_name : ''}`; }
  html(b) {
    const rows = [['المريض', b.patient_name], ['الوقت', `${b.time} – ${b.end_time}`], ['نوع الجلسة', b.type_name], ['الجهاز', b.device_name], ['المعالج', b.therapist_name], ['الجلسة', b.seq && b.total ? `${b.seq} من ${b.total}` : ''], ['ملاحظة', b.note]].filter((r) => r[1]);
    return '<div dir="rtl">' + rows.map(([k, v]) => `<p><b>${k}:</b> ${esc(v)}</p>`).join('') + '</div>';
  }
  _row(id) { return this.db.get('SELECT b.*,p.name patient_name,t.name type_name,d.name device_name,th.name therapist_name FROM bookings b JOIN patients p ON p.id=b.patient_id LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE b.id=?', id); }
  _day(date, scoped = false) { const rows = this.db.all("SELECT b.id FROM bookings b WHERE b.date=? AND b.status!='cancelled' ORDER BY b.time", date).map((r) => this._row(r.id)); return scoped ? rows.filter((b) => this.owner(b.therapist_id)) : rows; }

  // ---- 00:00: push the day's list (unassigned, "waiting" => therapists see nothing yet) ----
  async morning(date = this.svc.today()) {
    if (this.id === 'main') { this.snapshot(date, 'morning'); this.dayOffCheck(date); } const out = { created: 0, skipped: 0, errors: 0, lists: 0 };
    if (!this.ready()) return out; const c = this.cfg();
    for (const b of this._day(date, true)) {
      if (this.db.get('SELECT 1 x FROM plane_items WHERE booking_id=?', b.id)) { out.skipped++; continue; }
      try {
        const it = await this.req('POST', 'work-items/', { name: this.title(b), description_html: this.html(b), state: c.states.waiting || undefined, external_id: String(b.id), external_source: 'caredesk' }, 'low');
        this.db.run('INSERT INTO plane_items(booking_id,item_id,state,acct) VALUES(?,?,?,?)', b.id, it.id, 'waiting', this.id); out.created++;
      } catch (e) { out.errors++; this.svc._notify('plane_error', { bookingId: b.id, error: String(e.message).slice(0, 120), date }); }
    }
    if (c.dayList) { const ids = [...new Set(this._day(date, true).map((b) => b.therapist_id).filter(Boolean))]; for (const tid of ids) { try { if (await this.sendList(tid, 'day', date, 'low')) out.lists++; } catch { out.errors++; } } }
    return out;
  }
  // ---- a therapist's own list (day or week) as ONE work item assigned to him; refreshed when patients arrive so it always shows who is here ----
  _listRows(tid, kind, date) {
    const days = kind === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(date, i)) : [date];
    return days.map((d) => ({ date: d, rows: this._day(d).filter((b) => b.therapist_id === tid) }));
  }
  listHtml(tid, kind, date) {
    const MARK = { booked: '⏳', arrived: '🟡 حضر', in_session: '🔵 قيد الجلسة', attended: '✅ انتهت', missed: '❌ غاب' }; const t = this.db.get('SELECT name FROM therapists WHERE id=?', tid);
    const days = this._listRows(tid, kind, date).filter((d) => d.rows.length || kind === 'day');
    const body = days.map((d) => `<h3>${esc(d.date)}</h3>` + (d.rows.length ? '<ol>' + d.rows.map((b) => `<li><b>${esc(b.time)}</b> — ${esc(b.patient_name)}${b.type_name ? ' — ' + esc(b.type_name) : ''}${b.device_name ? ' (' + esc(b.device_name) + ')' : ''} ${MARK[b.status] || ''}</li>`).join('') + '</ol>' : '<p>لا جلسات</p>')).join('');
    return { name: `${kind === 'week' ? 'قائمة الأسبوع' : 'قائمة اليوم'} — ${t ? t.name : ''} — ${date}`, html: `<div dir="rtl">${body}</div>`, count: days.reduce((n, d) => n + d.rows.length, 0) };
  }
  async sendList(tid, kind = 'day', date = this.svc.today(), pri = 'high') {
    if (!this.ready() || !this.owner(tid)) return false; const c = this.cfg(); const L = this.listHtml(tid, kind, date); if (!L.count) return false; const k = `${tid}:${kind}:${date}`; const have = this.db.get('SELECT item_id FROM plane_lists WHERE k=?', k); const user = c.users[tid];
    if (have) { await this.req('PATCH', `work-items/${have.item_id}/`, { name: L.name, description_html: L.html }, pri); return true; }
    const it = await this.req('POST', 'work-items/', { name: L.name, description_html: L.html, assignees: user ? [user] : undefined, external_id: 'list:' + k, external_source: 'caredesk' }, pri);
    this.db.run('INSERT OR REPLACE INTO plane_lists(k,item_id,acct) VALUES(?,?,?)', k, it.id, this.id); if (!user) this.svc._notify('plane_no_user', { therapistId: tid }); return true;
  }
  async refreshList(tid, date = this.svc.today()) { const k = `${tid}:day:${date}`; if (this.db.get('SELECT 1 x FROM plane_lists WHERE k=?', k)) { try { await this.sendList(tid, 'day', date, 'low'); } catch { /* next refresh */ } } }

  // ---- arrival = "send to therapist": assign + state, Plane notifies the assignee ----
  async arrived(bookingId) {
    const b = this._row(bookingId); if (!b || !this.ready()) return false; const c = this.cfg(); let it = this.db.get('SELECT * FROM plane_items WHERE booking_id=?', bookingId);
    const user = b.therapist_id && c.users[b.therapist_id];
    if (!it) { const n = await this.req('POST', 'work-items/', { name: this.title(b), description_html: this.html(b), external_id: String(b.id), external_source: 'caredesk' }); this.db.run('INSERT INTO plane_items(booking_id,item_id,state,acct) VALUES(?,?,?,?)', b.id, n.id, 'waiting', this.id); it = { item_id: n.id }; }
    const patch = { state: c.states.arrived || undefined }; if (user) patch.assignees = [user];
    await this.req('PATCH', `work-items/${it.item_id}/`, patch);
    this.db.run("UPDATE plane_items SET state='arrived',assignee=? WHERE booking_id=?", user || null, bookingId); this.refreshList(b.therapist_id, b.date); if (!user) this.svc._notify('plane_no_user', { therapistId: b.therapist_id, bookingId }); return true;
  }
  async setState(bookingId, key) {
    const it = this.db.get('SELECT * FROM plane_items WHERE booking_id=?', bookingId); const c = this.cfg(); if (!it || !this.ready() || !c.states[key]) return false;
    await this.req('PATCH', `work-items/${it.item_id}/`, { state: c.states[key] }); this.db.run('UPDATE plane_items SET state=? WHERE booking_id=?', key, bookingId); return true;
  }
  // wired to Service._log events
  async onEvent(action, entity, id) {
    if (entity !== 'booking' || !this.ready()) return;
    const bid = Number(id); const map = { arrive: () => this.arrived(bid), 'timer.start': () => this.setState(bid, 'inSession'), 'timer.finish': () => this.setState(bid, 'done') };
    if (map[action]) { try { await map[action](); } catch (e) { this.svc._notify('plane_error', { bookingId: bid, error: String(e.message).slice(0, 120), date: this.svc.today() }); } }
    if (['arrive', 'timer.start', 'timer.finish', 'booking.move', 'booking.update'].includes(action)) this.snapshot(this.svc.today(), action);
  }
  // ---- webhook (Plane -> CareDesk): therapist changes the state in Plane ----
  webhook(p, actor = null) {
    const eid = p && (p.event_id || p.id); if (eid) { if (this.db.get('SELECT 1 x FROM plane_events WHERE id=?', String(eid))) return { ok: true, duplicate: true }; this.db.run('INSERT INTO plane_events(id,ts) VALUES(?,?)', String(eid), this.svc.now()); }
    const d = (p && p.data) || {}; const itemId = d.id; const st = d.state && typeof d.state === 'object' ? d.state.id : d.state; if (!itemId || !st) return { ok: true, ignored: true };
    const it = this.db.get('SELECT * FROM plane_items WHERE item_id=?', itemId); if (!it) return { ok: true, ignored: true }; const c = this.cfg();
    const key = Object.keys(c.states).find((k) => c.states[k] && c.states[k] === st); if (!key || key === it.state) return { ok: true, ignored: true };
    const b = this.db.get('SELECT status FROM bookings WHERE id=?', it.booking_id); if (!b) return { ok: true, ignored: true };
    this.db.run('UPDATE plane_items SET state=? WHERE booking_id=?', key, it.booking_id); const A = actor || { name: 'Plane' };
    if (key === 'inSession' && b.status !== 'in_session' && b.status !== 'attended') { this.svc.startTimer({ id: it.booking_id }, A); return { ok: true, action: 'start' }; }
    if (key === 'done' && b.status !== 'attended') { this.svc.finishSession({ id: it.booking_id }, A); return { ok: true, action: 'finish' }; }
    if (key === 'arrived' && b.status === 'booked') { this.svc.markArrived({ id: it.booking_id }, A); return { ok: true, action: 'arrive' }; }
    return { ok: true, ignored: true };
  }

  // ---- therapist day off -> alert + reassignment ----
  offToday(date) { return this.db.all('SELECT * FROM therapists WHERE active=1').filter((t) => { const days = JSON.parse(t.days || '[]'); return days.length && !days.includes(dow(date)); }).map((t) => ({ id: t.id, name: t.name, bookings: this.db.all("SELECT id FROM bookings WHERE therapist_id=? AND date=? AND status IN ('booked','arrived')", t.id, date).map((r) => r.id) })).filter((x) => x.bookings.length); }
  dayOffCheck(date = this.svc.today()) { const r = this.offToday(date); for (const x of r) this.svc._notify('therapist_off', { therapistId: x.id, therapist: x.name, count: x.bookings.length, date, text: `اليوم المعالج ${x.name} في إجازة — عنده ${x.bookings.length} مريض` }); return r; }
  // choices for each booking: therapists that are free at that time
  reassignOptions(date, therapistId) {
    const ids = this.db.all("SELECT id FROM bookings WHERE therapist_id=? AND date=? AND status IN ('booked','arrived')", therapistId, date).map((r) => r.id); const ths = this.db.all('SELECT * FROM therapists WHERE active=1 AND id!=?', therapistId).filter((t) => { const d = JSON.parse(t.days || '[]'); return !d.length || d.includes(dow(date)); });
    return ids.map((id) => { const b = this._row(id); return { id, patient: b.patient_name, time: b.time, options: ths.filter((t) => this.svc.slotCheck({ date, time: b.time, typeId: b.type_id, deviceId: b.device_id, therapistId: t.id, patientId: b.patient_id, ignoreId: id }).ok).map((t) => ({ id: t.id, name: t.name })) }; });
  }
  reassign({ ids, toTherapistId }, actor) { const res = { moved: [], failed: [] }; for (const id of ids) { try { this.svc.updateBooking({ id, therapistId: toTherapistId }, actor); res.moved.push(id); } catch (e) { res.failed.push({ id, error: e.message }); } } return res; }

  // ---- free time per therapist ----
  freeSlots(date, minLen = this.cfg().minFreeMin) {
    const s = this.svc.getSettings(); const h = s.hours[dow(date)]; if (!h || !h.on) return []; const out = [];
    for (const t of this.db.all('SELECT * FROM therapists WHERE active=1')) {
      const d = JSON.parse(t.days || '[]'); if (d.length && !d.includes(dow(date))) continue; let cur = toMin(t.start || h.open); const end = toMin(t.end || h.close); const gaps = [];
      const busy = this.db.all("SELECT time,end_time FROM bookings WHERE therapist_id=? AND date=? AND status!='cancelled' ORDER BY time", t.id, date);
      for (const b of busy) { const a = toMin(b.time); if (a - cur >= minLen) gaps.push({ start: fromMin(cur), end: fromMin(a) }); cur = Math.max(cur, toMin(b.end_time)); }
      if (end - cur >= minLen) gaps.push({ start: fromMin(cur), end: fromMin(end) }); out.push({ therapistId: t.id, name: t.name, gaps });
    }
    return out;
  }

  // ---- late alerts (yellow) + permanent log; run every minute ----
  lateScan() {
    const date = this.svc.today(); const c = this.cfg(); const nowM = this.svc._minutesOfDay(this.svc.now()); const made = [];
    const log = (b, kind, minutes, text) => { const r = this.db.run('INSERT OR IGNORE INTO late_log(ts,date,booking_id,therapist_id,kind,minutes,text) VALUES(?,?,?,?,?,?,?)', this.svc.now(), date, b.id, b.therapist_id, kind, minutes, text); if (r.changes) { this.svc._notify('late_alert', { bookingId: b.id, kind, minutes, text, tone: 'yellow', date }); made.push({ id: b.id, kind, minutes }); } };
    for (const b of this._day(date)) {
      if (b.status === 'booked' && nowM - toMin(b.time) >= c.graceMin) log(b, 'patient_late', nowM - toMin(b.time), `⚠️ ${b.patient_name} متأخر ${nowM - toMin(b.time)} دقيقة عن موعده ${b.time}`);
      if (b.status === 'arrived' && b.arrived_at) { const w = Math.floor((this.svc.now() - b.arrived_at) / 60000); if (w >= c.waitAlertMin) log(b, 'waiting_long', w, `⚠️ ${b.patient_name} ينتظر منذ ${w} دقيقة ولم تبدأ جلسته`); }
    }
    return made;
  }
  lateLog(date) { return this.db.all('SELECT * FROM late_log WHERE date=? ORDER BY ts', date); }

  // ---- one-click setup: project, the four states (in order), therapist <-> Plane user matching, webhook. Every step reports; anything that fails can be filled in by hand.
  async setup({ hubUrl = '', center = '', projectName = 'الجلسات اليومية' } = {}) {
    const steps = []; const step = async (name, fn) => { try { const detail = await fn(); steps.push({ name, ok: true, detail: detail || '' }); } catch (e) { steps.push({ name, ok: false, detail: String(e.message || e).slice(0, 160) }); } };
    const list = (r) => (Array.isArray(r) ? r : (r && (r.results || r.data)) || []); let c = this.cfg();
    if (!c.workspace || !c.apiKey) return { ok: false, steps: [{ name: 'البيانات', ok: false, detail: 'أدخل Workspace slug و API Key أولاً' }], members: [] };
    this.saveCfg({ enabled: true });
    await step('المشروع', async () => {
      const ps = list(await this.wsReq('GET', 'projects/')); let p = ps.find((x) => x.id === c.projectId) || ps.find((x) => x.name === projectName);
      if (!p) p = await this.wsReq('POST', 'projects/', { name: projectName, identifier: 'CD' + Math.random().toString(36).slice(2, 5).toUpperCase(), description: 'مواعيد الجلسات اليومية — يديره CareDesk' });
      this.saveCfg({ projectId: p.id }); return p.name + (ps.includes(p) ? ' (موجود)' : ' (أُنشئ)');
    });
    c = this.cfg();
    if (c.projectId) await step('الحالات الأربع', async () => {
      const have = list(await this.req('GET', 'states/')); const want = [['waiting', AR.waiting, 'backlog', '#9CA3AF'], ['arrived', AR.arrived, 'unstarted', '#F59E0B'], ['inSession', AR.inSession, 'started', '#3B82F6'], ['done', AR.done, 'completed', '#10B981']]; const ids = {}; let made = 0;
      for (const [k, name, group, color] of want) { let st = have.find((x) => x.name === name); if (!st) { st = await this.req('POST', 'states/', { name, group, color }); made++; } ids[k] = st.id; }
      this.saveCfg({ states: ids }); return `${made} أُنشئت، ${4 - made} موجودة`;
    });
    let members = [];
    if (c.projectId) await step('المعالجون', async () => {
      members = list(await this.wsReq('GET', 'members/')).map((m) => { const u = m.member || m; return { id: u.id, name: u.display_name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email || '', email: u.email || '' }; }).filter((m) => m.id);
      const inProj = new Set(list(await this.req('GET', 'members/').catch(() => [])).map((m) => (m.member && m.member.id) || m.member || m.id)); const users = { ...this.cfg().users }; let auto = 0, added = 0;
      const norm = (x) => String(x || '').toLowerCase().replace(/[ً-ٟـ]/g, '').replace(/^(د\.|dr\.?|الدكتور|المعالج)\s*/, '').trim();
      for (const t of this.db.all('SELECT id,name FROM therapists WHERE active=1').filter((x) => this.owner(x.id))) {
        if (users[t.id] && members.some((m) => m.id === users[t.id])) continue; const n = norm(t.name); if (!n) continue;
        const m = members.find((x) => { const a = norm(x.name), e = norm((x.email || '').split('@')[0]); return a && (a === n || a.includes(n) || n.includes(a) || a.split(' ')[0] === n.split(' ')[0]) || (e && e === n); }); if (m) { users[t.id] = m.id; auto++; }
      }
      for (const id of Object.values(users)) if (!inProj.has(id)) { try { await this.req('POST', 'members/', { member_id: id, role: 15 }); added++; } catch { /* the member may need adding by hand */ } }
      this.saveCfg({ users, members }); const left = this.db.all('SELECT id FROM therapists WHERE active=1').filter((t) => this.owner(t.id) && !users[t.id]).length; return `${auto} رُبط تلقائياً${left ? ` — ${left} بلا ربط (اختره يدوياً)` : ''}${added ? ` — أُضيف ${added} للمشروع` : ''}`;
    });
    c = this.cfg(); if (!members.length) members = c.members || [];
    await step('Webhook', async () => {
      if (!hubUrl || !center) throw new Error('فعّل «الربط السحابي» أولاً (يحتاج الرابط ومعرّف المركز)'); const url = `${hubUrl.replace(/\/+$/, '')}/plane/${center}`;
      const have = list(await this.wsReq('GET', 'webhooks/')).find((w) => w.url === url);
      if (have && c.webhookSecret) return 'موجود';
      if (have) { try { await this.wsReq('DELETE', `webhooks/${have.id}/`); } catch { /* recreate below */ } }
      const w = await this.wsReq('POST', 'webhooks/', { url, is_active: true, project: false, issue: true, cycle: false, module: false, issue_comment: false });
      if (!w || !w.secret_key) throw new Error('لم يُرجع Plane مفتاح السر — أنشئ الـWebhook يدوياً'); this.saveCfg({ webhookSecret: w.secret_key }); return 'أُنشئ';
    });
    return { ok: steps.every((x) => x.ok), steps, members };
  }

  // ---- snapshot of the day "as it was" ----
  snapshot(date, reason) {
    const rows = this._day(date).map((b) => ({ id: b.id, patient: b.patient_name, time: b.time, end: b.end_time, therapistId: b.therapist_id, therapist: b.therapist_name, device: b.device_name, status: b.status, arrivedAt: b.arrived_at || null, late: Math.max(0, (b.arrived_at ? this.svc._minutesOfDay(b.arrived_at) : 0) - toMin(b.time)) }));
    const h = this.svc.getSettings().hours[dow(date)] || {}; const data = JSON.stringify({ hours: h.on ? { open: h.open, close: h.close } : null, rows });
    const last = this.db.get('SELECT data FROM day_snapshots WHERE date=? ORDER BY id DESC LIMIT 1', date); if (last && last.data === data) return null;
    return this.db.run('INSERT INTO day_snapshots(ts,date,reason,data) VALUES(?,?,?,?)', this.svc.now(), date, reason || null, data).lastInsertRowid;
  }
  snapshots(date) { return this.db.all('SELECT id,ts,reason FROM day_snapshots WHERE date=? ORDER BY id', date); }
  snapshotGet(id) { const r = this.db.get('SELECT * FROM day_snapshots WHERE id=?', id); return r && { ...r, data: JSON.parse(r.data) }; }
  // compact bundle for the manager's Android app
  summary(date = this.svc.today()) { return { date, late: this.lateLog(date), off: this.offToday(date).map((x) => ({ therapist: x.name, count: x.bookings.length })), free: this.freeSlots(date), snapshots: this.snapshots(date).length }; }
}
module.exports = { Plane, DEF, AR };

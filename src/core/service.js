'use strict';
const crypto = require('crypto');
const { toMin, fromMin, addDays, todayISO, monthRange, json, diffDays } = require('./util');
const { Occupancy, distribute, detectConflicts, suggest, freeGaps, suggestCompaction, findSlot, dayWindow } = require('./scheduler');
const M = require('./messages');
const { ROLE_PERMS } = require('./defaults');

const { parseCaller, sameNumber } = require('./callerid');
const { matchPatients, norm, nameScore, pickPatient } = require('./match');
const hash = (code, salt) => crypto.scryptSync(String(code), salt, 32).toString('hex');
const PERM_OF = { // method -> permission needed (others need no permission)
  savePatient: 'add_patient', dropPatient: 'edit_patient', archivePatient: 'edit_patient', restorePatient: 'edit_patient', setPatientTags: 'edit_patient',
  deletePatient: 'delete_patient', setAttendance: 'mark_attendance', updateBooking: 'edit_patient', updateBookings: 'edit_patient', cancelBooking: 'cancel_session',
  saveSettings: 'manage_settings', saveAlertSettings: 'alert_settings', saveLook: 'settings_look', importPatients: 'import_export', exportPatients: 'import_export', saveCatalog: 'manage_settings', deleteCatalog: 'manage_settings', saveSecretary: 'manage_staff',
  monthCalendar: 'view_calendar', dayStats: 'view_stats', absentees: 'view_stats', listAudit: 'view_audit',
  compactionApply: 'edit_patient', homeMonth: 'view_calendar', managerStats: 'view_stats', typePage: 'view_calendar', deviceDay: 'view_calendar', dayLoad: 'view_calendar', dayLoads: 'view_calendar', moveBooking: 'reschedule', moveSession: 'reschedule', dayHours: 'view_today', addHoliday: 'reschedule', removeHoliday: 'reschedule', addBlock: 'reschedule', removeBlock: 'reschedule', addBooking: 'edit_patient', retimePatient: 'edit_patient', markArrived: 'mark_attendance', startTimer: 'mark_attendance', cancelTimer: 'mark_attendance', restartTimer: 'mark_attendance', setTimerMinutes: 'mark_attendance', finishSession: 'mark_attendance', listTimers: 'view_today', setMaintenance: 'edit_patient', patientList: 'view_today', planFromExamples: 'add_patient', planFromClass: 'add_patient', planFromPattern: 'add_patient', rememberPattern: 'add_patient', patternList: 'add_patient', reminderList: 'use_tools', reminderUpcoming: 'use_tools', callScript: 'use_tools', createRatingLinks: 'use_tools', setWaStatus: 'use_tools',
  payrollPolicy: 'view_payroll', savePayrollPolicy: 'manage_payroll', staffPayGet: 'view_payroll', staffPaySave: 'manage_payroll', payAdjustSave: 'manage_payroll', payAdjustDelete: 'manage_payroll', leaveSave: 'manage_payroll', leaveDelete: 'manage_payroll', payrollCycle: 'view_payroll', payrollStaff: 'view_payroll', payrollMonth: 'view_payroll', payrollClose: 'manage_payroll', payrollReopen: 'manage_payroll',
  bioList: 'manage_staff', bioLink: 'manage_staff', bioUnlink: 'manage_staff', bioIngest: 'manage_staff', bioUnknown: 'manage_staff', bioReplay: 'manage_staff',
  staffCheck: 'mark_attendance', staffDay: 'view_calendar', staffMonth: 'view_calendar', staffList: 'view_calendar', historyMonth: 'view_audit', historyDay: 'view_audit',
  addDoctorAppt: 'add_patient', moveDoctorAppt: 'edit_patient', setDoctorApptSeq: 'edit_patient', doctorApptPatient: 'add_patient', duplicateGroups: 'edit_patient', conflictAlerts: 'view_calendar', scanLookup: 'view_today', resolveConflicts: 'edit_patient', ignoreDuplicates: 'edit_patient', mergePatients: 'delete_patient', mergeDuplicates: 'delete_patient', resetTags: 'manage_settings', resetNotifications: 'manage_settings', resetAutomation: 'manage_settings', lateAlerts: 'view_today', noShow: 'mark_attendance', listTagRules: 'manage_settings', saveTagRule: 'manage_settings', deleteTagRule: 'manage_settings', applyTagRules: 'manage_settings', dayReminders: 'use_tools', doctorReminders: 'use_tools', markDoctorReminder: 'use_tools', suggestTime: 'view_calendar', similarPatients: 'add_patient', lookupPatients: 'add_patient', addSessionToday: 'reschedule', pullToToday: 'reschedule', setCcAlert: 'edit_patient', updateDoctorAppt: 'edit_patient', setDoctorApptStatus: 'mark_attendance', archiveDoctorAppt: 'edit_patient', deleteDoctorAppt: 'delete_patient'
};
const MONEY = new Set(['price', 'income', 'loss', 'revenue', 'paid', 'fee']);
function redactMoney(v) { // users without view_income never receive amounts
  if (Array.isArray(v)) return v.map(redactMoney);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = MONEY.has(k) && typeof v[k] === 'number' ? null : redactMoney(v[k]); return o; }
  return v;
}
const CAT_DEFAULTS = {
  type: { duration_min: 30, per_day: 1, min_gap_min: 0 },
  group: { days: '[]', gap_days: 1, repeat_weeks: 1 },
  therapist: { days: '[0,1,2,3,4,6]' },
  tag: { tone: 'neg', effect: '', mode: 'both' },
  doctor: { days_off: '[5]' }
};
const CATALOG = {
  type: { table: 'session_types', cols: ['name', 'duration_min', 'price', 'per_day', 'min_gap_min', 'color', 'active'] },
  device: { table: 'devices', cols: ['name', 'avg_min', 'active'] },
  therapist: { table: 'therapists', cols: ['name', 'days', 'start', 'end', 'active', 'schedule'] },
  group: { table: 'patient_groups', cols: ['name', 'days', 'gap_days', 'per_day', 'repeat_weeks', 'color', 'active'] },
  tag: { table: 'tags', cols: ['name', 'name_en', 'tone', 'effect', 'color', 'mode'] },
  doctor: { table: 'doctors', cols: ['name', 'start', 'end', 'days_off', 'est_min', 'fee', 'active', 'schedule'] }
};

class Service {
  constructor(db, { now = () => Date.now() } = {}) { this.db = db; this.now = now; }
  today() { return todayISO(this.now()); }

  // -- dispatcher with permission check --------------------------------------
  call(method, args, actor) {
    if (typeof this[method] !== 'function' || method.startsWith('_') || ['call', 'constructor'].includes(method)) throw new Error('unknown method ' + method);
    const need = PERM_OF[method];
    if (need && actor && !this._perms(actor).includes(need)) { const e = new Error('forbidden'); e.code = 'FORBIDDEN'; e.need = need; throw e; }
    const out = this[method](args || {}, actor);
    return actor && !this._perms(actor).includes('view_income') ? redactMoney(out) : out;
  }
  _perms(actor) {
    const s = this.db.get('SELECT role,perms,active FROM secretaries WHERE id=?', actor.id);
    if (!s || !s.active) return [];
    if (s.role === 'admin' || s.role === 'god' || s.role === 'manager') return ROLE_PERMS.admin; // admin always has every permission, even when an old saved list lacks newer ones (E803 on moveBooking)
    const extra = json(s.perms, []);
    return extra.length ? extra : ROLE_PERMS[s.role] || [];
  }
  _log(actor, action, entity, id, detail) {
    this.db.run('INSERT INTO audit_log(ts,actor,action,entity,entity_id,detail) VALUES(?,?,?,?,?,?)', this.now(), actor ? actor.name || String(actor.id) : 'system', action, entity || null, id == null ? null : String(id), detail ? JSON.stringify(detail) : null);
    if (this.onEvent) { try { const r = this.onEvent(action, entity, id, detail); if (r && r.catch) r.catch(() => {}); } catch { /* integrations never break bookings */ } }
  }
  _notify(kind, payload) {
    const key = JSON.stringify(payload);
    // a dismissed alert stays dismissed: the same payload is not raised again (payloads carry the date / booking / streak)
    const dup = this.db.get('SELECT id FROM notifications WHERE kind=? AND payload=? AND (resolved=0 OR ts>?)', kind, key, this.now() - 30 * 86400000);
    if (!dup) this.db.run('INSERT INTO notifications(ts,kind,payload) VALUES(?,?,?)', this.now(), kind, key);
  }

  // -- settings & catalogs -----------------------------------------------------
  getSettings() { return this.db.settings(); }
  // bulk import of patient names (already parsed by importer.js). Duplicates (same phone, or same name when no phone) are skipped.
  importPatients({ patients, skipDuplicates = true }, actor) {
    const d = this.db; let added = 0, skipped = 0; const seenP = new Set(), seenN = new Set();
    for (const r of d.all('SELECT name,phone FROM patients')) { if (r.phone) seenP.add(r.phone); else seenN.add(r.name.trim().toLowerCase()); }
    { for (const p of patients) { const nk = p.name.trim().toLowerCase(); const dup = p.phone ? seenP.has(p.phone) : seenN.has(nk); if (skipDuplicates && dup) { skipped++; continue; } this.savePatient({ patient: { name: p.name, phone: p.phone || '', phone2: p.phone2 || '', age: p.age, gender: p.gender || 'M', address: p.address || '', notes: p.notes || '' } }, actor); added++; if (p.phone) seenP.add(p.phone); else seenN.add(nk); } }
    this._log(actor, 'patients.import', 'patient', null, { added, skipped }); return { added, skipped, total: patients.length };
  }
  exportPatients(_a, _actor) { return this.db.all('SELECT name,phone,phone2,age,gender,address,notes,barcode code,status FROM patients ORDER BY name'); }
  saveLook({ patch }, actor) { const ok = ['lang', 'theme', 'fontScale', 'autoFit', 'fontPack', 'fontUi', 'fontHead', 'customCursor', 'reduceMotion', 'sounds']; const p = {}; for (const k of ok) if (k in patch) p[k] = patch[k]; const s = this.db.saveSettings(p); this._log(actor, 'settings.look', 'settings', null, Object.keys(p)); return s; }
  // notification / attendance-by-assignment switches are editable only with the 'alert_settings' permission
  _alertKeys(patch, actor, only) { const K = ['alertPersistTherapy', 'alertPersistDoctor', 'alertPersistLate', 'autoCheckinTherapyOnAssign']; const can = !actor || this._perms(actor).includes('alert_settings'); const out = {}; for (const k in patch) { if (K.includes(k)) { if (can) out[k] = !!patch[k]; } else if (!only) out[k] = patch[k]; } return out; }
  saveAlertSettings({ patch }, actor) { const p = this._alertKeys(patch || {}, actor, true); if (!Object.keys(p).length) { const e = new Error('forbidden'); e.code = 'FORBIDDEN'; e.need = 'alert_settings'; throw e; } const s = this.db.saveSettings(p); this._log(actor, 'settings.alerts', 'settings', null, p); return s; }
  saveSettings({ patch }, actor) { patch = this._alertKeys(patch || {}, actor); const s = this.db.saveSettings(patch); this._log(actor, 'settings.save', 'settings', null, Object.keys(patch)); return s; }
  getCatalog() {
    const d = this.db;
    const types = d.all('SELECT * FROM session_types ORDER BY id');
    const devices = d.all('SELECT * FROM devices ORDER BY id').map((x) => ({ ...x, typeIds: d.all('SELECT type_id FROM device_types WHERE device_id=?', x.id).map((r) => r.type_id) }));
    const therapists = d.all('SELECT * FROM therapists ORDER BY id').map((x) => ({ ...x, schedule: json(x.schedule, null), days: json(x.days, []), deviceIds: d.all('SELECT device_id FROM therapist_devices WHERE therapist_id=?', x.id).map((r) => r.device_id) }));
    const groups = d.all('SELECT * FROM patient_groups ORDER BY id').map((x) => ({ ...x, days: json(x.days, []).map(Number) }));
    const tags = d.all('SELECT * FROM tags ORDER BY id');
    const secretaries = d.all('SELECT id,name,role,perms,active FROM secretaries ORDER BY id').map((x) => ({ ...x, perms: json(x.perms, []) }));
    const doctors = d.all('SELECT * FROM doctors ORDER BY id').map((x) => ({ ...x, schedule: json(x.schedule, null), days_off: json(x.days_off, []).map(Number) }));
    return { types, devices, therapists, groups, tags, secretaries, doctors };
  }
  saveCatalog({ kind, item }, actor) {
    const c = CATALOG[kind]; if (!c) throw new Error('bad kind');
    const it = { ...CAT_DEFAULTS[kind], ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined && v !== null && v !== '')) };
    if ((kind === 'therapist' || kind === 'doctor') && it.schedule && typeof it.schedule === 'object') { // a detailed weekly schedule also fills the simple fields, so every older code path stays right
      const sc = {}; for (const [d, r] of Object.entries(it.schedule)) { const rr = (r || []).filter((x) => x && x[0] && x[1] && toMin(x[1]) > toMin(x[0])).sort((a, b) => toMin(a[0]) - toMin(b[0])); if (rr.length) sc[d] = rr; } it.schedule = Object.keys(sc).length ? JSON.stringify(sc) : null;
      if (it.schedule) { const all = Object.values(sc).flat(); const days = Object.keys(sc).map(Number); it.start = fromMin(Math.min(...all.map((x) => toMin(x[0])))); it.end = fromMin(Math.max(...all.map((x) => toMin(x[1])))); if (kind === 'therapist') it.days = days; else it.days_off = [0, 1, 2, 3, 4, 5, 6].filter((d) => !days.includes(d)); }
    } else if (it.schedule === '' || it.schedule === null) it.schedule = null;
    for (const k of ['days', 'days_off']) if (Array.isArray(it[k])) it[k] = JSON.stringify(it[k]);
    if (kind === 'doctor' && !String(it.name || '').trim()) throw new Error('name required');
    for (const k of ['price', 'avg_min', 'per_day', 'start', 'end', 'color', 'name_en', 'name', 'est_min', 'fee']) if (item[k] === '' || item[k] === null) it[k] = null;
    if (kind === 'group' && !item.per_day) it.per_day = null;
    if (it.active === undefined) it.active = 1; it.active = it.active ? 1 : 0;
    if (kind === 'tag' && !['manual', 'auto', 'both'].includes(it.mode)) it.mode = 'both';
    const cols = c.cols.filter((k) => k !== 'active' || kind !== 'tag');
    let id = it.id;
    this.db.tx(() => {
      if (id) this.db.run(`UPDATE ${c.table} SET ${cols.map((k) => k + '=?').join(',')} WHERE id=?`, ...cols.map((k) => it[k] ?? null), id);
      else id = Number(this.db.run(`INSERT INTO ${c.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, ...cols.map((k) => it[k] ?? null)).lastInsertRowid);
      if (kind === 'device') { this.db.run('DELETE FROM device_types WHERE device_id=?', id); for (const t of item.typeIds || []) this.db.run('INSERT INTO device_types VALUES(?,?)', id, t); }
      if (kind === 'therapist') { this.db.run('DELETE FROM therapist_devices WHERE therapist_id=?', id); for (const t of item.deviceIds || []) this.db.run('INSERT INTO therapist_devices VALUES(?,?)', id, t); }
    });
    this._log(actor, 'catalog.save', kind, id, { name: item.name });
    return id;
  }
  deleteCatalog({ kind, id }, actor) {
    const c = CATALOG[kind]; if (!c) throw new Error('bad kind');
    if (kind === 'tag' && this.db.get('SELECT system FROM tags WHERE id=?', id)?.system) throw new Error('system tag');
    if (kind === 'group' && this.db.get('SELECT system FROM patient_groups WHERE id=?', id)?.system) throw new Error('system group');
    if (kind === 'tag') { this.db.run('DELETE FROM patient_tags WHERE tag_id=?', id); this.db.run('DELETE FROM tags WHERE id=?', id); }
    else this.db.run(`UPDATE ${c.table} SET active=0 WHERE id=?`, id); // soft delete keeps history intact
    this._log(actor, 'catalog.delete', kind, id);
    return true;
  }

  // -- doctors & their appointment queue -----------------------------------------
  // Doctors are created/edited/deleted through saveCatalog/deleteCatalog({kind:'doctor'}); this block is the appointment queue.
  listDoctors({ all = false } = {}) {
    return this.db.all(`SELECT * FROM doctors ${all ? '' : 'WHERE active=1'} ORDER BY id`).map((x) => ({ ...x, days_off: json(x.days_off, []).map(Number) }));
  }
  _dappt(r) { // live timers: wait (arrival -> entering the doctor) runs while 'arrived'; consultation runs while 'in_room'; both freeze otherwise
    const n = this.now(); const wait = r.status === 'arrived' && r.arrived_at ? r.wait_seconds + Math.max(0, Math.floor((n - r.arrived_at) / 1000)) : r.wait_seconds;
    const consult = r.status === 'in_room' && r.in_started ? (r.consult_seconds || 0) + Math.max(0, Math.floor((n - r.in_started) / 1000)) : (r.consult_seconds || 0);
    return { ...r, wait_seconds: wait, consult_seconds: consult, missing: r.missing ? r.missing.split(',') : [] };
  }
  listDoctorAppts({ doctorId, date, from, to, includeArchived = false }) {
    const w = ['doctor_id=?']; const p = [doctorId];
    if (date) { w.push('date=?'); p.push(date); } else { if (from) { w.push('date>=?'); p.push(from); } if (to) { w.push('date<=?'); p.push(to); } }
    if (!includeArchived) w.push('archived=0');
    return this.db.all(`SELECT * FROM doctor_appointments WHERE ${w.join(' AND ')} ORDER BY date,seq`, ...p).map((r) => this._dappt(r));
  }
  // numbering starts after the configured blank rows (Settings > Doctors > blank queue slots)
  _missing(doctorId, age, address, phone, kind = 'doctor') {
    if (kind === 'therapy') return String(phone || '').trim() ? null : 'phone'; // a therapy request only needs name + phone; the secretary schedules it
    // what the secretary still has to complete (shown as a warning icon in the queue)
    return [!doctorId && 'doctor', (age === null || age === undefined || age === '') && 'age', !String(address || '').trim() && 'address', !String(phone || '').trim() && 'phone'].filter(Boolean).join(',') || null;
  }
  _nextSeq(doctorId, date) { const blank = Math.max(0, Number(this.db.settings().doctorQueue?.blankSlots) || 0); return Math.max(blank, this.db.get('SELECT COALESCE(MAX(seq),0) m FROM doctor_appointments WHERE doctor_id=? AND date=?', doctorId, date).m) + 1; }
  // the clinic typed a name straight into a chosen (usually reserved blank) number: take it when nobody holds it
  _freeSeq(did, d, want) { const n = Number(want); return Number.isInteger(n) && n >= 1 && n <= 999 && !this.db.get('SELECT 1 x FROM doctor_appointments WHERE doctor_id=? AND date=? AND seq=? AND archived=0', did, d, n) ? n : 0; }
  // A booking the call-centre took while the clinic PC was off already has a number (told to the patient). Keep it: call-centre numbers have priority, so clinic rows
  // that sit on/after it move down to the next free numbers (never another call-centre row). Returns the number, or 0 when it cannot be honoured.
  _claimSeq(did, d, pref) {
    const p = Number(pref); if (!Number.isInteger(p) || p < 1 || p > 999) return 0;
    const occ = this.db.get('SELECT source FROM doctor_appointments WHERE doctor_id=? AND date=? AND seq=?', did, d, p); if (!occ) return p; if (occ.source === 'callcenter') return 0;
    const rows = this.db.all('SELECT id,seq,source FROM doctor_appointments WHERE doctor_id=? AND date=? AND seq>=? ORDER BY seq,id', did, d, p); const taken = new Set(rows.filter((x) => x.source === 'callcenter').map((x) => x.seq)); let n = p + 1;
    for (const r of rows.filter((x) => x.source !== 'callcenter')) { while (taken.has(n)) n++; if (r.seq !== n) this.db.run('UPDATE doctor_appointments SET seq=?,updated_at=? WHERE id=?', n, this.now(), r.id); n++; }
    return p;
  }
  // doctorId 0/empty = not chosen yet (flagged "doctor" in missing). Numbering starts after the configured blank rows.
  // every doctor booking belongs to a patient file (with or without sessions): the matching file is used, and what the
  // booking knows and the file lacks (number, age, address) is filled in; otherwise a new file is opened.
  _ensureApptPatient({ name, phone, age, address }, actor) {
    const pid = pickPatient(this.db.all('SELECT id,name,phone,phone2 FROM patients'), { name, phone });
    if (pid) {
      this.db.run("UPDATE patients SET phone=CASE WHEN COALESCE(phone,'')='' THEN ? ELSE phone END, age=COALESCE(age,?), address=CASE WHEN COALESCE(address,'')='' THEN ? ELSE address END, updated_at=? WHERE id=? AND ((COALESCE(phone,'')='' AND ?!='') OR (age IS NULL AND ? IS NOT NULL) OR (COALESCE(address,'')='' AND ?!=''))",
        phone || '', age ?? null, address || '', this.now(), pid, phone || '', age ?? null, address || '');
      return pid;
    }
    if (norm(name).length < 2 && String(phone || '').replace(/\D/g, '').length < 7) return null;
    try { return this.savePatient({ patient: { name, phone: phone || '', age: age ?? null, address: address || '' } }, actor).id; } catch (e) { return null; }
  }
  // once: bookings made before this rule (call-centre ones, several similar names) get their file too
  _linkDoctorPatients() {
    if (this.db.getSetting('sync.role', 'primary') === 'receiver' || this.db.getSetting('seed.apptPatients', false)) return 0;
    let n = 0;
    for (const r of this.db.all("SELECT * FROM doctor_appointments WHERE patient_id IS NULL AND kind='doctor' ORDER BY created_at,id")) {
      const pid = this._ensureApptPatient({ name: r.patient_name, phone: r.phone || '', age: r.age, address: r.address || '' }, null);
      if (pid) { this.db.run('UPDATE doctor_appointments SET patient_id=?,updated_at=? WHERE id=?', pid, this.now(), r.id); n++; }
    }
    this.db.setSetting('seed.apptPatients', true); return n;
  }
  // as-you-type lookup for the booking form: by part of the name (any spelling of alef / taa marbuta) or of the number
  lookupPatients({ q = '' }) {
    const toks = norm(q), digits = String(q).replace(/\D/g, ''); if (!toks.length || (String(q).trim().length < 2)) return { items: [] };
    const hit = this.db.all('SELECT id,name,phone,phone2,age,address FROM patients').filter((p) => {
      const nm = norm(p.name).join(' ');
      return toks.every((w) => nm.includes(w)) || (digits.length >= 4 && `${p.phone || ''} ${p.phone2 || ''}`.replace(/[^\d ]/g, '').includes(digits.replace(/^0/, '')));
    }).slice(0, 5);
    return { items: hit.map((p) => ({ id: p.id, name: p.name, phone: p.phone || p.phone2 || '', age: p.age, address: p.address || '', ...this._patientCounts(p.id) })) };
  }
  _patientCounts(id) {
    return { sessions: this.db.get("SELECT COUNT(*) n FROM bookings WHERE patient_id=? AND status!='cancelled'", id).n, visits: this.db.get("SELECT COUNT(*) n FROM doctor_appointments WHERE patient_id=? AND kind='doctor'", id).n };
  }
  doctorApptPatient({ id }, actor) {
    const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); if (!r) throw new Error('not found');
    if (r.patient_id && this.db.get('SELECT 1 x FROM patients WHERE id=?', r.patient_id)) return { patientId: r.patient_id };
    const pid = this._ensureApptPatient({ name: r.patient_name, phone: r.phone, age: r.age, address: r.address }, actor);
    if (pid) this.db.run('UPDATE doctor_appointments SET patient_id=? WHERE id=?', pid, id);
    return { patientId: pid || null };
  }
  addDoctorAppt({ doctorId = 0, patientName, phone = '', age = null, address = '', date = null, patientId = null, addedBy = null, kind = 'doctor', time = null, clientId = null, source = 'clinic', preferredSeq = null, atSeq = null, note = null, ccAlert = false }, actor) {
    const cid = clientId ? String(clientId).slice(0, 40) : null; if (cid) { const dup = this.db.get('SELECT id,seq,missing m FROM doctor_appointments WHERE client_id=?', cid); if (dup) return { id: dup.id, seq: dup.seq, missing: (dup.m || '').split(',').filter(Boolean), dayOff: false, duplicate: true }; } // same request sent twice (double tap, retry, queue redelivery) = same booking
    if (!['doctor', 'therapy'].includes(kind)) throw new Error('bad kind'); const did = kind === 'therapy' ? 0 : Number(doctorId) || 0; const doc = did ? this.db.get('SELECT * FROM doctors WHERE id=? AND active=1', did) : null; if (did && !doc) throw new Error('doctor not found');
    const name = String(patientName || '').trim(); if (!name) throw new Error('name required'); source = source === 'callcenter' ? 'callcenter' : 'clinic';
    const d = date || this.today(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('bad date');
    const ag = age === '' || age == null ? null : Number(age); if (ag !== null && !(ag >= 0 && ag <= 120)) throw new Error('bad age');
    const tm = time ? String(time) : null; if (tm && !/^([01]\d|2[0-3]):[0-5]\d$/.test(tm)) throw new Error('bad time');
    if (tm && doc && doc.start && doc.end && (tm < doc.start || tm >= doc.end)) throw new Error('time outside the doctor hours');
    // a session request from the call-centre is bound only when one person owns the number: the secretary picks or creates the file on the alert / requests tab
    if (!patientId) patientId = kind === 'therapy' && ccAlert ? this.matchPatient({ name, phone }).auto : this._ensureApptPatient({ name, phone: String(phone || '').trim(), age: ag, address: String(address || '').trim() }, actor);
    let id; let seq;
    this.db.tx(() => {
      seq = (kind === 'doctor' && source === 'callcenter' && this._claimSeq(did, d, preferredSeq)) || (source === 'clinic' && this._freeSeq(did, d, atSeq)) || this._nextSeq(did, d);
      id = Number(this.db.run('INSERT INTO doctor_appointments(doctor_id,patient_id,patient_name,phone,age,address,date,seq,source,priority_seq,added_by,created_at,updated_at,missing,kind,time,client_id,note,cc_alert) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', did, patientId || null, name, String(phone || '').trim() || null, ag, String(address || '').trim() || null, d, seq, source, source === 'callcenter' ? seq : null, addedBy || (actor && actor.name) || null, this.now(), this.now(), this._missing(did, ag, address, phone, kind), kind, tm, cid, String(note || '').trim().slice(0, 500) || null, ccAlert ? 1 : 0).lastInsertRowid);
    });
    const dow = new Date(d + 'T00:00:00Z').getUTCDay();
    this._log(actor, 'doctor.appt.add', 'doctor_appointment', id, { doctorId: did, date: d });
    return { id, seq, missing: (this.db.get('SELECT missing m FROM doctor_appointments WHERE id=?', id).m || '').split(',').filter(Boolean), dayOff: !!doc && json(doc.days_off, []).map(Number).includes(dow) }; // dayOff = warning only, the booking is still saved
  }
  // -- call-centre alerts + patient matching ------------------------------------
  getDoctorAppt({ id }) { const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); return r ? this._dappt(r) : null; }
  // unacknowledged call-centre bookings (they stay until someone presses "Done"; they survive a restart)
  listCcAlerts() { return this.db.all('SELECT * FROM doctor_appointments WHERE cc_alert=1 AND archived=0 ORDER BY created_at,id').map((r) => this._dappt(r)); }
  // state: 'new' | 'assigned' (a session was booked for the caller); ack: true = dismissed; patientId: bind to this patient
  setCcAlert({ id, state, ack, patientId }, actor) {
    const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); if (!r) throw new Error('not found');
    if (state !== undefined) { if (!['new', 'assigned'].includes(state)) throw new Error('bad state'); this.db.run('UPDATE doctor_appointments SET cc_state=? WHERE id=?', state, id); }
    if (patientId !== undefined) { if (patientId !== null && !this.db.get('SELECT 1 x FROM patients WHERE id=?', patientId)) throw new Error('patient not found'); this.db.run('UPDATE doctor_appointments SET patient_id=? WHERE id=?', patientId, id); }
    if (ack) this.db.run('UPDATE doctor_appointments SET cc_alert=0 WHERE id=?', id);
    this.db.run('UPDATE doctor_appointments SET updated_at=? WHERE id=?', this.now(), id); this._log(actor, 'doctor.appt.alert', 'doctor_appointment', id, { state, ack: !!ack, patientId });
    return this._dappt(this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id));
  }
  // how many upcoming sessions a patient has (used to see that a call-centre request got its session)
  patientNext({ patientId }) { return { count: this.db.get("SELECT COUNT(*) n FROM bookings WHERE patient_id=? AND status IN ('booked','arrived','in_session') AND date>=?", patientId, this.today()).n }; }
  // exact phone first (one hit = auto, several = pick), then a forgiving name comparison, else none
  // similar names (phone ignored) with session counts: guards against creating a duplicate patient
  similarPatients({ name = '', excludeId = null }) {
    const toks = norm(name); if (toks.length < 2) return { matches: [] };
    const rows = this.db.all("SELECT p.id,p.name,p.phone,p.phone2,p.status,(SELECT COUNT(*) FROM bookings b WHERE b.patient_id=p.id AND b.status!='cancelled') sessions,(SELECT COUNT(*) FROM doctor_appointments a WHERE a.patient_id=p.id AND a.kind='doctor') visits FROM patients p");
    const matches = rows.filter((p) => p.id !== excludeId).map((p) => ({ id: p.id, name: p.name, phone: p.phone || p.phone2 || '', sessions: p.sessions || 0, visits: p.visits || 0, status: p.status, score: nameScore(name, p.name), exact: norm(name).join(' ') === norm(p.name).join(' ') })).filter((r) => r.score >= 0.6).sort((x, y) => y.score - x.score || x.id - y.id).slice(0, 3);
    return { matches };
  }
  matchPatient({ name = '', phone = '' }) { return matchPatients(this.db.all('SELECT id,name,phone,phone2,age,status FROM patients'), { name, phone }); }
  updateDoctorAppt({ id, patientName, phone, age, address, date, doctorId, time, note }, actor) {
    const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); if (!r) throw new Error('not found');
    const n = { patient_name: patientName ?? r.patient_name, phone: phone ?? r.phone, age: age === undefined ? r.age : (age === '' || age === null ? null : Number(age)), address: address ?? r.address, date: date ?? r.date, doctor_id: doctorId === undefined ? r.doctor_id : Number(doctorId) || 0 };
    if (!String(n.patient_name).trim()) throw new Error('name required');
    if (n.age !== null && !(n.age >= 0 && n.age <= 120)) throw new Error('bad age');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date)) throw new Error('bad date');
    if (n.doctor_id && !this.db.get('SELECT 1 x FROM doctors WHERE id=? AND active=1', n.doctor_id)) throw new Error('doctor not found');
    const seq = n.date !== r.date || n.doctor_id !== r.doctor_id ? this._nextSeq(n.doctor_id, n.date) : r.seq; // moved to another day/doctor: goes to the end of that queue
    this.db.run('UPDATE doctor_appointments SET patient_name=?,phone=?,age=?,address=?,date=?,doctor_id=?,seq=?,missing=?,time=?,note=? WHERE id=?', String(n.patient_name).trim(), n.phone || null, n.age, n.address || null, n.date, n.doctor_id, seq, this._missing(n.doctor_id, n.age, n.address, n.phone, r.kind), time === undefined ? r.time : (time || null), note === undefined ? r.note : (String(note || '').trim().slice(0, 500) || null), id);
    if (!r.patient_id && r.kind !== 'therapy') { const pid = this._ensureApptPatient({ name: String(n.patient_name).trim(), phone: n.phone || '', age: n.age, address: n.address || '' }, actor); if (pid) this.db.run('UPDATE doctor_appointments SET patient_id=? WHERE id=?', pid, id); }
    this._log(actor, 'doctor.appt.update', 'doctor_appointment', id);
    return true;
  }
  // Drag & drop in the queue: put `id` right before `beforeId` (null = last). The set of sequence numbers of that day/doctor is kept
  // (blank slots, gaps) and only handed out again in the new order, so concurrent moves/bookings never lose or duplicate a row.
  moveDoctorAppt({ id, beforeId = null }, actor) {
    let out; this.db.tx(() => {
      const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); if (!r) throw new Error('not found');
      const rows = this.db.all("SELECT id,seq,source,priority_seq,created_at FROM doctor_appointments WHERE doctor_id=? AND date=? AND archived=0 ORDER BY CASE source WHEN 'callcenter' THEN 0 ELSE 1 END,COALESCE(priority_seq,seq),created_at,id", r.doctor_id, r.date); const seqs = rows.map((x) => x.seq);
      const order = rows.map((x) => x.id).filter((x) => x !== id); let at = order.length; if (beforeId != null) { at = order.indexOf(Number(beforeId)); if (at < 0) at = order.length; }
      order.splice(at, 0, id); order.forEach((rid, i) => { if (rows.find((x) => x.id === rid).seq !== seqs[i]) this.db.run("UPDATE doctor_appointments SET seq=?,priority_seq=CASE WHEN source='callcenter' THEN ? ELSE priority_seq END,updated_at=? WHERE id=?", seqs[i], seqs[i], this.now(), rid); });
      out = order.map((rid, i) => ({ id: rid, seq: seqs[i] }));
    });
    this._log(actor, 'doctor.appt.move', 'doctor_appointment', id); return out;
  }
  // Desktop board (drag onto a number, or type it): the row gets exactly `seq`. A free number is simply taken; an occupied one is taken too and the
  // rows between the old and the new number shift one step inside the numbers they already hold, so nothing is lost or duplicated.
  setDoctorApptSeq({ id, seq }, actor) {
    const n = Number(seq); if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error('bad number');
    this.db.tx(() => {
      const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); if (!r) throw new Error('not found'); if (r.seq === n) return;
      const rows = this.db.all('SELECT id,seq FROM doctor_appointments WHERE doctor_id=? AND date=? AND archived=0 AND id!=? AND seq BETWEEN ? AND ? ORDER BY seq,id', r.doctor_id, r.date, id, Math.min(n, r.seq), Math.max(n, r.seq));
      const set = (rid, v) => this.db.run("UPDATE doctor_appointments SET seq=?,priority_seq=CASE WHEN source='callcenter' THEN ? ELSE priority_seq END,updated_at=? WHERE id=?", v, v, this.now(), rid);
      if (!rows.some((x) => x.seq === n)) return set(id, n);
      const up = n < r.seq; const seqs = (up ? [...rows.map((x) => x.seq), r.seq] : [r.seq, ...rows.map((x) => x.seq)]); const order = up ? [id, ...rows.map((x) => x.id)] : [...rows.map((x) => x.id), id];
      order.forEach((rid, i) => set(rid, seqs[i]));
    });
    this._log(actor, 'doctor.appt.move', 'doctor_appointment', id, { seq: n }); return true;
  }
  // booked (red) -> arrived (yellow, wait timer) -> in_room (inside with the doctor, consultation timer) -> finished (green, both frozen).
  // away = sent out (tests / postponed): timers pause, count is kept; coming back = arrived again and the wait timer continues.
  setDoctorApptStatus({ id, status }, actor) {
    if (!['booked', 'arrived', 'in_room', 'away', 'finished'].includes(status)) throw new Error('bad status');
    const r = this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id); if (!r) throw new Error('not found'); const now = this.now(); const live = this._dappt(r);
    const U = (set, ...p) => this.db.run(`UPDATE doctor_appointments SET ${set} WHERE id=?`, ...p, id);
    if (status === 'booked') U("status='booked',arrived_at=NULL,entered_at=NULL,in_started=NULL,finished_at=NULL,away_at=NULL,wait_seconds=0,consult_seconds=0,away_count=0");
    else if (status === 'arrived') U("status='arrived',arrived_at=?,finished_at=NULL,away_at=NULL" + (r.status === 'booked' ? ',wait_seconds=0' : '') + (r.status === 'finished' || r.status === 'in_room' ? ',in_started=NULL' : ''), now);
    else if (status === 'in_room') U("status='in_room',arrived_at=COALESCE(arrived_at,?),entered_at=COALESCE(entered_at,?),in_started=?,wait_seconds=?,finished_at=NULL,away_at=NULL", now, now, now, live.wait_seconds);
    else if (status === 'away') U("status='away',away_at=?,away_count=away_count+1,wait_seconds=?,consult_seconds=?,in_started=NULL", now, live.wait_seconds, live.consult_seconds);
    else U("status='finished',arrived_at=COALESCE(arrived_at,?),finished_at=?,wait_seconds=?,consult_seconds=?,in_started=NULL,away_at=NULL", now, now, live.wait_seconds, live.consult_seconds);
    this._log(actor, 'doctor.appt.status', 'doctor_appointment', id, { status, patient: r.patient_name });
    return this._dappt(this.db.get('SELECT * FROM doctor_appointments WHERE id=?', id));
  }
  archiveDoctorAppt({ id, archived = true }, actor) { this.db.run('UPDATE doctor_appointments SET archived=? WHERE id=?', archived ? 1 : 0, id); this._log(actor, 'doctor.appt.archive', 'doctor_appointment', id); return true; }
  deleteDoctorAppt({ id }, actor) { this.db.run('DELETE FROM doctor_appointments WHERE id=?', id); this._log(actor, 'doctor.appt.delete', 'doctor_appointment', id); return true; }

  // -- staff -------------------------------------------------------------------
  saveSecretary({ id, name, code, role = 'secretary', perms = [], active = 1 }, actor) {
    const salt = crypto.randomBytes(8).toString('hex');
    if (id) {
      this.db.run('UPDATE secretaries SET name=?,role=?,perms=?,active=? WHERE id=?', name, role, JSON.stringify(perms), active ? 1 : 0, id);
      if (code) this.db.run('UPDATE secretaries SET code_hash=?,salt=? WHERE id=?', hash(code, salt), salt, id);
    } else {
      const lim = this.getTier ? require('./plans').ent(this.getTier()).secretaries : 999; const n = this.db.get('SELECT COUNT(*) c FROM secretaries WHERE active=1').c;
      if (n >= lim) { const e = new Error('PLAN_LIMIT'); e.code = 'PLAN_LIMIT'; throw e; }
      id = Number(this.db.run('INSERT INTO secretaries(name,code_hash,salt,role,perms,active,created_at) VALUES(?,?,?,?,?,?,?)', name, code ? hash(code, salt) : null, salt, role, JSON.stringify(perms), active ? 1 : 0, this.now()).lastInsertRowid);
    }
    this._log(actor, 'staff.save', 'secretary', id, { name, role });
    return id;
  }
  loginSecretary({ id, code }) {
    const s = this.db.get('SELECT * FROM secretaries WHERE id=? AND active=1', id);
    if (!s) return { ok: false };
    if (s.code_hash) { // guessing the PIN: 5 wrong tries lock this name for 1 minute, then 5 and 15 (kept across restarts)
      const key = 'lock.pin.' + s.id, now = this.now(), k = this.db.getSetting(key, null) || { n: 0, until: 0, rounds: 0 };
      if (k.until > now && k.until - now <= 15 * 60000) return { ok: false, locked: Math.ceil((k.until - now) / 60000) }; // a clock set back cannot lock for longer than the longest step
      const a = Buffer.from(hash(code || '', s.salt)), b = Buffer.from(s.code_hash);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        k.n++; if (k.n >= 5) { k.until = now + [1, 5, 15][Math.min(k.rounds, 2)] * 60000; k.rounds++; k.n = 0; this._log({ id: s.id, name: s.name }, 'security.pinLock', 'secretary', s.id); }
        this.db.setSetting(key, k); return { ok: false };
      }
      if (k.n || k.rounds) this.db.setSetting(key, { n: 0, until: 0, rounds: 0 });
    }
    this._log({ id: s.id, name: s.name }, 'login', 'secretary', s.id);
    return { ok: true, secretary: { id: s.id, name: s.name, role: s.role, perms: this._perms({ id: s.id }) } };
  }

  // -- patients ---------------------------------------------------------------
  _tagsOf(ids) {
    const m = new Map(); if (!ids.length) return m;
    for (const r of this.db.all(`SELECT pt.patient_id pid,g.id,g.name,g.name_en,g.tone,g.effect,g.color FROM patient_tags pt JOIN tags g ON g.id=pt.tag_id WHERE pt.patient_id IN (${ids.map(() => '?').join(',')})`, ...ids)) {
      (m.get(r.pid) || m.set(r.pid, []).get(r.pid)).push(r);
    }
    return m;
  }
  _ctx(minDate) {
    const s = this.getSettings(), c = this.getCatalog();
    const rows = this.db.all("SELECT b.*, p.group_id FROM bookings b JOIN patients p ON p.id=b.patient_id WHERE b.status!='cancelled' AND b.date>=?", minDate);
    return { settings: s, types: new Map(c.types.map((t) => [t.id, t])), devices: c.devices, therapists: c.therapists, groups: new Map(c.groups.map((g) => [g.id, g])), occ: new Occupancy(rows) };
  }
  // Preview auto-distribution of one or more session packages (nothing is saved)
  _patDur(patientId) { const m = patientId && patientId > 0 ? this.db.get('SELECT session_min m FROM patients WHERE id=?', patientId) : null; return m && m.m > 0 ? m.m : null; }
  previewPlan({ patientId = null, groupId = null, plans, tags = [] }) {
    const pd = this._patDur(patientId); if (pd) plans = plans.map((p) => ({ ...p, duration: Number(p.duration) > 0 ? p.duration : pd }));
    const ctx = this._ctx(plans.reduce((m, p) => (p.startDate < m ? p.startDate : m), plans[0].startDate));
    const prefer = tags.includes('late_slots') ? 'late' : 'early';
    const out = []; let unplaced = 0;
    for (const p of plans) {
      const r = distribute(ctx, { ...p, patientId: patientId || -1, groupId: p.groupId ?? groupId, prefer, startSeq: 1 });
      r.placed.forEach((row) => { ctx.occ.add({ ...row, id: -1000 - out.length - 1 }); out.push({ ...row, total: p.count }); });
      unplaced += r.unplaced;
    }
    return { bookings: out, unplaced };
  }
  // Pattern planner (drag & drop calendar): infer a repeating cycle from the examples, then fill every session from startDate on
  _planPattern(pattern, { patientId, packages, startDate, tags = [] }) {
    const { distributePattern } = require('./scheduler'); const { nameOf, sigOf } = require('./pattern');
    const ctx = this._ctx(startDate); const tn = (id) => (ctx.types.get(id) || {}).name || '?';
    const pd = this._patDur(patientId); if (pd) packages = packages.map((pk) => ({ ...pk, duration: Number(pk.duration) > 0 ? pk.duration : pd }));
    const r = distributePattern(ctx, { pattern, startDate, packages, patientId: patientId || -1, prefer: tags.includes('late_slots') ? 'late' : 'early' });
    const info = this._describe(pattern); return { pattern, name: info.text, info, sig: sigOf(pattern), bookings: r.bookings || r.placed, unplaced: r.unplaced, adapted: !!r.adapted };
  }
  planFromExamples({ patientId = null, examples, packages, tags = [] }) {
    const { inferPattern } = require('./pattern'); const ex = (examples || []).filter((e) => e.types && e.types.length).sort((a, b) => (a.date < b.date ? -1 : 1));
    const pattern = inferPattern(ex); if (!pattern) return { pattern: null, bookings: [], unplaced: 0, name: '' };
    return this._planPattern(pattern, { patientId, packages, startDate: ex[0].date, tags });
  }
  planFromPattern({ patientId = null, pattern, packages, startDate, tags = [] }) { return this._planPattern(pattern, { patientId, packages, startDate, tags }); }
  rememberPattern({ pattern }) {
    const { sigOf } = require('./pattern'); const s = this.getSettings(); const sig = sigOf(pattern);
    const list = [{ sig, pattern, at: this.now() }, ...(s.sessionPatterns || []).filter((x) => x.sig !== sig)].slice(0, 12);
    this.db.saveSettings({ sessionPatterns: list }); return this.patternList();
  }
  _describe(pattern) { const { describe } = require('./pattern'); const c = this.getCatalog(); const names = new Map(c.types.map((t) => [t.id, t.name])); return describe(pattern, (id) => (names.get(id % 100000) || '?') + (id >= 100000 ? ' ' + (Math.floor(id / 100000) + 1) : ''), { lang: this.getSettings().lang, classes: c.groups }); }
  patternList() {
    const { nameOf } = require('./pattern'); const c = this.getCatalog(); const names = new Map(c.types.map((t) => [t.id, t.name]));
    return (this.getSettings().sessionPatterns || []).filter((x) => x.pattern.days.every((d) => d.types.every((id) => names.has(id)))).map((x) => ({ sig: x.sig, pattern: x.pattern, name: this._describe(x.pattern).text, info: this._describe(x.pattern) }));
  }
  _nextBarcode(id) { return 'CD' + String(id).padStart(6, '0'); }
  savePatient({ patient: p, bookings = null, replaceFuture = false }, actor) {
    const d = this.db, now = this.now();
    return d.tx(() => {
      let id = p.id;
      const f = [p.name, p.age ?? null, p.gender || 'M', p.phone || '', p.phone2 || '', p.address || '', p.notes || '', p.ext_ref || null, p.group_id || null, /^\d{2}:\d{2}$/.test(p.pref_time || '') ? p.pref_time : null];
      if (id) d.run('UPDATE patients SET name=?,age=?,gender=?,phone=?,phone2=?,address=?,notes=?,ext_ref=?,group_id=?,pref_time=?,updated_at=? WHERE id=?', ...f, now, id);
      else {
        id = Number(d.run('INSERT INTO patients(name,age,gender,phone,phone2,address,notes,ext_ref,group_id,pref_time,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', ...f, now, now).lastInsertRowid);
        d.run('UPDATE patients SET barcode=? WHERE id=?', this._nextBarcode(id), id);
      }
      if ('session_min' in p) d.run('UPDATE patients SET session_min=? WHERE id=?', Number(p.session_min) > 0 ? Math.min(480, Math.round(Number(p.session_min))) : null, id);
      if (Array.isArray(p.tagIds)) this._applyTags(id, p.tagIds, actor);
      if (bookings) {
        if (replaceFuture) d.run("UPDATE bookings SET status='cancelled' WHERE patient_id=? AND status IN ('booked','arrived','in_session') AND date>=?", id, this.today());
        const series = Date.now() + id;
        let seq = (d.get('SELECT COALESCE(MAX(seq),0) m FROM bookings WHERE patient_id=? AND status!=\'cancelled\'', id).m) || 0;
        const total = bookings.length;
        for (const b of bookings) {
          const type = d.get('SELECT * FROM session_types WHERE id=?', b.type_id);
          const end = b.end_time || fromMin(toMin(b.time) + (type ? type.duration_min : 30));
          d.run('INSERT INTO bookings(patient_id,series_id,type_id,device_id,therapist_id,date,time,end_time,seq,total,status,price,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            id, b.series_id || series, b.type_id || null, b.device_id || null, b.therapist_id || null, b.date, b.time, end, b.seq || ++seq, b.total || total, 'booked', b.price ?? (type ? type.price : null), b.note || null, actor ? actor.id : null, now);
        }
        if (p.status === undefined) d.run("UPDATE patients SET status='active',status_at=NULL WHERE id=? AND status IN ('completed')", id);
      }
      this._log(actor, p.id ? 'patient.update' : 'patient.create', 'patient', id, { name: p.name, bookings: bookings ? bookings.length : 0 });
      return { id, hints: this.patientHints({ id }) };
    });
  }
  patientHints({ id }) {
    const tags = this._tagsOf([id]).get(id) || [], out = [];
    if (tags.some((t) => t.effect === 'dropout')) out.push('dropout');
    if (tags.some((t) => t.effect === 'late_slots')) out.push('late');
    const st = this.db.get('SELECT status FROM patients WHERE id=?', id);
    if (st && st.status === 'dropped') out.push('was_dropped');
    return out;
  }
  getPatient({ id }) {
    const p = this.db.get('SELECT * FROM patients WHERE id=?', id); if (!p) return null;
    p.tags = this._tagsOf([id]).get(id) || []; p.tagIds = p.tags.map((t) => t.id);
    const bookings = this.db.all(`SELECT b.*, t.name type_name, d.name device_name, th.name therapist_name FROM bookings b LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE b.patient_id=? AND b.status!='cancelled' ORDER BY b.date,b.time`, id);
    const today = this.today();
    bookings.forEach((b) => { b.eff = this._eff(b, today); }); this._packLabels(bookings);
    const attended = bookings.filter((b) => b.eff === 'attended').length, missed = bookings.filter((b) => b.eff === 'missed').length;
    const visits = this.db.all("SELECT a.id,a.date,a.seq,a.time,a.status,a.note,a.source,d.name doctor_name FROM doctor_appointments a LEFT JOIN doctors d ON d.id=a.doctor_id WHERE a.patient_id=? AND a.kind='doctor' ORDER BY a.date DESC,a.seq", id);
    return { ...p, bookings, visits, stats: { attended, missed, streak: this._streak(id, today), upcoming: bookings.filter((b) => b.eff === 'booked' && b.date >= today).length }, hints: this.patientHints({ id }) };
  }
  _eff(b, today) { if (b.status === 'attended' || b.status === 'cancelled') return b.status; if (b.status === 'noshow') return 'missed'; if (b.date < today || (b.date === today && this._dayOver(b.date))) return 'missed'; return b.status === 'arrived' || b.status === 'in_session' ? b.status : 'booked'; }
  _dayOver(date) { const { dayWindow } = require('./scheduler'); const w = dayWindow(this.getSettings(), date); return !!w && date === this.today() && this._minutesOfDay(this.now()) >= w.close; }
  _streak(pid, today) {
    const rows = this.db.all("SELECT status,date FROM bookings WHERE patient_id=? AND status!='cancelled' AND date<? ORDER BY date DESC,time DESC", pid, today);
    let n = 0; for (const r of rows) { if (r.status === 'attended') break; n++; } return n;
  }
  // Who is calling? Matches either phone number of any patient (any status) and returns today's sessions plus the next one, so the secretary can answer by name.
  callerLookup({ number }) {
    const n = parseCaller(number); if (!n) return { number: '', matches: [] }; const today = this.today();
    const rows = this.db.all("SELECT id,name,phone,phone2,status FROM patients WHERE phone<>'' OR phone2<>''").filter((r) => sameNumber(r.phone, n) || sameNumber(r.phone2, n)).slice(0, 5);
    const q = (extra, id, d) => this.db.all(`SELECT b.id,b.date,b.time,b.status,t.name type_name,d.name device_name FROM bookings b LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id WHERE b.patient_id=? AND b.status!='cancelled' AND ${extra} LIMIT 6`, id, d);
    return { number: n, matches: rows.map((r) => ({ id: r.id, name: r.name, status: r.status, today: q('b.date=? ORDER BY b.time', r.id, today), next: q("b.date>? AND b.status='booked' ORDER BY b.date,b.time", r.id, today).slice(0, 1) })) };
  }
  searchPatients({ q = '', status = 'active', limit = 50, groupId = null, tagId = null, incomplete = false }) {
    const like = `%${String(q).trim()}%`; const extra = []; const ea = [];
    if (groupId) { extra.push('AND group_id=?'); ea.push(Number(groupId)); }
    if (tagId) { extra.push('AND id IN (SELECT patient_id FROM patient_tags WHERE tag_id=?)'); ea.push(Number(tagId)); }
    if (incomplete) extra.push("AND id IN (SELECT patient_id FROM bookings WHERE status IN ('booked','arrived') AND (device_id IS NULL OR therapist_id IS NULL))");
    const st = status === 'archive' ? "('completed','archived')" : status === 'dropped' ? "('dropped')" : status === 'all' ? "('active','completed','archived','dropped','maintenance')" : "('active')";
    const rows = this.db.all(`SELECT * FROM patients WHERE status IN ${st} AND (name LIKE ? OR phone LIKE ? OR phone2 LIKE ? OR barcode LIKE ?) ${extra.join(' ')} ORDER BY name LIMIT ?`, like, like, like, like, ...ea, limit);
    const tags = this._tagsOf(rows.map((r) => r.id));
    return rows.map((r) => ({ ...r, tags: tags.get(r.id) || [] }));
  }
  // manual tag edits: only the tags that actually change are checked — auto-only tags can never be toggled by hand (the auto rules own them)
  _applyTags(id, tagIds, actor) {
    const cur = new Set(this.db.all('SELECT tag_id FROM patient_tags WHERE patient_id=?', id).map((r) => r.tag_id)); const next = new Set(tagIds.map(Number));
    const changed = [...next].filter((x) => !cur.has(x)).concat([...cur].filter((x) => !next.has(x)));
    const mode = new Map(this.db.all('SELECT id,mode FROM tags').map((r) => [r.id, r.mode]));
    if (changed.some((x) => mode.get(x) === 'auto')) { const e = new Error('auto-only tag'); e.code = 'TAG_AUTO_ONLY'; throw e; }
    if (changed.length && actor && !this._perms(actor).includes('manual_tags')) { const e = new Error('no permission to edit tags by hand'); e.code = 'TAG_NO_PERM'; throw e; }
    for (const x of changed) { if (next.has(x)) this.db.run('INSERT OR IGNORE INTO patient_tags(patient_id,tag_id,auto) VALUES(?,?,0)', id, x); else this.db.run('DELETE FROM patient_tags WHERE patient_id=? AND tag_id=?', id, x); }
    const mt = this._sysTag('maintenance'); if (mt && changed.includes(mt)) this.setMaintenance({ id, on: next.has(mt) }, actor); // the إدامة label = maintenance status + monthly visits
  }
  setPatientTags({ id, tagIds }, actor) { this.db.tx(() => this._applyTags(id, tagIds, actor)); this._log(actor, 'patient.tags', 'patient', id, { tagIds }); return true; }
  _cancelFuture(id) { return this.db.run("UPDATE bookings SET status='cancelled' WHERE patient_id=? AND status IN ('booked','arrived','in_session') AND date>=?", id, this.today()).changes; }
  _sysTag(effect) { return this.db.get("SELECT id FROM tags WHERE effect=? AND system=1", effect)?.id; }
  dropPatient({ id, reason = '' }, actor) { // انقطاع: label + remove from schedule
    const n = 0; const t = this._sysTag('dropout'); // dropped patients keep their bookings (lowest priority in each hour, daily follow-up alerts)
    if (t) this.db.run('INSERT OR IGNORE INTO patient_tags(patient_id,tag_id) VALUES(?,?)', id, t);
    this.db.run("UPDATE patients SET status='dropped',status_at=?,status_reason=? WHERE id=?", this.now(), reason, id);
    this._log(actor, 'patient.drop', 'patient', id, { cancelled: n }); this._gapNotice(); return { cancelled: n };
  }
  archivePatient({ id }, actor) { // ارشفة: cancel all future, no label
    const n = this._cancelFuture(id);
    this.db.run("UPDATE patients SET status='archived',status_at=? WHERE id=?", this.now(), id);
    this._log(actor, 'patient.archive', 'patient', id, { cancelled: n }); this._gapNotice(); return { cancelled: n };
  }
  restorePatient({ id }, actor) {
    this.db.run("UPDATE patients SET status='active',status_at=NULL,status_reason=NULL WHERE id=?", id);
    this._log(actor, 'patient.restore', 'patient', id); return { hints: this.patientHints({ id }) };
  }
  deletePatient({ id }, actor) {
    this.db.tx(() => { for (const t of ['bookings', 'patient_tags', 'rating_links']) this.db.run(`DELETE FROM ${t} WHERE patient_id=?`, id); this.db.run('DELETE FROM patients WHERE id=?', id); });
    this._log(actor, 'patient.delete', 'patient', id); return true;
  }

  // -- bookings -----------------------------------------------------------------
  // several packs (series) of the SAME session type for the SAME patient on the SAME day: number them 1,2,... (b.pack / b.packs); nothing is added when there is only one
  _packLabels(rows) {
    if (!rows || !rows.length) return rows; const pids = [...new Set(rows.map((r) => r.patient_id))], dates = [...new Set(rows.map((r) => r.date))];
    const all = this.db.all(`SELECT patient_id,type_id,date,series_id FROM bookings WHERE status!='cancelled' AND series_id IS NOT NULL AND patient_id IN (${pids.map(() => '?').join(',')}) AND date IN (${dates.map(() => '?').join(',')})`, ...pids, ...dates);
    const by = new Map(); for (const r of all) { const k = r.patient_id + '|' + r.type_id + '|' + r.date; if (!by.has(k)) by.set(k, new Set()); by.get(k).add(r.series_id); }
    for (const r of rows) { const set = by.get(r.patient_id + '|' + r.type_id + '|' + r.date); if (set && set.size > 1 && r.series_id) { const ord = [...set].sort((a, b) => a - b); r.pack = ord.indexOf(r.series_id) + 1; r.packs = ord.length; } }
    return rows;
  }
  listBookings({ date, from, to, showAll = false, status = 'all', typeId, deviceId, therapistId, groupId, q = '', sort = 'time', dir = 'asc', limit = 60, offset = 0 }) {
    const today = this.today(); const w = ["b.status!='cancelled'"], a = [];
    if (!showAll) { if (date) { w.push('b.date=?'); a.push(date); } else { if (from) { w.push('b.date>=?'); a.push(from); } if (to) { w.push('b.date<=?'); a.push(to); } } }
    if (status === 'attended') w.push("b.status='attended'");
    else if (status === 'notAttended') { w.push("b.status IN ('booked','arrived','in_session') AND b.date<=?"); a.push(today); }
    else if (status === 'missed') { w.push("b.status IN ('booked','arrived','in_session') AND b.date<?"); a.push(today); }
    else if (status === 'upcoming') { w.push("b.status IN ('booked','arrived','in_session') AND b.date>?"); a.push(today); }
    for (const [col, v] of [['b.type_id', typeId], ['b.device_id', deviceId], ['b.therapist_id', therapistId], ['p.group_id', groupId]]) if (v) { w.push(col + '=?'); a.push(v); }
    if (q) { w.push('(p.name LIKE ? OR p.phone LIKE ? OR p.barcode LIKE ?)'); a.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    const order = { time: 'b.date,b.time', status: 'b.status,b.date,b.time', type: 't.name,b.date,b.time', therapist: 'th.name,b.date,b.time', device: 'd.name,b.date,b.time', name: 'p.name,b.date,b.time' }[sort] || 'b.date,b.time';
    const dirSql = dir === 'desc' ? ' DESC' : '';
    const orderSql = order.split(',').map((c) => c + dirSql).join(',');
    const base = `FROM bookings b JOIN patients p ON p.id=b.patient_id LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE ${w.join(' AND ')}`;
    const total = this.db.get(`SELECT COUNT(*) c ${base}`, ...a).c;
    const rows = this.db.all(`SELECT b.*, p.name patient_name, p.phone, p.phone2, p.gender, p.group_id, p.status patient_status, t.name type_name, d.name device_name, th.name therapist_name ${base} ORDER BY ${orderSql} LIMIT ? OFFSET ?`, ...a, limit, offset);
    const tags = this._tagsOf([...new Set(rows.map((r) => r.patient_id))]);
    rows.forEach((r) => { r.eff = this._eff(r, today); r.tags = tags.get(r.patient_id) || []; }); this._packLabels(rows);
    return { rows, total };
  }
  setAttendance({ id, attended }, actor) {
    const b = this.db.get('SELECT * FROM bookings WHERE id=?', id); if (!b) throw new Error('not found');
    const nowMs = this.now();
    this.db.run('UPDATE bookings SET status=?,attended_at=? WHERE id=?', attended ? 'attended' : 'booked', attended ? nowMs : null, id);
    this._log(actor, attended ? 'attend' : 'unattend', 'booking', id, { patient: b.patient_id });
    let notice = null;
    if (attended) {
      const s = this.getSettings();
      const lead = toMin(b.time) - this._minutesOfDay(nowMs);
      if (b.date === todayISO(nowMs) && lead >= (s.earlyArrivalMin ?? 10)) notice = this._gapNotice(b.date);
      this._completeIfDone(b.patient_id);
    } else this.db.run("UPDATE patients SET status='active' WHERE id=? AND status='completed'", b.patient_id);
    return { ok: true, notice };
  }
  _minutesOfDay(ms) { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); }
  _completeIfDone(pid) {
    const left = this.db.get("SELECT COUNT(*) c FROM bookings WHERE patient_id=? AND status IN ('booked','arrived','in_session')", pid).c;
    const done = this.db.get("SELECT COUNT(*) c FROM bookings WHERE patient_id=? AND status='attended'", pid).c;
    if (!left && done) this.db.run("UPDATE patients SET status='completed',status_at=? WHERE id=? AND status='active'", this.now(), pid);
  }
  updateBooking({ id, date, time, deviceId, therapistId, typeId, note, assignArrive }, actor) {
    const b = this.db.get('SELECT * FROM bookings WHERE id=?', id); if (!b) throw new Error('not found');
    const type = this.db.get('SELECT * FROM session_types WHERE id=?', typeId ?? b.type_id);
    const t = time || b.time; const pd = this._patDur(b.patient_id); const end = fromMin(toMin(t) + (pd || (type ? type.duration_min : toMin(b.end_time) - toMin(b.time))));
    this.db.run('UPDATE bookings SET date=?,time=?,end_time=?,device_id=?,therapist_id=?,type_id=?,note=? WHERE id=?', date || b.date, t, end, deviceId === undefined ? b.device_id : deviceId, therapistId === undefined ? b.therapist_id : therapistId, typeId ?? b.type_id, note ?? b.note, id);
    this._log(actor, 'booking.update', 'booking', id, { date, time });
    // attendance by assignment (setting): giving a today's booked session to a therapist counts the patient as arrived; the therapist receives him
    let arrived = false; if (assignArrive && therapistId && this.getSettings().autoCheckinTherapyOnAssign && b.status === 'booked' && (date || b.date) === this.today()) { this.markArrived({ id }, actor); this._log(actor, 'arrive.assign', 'booking', id, { therapistId }); arrived = true; }
    return { arrived, conflicts: this.dayConflicts({ date: date || b.date }).filter((c) => c.bookingIds.includes(id)) };
  }
  // bulk edit of existing sessions (e.g. set the device/therapist of 200 legacy patients' sessions without redistributing anything)
  updateBookings({ ids, deviceId, therapistId, typeId }, actor) {
    const list = [...new Set((ids || []).map(Number))].filter(Boolean); if (!list.length) return { updated: 0, conflicts: 0 };
    this.db.tx(() => { for (const id of list) { const b = this.db.get('SELECT * FROM bookings WHERE id=?', id); if (!b) continue;
      this.db.run('UPDATE bookings SET device_id=?,therapist_id=?,type_id=? WHERE id=?', deviceId === undefined ? b.device_id : deviceId, therapistId === undefined ? b.therapist_id : therapistId, typeId === undefined ? b.type_id : typeId, id); } });
    const dates = [...new Set(this.db.all(`SELECT date FROM bookings WHERE id IN (${list.map(() => '?').join(',')})`, ...list).map((r) => r.date))]; let conflicts = 0;
    for (const d of dates) conflicts += this.dayConflicts({ date: d }).filter((c) => c.bookingIds.some((x) => list.includes(x))).length;
    this._log(actor, 'booking.bulk', 'booking', null, { n: list.length, deviceId, therapistId, typeId }); return { updated: list.length, conflicts };
  }
  cancelBooking({ id }, actor) { this.db.run("UPDATE bookings SET status='cancelled' WHERE id=?", id); this._log(actor, 'booking.cancel', 'booking', id); return true; }
  // Move all of a patient's upcoming sessions to one preferred start time (nearest free slot when that time is taken)
  retimePatient({ id, time, fromDate = null }, actor) {
    if (!/^\d{2}:\d{2}$/.test(time || '')) throw new Error('bad time');
    const from = fromDate || this.today(); const ctx = this._ctx(from); const target = toMin(time);
    const rows = this.db.all("SELECT * FROM bookings WHERE patient_id=? AND status='booked' AND date>=? ORDER BY date,time", id, from);
    let moved = 0, failed = 0;
    for (const b of rows) {
      const dur = toMin(b.end_time) - toMin(b.time); const type = ctx.types.get(b.type_id); const pad = type ? type.min_gap_min || 0 : 0;
      const win = dayWindow(ctx.settings, b.date); const slot = win && findSlot(ctx, { date: b.date, duration: dur, deviceId: b.device_id, therapistId: b.therapist_id, patientId: id, target, patientPad: pad, ignore: [b.id] }, win);
      if (!slot) { failed++; continue; }
      if (slot.time !== b.time) { this.db.run('UPDATE bookings SET time=?,end_time=? WHERE id=?', slot.time, slot.end, b.id); ctx.occ.move(b.id, b.date, slot.time, slot.end); moved++; }
    }
    this.db.run('UPDATE patients SET pref_time=? WHERE id=?', time, id); this._log(actor, 'patient.retime', 'patient', id, { time, moved, failed });
    return { moved, failed, total: rows.length };
  }
  // closures: a holiday closes a whole day; a block removes a time range for every device (both stop the planner and the booking popup)
  listClosures() { const s = this.getSettings(); return { holidays: s.holidays || [], blocks: s.blocks || [] }; }
  addHoliday({ date, reason = '' }, actor) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('BAD_DATE'); const list = (this.getSettings().holidays || []).filter((x) => x.date !== date); list.push({ date, reason: String(reason).slice(0, 80) }); list.sort((a, b) => (a.date < b.date ? -1 : 1)); this.db.saveSettings({ holidays: list }); this._log(actor, 'holiday.add', 'settings', null, { date, reason }); return { holidays: list }; }
  removeHoliday({ date }, actor) { const list = (this.getSettings().holidays || []).filter((x) => x.date !== date); this.db.saveSettings({ holidays: list }); this._log(actor, 'holiday.remove', 'settings', null, { date }); return { holidays: list }; }
  addBlock({ date, from, to, reason = '' }, actor) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !/^\d{2}:\d{2}$/.test(String(from)) || !/^\d{2}:\d{2}$/.test(String(to)) || toMin(to) <= toMin(from)) throw new Error('BAD_RANGE'); const list = (this.getSettings().blocks || []).slice(); const id = (list.reduce((m, x) => Math.max(m, x.id || 0), 0)) + 1; list.push({ id, date, from, to, reason: String(reason).slice(0, 80) }); this.db.saveSettings({ blocks: list }); this._log(actor, 'block.add', 'settings', null, { date, from, to, reason }); return { blocks: list }; }
  removeBlock({ id }, actor) { const list = (this.getSettings().blocks || []).filter((x) => x.id !== Number(id)); this.db.saveSettings({ blocks: list }); this._log(actor, 'block.remove', 'settings', null, { id }); return { blocks: list }; }
  slotCheck({ date, time, typeId, deviceId, therapistId, patientId, ignoreId, duration, others = [] }) { // used by the booking popup to colour options red; `others` = unsaved preview sessions of the same patient
    const ctx = this._ctx(date); others.forEach((o, i) => { if (o && o.date === date && o.time && o.end_time) ctx.occ.add({ id: -9000 - i, patient_id: patientId || -1, device_id: o.device_id || null, therapist_id: o.therapist_id || null, type_id: o.type_id, date: o.date, time: o.time, end_time: o.end_time, status: 'booked' }); }); const type = ctx.types.get(typeId); const dur = Number(duration) > 0 ? Number(duration) : (type ? type.duration_min : 30);
    const win = dayWindow(ctx.settings, date); const issues = [];
    const { conflictsFor } = require('./scheduler');
    const s = toMin(time), e = s + dur;
    if (!win) issues.push({ kind: 'off_day' }); else if (s < win.open || e > win.close) issues.push({ kind: 'outside_hours' });
    if (win && therapistId) { const th = ctx.therapists.find((x) => x.id === therapistId); if (th && !require('./util').workRanges(th, date, win).some(([a, b]) => s >= a && e <= b)) issues.push({ kind: 'therapist_off' }); }
    for (const c of conflictsFor(ctx, { date, s, e, deviceId, therapistId, patientId }, ignoreId ? [ignoreId] : [])) issues.push({ kind: c.kind + '_overlap', bookingId: c.booking.id });
    const sug = issues.length ? suggest(ctx, { id: -1, date, time, end_time: fromMin(e), type_id: typeId, device_id: deviceId, therapist_id: therapistId, patient_id: patientId }, ignoreId ? [ignoreId] : []) : null;
    return { ok: !issues.length, issues, suggestion: sug };
  }

  // Start times that fit one day for a given length: { time, busy } (busy = overlaps something; still selectable, the UI warns)
  // nearest free slot to a requested time on `date` (any device that does the type); null slot when the day is full/closed
  suggestTime({ date, time = null, typeId, patientId = null, note = '' }) {
    const cat = this.getCatalog(); const type = cat.types.find((x) => x.id === Number(typeId)) || cat.types.find((x) => x.active !== 0); if (!type) return { date, requested: null, slot: null, open: false };
    const s = this.getSettings(); const win = dayWindow(s, date); const req = time || require('./reqtime').parseRequestedTime(note, { openHour: win ? Math.floor(win.open / 60) : 8 });
    if (!win) return { date, requested: req, slot: null, open: false, typeId: type.id };
    const toMin = (x) => { const [a, b] = x.split(':').map(Number); return a * 60 + b; }; const target = req ? toMin(req) : win.open; const nowM = date === this.today() ? this._nowMin() : -1;
    let best = null;
    for (const d of cat.devices.filter((x) => x.active !== 0 && (x.typeIds || []).includes(type.id))) {
      for (const sl of this.daySlots({ date, typeId: type.id, deviceId: d.id, patientId: patientId || undefined, step: 15 }).slots) {
        if (sl.busy) continue; const m = toMin(sl.time); if (m < nowM) continue; const dist = Math.abs(m - target);
        if (!best || dist < best.dist || (dist === best.dist && m > toMin(best.time))) best = { time: sl.time, deviceId: d.id, deviceName: d.name, dist };
      }
    }
    return { date, requested: req, typeId: type.id, open: true, slot: best ? { time: best.time, deviceId: best.deviceId, deviceName: best.deviceName, diff: best.dist } : null };
  }
  daySlots({ date, typeId, deviceId, therapistId, patientId, duration, step }) {
    const ctx = this._ctx(date); const win = dayWindow(ctx.settings, date); const type = ctx.types.get(typeId); const dur = Number(duration) > 0 ? Number(duration) : (type ? type.duration_min : 30);
    if (!win) return { open: false, duration: dur, slots: [] };
    const { conflictsFor } = require('./scheduler'); const st = Number(step) > 0 ? Number(step) : (dur < 30 ? 15 : 30);
    const th = therapistId ? ctx.therapists.find((x) => x.id === therapistId) : null; const ranges = th ? require('./util').workRanges(th, date, win) : null;
    const slots = [];
    for (let s = win.open; s + dur <= win.close; s += st) {
      const e = s + dur; if (ranges && !ranges.some(([a, b]) => s >= a && e <= b)) continue;
      slots.push({ time: fromMin(s), busy: conflictsFor(ctx, { date, s, e, deviceId, therapistId, patientId }).length > 0 });
    }
    return { open: true, duration: dur, slots };
  }

  // -- conflicts, gaps, compaction ------------------------------------------------
  dayConflicts({ date }) { return detectConflicts(this._ctx(date), date, date); }
  _gapNotice(date) {
    const today = date || this.today(); const ctx = this._ctx(today);
    const minLen = Math.min(...[...ctx.types.values()].map((t) => t.duration_min), 30);
    const gaps = freeGaps(ctx, today, minLen);
    if (gaps.length) { this._notify('free_gap', { date: today }); return { date: today, gaps }; }
    return null;
  }
  compactionPreview({ fromDate }) {
    const ctx = this._ctx(fromDate || this.today());
    const tags = new Map(); const ids = [...new Set([...ctx.occ.byId.values()].map((b) => b.patient_id))];
    for (const [pid, list] of this._tagsOf(ids)) tags.set(pid, list.map((t) => t.effect));
    const moves = suggestCompaction(ctx, { fromDate: fromDate || this.today(), tagsByPatient: tags });
    const names = new Map(this.db.all('SELECT id,name FROM patients').map((r) => [r.id, r.name]));
    return moves.map((m) => ({ ...m, patientName: names.get(m.patientId) }));
  }
  compactionApply({ moves }, actor) {
    this.db.tx(() => { for (const m of moves) this.db.run('UPDATE bookings SET date=?,time=?,end_time=? WHERE id=?', m.to.date, m.to.time, m.to.end, m.bookingId); });
    this.db.run("UPDATE notifications SET resolved=1 WHERE kind='free_gap'");
    this._log(actor, 'compaction.apply', 'booking', null, { moves: moves.length }); return moves.length;
  }

  // -- absence rules ---------------------------------------------------------------
  sweep() { // run on startup and when the day changes
    const s = this.getSettings(), today = this.today(); const res = { warned: [], removed: [] };
    const pats = this.db.all("SELECT DISTINCT b.patient_id id FROM bookings b JOIN patients p ON p.id=b.patient_id WHERE p.status='active' AND b.status IN ('booked','arrived','in_session') AND b.date<?", today);
    for (const { id } of pats) {
      const n = this._streak(id, today);
      if (n >= s.absenceRemoveAfter) { this.dropPatient({ id, reason: 'auto' }, null); this._notify('dropout_removed', { patientId: id, streak: n }); res.removed.push(id); }
      else if (n >= s.absenceWarnAfter) { const t = this._sysTag('dropout'); if (t) this.db.run('INSERT OR IGNORE INTO patient_tags(patient_id,tag_id) VALUES(?,?)', id, t); this._notify('dropout_warn', { patientId: id, streak: n }); res.warned.push(id); }
    }
    this.db.all("SELECT id FROM patients WHERE status='active'").forEach(({ id }) => {
      const upcoming = this.db.get("SELECT COUNT(*) c FROM bookings WHERE patient_id=? AND status IN ('booked','arrived','in_session') AND date>=?", id, today).c;
      const total = this.db.get("SELECT COUNT(*) c FROM bookings WHERE patient_id=? AND status!='cancelled'", id).c;
      const attended = this.db.get("SELECT COUNT(*) c FROM bookings WHERE patient_id=? AND status='attended'", id).c;
      if (total && !upcoming && attended) this.db.run("UPDATE patients SET status='completed',status_at=? WHERE id=?", this.now(), id);
    });
    try { this._linkDoctorPatients(); this._expireNotifications(); this._autoTags(); this._maintenanceReminders(); this._dailyAlerts(); } catch (e) { res.error = String(e.message); }
    return res;
  }
  listNotifications({ onlyOpen = true } = {}) {
    const names = new Map(this.db.all('SELECT id,name FROM patients').map((r) => [r.id, r.name]));
    return this.db.all(`SELECT * FROM notifications ${onlyOpen ? 'WHERE resolved=0' : ''} ORDER BY id DESC LIMIT 100`).map((n) => { const p = json(n.payload, {}); return { ...n, payload: p, patientName: p.patientId ? names.get(p.patientId) : undefined }; });
  }
  resolveNotification({ id }) { this.db.run('UPDATE notifications SET resolved=1,read=1 WHERE id=?', id); return true; }
  resolveAllNotifications() { return { n: this.db.run('UPDATE notifications SET resolved=1,read=1 WHERE resolved=0').changes }; }
  // an alert about a day that has passed is of no use any more: it leaves the bell by itself
  _expireNotifications() {
    const today = this.today();
    for (const n of this.db.all("SELECT id,payload FROM notifications WHERE resolved=0 AND kind IN ('dropped_call','laggard_confirm','maintenance_remind','free_gap')")) { const d = json(n.payload, {}).date; if (d && d < today) this.db.run('UPDATE notifications SET resolved=1 WHERE id=?', n.id); }
  }

  // -- statistics ----------------------------------------------------------------------
  _agg(rows, today) {
    const r = { total: rows.length, attended: 0, missed: 0, pending: 0, income: 0, loss: 0, expected: 0 };
    for (const b of rows) { const e = this._eff(b, today); const price = b.price || 0;
      if (e === 'attended') { r.attended++; r.income += price; } else if (e === 'missed') { r.missed++; r.loss += price; } else { r.pending++; r.expected += price; } }
    return r;
  }
  dayStats({ date }) {
    const today = this.today();
    const rows = this.db.all(`SELECT b.*, t.name type_name, d.name device_name, th.name therapist_name FROM bookings b LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists th ON th.id=b.therapist_id WHERE b.date=? AND b.status!='cancelled'`, date);
    const by = (key) => { const m = {}; for (const b of rows) { const k = b[key] || '—'; (m[k] = m[k] || []).push(b); } return Object.entries(m).map(([name, list]) => ({ name, ...this._agg(list, today) })).sort((a, b) => b.total - a.total); };
    const hours = {}; for (const b of rows) { const h = b.time.slice(0, 2); hours[h] = (hours[h] || 0) + 1; }
    return { date, ...this._agg(rows, today), byType: by('type_name'), byDevice: by('device_name'), byTherapist: by('therapist_name'), byHour: hours, conflicts: this.dayConflicts({ date }) };
  }
  monthCalendar({ ym }) {
    const [from, to] = monthRange(ym); const today = this.today();
    const rows = this.db.all("SELECT * FROM bookings WHERE date>=? AND date<=? AND status!='cancelled'", from, to);
    const days = {}; for (const b of rows) (days[b.date] = days[b.date] || []).push(b);
    const conflicts = detectConflicts(this._ctx(from), from, to); const confBy = {};
    conflicts.forEach((c) => (confBy[c.date] = confBy[c.date] || []).push(c));
    const out = {}; for (const [date, list] of Object.entries(days)) out[date] = { ...this._agg(list, today), conflicts: confBy[date] || [] };
    for (const date of Object.keys(confBy)) if (!out[date]) out[date] = { total: 0, attended: 0, missed: 0, pending: 0, income: 0, loss: 0, expected: 0, conflicts: confBy[date] };
    return { ym, days: out, month: this._agg(rows, today), absentees: this.absentees({ from, to, limit: 5 }) };
  }
  absentees({ from, to, limit = 100 }) {
    const today = this.today(); const where = from ? 'AND b.date>=? AND b.date<=?' : '';
    const rows = this.db.all(`SELECT b.patient_id pid, p.name, p.phone, p.status, COUNT(*) total, SUM(CASE WHEN b.status='attended' THEN 1 ELSE 0 END) att FROM bookings b JOIN patients p ON p.id=b.patient_id WHERE b.status!='cancelled' AND b.date<? ${where} GROUP BY b.patient_id`, today, ...(from ? [from, to] : []));
    const tags = this._tagsOf(rows.map((r) => r.pid));
    return rows.map((r) => ({ patientId: r.pid, name: r.name, phone: r.phone, status: r.status, total: r.total, attended: r.att, missed: r.total - r.att, rate: r.total ? (r.total - r.att) / r.total : 0, streak: this._streak(r.pid, today), tags: tags.get(r.pid) || [] }))
      .filter((r) => r.missed > 0).sort((a, b) => b.streak - a.streak || b.missed - a.missed).slice(0, limit);
  }

  // -- tools -------------------------------------------------------------------------------
  _vars(p, s, lang) { return { title: M.titleFor(p.gender, s, lang), name: M.shortName(p.name), clinic: s.clinic.name || '' }; }
  // -- duplicate patients: groups of near-identical names, offered as problems that can be merged or left alone ------------------
  duplicateGroups() {
    const now = Date.now(); if (this._dupCache && now - this._dupCache.at < 20000 && this._dupCache.n === this.db.get('SELECT COUNT(*) c FROM patients').c + this.db.get('SELECT COUNT(*) c FROM dup_ignored').c) return this._dupCache.v;
    const pats = this.db.all("SELECT p.id,p.name,p.phone,p.created_at,(SELECT COUNT(*) FROM bookings b WHERE b.patient_id=p.id AND b.status!='cancelled') sessions FROM patients p WHERE p.status!='archived'");
    const ign = new Set(this.db.all('SELECT a,b FROM dup_ignored').map((r) => r.a + '-' + r.b)); const toks = new Map(); const byTok = new Map();
    for (const p of pats) { const k = norm(p.name); toks.set(p.id, k); if (k.length >= 2) for (const w of new Set(k)) { if (w.length < 3) continue; (byTok.get(w) || byTok.set(w, []).get(w)).push(p); } }
    const parent = new Map(pats.map((p) => [p.id, p.id])); const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; }; const seen = new Set();
    for (const list of byTok.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], lo = Math.min(a.id, b.id), hi = Math.max(a.id, b.id), key = lo + '-' + hi; if (seen.has(key) || ign.has(key)) continue; seen.add(key);
      if (nameScore(a.name, b.name) >= 0.85) parent.set(find(a.id), find(b.id));
    }
    const groups = new Map(); for (const p of pats) { const r = find(p.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(p); }
    const v = [...groups.values()].filter((g) => g.length > 1).map((g) => { g.sort((x, y) => y.sessions - x.sessions || x.id - y.id); return { keepId: g[0].id, patients: g.map((p) => ({ id: p.id, name: p.name, phone: p.phone || '', sessions: p.sessions })) }; }).sort((x, y) => x.patients[0].name.localeCompare(y.patients[0].name));
    this._dupCache = { at: now, n: this.db.get('SELECT COUNT(*) c FROM patients').c + this.db.get('SELECT COUNT(*) c FROM dup_ignored').c, v }; return v;
  }
  ignoreDuplicates({ ids }, actor) { const l = [...new Set(ids.map(Number))].sort((x, y) => x - y); this.db.tx(() => { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) this.db.run('INSERT OR IGNORE INTO dup_ignored(a,b) VALUES(?,?)', l[i], l[j]); }); this._dupCache = null; this._log(actor, 'dup.ignore', 'patient', null, { ids: l }); return true; }
  // every session, tag and link of `dropId` moves to `keepId`; empty fields on the kept record are filled from the dropped one
  mergePatients({ keepId, dropId }, actor) {
    if (keepId === dropId) throw new Error('same patient'); const k = this.db.get('SELECT * FROM patients WHERE id=?', keepId), d = this.db.get('SELECT * FROM patients WHERE id=?', dropId); if (!k || !d) throw new Error('not found');
    this.db.tx(() => {
      this.db.run('UPDATE bookings SET patient_id=?,patient_sync_id=? WHERE patient_id=?', keepId, k.sync_id || null, dropId);
      this.db.run('INSERT OR IGNORE INTO patient_tags(patient_id,tag_id,auto) SELECT ?,tag_id,auto FROM patient_tags WHERE patient_id=?', keepId, dropId);
      this.db.run('UPDATE rating_links SET patient_id=? WHERE patient_id=?', keepId, dropId); this.db.run('UPDATE doctor_appointments SET patient_id=? WHERE patient_id=?', keepId, dropId);
      const fill = {}; for (const c of ['phone', 'phone2', 'address', 'age', 'group_id', 'pref_time', 'session_min', 'ext_ref']) if ((k[c] == null || k[c] === '') && d[c] != null && d[c] !== '') fill[c] = d[c];
      if (d.notes && d.notes !== k.notes) fill.notes = [k.notes, d.notes].filter(Boolean).join('\n');
      for (const [c, v] of Object.entries(fill)) this.db.run(`UPDATE patients SET ${c}=? WHERE id=?`, v, keepId);
      this.db.run('DELETE FROM patient_tags WHERE patient_id=?', dropId); this.db.run('DELETE FROM dup_ignored WHERE a=? OR b=?', dropId, dropId); this.db.run('DELETE FROM patients WHERE id=?', dropId);
    });
    this._dupCache = null; this._log(actor, 'patient.merge', 'patient', keepId, { dropped: dropId, name: d.name }); return { keepId };
  }
  mergeDuplicates({ keepId, ids }, actor) { let n = 0; for (const id of ids) { if (id === keepId) continue; this.mergePatients({ keepId, dropId: id }, actor); n++; } return { merged: n }; }
  // -- resets (Settings > danger zone) ---------------------------------------------
  // tags: every patient starts clean; automatic rules only look at sessions from today on
  resetTags(_, actor) { const n = this.db.get('SELECT COUNT(*) c FROM patient_tags').c; this.db.tx(() => { this.db.run('DELETE FROM patient_tags'); this.db.saveSettings({ tagsResetAt: this.today() }); }); this._log(actor, 'reset.tags', 'tags', null, { removed: n }); return { removed: n }; }
  // notifications: acknowledge every call-centre alert; reminder markers go back to "not sent"
  resetNotifications(_, actor) { const a = this.db.run("UPDATE doctor_appointments SET cc_alert=0 WHERE cc_alert=1").changes; const w = this.db.run("UPDATE bookings SET wa_status='none' WHERE wa_status IS NOT NULL AND wa_status!='none'").changes; this._log(actor, 'reset.notifications', 'notifications', null, { alerts: a, reminders: w }); return { alerts: a, reminders: w }; }
  // automation settings back to the defaults (patients, sessions, catalog, clinic profile and working hours are untouched)
  resetAutomation(_, actor) {
    const { DEFAULTS } = require('./defaults'); const keys = ['autoTags', 'laggardMisses', 'committedStreak', 'absenceWarnAfter', 'absenceRemoveAfter', 'earlyArrivalMin', 'lateAlertMin', 'maintenancePerMonth', 'msg', 'sessionLine'];
    const patch = {}; for (const k of keys) if (k in DEFAULTS) patch[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); patch.tagsResetAt = null;
    this.db.saveSettings(patch); this.db.run('DELETE FROM tag_rules'); this.db.run("DELETE FROM settings WHERE key='seed.rulesV1'"); this.db._seed(); this._log(actor, 'reset.automation', 'settings', null, Object.keys(patch)); return { ok: true };
  }
  // urgent: today's booked sessions whose patient has not arrived `lateAlertMin` minutes after the start
  lateAlerts() {
    const s = this.getSettings(), lim = Number(s.lateAlertMin) || 30, today = this.today(), nowM = this._nowMin(); const mins = (x) => { const [a, b] = String(x || '').split(':').map(Number); return a * 60 + (b || 0); };
    return this.db.all(`SELECT b.id,b.patient_id,b.time,b.type_id,b.device_id,b.therapist_id,p.name,p.phone,p.phone2,p.gender,t.name type_name,d.name device_name FROM bookings b JOIN patients p ON p.id=b.patient_id LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id WHERE b.date=? AND b.status='booked' AND b.time IS NOT NULL ORDER BY b.time`, today)
      .map((b) => ({ id: b.id, patientId: b.patient_id, name: b.name, phone: b.phone || b.phone2 || '', time: b.time, late: nowM - mins(b.time), typeId: b.type_id, deviceId: b.device_id, typeName: b.type_name || '', deviceName: b.device_name || '', gender: b.gender }))
      .filter((b) => b.late >= lim);
  }
  // barcode scan -> everything the floating card needs: the patient, and today's nearest live session (upcoming first, else the last one that already started)
  scanLookup({ code }) {
    const c = String(code || '').trim().toUpperCase(); if (!c) return null;
    const p = this.db.get('SELECT id,name,phone,barcode,status FROM patients WHERE barcode=?', c); if (!p) return null;
    const mins = (x) => { const [a, b] = String(x || '').split(':').map(Number); return a * 60 + (b || 0); }; const nowM = this._nowMin();
    const rows = this.db.all("SELECT b.id,b.time,b.status,b.type_id,b.device_id,b.therapist_id,t.name type_name,d.name device_name,h.name therapist_name FROM bookings b LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id LEFT JOIN therapists h ON h.id=b.therapist_id WHERE b.patient_id=? AND b.date=? AND b.status IN ('booked','arrived','in_session','attended') ORDER BY b.time", p.id, this.today());
    const live = rows.filter((r) => r.status !== 'attended'); const pick = live.find((r) => mins(r.time) + 15 >= nowM) || live[live.length - 1] || null;
    const b = pick ? { id: pick.id, time: pick.time, status: pick.status, typeName: pick.type_name || '', deviceName: pick.device_name || '', therapistName: pick.therapist_name || '' } : null;
    return { patient: { id: p.id, name: p.name, phone: p.phone || '', barcode: p.barcode, archived: p.status !== 'active' }, booking: b, todayCount: rows.length };
  }
  // conflicts of the next N days with names + the system's own suggested move (shown in the notification centre)
  conflictAlerts({ days = 7 } = {}) {
    const from = this.today(), to = addDays(from, Math.max(1, Math.min(31, Number(days) || 7))); const out = detectConflicts(this._ctx(from), from, to);
    const ids = [...new Set(out.flatMap((c) => c.bookingIds))]; if (!ids.length) return [];
    const rows = this.db.all(`SELECT b.id,b.date,b.time,b.type_id,b.device_id,p.name patient_name,t.name type_name,d.name device_name FROM bookings b JOIN patients p ON p.id=b.patient_id LEFT JOIN session_types t ON t.id=b.type_id LEFT JOIN devices d ON d.id=b.device_id WHERE b.id IN (${ids.map(() => '?').join(',')})`, ...ids); const by = new Map(rows.map((r) => [r.id, r]));
    const dn = new Map(this.getCatalog().devices.map((d) => [d.id, d.name]));
    return out.map((c) => { const mv = by.get(c.bookingIds[c.bookingIds.length - 1]); return { key: c.kind + ':' + c.bookingIds.join('-'), date: c.date, kind: c.kind, bookingIds: c.bookingIds, moveId: mv ? mv.id : null, typeId: mv ? mv.type_id : null,
      items: c.bookingIds.map((id) => by.get(id)).filter(Boolean).map((r) => ({ id: r.id, name: r.patient_name, time: r.time, typeName: r.type_name || '', deviceName: r.device_name || '' })),
      suggestion: c.suggestion ? { ...c.suggestion, deviceName: dn.get(c.suggestion.deviceId) || '' } : null }; });
  }
  // automatic fix: move the later booking of each conflict to the suggested slot (re-checked one by one so earlier moves can't create a new clash)
  resolveConflicts({ keys }, actor) {
    const want = new Set(keys || []); const done = []; const skipped = [];
    for (const c of this.conflictAlerts({ days: 31 })) {
      if (!want.has(c.key)) continue; if (!c.suggestion || !c.moveId) { skipped.push(c.key); continue; }
      try { this.updateBooking({ id: c.moveId, date: c.suggestion.date, time: c.suggestion.time, deviceId: c.suggestion.deviceId }, actor); done.push(c.key); } catch { skipped.push(c.key); }
    }
    this._log(actor, 'conflict.autofix', 'booking', null, { fixed: done.length, skipped: skipped.length }); return { fixed: done.length, skipped: skipped.length };
  }
  noShow({ id }, actor) { const b = this._bk(id); if (b.status === 'attended' || b.status === 'in_session') throw new Error('session already started'); this.db.run("UPDATE bookings SET status='noshow' WHERE id=?", id); this._log(actor, 'noshow', 'booking', id, { patient: b.patient_id }); return true; }
  // everyone booked for one session type on one day, with a ready WhatsApp text each (right-click on the type in a calendar day)
  dayReminders({ date, typeId }) {
    const s = this.getSettings(), lang = s.lang, tpl = (s.msg[lang] || s.msg.ar).dayReminder || s.msg.ar.dayReminder; const win = dayWindow(s, date);
    const { rows } = this.listBookings({ date, typeId: Number(typeId), limit: 1000, sort: 'time' });
    const mins = (x) => { const [a, b] = String(x || '').split(':').map(Number); return a * 60 + (b || 0); };
    const items = rows.filter((r) => !['attended', 'missed'].includes(r.status)).map((b) => {
      const odd = !b.time || (win && (mins(b.time) < win.open || mins(b.time) >= win.close)) || (b.end_time && mins(b.end_time) <= mins(b.time));
      const phone = b.phone || b.phone2 || '';
      const text = M.render(tpl, { ...this._vars({ gender: b.gender, name: b.patient_name }, s, lang), sessionType: b.type_name || '', date: M.fmtDate(b.date, lang), time: b.time ? M.fmtTime(b.time, lang) : '', therapist: b.therapist_name || '' });
      return { bookingId: b.id, patientId: b.patient_id, name: b.patient_name, phone, time: b.time || '', typeName: b.type_name || '', therapist: b.therapist_name || '', sent: b.wa_status === 'sent' || b.wa_status === 'replied', odd: !!odd, text };
    });
    const type = this.getCatalog().types.find((x) => x.id === Number(typeId));
    return { date, typeName: type ? type.name : '', items, oddCount: items.filter((i) => i.odd).length };
  }
  reminderList({ date }) {
    const s = this.getSettings(), lang = s.lang, tpl = s.msg[lang].reminder;
    const { rows } = this.listBookings({ date, limit: 1000, sort: 'time' });
    const by = new Map(); for (const r of rows) (by.get(r.patient_id) || by.set(r.patient_id, []).get(r.patient_id)).push(r);
    const out = [];
    for (const [pid, list] of by) {
      const p = list[0];
      const lines = list.map((b) => M.render(s.sessionLine, { type: b.type_name || '', date: M.fmtDate(b.date, lang), time: M.fmtTime(b.time, lang) })).join('\n');
      const text = M.render(tpl, { ...this._vars({ gender: p.gender, name: p.patient_name }, s, lang), sessions: lines });
      const phones = [p.phone, p.phone2].filter(Boolean);
      out.push({ patientId: pid, name: p.patient_name, phones, bookingIds: list.map((b) => b.id), wa: list.map((b) => b.wa_status)[0], text, urls: phones.map((ph) => M.waUrl(ph, text, s.countryCode)) });
    }
    return out;
  }
  reminderUpcoming({ patientId, days = 60 }) { // all upcoming sessions: type + date + time only (no therapist)
    const s = this.getSettings(), lang = s.lang; const today = this.today();
    const p = this.db.get('SELECT * FROM patients WHERE id=?', patientId);
    const rows = this.db.all("SELECT b.*, t.name type_name FROM bookings b LEFT JOIN session_types t ON t.id=b.type_id WHERE b.patient_id=? AND b.status IN ('booked','arrived','in_session') AND b.date>=? AND b.date<=? ORDER BY b.date,b.time", patientId, today, addDays(today, days));
    const lines = rows.map((b) => M.render(s.sessionLine, { type: b.type_name || '', date: M.fmtDate(b.date, lang), time: M.fmtTime(b.time, lang) })).join('\n');
    const text = M.render(s.msg[lang].reminder, { ...this._vars(p, s, lang), sessions: lines });
    return { text, phones: [p.phone, p.phone2].filter(Boolean), urls: [p.phone, p.phone2].filter(Boolean).map((ph) => M.waUrl(ph, text, s.countryCode)) };
  }
  // reminders for one doctor's queue of a day, in queue order (session requests and finished visits are not part of it)
  doctorReminders({ doctorId, date, id = null }) {
    const s = this.getSettings(), lang = s.lang === 'en' ? 'en' : 'ar'; const { DEFAULTS } = require('./defaults'); const tpl = (s.msg[lang] && s.msg[lang].doctorVisit) || DEFAULTS.msg[lang].doctorVisit;
    const rows = id ? this.db.all("SELECT * FROM doctor_appointments WHERE id=? AND kind='doctor'", id) : this.db.all("SELECT * FROM doctor_appointments WHERE doctor_id=? AND date=? AND kind='doctor' AND archived=0 AND status!='finished' ORDER BY seq,id", Number(doctorId) || 0, date || this.today());
    const docs = new Map(this.db.all('SELECT id,name FROM doctors').map((d) => [d.id, d.name]));
    const items = rows.map((r) => { const p = r.patient_id ? this.db.get('SELECT gender,phone FROM patients WHERE id=?', r.patient_id) : null; const phone = r.phone || (p && p.phone) || '';
      const text = M.render(tpl, { ...this._vars({ gender: p && p.gender, name: r.patient_name }, s, lang), doctor: docs.get(r.doctor_id) || '', date: M.fmtDate(r.date, lang), time: r.time ? M.fmtTime(r.time, lang) : '', atTime: r.time ? (lang === 'en' ? ' at ' : ' الساعة ') + M.fmtTime(r.time, lang) : '', seq: r.seq });
      return { id: r.id, name: r.patient_name, phone, seq: r.seq, time: r.time || '', sent: !!r.wa_sent_at, text }; });
    const d0 = rows[0] || {}; return { doctor: docs.get(id ? d0.doctor_id : Number(doctorId)) || '', date: (id ? d0.date : date) || this.today(), items };
  }
  markDoctorReminder({ id, sent = true }) { this.db.run('UPDATE doctor_appointments SET wa_sent_at=? WHERE id=?', sent ? this.now() : null, id); return true; }
  setWaStatus({ ids, status }) { for (const id of ids) this.db.run('UPDATE bookings SET wa_status=? WHERE id=?', status, id); return true; }
  callScript({ bookingId, patientId }) {
    const s = this.getSettings(), lang = s.lang;
    const b = bookingId ? this.db.get('SELECT * FROM bookings WHERE id=?', bookingId) : this.db.get("SELECT * FROM bookings WHERE patient_id=? AND status IN ('booked','arrived','in_session') AND date>=? ORDER BY date,time LIMIT 1", patientId, this.today());
    const p = this.db.get('SELECT * FROM patients WHERE id=?', b ? b.patient_id : patientId);
    return { phone: p.phone, text: M.render(s.msg[lang].call, { ...this._vars(p, s, lang), date: b ? M.fmtDate(b.date, lang) : '', time: b ? M.fmtTime(b.time, lang) : '' }) };
  }
  receiptData({ patientId, scope = 'upcoming' }) {
    const p = this.getPatient({ id: patientId }); const today = this.today();
    let list = p.bookings; if (scope === 'today') list = list.filter((b) => b.date === today); else if (scope === 'upcoming') list = list.filter((b) => b.date >= today);
    return { patient: p, bookings: list, settings: this.getSettings(), today };
  }
  // Session rating links: one unguessable token per attended session; the public form lives at settings.ratingBase (link supplied later).
  createRatingLinks({ date }, actor) {
    const base = String(this.getSettings().ratingBase || '').replace(/\/+$/, ''); const out = [];
    const rows = this.db.all("SELECT b.id,b.patient_id,p.name,p.phone,p.phone2 FROM bookings b JOIN patients p ON p.id=b.patient_id WHERE b.date=? AND b.status='attended'", date || this.today());
    for (const b of rows) {
      let r = this.db.get('SELECT token FROM rating_links WHERE booking_id=?', b.id);
      if (!r) { const token = crypto.randomBytes(12).toString('base64url'); this.db.run('INSERT INTO rating_links(patient_id,booking_id,token,created_at) VALUES(?,?,?,?)', b.patient_id, b.id, token, this.now()); r = { token }; }
      out.push({ bookingId: b.id, patientId: b.patient_id, name: b.name, phone: b.phone, token: r.token, url: base ? `${base}/${r.token}` : '' });
    }
    this._log(actor, 'ratings.create', 'booking', null, { n: out.length }); return { base, links: out };
  }
  listAudit({ limit = 100, offset = 0 }) { return this.db.all('SELECT * FROM audit_log ORDER BY id DESC LIMIT ? OFFSET ?', limit, offset); }
}
module.exports = { Service, hash, redactMoney };

Object.assign(Service.prototype, require('./floor'));
Object.assign(Service.prototype, require('./staff'));
Object.assign(Service.prototype, require('./payroll'));
Object.assign(Service.prototype, require('./biometric'));
 
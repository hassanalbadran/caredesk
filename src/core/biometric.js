'use strict';
// Fingerprint terminals -> staff attendance. A device knows people by a number (the id typed when they were enrolled on the device); CareDesk links that
// number to a therapist or doctor once, and every punch after that becomes a check-in / check-out in the attendance register. Mixed into Service.prototype.
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const DOUBLE_SCAN_MS = 2 * 60 * 1000; // the same finger twice within two minutes is one scan

module.exports = {
  bioList() {
    const links = this.db.all('SELECT * FROM staff_biometric ORDER BY id'); const by = new Map(links.map((l) => [l.kind + ':' + l.staff_id, l]));
    return this.staffList().map((s) => { const l = by.get(s.kind + ':' + s.id); return { kind: s.kind, id: s.id, name: s.name, active: s.active, linkId: l ? l.id : null, bio_id: l ? l.bio_id : null, name_on_device: l ? l.name_on_device : null, linked_at: l ? l.linked_at : null }; });
  },
  // one person has one device number; a device number belongs to one person (linking it again moves it)
  bioLink({ kind, staff_id, bio_id, name_on_device = '' }, actor) {
    bio_id = String(bio_id == null ? '' : bio_id).trim(); if (!bio_id) throw new Error('bio id required'); if (!this._staffRow(kind, staff_id)) throw new Error('not found');
    this.db.tx(() => { this.db.run('DELETE FROM staff_biometric WHERE bio_id=? OR (kind=? AND staff_id=?)', bio_id, kind, staff_id); this.db.run('INSERT INTO staff_biometric(kind,staff_id,bio_id,name_on_device,linked_at,by) VALUES(?,?,?,?,?,?)', kind, staff_id, bio_id, name_on_device, this.now(), actor ? actor.name : ''); });
    this._log(actor, 'bio.link', kind, staff_id, { bio_id }); return this.bioList().find((x) => x.kind === kind && x.id === staff_id);
  },
  bioUnlink({ kind, staff_id }, actor) { this.db.run('DELETE FROM staff_biometric WHERE kind=? AND staff_id=?', kind, staff_id); this._log(actor, 'bio.unlink', kind, staff_id, {}); return { ok: true }; },
  bioOwner(bio_id) { return this.db.get('SELECT * FROM staff_biometric WHERE bio_id=?', String(bio_id)); },
  // punches from a device (live or downloaded) -> register. Safe to feed the same punches twice.
  bioIngest({ device, punches }, actor) {
    const res = { added: 0, duplicate: 0, unknown: [], checked: 0 }; const unknown = new Set(); const list = [...punches].sort((a, b) => a.ts - b.ts);
    this.db.tx(() => {
      for (const p of list) {
        const id = String(p.bio_id); const ins = this.db.run('INSERT OR IGNORE INTO zk_punches(device,bio_id,ts,state,mapped) VALUES(?,?,?,?,0)', String(device), id, p.ts, p.state == null ? null : p.state);
        if (!ins.changes) { res.duplicate++; continue; } res.added++;
        const own = this.bioOwner(id); if (!own) { unknown.add(id); continue; }
        if (this._applyPunch(own, p.ts)) res.checked++; this.db.run('UPDATE zk_punches SET mapped=1 WHERE device=? AND bio_id=? AND ts=?', String(device), id, p.ts);
      }
    });
    res.unknown = [...unknown]; if (res.checked) this._log(actor || null, 'bio.ingest', 'device', String(device), { checked: res.checked }); return res;
  },
  // first scan of a shift = in, next = out, and so on (a person may have a morning and an evening shift)
  _applyPunch(own, ts) {
    const date = dayOf(ts); const open = this.db.get('SELECT * FROM staff_attendance WHERE kind=? AND staff_id=? AND date=? AND out_at IS NULL ORDER BY in_at DESC', own.kind, own.staff_id, date);
    const last = this.db.get('SELECT MAX(MAX(in_at), COALESCE(MAX(out_at),0)) m FROM staff_attendance WHERE kind=? AND staff_id=? AND date=?', own.kind, own.staff_id, date);
    if (last && last.m && Math.abs(ts - last.m) < DOUBLE_SCAN_MS) return false;
    if (open) { if (ts <= open.in_at) return false; this.db.run('UPDATE staff_attendance SET out_at=? WHERE id=?', ts, open.id); } else this.db.run('INSERT INTO staff_attendance(kind,staff_id,date,in_at,by) VALUES(?,?,?,?,?)', own.kind, own.staff_id, date, ts, 'biometric');
    return true;
  },
  // numbers that scanned but belong to nobody yet (shown so the admin can link them)
  bioUnknown({ days = 14 } = {}) { return this.db.all('SELECT bio_id, COUNT(*) n, MAX(ts) last FROM zk_punches WHERE mapped=0 AND ts>=? AND bio_id NOT IN (SELECT bio_id FROM staff_biometric) GROUP BY bio_id ORDER BY last DESC', this.now() - days * 864e5); },
  // after linking, punches that were waiting for that number are applied
  bioReplay({ bio_id }, actor) {
    const own = this.bioOwner(bio_id); if (!own) return { applied: 0 }; let n = 0;
    this.db.tx(() => { for (const p of this.db.all('SELECT * FROM zk_punches WHERE bio_id=? AND mapped=0 ORDER BY ts', String(bio_id))) { if (this._applyPunch(own, p.ts)) n++; this.db.run('UPDATE zk_punches SET mapped=1 WHERE id=?', p.id); } });
    if (n) this._log(actor, 'bio.replay', own.kind, own.staff_id, { applied: n }); return { applied: n };
  }
};

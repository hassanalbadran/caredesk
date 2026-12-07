// Background poller: asks the proxy for each center's appointments every `pollMs`, compares, and only wakes the page when something changed.
let cfg = { base: '', token: '', pollMs: 30000 }, watch = null, timer = null, busy = false; const snap = {};
const post = (m) => postMessage(m);
onmessage = (e) => { const m = e.data;
  if (m.cmd === 'config') cfg = { ...cfg, ...m }; else if (m.cmd === 'watch') { watch = m; poll(); } else if (m.cmd === 'refresh') poll(); else if (m.cmd === 'stop') { clearTimeout(timer); watch = null; } };
async function one(id) {
  try {
    const r = await fetch(`${cfg.base}/api/${id}/appointments?from=${watch.from}&to=${watch.to}`, { headers: { Authorization: 'Bearer ' + cfg.token }, cache: 'no-store' });
    if (r.status === 401 || r.status === 403) return post({ type: 'auth' });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || 'bad reply');
    const rows = j.data, sig = rows.map((x) => [x.id, x.status, x.seq, x.time, x.patient_name, x.phone, x.age, x.address, x.doctor_id, x.missing.join()].join('|')).join('~');
    const k = id + watch.from, prev = snap[k]; snap[k] = { sig, ids: new Set(rows.map((x) => x.id)) };
    if (!prev || prev.sig !== sig) post({ type: 'rows', center: id, from: watch.from, off: !!j.offline, rows, newRows: prev ? rows.filter((x) => !prev.ids.has(x.id)).map((x) => ({ id: x.id, name: x.patient_name, by: x.added_by })) : [], at: Date.now() }); else post({ type: 'ok', center: id, off: !!j.offline, at: Date.now() });
  } catch { post({ type: 'err', center: id }); }
}
async function poll() { clearTimeout(timer); if (!watch) return; if (busy) return; busy = true; try { await Promise.all(watch.centers.map(one)); } finally { busy = false; } timer = setTimeout(poll, cfg.pollMs); }

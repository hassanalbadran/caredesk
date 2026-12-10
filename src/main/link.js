'use strict';
// CareDesk Link client: ONE outbound WebSocket from this PC to the hub (no open ports, no tunnel, works behind any router/NAT).
// The hub forwards call-centre bookings and phone commands here; requests are answered by the same code as the local HTTP API.
const SLOW = [1000, 2000, 5000, 10000, 30000, 60000];
function create({ getToken, hubUrl, handle, command, name, version, snapshot = () => null, blank = () => 0, planeSecret = () => '', onCfg = () => {}, onRep = () => {}, syncEngine = null, syncCenter = () => '', fetchFn = globalThis.fetch, WS = globalThis.WebSocket, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout, setIntervalFn = setInterval, clearIntervalFn = clearInterval, onState = () => {} }) {
  let ws = null, tries = 0, timer = null, hb = null, want = false, state = 'off', last = null, sent = '', syncBusy = false;
  const sync = (force) => { try { const d = snapshot(); if (!d) return; const b = Math.max(0, Number(blank()) || 0); const j = JSON.stringify([d, b]); if (force || j !== sent) { sent = j; send({ t: 'sync', doctors: d, blank: b }); } } catch { /* snapshot is optional */ } }; // doctors + hours: sent on connect and whenever they change
  const plane = () => { try { const x = planeSecret(); const all = (Array.isArray(x) ? x : [x]).filter(Boolean); if (all.length) send({ t: 'plane', secret: all[0], secrets: all }); } catch { /* optional */ } };
  async function syncRequest(method, path, body) {
    const token = await getToken(), center = syncCenter();
    if (!token || !center) return { status: 401, json: { ok: false, error: 'sync not authorized for a centre' } };
    const response = await fetchFn(`${hubUrl.replace(/\/+$/, '')}/v1/c/${encodeURIComponent(center)}${path}`, { method, headers: { Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const json = await response.json().catch(() => ({})); return { status: response.status, json, data: json.data };
  }
  const set = (s, extra) => { state = s; last = { state: s, at: Date.now(), ...extra }; onState(last); };
  const send = (o) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch { /* closing */ } };
  async function connect() {
    if (!want) return; clearTimeoutFn(timer); set('connecting');
    let tok; try { tok = await getToken(); } catch { tok = null; }
    if (!tok) { set('no-token'); return retry(); }
    try { ws = new WS(hubUrl.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws?t=' + encodeURIComponent(tok)); } catch { return retry(); }
    ws.onopen = () => { tries = 0; set('online'); send({ t: 'hello', name: name(), version: version() }); sync(true); plane(); send({ t: 'cfgpull' }); if (syncEngine) syncEngine.onReconnect().catch(() => {}); clearIntervalFn(hb); hb = setIntervalFn(() => { send({ t: 'hb' }); sync(false); }, 45000); };
    ws.onmessage = async (ev) => {
      let m; try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); } catch { return; }
      if (m.t === 'cfg') { try { onCfg(m.bundle || null); } catch { /* optional */ } return; }
      if (typeof m.t === 'string' && m.t.startsWith('rep.')) { try { onRep(m); } catch { /* replication must never break the link */ } return; }
      if (m.t === 'sync:available') { if (syncEngine) syncEngine.onReconnect().catch(() => {}); return; }
      if (m.t === 'req') { let r; try { r = await handle(m.method, m.path, m.body); } catch (e) { r = { status: 500, json: { ok: false, error: String((e && e.message) || e) } }; } send({ t: 'res', id: m.id, status: r.status, json: r.json }); }
      else if (m.t === 'cmd') { let r; try { r = { status: 200, json: { ok: true, data: await command(m.cmd, m.args || {}) } }; } catch (e) { r = { status: 400, json: { ok: false, error: String((e && e.message) || e) } }; } send({ t: 'res', id: m.id, status: r.status, json: r.json }); }
    };
    ws.onclose = (ev) => { clearIntervalFn(hb); ws = null; if (want) { set('offline', { code: ev && ev.code }); retry(ev && ev.code === 1008 ? true : false); } };
    ws.onerror = () => { /* onclose follows */ };
  }
  function retry(slow) { if (!want) return; const d = slow ? 60000 : SLOW[Math.min(tries++, SLOW.length - 1)]; timer = setTimeoutFn(connect, d); }
  return {
    start() { if (want) return; want = true; tries = 0; connect(); if (syncEngine) syncEngine.start(); },
    syncNow() { return syncEngine ? syncEngine.syncNow() : Promise.resolve({ ok: false, code: 'SYNC_DISABLED' }); },
    syncStatus() { return syncEngine ? syncEngine.status() : { state: 'disabled', queued: 0 }; },
    syncRequest,
    stop() { want = false; clearTimeoutFn(timer); clearIntervalFn(hb); try { ws && ws.close(1000); } catch { /* ignore */ } ws = null; if (syncEngine) syncEngine.stop(); set('off'); },
    send, // raw frame (replication)
    cfgPut(bundle) { send({ t: 'cfgput', bundle }); }, cfgPull() { send({ t: 'cfgpull' }); },
    syncPush() { return syncEngine ? syncEngine.syncNow() : Promise.resolve({ ok: false, code: 'SYNC_DISABLED' }); },
    plane, // re-send the Plane webhook secret (after the automatic setup created a new one)
    event(name2, data, push) { send({ t: 'event', name: name2, data: data || {}, push: !!push }); },
    status: () => last || { state },
    get state() { return state; },
  };
}
module.exports = { create };

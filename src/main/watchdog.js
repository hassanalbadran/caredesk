'use strict';
// Keeps the app usable when left open for hours: (1) measures how long the main process was blocked (event-loop lag),
// (2) probes the window every 10 s and reloads it if it stops answering, (3) writes a small health log (memory, lag, reloads) for diagnosis.
const fs = require('fs');
const TICK = 10000, PROBE_MS = 8000, FAILS_TO_RELOAD = 3, FAILS_TO_CRASH = 3, MAX_RELOADS = 4, RELOAD_WINDOW = 10 * 60000, LOG_MAX = 400000, LAG_NOTE_MS = 1500;
const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

function create({ file = null, win, probe, reload, crash = () => {}, memory = () => ({}), now = Date.now, setIntervalFn = setInterval, clearIntervalFn = clearInterval, onLag = () => {} }) {
  const st = { lagMax: 0, lagCount: 0, lastLagAt: 0, fails: 0, stage: 0, reloads: [], samples: [], started: now(), probes: 0, probeFails: 0, lastOk: now() };
  let last = now(), ivs = [], ticking = false;
  const line = (o) => { if (!file) return; try { let size = 0; try { size = fs.statSync(file).size; } catch { /* new */ } if (size > LOG_MAX) { const t = fs.readFileSync(file, 'utf8'); fs.writeFileSync(file, t.slice(t.length >> 1).replace(/^[^\n]*\n/, '')); } fs.appendFileSync(file, JSON.stringify({ t: new Date(now()).toISOString(), ...o }) + '\n'); } catch { /* the log must never break the app */ } };
  const lag = () => { const t = now(), d = t - last - 1000; last = t; if (d > LAG_NOTE_MS) { st.lagCount++; st.lastLagAt = t; if (d > st.lagMax) st.lagMax = d; line({ ev: 'lag', ms: d }); try { onLag(d); } catch { /* ignore */ } } };
  const reloadsLeft = () => { const t = now(); st.reloads = st.reloads.filter((x) => t - x < RELOAD_WINDOW); return st.reloads.length < MAX_RELOADS; };
  const doReload = (why) => { if (!reloadsLeft()) { line({ ev: 'reload-skipped', why }); return false; } st.reloads.push(now()); line({ ev: 'reload', why }); try { reload(why); } catch (e) { line({ ev: 'reload-failed', err: String(e && e.message) }); } return true; };
  const tick = async () => {
    if (ticking) return; ticking = true;
    try {
      const w = win(); const m = memory(); const t = now();
      st.samples.push({ t, ...m, lagMax: st.lagMax }); if (st.samples.length > 360) st.samples.shift();
      if (st.samples.length % 6 === 1) line({ ev: 'mem', ...m, lagMax: st.lagMax, lags: st.lagCount, reloads: st.reloads.length }); // once a minute
      if (!w) return; st.probes++;
      try { await withTimeout(probe(), PROBE_MS); st.fails = 0; st.stage = 0; st.lastOk = now(); }
      catch (e) {
        if (t - st.lastLagAt < TICK * 2) return; // the MAIN process was blocked (slow disk/antivirus): not the window's fault, wait
        st.fails++; st.probeFails++; line({ ev: 'probe-fail', n: st.fails, err: String(e && e.message).slice(0, 60) });
        if (st.stage === 0 && st.fails >= FAILS_TO_RELOAD) { st.stage = 1; st.fails = 0; doReload('window not answering'); }
        else if (st.stage === 1 && st.fails >= FAILS_TO_CRASH) { st.stage = 2; st.fails = 0; line({ ev: 'crash-renderer' }); try { crash(); } catch { /* ignore */ } setTimeout(() => doReload('after forced restart'), 800); }
      }
    } finally { ticking = false; }
  };
  return {
    state: st, tick, lag, doReload, note: (o) => line(o),
    start() { last = now(); ivs = [setIntervalFn(lag, 1000), setIntervalFn(tick, TICK)]; line({ ev: 'start' }); },
    stop() { ivs.forEach((i) => clearIntervalFn(i)); ivs = []; },
    onGone(reason) { line({ ev: 'renderer-gone', reason }); if (reason !== 'clean-exit' && reason !== 'killed') setTimeout(() => doReload('renderer gone: ' + reason), 500); },
    summary() { const s = st.samples; const rss = s.map((x) => x.rssMB || 0); return { upMin: Math.round((now() - st.started) / 60000), lagMax: st.lagMax, lags: st.lagCount, reloads: st.reloads.length, probeFails: st.probeFails, rssNowMB: rss[rss.length - 1] || 0, rssMaxMB: Math.max(0, ...rss), samples: s.length }; },
  };
}
module.exports = { create, withTimeout, TICK, PROBE_MS };

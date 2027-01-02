'use strict';
// Barcode scanning that works while CareDesk is open: detect a scan, look the patient up, show a small always-on-top card
// that never steals focus. Key events come from the app window (always) or from an optional global hook (rustcatch, if installed
// and enabled in Settings). A card is dismissed with Esc, its close button, an action, or after a few seconds.
const path = require('node:path');
const { createDetector } = require('../core/scanner');

function create({ BrowserWindow, globalShortcut, screen, getWin, getSvc, getActor, emitMain, loadGlobal = () => require('rustcatch'), setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout }) {
  const det = createDetector({}); let ow = null, hideT = null, pending = null, glob = null, globOn = false, lastScan = null; const subs = new Set();
  const settings = () => { try { return getSvc().getSettings(); } catch { return {}; } };
  const editable = (w) => w.webContents.executeJavaScript("(()=>{const a=document.activeElement;return !!a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));})()", false).catch(() => false);

  function hide() { clearTimeoutFn(hideT); hideT = null; try { globalShortcut.unregister('Escape'); } catch { /* ignore */ } if (ow && !ow.isDestroyed()) ow.hide(); }
  function ensure() {
    if (ow && !ow.isDestroyed()) return ow;
    ow = new BrowserWindow({ width: 392, height: 300, show: false, frame: false, resizable: false, movable: true, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: true, backgroundColor: '#0B2B26', title: 'CareDesk scan',
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, backgroundThrottling: false } });
    ow.setAlwaysOnTop(true, 'screen-saver'); ow.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); ow.webContents.on('will-navigate', (e) => e.preventDefault());
    ow.webContents.on('did-finish-load', () => { if (pending) { ow.webContents.send('scan:data', pending); } });
    ow.loadFile(path.join(__dirname, '../renderer/scan.html')); return ow;
  }
  function show(payload) {
    pending = payload; const w = ensure(); const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; const W = 392, H = payload.found ? 316 : 120;
    w.setBounds({ x: wa.x + wa.width - W - 16, y: wa.y + wa.height - H - 16, width: W, height: H }); // bottom corner of the screen the cursor is on
    if (!w.webContents.isLoading()) w.webContents.send('scan:data', payload);
    w.showInactive(); try { globalShortcut.register('Escape', hide); } catch { /* another app owns Esc: the timer still closes the card */ }
    clearTimeoutFn(hideT); hideT = setTimeoutFn(hide, payload.found ? 20000 : 4000);
  }
  async function onCode(code) {
    lastScan = { code, at: Date.now() }; subs.forEach((f) => { try { f(lastScan); } catch { /* ignore */ } });
    const svc = getSvc(); if (!getActor()) return; // nobody is signed in: never show patient data
    let r = null; try { r = svc.call('scanLookup', { code }, getActor()); } catch { return; } // no right to see patients: no card
    show(r ? { found: true, code, ...r, can: svc._perms(getActor()) } : { found: false, code });
  }
  async function feed(key, fromGlobal) {
    const s = settings(); if (s.scanEnabled === false) return;
    if (fromGlobal !== globOn) return; // exactly one source feeds the detector, or characters would count twice
    const code = det.push(key); if (!code) return;
    const w = getWin(); if (w && !w.isDestroyed() && w.isFocused() && await editable(w)) return; // the secretary is typing in a CareDesk field: not ours
    await onCode(code);
  }
  function stopGlobal() { if (glob) { try { glob.stop(); } catch { /* ignore */ } } globOn = false; }
  function startGlobal() {
    if (globOn) return true;
    try { glob = glob || loadGlobal(); if (!glob.__cdBound) { glob.on('keydown', (e) => feed(e && e.key, true)); glob.__cdBound = true; } glob.start(); globOn = true; return true; } catch { globOn = false; return false; }
  }
  function available() { try { loadGlobal(); return true; } catch { return false; } }
  // the app window's keys (used unless the global hook is running)
  function onInput(e, input) { if (input.type === 'keyDown' && !globOn && !input.control && !input.alt && !input.meta) feed(input.key, false); }
  function apply() { const s = settings(); if (s.scanEnabled !== false && s.scanGlobal && available()) startGlobal(); else stopGlobal(); }
  function act({ act: a, patientId, bookingId }) { // buttons of the card
    hide(); const w = getWin(); if (!w || w.isDestroyed()) return { ok: false };
    if (a === 'session' || a === 'doctor' || a === 'profile') { if (!w.isVisible()) w.show(); if (w.isMinimized()) w.restore(); w.focus(); emitMain('scan:act', { act: a, patientId }); }
    return { ok: true };
  }
  return { onInput, apply, act, hide, show, onCode, status: () => ({ enabled: settings().scanEnabled !== false, global: globOn, globalAvailable: available(), last: lastScan }), subscribe: (f) => { subs.add(f); return () => subs.delete(f); }, _feed: feed };
}
module.exports = { create };

'use strict';
// Detached form windows (new patient / add session / doctor booking): real OS windows that share the signed-in session, with an optional
// "keep above all apps" pin — so a name can be copied from Excel while the form stays in front of it.
const KINDS = new Set(['patient', 'session', 'doctor']);
module.exports.create = ({ BrowserWindow, preload, page, icon, onChanged, log = () => {} }) => {
  const wins = new Map(); // one window per kind -> { w, data }
  const alive = (x) => x && !x.w.isDestroyed();
  const of = (sender) => [...wins.values()].find((x) => alive(x) && x.w.webContents === sender);
  // Windows can drop a window out of the topmost band when another program takes the foreground: claim the place again (never takes the focus)
  const raise = (x) => { if (!alive(x) || !x.pinned || x.w.isMinimized()) return; x.w.setAlwaysOnTop(true, 'floating'); x.w.moveTop(); };
  return {
    open({ kind, data }) {
      if (!KINDS.has(kind)) throw new Error('unknown window');
      const cur = wins.get(kind); if (alive(cur)) { if (cur.w.isMinimized()) cur.w.restore(); cur.w.show(); cur.w.focus(); return { existing: true }; }
      const w = new BrowserWindow({ width: 620, height: 760, minWidth: 440, minHeight: 480, show: false, title: 'CareDesk', icon, autoHideMenuBar: true, fullscreenable: false, backgroundColor: '#051F20',
        webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, backgroundThrottling: false, devTools: false } });
      w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault());
      const x = { w, pinned: false, data: data && typeof data === 'object' ? data : {} }; let shown = false;
      const show = () => { if (shown || w.isDestroyed()) return; shown = true; w.show(); w.focus(); };
      w.once('ready-to-show', show); setTimeout(show, 2500); // never stay invisible, even if the first paint is late (seen on some Windows machines)
      w.on('closed', () => { if (wins.get(kind) === x) wins.delete(kind); });
      w.on('blur', () => setTimeout(() => { if (!w.isDestroyed() && !w.isFocused()) raise(x); }, 200));
      w.on('restore', () => raise(x));
      w.webContents.on('did-fail-load', (_e, code, desc) => log('popout ' + kind + ' failed to load: ' + code + ' ' + desc));
      w.webContents.on('render-process-gone', (_e, d) => log('popout ' + kind + ' renderer gone: ' + (d && d.reason)));
      wins.set(kind, x); w.loadFile(page, { query: { popout: kind } });
      return { existing: false };
    },
    // the calls below come from a detached window itself: the sender decides which one, never an argument
    data(sender) { const x = of(sender); if (!x) return {}; const d = x.data; x.data = {}; return d; },
    pin({ on } = {}, sender) { const x = of(sender); if (!x) return false; x.pinned = !!on; x.w.setAlwaysOnTop(x.pinned, 'floating'); if (x.pinned) x.w.moveTop(); return x.w.isAlwaysOnTop(); },
    close(sender) { const x = of(sender); if (x) x.w.close(); return true; },
    changed(args, sender) { if (!of(sender)) return false; onChanged({ profile: Number(args && args.profile) || 0 }); return true; },
    closeAll() { for (const x of wins.values()) if (alive(x)) x.w.destroy(); wins.clear(); }
  };
};

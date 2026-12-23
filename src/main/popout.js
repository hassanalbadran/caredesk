'use strict';
// Detached form windows (new patient / add session / doctor booking): real OS windows that share the signed-in session, with an optional
// "keep above all apps" pin — so a name can be copied from Excel while the form stays in front of it.
const KINDS = new Set(['patient', 'session', 'doctor']);
module.exports.create = ({ BrowserWindow, preload, page, icon, onChanged }) => {
  const wins = new Map(); // one window per kind -> { w, data }
  const alive = (x) => x && !x.w.isDestroyed();
  const of = (sender) => [...wins.values()].find((x) => alive(x) && x.w.webContents === sender);
  return {
    open({ kind, data }) {
      if (!KINDS.has(kind)) throw new Error('unknown window');
      const cur = wins.get(kind); if (alive(cur)) { if (cur.w.isMinimized()) cur.w.restore(); cur.w.show(); cur.w.focus(); return { existing: true }; }
      const w = new BrowserWindow({ width: 620, height: 760, minWidth: 440, minHeight: 480, show: false, title: 'CareDesk', icon, autoHideMenuBar: true, fullscreenable: false, backgroundColor: '#051F20',
        webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, backgroundThrottling: false, devTools: false } });
      w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault());
      w.once('ready-to-show', () => w.show()); w.on('closed', () => wins.delete(kind));
      wins.set(kind, { w, data: data && typeof data === 'object' ? data : {} }); w.loadFile(page, { query: { popout: kind } });
      return { existing: false };
    },
    // the calls below come from a detached window itself: the sender decides which one, never an argument
    data(sender) { const x = of(sender); if (!x) return {}; const d = x.data; x.data = {}; return d; },
    pin({ on } = {}, sender) { const x = of(sender); if (!x) return false; x.w.setAlwaysOnTop(!!on, 'floating'); return x.w.isAlwaysOnTop(); },
    close(sender) { const x = of(sender); if (x) x.w.close(); return true; },
    changed(args, sender) { if (!of(sender)) return false; onChanged({ profile: Number(args && args.profile) || 0 }); return true; },
    closeAll() { for (const x of wins.values()) if (alive(x)) x.w.destroy(); wins.clear(); }
  };
};

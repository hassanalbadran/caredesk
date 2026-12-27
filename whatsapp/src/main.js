'use strict';
// Desktop shell: runs the engine and the local server, and stays by the clock so staff devices keep working when the window is closed.
const { app, BrowserWindow, Tray, Menu, shell, nativeImage, powerSaveBlocker, dialog } = require('electron');
const path = require('node:path');
const { Chat } = require('./core/chat');
const { createServer } = require('./server');
const { BaileysEngine } = require('./engine/baileys');

let win = null; let tray = null; let server = null; let chat = null; let engine = null; let quitting = false;
const ICON = path.join(__dirname, '../build/icon.png');

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => show());
  app.whenReady().then(boot).catch((e) => { dialog.showErrorBox('CareDesk Chat', e.code === 'EADDRINUSE' ? 'المنفذ مشغول ببرنامج آخر. أغلقه ثم افتح CareDesk Chat من جديد.' : String(e.message || e)); app.exit(1); });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { try { engine?.stop(); chat?.close(); } catch { /* closing anyway */ } });
}

async function boot() {
  const dir = app.getPath('userData');
  engine = new BaileysEngine({ dir: path.join(dir, 'whatsapp') });
  chat = new Chat({ file: path.join(dir, 'chat.db'), engine });
  const applyAutoStart = (s) => { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: s.autoStart, args: ['--hidden'] }); };
  server = createServer({ chat, mediaDir: path.join(dir, 'media'), version: app.getVersion(), onSettings: applyAutoStart });
  await server.listen();
  const origin = `http://127.0.0.1:${server.port()}`;
  win = new BrowserWindow({ width: 1200, height: 800, minWidth: 380, minHeight: 500, show: false, icon: ICON, title: 'CareDesk Chat', backgroundColor: '#051F20', autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
  win.setMenu(null);
  // only our own pages load in the window; map and advert links go to the normal browser
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin + '/')) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.session.setPermissionRequestHandler((wc, permission, done) => done(permission === 'notifications' && wc.getURL().startsWith(origin)));
  win.on('session-end', () => { quitting = true; }); // Windows shutting down
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
  await win.loadURL(origin + '/');
  if (!process.argv.includes('--hidden')) win.show();
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('CareDesk Chat');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'فتح CareDesk Chat', click: show }, { type: 'separator' }, { label: 'إيقاف البرنامج', click: () => app.quit() }]));
  tray.on('click', show);
  try { powerSaveBlocker.start('prevent-app-suspension'); } catch { /* not essential */ }
  engine.start().catch((e) => { console.error('engine:', e.message); engine.retryIn(15000); });
}
function show() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

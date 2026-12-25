'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const ALLOWED_ON = new Set(['license:changed', 'notify', 'scan', 'diag:open', 'update:ready', 'data:changed', 'update:progress', 'update:installing', 'update:failed', 'call:incoming', 'dq:changed', 'link:state', 'sync:state', 'repl:state', 'repl:applied', 'repl:done', 'zk:state', 'zk:enrolled', 'zk:punch', 'scan:data', 'scan:act']);
contextBridge.exposeInMainWorld('cd', {
  call: (method, args) => ipcRenderer.invoke('cd:call', method, args),
  cloud: (action, args) => ipcRenderer.invoke('cd:cloud', action, args),
  sys: (name, args) => ipcRenderer.invoke('cd:sys', name, args),
  on: (ch, cb) => { if (!ALLOWED_ON.has(ch)) return () => {}; const l = (_e, ...a) => cb(...a); ipcRenderer.on(ch, l); return () => ipcRenderer.removeListener(ch, l); }
});

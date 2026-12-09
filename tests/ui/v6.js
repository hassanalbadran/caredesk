'use strict';
// Settings > "مزامنة كل الحاسبات": status, source / join confirmations, error messages, stop
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK  ', m); };
  let st = { on: false, role: null, slot: null, since: 0, pending: 0, ready: false, pulling: false, error: null, lost: false, link: 'online', dev: 'pc-1' }; const calls = [];
  H.sys.replStatus = () => st; H.sys.replStart = ({ role }) => { calls.push(role); if (H.fail) { const e = new Error(H.fail); e.code = H.fail; throw e; } st = { ...st, on: true, role, slot: role === 'source' ? 0 : 1 }; return st; }; H.sys.replOff = () => { calls.push('off'); st = { ...st, on: false }; return st; };
  await pg.evaluate(() => CD.go('settings', 'repl')); await pg.waitForTimeout(400);
  const body = async () => pg.textContent('body');
  ok((await body()).includes('المزامنة متوقفة') && (await body()).includes('الحاسبة الأولى (الرئيسية)'), 'off state + help shown');
  H.fail = 'LINK_OFFLINE'; await pg.locator('button.btn.pri', { hasText: 'هذا الجهاز هو الأساس' }).click(); await pg.waitForTimeout(250); await pg.locator('button.btn.pri, button.btn.bad').last().click(); await pg.waitForTimeout(400);
  ok(calls.includes('source') && (await body()).includes('فعّل الربط السحابي'), 'source asks for confirmation, offline link shows a clear message');
  H.fail = null; await pg.locator('button.btn', { hasText: 'انضمام: استورد' }).click(); await pg.waitForTimeout(250);
  ok((await body()).includes('سيتم استبدال كل بيانات هذا الجهاز'), 'join warns that local data is replaced and backed up');
  await pg.locator('button.btn.pri, button.btn.bad').last().click(); await pg.waitForTimeout(500);
  ok(calls.includes('source') && calls.filter((x) => x === 'join').length === 1 && (await body()).includes('المزامنة تعمل') && (await body()).includes('منضم'), 'join starts, card switches to on / joined');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); H.srv.close(); console.log('v6 OK');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

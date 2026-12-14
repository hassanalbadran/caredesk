'use strict';
// v1.4: Settings sidebar (groups, search, auto-save), danger confirmation, context menus, holidays & blocked time
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  await pg.evaluate(() => CD.go('settings', 'general')); await pg.waitForSelector('.sx-nav .sx-it');
  ok(await pg.locator('.sx-nav .sx-it').count() >= 17, 'sidebar lists every settings page');
  ok(await pg.locator('.sx-nav .sx-it[data-tip]').count() === await pg.locator('.sx-nav .sx-it').count(), 'every sidebar item has a tooltip');
  await pg.locator('.sx-nav .sx-it').nth(5).click(); await pg.waitForTimeout(200);
  ok(await pg.locator('.sx-nav .sx-it.on').count() === 1, 'one active page');
  // search
  await pg.locator('.sx-sb').click(); await pg.locator('.sx-top input').fill('طباعة'); await pg.waitForSelector('.sx-hit');
  await pg.locator('.sx-hit').first().click(); await pg.waitForTimeout(300);
  ok(await pg.locator('.sx-nav .sx-it.on').count() === 1, 'search result opens its page');
  // danger zone: nothing happens until the box is ticked
  await pg.evaluate(() => CD.go('settings', 'license')); await pg.waitForSelector('.sx-danger');
  ok(await pg.locator('.sx-danger .btn.bad').count() >= 1, 'danger zone has red actions');
  await pg.evaluate(() => { window.__dc = CD.dangerConfirm({ title: 'T', text: 'X', points: ['p'], ok: 'GO' }).then((v) => { window.__dv = v; }); });
  await pg.waitForSelector('dialog.dlg.full[open]');
  ok(await pg.locator('dialog.dlg.full .btn.bad').isDisabled(), 'confirm disabled until acknowledged');
  await pg.locator('dialog.dlg.full input[type=checkbox]').check(); await pg.locator('dialog.dlg.full .btn.bad').click(); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => window.__dv) === true, 'confirm resolves true after acknowledging');
  // holidays + blocks via the service the menus call
  const a = { id: 1, name: 'Admin' }; const svc = H.svc; const day = '2031-03-05';
  svc.addHoliday({ date: day, name: 'Eid' }, a); ok(svc.listClosures({}).holidays.some((x) => x.date === day || x === day), 'holiday stored');
  svc.removeHoliday({ date: day }, a); ok(!svc.listClosures({}).holidays.some((x) => x.date === day || x === day), 'holiday removed');
  // context menu on an empty calendar slot offers real closure actions
  await pg.evaluate(() => CD.go('today')); await pg.waitForTimeout(500);
  const items = await pg.evaluate(() => CD.closureItems({ date: '2031-03-05', hour: 10, onDone() {} }).filter((x) => !x.sep).map((x) => x.label));
  ok(items.length >= 2, 'slot menu has block-time / holiday actions: ' + items.join(' | '));
  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'OK'); await b.close(); H.srv.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

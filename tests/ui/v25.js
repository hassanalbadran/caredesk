'use strict';
// v1.4.15: a form can be detached into its own window (typed values travel), pinned on top, and saving keeps it ready for the next one
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1080, height: 680 } });
  const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await ctx.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(H.url); await pg.waitForSelector('#rail'); const svc = H.svc, A = { id: 1, name: 'Admin' };
  svc.saveCatalog({ kind: 'type', item: { name: 'Physio', duration_min: 30, price: 25000, per_day: 1 } }, A);
  svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد', days_off: [] } }, A);
  await pg.click('#nav-patients'); await pg.locator('.hd button.btn.pri').click(); await pg.waitForSelector('dialog [data-act=popout]');
  await pg.locator('dialog .db input.in').nth(0).fill('اسم مكتوب'); await pg.click('[data-act=popout]'); await pg.waitForTimeout(300);
  ok(H.pop.last.kind === 'patient' && H.pop.last.data.values.name === 'اسم مكتوب', 'what was typed travels to the new window');
  ok(await pg.locator('dialog').count() === 0, 'the dialog leaves the main window');
  const w = await ctx.newPage(); w.on('pageerror', (e) => errs.push(e.message)); await w.setViewportSize({ width: 620, height: 760 });
  const zooms = []; w.on('request', (r) => { if (r.url().endsWith('/rpc') && /"m":"zoom"/.test(r.postData() || '')) zooms.push(1); });
  await w.goto(H.url + '/?popout=patient'); await w.waitForSelector('dialog.popmain'); await w.waitForTimeout(400);
  const inputs = w.locator('dialog.popmain .db input.in'); ok(await inputs.nth(0).inputValue() === 'اسم مكتوب', 'the new window starts with it');
  const box = await w.locator('dialog.popmain').boundingBox(); ok(box.width >= 618 && box.height >= 758, 'the form fills its window');
  ok(await w.locator('[data-act=popout]').count() === 0, 'no detach button inside the detached window');
  ok(zooms.length === 0, 'the small window never changes the app zoom');
  ok(H.pop.pinned && await w.locator('[data-act=pin][aria-pressed=true]').count() === 1, 'a detached form starts pinned above other apps');
  await w.click('[data-act=pin]'); await w.waitForTimeout(200); ok(!H.pop.pinned && await w.evaluate(() => localStorage.getItem('cd.popPin')) === '0', 'it can be unpinned and that is remembered');
  await w.click('[data-act=pin]'); await w.waitForTimeout(200); ok(H.pop.pinned, 'and pinned again');
  // paste a spreadsheet row
  await inputs.nth(0).fill(''); await inputs.nth(0).evaluate((el) => { const d = new DataTransfer(); d.setData('text', 'علي من الإكسل\t7701234567'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  ok(await inputs.nth(0).inputValue() === 'علي من الإكسل' && await inputs.nth(1).inputValue() === '07701234567', 'pasting "name<tab>phone" fills both fields');
  await w.screenshot({ path: process.env.SHOT || '/tmp/po25.png' });
  await w.locator('dialog.popmain .df .btn.pri').click(); await w.waitForTimeout(1200);
  ok(svc.db.get("SELECT 1 x FROM patients WHERE name='علي من الإكسل'"), 'saved');
  ok(await w.locator('dialog.popmain').count() === 1 && await w.locator('dialog.popmain .db input.in').nth(0).inputValue() === '' && H.pop.closed === 0, 'the window stays with an empty form for the next one');
  ok(H.pop.changed.length >= 1, 'the main window is told to refresh');
  await w.locator('dialog.popmain .dh button[aria-label=close]').click(); await w.waitForTimeout(300); ok(H.pop.closed === 1, 'closing the form closes the window');
  await pg.click('#rail-float'); await pg.locator('.cmenu .ci').first().click(); await pg.waitForTimeout(200); ok(H.pop.last.kind === 'patient', 'the side rail opens a floating form directly');
  // doctor booking and add-session open the same way
  for (const kind of ['doctor', 'session']) { H.pop.last = { kind, data: { date: svc.today() } }; const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(kind + ': ' + e.message)); await p.goto(H.url + '/?popout=' + kind); await p.waitForSelector('dialog.popmain'); ok(true, kind + ' form opens in its own window'); await p.close(); }
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v25 done'); process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });

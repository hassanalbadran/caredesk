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
  await pg.click('#nav-tools'); await pg.click('#tool-patients'); await pg.locator('.hd button.btn.pri').click(); await pg.waitForSelector('dialog .db input.in');
  ok(await pg.locator('[data-act=popout], [data-act=float], #rail-float').count() === 0, 'no window options on forms or the side rail');
  await pg.keyboard.press('Escape'); await pg.click('[data-act=new-booking]'); await pg.waitForTimeout(300);
  ok(H.pop.last && H.pop.last.kind === 'patient' && await pg.locator('dialog').count() === 0, 'the side rail button opens the add-patient window directly');
  const w = await ctx.newPage(); w.on('pageerror', (e) => errs.push(e.message)); await w.setViewportSize({ width: 620, height: 760 });
  const zooms = []; w.on('request', (r) => { if (r.url().endsWith('/rpc') && /"m":"zoom"/.test(r.postData() || '')) zooms.push(1); });
  await w.goto(H.url + '/?popout=patient'); await w.waitForSelector('dialog.popmain'); await w.waitForTimeout(400);
  const inputs = w.locator('dialog.popmain .db input.in');
  const box = await w.locator('dialog.popmain').boundingBox(); ok(box.width >= 618 && box.height >= 758, 'the form fills its window');
  ok(zooms.length === 0, 'the small window never changes the app zoom');
  ok(H.pop.pinned && await w.locator('[data-act=pin]').count() === 0, 'it is always pinned above other apps, with nothing to choose');
  // paste a spreadsheet row
  await inputs.nth(0).fill(''); await inputs.nth(0).evaluate((el) => { const d = new DataTransfer(); d.setData('text', 'علي من الإكسل\t7701234567'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  ok(await inputs.nth(0).inputValue() === 'علي من الإكسل' && await inputs.nth(1).inputValue() === '07701234567', 'pasting "name<tab>phone" fills both fields');
  await w.screenshot({ path: process.env.SHOT || '/tmp/po25.png' });
  await w.locator('dialog.popmain .df .btn.pri').click(); await w.waitForTimeout(1200);
  ok(svc.db.get("SELECT 1 x FROM patients WHERE name='علي من الإكسل'"), 'saved');
  ok(await w.locator('dialog.popmain').count() === 1 && await w.locator('dialog.popmain .db input.in').nth(0).inputValue() === '' && H.pop.closed === 0, 'the window stays with an empty form for the next one');
  ok(H.pop.changed.length >= 1, 'the main window is told to refresh');
  await w.locator('dialog.popmain .dh button[aria-label=close]').click(); await w.waitForTimeout(300); ok(H.pop.closed === 1, 'closing the form closes the window');
  // doctor booking and add-session open the same way
  for (const kind of ['doctor', 'session']) { H.pop.last = { kind, data: { date: svc.today() } }; const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(kind + ': ' + e.message)); await p.goto(H.url + '/?popout=' + kind); await p.waitForSelector('dialog.popmain'); ok(true, kind + ' form opens in its own window'); await p.close(); }
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v25 done'); process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });

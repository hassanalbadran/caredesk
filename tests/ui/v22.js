'use strict';
// v1.4.15: labelled sidebar, always-visible "new booking", one notification inbox with counts, captioned row actions; fits the 1080x680 minimum window
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 680 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const svc = H.svc, A = { id: 1, name: 'Admin' }, today = svc.today();
  const type = svc.saveCatalog({ kind: 'type', item: { name: 'Physio', duration_min: 30, price: 25000, per_day: 1 } }, A);
  const plan = svc.previewPlan({ plans: [{ typeId: type, count: 3, startDate: today }] });
  svc.savePatient({ patient: { name: 'مراجع تجريبي', phone: '07701234567', gender: 'M' }, bookings: plan.bookings }, A);
  const caption = (sel) => pg.$eval(sel, (e) => getComputedStyle(e, '::after').content.replace(/"/g, ''));
  const width = () => pg.$eval('#rail', (e) => Math.round(e.getBoundingClientRect().width));
  ok(await width() === 64 && (await caption('#nav-whatsapp')) === 'none', 'sidebar is icons only when the pointer is away');
  await pg.hover('#nav-whatsapp'); await pg.waitForTimeout(300);
  ok(await width() > 150 && (await caption('#nav-whatsapp')).length > 2 && !/Alt/.test(await caption('#nav-whatsapp')), 'names appear on hover, without shortcuts');
  await pg.mouse.move(540, 340); await pg.waitForTimeout(350); ok(await width() === 64, 'names hide when the pointer leaves');
  const fits = () => pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth + 1);
  await pg.evaluate(() => CD.addSessionDialog({ date: CD.iso(), hour: new Date().getHours(), quick: true })); await pg.waitForSelector('dialog [data-role=why]');
  ok(await pg.locator('dialog [data-role=why]').isVisible(), 'disabled add button says why');
  await pg.locator('dialog button', { hasText: 'مراجع تجريبي' }).first().click(); await pg.waitForSelector('dialog [data-role=why]', { state: 'hidden' });
  ok(true, 'reason disappears once a patient is picked'); await pg.keyboard.press('Escape');
  for (const v of ['patients', 'today', 'doctors', 'calendar']) { if (v === 'patients') { await pg.click('#nav-tools'); await pg.click('#tool-patients'); } else await pg.click('#nav-' + v); await pg.waitForTimeout(400); ok(await fits(), v + ' fits the minimum window'); }
  await pg.click('#nav-tools'); await pg.click('#tool-patients'); await pg.waitForSelector('.row.capt button'); ok((await caption('.row.capt button[data-tip]')).length > 1, 'patient actions have captions');
  await pg.click('#bell'); await pg.waitForSelector('.nf-seg button[data-tab=all].on');
  ok(await pg.locator('.nf-seg button').count() >= 5, 'all categories kept, plus "all"');
  const box = await pg.locator('.nf-panel').boundingBox(); ok(box.x >= 0 && box.x + box.width <= 1080, 'panel stays inside the window');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v22 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

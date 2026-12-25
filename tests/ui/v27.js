'use strict';
// v1.4.16: short side rail (the rest lives in Tools), and the persistent cards never cover menus, the bell panel or the update button
const path = require('path'); const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1080, height: 680 } });
  const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); }; const out = process.env.SHOTS || '';
  const shot = async (pg, n) => { if (out) await pg.screenshot({ path: path.join(out, n + '.png') }); };
  await ctx.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(H.url); await pg.waitForSelector('#rail'); const svc = H.svc, A = { id: 1, name: 'Admin' };
  const ids = await pg.$$eval('#rail button', (l) => l.map((x) => x.id || x.dataset.act));
  ok(ids.join(',') === 'new-booking,nav-today,nav-calendar,nav-doctors,nav-whatsapp,nav-tools,nav-settings,nav-logout-btn', 'the rail: add, today, calendar, doctor, whatsapp, tools, settings — ' + ids.join(','));
  await pg.click('#nav-tools'); await pg.waitForSelector('.tool-page'); ok(await pg.locator('.tool-page').count() === 4, 'records, team, payroll and journal are inside Tools');
  await shot(pg, 'tools');
  for (const v of ['patients', 'staff', 'payroll', 'history']) { await pg.click('#nav-tools'); await pg.click('#tool-' + v); await pg.waitForTimeout(350); ok(await pg.evaluate(() => CD.route.name) === v && await pg.locator('#nav-tools.on').count() === 1, v + ' opens from Tools and keeps Tools lit'); }
  await pg.hover('#nav-tools'); await pg.waitForTimeout(400); await shot(pg, 'rail'); await pg.mouse.move(540, 300);

  const day = svc.today();
  for (const n of ['مراجع أول', 'مراجع ثاني']) { const r = svc.addDoctorAppt({ patientName: n, phone: '07701112223', kind: 'therapy', date: day, ccAlert: true, source: 'callcenter' }, A); await pg.click('#nav-calendar'); await pg.evaluate((id) => CD.alerts.arrived({ id }), r.id); }
  await pg.waitForSelector('#nstack .ns-card:not([hidden])'); await pg.waitForTimeout(400); await shot(pg, 'cards');
  const shown = () => pg.evaluate(() => [...document.querySelectorAll('#nstack .ns-card:not([hidden])')].filter((c) => c.getBoundingClientRect().height > 0).length);
  ok(await shown() === 2, 'cards are on screen');
  await pg.click('#bell'); await pg.waitForSelector('.nf-seg button[data-tab=all].on'); await pg.waitForTimeout(400); await shot(pg, 'bell');
  ok(await shown() === 0, 'the cards step aside while the bell panel is open');
  await pg.evaluate(() => CD.stackFilter()); ok(await shown() === 0, 'a background refresh does not bring them over the panel');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); ok(await shown() === 2, 'and come back when it closes');
  await pg.locator('.fday.today').click({ button: 'right', position: { x: 8, y: 8 } }); await pg.waitForSelector('.cmenu'); await pg.waitForTimeout(150); ok(await shown() === 0, 'not over a right-click menu either');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); ok(await shown() === 2, 'back after the menu');
  // the update chip with its button stays reachable
  await pg.evaluate(() => { const base = CD.sys; CD.sys = (n, a) => (n === 'downloadUpdate' ? Promise.resolve({}) : base(n, a)); CD.bgUpdate({ version: '9.9.9', url: 'x' }); }); await pg.waitForTimeout(3600); await shot(pg, 'chip');
  const hit = await pg.evaluate(() => { const b = document.querySelector('.upd-chip button'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
  ok(hit, 'nothing covers the restart-and-update button');
  ok(await shown() >= 1, 'the cards are still there, above the chip');
  // the bell answers at once even when the developer server does not
  await pg.evaluate(() => { const base = CD.sys; CD.sys = (n, a) => (n === 'notices' ? new Promise(() => {}) : base(n, a)); });
  const t0 = Date.now(); await pg.click('#bell'); await pg.waitForSelector('.nf-panel'); await pg.waitForSelector('.nf-seg button[data-tab=all].on'); const ms = Date.now() - t0; ok(ms < 1500, 'bell panel filled in ' + ms + ' ms');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v27 done'); process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });

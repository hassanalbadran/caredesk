'use strict';
// v1.4.8: keyboard shortcuts + F1 sheet, empty states with a way out, page error state with reload, focus ring
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  await pg.keyboard.press('F1'); await pg.waitForSelector('dialog[open] kbd'); ok(await pg.locator('dialog[open] kbd').count() >= 5, 'F1 opens the shortcuts sheet');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); ok(await pg.locator('dialog[open]').count() === 0, 'Esc closes it');
  const ids = await pg.$$eval('.rail button[id^=nav-]', (n) => n.map((x) => x.id)); await pg.keyboard.press('Alt+2'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => 'nav-' + CD.route.name) === ids[1], 'Alt+2 opens the second menu item');
  await pg.evaluate(() => CD.go('patients')); await pg.waitForTimeout(500);
  await pg.keyboard.press('Control+k'); ok(await pg.evaluate(() => document.activeElement && document.activeElement.matches('#main input.in')), 'Ctrl+K focuses the page search');
  await pg.fill('#main input.in', 'zzzz-none'); await pg.waitForTimeout(700);
  ok(await pg.locator('.empty-st button').count() === 1, 'filtered-empty offers a clear button');
  await pg.locator('.empty-st button').click(); await pg.waitForTimeout(600); ok(await pg.locator('#main input.in').first().inputValue() === '', 'clear resets the search');
  ok(await pg.locator('.empty-st').count() === 1 && /\u0644\u0627 \u064a\u0648\u062c\u062f \u0645\u0631\u0636\u0649 \u0628\u0639\u062f|No patients yet/.test(await pg.locator('.empty-st').first().innerText()), 'first-use empty state with Add patient');
  await pg.evaluate(() => { CD.views.boom = () => Promise.reject(new Error('boom')); CD.go('boom'); }); await pg.waitForTimeout(300);
  ok(/boom/.test(await pg.locator('.empty-st').innerText()) && await pg.locator('.empty-st .btn.pri').count() === 1, 'a failing page shows an error with reload');
  await pg.evaluate(() => { CD.views.slow = (v) => new Promise((r) => setTimeout(() => { v.append(document.createTextNode('done')); r(); }, 700)); CD.go('slow'); }); await pg.waitForTimeout(350);
  ok(await pg.locator('.skel').count() === 1, 'slow page shows a skeleton'); await pg.waitForTimeout(600); ok(await pg.locator('.skel').count() === 0, 'skeleton leaves when loaded');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v18 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

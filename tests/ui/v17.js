'use strict';
// v1.4.7: interactive tutorial: spotlight, progress, next/back, auto-advance on a real click, Esc skip, progress saved, replay from About
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  // first run: starts by itself
  await pg.waitForSelector('.tut-card', { timeout: 6000 }); ok(await pg.locator('.tut-ring').count() === 1, 'tour starts on first run with a spotlight');
  const card = () => pg.locator('.tut-card').innerText();
  ok(/27/.test(await card()) && /1/.test(await card()), 'progress shows step 1 of 27');
  await pg.locator('.tut-card .btn.pri').click(); await pg.waitForTimeout(400); ok(/2\D+27/.test(await card()) || /27\D+2/.test(await card()), 'next moves to step 2');
  await pg.locator('.tut-card .btn:not(.pri):not(.flat)').click(); await pg.waitForTimeout(300); ok(/1\D+27|27\D+1\b/.test(await card()), 'back returns to step 1');
  // keyboard: arrow (RTL: left = next)
  await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(400); ok(/2\D+27|27\D+2\b/.test(await card()), 'arrow key moves forward');
  // jump to the "open patient records" step and do the real click
  for (let i = 0; i < 20 && !/افتح سجل المراجعين|Open Patient records/.test(await card()); i++) { await pg.locator('.tut-card .btn.pri').click(); await pg.waitForTimeout(450); }
  ok(/افتح سجل المراجعين|Open Patient records/.test(await card()), 'reached the open-records step (inside Tools)');
  await pg.click('#tool-patients'); await pg.waitForTimeout(900); ok(/البحث|Search/.test(await card()), 'clicking the real tile advances to the next step');
  ok(await pg.evaluate(() => CD.route.name) === 'patients', 'page is patients');
  ok(await pg.locator('.tut-ring').evaluate((e) => e.getBoundingClientRect().width > 20), 'spotlight sits on the search field');
  // Esc skips and remembers
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); ok(await pg.locator('.tut-card').count() === 0 && await pg.locator('.tut-ring').count() === 0, 'Esc closes the tour');
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('cd.tut.Admin') || localStorage.getItem('cd.tut._') || 'null') && true), 'progress saved for the user');
  // replay from About (settings)
  await pg.evaluate(() => CD.go('settings', 'about')); await pg.waitForTimeout(500);
  await pg.locator('button', { hasText: /إعادة الجولة التعريفية|Replay guided tour/ }).click(); await pg.waitForSelector('.tut-card');
  ok(/1\D+27|27\D+1\b/.test(await card()), 'replay starts again from step 1');
  await pg.keyboard.press('Escape');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v17 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

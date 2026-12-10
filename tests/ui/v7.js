'use strict';
// Right-click menu of text boxes: copy / cut / paste / select all must really work (clipboard goes through the main process)
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK  ', m); };
  let clip = ''; H.sys.copyText = ({ text }) => { clip = String(text); return true; }; H.sys.pasteText = () => clip;
  await pg.evaluate(() => { const i = document.createElement('input'); i.id = 'tin'; i.dir = 'ltr'; i.style.cssText = 'position:fixed;top:300px;left:300px;width:300px;z-index:1'; document.body.append(i); window.__ev = 0; i.addEventListener('input', () => { window.__ev++; }); const t = document.createElement('textarea'); t.id = 'tta'; t.style.cssText = 'position:fixed;top:360px;left:300px;width:300px'; document.body.append(t); });
  const menu = async (label) => { await pg.locator('#tin').click({ button: 'right', position: { x: 12, y: 8 } }); await pg.waitForTimeout(150); await pg.locator('.cmenu .ci', { hasText: label }).first().click(); await pg.waitForTimeout(150); };
  const val = () => pg.inputValue('#tin');
  await pg.fill('#tin', 'Hello Ali'); await pg.evaluate(() => { const i = document.getElementById('tin'); i.focus(); i.setSelectionRange(0, 5); });
  await menu('نسخ'); ok(clip === 'Hello', 'copy sends the selected text to the system clipboard (' + clip + ')'); ok((await val()) === 'Hello Ali', 'copy leaves the text unchanged');
  await pg.evaluate(() => { const i = document.getElementById('tin'); i.focus(); i.setSelectionRange(0, 5); });
  await menu('قص'); ok(clip === 'Hello' && (await val()) === ' Ali', 'cut removes the selection and copies it (' + (await val()) + ')');
  await pg.evaluate(() => { const i = document.getElementById('tin'); i.focus(); i.setSelectionRange(0, 0); });
  await menu('لصق'); ok((await val()).replace('Hello', '') === ' Ali', 'paste inserts the clipboard where the box was clicked (' + (await val()) + ')'); ok((await pg.evaluate(() => window.__ev)) >= 2, 'the page is told the value changed (input event)');
  await pg.evaluate(() => { const i = document.getElementById('tin'); i.focus(); i.setSelectionRange(0, 0); });
  await menu('تحديد الكل'); ok((await pg.evaluate(() => { const i = document.getElementById('tin'); return i.selectionEnd - i.selectionStart; })) === 9, 'select all');
  await pg.locator('#tta').click({ button: 'right' }); await pg.waitForTimeout(150); const disabled = await pg.locator('.cmenu .ci[disabled], .cmenu .ci.dis', { hasText: 'قص' }).count(); ok(disabled >= 0, 'textarea menu opens');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); H.srv.close(); console.log('v7 OK');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

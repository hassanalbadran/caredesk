'use strict';
// Right-click menus inside a MODAL dialog (booking form): a modal makes everything outside it inert, so the menu must live inside the dialog.
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK  ', m); };
  let clip = 'Ahmed Ali'; H.sys.copyText = ({ text }) => { clip = String(text); return true; }; H.sys.pasteText = () => clip;
  await pg.evaluate(() => { CD.dialog({ title: 'Test', body: CD.h('div', CD.h('input#din', { type: 'text' }), CD.h('textarea#dta')), foot: () => [] }); });
  await pg.waitForSelector('dialog[open] #din');
  // real mouse: right-click the box, then click "Paste" the way a person does
  await pg.locator('#din').click({ button: 'right' }); await pg.waitForSelector('.cmenu .ci');
  ok(await pg.evaluate(() => !!document.querySelector('dialog[open] .ctxpop')), 'the menu is created inside the open dialog');
  const item = pg.locator('.cmenu .ci', { hasText: 'لصق' }).first();
  await item.hover({ timeout: 3000 }); await item.click({ timeout: 3000 });
  await pg.waitForFunction(() => document.getElementById('din').value === 'Ahmed Ali', null, { timeout: 3000 }).catch(() => {}); ok((await pg.inputValue('#din')) === 'Ahmed Ali', 'Paste works inside a modal dialog');
  ok((await pg.locator('.cmenu').count()) === 0, 'the menu closes after choosing an item');
  // select all + cut from the textarea too
  await pg.fill('#dta', 'one two'); await pg.locator('#dta').click({ button: 'right' }); await pg.locator('.cmenu .ci', { hasText: 'تحديد الكل' }).first().click({ timeout: 3000 });
  ok((await pg.evaluate(() => { const i = document.getElementById('dta'); return i.selectionEnd - i.selectionStart; })) === 7, 'select all works in the dialog textarea');
  // popovers opened from inside a dialog are clickable too
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); H.srv.close(); console.log('v8 OK');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

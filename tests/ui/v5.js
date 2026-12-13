'use strict';
// Receipt designer v5: free canvas mode (0.5 mm grid), snap, align, duplicate, z-order, undo/redo, zoom, grid<->canvas round trip, print HTML; Settings > Support button
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK  ', m); };
  // Settings > Support button (remote assistance): calls SYS.remoteAssist
  H.sys.remoteAssist = () => { H.called = (H.called || 0) + 1; return true; };
  await pg.evaluate(() => CD.go('settings', 'support')); await pg.locator('button.btn.pri', { hasText: /HopToDesk/ }).click(); await pg.waitForTimeout(300); ok(H.called === 1, 'support button calls remoteAssist');
  ok((await pg.textContent('body')).includes('افتح هذه الأداة للسماح للدعم الفني'), 'support description shown');
  // designer
  await pg.evaluate(() => CD.go('settings', 'data')); await pg.waitForTimeout(300); await pg.locator('#main .acc > .acc-item > .acc-h', { hasText: 'الطباعة والوصل' }).click(); await pg.waitForTimeout(500); await pg.locator('#main .acc-item.open .acc-item .acc-h', { hasText: 'مصمم الوصل' }).click(); await pg.waitForTimeout(500); if (errs.length) console.log(errs.join('\n')); await pg.waitForSelector('.rcpt-grid');
  const L = () => pg.evaluate(() => CD.S && 0).then(() => pg.evaluate(() => window.__L && 0));
  await pg.locator('button.btn.sm', { hasText: 'لوحة حرة' }).click(); await pg.waitForTimeout(200);
  ok(await pg.locator('button.btn.sm', { hasText: 'العودة للشبكة' }).count() === 1, 'canvas mode on');
  await pg.locator('select[aria-label="إضافة كتلة"]').selectOption('text');
  const textBlock = pg.locator('.blk.sel'); const textEditor = pg.locator('textarea.in').last(); const oldText = await textEditor.inputValue(); await textEditor.fill('نص قابل للتراجع'); await textEditor.press('Tab'); await pg.keyboard.press('Control+z');
  ok(await pg.locator('textarea.in').last().inputValue() === oldText, 'undo restores edited block text'); await pg.keyboard.press('Control+y');
  ok(await pg.locator('textarea.in').last().inputValue() === 'نص قابل للتراجع', 'redo reapplies edited block text'); await pg.locator('.rcpt-grid').click({ position: { x: 2, y: 2 } });
  const box = async (i) => pg.locator('.blk').nth(i).boundingBox();
  const a0 = await box(1); await pg.locator('.blk').nth(1).click(); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Shift+ArrowDown'); await pg.waitForTimeout(100);
  const a1 = await box(1); ok(Math.abs((a1.y - a0.y) - 11 * 0.5 * 3) < 1.5, 'arrow = 0.5mm, shift = 5mm (' + (a1.y - a0.y).toFixed(1) + 'px)');
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(100); const a2 = await box(1); ok(Math.abs(a2.y - a0.y) < 1.5 || a2.y < a1.y, 'undo moves back');
  await pg.keyboard.press('Control+y'); await pg.waitForTimeout(100);
  const n0 = await pg.locator('.blk').count(); await pg.keyboard.press('Control+d'); await pg.waitForTimeout(100); ok((await pg.locator('.blk').count()) === n0 + 1, 'duplicate (Ctrl+D)');
  await pg.locator('button.btn.sm[aria-label="محاذاة لليسار"]').click(); await pg.waitForTimeout(100);
  const pgBox = await pg.locator('.rcpt-grid').boundingBox(); const sb = await pg.locator('.blk.sel').boundingBox(); ok(Math.abs(sb.x - pgBox.x) < 2 || Math.abs((sb.x + sb.width) - (pgBox.x + pgBox.width)) < 2, 'align to page edge (RTL-aware)');
  await pg.locator('button[title="للأمام"], button[aria-label="للأمام"]').first().click(); await pg.locator('input[type=range]').fill('5'); await pg.waitForTimeout(150);
  const w5 = (await pg.locator('.rcpt-grid').boundingBox()).width; ok(w5 > pgBox.width, 'zoom enlarges the page');
  // drag a block with snap 1mm (2 cells): moved distance must be a multiple of the snap step
  const tgt = pg.locator('.blk', { hasText: 'phone' }).first(); await tgt.scrollIntoViewIfNeeded(); const pgBox2 = await pg.locator('.rcpt-grid').boundingBox(); const d0 = await tgt.boundingBox(); await pg.mouse.move(d0.x + d0.width / 2, d0.y + d0.height / 2); await pg.mouse.down(); await pg.mouse.move(d0.x + d0.width / 2 + (d0.x + d0.width / 2 < pgBox2.x + pgBox2.width / 2 ? 23 : -23), d0.y + d0.height / 2 + 17, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(150);
  const d1 = await pg.locator('.blk', { hasText: 'phone' }).first().boundingBox(); const stepPx = 1 * 5; console.log('drag', JSON.stringify(d0), JSON.stringify(pgBox), d1.x, d1.y); ok(Math.abs(Math.round((d1.x - d0.x) / stepPx) * stepPx - (d1.x - d0.x)) < 1 && Math.abs(d1.y - d0.y) > 5 && Math.abs(d1.x - d0.x) > 5, 'free drag snaps to 1 mm');
  // save, print HTML uses the fine grid, no column gap
  await pg.locator('.btn.pri', { hasText: /^\s*حفظ\s*$/ }).last().click(); await pg.waitForTimeout(300);
  const R = H.svc.getSettings().receipt; ok(R.free === true && R.cols > 100 && R.rowMM === 0.5, 'saved layout is canvas (cols=' + R.cols + ')');
  const html = await pg.evaluate((r) => CD.renderReceiptHTML({ patient: { name: 'x', phone: '1', barcode: 'B' }, bookings: [{ seq: 1, total: 2, date: '2026-12-09', time: '09:00', type_name: 'Therapy' }] }, r, { printer: { paper: 'A5' }, clinic: {} }), R); ok(/gap:0 0mm/.test(html) && /grid-auto-rows:0\.5mm/.test(html), 'print html: 0.5mm rows, no gap');
  const sessionHtml = await pg.evaluate((r) => CD.renderReceiptHTML({ patient: { name: 'x', phone: '1', barcode: 'B' }, bookings: [{ seq: 1, total: 2, date: '2026-12-09', time: '09:00', type_name: 'Therapy' }] }, { ...r, blocks: [{ id: 'session-table', kind: 'sessions', col: 0, row: 0, w: r.cols, h: 30, tableStyle: 'table', showHeader: true }] }, { printer: { paper: 'A5' }, clinic: {} }), R); ok(/<table class="session-table"/.test(sessionHtml) && /Therapy/.test(sessionHtml) && /background:#235347/.test(sessionHtml), 'session preview prints a coloured structured table');
  const cardsHtml = await pg.evaluate((r) => CD.renderReceiptHTML({ patient: { name: 'x', phone: '1', barcode: 'B' }, bookings: [{ seq: 1, total: 2, date: '2026-12-09', time: '09:00', type_name: 'Therapy' }] }, { ...r, blocks: [{ id: 'session-cards', kind: 'sessions', col: 0, row: 0, w: r.cols, h: 30, tableStyle: 'cards' }] }, { printer: { paper: 'A5' }, clinic: {} }), R); ok(/grid-template-columns:auto 1fr/.test(cardsHtml) && /background:#e4f1e8/.test(cardsHtml), 'session preview supports styled cards');
  // round trip back to grid keeps every block inside 12 cols
  await pg.locator('button.btn.sm', { hasText: 'العودة للشبكة' }).click(); await pg.waitForTimeout(200); await pg.locator('.btn.pri', { hasText: /^\s*حفظ\s*$/ }).last().click(); await pg.waitForTimeout(300);
  const G = H.svc.getSettings().receipt; ok(!G.free && G.cols === 12 && G.rowMM === 8 && G.blocks.every((x) => x.col >= 0 && x.col + x.w <= 12 && x.w >= 1 && x.h >= 1), 'back to the 12-column grid');
  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'OK'); await b.close(); H.close && H.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

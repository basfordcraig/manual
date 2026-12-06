import { open, settle, two, drag, cam } from './lib.mjs';
import fs from 'node:fs';
const log = (...a) => console.log(...a);
const vvf = (page) => page.evaluate(() => ({ scale: +window.visualViewport.scale.toFixed(2), left: Math.round(window.visualViewport.offsetLeft), top: Math.round(window.visualViewport.offsetTop), w: Math.round(window.visualViewport.width), h: Math.round(window.visualViewport.height) }));
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { window.__t = []; window.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) window.__t.push([e.target.tagName + '.' + String(e.target.className).slice(0, 16), Math.round(t.clientX), Math.round(t.clientY)]); }, { capture: true, passive: true }); window.__app.openPanel('layers'); });
await settle(page, 500);
// both fingers on the open sheet (a pinch aimed too low)
await two(cdp, [170, 700], [240, 700], [110, 700], [300, 700], 12, 16);
await page.waitForTimeout(600);
let v = await vvf(page);
log('pinch-out with both fingers on the open sheet -> ', v, await page.evaluate(() => window.__t.splice(0)));
let s = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('/home/user/manual/spring-collection-3d/qa/debug/review3/ux/a-zoom-sheet.png', Buffer.from(s.data, 'base64'));
// now drag with one finger at the middle of what is visible
const c0 = await cam(page);
await drag(cdp, 200, 300, 260, 420);
await page.waitForTimeout(500);
log('one-finger drag at screen (200,300) ->', await vvf(page), await page.evaluate(() => window.__t.splice(0)), 'cam theta', c0.theta.toFixed(2), '->', (await cam(page)).theta.toFixed(2));
// pan the page by dragging on the sheet until the screen shows only the model
for (let i = 0; i < 6; i++) { await drag(cdp, 200, 200, 200, 800, 8, 16); await page.waitForTimeout(200); }
v = await vvf(page);
log('after panning down ->', v, await page.evaluate(() => window.__t.splice(-2)));
s = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('/home/user/manual/spring-collection-3d/qa/debug/review3/ux/a-zoom-sheet-2.png', Buffer.from(s.data, 'base64'));
log('what is visible', await page.evaluate(() => { const vv = window.visualViewport; const out = new Set(); for (let x = 5; x < vv.width; x += 20) for (let y = 5; y < vv.height; y += 20) { const e = document.elementFromPoint(x, y); out.add(e ? e.tagName + '.' + String(e.className).slice(0, 14) : 'null'); } return [...out]; }));
// try pinch-in and drags there
await two(cdp, [60, 450], [350, 450], [190, 450], [220, 450]);
await page.waitForTimeout(500);
log('pinch-in ->', await vvf(page), await page.evaluate(() => window.__t.splice(0)));
await drag(cdp, 200, 700, 200, 200, 8, 16);
await page.waitForTimeout(500);
log('drag up ->', await vvf(page), await page.evaluate(() => window.__t.splice(0)));
await browser.close();

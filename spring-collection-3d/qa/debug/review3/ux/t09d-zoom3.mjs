import { open, settle, two, drag, cam } from './lib.mjs';
import fs from 'node:fs';
const log = (...a) => console.log(...a);
const vvf = (page) => page.evaluate(() => ({ scale: +window.visualViewport.scale.toFixed(2), left: Math.round(window.visualViewport.offsetLeft), top: Math.round(window.visualViewport.offsetTop), w: Math.round(window.visualViewport.width), h: Math.round(window.visualViewport.height) }));
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { window.__t = []; window.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) window.__t.push([e.target.tagName + '.' + String(e.target.className).slice(0, 16), Math.round(t.clientX), Math.round(t.clientY)]); }, { capture: true, passive: true }); window.__app.openPanel('checks'); });
await settle(page, 500);
await two(cdp, [170, 700], [240, 700], [130, 700], [280, 700], 12, 16);
await page.waitForTimeout(600);
let v = await vvf(page);
log('small pinch-out with both fingers on the Checks sheet text -> ', v, await page.evaluate(() => window.__t.splice(0)));
let s = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('/home/user/manual/spring-collection-3d/qa/debug/review3/ux/a-zoom-sheet.png', Buffer.from(s.data, 'base64'));
// what the user sees and whether a pinch on the visible model area un-zooms
const mid = [v.left + v.w / 2, v.top + v.h / 2];
log('element in the middle of what is visible', await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && e.tagName + '.' + e.className; }, [v.w / 2, v.h / 2]));
await browser.close();

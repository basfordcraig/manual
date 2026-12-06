import { open, settle, shot, tap, drag, cam } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp } = await open();
await settle(page, 500);
const lab = await page.evaluate(() => { const e = [...document.querySelectorAll('.scv-root *')].find((x) => x.children.length === 0 && /Drain valve/.test(x.textContent)); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, getComputedStyle(e.closest('[class*=scv-]')).pointerEvents]; });
let c0 = await cam(page);
await drag(cdp, lab[0], lab[1], lab[0] + 120, lab[1]);
await settle(page, 600);
let c1 = await cam(page);
log('drag starting on a 3D label: theta', c0.theta.toFixed(2), '->', c1.theta.toFixed(2), 'panel', await page.evaluate(() => window.__app.shell.current));
// gap between the two top rows / right of the title
for (const [name, x, y] of [['gap between title and zoom switch (y=26,x=180)', 181, 26], ['gap between rows (y=52)', 200, 52], ['gap between pills (x=104,y=122)', 104, 122], ['just under the pills (y=150)', 200, 150]]) {
  const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName + '.' + String(e.className).split(' ')[0]; }, [x, y]);
  c0 = await cam(page);
  await drag(cdp, x, y, x + 100, y + 60);
  await settle(page, 500);
  c1 = await cam(page);
  log(name, 'on', under, ': theta', c0.theta.toFixed(2), '->', c1.theta.toFixed(2));
}
// drag from the model up into the top bar and release there: stuck state?
c0 = await cam(page);
await drag(cdp, 200, 400, 200, 60);
await settle(page, 500);
await drag(cdp, 100, 400, 200, 400);
await settle(page, 500);
c1 = await cam(page);
log('drag ending over the top bar, then a normal drag: theta', c0.theta.toFixed(2), '->', c1.theta.toFixed(2));
// tap on a view button right after an inertia flick
await page.evaluate(() => window.__app.setView('reset'));
await settle(page, 1500);
await drag(cdp, 100, 400, 330, 400, 4, 8);
const p = await page.evaluate(() => { const b = [...document.querySelectorAll('.seg-views button')].find((x) => x.textContent === 'Top'); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await tap(cdp, p[0], p[1]);
await settle(page, 1800);
c1 = await cam(page);
log('flick then Top: phi', c1.phi.toFixed(3), 'dir', c1.dir, 'theta', c1.theta.toFixed(2));
await shot(page, 'K0-top-after-flick');
for (const v of ['Side', 'Front', '3D']) { const q = await page.evaluate((v) => { const b = [...document.querySelectorAll('.seg-views button')].find((x) => x.textContent === v); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, v); await tap(cdp, q[0], q[1]); await settle(page, 1800); await shot(page, 'K1-view-' + v); log(v, JSON.stringify(await cam(page)).slice(0, 170), 'pressed:', await page.evaluate(() => [...document.querySelectorAll('.seg-views button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent))); }
await browser.close();

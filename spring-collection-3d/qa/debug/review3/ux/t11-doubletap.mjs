import { open, settle, shot, cam } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { window.__ev = []; window.__viewer.on('focus', (h) => window.__ev.push('focus ' + h.partId)); window.__viewer.on('pick', (h) => window.__ev.push('pick ' + h.partId)); window.addEventListener('pointerup', (e) => window.__ev.push('up@' + Math.round(e.timeStamp) + ' on ' + e.target.tagName), true); });
const pt = (x, y) => ({ x, y, id: 0, radiusX: 8, radiusY: 8, force: 1 });
// a double tap with honest event times (the gap is between the two touch-downs, as a finger does it)
const dt = async (x, y, gap) => {
  const t0 = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(x, y)], timestamp: t0 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t0 + 0.04 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(x, y)], timestamp: t0 + gap / 1000 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t0 + gap / 1000 + 0.04 });
  await page.waitForTimeout(600);
};
for (const [name, x, y, gap] of [['upper 206,300 gap 180', 206, 300, 180], ['upper 206,300 gap 250', 206, 300, 250], ['box 262,585 gap 180', 262, 585, 180], ['box 262,585 gap 250', 262, 585, 250], ['mound 230,520 gap 180', 230, 520, 180], ['mound 180,470 gap 180', 180, 470, 180]]) {
  await page.evaluate(() => { window.__app.closePanel(); window.__app.setView('reset'); });
  await settle(page, 1800);
  await page.evaluate(() => { window.__ev.length = 0; });
  const c0 = await cam(page);
  await dt(x, y, gap);
  await settle(page, 1500);
  const c1 = await cam(page);
  log(name, '| events', await page.evaluate(() => window.__ev.join(', ')), '| target', c0.target.map((v) => +v.toFixed(1)), '->', c1.target.map((v) => +v.toFixed(1)), 'dist', Math.round(c0.distance), '->', Math.round(c1.distance), '| panel', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title').textContent]));
  await shot(page, 'c-dt-' + name.replace(/\W+/g, '-'));
}
await browser.close();

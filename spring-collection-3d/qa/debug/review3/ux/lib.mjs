import { createRequire } from 'node:module';
const require = createRequire('/opt/node22/lib/node_modules/x.js');
export const { chromium } = require('playwright');
export const URL0 = 'http://127.0.0.1:4313/';
export const OUT = '/home/user/manual/spring-collection-3d/qa/debug/review3/ux/';
export async function open({ w = 412, h = 915, scale = 1, touch = true, storage = null, colorScheme = 'light', init = null, url = URL0 } = {}) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, colorScheme, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(page);
  return { browser, ctx, page, errs, cdp };
}
export const settle = async (page, ms = 1200) => { await page.waitForTimeout(ms); await page.evaluate(() => window.__viewer && window.__viewer.renderNow && window.__viewer.renderNow()); await page.waitForTimeout(150); };
export const shot = async (page, name) => { await page.screenshot({ path: OUT + name + '.png' }); };
// touch helpers through CDP
const pt = (x, y, id = 0) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 });
export async function tap(cdp, x, y, hold = 40) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(x, y)] });
  await new Promise((r) => setTimeout(r, hold));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
export async function drag(cdp, x0, y0, x1, y1, steps = 12, stepMs = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(x0, y0)] });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)] });
    await new Promise((r) => setTimeout(r, stepMs));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
export async function two(cdp, a0, b0, a1, b1, steps = 12, stepMs = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(a0[0], a0[1], 0), pt(b0[0], b0[1], 1)] });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t, 0), pt(b0[0] + (b1[0] - b0[0]) * t, b0[1] + (b1[1] - b0[1]) * t, 1)] });
    await new Promise((r) => setTimeout(r, stepMs));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
export const cam = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__viewer.getCamera())));

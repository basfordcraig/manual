// Reviewer probe helpers (review3, visual lens). Not part of the app.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/x.js')('playwright');
import path from 'node:path';
import fs from 'node:fs';

export const OUT = '/home/user/manual/spring-collection-3d/qa/debug/review3/visual';
export const URL = 'http://127.0.0.1:4312/';
fs.mkdirSync(OUT, { recursive: true });

export async function open({ dsf = 1, width = 412, height = 915, dark = false } = {}) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, hasTouch: true, isMobile: true, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__app && window.__viewer && window.__app.model && window.__viewer.stats.frames > 0, null, { timeout: 60000 });
  await settle(page);
  return { browser, ctx, page, errors };
}

export async function settle(page, extra = 150) {
  for (let i = 0; i < 200; i++) {
    const s = await page.evaluate(() => ({
      building: document.getElementById('app').classList.contains('is-building'),
      busy: window.__viewer.state.busy,
      frames: window.__viewer.stats.frames,
    }));
    await page.waitForTimeout(80);
    const f2 = await page.evaluate(() => window.__viewer.stats.frames);
    const flowing = await page.evaluate(() => { const o = window.__viewer.state.overlays; return o.water || o.runoff; });
    if (!s.building && !s.busy && (f2 === s.frames || flowing)) break;
  }
  await page.waitForTimeout(extra);
  await page.evaluate(() => window.__viewer.renderNow());
  await page.waitForTimeout(60);
}

export async function shot(page, name, clip) {
  const file = path.join(OUT, name.endsWith('.png') ? name : name + '.png');
  await page.screenshot({ path: file, clip });
  return file;
}

export async function ev(page, fn, arg) {
  const r = await page.evaluate(fn, arg);
  await settle(page);
  return r;
}

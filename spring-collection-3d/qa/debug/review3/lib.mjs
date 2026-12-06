import { createRequire } from 'node:module';
const require = createRequire('/opt/node22/lib/node_modules/x.js');
export const { chromium } = require('playwright');
export async function open({ w = 412, h = 915, scale = 1 } = {}) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push('PAGEERR '+e.message));
  await page.goto('http://127.0.0.1:4311/');
  await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { browser, page, errs };
}
export const settle = async (page, ms = 1200) => { await page.waitForTimeout(ms); await page.evaluate(() => window.__viewer.renderNow()); await page.waitForTimeout(150); };

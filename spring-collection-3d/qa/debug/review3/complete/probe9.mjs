import { open, settle, save, diffCount } from './lib.mjs';
const { browser, context, page, errors } = await open();
const cdp = await context.newCDPSession(page);
const tp = (id, x, y) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 });
async function drag(x, y0, y1) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, x, y0)] });
  const n = 10; for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, x, y0 + (y1 - y0) * i / n)] }); await page.waitForTimeout(20); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(500);
}
const sheetTop = () => page.evaluate(() => { const s = document.querySelector('.sheet'); return s.hidden ? null : Math.round(s.getBoundingClientRect().top); });
await page.click('button.tab[data-tab="layers"]'); await settle(page, 400);
const t0 = await sheetTop();
await drag(206, t0 + 12, 180); const t1 = await sheetTop();
await drag(206, t1 + 12, t1 + 250); const t2 = await sheetTop();
await drag(206, (t2 || 500) + 12, 880); const t3 = await sheetTop();
console.log('SHEET top: open', t0, 'after drag up', t1, 'after drag down 250', t2, 'after swipe to bottom', t3);
// check scope text
await page.evaluate(() => window.__app.openPanel('checks')); await settle(page, 300);
for (const i of [1, 8, 13]) { await page.locator('.check .check-head').nth(i).evaluate(el => el.click()); await page.waitForTimeout(300); console.log('CHECK', i + 1, 'MORE:', (await page.locator('.check').nth(i).locator('.check-more').innerText()).replace(/\n+/g, ' | ').slice(0, 400)); }
await page.evaluate(() => window.__app.closePanel());
// steps 6-4 vs 6-5
await page.evaluate(() => window.__app.goStep('6-4')); await settle(page, 3000); const a = await page.screenshot({ clip: { x: 0, y: 150, width: 412, height: 640 } });
await page.evaluate(() => window.__app.goStep('6-5')); await settle(page, 3000); const b = await page.screenshot({ clip: { x: 0, y: 150, width: 412, height: 640 } });
console.log('STEP 6-4 vs 6-5 model area pixel diff', diffCount(a, b));
save('step-6-5.png', await page.screenshot());
// first run: what does a brand-new visitor see? (fresh context = this one at start) -> is the first card shown?
console.log('ERRORS', errors);
await browser.close();

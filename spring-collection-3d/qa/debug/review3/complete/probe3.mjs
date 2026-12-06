import { open, settle, diffCount, save } from './lib.mjs';
const { browser, context, page, errors } = await open();
const cam = () => page.evaluate(() => window.__viewer.getCamera());
const cdp = await context.newCDPSession(page);
const tp = (id, x, y) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 });
// eased move
await page.click('.seg-views button:has-text("Top")');
const shots = [];
for (const t of [60, 200, 400, 1500]) { await page.waitForTimeout(t - (shots.length ? [60, 200, 400, 1500][shots.length - 1] : 0)); shots.push(await page.screenshot()); }
console.log('EASE: diff 60ms vs 200ms', diffCount(shots[0], shots[1]), '200 vs 400', diffCount(shots[1], shots[2]), '400 vs 1500', diffCount(shots[2], shots[3]));
await page.click('.seg-views button:has-text("Reset")'); await settle(page, 1500);
// inertia by touch, no waits near the end
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 120, 450)] });
for (let i = 1; i <= 14; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 120 + i * 12, 450)] }); await page.waitForTimeout(12); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const a = await cam(); const sa = await page.screenshot();
await page.waitForTimeout(500);
const b = await cam(); const sb = await page.screenshot();
console.log('TOUCH INERTIA theta at release', a.theta, '+500ms', b.theta, 'px diff', diffCount(sa, sb));
// mouse drag
await page.click('.seg-views button:has-text("Reset")'); await settle(page, 1500);
await page.mouse.move(120, 450); await page.mouse.down();
for (let i = 1; i <= 14; i++) { await page.mouse.move(120 + i * 12, 450); }
await page.mouse.up();
const c = await cam(); const sc = await page.screenshot();
await page.waitForTimeout(500);
const d = await cam(); const sd = await page.screenshot();
console.log('MOUSE INERTIA theta at release', c.theta, '+500ms', d.theta, 'px diff', diffCount(sc, sd));
// wheel zoom, right-drag pan (desktop equivalents)
await page.mouse.move(200, 450); await page.mouse.wheel(0, -400); await settle(page, 600);
const e = await cam(); console.log('WHEEL distance', d.distance, '->', e.distance);
await page.mouse.move(200, 450); await page.mouse.down({ button: 'right' }); await page.mouse.move(260, 480, { steps: 5 }); await page.mouse.up({ button: 'right' }); await settle(page, 600);
const f = await cam(); console.log('RIGHT DRAG target', JSON.stringify(e.target), '->', JSON.stringify(f.target));
await page.keyboard.down('Shift'); await page.mouse.move(200, 450); await page.mouse.down(); await page.mouse.move(260, 480, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Shift'); await settle(page, 600);
const g = await cam(); console.log('SHIFT DRAG target', JSON.stringify(f.target), '->', JSON.stringify(g.target), 'theta', f.theta, g.theta);
// double tap on a part: upper half
await page.click('.seg-views button:has-text("Reset")'); await settle(page, 1500);
await page.evaluate(() => window.__app.setSection({ mode: 'length' })); await settle(page, 1800);
save('dt-before.png', await page.screenshot());
const before = await cam();
await page.touchscreen.tap(206, 520); await page.waitForTimeout(90); await page.touchscreen.tap(206, 520);
await settle(page, 1500);
const after = await cam();
console.log('DOUBLE TAP (206,520) target', JSON.stringify(before.target.map(v => +v.toFixed(1))), '->', JSON.stringify(after.target.map(v => +v.toFixed(1))), 'dist', before.distance.toFixed(1), after.distance.toFixed(1), 'panel', await page.evaluate(() => window.__app.shell.current + ' / ' + document.querySelector('.sheet-title').textContent));
save('dt-after.png', await page.screenshot());
console.log('ERRORS', errors);
await browser.close();

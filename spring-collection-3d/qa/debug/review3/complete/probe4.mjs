import { open, settle, save } from './lib.mjs';
const { browser, context, page, errors } = await open();
const cam = () => page.evaluate(() => window.__viewer.getCamera());
for (const mode of ['none', 'length']) {
  for (const y of [330, 420, 480, 560, 650, 760]) {
    await page.evaluate(() => { window.__app.closePanel(); });
    await page.evaluate((m) => window.__app.setSection({ mode: m }), mode);
    await page.click('.seg-views button:has-text("Reset")'); await settle(page, 1600);
    const before = await cam();
    await page.touchscreen.tap(206, y); await page.waitForTimeout(120); await page.touchscreen.tap(206, y);
    await settle(page, 1500);
    const after = await cam();
    const moved = Math.hypot(...before.target.map((v, i) => v - after.target[i])) > 0.2 || Math.abs(before.distance - after.distance) > 1;
    const info = await page.evaluate(() => ({ panel: window.__app.shell.current, title: document.querySelector('.sheet-title').textContent, sheetTop: document.querySelector('.sheet').hidden ? null : Math.round(document.querySelector('.sheet').getBoundingClientRect().top) }));
    console.log('DOUBLE TAP section', mode, 'y', y, 'camera moved:', moved, 'dist', before.distance.toFixed(0), '->', after.distance.toFixed(0), JSON.stringify(info));
    if (y === 330 || y === 650) save(`dt-${mode}-${y}.png`, await page.screenshot());
  }
}
console.log('ERRORS', errors);
await browser.close();

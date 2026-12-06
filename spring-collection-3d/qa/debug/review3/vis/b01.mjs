import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open();
console.log('root class', await page.evaluate(() => document.getElementById('app').className));
console.log('stats', await page.evaluate(() => JSON.stringify(window.__viewer.stats)));
console.log('cam', await page.evaluate(() => JSON.stringify(window.__viewer.getCamera())));
await shot(page, 'a01-open');
for (const zoom of ['works', 'site']) {
  await ev(page, (z) => window.__app.setZoom(z), zoom);
  for (const v of ['3d', 'top', 'side', 'front']) {
    await ev(page, (v) => window.__app.setView(v), v);
    await shot(page, `a02-${zoom}-${v}`);
  }
}
console.log(errors);
await browser.close();

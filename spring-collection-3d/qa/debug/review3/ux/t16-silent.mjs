import { open, settle, shot, tap, drag } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { const a = window.__app; a.sites.create('Upper spring', null); a.openPanel('site'); });
await settle(page, 5000); // let the "starts from" toast go
const st = () => page.evaluate(() => JSON.stringify({ values: window.__app.sites.active.values, toast: document.querySelector('.toast.show')?.textContent || null, scroll: Math.round(document.querySelector('.sheet-body').scrollTop) }));
log('start', await st());
let changed = 0, swipes = 0;
// thumb-scroll down the list 14 times with the thumb at x = 250 (right-hand thumb), from y=800 to y=620
for (let i = 0; i < 14; i++) {
  const before = JSON.parse(await st());
  const under = await page.evaluate(() => { const e = document.elementFromPoint(250, 800); return e ? e.tagName + '.' + String(e.className).split(' ')[0] : null; });
  await drag(cdp, 250, 800, 250, 560, 8, 16);
  await page.waitForTimeout(500);
  const after = JSON.parse(await st());
  swipes++;
  const diff = JSON.stringify(before.values) !== JSON.stringify(after.values);
  if (diff) changed++;
  log(`swipe ${i + 1}: started on ${under}; scroll ${before.scroll} -> ${after.scroll}; values ${diff ? 'CHANGED to ' + JSON.stringify(after.values) : 'same'}; toast ${after.toast}`);
}
log(`${changed} of ${swipes} ordinary scroll swipes changed a site value`);
await shot(page, 'I0-after-scrolling');
await browser.close();

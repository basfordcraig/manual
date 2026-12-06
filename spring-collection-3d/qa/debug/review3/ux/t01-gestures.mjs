import { open, settle, shot, tap, drag, two, cam } from './lib.mjs';
const { browser, page, errs, cdp } = await open();
const log = (...a) => console.log(...a);
await settle(page);
await shot(page, '01-first');
log('cam0', JSON.stringify(await cam(page)));
// one-finger drag on canvas
await drag(cdp, 200, 400, 300, 400);
await settle(page, 900);
const c1 = await cam(page);
log('after 1-finger drag', JSON.stringify(c1));
await shot(page, '02-after-rotate');
// vertical drag on canvas: does the page scroll?
await drag(cdp, 200, 300, 200, 500);
await settle(page, 900);
log('after vertical drag', JSON.stringify(await cam(page)), 'scrollY', await page.evaluate(() => [window.scrollY, document.documentElement.scrollTop, document.body.scrollTop]));
// pinch out (zoom in)
await two(cdp, [180, 400], [230, 400], [100, 400], [310, 400]);
await settle(page, 900);
log('after pinch-out', JSON.stringify(await cam(page)));
await shot(page, '03-after-pinch');
// two-finger pan
await two(cdp, [150, 400], [250, 400], [150, 500], [250, 500]);
await settle(page, 900);
log('after 2-finger pan', JSON.stringify(await cam(page)));
await shot(page, '04-after-pan');
// try to dive under ground: drag up a lot
for (let i = 0; i < 6; i++) await drag(cdp, 200, 350, 200, 600);
await settle(page, 900);
log('after many drags down', JSON.stringify(await cam(page)));
await shot(page, '05-after-tilt-limit-a');
for (let i = 0; i < 12; i++) await drag(cdp, 200, 600, 200, 250);
await settle(page, 900);
log('after many drags up', JSON.stringify(await cam(page)));
await shot(page, '05-after-tilt-limit-b');
// extreme pinch in / out
for (let i = 0; i < 8; i++) await two(cdp, [100, 400], [310, 400], [195, 400], [215, 400]);
await settle(page, 900);
log('after extreme pinch-in (zoom out)', JSON.stringify(await cam(page)));
await shot(page, '06-zoom-out-limit');
for (let i = 0; i < 14; i++) await two(cdp, [195, 400], [215, 400], [60, 400], [350, 400]);
await settle(page, 900);
log('after extreme zoom in', JSON.stringify(await cam(page)));
await shot(page, '07-zoom-in-limit');
// Reset
await page.evaluate(() => window.__app.setView('reset'));
await settle(page, 1500);
log('after reset', JSON.stringify(await cam(page)));
await shot(page, '08-after-reset');
// tap picks
await tap(cdp, 206, 430);
await settle(page, 900);
log('panel after tap', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title')?.textContent]));
await shot(page, '09-tap-pick');
// tap on empty sky closes?
await tap(cdp, 380, 200);
await settle(page, 700);
log('panel after tap elsewhere', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title')?.textContent]));
await shot(page, '10-tap-elsewhere');
log('errs', errs);
await browser.close();

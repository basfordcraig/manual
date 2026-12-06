import { open, settle, shot, tap, drag, two, cam } from './lib.mjs';
const { browser, page, errs, cdp } = await open();
const log = (...a) => console.log(...a);
const sheetRect = () => page.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return s.hidden ? null : { top: Math.round(r.top), h: Math.round(r.height) }; });
await settle(page);
// open My site with a real tap on the tab
const tabPos = async (id) => page.evaluate((id) => { const r = document.querySelector(`.tab[data-tab="${id}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
let p = await tabPos('site');
await tap(cdp, p[0], p[1]);
await settle(page, 800);
log('sheet after tap My site', await sheetRect(), await cam(page));
await shot(page, '30-site-open');
// drag the head up
let r = await sheetRect();
await drag(cdp, 206, r.top + 14, 206, 200, 14, 20);
await settle(page, 600);
log('after drag head up', await sheetRect());
await shot(page, '31-site-tall');
// maximum
r = await sheetRect();
await drag(cdp, 206, r.top + 14, 206, 20, 14, 20);
await settle(page, 600);
log('after drag to very top', await sheetRect(), 'topbar bottom', await page.evaluate(() => document.querySelector('#topbar').getBoundingClientRect().bottom));
await shot(page, '32-site-max');
// drag down a bit (slow) -> shorter
r = await sheetRect();
await drag(cdp, 206, r.top + 14, 206, 600, 30, 30);
await settle(page, 600);
log('after slow drag down to 600', await sheetRect());
// slow drag way down -> closes?
r = await sheetRect();
await drag(cdp, 206, r.top + 14, 206, 790, 30, 30);
await settle(page, 600);
log('after slow drag down to 790', await sheetRect());
await shot(page, '33-site-min');
// reopen and fast swipe down
if (!(await sheetRect())) { await tap(cdp, p[0], p[1]); await settle(page, 600); }
r = await sheetRect();
log('reopened', r);
await drag(cdp, 206, r.top + 14, 206, r.top + 160, 5, 10);
await settle(page, 600);
log('after fast swipe down', await sheetRect());
// reopen; scroll body by touch
if (!(await sheetRect())) { await tap(cdp, p[0], p[1]); await settle(page, 600); }
r = await sheetRect();
log('reopened 2', r);
const vals = () => page.evaluate(() => JSON.stringify({ ov: window.__app.sites.active.values, name: window.__app.sites.active.name, scroll: document.querySelector('.sheet-body').scrollTop }));
log('before body scroll', await vals());
// find the y of first slider
const sl = await page.evaluate(() => { const i = document.querySelector('.vrow input[type=range]'); const r = i.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
log('first slider rect', sl);
// vertical swipe starting ON the slider (thumb-scroll over a slider)
await drag(cdp, sl[0] + sl[2] * 0.7, sl[1] + sl[3] / 2, sl[0] + sl[2] * 0.7, sl[1] - 150, 10, 16);
await settle(page, 700);
log('after vertical swipe starting on a slider', await vals());
await shot(page, '34-after-swipe-on-slider');
// slightly diagonal swipe on a slider
const sl2 = await page.evaluate(() => { const list = [...document.querySelectorAll('.vrow input[type=range]')].filter((i) => { const r = i.getBoundingClientRect(); return r.top > 560 && r.bottom < 840; }); const i = list[0]; if (!i) return null; const r = i.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, i.getAttribute('aria-label'), i.value]; });
log('visible slider', sl2);
if (sl2) {
  await drag(cdp, sl2[0] + sl2[2] * 0.2, sl2[1] + sl2[3] / 2, sl2[0] + sl2[2] * 0.3, sl2[1] - 120, 10, 16);
  await settle(page, 700);
  log('after diagonal swipe starting on a slider', await vals());
}
// a plain tap on a slider track (as when scrolling stops a fling, or missing)
const sl3 = await page.evaluate(() => { const list = [...document.querySelectorAll('.vrow input[type=range]')].filter((i) => { const r = i.getBoundingClientRect(); return r.top > 560 && r.bottom < 840; }); const i = list[0]; if (!i) return null; const r = i.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, i.getAttribute('aria-label'), i.value]; });
log('visible slider', sl3);
if (sl3) {
  await tap(cdp, sl3[0] + sl3[2] * 0.85, sl3[1] + sl3[3] / 2);
  await settle(page, 900);
  log('after a tap on a slider track', await vals());
  await shot(page, '35-after-tap-on-slider');
}
// overscroll at top of the body: pull down inside the body when scrollTop = 0
await page.evaluate(() => (document.querySelector('.sheet-body').scrollTop = 0));
r = await sheetRect();
await drag(cdp, 100, r.top + 120, 100, r.top + 320, 10, 16);
await settle(page, 600);
log('after pull down inside body at top', await sheetRect(), await vals(), 'win scroll', await page.evaluate(() => window.scrollY));
// can the model still be turned above the sheet?
const c0 = await cam(page);
await drag(cdp, 100, 300, 300, 300);
await settle(page, 600);
const c1 = await cam(page);
log('model turn with sheet open: theta', c0.theta, '->', c1.theta);
// pinch on the sheet: page zoom?
await two(cdp, [150, 700], [250, 700], [80, 700], [330, 700]);
await settle(page, 500);
log('visualViewport scale after pinch on sheet', await page.evaluate(() => window.visualViewport.scale));
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

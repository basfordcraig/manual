import { open, settle, shot, tap, drag, two, cam } from './lib.mjs';
const { browser, page, errs, cdp } = await open();
const log = (...a) => console.log(...a);
await settle(page);
await page.evaluate(() => window.__app.openPanel('site'));
await settle(page, 600);
const vals = () => page.evaluate(() => JSON.stringify({ ov: window.__app.sites.active.values, des: window.__app.sites.active.design, name: window.__app.sites.active.name, n: window.__app.sites.list.length, scroll: Math.round(document.querySelector('.sheet-body').scrollTop) }));
const visSlider = (k = 0) => page.evaluate((k) => { const sb = document.querySelector('.sheet-body').getBoundingClientRect(); const list = [...document.querySelectorAll('.vrow input[type=range]')].filter((i) => { const r = i.getBoundingClientRect(); return r.top > sb.top + 4 && r.bottom < sb.bottom - 4; }); const i = list[k]; if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, label: i.getAttribute('aria-label'), value: i.value, min: i.min, max: i.max }; }, k);
// scroll body by touch on a non-control spot (label text)
const sb = await page.evaluate(() => { const r = document.querySelector('.sheet-body').getBoundingClientRect(); return [r.top, r.bottom]; });
log('sheet body', sb);
await shot(page, '36-site-panel-default');
await drag(cdp, 30, sb[1] - 30, 30, sb[1] - 230, 10, 16);
await settle(page, 700);
log('after body scroll by touch on left edge', await vals());
await shot(page, '37-site-panel-scrolled');
let s = await visSlider(0);
log('visible slider', s);
// 1. vertical swipe starting on the slider
await drag(cdp, s.x + s.w * 0.7, s.y + s.h / 2, s.x + s.w * 0.7, s.y - 140, 10, 16);
await settle(page, 900);
log('after vertical swipe starting on a slider:', await vals());
await shot(page, '38-after-vertical-swipe-on-slider');
// reset state
await page.evaluate(() => { const a = window.__app; for (const s of [...a.sites.list]) if (!s.builtIn) a.sites.remove(s.id); });
await settle(page, 900);
log('reset', await vals());
// 2. tap on slider track
s = await visSlider(0);
log('visible slider', s);
await tap(cdp, s.x + s.w * 0.9, s.y + s.h / 2);
await settle(page, 1200);
log('after a single tap on the slider track at 90%:', await vals());
await shot(page, '39-after-tap-on-slider-track');
// 3. exact set: drag thumb slowly to 1/3
s = await visSlider(0);
log('slider now', s);
const frac = (Number(s.value) - Number(s.min)) / (Number(s.max) - Number(s.min));
const tx = s.x + 12 + (s.w - 24) * frac;
await drag(cdp, tx, s.y + s.h / 2, s.x + s.w * 0.33, s.y + s.h / 2, 20, 30);
await settle(page, 1200);
log('after thumb drag to 33%:', await vals(), (await visSlider(0)));
// 4. minus / plus
const nudges = await page.evaluate(() => { const sb = document.querySelector('.sheet-body').getBoundingClientRect(); const row = [...document.querySelectorAll('.vrow')].find((r) => { const i = r.querySelector('input[type=range]'); if (!i) return false; const b = i.getBoundingClientRect(); return b.top > sb.top + 4 && b.bottom < sb.bottom - 4; }); const [m, p] = row.querySelectorAll('.nudge'); const a = m.getBoundingClientRect(), b = p.getBoundingClientRect(); return { id: row.dataset.id, m: [a.left + a.width / 2, a.top + a.height / 2, a.width, a.height], p: [b.left + b.width / 2, b.top + b.height / 2, b.width, b.height], text: row.querySelector('.vrow-value-text').textContent }; });
log('nudges', nudges);
await tap(cdp, nudges.p[0], nudges.p[1]);
await settle(page, 900);
log('after plus:', await vals(), await page.evaluate((id) => document.querySelector(`.vrow[data-id="${id}"] .vrow-value-text`).textContent, nudges.id));
// rapid plus x5
for (let i = 0; i < 5; i++) { await tap(cdp, nudges.p[0], nudges.p[1], 20); await page.waitForTimeout(60); }
await settle(page, 1200);
log('after 5 rapid plus:', await vals(), await page.evaluate((id) => document.querySelector(`.vrow[data-id="${id}"] .vrow-value-text`).textContent, nudges.id), 'visualViewport', await page.evaluate(() => window.visualViewport.scale));
await shot(page, '40-after-nudges');
// timings of a live slider drag (build time)
log('timings', await page.evaluate(() => window.__app.timings));
// while dragging: how often does the label update and model rebuild?
s = await visSlider(0);
const f2 = (Number(s.value) - Number(s.min)) / (Number(s.max) - Number(s.min));
const t0 = Date.now();
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s.x + 12 + (s.w - 24) * f2, y: s.y + s.h / 2, id: 0 }] });
const samples = [];
for (let i = 1; i <= 30; i++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s.x + 12 + (s.w - 24) * f2 + i * 4, y: s.y + s.h / 2, id: 0 }] });
  await page.waitForTimeout(30);
  samples.push(await page.evaluate((id) => [document.querySelector(`.vrow[data-id="${id}"] .vrow-value-text`).textContent, document.querySelector('#app, body').classList.contains('is-building') || !!document.querySelector('.is-building')], nudges.id));
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
log('drag took', Date.now() - t0, 'ms for 30 moves; samples', JSON.stringify(samples.filter((x, i) => i % 5 === 4)));
await settle(page, 1500);
log('final', await vals(), 'timings', await page.evaluate(() => window.__app.timings));
await shot(page, '41-after-live-drag');
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

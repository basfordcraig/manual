import { open, settle, shot, tap, drag, two, cam, OUT } from './lib.mjs';
const { browser, page, errs, cdp } = await open();
const log = (...a) => console.log(...a);
await settle(page);
async function tapEl(sel, text = null, { scroll = true } = {}) {
  const pos = await page.evaluate(({ sel, text, scroll }) => {
    const list = [...document.querySelectorAll(sel)].filter((e) => { if (text !== null && !e.textContent.trim().includes(text)) return false; let p = e; while (p) { if (p.hidden) return false; p = p.parentElement; } return true; });
    const el = list[0];
    if (!el) return null;
    if (scroll) el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, w: r.width, h: r.height, l: r.left, t: r.top, covered: !(top === el || el.contains(top) || (top && top.contains(el))), topIs: top ? top.tagName + '.' + top.className : null };
  }, { sel, text, scroll });
  if (!pos) { log('  !! not found', sel, text); return null; }
  if (pos.covered) log('  !! covered', sel, text, pos.topIs);
  await page.waitForTimeout(80);
  await tap(cdp, pos.x, pos.y);
  await page.waitForTimeout(350);
  return pos;
}
const rect = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
const ui = () => page.evaluate(() => { const u = window.__app.ui; return JSON.stringify({ peel: u.peel, explode: u.explode, section: window.__app.sectionNow(), visible: u.visible, scroll: Math.round(document.querySelector('.sheet-body').scrollTop) }); });
// ---------- Layers
await tapEl('.tab[data-tab="layers"]');
await settle(page, 500);
await shot(page, '90-layers');
let r = await rect('.panel-layers input[aria-label="Peel layers"]');
log('peel slider', r, await ui());
// thumb-scroll the panel starting on the Peel slider (it is the first thing under the title)
await drag(cdp, r.x + r.w * 0.6, r.y + r.h / 2, r.x + r.w * 0.6, r.y - 150, 10, 16);
await settle(page, 900);
log('after a scroll swipe that starts on the Peel slider:', await ui(), await page.evaluate(() => document.querySelector('.panel-layers .slider-out').textContent));
await shot(page, '91-layers-after-swipe-on-peel');
await page.evaluate(() => { window.__app.setPeel(0); document.querySelector('.sheet-body').scrollTop = 0; });
// peel step by step with thumb drag
r = await rect('.panel-layers input[aria-label="Peel layers"]');
const peelMax = await page.evaluate(() => Number(document.querySelector('.panel-layers input[aria-label="Peel layers"]').max));
log('peel max', peelMax, await page.evaluate(() => window.__viewer.peelSteps.map((s) => s.label)));
for (let k = 1; k <= peelMax; k++) {
  const x = r.x + 12 + (r.w - 24) * (k / peelMax);
  await tap(cdp, x, r.y + r.h / 2);
  await settle(page, 500);
  const out = await page.evaluate(() => document.querySelector('.panel-layers .slider-out').textContent);
  log(`peel ${k}:`, out, 'clipped?', await page.evaluate(() => { const o = document.querySelector('.panel-layers .slider-out'); return [o.scrollWidth, o.clientWidth, Math.round(o.getBoundingClientRect().height)]; }));
  if ([1, 3, 5, peelMax].includes(k)) await shot(page, `92-peel-${k}`);
}
await page.evaluate(() => window.__app.setPeel(0));
// pull apart
r = await rect('.panel-layers input[aria-label="Pull the layers apart"]');
await tap(cdp, r.x + r.w * 0.5, r.y + r.h / 2);
await settle(page, 900);
await shot(page, '93-pull-apart-50');
await tap(cdp, r.x + r.w - 6, r.y + r.h / 2);
await settle(page, 900);
log('explode', await ui());
await shot(page, '93-pull-apart-100');
await page.evaluate(() => window.__app.setExplode(0));
// layer rows
log('layer rows', await page.evaluate(() => [...document.querySelectorAll('.layer-row')].slice(0, 30).map((row) => { const n = row.querySelector('.layer-name'); const t = row.querySelector('label, .sw'); const a = n.getBoundingClientRect(); const b = t.getBoundingClientRect(); const txt = row.querySelector('.layer-text'); return `${n.innerText.replace(/\n/g, ' ')} name ${Math.round(a.width)}x${Math.round(a.height)} sw ${Math.round(b.width)}x${Math.round(b.height)} gap ${Math.round(b.left - a.right)}${txt.scrollWidth > txt.clientWidth + 1 ? ' CLIPPED' : ''}`; })));
// switch a layer off with a tap on its switch
const sw = await tapEl('.layer-row:nth-of-type(1) .sw, .layer-row .sw', null);
log('after tapping first switch', await ui());
await page.evaluate(() => { document.querySelector('.sheet-body').scrollTop = 300; });
await page.waitForTimeout(200);
await shot(page, '94-layers-list');
await page.evaluate(() => { document.querySelector('.sheet-body').scrollTop = 900; });
await page.waitForTimeout(200);
await shot(page, '95-layers-list-2');
await page.evaluate(() => window.__app.showAll());
// ---------- Sections
await tapEl('.tab[data-tab="sections"]');
await settle(page, 600);
await shot(page, '96-sections');
log('sections panel', await page.evaluate(() => { const b = document.querySelector('.sheet-body'); return { scrollH: b.scrollHeight, client: b.clientHeight, modes: [...document.querySelectorAll('.mode-btn')].map((m) => { const r = m.getBoundingClientRect(); return [m.innerText.replace(/\n/g, ' / '), Math.round(r.width), Math.round(r.height), Math.round(r.top)]; }) }; }));
// scroll swipe starting on the crosswise slider
await page.evaluate(() => { const i = document.querySelector('input[aria-label="Crosswise cut position"]'); i.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(200);
r = await rect('input[aria-label="Crosswise cut position"]');
log('before swipe on cross slider', await ui());
await drag(cdp, r.x + r.w * 0.6, r.y + r.h / 2, r.x + r.w * 0.6, r.y - 120, 10, 16);
await settle(page, 1500);
log('after a scroll swipe that starts on the crosswise slider:', await ui());
await shot(page, '97-sections-after-swipe');
// each mode by tap
for (const m of ['Lengthwise', 'Crosswise', 'Level', 'Corner cutaway', 'None']) {
  await tapEl('.mode-btn', m);
  await settle(page, 2200);
  log(m, await ui(), JSON.stringify(await cam(page)).slice(0, 160));
  await shot(page, `98-section-${m.split(' ')[0].toLowerCase()}`);
}
// section slider while rotating: hold one finger on the canvas and drag the slider with another
await tapEl('.mode-btn', 'Crosswise');
await settle(page, 2000);
await page.evaluate(() => { const i = document.querySelector('input[aria-label="Crosswise cut position"]'); i.scrollIntoView({ block: 'center' }); });
r = await rect('input[aria-label="Crosswise cut position"]');
const before = JSON.parse(await ui());
const c0 = await cam(page);
const pt = (x, y, id) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(150, 300, 0)] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(170, 300, 0)] });
const sx = r.x + r.w * 0.5;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(170, 300, 0), pt(sx, r.y + r.h / 2, 1)] });
for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(170 + i * 8, 300, 0), pt(sx + i * 8, r.y + r.h / 2, 1)] }); await page.waitForTimeout(30); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await settle(page, 900);
const after = JSON.parse(await ui());
const c1 = await cam(page);
log('slider while rotating: crossZ', before.section.crossZ, '->', after.section.crossZ, 'theta', c0.theta.toFixed(2), '->', c1.theta.toFixed(2));
// key
await page.evaluate(() => { document.querySelector('.key-grid').scrollIntoView({ block: 'start' }); });
await page.waitForTimeout(200);
await shot(page, '99-sections-key');
log('key items', await page.evaluate(() => [...document.querySelectorAll('.key-item')].map((k) => k.innerText)));
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

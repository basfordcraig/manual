import { open, settle, shot, tap, drag, two, cam, OUT } from './lib.mjs';
import fs from 'node:fs';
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
    return { x: cx, y: cy, w: r.width, h: r.height, covered: !(top === el || el.contains(top) || (top && top.contains(el))), topIs: top ? top.tagName + '.' + top.className : null };
  }, { sel, text, scroll });
  if (!pos) { log('  !! not found', sel, text); return null; }
  if (pos.covered) log('  !! covered', sel, text, pos.topIs);
  await page.waitForTimeout(80);
  await tap(cdp, pos.x, pos.y);
  await page.waitForTimeout(350);
  return pos;
}
const flip = () => page.evaluate(() => { const f = document.querySelector('.flip'); const r = f.getBoundingClientRect(); return { hidden: f.hidden, text: f.innerText, rect: [Math.round(r.top), Math.round(r.height)], badge: document.querySelector('.badge').textContent, failing: window.__app.plan.checks.filter((c) => !c.pass).map((c) => c.id) }; });
await tapEl('.tab[data-tab="site"]');
// A. typed value to an extreme
await tapEl('.vrow[data-id="boxFall"] .vrow-value');
await page.evaluate(() => { const [a, b] = document.querySelectorAll('dialog[open] input'); a.value = '8'; b.value = '0'; });
await tapEl('dialog[open] button', 'Set', { scroll: false });
await page.waitForTimeout(200);
log('A typed boxFall 8: 200ms', JSON.stringify(await flip()));
await settle(page, 1200);
log('A typed boxFall 8: later', JSON.stringify(await flip()));
await shot(page, '60-flip-after-typed');
// B. plus button
await tapEl('.vrow[data-id="boxHeight"] .nudge[aria-label*="less"]');
await page.waitForTimeout(250);
log('B minus on boxHeight', JSON.stringify(await flip()));
for (let i = 0; i < 8; i++) { await tapEl('.vrow[data-id="boxHeight"] .nudge[aria-label*="less"]', null, { scroll: false }); }
await settle(page, 1200);
log('B boxHeight to min', JSON.stringify(await flip()), await page.evaluate(() => window.__app.sites.active.values));
await shot(page, '61-flip-after-minus');
// tap the chip
const pos = await tapEl('.flip-chip', null, { scroll: false });
await settle(page, 700);
log('chip size', pos && [pos.w, pos.h]);
log('after chip tap', await page.evaluate(() => { const b = document.querySelector('.sheet-body'); const failRows = [...document.querySelectorAll('.panel-checks .check.is-fail')].map((e) => { const r = e.getBoundingClientRect(); return [e.innerText.slice(0, 50).replace(/\n/g, ' '), Math.round(r.top)]; }); const sb = b.getBoundingClientRect(); return { panel: window.__app.shell.current, scrollTop: b.scrollTop, body: [Math.round(sb.top), Math.round(sb.bottom)], failRows }; }));
await shot(page, '62-checks-after-chip');
// go back to My site: scroll position and chip
await tapEl('.tab[data-tab="site"]');
await settle(page, 500);
log('back to My site', JSON.stringify(await flip()), 'scrollTop', await page.evaluate(() => document.querySelector('.sheet-body').scrollTop));
await shot(page, '63-back-to-site');
// ---- Checks: tap a failed check
await tapEl('.tab[data-tab="checks"]');
await settle(page, 500);
await shot(page, '64-checks-list');
log('checks summary', await page.evaluate(() => document.querySelector('.panel-checks').innerText.slice(0, 600)));
await tapEl('.panel-checks .check.is-fail button, .panel-checks .check.is-fail');
await settle(page, 1800);
await shot(page, '65-failed-check-tapped');
log('failed check tapped', await page.evaluate(() => { const b = document.querySelector('.sheet-body'); const c = document.querySelector('.panel-checks .check.is-fail'); return { scrollTop: b.scrollTop, text: c.innerText }; }));
// ---- Compare
await tapEl('.tab[data-tab="site"]');
await tapEl('.panel-site button', 'Compare');
await settle(page, 600);
await shot(page, '66-compare');
log('compare text:\n' + (await page.evaluate(() => document.querySelector('.page').innerText)));
log('compare page', await page.evaluate(() => { const b = document.querySelector('.page-body'); const p = document.querySelector('.page').getBoundingClientRect(); return { sh: b.scrollHeight, ch: b.clientHeight, sw: b.scrollWidth, cw: b.clientWidth, page: [p.top, p.bottom, p.left, p.right] }; }));
// open the defaults from compare
await tapEl('.page .cmp-card button', 'Open', { scroll: true });
await settle(page, 900);
log('after Open in compare', await page.evaluate(() => ({ active: window.__app.sites.active.name, page: !!document.querySelector('.page'), panel: window.__app.shell.current })));
// ---- Site sheet
await page.selectOption('.panel-site select', { index: 1 });
await settle(page, 600);
await tapEl('.panel-site button', 'Site sheet');
await settle(page, 600);
await shot(page, '67-site-sheet-1');
const sheet = await page.evaluate(() => { const b = document.querySelector('.page-body'); return { sh: b.scrollHeight, ch: b.clientHeight, sw: b.scrollWidth, cw: b.clientWidth }; });
log('site sheet', sheet);
fs.writeFileSync(OUT + 'site-sheet.txt', await page.evaluate(() => document.querySelector('.page').innerText));
for (const [i, y] of [[2, 800], [3, 1700], [4, 2600], [5, 3500], [6, 4400], [7, 5300]]) { await page.evaluate((y) => { document.querySelector('.page-body').scrollTop = y; }, y); await page.waitForTimeout(100); await shot(page, `67-site-sheet-${i}`); }
// tables wider than the screen?
log('wide things in sheet', await page.evaluate(() => [...document.querySelectorAll('.page-body table, .page-body td')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length));
// print
let printCalls = 0;
await page.exposeFunction('__printed', () => { printCalls++; });
await page.evaluate(() => { window.print = () => window.__printed(); });
await tapEl('.page button', 'Print', { scroll: false });
log('print calls', printCalls);
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: OUT + 'site-sheet.pdf', format: 'Letter', printBackground: true }).catch((e) => log('pdf err', e.message));
await page.emulateMedia({ media: 'screen' });
await tapEl('.page .btn-icon[aria-label="Close"]', null, { scroll: false });
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

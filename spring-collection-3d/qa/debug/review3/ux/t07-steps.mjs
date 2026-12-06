import { open, settle, shot, tap, drag, cam, OUT } from './lib.mjs';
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
const info = () => page.evaluate(() => { const a = window.__app; const b = document.querySelector('.sheet-body'); const s = document.querySelector('.sheet'); const card = document.querySelector('.step-card'); const chip = document.querySelector('.stepchip'); const cr = chip.getBoundingClientRect(); return { step: a.stepId, panel: a.shell.current, sheetH: s.hidden ? 0 : Math.round(s.getBoundingClientRect().height), bodyClient: b.clientHeight, bodyScroll: b.scrollHeight, chip: chip.innerText.replace(/\n/g, ' / '), chipClip: chip.scrollWidth > chip.clientWidth + 1 || chip.scrollHeight > chip.clientHeight + 1, chipSize: [Math.round(cr.width), Math.round(cr.height)], stepbar: document.querySelector('.stepbar').hidden ? null : document.querySelector('.stepbar').innerText.replace(/\n/g, ' / ') }; });
await tapEl('.tab[data-tab="steps"]');
await settle(page, 500);
await shot(page, '80-steps-intro');
log('intro', JSON.stringify(await info()));
await tapEl('.panel-steps button', 'Start:');
await settle(page, 1500);
await shot(page, '81-step-1-0');
log('1-0', JSON.stringify(await info()));
log('1-0 text', await page.evaluate(() => document.querySelector('.step-card').innerText));
// Next through every step with a real tap on Next
const rows = [];
for (let i = 0; i < 50; i++) {
  const t0 = Date.now();
  const p = await tapEl('.step-nav .btn-primary', null, { scroll: false });
  await page.waitForFunction(() => !document.querySelector('.is-building'), null, { timeout: 20000 }).catch(() => {});
  const ms = Date.now() - t0;
  await page.waitForTimeout(900);
  const inf = await info();
  const words = await page.evaluate(() => { const c = document.querySelector('.step-card'); const t = c.querySelector('.step-text'); return { name: c.querySelector('.step-name')?.textContent, textLen: t ? t.textContent.length : 0, sentences: t ? t.textContent.split(/(?<=[.!?])\s+/).length : 0, more: !!c.querySelector('details'), hl: [...c.querySelectorAll('.linkchip')].map((x) => x.textContent) }; });
  rows.push({ ...inf, ...words, ms });
  log(JSON.stringify({ step: inf.step, name: words.name, len: words.textLen, scroll: `${inf.bodyScroll}/${inf.bodyClient}`, chip: inf.chip, chipClip: inf.chipClip, hl: words.hl.join(','), ms }));
  if (!inf.step) break;
  if (['2-2', '3-1', '4-4', '4-7', '5-4', '5-10', '6-1', '7-3'].includes(inf.step)) await shot(page, `82-step-${inf.step}`);
}
await shot(page, '83-after-last-next');
log('after last Next', JSON.stringify(await info()));
// go to a middle step via the list
await tapEl('.panel-steps button', 'Start:');
await settle(page, 800);
await tapEl('.step-nav button', 'Step list', { scroll: false });
await settle(page, 400);
await shot(page, '84-step-list');
log('list', await page.evaluate(() => { const b = document.querySelector('.sheet-body'); const fin = document.querySelector('.step-finished').getBoundingClientRect(); return { scrollTop: b.scrollTop, scrollH: b.scrollHeight, client: b.clientHeight, finishedTop: Math.round(fin.top), items: document.querySelectorAll('.step-item').length, itemH: Math.round(document.querySelector('.step-item').getBoundingClientRect().height) }; }));
await tapEl('.step-item', 'Gravel');
await settle(page, 2500);
log('picked from list', JSON.stringify(await info()));
await shot(page, '85-step-4-6-panel');
// close panel -> step bar
await tapEl('.sheet-close', null, { scroll: false });
await settle(page, 1200);
await shot(page, '86-step-4-6-bar');
log('panel closed', JSON.stringify(await info()), await page.evaluate(() => { const sb = document.querySelector('.stepbar').getBoundingClientRect(); return { stepbar: [Math.round(sb.top), Math.round(sb.bottom)], btns: [...document.querySelectorAll('.stepbar button')].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.slice(0, 20), Math.round(r.width), Math.round(r.height)]; }) }; }));
// rotate by touch, then Next on the bar
await drag(cdp, 150, 450, 300, 400);
await settle(page, 600);
const c0 = await cam(page);
await tapEl('.stepbar-next', null, { scroll: false });
await settle(page, 2500);
const c1 = await cam(page);
log('bar Next ->', JSON.stringify(await info()), 'camera reset by step?', c0.theta.toFixed(2), '->', c1.theta.toFixed(2));
await shot(page, '87-step-4-7-bar');
// user switches in a step: Dimensions on, then Next: kept?
await tapEl('.pill-dimensions', null, { scroll: false });
await settle(page, 800);
log('dims on in step', await page.evaluate(() => window.__app.overlaysNow()));
await tapEl('.stepbar-next', null, { scroll: false });
await settle(page, 2000);
log('after Next', await page.evaluate(() => [window.__app.stepId, window.__app.overlaysNow()]));
// how to leave step mode from here with the panel closed?
log('ways out visible', await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); let p = b; while (p) { if (p.hidden) return false; p = p.parentElement; } return r.width > 0 && /finish|exit|leave|done|whole|close/i.test(b.textContent + (b.getAttribute('aria-label') || '')); }).map((b) => b.textContent || b.getAttribute('aria-label'))));
// tap the chip
await tapEl('.stepchip', null, { scroll: false });
await settle(page, 500);
log('chip tapped', JSON.stringify(await info()));
// reload in a step
await page.reload();
await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
await settle(page, 1200);
log('after reload', JSON.stringify(await info()), await page.evaluate(() => window.__app.overlaysNow()));
await shot(page, '88-reload-in-step');
// tap a part while in a step with the Steps panel open: info replaces steps; closing info -> ?
await tap(cdp, 206, 400);
await settle(page, 700);
log('tap part in step', JSON.stringify(await info()), await page.evaluate(() => document.querySelector('.sheet-title').textContent));
await shot(page, '89-info-in-step');
await tapEl('.sheet-close', null, { scroll: false });
await settle(page, 500);
log('after closing the info card', JSON.stringify(await info()));
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

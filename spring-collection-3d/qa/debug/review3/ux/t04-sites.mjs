import { open, settle, shot, tap, drag, two, cam, OUT } from './lib.mjs';
import fs from 'node:fs';
const { browser, page, errs, cdp } = await open();
const log = (...a) => console.log(...a);
await settle(page);
// tap an element (first visible match by css + optional text) with a real touch
async function tapEl(sel, text = null, { scroll = true } = {}) {
  const pos = await page.evaluate(({ sel, text, scroll }) => {
    const list = [...document.querySelectorAll(sel)].filter((e) => { if (text !== null && !e.textContent.trim().includes(text)) return false; let p = e; while (p) { if (p.hidden) return false; p = p.parentElement; } return true; });
    const el = list[0];
    if (!el) return null;
    if (scroll) el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, w: r.width, h: r.height, covered: !(top === el || el.contains(top) || (top && top.contains(el))), topIs: top ? top.tagName + '.' + top.className : null, disabled: !!el.disabled };
  }, { sel, text, scroll });
  if (!pos) { log('  !! not found', sel, text); return null; }
  if (pos.covered) log('  !! covered', sel, text, pos.topIs);
  await page.waitForTimeout(80);
  await tap(cdp, pos.x, pos.y);
  await page.waitForTimeout(350);
  return pos;
}
const state = () => page.evaluate(() => { const a = window.__app; return JSON.stringify({ sites: a.sites.list.map((s) => s.name), active: a.sites.active.name, values: a.sites.active.values, measured: a.sites.active.measured, toast: document.querySelector('.toast.show')?.textContent || null, dlg: document.querySelector('dialog[open] .dlg-title')?.textContent || null, err: document.querySelector('dialog[open] .dlg-error')?.textContent || null }); });
await tapEl('.tab[data-tab="site"]');
log('open', await state());
// ---- New site
await tapEl('.panel-site button', 'New site');
log('new site dialog', await state());
await shot(page, '50-new-site-dialog');
log('dialog geometry', await page.evaluate(() => { const d = document.querySelector('dialog[open]'); const r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, focus: document.activeElement.tagName, fs: getComputedStyle(d.querySelector('input')).fontSize }; }));
// empty name
await tapEl('dialog[open] button', 'Create');
log('empty create', await state(), 'focus after refusal:', await page.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className));
await tapEl('dialog[open] input', null, { scroll: false });
await page.keyboard.type('Upper spring');
await tapEl('dialog[open] button', 'Create');
log('created', await state());
await shot(page, '51-created');
// same name again
await tapEl('.panel-site button', 'New site');
await page.waitForTimeout(100);
await page.keyboard.type('Upper spring');
await tapEl('dialog[open] button', 'Create');
log('created duplicate name', await state());
// rename
await tapEl('.panel-site button', 'Rename');
log('rename dialog', await state());
await page.waitForTimeout(100);
await page.keyboard.type('Lower spring with a long name that goes on');
await page.keyboard.press('Enter');
log('renamed', await state());
// duplicate
await tapEl('.panel-site button', 'Duplicate');
log('duplicate dialog', await state(), await page.evaluate(() => document.querySelector('dialog[open] input')?.value));
await page.keyboard.press('Enter');
log('duplicated', await state());
// delete
await tapEl('.panel-site button', 'Delete');
log('delete dialog', await state());
await shot(page, '52-delete-dialog');
// tap the backdrop: what happens?
await tap(cdp, 206, 60);
await page.waitForTimeout(300);
log('after backdrop tap', await state());
await tapEl('.panel-site button', 'Delete');
await tapEl('dialog[open] button', 'Delete');
log('deleted', await state());
await shot(page, '53-after-delete');
// switch with the select
log('picker options', await page.evaluate(() => [...document.querySelectorAll('.panel-site select option')].map((o) => o.textContent)));
log('picker box', await page.evaluate(() => { const s = document.querySelector('.panel-site select'); const r = s.getBoundingClientRect(); return { w: r.width, h: r.height, sw: s.scrollWidth, text: s.selectedOptions[0].textContent }; }));
await page.selectOption('.panel-site select', { label: await page.evaluate(() => [...document.querySelectorAll('.panel-site select option')][1].textContent) });
await settle(page, 600);
log('switched', await state());
await shot(page, '54-picker-long-name');
// ---- exact entry
await tapEl('.vrow[data-id="depthToTightAtEye"] .vrow-value');
log('value dialog', await state());
await shot(page, '55-value-dialog');
log('value dialog fields', await page.evaluate(() => [[...document.querySelectorAll('dialog[open] input')].map((i) => ({ label: i.getAttribute('aria-label'), value: i.value, inputmode: i.getAttribute('inputmode'), w: Math.round(i.getBoundingClientRect().width), h: Math.round(i.getBoundingClientRect().height), fs: getComputedStyle(i).fontSize })), document.querySelector('dialog[open]').innerText]));
const typeFtIn = async (ft, inch) => {
  await page.evaluate(({ ft, inch }) => { const [a, b] = document.querySelectorAll('dialog[open] input'); a.value = ft; b.value = inch; }, { ft, inch });
  await tapEl('dialog[open] button', 'Set', { scroll: false });
  return state();
};
log('type 4 ft 7 1/2 in ->', await typeFtIn('4', '7 1/2'));
log('value shown', await page.evaluate(() => [document.querySelector('.vrow[data-id="depthToTightAtEye"] .vrow-value-text').textContent, window.__app.sites.active.values.depthToTightAtEye, document.querySelector('.vrow[data-id="depthToTightAtEye"] input[type=range]').value]));
for (const [ft, inch] of [['4', '7.25'], ['4', '7 1/4'], ["4'", '6'], ['4', '6"'], ['4.5', ''], ['', '54'], ['4', '13'], ['20', '0'], ['abc', ''], ['4 ft', '6 in'], ['-4', '0'], ['4,5', '0'], ['4', '7 3/16'], ['4', '7-1/2']]) {
  await tapEl('.vrow[data-id="depthToTightAtEye"] .vrow-value');
  const r = JSON.parse(await typeFtIn(ft, inch));
  const shown = await page.evaluate(() => [document.querySelector('.vrow[data-id="depthToTightAtEye"] .vrow-value-text').textContent, window.__app.sites.active.values.depthToTightAtEye]);
  log(`type [${ft}] ft [${inch}] in -> dlg:${r.dlg ? 'still open' : 'closed'} err:${r.err || ''} shown:${shown}`);
  if (r.dlg) { await shot(page, `56-value-refused-${ft.replace(/\W/g, '_')}-${inch.replace(/\W/g, '_')}`); await tapEl('dialog[open] button', 'Cancel', { scroll: false }); }
}
// after typing a value between steps: plus / minus and slider label
await tapEl('.vrow[data-id="depthToTightAtEye"] .vrow-value');
await typeFtIn('4', '7 1/4');
log('typed 4 ft 7 1/4', await page.evaluate(() => [document.querySelector('.vrow[data-id="depthToTightAtEye"] .vrow-value-text').textContent, window.__app.sites.active.values.depthToTightAtEye]));
await shot(page, '57-typed-value-row');
// info card of tight layer: what does it show for this value?
// percent entry
await tapEl('.vrow[data-id="hillSlope"] .vrow-value');
log('pct dialog', await page.evaluate(() => document.querySelector('dialog[open]').innerText));
await shot(page, '58-pct-dialog');
await page.evaluate(() => { document.querySelector('dialog[open] input').value = '22.5%'; });
await tapEl('dialog[open] button', 'Set', { scroll: false });
log('pct 22.5% ->', await state());
if (JSON.parse(await state()).dlg) { await page.evaluate(() => { document.querySelector('dialog[open] input').value = '22.5'; }); await tapEl('dialog[open] button', 'Set', { scroll: false }); log('pct 22.5 ->', await state(), await page.evaluate(() => document.querySelector('.vrow[data-id="hillSlope"] .vrow-value-text').textContent)); }
// ---- Measured tick
await tapEl('.vrow[data-id="depthToTightAtEye"] label.tick');
log('measured ticked', await state(), await page.evaluate(() => { const r = document.querySelector('.vrow[data-id="depthToTightAtEye"]'); return { text: r.innerText.replace(/\n+/g, ' | '), sliderDisabled: r.querySelector('input[type=range]').disabled, progress: document.querySelector('.progress-text').textContent, picker: document.querySelector('.panel-site select').selectedOptions[0].textContent }; }));
await shot(page, '59-measured-row');
// tap on the disabled slider & plus: any feedback?
const before = await state();
await tapEl('.vrow[data-id="depthToTightAtEye"] input[type=range]');
await tapEl('.vrow[data-id="depthToTightAtEye"] .vrow-value');
log('tap locked slider/value: changed?', before === (await state()) ? 'no change, no message' : await state());
// toggle row (tight is rock)
log('toggle rows', await page.evaluate(() => [...document.querySelectorAll('.vrow-toggle')].map((r) => r.innerText.replace(/\n+/g, ' | '))));
// measured on defaults site: creates site?
// ---- flip chip: push a slider to an extreme
await page.evaluate(() => { const b = document.querySelector('.sheet-body'); b.scrollTop = 0; });
await tapEl('.vrow[data-id="boxFall"] .vrow-value');
await typeFtIn('8', '0');
await settle(page, 900);
log('after boxFall 8 ft', await state(), 'flip:', await page.evaluate(() => { const f = document.querySelector('.flip'); return f.hidden ? null : f.innerText; }), 'badge', await page.evaluate(() => document.querySelector('.badge').textContent));
await shot(page, '60-flip-chip');
log('flip geometry', await page.evaluate(() => { const f = document.querySelector('.flip-chip'); if (!f) return null; const r = f.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top }; }));
// tap chip
await tapEl('.flip-chip', null, { scroll: false });
await settle(page, 600);
log('after chip tap: panel', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-body').scrollTop, [...document.querySelectorAll('.panel-checks .check, .panel-checks li, .panel-checks [class*=check]')].slice(0, 3).map((e) => e.className)]));
await shot(page, '61-checks-after-chip');
// back to My site: is the chip still there?
await tapEl('.tab[data-tab="site"]');
log('back in My site: flip', await page.evaluate(() => { const f = document.querySelector('.flip'); return f.hidden ? null : f.innerText; }));
// ---- compare
await tapEl('.panel-site button', 'Compare');
await settle(page, 600);
await shot(page, '62-compare');
log('compare text', await page.evaluate(() => document.querySelector('.page').innerText.slice(0, 1500)));
log('compare page scroll', await page.evaluate(() => { const b = document.querySelector('.page-body'); return { sh: b.scrollHeight, ch: b.clientHeight, sw: b.scrollWidth, cw: b.clientWidth }; }));
await tapEl('.page .btn-icon[aria-label="Close"]', null, { scroll: false });
// ---- site sheet
await tapEl('.panel-site button', 'Site sheet');
await settle(page, 600);
await shot(page, '63-site-sheet');
log('sheet page scroll', await page.evaluate(() => { const b = document.querySelector('.page-body'); return { sh: b.scrollHeight, ch: b.clientHeight, sw: b.scrollWidth, cw: b.clientWidth }; }));
fs.writeFileSync(OUT + 'site-sheet.txt', await page.evaluate(() => document.querySelector('.page').innerText));
await page.evaluate(() => { const b = document.querySelector('.page-body'); b.scrollTop = 900; });
await shot(page, '64-site-sheet-2');
await page.evaluate(() => { const b = document.querySelector('.page-body'); b.scrollTop = 2400; });
await shot(page, '65-site-sheet-3');
await page.evaluate(() => { const b = document.querySelector('.page-body'); b.scrollTop = 4200; });
await shot(page, '66-site-sheet-4');
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: OUT + 'site-sheet.pdf', format: 'Letter' }).catch((e) => log('pdf err', e.message));
await page.emulateMedia({ media: 'screen' });
await tapEl('.page .btn-icon[aria-label="Close"]', null, { scroll: false });
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

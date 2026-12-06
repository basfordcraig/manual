import { open, settle, diffCount, save, OUT } from './lib.mjs';
const { browser, page, errors } = await open();
const spec = await page.evaluate(() => ({ parts: window.__app.spec.parts.map(p => ({ id: p.id, num: p.num, name: p.name, materialNote: p.materialNote, manualRefs: p.manualRefs, status: p.status })) }));
// 1. Layers panel rows
await page.click('button.tab[data-tab="layers"]');
await settle(page, 400);
const rows = await page.evaluate(() => [...document.querySelectorAll('.layer-row')].map(r => ({ text: r.querySelector('.layer-text').textContent, num: r.querySelector('.layer-num').textContent, hasSwitch: !!r.querySelector('input[type=checkbox]'), aria: r.querySelector('input[type=checkbox]')?.getAttribute('aria-label'), swatch: getComputedStyle(r.querySelector('.swatch')).backgroundImage.slice(0, 40), swLen: getComputedStyle(r.querySelector('.swatch')).backgroundImage.length, swBg: getComputedStyle(r.querySelector('.swatch')).backgroundColor })));
console.log('LAYER ROWS', rows.length);
const swKey = {};
for (const r of rows) { console.log(' ', r.num, r.text, '| switch', r.hasSwitch, '| swatch len', r.swLen); }
const sw = await page.evaluate(() => [...document.querySelectorAll('.layer-row')].map(r => [r.querySelector('.layer-text').textContent, getComputedStyle(r.querySelector('.swatch')).backgroundImage]));
const groups = {};
for (const [n, img] of sw) (groups[img] ||= []).push(n);
console.log('IDENTICAL SWATCH GROUPS:', Object.values(groups).filter(g => g.length > 1));
// 2. Cards
const cards = {};
for (const p of spec.parts) {
  await page.evaluate((id) => window.__app.showInfo(id), p.id);
  await page.waitForTimeout(120);
  const c = await page.evaluate(() => { const el = document.querySelector('.panel-info'); return { title: document.querySelector('.sheet-title').textContent, heads: [...el.querySelectorAll('h3')].map(h => h.textContent), text: el.innerText }; });
  cards[p.id] = c;
  const need = ['Size', 'Status', 'In the manual'];
  const miss = need.filter(n => !c.heads.includes(n));
  console.log('CARD', p.num, p.id, '| title:', c.title, '| heads:', c.heads.join(','), miss.length ? '| MISSING ' + miss : '', '| material:', c.heads.includes('Material'), '| refs:', (p.manualRefs || []).join('; '));
}
import fs from 'node:fs';
fs.writeFileSync(OUT + 'cards.json', JSON.stringify(cards, null, 1));
await page.evaluate(() => window.__app.closePanel());
// 3. switch effect: for each part, focus on it, screenshot on / off
const stage = { x: 0, y: 0, width: 412, height: 915 };
async function shot() { await settle(page, 500); return await page.screenshot({ clip: stage }); }
const res = {};
async function toggleTest(label, ids, setup) {
  for (const id of ids) {
    await setup(id);
    await page.evaluate(() => window.__viewer.highlight(null));
    const a = await shot();
    await page.evaluate((i) => window.__app.setVisible(i, false), id);
    const b = await shot();
    await page.evaluate((i) => window.__app.setVisible(i, true), id);
    const c = await shot();
    const d = diffCount(a, b), back = diffCount(a, c);
    (res[id] ||= {})[label] = d;
    console.log('TOGGLE', label, id, 'changed px:', d, 'restored diff:', back);
    if (d < 30 || ['cut', 'keyTrench', 'eye', 'boxFrostHeight', 'keepClear', 'inlet', 'tempChannel', 'groundwater'].includes(id)) { save(`toggle-${label}-${id}-on.png`, a); save(`toggle-${label}-${id}-off.png`, b); }
  }
}
const ids = spec.parts.map(p => p.id);
// A: finished system, lengthwise cut, focus on the part
await page.evaluate(() => window.__app.setSection({ mode: 'length' }));
await toggleTest('lengthcut', ids, async (id) => { await page.evaluate((i) => { window.__app.focusParts([i]); }, id); await page.waitForTimeout(900); });
// B: finished system, no cut, default 3D, focus on the part
await page.evaluate(() => window.__app.setSection({ mode: 'none' }));
await toggleTest('nocut', ids, async (id) => { await page.evaluate((i) => { window.__app.focusParts([i]); }, id); await page.waitForTimeout(900); });
// C: with Dimensions on, lengthwise cut
await page.evaluate(() => { window.__app.setSection({ mode: 'length' }); window.__app.setOverlay('dimensions', true); });
await toggleTest('lengthcut+dims', ['cut', 'keyTrench', 'eye', 'keepClear', 'boxFrostHeight'], async (id) => { await page.evaluate((i) => { window.__app.focusParts([i]); }, id); await page.waitForTimeout(900); });
await page.evaluate(() => { window.__app.setOverlay('dimensions', false); window.__app.setSection({ mode: 'none' }); });
// D: temp channel at step 2-6 and 3-3; key trench at 4-1; cut at 3-3
for (const [step, id] of [['2-6', 'tempChannel'], ['3-3', 'tempChannel'], ['4-1', 'keyTrench'], ['3-3', 'cut'], ['3-3', 'eye'], ['3-3', 'groundwater']]) {
  await page.evaluate((s) => window.__app.goStep(s), step);
  await settle(page, 1800);
  await toggleTest('step' + step, [id], async () => {});
}
console.log('ERRORS', errors);
fs.writeFileSync(OUT + 'toggle.json', JSON.stringify(res, null, 1));
await browser.close();

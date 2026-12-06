import { launch, open, settle, shot, info } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch(['--enable-precise-memory-info', '--js-flags=--expose-gc']);
const { page, log } = await open(b);
const out = {};
await page.evaluate(() => { const a = window.__app; a.setSection({ mode: 'length' }); a.setOverlay('water', true); a.openPanel('site'); });
await settle(page, 300);
const gc = () => page.evaluate(() => { if (window.gc) { window.gc(); window.gc(); } });
await gc(); out.start = await info(page);
// count rebuilds (viewer.setModel calls) and model events
await page.evaluate(() => {
  const a = window.__app; window.__n = { model: 0, setModel: 0 };
  a.on('model', () => window.__n.model++);
});
// ---- A. real pointer drag on the "Depth to tight layer" slider, 80 moves
const sel = '.vrow[data-id="depthToTightAtEye"] input.range';
await page.locator(sel).scrollIntoViewIfNeeded();
const box = await page.locator(sel).boundingBox();
await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2);
await page.mouse.down();
for (let i = 0; i < 80; i++) { const t = 0.25 + 0.7 * Math.abs(Math.sin(i / 9)); await page.mouse.move(box.x + box.width * t, box.y + box.height / 2); await page.waitForTimeout(12); }
// mid-drag picture
await shot(page, 'b3-mid-drag.png');
const mid = await page.evaluate(() => ({ building: document.getElementById('app').classList.contains('is-building'), val: document.querySelector('.vrow[data-id="depthToTightAtEye"] input.range').value, site: window.__app.site.depthToTightAtEye, modelSite: window.__app.model.layout.site.depthToTightAtEye, n: { ...window.__n } }));
await page.mouse.up();
await settle(page, 400);
const stale = () => page.evaluate(() => {
  const a = window.__app; const v = a.viewer; const m = a.model; const ents = v.three.entries();
  const sameBodies = ents.length === m.bodies.length && ents.every((e) => m.bodies.includes(e.body));
  const sliders = {}; let mism = [];
  for (const d of [...a.spec.site, ...a.spec.dims.filter((x) => x.slider)]) {
    const inp = document.querySelector(`.vrow[data-id="${d.id}"] input.range`); if (!inp) continue;
    const want = a.drawnValue(d); const have = d.slider ? (m.layout.site.design && m.layout.site.design[d.id] !== undefined ? m.layout.site.design[d.id] : d.value) : m.layout.site[d.id];
    if (Math.abs(want - have) > 1e-9) mism.push(d.id + ' drawn ' + want + ' model ' + have);
    if (d.id !== 'eyeToWall' && Math.abs(Number(inp.value) - a.valueOf(d)) > 1e-6) mism.push(d.id + ' slider ' + inp.value + ' value ' + a.valueOf(d));
  }
  const planSame = JSON.stringify(a.plan.layout.site) === JSON.stringify(m.layout.site);
  const txt = document.querySelector('.vrow[data-id="depthToTightAtEye"] .vrow-value-text').textContent;
  return { sameBodies, mism, planSame, txt, errors: m.errors, n: { ...window.__n }, sec: v.state.section.mode, water: v.state.overlays.water, fails: a.plan.checks.filter((c) => !c.pass).map((c) => c.id) };
});
out.afterDragA = { mid, ...(await stale()) };
console.log('A', JSON.stringify(out.afterDragA));
await page.evaluate(() => window.__app.closePanel()); await settle(page); await shot(page, 'b3-after-drag-A.png'); await page.evaluate(() => window.__app.openPanel('site')); await settle(page);
// ---- B. synthetic storm: 300 input events across 6 sliders, 5 ms apart, section slider moved at the same time
out.stormB = await page.evaluate(async () => {
  const a = window.__app; const ids = ['hillSlope', 'cutLength', 'eyeToWall', 'boxDistance', 'boxFall', 'coverDepth'];
  const defs = ids.map((id) => a.spec.site.find((d) => d.id === id));
  const t0 = performance.now(); let longest = 0; let last = t0;
  for (let i = 0; i < 300; i++) {
    const d = defs[i % defs.length]; const inp = document.querySelector(`.vrow[data-id="${d.id}"] input.range`);
    const v = d.min + (d.max - d.min) * (0.5 + 0.5 * Math.sin(i * 0.37 + (i % 6)));
    inp.value = String(v); inp.dispatchEvent(new Event('input', { bubbles: true }));
    if (i % 7 === 0) a.setSection({ mode: ['length', 'cross', 'corner', 'level'][(i / 7) % 4 | 0], crossZ: 2 + (i % 10) });
    if (i % 11 === 0) a.setOverlay('water', i % 22 === 0);
    await new Promise((r) => setTimeout(r, 5));
    const n = performance.now(); longest = Math.max(longest, n - last); last = n;
  }
  for (const d of defs) { const inp = document.querySelector(`.vrow[data-id="${d.id}"] input.range`); inp.dispatchEvent(new Event('change', { bubbles: true })); }
  a.setSection({ mode: 'length' }); a.setOverlay('water', true);
  return { ms: Math.round(performance.now() - t0), longestGapMs: Math.round(longest) };
});
await settle(page, 500);
out.afterStormB = await stale();
console.log('B', JSON.stringify(out.stormB), JSON.stringify(out.afterStormB));
await page.evaluate(() => window.__app.closePanel()); await settle(page); await shot(page, 'b3-after-storm-B.png'); await page.evaluate(() => window.__app.openPanel('site')); await settle(page);
// ---- C. 60 full rebuilds, memory before / after
await gc(); out.before60 = await info(page);
const series = [];
for (let i = 0; i < 60; i++) {
  await page.evaluate((i) => {
    const a = window.__app; const d = a.spec.site.find((x) => x.id === (i % 2 ? 'boxFall' : 'depthToTightAtEye'));
    const inp = document.querySelector(`.vrow[data-id="${d.id}"] input.range`);
    const v = d.min + (d.max - d.min) * ((i * 7) % 20) / 20; inp.value = String(v);
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, i);
  await settle(page, 30);
  if (i % 10 === 9) { await gc(); series.push(await info(page)); }
}
await gc(); out.after60 = await info(page); out.series = series;
out.afterC = await stale();
console.log('before60', JSON.stringify(out.before60)); for (const s of series) console.log('  ', JSON.stringify(s)); console.log('after60 ', JSON.stringify(out.after60));
console.log('C', JSON.stringify(out.afterC));
// ---- D. reset to defaults via the store, compare with the very first numbers
await page.evaluate(() => { const a = window.__app; a.sites.select('defaults'); });
await settle(page, 300);
await page.evaluate(() => { const a = window.__app; const ids = a.sites.list.map((s) => s.id); return ids; }).then((x) => console.log('sites', x));
await gc(); out.end = await info(page);
console.log('start', JSON.stringify(out.start)); console.log('end  ', JSON.stringify(out.end));
out.log = log; console.log('LOG', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
writeFileSync(new URL('./b3-drag.json', import.meta.url), JSON.stringify(out, null, 1));
await b.close();

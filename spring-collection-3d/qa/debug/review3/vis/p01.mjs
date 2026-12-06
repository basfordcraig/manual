import { open } from './lib.mjs';
const { browser, page } = await open();
const out = await page.evaluate(() => window.__app.model.bodies.map(b => [b.id, b.partId, b.material, b.kind, b.capPriority, b.explodeRank, b.overlay?'overlay':'', b.ghost?'ghost':'', b.dark?'dark':'', b.detail||'', b.index.length/3, b.bbox.min.map(v=>+v.toFixed(2)).join(','), b.bbox.max.map(v=>+v.toFixed(2)).join(',')].join(' | ')).join('\n'));
console.log(out);
console.log(await page.evaluate(() => JSON.stringify(Object.keys(window.__app.model.anchors))));
console.log(await page.evaluate(() => JSON.stringify(window.__app.model.dims.map(d => d.id))));
console.log(await page.evaluate(() => JSON.stringify(window.__app.model.markers.map(d => [d.id, d.partId, d.text]))));
console.log(await page.evaluate(() => JSON.stringify(window.__app.spec.steps.map(s => [s.id, s.name, s.view, s.focus, s.overlays]))));
await browser.close();

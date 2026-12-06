import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open({ dsf: 1 });
const steps = await page.evaluate(() => window.__app.spec.steps.map(s => s.id));
let i = 0;
for (const id of steps) {
  await ev(page, (id) => window.__app.goStep(id), id);
  await settle(page, 400);
  const n = String(i++).padStart(2, '0');
  await shot(page, `h-${n}-step-${id}`);
  const c = await page.evaluate(() => { const c = window.__viewer.getCamera(); const v = window.__viewer.three.camera.position; return { d: +c.distance.toFixed(1), y: +v.y.toFixed(1), p: c.preset, dir: c.dir, labels: [...document.querySelectorAll('.scv-label')].filter(e => e.style.display !== 'none').length }; });
  console.log(id, JSON.stringify(c));
}
await ev(page, () => window.__app.goStep(null));
await shot(page, 'h-99-finished');
console.log(errors);
await browser.close();

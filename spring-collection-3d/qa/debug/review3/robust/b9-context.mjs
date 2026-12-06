import { launch, open, settle, shot, info } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch();
const out = {};
const { page, log } = await open(b);
const pic = () => page.evaluate(() => {
  const v = window.__viewer; if (v.state.contextLost) return { lost: true };
  v.renderNow(); const gl = v.three.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(4); const cols = new Map();
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { gl.readPixels((w * i / 24) | 0, (h * j / 24) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const k = (px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3); cols.set(k, (cols.get(k) || 0) + 1); }
  let black = 0; for (const [k, n] of cols) if (k === '0,0,0') black = n;
  return { colours: cols.size, black, glError: gl.getError(), isLost: gl.isContextLost() };
});
const ui = () => page.evaluate(() => { const v = window.__viewer; const msg = [...document.querySelectorAll('.scv-lost, [class*="lost"]')].map((e) => ({ cls: e.className, shown: getComputedStyle(e).display !== 'none', text: e.textContent.trim().slice(0, 160) })); return { lost: v.state.contextLost, msg, section: v.state.section.mode, overlays: Object.entries(v.state.overlays).filter(([k, x]) => x).map(([k]) => k).join(','), entries: v.three.entries().length, geo: v.three.renderer.info.memory.geometries, tex: v.three.renderer.info.memory.textures }; });
const lose = () => page.evaluate(() => { const gl = window.__viewer.three.renderer.getContext(); window.__ext = window.__ext || gl.getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
const restore = () => page.evaluate(() => window.__ext.restoreContext());
const scenarios = [
  ['A-finished', async () => {}],
  ['B-section-water-dims', async () => { await page.evaluate(() => { const a = window.__app; a.setSection({ mode: 'length' }); a.setOverlay('water', true); a.setOverlay('dimensions', true); a.setSeeThrough(true); }); }],
  ['C-step-4-6-panel', async () => { await page.evaluate(() => { const a = window.__app; a.setSeeThrough(false); a.openPanel('steps'); a.goStep('4-6'); }); }],
  ['D-corner-pulled-apart-dark', async () => { await page.evaluate(() => { const a = window.__app; a.goStep(null); a.closePanel(); a.setSection({ mode: 'corner' }); a.setExplode(0.6); a.setTheme('dark'); }); }],
];
for (const [name, prep] of scenarios) {
  await prep(); await settle(page, 500);
  const before = await pic(); await shot(page, `b9-${name}-1-before.png`);
  await lose(); await page.waitForTimeout(400);
  const lostUi = await ui(); await shot(page, `b9-${name}-2-lost.png`);
  // use the app while the context is gone: a slider, a step, a section, a view button, a tap on the canvas
  const during = await page.evaluate(async () => { const a = window.__app; const errs = []; const tryIt = (n, f) => { try { f(); } catch (e) { errs.push(n + ': ' + e.message); } };
    tryIt('setValue', () => a.sites.setValue(a.spec.site.find((d) => d.id === 'boxHeight'), 6.5)); tryIt('setSection', () => a.setSection({ mode: 'cross', crossZ: 4 })); tryIt('setView', () => a.setView('top')); tryIt('overlay', () => a.setOverlay('runoff', true)); tryIt('peel', () => a.setPeel(2)); tryIt('focus', () => a.focusParts(['springBox'])); tryIt('renderNow', () => a.viewer.renderNow()); tryIt('pickAt', () => a.viewer.pickAt(200, 400));
    await new Promise((r) => setTimeout(r, 600)); return errs; });
  await page.mouse.click(200, 420); await page.waitForTimeout(200);
  await restore(); await page.waitForTimeout(300); await settle(page, 600);
  const afterUi = await ui(); const after = await pic(); await shot(page, `b9-${name}-3-restored.png`);
  // put back what "during" changed and compare with the start
  await page.evaluate(() => { const a = window.__app; a.setPeel(0); a.setOverlay('runoff', false); });
  out[name] = { before, lostUi, during, afterUi, after };
  console.log(name, 'before', JSON.stringify(before), '| lost', JSON.stringify(lostUi), '| during errs', JSON.stringify(during), '| restored', JSON.stringify(afterUi), JSON.stringify(after));
}
// lose twice in a row, quickly, and restore while a model build is pending
await page.evaluate(() => { const a = window.__app; a.setTheme('light'); a.setExplode(0); a.setSection({ mode: 'length' }); }); await settle(page, 300);
for (let i = 0; i < 3; i++) { await lose(); await page.waitForTimeout(120); await page.evaluate((i) => { const a = window.__app; a.sites.setValue(a.spec.site.find((d) => d.id === 'boxHeight'), 6 + i * 0.25); }, i); await restore(); await page.waitForTimeout(150); }
await settle(page, 800);
out.rapid = { ui: await ui(), pic: await pic(), info: await info(page), modelOk: await page.evaluate(() => { const a = window.__app; const e = a.viewer.three.entries(); return { same: e.length === a.model.bodies.length && e.every((x) => a.model.bodies.includes(x.body)), boxHeight: a.model.layout.site.boxHeight }; }) };
console.log('rapid', JSON.stringify(out.rapid)); await shot(page, 'b9-rapid-end.png');
// does the picture still answer to input after all that?
await page.evaluate(() => window.__app.setView('reset')); await settle(page, 500); await shot(page, 'b9-final-reset.png');
out.log = log; writeFileSync(new URL('./b9-context.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('LOG', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
await b.close();

import { launch, open, settle, shot, info } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch();
const { page, log } = await open(b);
const cases = [
  ['hillSlope', 8], ['hillSlope', 50], ['slopeBelowBench', 0], ['depthToTightAtEye', 2], ['depthToTightAtEye', 10],
  ['tightSlope', 0], ['tightSlope', 20], ['cutLength', 6], ['cutLength', 25], ['eyeToWall', 4], ['eyeToWall', 20],
  ['boxDistance', 8], ['boxDistance', 40], ['boxFall', 0.5], ['boxFall', 8], ['coverDepth', 3], ['coverDepth', 8], ['boxHeight', 4], ['boxHeight', 8],
  ['swaleDepth', 4], ['swaleWidth', 10], ['benchWidth', 4], ['benchLength', 4], ['benchLength', 30], ['frostDepth', 7],
  ['wingAngle', 30], ['wingAngle', 60], ['cutSideSlope', 0.5], ['cutSideSlope', 2], ['moundSideSlope', 4], ['clayCapThickness', 24], ['wingEmbed', 24], ['membraneTuck', 6], ['overflowBelowInlet', 12],
];
await page.evaluate(() => { window.__app.openPanel('site'); });
await settle(page);
// open the "sizes" details so design sliders exist in the DOM
const res = [];
const setSlider = async (id, v, how = 'change') => page.evaluate(([id, v, how]) => {
  const row = document.querySelector(`.vrow[data-id="${id}"]`); if (!row) return 'no row';
  const input = row.querySelector('input.range'); if (!input) return 'no input';
  input.value = String(v); input.dispatchEvent(new Event('input', { bubbles: true })); if (how === 'change') input.dispatchEvent(new Event('change', { bubbles: true }));
  return 'ok';
}, [id, v, how]);
const defaults = await page.evaluate(() => Object.fromEntries([...window.__app.spec.site, ...window.__app.spec.dims.filter((d) => d.slider)].map((d) => [d.id, d.value])));
await page.evaluate(() => { const a = window.__app; a.setSection({ mode: 'length' }); a.setOverlay('water', true); });
await settle(page);
for (const [id, v] of cases) {
  const r = await setSlider(id, v);
  await settle(page, 250);
  await page.evaluate(() => { const a = window.__app; a.closePanel(); a.viewer.frame('works', { animate: false }); a.viewer.setView('side', { animate: false }); });
  await settle(page, 250);
  const st = await page.evaluate(([id]) => {
    const a = window.__app; const m = a.model; const v = a.viewer;
    const def = [...a.spec.site, ...a.spec.dims].find((d) => d.id === id);
    const fails = a.plan.checks.filter((c) => !c.pass).map((c) => c.id + ':' + c.reasons.join(','));
    const drawn = a.drawnValue(def);
    let nan = 0; for (const e of v.three.entries()) { const p = e.geo.attributes.position.array; for (let i = 0; i < p.length; i += 97) if (!Number.isFinite(p[i])) nan++; }
    return { drawn, errors: m.errors, bodies: m.bodies.length, entries: v.three.entries().length, fails, nan, site: a.sites.active.name, cam: v.getCamera(), sec: v.state.section, sameLayoutSite: m.layout.site === a.site || JSON.stringify(m.layout.site) === JSON.stringify(a.site) };
  }, [id]);
  const file = `b1-${id}-${v}.png`;
  await shot(page, file);
  res.push({ id, v, r, ...st });
  console.log(id, v, r, 'drawn', st.drawn, 'err', st.errors, 'bodies', st.bodies, st.entries, 'nan', st.nan, 'fails', st.fails.join(' '), 'stale?', !st.sameLayoutSite);
  // back to default
  await page.evaluate(() => window.__app.openPanel('site'));
  await setSlider(id, defaults[id]);
  await settle(page, 100);
}
console.log(await info(page));
writeFileSync(new URL('./b1-extremes.json', import.meta.url), JSON.stringify({ res, log }, null, 1));
console.log('LOG', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
await b.close();

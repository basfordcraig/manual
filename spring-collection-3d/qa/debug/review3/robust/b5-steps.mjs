import { launch, open, settle, shot, info } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch(['--enable-precise-memory-info', '--js-flags=--expose-gc']);
const { page, log } = await open(b);
await page.evaluate(() => window.__app.openPanel('steps'));
await settle(page);
const snap = () => page.evaluate(() => {
  const a = window.__app; const v = a.viewer; const m = a.model; const c = v.getCamera(); const r = (x) => Math.round(x * 100) / 100;
  // is the picture drawn? render and read a coarse grid of pixels in the same task
  v.renderNow(); const gl = v.three.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(4); const cols = new Set();
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { gl.readPixels((w * i / 12) | 0, (h * j / 12) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); cols.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3)); }
  const ents = v.three.entries();
  return { step: a.stepId, title: (document.querySelector('.step-name') || {}).textContent, section: v.state.section.mode, overlays: Object.entries(v.state.overlays).filter(([k, x]) => x).map(([k]) => k).join(','), highlight: v.state.highlight.join(','),
    cam: [...c.target.map(r), r(c.distance), r(c.theta), r(c.phi)].join(' '), preset: v.state.preset, dir: v.state.dir, userMoved: v.state.userMoved,
    bodies: m.bodies.map((x) => x.id).join(','), stale: !(ents.length === m.bodies.length && ents.every((e) => m.bodies.includes(e.body))), errors: m.errors.join(';'), colours: cols.size,
    geo: v.three.renderer.info.memory.geometries, tex: v.three.renderer.info.memory.textures, stateMatches: JSON.stringify(m.layout.state) === JSON.stringify({ ...m.layout.state, ...(a.step() ? a.step().state : {}) }),
    labels: [...document.querySelectorAll('.scv-label')].filter((e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.1).map((e) => e.textContent.trim()).sort().join(' | ') };
});
const click = async (name) => { await page.evaluate((name) => { const btn = [...document.querySelectorAll('.step-nav .btn, .panel-steps .btn')].find((x) => x.textContent.trim().startsWith(name)); if (!btn) throw new Error('no button ' + name); btn.click(); }, name); await settle(page, 120); };
const passes = {};
const ids = await page.evaluate(() => window.__app.steps.map((s) => s.id));
await click('Start');
for (const pass of ['F1', 'B1', 'F2', 'B2']) {
  const rows = {};
  if (pass[0] === 'F') { rows[ids[0]] = await snap(); for (let i = 1; i < ids.length; i++) { await click('Next'); rows[ids[i]] = await snap(); if (rows[ids[i]].step !== ids[i]) console.log('WRONG STEP', pass, ids[i], rows[ids[i]].step); } }
  else { rows[ids[ids.length - 1]] = await snap(); for (let i = ids.length - 2; i >= 0; i--) { await click('Back'); rows[ids[i]] = await snap(); if (rows[ids[i]].step !== ids[i]) console.log('WRONG STEP', pass, ids[i], rows[ids[i]].step); } }
  passes[pass] = rows;
  await page.evaluate(() => window.gc && window.gc());
  console.log(pass, JSON.stringify(await info(page)));
}
// compare
const diffs = [];
for (const id of ids) {
  const a = passes.F1[id];
  for (const p of ['B1', 'F2', 'B2']) {
    const q = passes[p][id];
    for (const k of ['title', 'section', 'overlays', 'highlight', 'cam', 'preset', 'dir', 'bodies', 'labels', 'userMoved']) if (a[k] !== q[k]) diffs.push(`${id} ${k}: F1="${a[k]}" ${p}="${q[k]}"`);
  }
  for (const p of ['F1', 'B1', 'F2', 'B2']) { const q = passes[p][id]; if (q.stale || q.errors || q.colours < 4) diffs.push(`${id} ${p}: stale=${q.stale} errors=${q.errors} colours=${q.colours}`); }
}
console.log('DIFFS', diffs.length); for (const d of diffs.slice(0, 80)) console.log(' ', d.slice(0, 500));
for (const id of ids) { const a = passes.F1[id]; console.log(id.padEnd(5), (a.title || '').padEnd(26).slice(0, 26), a.section.padEnd(7), a.preset.padEnd(6), a.dir.padEnd(5), 'ov:' + a.overlays.replace('runoffDitch', 'rD').replace('labels', 'L'), '| hl:' + a.highlight, '| col', a.colours, '| geo', a.geo, a.tex); }
// Next on the last step -> finished system; Back disabled on first
await page.evaluate(() => window.__app.goStep('7-3')); await settle(page);
await click('Finished'); const fin = await snap(); console.log('after last Next:', fin.step, fin.section, fin.overlays, fin.cam);
writeFileSync(new URL('./b5-steps.json', import.meta.url), JSON.stringify({ passes, diffs, log }, null, 1));
console.log('LOG', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
await b.close();

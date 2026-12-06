import { launch, open, settle, shot, info } from './blib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const b = await launch();
const { page, log } = await open(b);
const tool = await (await b.newContext()).newPage();
async function diff(a, bb, outName) {
  const A = readFileSync(a).toString('base64'), B = readFileSync(bb).toString('base64');
  const r = await tool.evaluate(async ([A, B]) => {
    const load = async (s) => { const img = new Image(); img.src = 'data:image/png;base64,' + s; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    const p = await load(A), q = await load(B); let n = 0, sum = 0; const w = p.width, h = p.height; const out = new ImageData(w, h); let minY = h, maxY = 0;
    for (let i = 0; i < p.data.length; i += 4) { const d = Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]); sum += d; const big = d > 60; if (big) { n++; const y = (i / 4 / w) | 0; if (y < minY) minY = y; if (y > maxY) maxY = y; } out.data[i] = big ? 255 : q.data[i] * 0.5 + 127; out.data[i + 1] = big ? 0 : q.data[i + 1] * 0.5 + 127; out.data[i + 2] = big ? 0 : q.data[i + 2] * 0.5 + 127; out.data[i + 3] = 255; }
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(out, 0, 0);
    return { pctDifferent: +(100 * n / (w * h)).toFixed(2), meanAbs: +(sum / (w * h * 3)).toFixed(2), rows: [minY, maxY], png: c.toDataURL('image/png').split(',')[1] };
  }, [A, B]);
  if (outName) writeFileSync(new URL('./' + outName, import.meta.url), Buffer.from(r.png, 'base64'));
  delete r.png; return r;
}
const lose = () => page.evaluate(() => { const gl = window.__viewer.three.renderer.getContext(); window.__ext = window.__ext || gl.getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
const restore = () => page.evaluate(() => window.__ext.restoreContext());
const labelCount = () => page.evaluate(() => ({ labelNodes: document.querySelectorAll('.scv-label').length, dom: document.querySelectorAll('*').length, canvases: document.querySelectorAll('canvas').length }));
const states = [
  ['s1-default-3d', () => {}],
  ['s2-length-dims-frost-seethrough', () => { const a = window.__app; a.setSection({ mode: 'length' }); a.setOverlay('dimensions', true); a.setOverlay('frost', true); a.setSeeThrough(true); }],
  ['s3-corner-pullapart-grid-person', () => { const a = window.__app; a.setSeeThrough(false); a.setOverlay('dimensions', false); a.setOverlay('frost', false); a.setSection({ mode: 'corner' }); a.setExplode(0.5); a.setHelper('grid', true); a.setHelper('person', true); }],
  ['s4-step-5-4-box', () => { const a = window.__app; a.setExplode(0); a.setHelper('grid', false); a.setHelper('person', false); a.goStep('5-5'); }],
  ['s5-dark-level-runoff-site', () => { const a = window.__app; a.goStep(null); a.setTheme('dark'); a.setSection({ mode: 'none' }); a.setZoom('site'); a.setOverlay('runoff', true); }],
];
for (const [name, prep] of states) {
  await page.evaluate(prep); await settle(page, 900);
  // runoff / water animate: freeze by taking two "before" shots and reporting their own difference as the noise floor
  const f1 = await shot(page, `b10-${name}-a.png`); await page.waitForTimeout(250); const f2 = await shot(page, `b10-${name}-a2.png`);
  const noise = await diff(f1, f2);
  const n0 = await labelCount(); const i0 = await info(page);
  await lose(); await page.waitForTimeout(500); await restore(); await page.waitForTimeout(500); await settle(page, 900);
  const f3 = await shot(page, `b10-${name}-b-restored.png`);
  const d = await diff(f1, f3, `b10-${name}-diff.png`);
  const n1 = await labelCount(); const i1 = await info(page);
  console.log(name, 'noise', JSON.stringify(noise), 'after restore', JSON.stringify(d), 'labels', JSON.stringify(n0), '->', JSON.stringify(n1), 'geo/tex', i0.geometries, i0.textures, '->', i1.geometries, i1.textures);
}
const kinds = {}; for (const l of log) { const k = l.replace(/0x[0-9a-f]+/g, '').slice(0, 90); kinds[k] = (kinds[k] || 0) + 1; }
console.log('console messages by kind', kinds);
await b.close();

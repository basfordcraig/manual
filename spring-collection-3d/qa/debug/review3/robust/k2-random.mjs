import { K, spec, siteDefs, designDefs, run } from './klib.mjs';
import { writeFileSync } from 'node:fs';
const part = +process.argv[2], parts = +process.argv[3], N = +(process.argv[4] || 150);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const out = [];
for (let i = 0; i < N; i++) {
  if (i % parts !== part) continue;
  const r = rng(1000 + i);
  const o = {}; const design = {};
  const pick = (min, max, step) => { const u = r(); if (u < 0.2) return min; if (u < 0.4) return max; const n = Math.round((max - min) / step); return +(min + Math.round(r() * n) * step).toFixed(4); };
  const pAll = i < 50 ? 1 : i < 100 ? 0.5 : 0.25;   // first 50: every slider random; then sparser
  for (const d of siteDefs) {
    if (r() > pAll) continue;
    if (d.type === 'toggle' || typeof d.value === 'boolean') { o[d.id] = r() < 0.5; continue; }
    o[d.id] = pick(d.min, d.max, d.step);
  }
  for (const d of designDefs) { if (r() > pAll) continue; design[d.id] = pick(d.slider.min, d.slider.max, d.slider.step); }
  if (Object.keys(design).length) o.design = design;
  const res = run(o); res.i = i; delete res.model; out.push(res);
}
writeFileSync(new URL(`./k2-random-${part}.json`, import.meta.url), JSON.stringify(out));
console.log('done', part, out.length);

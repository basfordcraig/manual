// for each slider alone (others at default): at which values do which checks fail
import { K, spec, siteDefs, designDefs } from './klib.mjs';
import { writeFileSync } from 'node:fs';
const lines = [];
const evalAt = (o) => { const site = K.resolveSite(spec, o); const L = K.buildLayout(spec, site, K.FINAL_STATE); const c = K.evaluateChecks(spec, site, L); return { fails: c.filter((x) => !x.pass).map((x) => x.id + ':' + x.reasons.join('+')).join(' '), water: L.box.waterDepth, notes: K.buildNotes(L).filter((n) => n.active && ['pipeAboveGround', 'tightAboveOutlet'].includes(n.id)).map((n) => n.id).join(',') }; };
const all = [...siteDefs.filter((d) => typeof d.value === 'number').map((d) => ({ d, min: d.min, max: d.max, step: d.step, design: false })), ...designDefs.map((d) => ({ d, min: d.slider.min, max: d.slider.max, step: d.slider.step, design: true }))];
for (const { d, min, max, step, design } of all) {
  const n = Math.round((max - min) / step); let prev = null; const segs = []; let nFail = 0;
  for (let i = 0; i <= n; i++) {
    const v = +(min + i * step).toFixed(4); const r = evalAt(design ? { design: { [d.id]: v } } : { [d.id]: v });
    const key = (r.fails || 'pass') + (r.notes ? ' [' + r.notes + ']' : ''); if (r.fails) nFail++;
    if (key !== prev) { segs.push([v, key]); prev = key; }
  }
  lines.push(`${d.id} (default ${d.value} ${d.unit}, slider ${min}..${max}, ${nFail}/${n + 1} positions fail):\n` + segs.map(([v, k]) => `     from ${v}: ${k}`).join('\n'));
}
writeFileSync(new URL('./k5-intervals.txt', import.meta.url), lines.join('\n'));
console.log(lines.join('\n'));

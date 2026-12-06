import { K, spec, siteDefs, designDefs, run, summary } from './klib.mjs';
import { writeFileSync } from 'node:fs';
const out = []; const lines = [];
const base = run({}); const baseIds = new Set(base.bodyIds);
lines.push('DEFAULT ' + summary(base) + ' ' + JSON.stringify(base.key));
const cfgs = [];
for (const d of siteDefs) {
  if (d.type === 'toggle' || typeof d.value === 'boolean') { cfgs.push({ [d.id]: !d.value }); continue; }
  cfgs.push({ [d.id]: d.min }); cfgs.push({ [d.id]: d.max });
}
for (const d of designDefs) { cfgs.push({ design: { [d.id]: d.slider.min } }); cfgs.push({ design: { [d.id]: d.slider.max } }); }
for (const c of cfgs) {
  const r = run(c);
  const miss = [...baseIds].filter((i) => !(r.bodyIds || []).includes(i));
  const extra = (r.bodyIds || []).filter((i) => !baseIds.has(i));
  lines.push(summary(r) + (miss.length ? ' MISSING ' + miss : '') + (extra.length ? ' EXTRA ' + extra : '') + ' ' + r.ms + 'ms ' + JSON.stringify(r.key));
  delete r.model; out.push(r);
}
writeFileSync(new URL('./k1-extremes.json', import.meta.url), JSON.stringify(out));
writeFileSync(new URL('./k1-extremes.txt', import.meta.url), lines.join('\n'));
console.log(lines.join('\n'));

// every build step state + the two demos, at defaults and at each slider extreme (flows on)
import { K, spec, siteDefs, designDefs, run, summary } from './klib.mjs';
import { writeFileSync } from 'node:fs';
const part = +process.argv[2], parts = +process.argv[3];
const cfgs = [{}];
for (const d of siteDefs) { if (d.type === 'toggle' || typeof d.value === 'boolean') continue; cfgs.push({ [d.id]: d.min }); cfgs.push({ [d.id]: d.max }); }
for (const d of designDefs) { cfgs.push({ design: { [d.id]: d.slider.min } }); cfgs.push({ design: { [d.id]: d.slider.max } }); }
const states = spec.steps.map((s) => [s.id, s.state]);
states.push(['demo-ditchWrong', { ...K.FINAL_STATE, demo: 'ditchWrong' }], ['demo-pipeBlocked', { ...K.FINAL_STATE, demo: 'pipeBlocked', pipeOpen: false }], ['empty', K.EMPTY_STATE]);
const out = []; let n = 0, k = 0;
for (let ci = 0; ci < cfgs.length; ci++) {
  for (let si = 0; si < states.length; si++) {
    if (ci > 0 && !['2-3','2-6','3-2','3-3','4-1','4-3','4-5','4-6','4-8','4-9','4-10','4-11','5-1','5-4','5-8','6-1','demo-ditchWrong','demo-pipeBlocked','empty'].includes(states[si][0])) continue;
    if ((k++) % parts !== part) continue;
    const r = run(cfgs[ci], states[si][1]); n++;
    const bad = r.threw || r.errors.length || r.nan.length || r.empty.length || r.nonManifold.length;
    out.push({ cfg: cfgs[ci], step: states[si][0], bad: !!bad, threw: r.threw, errors: r.errors, nan: r.nan.slice(0, 5), empty: r.empty, nonManifold: r.nonManifold, fails: r.fails, ms: r.ms, flowsG: r.key.flowsG, dims: r.key.dims });
  }
}
writeFileSync(new URL(`./k3-states-${part}.json`, import.meta.url), JSON.stringify(out));
console.log('done', part, n, 'bad', out.filter((o) => o.bad).length);

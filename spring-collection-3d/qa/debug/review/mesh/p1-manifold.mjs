// Probe 1: manifold check of every body in the final state and in every build step; counts; timing.
import { spec, K, build, manifold, doubledFaces, defaultSite } from './meshlib.mjs';

const site = defaultSite();
const report = (label, model, verbose) => {
  let bad = 0;
  let total = 0;
  if (model.errors && model.errors.length) console.log(`  [${label}] errors:`, model.errors);
  for (const b of model.bodies) {
    const m = manifold(b);
    const d = doubledFaces(b);
    total += m.nT;
    const problem = m.open || m.nonManifold || m.misoriented || m.degenerate || !(m.volume > 0);
    if (problem) bad++;
    if (verbose || problem || d.dup) {
      console.log(
        `  ${problem ? 'BAD ' : 'ok  '} ${b.id.padEnd(16)} ${b.kind.padEnd(5)} tris ${String(m.nT).padStart(6)} verts ${String(m.nV).padStart(6)} open ${m.open} nonMan ${m.nonManifold} misor ${m.misoriented} degIdx ${m.degenerate} zeroA ${m.zeroArea} tinyA ${m.tinyArea} vol ${m.volume.toFixed(3)} dupFaces ${d.dup} (${d.dupArea.toFixed(4)} sq ft) cap ${b.capPriority} rank ${b.explodeRank} flag ${b.stateFlag}`,
      );
    }
  }
  return { bad, total };
};

console.log('=== FINAL state, defaults ===');
const m0 = build();
const r0 = report('final', m0, true);
console.log('total triangles', r0.total, 'stats', JSON.stringify(m0.stats));

console.log('\n=== every build step ===');
for (const s of spec.steps) {
  const m = build(s.state);
  const r = report(s.id, m, false);
  console.log(`${s.id.padEnd(5)} bodies ${String(m.bodies.length).padStart(3)} tris ${String(r.total).padStart(7)} bad ${r.bad} ms ${m.stats.ms.toFixed(0)}  plan ${m.stats.plan ? m.stats.plan.triangles : '-'}`);
}

console.log('\n=== demos ===');
for (const demo of ['ditchWrong', 'pipeBlocked']) {
  const m = build({ ...K.FINAL_STATE, demo });
  const r = report(demo, m, false);
  console.log(`${demo} bodies ${m.bodies.length} tris ${r.total} bad ${r.bad}`);
}

console.log('\n=== timing (median of 10, final state, defaults) ===');
for (const opts of [{}, { flows: false }, { runoff: false }]) {
  const ts = [];
  for (let i = 0; i < 11; i++) {
    const t0 = performance.now();
    build(K.FINAL_STATE, site, opts);
    ts.push(performance.now() - t0);
  }
  ts.shift();
  ts.sort((a, b) => a - b);
  console.log(JSON.stringify(opts), 'median', ((ts[4] + ts[5]) / 2).toFixed(1), 'min', ts[0].toFixed(1), 'max', ts[9].toFixed(1));
}

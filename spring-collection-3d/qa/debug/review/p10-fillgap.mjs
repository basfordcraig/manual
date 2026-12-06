import { spec, buildLayout, buildModel, FINAL_STATE } from './lib.mjs';
const f = (v) => +(+v).toFixed(3);
const L0 = buildLayout(spec, {}, FINAL_STATE);
console.log('extents.site', JSON.stringify(L0.extents.site), 'extents.works', JSON.stringify(L0.extents.works));
const M = buildModel(spec, {}, FINAL_STATE, { runoff: false });
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const b of M.bodies) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], b.bbox.min[k]); mx[k] = Math.max(mx[k], b.bbox.max[k]); }
console.log('actual bbox of all bodies', mn.map(f), mx.map(f));
let wmn = [1e9, 1e9, 1e9], wmx = [-1e9, -1e9, -1e9]; for (const b of M.bodies) if (['wall','gravel','membrane1','clayCap','collector','solidPipe','boxShell','lid','membrane2','vent'].includes(b.id)) for (let k = 0; k < 3; k++) { wmn[k] = Math.min(wmn[k], b.bbox.min[k]); wmx[k] = Math.max(wmx[k], b.bbox.max[k]); }
console.log('bbox of works bodies (wall..box, lid, vent)', wmn.map(f), wmx.map(f));
for (const id of ['4-10', '4-11', '5-1', '5-8', '5-9']) {
  const s = spec.steps.find((x) => x.id === id).state; const L = buildLayout(spec, {}, s); const st = {}, sf = {};
  let worst = 0, at = null, cells = 0, bb = [1e9, -1e9, 1e9, -1e9];
  for (let z = -16; z <= 24; z += 0.1) for (let x = -14; x <= 14; x += 0.1) {
    // skip the open temporary channel itself (its corridor) and the box pit
    if (L.channel) { const c = L.channel.surf(x, z); if (c < L.ground.O(x, z) + 0.6) continue; }
    if (L0.box.inOuter(x, z)) continue;
    const a = L.stackAt(x, z, st).top; const b = Math.max(L0.ground.FmFinal(x, z), 0) === 0 ? L0.ground.FmFinal(x, z) : L0.ground.FmFinal(x, z);
    const target = (s.fillTop ? L0.ground.FmFinal(x, z) : L0.ground.FmFinal(x, z) - L0.D.secondMembraneDepth);
    const d = target - a; if (d > 0.05) { cells++; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], z), Math.max(bb[3], z)]; if (d > worst) { worst = d; at = [f(x), f(z), f(a), f(target), f(L.ground.O(x, z))]; } }
  }
  console.log(id, 'channel', s.channel, 'fillTop', s.fillTop, '| cells where the surface is >0.05 ft below the finished design (outside channel corridor):', cells, 'area ft2', f(cells * 0.01), 'bbox', bb.map(f), 'worst', f(worst), 'at[x,z,stateTop,designTop,O]', at);
}

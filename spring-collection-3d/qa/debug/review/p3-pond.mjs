import { spec, buildLayout, FINAL_STATE, depressions } from './lib.mjs';
const L = buildLayout(spec, {}, FINAL_STATE);
const g = L.ground; const st = {};
const f = (v) => +v.toFixed(4);
function report(name, surf, x0, x1, z0, z1, h) {
  const d = depressions(surf, x0, x1, z0, z1, h);
  let bx0=1e9,bx1=-1e9,bz0=1e9,bz1=-1e9; for (const p of d.pits){bx0=Math.min(bx0,p[0]);bx1=Math.max(bx1,p[0]);bz0=Math.min(bz0,p[1]);bz1=Math.max(bz1,p[1]);}
  console.log(name, 'h', h, 'maxDepth', f(d.maxD), 'at(x,z,ground,spill)', d.at && d.at.map(f), 'area>0.02ft', f(d.area), 'bbox', [bx0,bx1,bz0,bz1].map(f));
}
report('mound uphill end (F)', g.F, -8, 8, -16, -6, 0.05);
report('mound uphill end (FnoDitch)', g.FnoDitch, -8, 8, -16, -6, 0.05);
report('mound uphill end (O)', g.O, -8, 8, -16, -6, 0.05);
report('right arm end (F)', g.F, 28, 40, 33, 45, 0.05);
report('left arm end (F)', g.F, -40, -28, 33, 45, 0.05);
report('pad corner right (F)', g.F, 1, 9, 18, 30, 0.05);
report('pad corner (O)', g.O, 1, 9, 18, 30, 0.05);
report('whole ditch right arm (F)', g.F, 0, 40, -56, 34, 0.1);
// profile along centre line near the tie-in
console.log('centre-line profile z, O, F:');
for (let z = -13; z <= -6; z += 0.5) console.log('  ', z, f(g.O(0, z)), f(g.F(0, z)));
console.log('cross profile at z=-11.5: x, O, F');
for (let x = 0; x <= 7; x += 0.5) console.log('  ', x, f(g.O(x, -11.5)), f(g.F(x, -11.5)));
// T > N outside box
let cnt = 0, w = [0]; const where = {};
for (let z = -70; z <= 60; z += 0.2) for (let x = -45; x <= 45; x += 0.2) {
  const N = g.N(x, z), T = g.T(x, z);
  if (T - N > 1e-6 && !L.box.inOuter(x, z)) { cnt++; if (T - N > w[0]) w = [T - N, x, z]; const key = (z > L.zBox1 ? 'belowBox' : 'aboveBox') + (Math.abs(Math.abs(x) - 34) < 3 ? ':ditch' : ':other'); where[key] = (where[key] || 0) + 1; }
}
console.log('T>N outside box', cnt, w.map(f), where);

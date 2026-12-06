import { spec, buildLayout, FINAL_STATE, depressions, clusters } from './lib.mjs';
const L = buildLayout(spec, {}, FINAL_STATE);
const g = L.ground; const st = {};
const f = (v) => +v.toFixed(4);
let worst = { NF: [-1e9], TN: [-1e9], grav: 0, cover: [1e9], above: [-1e9] };
let nanCount = 0;
const keys = ['base','tTop','nLo','nHi','gLo','gHi','m1Lo','m1Hi','cLo','cHi','flLo','flHi','m2Lo','m2Hi','ftLo','ftHi','pLo','pHi','bLo','bHi','top','nat'];
let gravelDown = 0, gravelArea = 0, minCover = [1e9];
let order = {};
for (let z = -70; z <= 60; z += 0.2) for (let x = -45; x <= 45; x += 0.2) {
  L.stackAt(x, z, st);
  for (const k of keys) if (!Number.isFinite(st[k])) nanCount++;
  const N = st.nat, F = st.top, T = g.T(x, z);
  if (N - F > worst.NF[0]) worst.NF = [N - F, x, z];
  if (T - N > worst.TN[0]) worst.TN = [T - N, x, z, L.box.inOuter(x, z)];
  if (T - N > 1e-6 && !L.box.inOuter(x,z)) { order.TN_outside_box = (order.TN_outside_box||0)+1; }
  for (const [lo, hi] of [['base','tTop'],['nLo','nHi'],['gLo','gHi'],['m1Lo','m1Hi'],['cLo','cHi'],['flLo','flHi'],['m2Lo','m2Hi'],['ftLo','ftHi'],['pLo','pHi'],['bLo','bHi']]) {
    if (st[lo] - st[hi] > 1e-9) order[lo+'>'+hi] = (order[lo+'>'+hi]||0)+1;
    if (st[hi] > st[lo] + 1e-9 && st[hi] - F > 1e-6 && !L.box.inOuter(x,z)) { order[hi+'>top'] = (order[hi+'>top']||0)+1; if (st[hi]-F > worst.above[0]) worst.above=[st[hi]-F,hi,x,z]; }
  }
  if (st.gHi > st.gLo + 1e-9) {
    gravelArea++;
    const uphill = z + Math.abs(x) * 1 < L.zW; // 45 deg
    if (!uphill || L.wall.inWall(x, z)) gravelDown++;
    const c = F - L.gT; if (c < minCover[0]) minCover = [c, x, z];
    const cO = g.O(x,z) - L.gT; if (!order.minOoverGravel || cO < order.minOoverGravel[0]) order.minOoverGravel = [f(cO), f(x), f(z)];
  }
}
console.log('NaN', nanCount, 'max N-F', worst.NF.map(f), 'max T-N', worst.TN, 'gravel cells', gravelArea, 'gravel not uphill of wall', gravelDown, 'min cover over gravel', minCover.map(f));
console.log('order issues', order, 'worst above', worst.above);
// collector gravel envelope
const gap = L.D.gravelAroundPipe, dia = L.D.pipeDiameter, r = dia/2;
let env = { below: 1e9, above: 1e9, side: 1e9, bad: 0 };
for (let z = L.zCap; z <= L.zW; z += 0.05) {
  const inv = L.collector.invertAt(z);
  L.stackAt(0, z, st);
  env.below = Math.min(env.below, inv - st.gLo); env.above = Math.min(env.above, st.gHi - inv - dia);
  // ring: every point within gap of the pipe surface must be in gravel
  for (let a = 0; a < 360; a += 15) { const R = r + gap - 1e-6; const px = R*Math.cos(a*Math.PI/180), py = inv + r + R*Math.sin(a*Math.PI/180); L.stackAt(px, z, st); if (!(st.gLo <= py + 1e-6 && st.gHi >= py - 1e-6)) { env.bad++; if (!env.first) env.first = [f(z), a, f(px), f(py), f(st.gLo), f(st.gHi), L.wall.inWall(px,z)]; env.lastBadZ = f(z);} }
}
// beyond the capped end
L.stackAt(0, L.zCap - gap + 1e-3, st); env.endGravel = [f(st.gLo), f(st.gHi), f(L.collector.invertAt(L.zCap))];
console.log('collector env', env);
// depressions on final F, with and without ditch
for (const [name, surf] of [['F', g.F], ['FnoDitch', g.FnoDitch], ['O', g.O]]) {
  const d = depressions(surf, -45, 45, -70, 60, 0.25);
  console.log(name, 'max depression', f(d.maxD), d.at && d.at.map(f), 'cells>0.02', d.cells, 'area', d.area);
  for (const c of clusters(d.pits)) console.log('   cluster', f(c.x0), f(c.x1), f(c.z0), f(c.z1), 'maxD', f(c.maxD), 'at', c.at.map(f), 'n', c.n);
}

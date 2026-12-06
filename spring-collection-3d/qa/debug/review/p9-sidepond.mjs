import { spec, buildLayout, FINAL_STATE, depressions } from './lib.mjs';
const f = (v) => +(+v).toFixed(4);
const s411 = spec.steps.find((s) => s.id === '4-11').state;
for (const [name, state] of [['4-11', s411], ['final', FINAL_STATE]]) {
  const L = buildLayout(spec, {}, state); const g = L.ground;
  for (const [x0, x1, z0, z1] of [[-10, -3, -9, 0], [3, 10, -9, 0], [-12, 12, -14, -9], [-9, 9, 0, 12], [-9, 9, 12, 23]]) {
    const d = depressions(g.F, x0, x1, z0, z1, 0.05);
    console.log(name, 'window', [x0, x1, z0, z1], 'maxDepth', f(d.maxD), d.at && d.at.map(f), 'area', f(d.area));
  }
  const st = {}; L.stackAt(-6.7, -5, st); console.log('  stack at (-6.7,-5):', JSON.stringify(Object.fromEntries(Object.entries(st).map(([k, v]) => [k, f(v)]))), 'mound', f(L.mound.at(-6.7, -5, g.O(-6.7, -5))));
  console.log('  profile across x at z=-5 (x, O, F):', [-9, -8, -7.5, -7, -6.7, -6.5, -6, -5.5, -5, -4.6].map((x) => [x, f(g.O(x, -5)), f(g.F(x, -5))].join('/')).join('  '));
  console.log('  gutter line profile F(x*,z) min across x in [-10,-4.6] for z:', [-10, -8, -6, -5, -4, -2, 0, 2, 4].map((z) => { let m = 1e9, mx = 0; for (let x = -10; x <= -4.6; x += 0.02) { const v = g.F(x, z); if (v < m) { m = v; mx = x; } } return z + ':' + f(m) + '@' + f(mx); }).join('  '));
}

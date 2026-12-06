import { spec, buildLayout, buildModel, evaluateChecks, FINAL_STATE, EMPTY_STATE } from './lib.mjs';
const f = (v) => +(+v).toFixed(4);
const L = buildLayout(spec, {}, FINAL_STATE); const g = L.ground; const st = {};
// (1) membrane covers gravel top and wall top on a fine grid; clay over membrane; second membrane depth
let unc = 0, wallUnc = 0, m2min = 1e9, m2max = -1e9, m2missing = 0, m1cells = 0, clayOverM1 = 0, m1NoClay = 0;
for (let z = -6; z <= 10; z += 0.05) for (let x = -8; x <= 8; x += 0.05) {
  L.stackAt(x, z, st);
  const hasM1 = st.m1Hi > st.m1Lo + 1e-9;
  if (st.gHi > st.gLo + 1e-9 && !hasM1) unc++;
  if (L.wall.inWall(x, z) && !hasM1) wallUnc++;
  if (hasM1) { m1cells++; if (st.cHi > st.cLo + 1e-9) clayOverM1++; else if (st.nat < L.gT + L.membraneThickness - 1e-6) m1NoClay++; if (st.m2Hi > st.m2Lo + 1e-9) { const d = st.top - st.m2Hi; m2min = Math.min(m2min, d); m2max = Math.max(m2max, d); } else m2missing++; }
}
console.log('gravel cells without membrane', unc, 'wall cells without membrane', wallUnc, '| m1 cells', m1cells, 'with clay above', clayOverM1, 'm1 exposed without clay and not under native', m1NoClay, '| second membrane depth below surface min/max', f(m2min), f(m2max), 'm1 cells with no second membrane', m2missing);
// (6) supply line cover, dense
let minC = 1e9, at = 0; const P = L.supplyLine.points; for (let i = 0; i < P.length - 1; i++) for (let t = 0; t <= 1; t += 0.02) { const z = P[i][2] + t * (P[i + 1][2] - P[i][2]); const y = P[i][1] + t * (P[i + 1][1] - P[i][1]) - L.supplyLine.radius; const c = g.F(0, z) - y; if (c < minC) { minC = c; at = z; } }
let hump = 0; for (let i = 1; i < P.length; i++) if (P[i][1] > P[i - 1][1] - 1e-9) hump++;
console.log('supply line: reported minCover', f(L.supplyLine.minCover), 'dense-sampled min cover (to invert)', f(minC), 'at z', f(at), 'non-falling segments', hump, 'n', P.length, 'end', P[P.length - 1].map(f));
// drain valve depth
const va = L.drain.valveAt; console.log('drain valve centre', va.map(f), 'finished ground above it', f(g.F(va[0], va[2])), 'depth', f(g.F(va[0], va[2]) - va[1]));
// overflow & drain: buried until daylight? level lead?
for (const [nm, p] of [['overflow', L.overflow], ['drain', L.drain]]) { const a = p.points[1], e = p.points[2]; let firstOut = null; for (let t = 0; t <= 1.0001; t += 0.005) { const x = a[0] + t * (e[0] - a[0]), y = a[1] + t * (e[1] - a[1]), z = a[2] + t * (e[2] - a[2]); if (y - p.radius > g.F(x, z) && firstOut === null) firstOut = t; } const len = Math.hypot(e[0] - a[0], e[2] - a[2]); console.log(nm, 'pts', JSON.stringify(p.points.map((q) => q.map(f))), 'run', f(len), 'invert above ground from t=', firstOut, '=> exposed length', f((1 - firstOut) * len), 'end invert above ground', f(e[1] - p.radius - g.F(e[0], e[2]))); }
// never-fail probes
for (const [label, site, state] of [['design keyDepth 100 in', { design: { keyDepth: 100 } }, FINAL_STATE], ['design wallThickness 2', { design: { wallThickness: 2 } }, FINAL_STATE], ['design overflowBelowInlet 0', { design: { overflowBelowInlet: 0 } }, FINAL_STATE], ['design wingAngle 120', { design: { wingAngle: 120 } }, FINAL_STATE], ['design coverMin?', { coverDepth: 3 }, FINAL_STATE], ['design clayCap 0', { design: { clayCapThickness: 0 } }, FINAL_STATE], ['design ditchDepth 0', { design: { ditchDepth: 0 } }, FINAL_STATE], ['design pipeFallMin 0', { design: { pipeFallMin: 0 } }, FINAL_STATE], ['design boxInside 2x2', { design: { boxInsideLength: 2, boxInsideWidth: 2 } }, FINAL_STATE], ['boxHeight 4', { boxHeight: 4 }, FINAL_STATE]]) {
  const LL = buildLayout(spec, site, state); const c = evaluateChecks(spec, site, LL); console.log(label, '-> failing:', c.filter((x) => !x.pass).map((x) => x.id + ':' + x.reasons.join('/')).join(' ') || 'none', '| tightThickness', f(LL.tightThickness), 'key', f(LL.D.keyDepth));
}
// determinism
const a = buildModel(spec, {}, FINAL_STATE), b2 = buildModel(spec, {}, FINAL_STATE); let same = a.bodies.length === b2.bodies.length; for (let i = 0; same && i < a.bodies.length; i++) { const p = a.bodies[i].positions, q = b2.bodies[i].positions; if (p.length !== q.length) same = false; else for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) { same = false; break; } }
console.log('deterministic', same, 'triangles', a.stats.triangles, 'ms', f(a.stats.ms), 'errors', a.errors);

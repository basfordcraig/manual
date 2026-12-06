import { spec, K, build, stateOf, defaultSite } from './meshlib.mjs';
const site = defaultSite();
const L = K.buildLayout(spec, site, K.FINAL_STATE);
const cs = K.evaluateChecks(spec, site, L);
for (const c of cs) console.log(c.id, c.pass ? 'PASS' : 'FAIL', JSON.stringify(c.reasons || []), JSON.stringify(c.values).slice(0, 420));
// stuck traces
const m = build();
for (const key of ['runoffNoDitch']) {
  for (const [ti, fl] of m.flows[key].entries()) {
    const p = fl.points, n = p.length / 3; if (n < 300) continue;
    const ex = p[3 * n - 3], ez = p[3 * n - 1];
    let near = 0, len = 0, lenNear = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(p[3 * i] - ex, p[3 * i + 2] - ez);
      if (d < 1.5) near++;
      if (i) { const s = Math.hypot(p[3 * i] - p[3 * i - 3], p[3 * i + 2] - p[3 * i - 1]); len += s; if (d < 1.5) lenNear += s; }
    }
    console.log(`${key} trace ${ti}: ${n} points, path ${len.toFixed(0)} ft; ${near} points (${lenNear.toFixed(0)} ft of path) within 1.5 ft of the end point [${ex.toFixed(1)}, ${ez.toFixed(1)}]`);
  }
}

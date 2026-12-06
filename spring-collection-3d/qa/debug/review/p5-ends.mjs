import { spec, buildLayout, FINAL_STATE } from './lib.mjs';
const L = buildLayout(spec, {}, FINAL_STATE); const g = L.ground; const f = (v) => +v.toFixed(3);
// F profile along the right arm's last 6 ft and 4 ft beyond its end (x = 34)
const e = L.ditch.arms[0].end; console.log('arm end', e.map(f), 'O at end', f(g.O(e[0], e[2])));
for (let dz = -4; dz <= 3; dz += 0.5) console.log('  z', f(e[2] + dz), 'F', f(g.F(34, e[2] + dz)), 'O', f(g.O(34, e[2] + dz)), 'F-O', f(g.F(34, e[2] + dz) - g.O(34, e[2] + dz)));
// lowest rim around the end pocket: min over a ring of max along rays
let spill = Infinity; for (let a = 0; a < 360; a += 2) { let mx = -Infinity; for (let r = 0; r <= 4; r += 0.05) { const x = e[0] + r * Math.cos(a * Math.PI / 180), z = e[2] + r * Math.sin(a * Math.PI / 180); mx = Math.max(mx, g.F(x, z)); if (g.F(x,z) < e[1] - 0.01) break; } spill = Math.min(spill, mx); }
console.log('floor at end', f(e[1]), 'lowest rim', f(spill), 'pocket depth', f(spill - e[1]));
// kernel runoff: where do caught traces end, and noDitch traces
const r = L.runoff();
const endOf = (t) => { const p = t.points; return [p[p.length - 3], p[p.length - 2], p[p.length - 1]].map(f); };
console.log('withDitch ends', JSON.stringify(r.withDitch.map((t) => [t.seed, endOf(t), t.caught, t.reachesWorks])));
console.log('noDitch ends', JSON.stringify(r.noDitch.map((t) => [t.seed, endOf(t), t.reachesWorks])));

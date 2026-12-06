import { spec, K, build, stateOf } from './meshlib.mjs';
const arg = process.argv[2] || 'final';
const m = build(stateOf(arg));
const L = m.layout; const st = {};
const Fd = (x, z) => L.stackAt(x, z, st, true).top;
const Fn = (x, z) => L.stackAt(x, z, st, false).top;
for (const [key, F] of [['runoffDitch', Fd], ['runoffNoDitch', Fn]]) {
  console.log('\n== ' + key + ' ==');
  const rises = []; let floatMax = 0, floatAt = null, sinkMax = 0, sinkAt = null;
  const ends = [];
  for (const [ti, fl] of m.flows[key].entries()) {
    const p = fl.points; const n = p.length / 3;
    for (let i = 0; i < n; i++) {
      const a = p[3 * i + 1] - F(p[3 * i], p[3 * i + 2]);
      if (a > floatMax) { floatMax = a; floatAt = [ti, i, p[3 * i], p[3 * i + 1], p[3 * i + 2]]; }
      if (a < sinkMax) { sinkMax = a; sinkAt = [ti, i, p[3 * i], p[3 * i + 1], p[3 * i + 2]]; }
      if (i) { const r = p[3 * i + 1] - p[3 * i - 2]; if (r > 0.02) rises.push({ ti, i, r, x: p[3 * i], y: p[3 * i + 1], z: p[3 * i + 2] }); }
    }
    ends.push({ ti, seed: fl.seed.map((v) => +v.toFixed(1)), n, end: [p[3 * n - 3], p[3 * n - 2], p[3 * n - 1]].map((v) => +v.toFixed(1)), caught: fl.caught, reaches: fl.reachesWorks });
  }
  rises.sort((a, b) => b.r - a.r);
  console.log('points floating above their surface: max', floatMax.toFixed(2), 'at', floatAt && floatAt.map((v) => +(+v).toFixed(2)));
  console.log('points below their surface: max', sinkMax.toFixed(2), 'at', sinkAt && sinkAt.map((v) => +(+v).toFixed(2)));
  console.log('uphill steps (>0.02 ft):', rises.length, 'total rise', rises.reduce((s, r) => s + r.r, 0).toFixed(2));
  for (const r of rises.slice(0, 10)) console.log(`   trace ${r.ti} step ${r.i}: +${r.r.toFixed(2)} ft at x ${r.x.toFixed(1)} y ${r.y.toFixed(2)} z ${r.z.toFixed(1)}`);
  for (const e of ends) console.log(`   trace ${String(e.ti).padStart(2)} seed ${JSON.stringify(e.seed)} n ${e.n} end ${JSON.stringify(e.end)} caught ${e.caught} reachesWorks ${e.reaches}`);
}
const d = L.ditch;
for (const a of d.arms) {
  const e = a.end; const beyond = [e[0], e[2] + 2.1];
  console.log('arm end', e.map((v) => +v.toFixed(2)), 'ground at the end (no ditch)', L.ground.O(e[0], e[2]).toFixed(2), 'finished surface 1,2,3 ft past the end:', [1, 2, 3].map((k) => Fd(e[0], e[2] + k).toFixed(2)).join(' '), 'tight plane there', L.ground.Tplane(e[2]).toFixed(2));
}

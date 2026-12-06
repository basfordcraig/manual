import { K, spec, siteDefs } from './klib.mjs';
const ev = (o) => { const site = K.resolveSite(spec, o); const L = K.buildLayout(spec, site, K.FINAL_STATE); const c = K.evaluateChecks(spec, site, L); const n = K.buildNotes(L).find((x) => x.id === 'pipeAboveGround'); const b = L.box;
  return { fails: c.filter((x) => !x.pass).map((x) => x.id).join(','), up: n.active ? n.values.heightFt : 0, water: b.waterDepth, inletTopAboveGround: b.inletInvert + L.D.pipeDiameter - L.ground.Ffinal(0, b.z0), rimAboveWater: b.rim - b.waterLevel }; };
const best = [];
for (let bd = 16; bd <= 40; bd += 1) for (let bf = 0.5; bf <= 4; bf += 0.5) for (const ts of [8, 12, 16, 20]) for (const bl of [10, 6, 4]) for (const bh of [6, 7, 8]) {
  const o = { boxDistance: bd, boxFall: bf }; if (ts !== 8) o.tightSlope = ts; if (bl !== 10) o.benchLength = bl; if (bh !== 6) o.boxHeight = bh;
  const r = ev(o); if (!r.fails && r.up > 0.3) best.push({ o, ...r, n: Object.keys(o).length });
}
best.sort((a, b) => a.n - b.n || b.up - a.up);
console.log(best.length); for (const b of best.slice(0, 12)) console.log(JSON.stringify(b));

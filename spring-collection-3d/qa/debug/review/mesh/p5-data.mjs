// Probe 5: the data the viewer needs: dims, anchors, markers, flows.
import { spec, K, build, stateOf } from './meshlib.mjs';
const arg = process.argv[2] || 'final';
const m = build(stateOf(arg));
const L = m.layout;
const st = {};
const top = (x, z) => L.stackAt(x, z, st).top;
const f = (v) => v.map((x) => x.toFixed(2)).join(',');
console.log('== dims ==');
for (const d of m.dims) {
  const len = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1], d.a[2] - d.b[2]);
  const mid = [0, 1, 2].map((i) => (d.a[i] + d.b[i]) / 2 + d.offset[i]);
  const g = top(mid[0], mid[2]);
  const flag = Math.abs(len - d.measured) > 0.02 ? ` LEN!=MEASURED(${len.toFixed(3)} vs ${d.measured.toFixed(3)})` : '';
  console.log(`${d.id.padEnd(24)} part ${String(d.partId).padEnd(15)} spec ${String(d.specId).padEnd(24)} ${String(d.status).padEnd(11)} a[${f(d.a)}] b[${f(d.b)}] off[${f(d.offset)}] len ${len.toFixed(2)} "${d.text}" labelY-ground ${(mid[1] - g).toFixed(2)}${flag}`);
}
console.log('\n== anchors ==');
const partIds = spec.parts.map((p) => p.id);
for (const id of partIds) {
  const a = m.anchors[id];
  if (!a) { console.log(id, 'MISSING'); continue; }
  const g = top(a.point[0], a.point[2]);
  const bb = a.bbox;
  const inside = [0, 1, 2].every((i) => a.point[i] >= bb.min[i] - 1e-6 && a.point[i] <= bb.max[i] + 1e-6);
  const size = [0, 1, 2].map((i) => bb.max[i] - bb.min[i]);
  console.log(`${id.padEnd(16)} point[${f(a.point)}] depthBelowTop ${(g - a.point[1]).toFixed(2)} bboxSize[${f(size)}] pointInBbox ${inside}`);
}
console.log('\n== markers ==');
for (const k of m.markers) console.log(`${k.id.padEnd(16)} ${String(k.partId).padEnd(15)} ${k.kind.padEnd(10)} [${f(k.point)}] aboveTop ${(k.point[1] - top(k.point[0], k.point[2])).toFixed(2)} "${k.text}"`);
console.log('\n== groundwater flows ==');
for (const fl of m.flows.groundwater) {
  const p = fl.points; const n = p.length / 3;
  let maxSeg = 0, rises = 0, maxRise = 0, len = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(p[3 * i] - p[3 * i - 3], p[3 * i + 1] - p[3 * i - 2], p[3 * i + 2] - p[3 * i - 1]);
    len += d; if (d > maxSeg) maxSeg = d;
    const r = p[3 * i + 1] - p[3 * i - 2]; if (r > 1e-4) { rises++; if (r > maxRise) maxRise = r; }
  }
  console.log(`${fl.kind.padEnd(9)} n ${n} len ${len.toFixed(1)} from [${f([p[0], p[1], p[2]])}] to [${f([p[3 * n - 3], p[3 * n - 2], p[3 * n - 1]])}] uphillSteps ${rises} maxRise ${maxRise.toFixed(3)} maxSeg ${maxSeg.toFixed(2)}`);
}
// continuity between consecutive groundwater pieces
console.log('\n== runoff ==');
for (const key of ['runoff', 'runoffDitch', 'runoffNoDitch']) {
  const arr = m.flows[key] || [];
  let caught = 0, reaches = 0, maxAbove = -Infinity, minAbove = Infinity, rises = 0, maxSeg = 0, short = 0, backZ = 0;
  for (const fl of arr) {
    const p = fl.points; const n = p.length / 3;
    if (fl.caught) caught++; if (fl.reachesWorks) reaches++;
    if (n < 4) short++;
    for (let i = 0; i < n; i++) {
      const g = top(p[3 * i], p[3 * i + 2]);
      const a = p[3 * i + 1] - g;
      if (a > maxAbove) maxAbove = a; if (a < minAbove) minAbove = a;
      if (i) {
        const d = Math.hypot(p[3 * i] - p[3 * i - 3], p[3 * i + 1] - p[3 * i - 2], p[3 * i + 2] - p[3 * i - 1]);
        if (d > maxSeg) maxSeg = d;
        if (p[3 * i + 1] - p[3 * i - 2] > 0.02) rises++;
        if (p[3 * i + 2] - p[3 * i - 1] < -0.3) backZ++;
      }
    }
  }
  console.log(`${key.padEnd(14)} traces ${arr.length} caught ${caught} reachesWorks ${reaches} heightAboveSurface min ${minAbove.toFixed(2)} max ${maxAbove.toFixed(2)} uphillSteps ${rises} maxSeg ${maxSeg.toFixed(2)} tooShort ${short} stepsGoingUphillInPlan ${backZ}`);
}
console.log('\nnotes', JSON.stringify(m.notes.map((n) => [n.id, n.active])));
console.log('outlines', Object.keys(m.outlines).join(' '));
console.log('errors', m.errors);

// Probe 8: clear gap under the solid pipe (pipe hanging in the air) by build state, and the backed-up water body.
import { spec, K, build, stateOf } from './meshlib.mjs';
for (const s of ['4-4', '4-6', '4-9', '4-10', '4-11', '5-2', 'final']) {
  const m = build(stateOf(s), undefined, { flows: false });
  const L = m.layout; const st = {};
  const b = m.bodies.find((x) => x.id === 'solidPipe');
  if (!b) { console.log(s, 'no solidPipe'); continue; }
  // lowest vertex per z bucket = pipe underside
  const p = b.positions; const zs = [b.bbox.min[2], b.bbox.max[2]];
  const yLoAt = (z) => { // straight tube: interpolate the underside between the two end rings
    let lo0 = Infinity, lo1 = Infinity;
    for (let i = 0; i < p.length; i += 3) { if (Math.abs(p[i + 2] - zs[0]) < 0.2) lo0 = Math.min(lo0, p[i + 1]); if (Math.abs(p[i + 2] - zs[1]) < 0.2) lo1 = Math.min(lo1, p[i + 1]); }
    return lo0 + ((lo1 - lo0) * (z - zs[0])) / (zs[1] - zs[0]);
  };
  let row = '', maxGap = -Infinity, at = 0, airLen = 0;
  for (let z = Math.ceil(zs[0]); z <= zs[1]; z += 1) {
    L.stackAt(0, z, st);
    const gap = yLoAt(z) - st.top;
    row += ` z${z}:${gap.toFixed(2)}`;
    if (gap > 0.02) airLen += 1;
    if (gap > maxGap) { maxGap = gap; at = z; }
  }
  console.log(`[${s}] pipe z ${zs[0].toFixed(2)}..${zs[1].toFixed(2)}; underside minus ground top at x=0:${row}\n      max gap ${maxGap.toFixed(3)} ft at z ${at}; about ${airLen} ft of pipe with air under it`);
}

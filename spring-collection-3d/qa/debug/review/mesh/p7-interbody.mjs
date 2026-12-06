// Probe 7: relations BETWEEN bodies.
//  A. crisp solids against the ground surface (poke-out / burial), pipe against gravel, wall against gravel
//  B. coincident coplanar faces of DIFFERENT bodies facing the same way (true z-fight)
//  E. plan density near the works against the far field
// Usage: node p7-interbody.mjs [state]
import { spec, K, build, stateOf, manifold } from './meshlib.mjs';

const arg = process.argv[2] || 'final';
const model = build(stateOf(arg), undefined, { flows: false });
const L = model.layout;
const st = {};
const topAt = (x, z) => { L.stackAt(x, z, st); return st.top; };

console.log(`== A. solids against the ground (${arg}) ==`);
const SLAB = new Set(['tight', 'native', 'gravel', 'membrane1', 'clayCap', 'fillLower', 'membrane2', 'fillTop', 'boxPad', 'berm']);
for (const b of model.bodies) {
  if (SLAB.has(b.id)) continue;
  const p = b.positions;
  let maxUp = -Infinity, maxDown = -Infinity, upAt = null, dnAt = null, nUp = 0;
  for (let i = 0; i < p.length; i += 3) {
    const t = topAt(p[i], p[i + 2]);
    const d = p[i + 1] - t;
    if (d > maxUp) { maxUp = d; upAt = [p[i], p[i + 1], p[i + 2]]; }
    if (-d > maxDown) { maxDown = -d; dnAt = [p[i], p[i + 1], p[i + 2]]; }
    if (d > 0.002) nUp++;
  }
  const f = (a) => `[${a.map((v) => v.toFixed(2)).join(',')}]`;
  console.log(`${b.id.padEnd(16)} ${String(b.material).padEnd(11)} verts ${String(p.length / 3).padStart(5)} aboveGround ${String(nUp).padStart(5)}  highest +${maxUp.toFixed(3)} at ${f(upAt)}  deepest -${maxDown.toFixed(3)} at ${f(dnAt)}${b.ghost ? ' ghost' : ''}`);
}

// pipe against gravel, wall against gravel
{
  const g = {};
  const coll = model.bodies.find((b) => b.id === 'collector');
  if (coll) {
    let out = 0, worst = 0, at = null;
    const p = coll.positions;
    for (let i = 0; i < p.length; i += 3) {
      L.stackAt(p[i], p[i + 2], g);
      const up = p[i + 1] - g.gHi, dn = g.gLo - p[i + 1];
      const d = Math.max(up, dn);
      if (g.gHi - g.gLo < 1e-3) continue;
      if (d > 1e-4) { out++; if (d > worst) { worst = d; at = [p[i], p[i + 1], p[i + 2]]; } }
    }
    console.log(`collector pipe vertices outside the gravel (above gHi or below gLo): ${out}, worst ${worst.toFixed(3)} ${at ? at.map((v) => v.toFixed(2)) : ''}`);
  }
  const wall = model.bodies.find((b) => b.id === 'wall');
  if (wall) {
    L.stackAt(0, L.zW - 0.3, g);
    console.log(`wall bbox y ${wall.bbox.min[1].toFixed(3)} .. ${wall.bbox.max[1].toFixed(3)}; gravel top just uphill of it ${g.gHi.toFixed(3)}; membrane1 top ${g.m1Hi.toFixed(3)}; clay top ${g.cHi.toFixed(3)}`);
  }
  const wb = model.bodies.find((b) => b.id === 'waterBox');
  const box = model.bodies.find((b) => b.id === 'box' || b.id === 'boxShell');
  if (wb && box) console.log(`box water top ${wb.bbox.max[1].toFixed(3)}; box rim ${box.bbox.max[1].toFixed(3)}; water bbox x ${wb.bbox.min[0].toFixed(3)}..${wb.bbox.max[0].toFixed(3)} z ${wb.bbox.min[2].toFixed(3)}..${wb.bbox.max[2].toFixed(3)}; box bbox x ${box.bbox.min[0].toFixed(3)}..${box.bbox.max[0].toFixed(3)} z ${box.bbox.min[2].toFixed(3)}..${box.bbox.max[2].toFixed(3)}`);
}

console.log(`\n== B. coincident coplanar faces of different bodies (${arg}) ==`);
{
  // plane hash: quantised unit normal + offset; then exact pair test with plan overlap by sampling
  const Q = 2e-3; // ft, "fights at site distance"
  const buckets = new Map();
  const tris = [];
  model.bodies.forEach((b, bi) => {
    const p = b.positions, ix = b.index;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, c = ix[t + 1] * 3, d = ix[t + 2] * 3;
      const ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2];
      const vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      nx /= l; ny /= l; nz /= l;
      const cx = (p[a] + p[c] + p[d]) / 3, cy = (p[a + 1] + p[c + 1] + p[d + 1]) / 3, cz = (p[a + 2] + p[c + 2] + p[d + 2]) / 3;
      const T = { bi, n: [nx, ny, nz], c: [cx, cy, cz], v: [[p[a], p[a + 1], p[a + 2]], [p[c], p[c + 1], p[c + 2]], [p[d], p[d + 1], p[d + 2]]], area: l / 2 };
      tris.push(T);
      const key = `${Math.floor(cx / 1)},${Math.floor(cy / 0.5)},${Math.floor(cz / 1)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(T);
    }
  });
  const inTri = (pt, T) => {
    // project on the dominant axis of T.n
    const n = T.n; const ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
    const u = (ax + 1) % 3, w = (ax + 2) % 3;
    const [A, B, C] = T.v;
    const d = (B[u] - A[u]) * (C[w] - A[w]) - (C[u] - A[u]) * (B[w] - A[w]);
    const s = ((pt[u] - A[u]) * (C[w] - A[w]) - (C[u] - A[u]) * (pt[w] - A[w])) / d;
    const t = ((B[u] - A[u]) * (pt[w] - A[w]) - (pt[u] - A[u]) * (B[w] - A[w])) / d;
    return s >= -1e-9 && t >= -1e-9 && s + t <= 1 + 1e-9;
  };
  const same = new Map(), opp = new Map();
  for (const T of tris) {
    const kx = Math.floor(T.c[0] / 1), ky = Math.floor(T.c[1] / 0.5), kz = Math.floor(T.c[2] / 1);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const list = buckets.get(`${kx + dx},${ky + dy},${kz + dz}`);
      if (!list) continue;
      for (const U of list) {
        if (U.bi === T.bi) continue;
        const dot = T.n[0] * U.n[0] + T.n[1] * U.n[1] + T.n[2] * U.n[2];
        if (Math.abs(dot) < 0.9995) continue;
        // centroid of T on the plane of U, inside U
        const dist = (T.c[0] - U.v[0][0]) * U.n[0] + (T.c[1] - U.v[0][1]) * U.n[1] + (T.c[2] - U.v[0][2]) * U.n[2];
        if (Math.abs(dist) > Q) continue;
        if (!inTri(T.c, U)) continue;
        const a = model.bodies[T.bi].id, b = model.bodies[U.bi].id;
        const key = a < b ? `${a} | ${b}` : `${b} | ${a}`;
        const m = dot > 0 ? same : opp;
        const e = m.get(key) || { n: 0, area: 0, at: T.c, maxGap: 0 };
        e.n++; e.area += T.area; e.maxGap = Math.max(e.maxGap, Math.abs(dist));
        m.set(key, e);
      }
    }
  }
  const show = (m, title) => {
    console.log(title);
    const rows = [...m.entries()].sort((a, b) => b[1].area - a[1].area);
    for (const [k, e] of rows.slice(0, 40)) console.log(`  ${k.padEnd(34)} faces ${String(e.n).padStart(5)} area ${e.area.toFixed(2).padStart(9)} sq ft  gap<=${e.maxGap.toFixed(4)}  e.g. [${e.at.map((v) => v.toFixed(2)).join(',')}]`);
    if (!rows.length) console.log('  none');
  };
  show(same, `SAME-facing faces within ${Q} ft (both visible from one side: z-fight):`);
  show(opp, `OPPOSITE-facing faces within ${Q} ft (contact; fights only if one body is see-through):`);
}

console.log(`\n== E. plan density (${arg}) ==`);
{
  const b = model.bodies.find((x) => x.id === 'tight');
  const p = b.positions, ix = b.index;
  const zones = [
    ['works |x|<=8, z -6..28', (x, z) => Math.abs(x) <= 8 && z >= -6 && z <= 28],
    ['near  |x|<=20, z -20..45 (excl. works)', (x, z) => Math.abs(x) <= 20 && z >= -20 && z <= 45 && !(Math.abs(x) <= 8 && z >= -6 && z <= 28)],
    ['far   the rest', (x, z) => !(Math.abs(x) <= 20 && z >= -20 && z <= 45)],
  ];
  const cnt = zones.map(() => ({ n: 0, area: 0 }));
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, c = ix[t + 1] * 3, d = ix[t + 2] * 3;
    const ny = (p[c + 2] - p[a + 2]) * (p[d] - p[a]) - (p[c] - p[a]) * (p[d + 2] - p[a + 2]);
    if (!(ny > 1e-12)) continue; // top faces only
    const cx = (p[a] + p[c] + p[d]) / 3, cz = (p[a + 2] + p[c + 2] + p[d + 2]) / 3;
    const k = zones.findIndex((zn) => zn[1](cx, cz));
    cnt[k].n++; cnt[k].area += ny / 2;
  }
  zones.forEach((zn, i) => console.log(`  ${zn[0].padEnd(42)} top triangles ${String(cnt[i].n).padStart(6)} plan area ${cnt[i].area.toFixed(0).padStart(7)} sq ft  -> ${(cnt[i].n / cnt[i].area).toFixed(3)} tri/sq ft, mean edge ~${Math.sqrt((cnt[i].area / cnt[i].n) * 2.31).toFixed(2)} ft`));
}
void manifold; void spec; void K;

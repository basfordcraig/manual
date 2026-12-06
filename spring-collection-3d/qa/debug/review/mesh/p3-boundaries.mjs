// Probe 3: how far each slab's footprint boundary (where it pinches out or steps) is from the
// analytic boundary of the same layer. Measures jaggedness of feature lines.
// Usage: node p3-boundaries.mjs <state> <bodyId> [window x0,x1,z0,z1]
import { spec, K, build, stateOf } from './meshlib.mjs';

const KEYS = {
  tight: ['base', 'tTop'], native: ['nLo', 'nHi'], gravel: ['gLo', 'gHi'], membrane1: ['m1Lo', 'm1Hi'], clayCap: ['cLo', 'cHi'],
  fillLower: ['flLo', 'flHi'], membrane2: ['m2Lo', 'm2Hi'], fillTop: ['ftLo', 'ftHi'], boxPad: ['pLo', 'pHi'], berm: ['bLo', 'bHi'],
};
const distSeg = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1;
  let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};
export const distPoly = (x, z, poly) => {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distSeg(x, z, poly[i], poly[(i + 1) % poly.length]));
  return d;
};

export function boundaryReport(model, bodyId, win, quiet = false) {
  const L = model.layout;
  const b = model.bodies.find((x) => x.id === bodyId);
  if (!b) return null;
  const [kLo, kHi] = KEYS[bodyId];
  const pos = b.positions, idx = b.index;
  const R = L.siteRect;
  // top faces: plan-projected triangles with normal up
  const edgeCount = new Map();
  const N = pos.length / 3;
  // weld top vertices by plan position (top and pinched vertices can differ in id)
  const planKey = (i) => `${pos[3 * i].toFixed(5)},${pos[3 * i + 2].toFixed(5)}`;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], bb = idx[t + 1], c = idx[t + 2];
    const ux = pos[3 * bb] - pos[3 * a], uz = pos[3 * bb + 2] - pos[3 * a + 2];
    const vx = pos[3 * c] - pos[3 * a], vz = pos[3 * c + 2] - pos[3 * a + 2];
    const ny = uz * vx - ux * vz;
    if (!(ny > 1e-12)) continue;
    for (const [p, q] of [[a, bb], [bb, c], [c, a]]) {
      const kp = planKey(p), kq = planKey(q);
      const key = kp < kq ? kp + '|' + kq : kq + '|' + kp;
      const e = edgeCount.get(key);
      if (e) e.n++;
      else edgeCount.set(key, { n: 1, p, q });
    }
  }
  const st = {};
  const thick = (x, z) => {
    L.stackAt(x, z, st);
    return st[kHi] - st[kLo];
  };
  const TH = 2e-3;
  const dirs = [];
  for (let k = 0; k < 32; k++) dirs.push([Math.cos((k * Math.PI) / 16), Math.sin((k * Math.PI) / 16)]);
  const devOf = (x, z) => {
    const inside = thick(x, z) > TH;
    for (let r = 0.005; r <= 2.0; r += r < 0.05 ? 0.005 : 0.02) {
      for (const d of dirs) {
        const t = thick(x + d[0] * r, z + d[1] * r) > TH;
        if (t !== inside) return inside ? r : -r; // + = mesh boundary sits inside the layer, - = outside (overshoot)
      }
    }
    return inside ? 2 : -2;
  };
  const seen = new Set();
  const devs = [];
  let len = 0;
  for (const e of edgeCount.values()) {
    if (e.n !== 1) continue;
    const px = pos[3 * e.p], pz = pos[3 * e.p + 2], qx = pos[3 * e.q], qz = pos[3 * e.q + 2];
    const mx = (px + qx) / 2, mz = (pz + qz) / 2;
    if (Math.min(mx - R.x0, R.x1 - mx, mz - R.z0, R.z1 - mz) < 1e-3) continue; // site skirt
    if (win && (mx < win[0] || mx > win[1] || mz < win[2] || mz > win[3])) continue;
    len += Math.hypot(qx - px, qz - pz);
    for (const i of [e.p, e.q]) {
      const k = planKey(i);
      if (seen.has(k)) continue;
      seen.add(k);
      devs.push({ x: pos[3 * i], z: pos[3 * i + 2], y: pos[3 * i + 1], d: devOf(pos[3 * i], pos[3 * i + 2]) });
    }
  }
  const abs = devs.map((d) => Math.abs(d.d)).sort((a, b2) => a - b2);
  const pct = (p) => (abs.length ? abs[Math.min(abs.length - 1, Math.floor(p * abs.length))] : 0);
  const over = (v) => abs.filter((a) => a > v).length;
  const res = { body: bodyId, boundaryVerts: devs.length, boundaryLen: len, median: pct(0.5), p90: pct(0.9), max: pct(1), over005: over(0.05), over01: over(0.1), over025: over(0.25) };
  if (!quiet) {
    console.log(`${bodyId}: boundary ${devs.length} verts, ${len.toFixed(1)} ft; deviation from the analytic edge: median ${res.median.toFixed(3)} p90 ${res.p90.toFixed(3)} max ${res.max.toFixed(3)} ft; >0.05: ${res.over005}, >0.1: ${res.over01}, >0.25: ${res.over025}`);
    devs.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
    for (const d of devs.slice(0, 6)) console.log(`    dev ${d.d.toFixed(3)} at x ${d.x.toFixed(2)} y ${d.y.toFixed(2)} z ${d.z.toFixed(2)}`);
  }
  res.devs = devs;
  return res;
}

if (process.argv[1].endsWith('p3-boundaries.mjs')) {
  const jobs = [
    ['3-7', 'native', [-12, 12, -8, 14]],
    ['4-2', 'tight', [-8, 8, 0, 10]],
    ['4-6', 'gravel', null],
    ['4-8', 'membrane1', null],
    ['4-9', 'clayCap', null],
    ['4-10', 'fillLower', null],
    ['final', 'membrane2', null],
    ['final', 'fillTop', null],
    ['final', 'fillLower', null],
    ['final', 'boxPad', null],
    ['final', 'berm', null],
    ['final', 'native', [-20, 20, -20, 60]],
  ];
  const cache = new Map();
  for (const [s, id, win] of jobs) {
    if (!cache.has(s)) cache.set(s, build(stateOf(s), undefined, { flows: false }));
    process.stdout.write(`[${s}] `);
    boundaryReport(cache.get(s), id, win);
  }
}

// Probe 9: voids (points under the finished surface covered by no body) and overlaps between slab bodies in the x = const cut.
import { K, build, stateOf, slice, chain } from './meshlib.mjs';
const arg = process.argv[2] || 'final';
const X = Number(process.argv[3] || 0);
const m = build(stateOf(arg), undefined, { flows: false });
const L = m.layout; const st = {};
const SLAB = new Set(['tight', 'native', 'gravel', 'membrane1', 'clayCap', 'fillLower', 'membrane2', 'fillTop', 'boxPad', 'berm', 'waterBackedUp']);
const polys = [];
for (const b of m.bodies) {
  if (b.ghost) continue;
  const { loops } = chain(slice(b, [1, 0, 0], X));
  const P = loops.map((lp) => lp.map((p) => [p[2], p[1]]));
  if (P.length) polys.push({ id: b.id, slab: SLAB.has(b.id), P });
}
const inside = (pt, P) => { let c = 0; for (const lp of P) for (let i = 0, j = lp.length - 1; i < lp.length; j = i++) { const a = lp[i], b = lp[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c ^= 1; } return c; };
const h = 0.01; let voidA = 0, overA = 0; const voids = [], overs = new Map();
for (let z = -4; z <= 30; z += h) {
  L.stackAt(X, z, st);
  for (let y = Math.max(st.base, -7) + h; y < st.top - 0.003; y += h) {
    const hit = polys.filter((q) => inside([z + 1e-5, y + 1e-5], q.P));
    if (!hit.length) { voidA += h * h; voids.push([z, y]); }
    const s = hit.filter((q) => q.slab);
    if (s.length > 1) { overA += h * h; const k = s.map((q) => q.id).join('+'); overs.set(k, (overs.get(k) || 0) + h * h); }
  }
}
console.log(`[${arg}] x=${X}: void area ${voidA.toFixed(4)} sq ft, slab-slab overlap ${overA.toFixed(4)} sq ft`, [...overs.entries()].map(([k, v]) => `${k} ${v.toFixed(4)}`).join('; '));
// cluster voids
const cl = [];
for (const v of voids) { let c = cl.find((c) => v[0] >= c.z0 - 0.05 && v[0] <= c.z1 + 0.05 && v[1] >= c.y0 - 0.05 && v[1] <= c.y1 + 0.05); if (!c) { c = { z0: v[0], z1: v[0], y0: v[1], y1: v[1], n: 0 }; cl.push(c); } c.z0 = Math.min(c.z0, v[0]); c.z1 = Math.max(c.z1, v[0]); c.y0 = Math.min(c.y0, v[1]); c.y1 = Math.max(c.y1, v[1]); c.n++; }
for (const c of cl.sort((a, b) => b.n - a.n).slice(0, 8)) console.log(`   void ${(c.n * h * h).toFixed(4)} sq ft  z ${c.z0.toFixed(2)}..${c.z1.toFixed(2)}  y ${c.y0.toFixed(2)}..${c.y1.toFixed(2)}`);
void K;

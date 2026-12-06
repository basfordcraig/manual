// Throwaway review helpers of the MESH QUALITY reviewer (independent of the project's own tests).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../../..');
export const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/model-spec.json'), 'utf8'));
export const K = await import(path.join(ROOT, 'src/model/index.js'));

export function manifold(body) {
  const pos = body.positions;
  const idx = body.index;
  const nT = idx.length / 3;
  const edges = new Map();
  const N = pos.length / 3;
  let degenerate = 0;
  let zeroArea = 0;
  let tinyArea = 0;
  let vol6 = 0;
  let area = 0;
  for (let t = 0; t < nT; t++) {
    const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
    if (a === b || b === c || a === c) degenerate++;
    const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2];
    const bx = pos[3 * b], by = pos[3 * b + 1], bz = pos[3 * b + 2];
    const cx = pos[3 * c], cy = pos[3 * c + 1], cz = pos[3 * c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const A = 0.5 * Math.hypot(nx, ny, nz);
    area += A;
    if (A === 0) zeroArea++;
    else if (A < 1e-7) tinyArea++;
    vol6 += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const key = p < q ? p * N + q : q * N + p;
      let e = edges.get(key);
      if (!e) edges.set(key, (e = [0, 0]));
      if (p < q) e[0]++;
      else e[1]++;
    }
  }
  let open = 0, nonManifold = 0, misoriented = 0;
  for (const e of edges.values()) {
    const n = e[0] + e[1];
    if (n === 1) open++;
    else if (n > 2) nonManifold++;
    else if (e[0] !== 1 || e[1] !== 1) misoriented++;
  }
  return { nT, nV: N, open, nonManifold, misoriented, degenerate, zeroArea, tinyArea, volume: vol6 / 6, area };
}

/** Faces that coincide with another face of the same body (zero-thickness double skin). */
export function doubledFaces(body, tol = 1e-5) {
  const pos = body.positions;
  const idx = body.index;
  const q = (v) => Math.round(v / tol);
  const keyOf = (i) => `${q(pos[3 * i])},${q(pos[3 * i + 1])},${q(pos[3 * i + 2])}`;
  const seen = new Map();
  let dup = 0;
  let dupArea = 0;
  const where = [];
  for (let t = 0; t < idx.length; t += 3) {
    const ks = [keyOf(idx[t]), keyOf(idx[t + 1]), keyOf(idx[t + 2])];
    if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue;
    const key = ks.slice().sort().join('|');
    if (seen.has(key)) {
      dup++;
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      const ux = pos[3 * b] - pos[3 * a], uy = pos[3 * b + 1] - pos[3 * a + 1], uz = pos[3 * b + 2] - pos[3 * a + 2];
      const vx = pos[3 * c] - pos[3 * a], vy = pos[3 * c + 1] - pos[3 * a + 1], vz = pos[3 * c + 2] - pos[3 * a + 2];
      dupArea += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      if (where.length < 3) where.push([pos[3 * a], pos[3 * a + 1], pos[3 * a + 2]]);
    } else seen.set(key, 1);
  }
  return { dup, dupArea, where };
}

/** Slice a triangle soup with the plane dot(n, p) = d. Returns oriented 3D segments. */
export function slice(body, n, d) {
  const pos = body.positions;
  const idx = body.index;
  const segs = [];
  const sd = (i) => n[0] * pos[3 * i] + n[1] * pos[3 * i + 1] + n[2] * pos[3 * i + 2] - d;
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]];
    const s = v.map(sd);
    const up = s.map((x) => x >= 0); // exact zeros count as the positive side
    if (up[0] === up[1] && up[1] === up[2]) continue;
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3];
      const sa = s[k], sb = s[(k + 1) % 3];
      if (up[k] !== up[(k + 1) % 3]) {
        const tt = sa / (sa - sb);
        const p = [0, 1, 2].map((c) => pos[3 * a + c] + (pos[3 * b + c] - pos[3 * a + c]) * tt);
        // canonical: always interpolate from the lower index so shared edges give identical points
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const sl = lo === a ? sa : sb, sh = lo === a ? sb : sa;
        const t2 = sl / (sl - sh);
        const p2 = [0, 1, 2].map((c) => pos[3 * lo + c] + (pos[3 * hi + c] - pos[3 * lo + c]) * t2);
        void p;
        pts.push({ p: p2, down: up[k], key: lo * 4294967296 + hi });
      }
    }
    if (pts.length === 2) {
      const a = pts[0].down ? pts[0] : pts[1];
      const b = pts[0].down ? pts[1] : pts[0];
      segs.push([a.p, b.p, a.key, b.key]);
    }
  }
  return segs;
}

/** Chain oriented segments into loops, joining by mesh-edge identity (exact). */
export function chain(segs) {
  const starts = new Map();
  segs.forEach((s, i) => {
    if (!starts.has(s[2])) starts.set(s[2], []);
    starts.get(s[2]).push(i);
  });
  const used = new Uint8Array(segs.length);
  const loops = [];
  let open = 0;
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    const loop = [segs[i][0]];
    let cur = i;
    used[i] = 1;
    const k0 = segs[i][2];
    let closed = false;
    for (;;) {
      const kEnd = segs[cur][3];
      if (kEnd === k0) {
        closed = true;
        break;
      }
      const cand = starts.get(kEnd);
      let nxt = -1;
      if (cand) for (const c of cand) if (!used[c]) { nxt = c; break; }
      if (nxt < 0) break;
      loop.push(segs[nxt][0]);
      used[nxt] = 1;
      cur = nxt;
    }
    if (!closed) {
      open++;
      loop.open = true;
    }
    loops.push(loop);
  }
  return { loops, open, zero: 0 };
}

export function area2(loop, ui, vi) {
  let a = 0;
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i], q = loop[(i + 1) % loop.length];
    a += p[ui] * q[vi] - q[ui] * p[vi];
  }
  return a / 2;
}

export const defaultSite = () => K.resolveSite(spec, {});
export const build = (state, site, opts) => K.buildModel(spec, site || defaultSite(), state === undefined ? K.FINAL_STATE : state, opts);
export const stateOf = (arg) => {
  if (!arg || arg === 'final') return K.FINAL_STATE;
  if (arg === 'ditchWrong' || arg === 'pipeBlocked') return { ...K.FINAL_STATE, demo: arg };
  const s = spec.steps.find((x) => x.id === arg);
  if (!s) throw new Error('no step ' + arg);
  return s.state;
};

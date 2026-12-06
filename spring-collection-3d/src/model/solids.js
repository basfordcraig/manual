// Crisp solid primitives. Each returns a closed, outward-wound, indexed
// triangle mesh { positions:number[], index:number[] }. Pure.

/** Six times the signed volume. */
export function signedVolume6(positions, index) {
  let v = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ax = positions[a];
    const ay = positions[a + 1];
    const az = positions[a + 2];
    const bx = positions[b];
    const by = positions[b + 1];
    const bz = positions[b + 2];
    const cx = positions[c];
    const cy = positions[c + 1];
    const cz = positions[c + 2];
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v;
}

/** Flip the winding if the mesh is inside-out. */
export function orientOutward(mesh) {
  if (signedVolume6(mesh.positions, mesh.index) < 0) {
    const ix = mesh.index;
    for (let i = 0; i < ix.length; i += 3) {
      const t = ix[i + 1];
      ix[i + 1] = ix[i + 2];
      ix[i + 2] = t;
    }
  }
  return mesh;
}

/** Join closed meshes into one (their vertices stay separate). */
export function mergeMeshes(meshes) {
  const positions = [];
  const index = [];
  for (const m of meshes) {
    if (!m || !m.index.length) continue;
    const base = positions.length / 3;
    for (let i = 0; i < m.positions.length; i++) positions.push(m.positions[i]);
    for (let i = 0; i < m.index.length; i++) index.push(m.index[i] + base);
  }
  return { positions, index };
}

/**
 * Skin a stack of rings (each ring: same number of [x,y,z] points, each ring
 * star-shaped from its first point) and cap both ends.
 */
export function loft(rings) {
  const positions = [];
  const index = [];
  const m = rings[0].length;
  for (const r of rings) for (const p of r) positions.push(p[0], p[1], p[2]);
  const id = (k, j) => k * m + (j % m);
  for (let k = 0; k < rings.length - 1; k++) {
    for (let j = 0; j < m; j++) {
      const a = id(k, j);
      const b = id(k, j + 1);
      const c = id(k + 1, j + 1);
      const d = id(k + 1, j);
      index.push(a, b, c, a, c, d);
    }
  }
  const last = rings.length - 1;
  for (let j = 1; j < m - 1; j++) {
    index.push(id(0, 0), id(0, j + 1), id(0, j));
    index.push(id(last, 0), id(last, j), id(last, j + 1));
  }
  return orientOutward({ positions, index });
}

/** Axis-aligned box. */
export function boxSolid(x0, x1, y0, y1, z0, z1) {
  const ring = (y) => [
    [x0, y, z0],
    [x1, y, z0],
    [x1, y, z1],
    [x0, y, z1],
  ];
  return loft([ring(y0), ring(y1)]);
}

/**
 * Hollow box, open at the top: outer block with a cavity from the top face
 * down to yFloor. With openDown the cavity opens at the bottom instead (a lid).
 */
export function hollowBox(o, c, openDown = false) {
  // o: {x0,x1,y0,y1,z0,z1} outer; c: {x0,x1,z0,z1,y} cavity plan and its closed end
  const s = openDown ? -1 : 1;
  const yOpen = openDown ? o.y0 : o.y1;
  const yClosedOuter = openDown ? o.y1 : o.y0;
  const P = [];
  const add = (x, y, z) => {
    P.push(x, y, z);
    return P.length / 3 - 1;
  };
  const ringAt = (b, y) => [add(b.x0, y, b.z0), add(b.x1, y, b.z0), add(b.x1, y, b.z1), add(b.x0, y, b.z1)];
  const ob = ringAt(o, yClosedOuter);
  const ot = ringAt(o, yOpen);
  const it = ringAt(c, yOpen);
  const ib = ringAt(c, c.y);
  const index = [];
  const quad = (a, b, cc, d) => index.push(a, b, cc, a, cc, d);
  for (let j = 0; j < 4; j++) {
    const k = (j + 1) % 4;
    quad(ob[j], ob[k], ot[k], ot[j]); // outer side
    quad(ot[j], ot[k], it[k], it[j]); // rim
    quad(it[j], it[k], ib[k], ib[j]); // inner side
  }
  quad(ob[3], ob[2], ob[1], ob[0]); // outer closed end
  quad(ib[0], ib[1], ib[2], ib[3]); // cavity closed end
  void s;
  return orientOutward({ positions: P, index });
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Drop repeated points of a 3D polyline. */
function cleanPath(points) {
  const out = [];
  for (const p of points) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-6) out.push(p);
  }
  return out;
}

/** Rings of radius r along a path, mitred at the bends. */
function sweepRings(path, r, segs) {
  const n = path.length;
  const dirs = [];
  for (let k = 0; k < n - 1; k++) dirs.push(norm(sub(path[k + 1], path[k])));
  const t0 = dirs[0];
  let up = Math.abs(t0[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const d0 = dot(up, t0);
  const u = norm([up[0] - d0 * t0[0], up[1] - d0 * t0[1], up[2] - d0 * t0[2]]);
  const v = cross(t0, u);
  const rings = [];
  let ring = [];
  for (let j = 0; j < segs; j++) {
    const a = (2 * Math.PI * j) / segs;
    const c = Math.cos(a) * r;
    const s = Math.sin(a) * r;
    ring.push([path[0][0] + c * u[0] + s * v[0], path[0][1] + c * u[1] + s * v[1], path[0][2] + c * u[2] + s * v[2]]);
  }
  rings.push(ring);
  for (let k = 1; k < n; k++) {
    const d = dirs[k - 1];
    const nk = k < n - 1 ? norm([d[0] + dirs[k][0], d[1] + dirs[k][1], d[2] + dirs[k][2]]) : d;
    const den = dot(d, nk) || 1e-6;
    const next = [];
    for (let j = 0; j < segs; j++) {
      const p = ring[j];
      const t = dot(sub(path[k], p), nk) / den;
      next.push([p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t]);
    }
    rings.push(next);
    ring = next;
  }
  return rings;
}

/**
 * Pipe along a 3D polyline. rIn > 0: hollow tube with end rings. rIn = 0: solid rod.
 */
export function tube(points, rOut, rIn = 0, segs = 14) {
  const path = cleanPath(points);
  if (path.length < 2 || !(rOut > 0)) return { positions: [], index: [] };
  const outer = sweepRings(path, rOut, segs);
  if (!(rIn > 0) || rIn >= rOut) return loft(outer);
  const inner = sweepRings(path, rIn, segs);
  const positions = [];
  const index = [];
  const n = outer.length;
  for (const r of outer) for (const p of r) positions.push(p[0], p[1], p[2]);
  for (const r of inner) for (const p of r) positions.push(p[0], p[1], p[2]);
  const o = (k, j) => k * segs + (j % segs);
  const i = (k, j) => n * segs + k * segs + (j % segs);
  for (let k = 0; k < n - 1; k++) {
    for (let j = 0; j < segs; j++) {
      const a = o(k, j);
      const b = o(k, j + 1);
      const c = o(k + 1, j + 1);
      const d = o(k + 1, j);
      index.push(a, b, c, a, c, d);
      const a2 = i(k, j);
      const b2 = i(k, j + 1);
      const c2 = i(k + 1, j + 1);
      const d2 = i(k + 1, j);
      index.push(a2, c2, b2, a2, d2, c2);
    }
  }
  const e = n - 1;
  for (let j = 0; j < segs; j++) {
    // end rings (annuli)
    index.push(o(0, j + 1), o(0, j), i(0, j), o(0, j + 1), i(0, j), i(0, j + 1));
    index.push(o(e, j), o(e, j + 1), i(e, j + 1), o(e, j), i(e, j + 1), i(e, j));
  }
  return orientOutward({ positions, index });
}

/** Points along a circular arc in 3D: centre c, start direction a, toward direction b (unit, perpendicular). */
export function arcPoints(c, a, b, radius, angle, steps) {
  const pts = [];
  for (let k = 0; k <= steps; k++) {
    const t = (angle * k) / steps;
    const cs = Math.cos(t) * radius;
    const sn = Math.sin(t) * radius;
    pts.push([c[0] + a[0] * cs + b[0] * sn, c[1] + a[1] * cs + b[1] * sn, c[2] + a[2] * cs + b[2] * sn]);
  }
  return pts;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A rounded stone (deterministic for a seed). */
export function rock(cx, cy, cz, rx, ry, rz, seed) {
  const rnd = mulberry32(seed);
  // octahedron, subdivided once
  const V = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const F = [
    [0, 2, 4],
    [4, 2, 1],
    [1, 2, 5],
    [5, 2, 0],
    [0, 4, 3],
    [4, 1, 3],
    [1, 5, 3],
    [5, 0, 3],
  ];
  const mid = new Map();
  const midpoint = (a, b) => {
    const key = a < b ? a * 100 + b : b * 100 + a;
    if (mid.has(key)) return mid.get(key);
    const p = norm([V[a][0] + V[b][0], V[a][1] + V[b][1], V[a][2] + V[b][2]]);
    V.push(p);
    mid.set(key, V.length - 1);
    return V.length - 1;
  };
  const index = [];
  for (const f of F) {
    const ab = midpoint(f[0], f[1]);
    const bc = midpoint(f[1], f[2]);
    const ca = midpoint(f[2], f[0]);
    index.push(f[0], ab, ca, ab, f[1], bc, ca, bc, f[2], ab, bc, ca);
  }
  const positions = [];
  for (const p of V) {
    const k = 0.82 + 0.3 * rnd();
    positions.push(cx + p[0] * rx * k, cy + p[1] * ry * k, cz + p[2] * rz * k);
  }
  return orientOutward({ positions, index });
}

/**
 * A slot mark on a pipe: a thin strip wrapped part-way round the pipe.
 * axisPoint: centre of the pipe at the slot; t: unit axis; u, v: unit vectors
 * across the pipe; phi: centre angle from u toward v.
 */
export function arcSlot(axisPoint, t, u, v, phi, halfAngle, r0, r1, halfWidth, steps = 3) {
  const rings = [];
  for (let k = 0; k <= steps; k++) {
    const a = phi - halfAngle + (2 * halfAngle * k) / steps;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dir = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
    const pt = (r, w) => [
      axisPoint[0] + dir[0] * r + t[0] * w,
      axisPoint[1] + dir[1] * r + t[1] * w,
      axisPoint[2] + dir[2] * r + t[2] * w,
    ];
    rings.push([pt(r0, -halfWidth), pt(r1, -halfWidth), pt(r1, halfWidth), pt(r0, halfWidth)]);
  }
  return loft(rings);
}

// Small 2D helpers in the plan (x, z). Points are [x, z]. Pure.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

/** Signed area (positive when counter-clockwise with x right, z up). */
export function polygonArea(poly) {
  let a = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from p to segment a-b. */
export function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + t * dx;
  const qz = az + t * dz;
  return Math.hypot(px - qx, pz - qz);
}

/** Signed distance to a simple polygon: negative inside, positive outside. */
export function signedDistPolygon(x, z, poly) {
  let d = Infinity;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const di = distToSegment(x, z, a[0], a[1], b[0], b[1]);
    if (di < d) d = di;
  }
  return pointInPolygon(x, z, poly) ? -d : d;
}

/** Convex hull of points [x, z] (Andrew's monotone chain). Returns the corners in order, no repeats. */
export function convexHull(points) {
  const pts = points
    .map((p) => [p[0], p[1]])
    .sort((p, q) => p[0] - q[0] || p[1] - q[1])
    .filter((p, i, arr) => i === 0 || Math.abs(p[0] - arr[i - 1][0]) > 1e-9 || Math.abs(p[1] - arr[i - 1][1]) > 1e-9);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Keep the part of a convex polygon where a*x + b*z <= c. */
export function clipHalfPlane(poly, a, b, c) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    const fp = a * p[0] + b * p[1] - c;
    const fq = a * q[0] + b * q[1] - c;
    if (fp <= 0) out.push(p);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  // drop repeated points
  const res = [];
  for (const p of out) {
    const l = res[res.length - 1];
    if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1e-9) res.push(p);
  }
  if (res.length > 1) {
    const f = res[0];
    const l = res[res.length - 1];
    if (Math.hypot(l[0] - f[0], l[1] - f[1]) <= 1e-9) res.pop();
  }
  return res;
}

/** Convex polygon from half-planes [{a,b,c}] (a*x + b*z <= c), clipped to a big square. */
export function polygonFromHalfPlanes(planes, big = 1000) {
  let poly = [
    [-big, -big],
    [big, -big],
    [big, big],
    [-big, big],
  ];
  for (const h of planes) {
    poly = clipHalfPlane(poly, h.a, h.b, h.c);
    if (poly.length < 3) return [];
  }
  return poly;
}

/** Mitred offset of a simple polygon. delta > 0 moves edges outward. */
export function offsetPolygon(poly, delta) {
  const n = poly.length;
  const sign = polygonArea(poly) >= 0 ? 1 : -1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i + n - 1) % n];
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    let e1x = p1[0] - p0[0];
    let e1z = p1[1] - p0[1];
    let e2x = p2[0] - p1[0];
    let e2z = p2[1] - p1[1];
    const l1 = Math.hypot(e1x, e1z) || 1;
    const l2 = Math.hypot(e2x, e2z) || 1;
    e1x /= l1;
    e1z /= l1;
    e2x /= l2;
    e2z /= l2;
    // outward normals (for CCW: (dz, -dx))
    const n1x = sign * e1z;
    const n1z = -sign * e1x;
    const n2x = sign * e2z;
    const n2z = -sign * e2x;
    const k = 1 + n1x * n2x + n1z * n2z;
    const s = k > 0.05 ? delta / k : delta / 0.05;
    out.push([p1[0] + (n1x + n2x) * s, p1[1] + (n1z + n2z) * s]);
  }
  return out;
}

/** Points along a closed polygon, about `spacing` apart, each edge sampled with its ends. */
export function samplePolygon(poly, spacing, includeCorners = true) {
  const pts = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.max(1, Math.ceil(len / spacing));
    for (let k = includeCorners ? 0 : 1; k < m; k++) {
      const t = k / m;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return pts;
}

/** Points along an open segment (both ends included). */
export function sampleSegment(a, b, spacing) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const m = Math.max(1, Math.ceil(len / spacing));
  const pts = [];
  for (let k = 0; k <= m; k++) {
    const t = k / m;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return pts;
}

/**
 * Open polyline with a value at each node (for example a floor elevation),
 * with a fast nearest-point query.
 */
export class Polyline {
  /** @param {number[][]} pts [[x,z],...]  @param {number[]} [vals] */
  constructor(pts, vals = null) {
    this.pts = pts;
    this.vals = vals;
    const n = pts.length;
    this.n = n;
    this.s = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      this.s[i] = this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    this.length = n ? this.s[n - 1] : 0;
    // chunk bounding boxes
    const CH = 8;
    this.CH = CH;
    this.chunks = [];
    for (let i = 0; i < n - 1; i += CH) {
      let x0 = Infinity;
      let x1 = -Infinity;
      let z0 = Infinity;
      let z1 = -Infinity;
      const end = Math.min(n - 1, i + CH);
      for (let k = i; k <= end; k++) {
        const p = pts[k];
        if (p[0] < x0) x0 = p[0];
        if (p[0] > x1) x1 = p[0];
        if (p[1] < z0) z0 = p[1];
        if (p[1] > z1) z1 = p[1];
      }
      this.chunks.push([x0, x1, z0, z1, i, end]);
    }
    this.out = { d: Infinity, s: 0, i: 0, t: 0, side: 1, val: 0 };
  }

  /**
   * Nearest point within maxD. Returns the shared result object
   * { d, s, i, t, side, val } or null when nothing is that close.
   * side: +1 when the query point is on the left of the direction of travel
   * (cross(dir, p - q) > 0 in x-z), else -1.
   */
  nearest(x, z, maxD = Infinity) {
    const pts = this.pts;
    let best = maxD;
    let bi = -1;
    let bt = 0;
    for (const c of this.chunks) {
      if (x < c[0] - best || x > c[1] + best || z < c[2] - best || z > c[3] + best) continue;
      for (let i = c[4]; i < c[5]; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const l2 = dx * dx + dz * dz;
        let t = l2 > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz));
        if (d < best) {
          best = d;
          bi = i;
          bt = t;
        }
      }
    }
    if (bi < 0) return null;
    const a = pts[bi];
    const b = pts[bi + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const qx = a[0] + bt * dx;
    const qz = a[1] + bt * dz;
    const o = this.out;
    o.d = best;
    o.i = bi;
    o.t = bt;
    o.s = this.s[bi] + bt * (this.s[bi + 1] - this.s[bi]);
    o.side = dx * (z - qz) - dz * (x - qx) >= 0 ? 1 : -1;
    o.val = this.vals ? this.vals[bi] + bt * (this.vals[bi + 1] - this.vals[bi]) : 0;
    return o;
  }

  /** Point and value at station s: [x, z, val, dirx, dirz]. */
  at(s) {
    const n = this.n;
    if (n === 0) return [0, 0, 0, 0, 1];
    if (n === 1) return [this.pts[0][0], this.pts[0][1], this.vals ? this.vals[0] : 0, 0, 1];
    let i = 0;
    const S = this.s;
    if (s <= 0) i = 0;
    else if (s >= this.length) i = n - 2;
    else {
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (S[m] <= s) lo = m;
        else hi = m;
      }
      i = lo;
    }
    const a = this.pts[i];
    const b = this.pts[i + 1];
    const seg = S[i + 1] - S[i] || 1;
    const t = clamp((s - S[i]) / seg, 0, 1);
    const v = this.vals ? this.vals[i] + t * (this.vals[i + 1] - this.vals[i]) : 0;
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), v, (b[0] - a[0]) / seg, (b[1] - a[1]) / seg];
  }
}

/** Root of f on [lo, hi] by bisection (f(lo) and f(hi) should differ in sign). */
export function bisect(f, lo, hi, iters = 40) {
  let flo = f(lo);
  for (let i = 0; i < iters; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (flo < 0 === fm < 0) {
      lo = mid;
      flo = fm;
    } else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Distance from a point to an axis-aligned rectangle (0 inside). */
export function distToRect(x, z, x0, x1, z0, z1) {
  const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
  const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
  return Math.hypot(dx, dz);
}

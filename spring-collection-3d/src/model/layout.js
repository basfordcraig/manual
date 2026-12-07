// Layout: every derived number and the analytic surfaces, as pure functions of
// spec + site values + build state. No meshes here.
//
// Coordinates: 1 unit = 1 ft. +Y up, +Z downhill, +X to the right when looking
// uphill. Plan origin = the eye. y = 0 = original ground on the flat spot.

import { readSpec, resolveSite, siteInternal, designDims } from './spec-access.js';
import { normalizeState } from './state.js';
import { fillText, formatFeetInches, formatPercent } from './format.js';
import { makeTerrain } from './terrain.js';
import {
  Polyline,
  bisect,
  clamp,
  clipHalfPlane,
  distToRect,
  pointInPolygon,
  polygonFromHalfPlanes,
  convexHull,
  samplePolygon,
  signedDistPolygon,
} from './geom2d.js';
import { traceRunoff } from './flows.js';

/** Thin a 3D polyline: drop points that lie within `tol` of the line between the points kept. */
/**
 * Fill the hollows of a height grid: every cell is raised to the level water
 * would stand at before it spills to the edge of the grid (priority flood).
 * @param {Float64Array} hgt nx * nz heights, row by row
 * @returns {Float64Array} filled heights
 */
export function fillHollows(hgt, nx, nz) {
  const out = new Float64Array(hgt.length).fill(Infinity);
  const heapH = [];
  const heapC = [];
  const less = (a, b) => heapH[a] < heapH[b] || (heapH[a] === heapH[b] && heapC[a] < heapC[b]);
  const swap = (a, b) => {
    const th = heapH[a];
    const tc = heapC[a];
    heapH[a] = heapH[b];
    heapC[a] = heapC[b];
    heapH[b] = th;
    heapC[b] = tc;
  };
  const push = (v, c) => {
    let i = heapH.length;
    heapH.push(v);
    heapC.push(c);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!less(i, p)) break;
      swap(i, p);
      i = p;
    }
  };
  const pop = () => {
    const c = heapC[0];
    const n = heapH.length - 1;
    swap(0, n);
    heapH.pop();
    heapC.pop();
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && less(l, m)) m = l;
      if (r < n && less(r, m)) m = r;
      if (m === i) break;
      swap(i, m);
      i = m;
    }
    return c;
  };
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      if (i === 0 || k === 0 || i === nx - 1 || k === nz - 1) {
        out[k * nx + i] = hgt[k * nx + i];
        push(hgt[k * nx + i], k * nx + i);
      }
    }
  }
  while (heapH.length) {
    const c = pop();
    const i = c % nx;
    const k = (c - i) / nx;
    for (let dk = -1; dk <= 1; dk++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dk) continue;
        const ii = i + di;
        const kk = k + dk;
        if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
        const cc = kk * nx + ii;
        if (out[cc] !== Infinity) continue;
        out[cc] = hgt[cc] > out[c] ? hgt[cc] : out[c];
        push(out[cc], cc);
      }
    }
  }
  return out;
}

export function simplifyPolyline(points, tol = 0.01) {
  if (points.length <= 2) return points.slice();
  const keep = [points[0]];
  let anchor = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[anchor];
    const c = points[i + 1];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const l2 = ac[0] * ac[0] + ac[1] * ac[1] + ac[2] * ac[2] || 1;
    let ok = true;
    for (let j = anchor + 1; j <= i; j++) {
      const b = points[j];
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const t = (ab[0] * ac[0] + ab[1] * ac[1] + ab[2] * ac[2]) / l2;
      if (Math.hypot(ab[0] - ac[0] * t, ab[1] - ac[1] * t, ab[2] - ac[2] * t) > tol) {
        ok = false;
        break;
      }
    }
    if (!ok) {
      keep.push(points[i]);
      anchor = i;
    }
  }
  keep.push(points[points.length - 1]);
  return keep;
}

// Algorithm constants (not sizes of any part).
const EPS = 1e-9;

/**
 * @param {object} spec  spec/model-spec.json
 * @param {object} siteIn site values in the spec's units (see resolveSite)
 * @param {object} stateIn build state (see state.js); none = everything built
 * @param {object} [opts] { builtWrong } tests only: sizes of spec.dims drawn wrong
 *                 on purpose, not clamped (see designDims). The app never passes it.
 */
export function buildLayout(spec, siteIn, stateIn, opts) {
  const A = readSpec(spec);
  const site = resolveSite(spec, siteIn || {});
  const S = siteInternal(spec, site);
  const builtWrong = opts && opts.builtWrong && typeof opts.builtWrong === 'object' ? opts.builtWrong : null;
  const D = designDims(spec, site, builtWrong); // sizes the model is drawn with
  const W = A.drawn; // illustration-only sizes
  const state = normalizeState(stateIn);

  // ---------------------------------------------------------------- terrain
  const wE = S.cutWidthEye;
  const wD = S.cutWidthDownhill;
  const Lc = S.cutLength;
  const zOut = Lc;
  const zBenchEnd = zOut + S.benchLength;
  const zW = Math.min(S.eyeToWall, Lc - 1);
  const terrain = makeTerrain({
    zOut,
    zBenchEnd,
    hillSlope: S.hillSlope,
    slopeBelow: S.slopeBelowBench,
    rounding: W.terrainRounding,
    benchWidth: S.benchWidth,
    benchEase: W.benchEase,
    swaleDepth: S.swaleDepth,
    swaleWidth: S.swaleWidth,
    fadeUp: W.swaleFadeUphill,
    fadeDown: W.swaleFadeDownhill,
  });
  const O = terrain.O;
  const O00 = O(0, 0);
  const ts = S.tightSlope;
  const T0 = O00 - S.depthToTightAtEye;
  const Tplane = (z) => T0 - ts * z;

  // ------------------------------------------------------- pipes in the bed
  const gap = D.gravelAroundPipe;
  const dia = D.pipeDiameter;
  const rPipe = dia / 2;
  const pipeWall = W.pipeWallDrawn;
  const invW = Tplane(zW) + gap;
  const sC = Math.max(D.collectorFall, ts);
  const zCap = Math.min(gap, Math.max(0.05, zW - 0.5));
  const invertAt = (z) => invW + sC * (zW - z);
  const gT = invertAt(zCap) + dia + gap;
  const slope = Math.max(0.05, D.cutSideSlope);

  // ---------------------------------------------------------------- the cut
  const halfWidthAt = (z) => (wE + ((wD - wE) * z) / zOut) / 2;
  function makeCut(p) {
    if (!(p > 0)) return null;
    const zs = zOut * (1 - Math.min(1, p));
    const hs = halfWidthAt(zs);
    const hd = halfWidthAt(zOut);
    const floor = [
      [-hs, zs],
      [hs, zs],
      [hd, zOut],
      [-hd, zOut],
    ];
    const len = Math.hypot(hd - hs, zOut - zs) || 1;
    const nx = (zOut - zs) / len;
    const nz = -(hd - hs) / len;
    // signed distance outside each floor edge: sd = a*x + b*z - c
    const planes = [
      { a: 0, b: -1, c: -zs, name: 'uphill' },
      { a: nx, b: nz, c: nx * hs + nz * zs, name: 'right' },
      { a: 0, b: 1, c: zOut, name: 'downhill' },
      { a: -nx, b: nz, c: nx * hs + nz * zs, name: 'left' },
    ];
    const sdMax = (x, z) => {
      let m = -Infinity;
      for (let i = 0; i < 4; i++) {
        const pl = planes[i];
        const v = pl.a * x + pl.b * z - pl.c;
        if (v > m) m = v;
      }
      return m;
    };
    /** Cut surface: floor on the tight layer, banks sloped back (all planes, mitred corners). */
    const surf = (x, z) => {
      const m = sdMax(x, z);
      return Tplane(z) + (m > 0 ? m / slope : 0);
    };
    return { p, zs, floor, planes, surf, sdMax };
  }
  const cutD = makeCut(1); // the finished cut (design)
  const cutS = makeCut(state.cutProgress); // the cut as dug in this state

  /** Outline of the cut at a level (a convex polygon), pushed out by `off` feet. */
  function bankPlanes(cut, level, off) {
    return cut.planes.map((pl) => {
      const b = pl.b - ts * slope;
      const m = Math.hypot(pl.a, b);
      return { a: pl.a, b, c: pl.c + slope * (level - T0) + off * m };
    });
  }
  const bankPolygon = (cut, level, off) => polygonFromHalfPlanes(bankPlanes(cut, level, off));

  // ------------------------------------------------------------------- wall
  const ang = clamp(D.wingAngle, 0.2, 1.45);
  const sa = Math.sin(ang);
  const ca = Math.cos(ang);
  const cot = ca / sa;
  const th = D.wallThickness;
  const zWd = zW + th / sa; // apex of the downhill face
  const Gfull = bankPolygon(cutD, gT, 0); // the cut at wall-top level
  const wingU = (L) => [L * sa, zW - L * ca];
  const wingD = (L) => [L * sa + th * ca, zW - L * ca + th * sa];
  let wingLen = 3;
  if (Gfull.length >= 3) {
    const f = (L) => {
      const u = wingU(L);
      const d = wingD(L);
      return Math.max(signedDistPolygon(u[0], u[1], Gfull), signedDistPolygon(d[0], d[1], Gfull)) - D.wingEmbed;
    };
    let lo = 0.05;
    let hi = lo;
    let found = false;
    for (let L = 0.25; L <= 80; L += 0.25) {
      if (f(L) > 0) {
        hi = L;
        found = true;
        break;
      }
      lo = L;
    }
    wingLen = found ? bisect(f, lo, hi, 40) : 3;
  }
  const Ru = wingU(wingLen);
  const Rd = wingD(wingLen);
  const wallPoly = [[0, zW], Ru, Rd, [0, zWd], [-Rd[0], Rd[1]], [-Ru[0], Ru[1]]];
  const wallBox = {
    x0: -Math.max(Ru[0], Rd[0]) - 0.05,
    x1: Math.max(Ru[0], Rd[0]) + 0.05,
    z0: Math.min(Ru[1], Rd[1]) - 0.05,
    z1: zWd + 0.05,
  };
  const inWall = (x, z) =>
    x >= wallBox.x0 && x <= wallBox.x1 && z >= wallBox.z0 && z <= wallBox.z1 && pointInPolygon(x, z, wallPoly);
  const wallBottomAt = (z) => Tplane(z) - D.keyDepth;

  // ---------------------------------------------------- bed outlines (plan)
  const vPlanes = (zApex) => [
    { a: cot, b: 1, c: zApex },
    { a: -cot, b: 1, c: zApex },
  ];
  const clipV = (poly, zApex) => {
    let p = poly;
    for (const h of vPlanes(zApex)) p = p.length >= 3 ? clipHalfPlane(p, h.a, h.b, h.c) : p;
    return p;
  };
  const gravelPoly = clipV(Gfull, zW); // gravel-top outline
  const tuck = Math.max(0, D.membraneTuck);
  // The membrane lies over all of the gravel top and all of the wall top, the
  // wing ends that are set into the banks included, and runs on `tuck` further
  // into undisturbed soil. Its outline: the smallest convex outline round the
  // gravel top and the wall top, pushed out by the tuck on every edge but the
  // downhill face of the wall, where the membrane ends.
  const m1Planes = (() => {
    const fallback = [...bankPlanes(cutD, gT, tuck), ...vPlanes(zWd)];
    if (gravelPoly.length < 3) return fallback;
    const hull = convexHull([...gravelPoly, ...wallPoly]);
    if (hull.length < 3) return fallback;
    let cx = 0;
    let cz = 0;
    for (const q of hull) {
      cx += q[0] / hull.length;
      cz += q[1] / hull.length;
    }
    const onDownhillFace = (q) => Math.abs(q[1] + Math.abs(q[0]) * cot - zWd) < 1e-6;
    const planes = [];
    for (let i = 0; i < hull.length; i++) {
      const p0 = hull[i];
      const p1 = hull[(i + 1) % hull.length];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len < 1e-9) continue;
      let a = (p1[1] - p0[1]) / len;
      let b = -(p1[0] - p0[0]) / len;
      if (a * (cx - p0[0]) + b * (cz - p0[1]) > 0) {
        a = -a;
        b = -b;
      }
      const face = onDownhillFace(p0) && onDownhillFace(p1) && Math.abs(p0[0]) + Math.abs(p1[0]) > 1e-6 && p0[0] * p1[0] >= 0;
      planes.push({ a, b, c: a * p0[0] + b * p0[1] + (face ? 0 : tuck) });
    }
    return planes;
  })();
  const m1Poly = polygonFromHalfPlanes(m1Planes);
  const inM1 = (x, z) => {
    for (let i = 0; i < m1Planes.length; i++) {
      const h = m1Planes[i];
      if (h.a * x + h.b * z > h.c + EPS) return false;
    }
    return true;
  };
  const behindUphillFace = (x, z) => z + Math.abs(x) * cot < zW;
  const behindDownhillFace = (x, z) => z + Math.abs(x) * cot < zWd;
  const inGravel = (x, z) => behindUphillFace(x, z) && cutD.surf(x, z) <= gT + EPS;

  const tM = W.membraneDrawnThickness;
  const clayC = Math.max(0, D.clayCapThickness);
  const clayE = Math.min(clayC, W.clayCapEdgeThickness);
  const bedHalfAt = (z) => Math.max(0.5, halfWidthAt(clamp(z, 0, zOut)) + (gT - Tplane(z)) * slope);
  /** Top of the clay cap: thickest on the centre line, convex, sheds water to the sides. */
  const clayTop = (x, z) => {
    const u = clamp(Math.abs(x) / bedHalfAt(z), 0, 1);
    return gT + tM + clayE + (clayC - clayE) * (1 - u * u);
  };
  const inClay = (x, z) => behindDownhillFace(x, z) && cutD.surf(x, z) <= clayTop(x, z) + EPS;

  // ------------------------------------------------------------- the mound
  let maxOoverM1 = -Infinity;
  for (const p of samplePolygon(m1Poly, 0.5)) maxOoverM1 = Math.max(maxOoverM1, O(p[0], p[1]));
  if (!Number.isFinite(maxOoverM1)) maxOoverM1 = O00;
  const Ecrest = Math.max(gT + S.coverDepth, maxOoverM1);
  let zU = Infinity;
  for (const p of m1Poly) zU = Math.min(zU, p[1]);
  if (!Number.isFinite(zU)) zU = -1;
  let xu = 0;
  for (const p of m1Poly) if (Math.abs(p[1] - zU) < 1e-6) xu = Math.max(xu, Math.abs(p[0]));
  if (xu < 0.5) xu = Math.max(0.5, wE / 2);
  // The mound is a low ridge: level along its edge (Ecrest), crowned toward its
  // middle. The strip up the centre line carries the ridge back to the point
  // where the original ground on the centre line is as high as the ridge. From
  // that point the ridge runs level and the hollows on both sides of it fall
  // downhill, so runoff coming down the swale splits to both sides and nothing
  // ponds behind the mound. (A crown that dropped to zero across the uphill end
  // of the strip would leave a closed low spot there.)
  const ms = Math.max(0.25, D.moundSideSlope);
  const crown = W.moundCrown;
  const crownR = Math.max(1, xu);
  const crownAt = (din) => {
    const u = Math.min(1, Math.max(0, din) / crownR);
    return crown * (1 - (1 - u) * (1 - u));
  };
  const Eridge = Ecrest + crownAt(xu); // ridge level on the centre line of the strip
  const zTieLimit = -(W.siteUphill - 10);
  let zTie = zU;
  let tied = true; // does the ridge meet ground that is as high as itself?
  if (O(0, zU) < Eridge) {
    const g = (z) => O(0, z) - Eridge;
    tied = g(zTieLimit) >= 0;
    zTie = tied ? bisect(g, zTieLimit, zU, 50) : zTieLimit;
  }
  // spine region: the membrane footprint plus a strip up the centre line
  let spine = m1Poly.slice();
  let spineCrown = null; // the same outline with the strip carried on uphill: the crown is measured from this one
  if (zTie < zU - 0.05 && m1Poly.length >= 3) {
    let start = 0;
    let best = Infinity;
    m1Poly.forEach((p, i) => {
      const d = Math.hypot(p[0] - xu, p[1] - zU);
      if (d < best) {
        best = d;
        start = i;
      }
    });
    const ring = [];
    for (let k = 0; k < m1Poly.length; k++) ring.push(m1Poly[(start + k) % m1Poly.length]);
    spine = [...ring, [-xu, zTie], [xu, zTie]];
    if (tied) spineCrown = [...ring, [-xu, zTie - 4 * crownR], [xu, zTie - 4 * crownR]];
  }
  const spineBox = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const p of spine) {
    spineBox.x0 = Math.min(spineBox.x0, p[0]);
    spineBox.x1 = Math.max(spineBox.x1, p[0]);
    spineBox.z0 = Math.min(spineBox.z0, p[1]);
    spineBox.z1 = Math.max(spineBox.z1, p[1]);
  }
  /** Mound surface (or -Infinity where it cannot be above ground level `o`). */
  const moundAt = (x, z, o) => {
    if (spine.length < 3) return -Infinity;
    const reach = (Ecrest + crown - o) * ms;
    if (reach <= 0) return -Infinity;
    if (x < spineBox.x0 - reach || x > spineBox.x1 + reach || z < spineBox.z0 - reach || z > spineBox.z1 + reach)
      return -Infinity;
    return moundFull(x, z);
  };
  /** The mound surface carried on down its side slope, however far below the ground it is. */
  const moundFull = (x, z) => {
    const sd = signedDistPolygon(x, z, spine);
    if (sd <= 0) {
      // along the strip the uphill end does not count as an edge: the ridge stays level up to the tie-in
      const din = spineCrown && z < zU + crownR ? -signedDistPolygon(x, z, spineCrown) : -sd;
      return Ecrest + crownAt(din);
    }
    return Ecrest - sd / ms;
  };

  // ------------------------------------------------------------- spring box
  const bt = W.boxWallDrawn;
  const bL = D.boxInsideLength;
  const bWd = D.boxInsideWidth;
  const zBox0 = zW + S.boxDistance;
  const zBox1 = zBox0 + bL + 2 * bt;
  const bx1 = bWd / 2 + bt;
  const bx0 = -bx1;
  const boxRectPts = samplePolygon(
    [
      [bx0, zBox0],
      [bx1, zBox0],
      [bx1, zBox1],
      [bx0, zBox1],
    ],
    0.25,
  );
  // Soil is banked around the box so the ground falls away from the box wall on
  // every side: level Gpad at the wall, falling padFall across the pad width.
  const padW = W.boxPadWidth;
  const padFall = Math.max(0, W.boxPadFall || 0);
  let Gpad = -Infinity;
  for (const p of boxRectPts) {
    const o = O(p[0], p[1]);
    Gpad = Math.max(Gpad, o, moundAt(p[0], p[1], o));
  }
  if (padFall > 0) {
    for (let x = bx0 - padW; x <= bx1 + padW + 1e-9; x += 0.25) {
      for (let z = zBox0 - padW; z <= zBox1 + padW + 1e-9; z += 0.25) {
        const d = distToRect(x, z, bx0, bx1, zBox0, zBox1);
        if (d > padW) continue;
        const o = O(x, z);
        Gpad = Math.max(Gpad, Math.max(o, moundAt(x, z, o)) + padFall * d);
      }
    }
  }
  const rim = Gpad + D.boxTopAboveGround;
  const boxFloor = rim - S.boxHeight;
  const boxBottom = boxFloor - bt;
  const inletInvert = invW - S.boxFall;
  const overflowInvert = inletInvert - D.overflowBelowInlet;
  const supplyInvert = boxFloor + D.supplyOutletAboveFloor;
  const drainInvert = boxFloor;
  const waterLevel = overflowInvert;
  const waterDepth = Math.max(0, Math.min(waterLevel, rim) - boxFloor);
  const gallons = bL * bWd * waterDepth * D.gallonsPerCubicFoot;
  const inBoxOuter = (x, z) => x > bx0 && x < bx1 && z > zBox0 && z < zBox1;
  const padProfile = (d) => Gpad - padFall * Math.min(d, padW) - Math.max(0, d - padW) / ms;
  // The banked soil also fills any hollow it would otherwise leave against the
  // ground beside it (padHollow, worked out below once the ditch is known).
  let padHollow = null;
  const padAt = (x, z) => {
    const p = padProfile(distToRect(x, z, bx0, bx1, zBox0, zBox1));
    if (padHollow) {
      const h = padHollow(x, z);
      if (h > p) return h;
    }
    return p;
  };

  // ------------------------------------------------------------------ ditch
  const ditchDepth = D.ditchDepth;
  const dbw = W.ditchBottomWidth;
  const dss = Math.max(0.1, W.ditchSideSlope);
  const bermH = W.bermHeight;
  const bermHalf = bermH > 0 ? (ditchDepth * (dbw + ditchDepth * dss)) / bermH : 0; // dug soil piled up
  const bermC = dbw / 2 + ditchDepth * dss + bermHalf;
  const ditchCorridor = bermC + bermHalf + 0.5;
  function buildDitch(wrong) {
    const dd = D.ditchDistance;
    const half = W.ditchHalfSpan;
    const a0 = clamp(W.ditchArmAngle, 0, 1.2);
    const step = 1.5;
    const zMax = W.siteDownhill - 2 * W.siteEdgeMargin;
    const arms = [];
    for (const sgn of [1, -1]) {
      const pts = [];
      if (!wrong) {
        const R = half * W.ditchCornerShare;
        const c = Math.cos(a0);
        const s = Math.sin(a0);
        const xArc0 = Math.max(0, half - R * (1 - s));
        const L1 = xArc0 / c;
        const n1 = Math.max(1, Math.ceil(L1 / step));
        for (let k = 0; k < n1; k++) pts.push([(k / n1) * L1 * c, -dd + (k / n1) * L1 * s]);
        const ax = xArc0;
        const az = -dd + L1 * s;
        const cx = ax - R * s;
        const cz = az + R * c;
        const sweep = Math.PI / 2 - a0;
        const nA = Math.max(2, Math.ceil((R * sweep) / step));
        for (let k = 0; k <= nA; k++) {
          const t = a0 + (sweep * k) / nA;
          pts.push([cx + R * Math.sin(t), cz - R * Math.cos(t)]);
        }
        const zA = pts[pts.length - 1][1];
        const nS = Math.max(1, Math.ceil((zMax - zA) / step));
        for (let k = 1; k <= nS; k++) pts.push([half, zA + ((zMax - zA) * k) / nS]);
      } else {
        // The mistake: arms that lead downhill toward the centre line, aimed at the spring.
        const zAim = Math.min(zTie, zU) - W.wrongDitchAimBack;
        const from = [half, -dd];
        const to = [1.5, zAim];
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const n = Math.max(2, Math.ceil(len / step));
        for (let k = 0; k <= n; k++) pts.push([from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]);
      }
      // Floor: always falls, never ponds. Once an arm is below the spring box it
      // runs out to grade: the floor keeps its minimum fall while the ground
      // drops away faster, so the ditch gets shallower until its floor meets
      // the ground and the water runs out onto the hillside. (An arm that
      // simply stopped while still a full depth below the ground would end in a
      // blind pocket where the diverted runoff ponds.)
      const P = [[sgn * pts[0][0], pts[0][1]]];
      const F = [O(P[0][0], P[0][1]) - ditchDepth];
      let outfall = false;
      for (let k = 1; k < pts.length; k++) {
        const q = [sgn * pts[k][0], pts[k][1]];
        const a = P[P.length - 1];
        const dl = Math.hypot(q[0] - a[0], q[1] - a[1]);
        const f = Math.min(O(q[0], q[1]) - ditchDepth, F[F.length - 1] - W.ditchMinGrade * dl);
        P.push(q);
        F.push(f);
        if (!wrong && f < boxBottom - W.ditchEndBelowBox && q[1] > zBox1 + W.ditchEndPastBox) {
          outfall = true;
          break;
        }
      }
      let daylight = false;
      if (outfall) {
        const a = P[P.length - 2];
        const e = P[P.length - 1];
        const fe = F[F.length - 1];
        const len = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
        const ux = (e[0] - a[0]) / len;
        const uz = (e[1] - a[1]) / len;
        const sMax = uz > 1e-6 ? Math.max(0, (zMax - e[1]) / uz) : 0;
        const g = (t) => fe - W.ditchMinGrade * t - O(e[0] + ux * t, e[1] + uz * t); // >= 0: the floor has met the ground
        let sEnd = sMax;
        let t0 = 0;
        for (let t = 0.5; t <= sMax + 1e-9; t += 0.5) {
          if (g(t) >= 0) {
            sEnd = bisect(g, t0, t, 30);
            daylight = true;
            break;
          }
          t0 = t;
        }
        if (sEnd > 0.05) {
          P.push([e[0] + ux * sEnd, e[1] + uz * sEnd]);
          F.push(fe - W.ditchMinGrade * sEnd);
        }
      }
      const line = new Polyline(P, F);
      const dx0 = P[1][0] - P[0][0];
      arms.push({
        sign: sgn,
        line,
        points: P.map((p, i) => [p[0], F[i], p[1]]),
        floorY: F,
        endY: F[F.length - 1],
        end: [P[P.length - 1][0], F[F.length - 1], P[P.length - 1][1]],
        bermSide: dx0 >= 0 ? 1 : -1,
        daylight,
        endPocket: 0,
      });
    }
    // How deep water would stand at the end of each arm before it spills: from
    // the end, look out in every direction ahead and to the sides for the
    // lowest place where the groove meets the ground.
    for (const arm of arms) {
      const n = arm.points.length;
      const e = arm.points[n - 1];
      const a = arm.points[n - 2];
      const depth = O(e[0], e[2]) - e[1];
      if (!(depth > 1e-3)) continue;
      const len = Math.hypot(e[0] - a[0], e[2] - a[2]) || 1;
      const ux = (e[0] - a[0]) / len;
      const uz = (e[2] - a[2]) / len;
      const rMax = dbw / 2 + depth * dss + 6;
      let spill = Infinity;
      for (let i = -8; i <= 8; i++) {
        const ang = (i * Math.PI) / 16; // -90 to +90 degrees off the direction of the arm
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const rx = ux * c - uz * sn;
        const rz = uz * c + ux * sn;
        const groove = (r) => e[1] + Math.max(0, r - dbw / 2) / dss;
        const g = (r) => groove(r) - O(e[0] + rx * r, e[2] + rz * r); // >= 0: out of the groove
        let r0 = 0;
        for (let r = 0.1; r <= rMax; r += 0.1) {
          if (g(r) >= 0) {
            const rr = bisect(g, r0, r, 20);
            spill = Math.min(spill, Math.max(e[1], groove(rr)));
            break;
          }
          r0 = r;
        }
      }
      arm.endPocket = Number.isFinite(spill) ? Math.max(0, spill - e[1]) : depth;
    }
    const right = arms[0];
    const left = arms[1];
    const path = wrong
      ? [...right.line.pts, ...left.line.pts.slice().reverse()].map((p) => p.slice())
      : [...left.line.pts.slice(1).reverse(), ...right.line.pts].map((p) => p.slice());
    const high = wrong ? null : [0, right.floorY[0], -dd];
    return { arms, path, wrong, highPoint: high, apex: [0, -dd] };
  }
  const ditch = buildDitch(state.demo === 'ditchWrong');
  const ditchOut = { groove: Infinity, berm: 0 };
  /** Ditch groove level and berm height at a point (groove = Infinity away from the ditch). */
  const ditchAt = (x, z) => {
    let groove = Infinity;
    let berm = 0;
    for (let i = 0; i < ditch.arms.length; i++) {
      const arm = ditch.arms[i];
      const r = arm.line.nearest(x, z, ditchCorridor);
      if (!r) continue;
      const g = r.val + Math.max(0, r.d - dbw / 2) / dss;
      if (g < groove) groove = g;
      if (bermH > 0 && r.side === arm.bermSide && r.s > 0 && r.s < arm.line.length) {
        const taper = Math.min(1, (arm.line.length - r.s) / W.bermEndTaper);
        const hgt = bermH * Math.max(0, 1 - Math.abs(r.d - bermC) / bermHalf) * Math.max(0, taper);
        if (hgt > berm) berm = hgt;
      }
    }
    ditchOut.groove = groove;
    ditchOut.berm = berm;
    return ditchOut;
  };
  // the berm of one arm also wraps the high point: near s = 0 the other arm covers it.

  // -------------------------------------------- finished surface (design)
  /** Finished ground of the finished system, without the pad. */
  const FmFinal = (x, z) => {
    const o = O(x, z);
    return Math.max(o, moundAt(x, z, o));
  };
  // Soil banked around the box must not leave a low spot where water ponds
  // ("slope the ground away from the box on every side"). Where the banked soil
  // would shut in a hollow against the ground beside it, the hollow is filled
  // level with the place it would spill from. Worked out on a grid: fill the
  // hollows of the ground with and without the banked soil, and keep the ones
  // that are there only because of the banked soil.
  {
    const h = W.padHollowGrid;
    const reach = padW + W.padHollowReach;
    const gx0 = bx0 - reach;
    const gz0 = zBox0 - reach;
    const nx = Math.ceil((bx1 + reach - gx0) / h) + 1;
    const nz = Math.ceil((zBox1 + reach - gz0) / h) + 1;
    const bare = new Float64Array(nx * nz);
    const banked = new Float64Array(nx * nz);
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nx; i++) {
        const x = gx0 + i * h;
        const z = gz0 + k * h;
        const d = ditchAt(x, z);
        const o = O(x, z);
        const od = o < d.groove ? o : d.groove;
        const m = Math.max(od, moundAt(x, z, od));
        bare[k * nx + i] = m + d.berm;
        banked[k * nx + i] = (inBoxOuter(x, z) ? Math.max(m, Gpad) : Math.max(m, padProfile(distToRect(x, z, bx0, bx1, zBox0, zBox1)))) + d.berm;
      }
    }
    const fBare = fillHollows(bare, nx, nz);
    const fBanked = fillHollows(banked, nx, nz);
    const level = new Float64Array(nx * nz).fill(-Infinity);
    let any = false;
    for (let c = 0; c < level.length; c++) {
      if (fBanked[c] > banked[c] + W.padHollowTolerance && fBanked[c] > fBare[c] + W.padHollowTolerance) {
        level[c] = fBanked[c];
        any = true;
      }
    }
    if (any) {
      // One fill level for each grid square: the level of the hollow at its corners.
      // A square on the rim also has corners outside the hollow. Where the ground at
      // one of those is lower (the side the hollow spills to), the fill stops at that
      // ground: it never stands as a lip above the ground the water runs away over.
      const cell = new Float64Array(nx * nz).fill(-Infinity);
      for (let k = 0; k < nz - 1; k++) {
        for (let i = 0; i < nx - 1; i++) {
          const c = k * nx + i;
          let lv = -Infinity;
          let low = Infinity;
          for (const q of [c, c + 1, c + nx, c + nx + 1]) {
            if (level[q] > lv) lv = level[q];
            if (level[q] === -Infinity && banked[q] < low) low = banked[q];
          }
          cell[c] = Math.min(lv, low);
        }
      }
      padHollow = (x, z) => {
        const i = Math.floor((x - gx0) / h);
        const k = Math.floor((z - gz0) / h);
        if (i < 0 || k < 0 || i >= nx - 1 || k >= nz - 1) return -Infinity;
        return cell[k * nx + i];
      };
    }
  }
  /** Finished ground of the finished system. Inside the box outline: the pad level. */
  const Ffinal = (x, z) => {
    if (inBoxOuter(x, z)) return Gpad;
    let o = O(x, z);
    const d = ditchAt(x, z);
    const od = Math.min(o, d.groove);
    return Math.max(od, moundAt(x, z, od), padAt(x, z)) + d.berm;
  };

  // --------------------------------------------- pipes at the spring box
  const stubIn = W.pipeStubInside;
  const lead = W.pipeLeadOut;
  const fall = Math.max(0, D.pipeFallMin);
  const sideA = W.pipeSideAngle;
  const zIn1 = zBox1 - bt; // inner face of the downhill wall
  const sMaxSite = (x0, z0, dx, dz) => {
    // farthest run that stays inside the ground shown
    let s = W.daylightSearch;
    if (dz > 0) s = Math.min(s, (W.siteDownhill - W.siteEdgeMargin - z0) / dz);
    if (dx > 0) s = Math.min(s, (W.siteHalfWidth - W.siteEdgeMargin - x0) / dx);
    if (dx < 0) s = Math.min(s, (-W.siteHalfWidth + W.siteEdgeMargin - x0) / dx);
    return Math.max(1, s);
  };
  function runToDaylight(x0, z0, inv0, dirx, dirz, clearance) {
    const sMax = sMaxSite(x0, z0, dirx, dirz);
    const g = (s) => Ffinal(x0 + dirx * s, z0 + dirz * s) - (inv0 - fall * s - clearance);
    let found = false;
    let s0 = 0;
    let s1 = 0;
    if (g(0) <= 0) found = true;
    else {
      for (let s = 0.25; s <= sMax; s += 0.25) {
        if (g(s) <= 0) {
          s0 = s - 0.25;
          s1 = s;
          found = true;
          break;
        }
      }
    }
    const sDay = found ? (s1 > 0 ? bisect(g, s0, s1, 30) : 0) : sMax;
    return { found, sDay, sMax };
  }
  // overflow: left of centre, falls downhill-left to daylight, screened end, rock apron
  const rOv = W.overflowPipeDrawn / 2;
  const xOv = -bWd / 4;
  const ovStart = [xOv, zBox1 + lead];
  const ovDir = [-Math.sin(sideA), Math.cos(sideA)];
  const ovRun = runToDaylight(ovStart[0], ovStart[1], overflowInvert, ovDir[0], ovDir[1], 0);
  const ovEndS = ovRun.found ? Math.min(ovRun.sDay + W.pipeStubOut, Math.max(ovRun.sMax, ovRun.sDay)) : ovRun.sMax;
  const ovPt = (s) => [ovStart[0] + ovDir[0] * s, overflowInvert - fall * s + rOv, ovStart[1] + ovDir[1] * s];
  const overflow = {
    radius: rOv,
    invert: overflowInvert,
    points: [[xOv, overflowInvert + rOv, zIn1 - stubIn], [xOv, overflowInvert + rOv, zBox1 + lead], ovPt(ovEndS)],
    daylight: ovRun.found,
    daylightAt: ovPt(ovRun.sDay),
    end: ovPt(ovEndS),
    length: lead + ovEndS,
  };
  const apOff = W.rockApronSize / 6;
  overflow.apron = [overflow.end[0] + ovDir[0] * apOff, Ffinal(overflow.end[0] + ovDir[0] * apOff, overflow.end[2] + ovDir[1] * apOff), overflow.end[2] + ovDir[1] * apOff];
  // drain: right of centre, at the floor, valve outside the box, outfall above ground
  const rDr = W.drainPipeDrawn / 2;
  const xDr = bWd / 4;
  const valveZ = zBox1 + W.drainValveDistance;
  const drStart = [xDr, valveZ + lead];
  const drDir = [Math.sin(sideA), Math.cos(sideA)];
  const outfallClear = D.drainOutfallAboveGround;
  const drRun = runToDaylight(drStart[0], drStart[1], drainInvert, drDir[0], drDir[1], outfallClear);
  const drEndS = drRun.found ? drRun.sDay : drRun.sMax;
  const drPt = (s) => [drStart[0] + drDir[0] * s, drainInvert - fall * s + rDr, drStart[1] + drDir[1] * s];
  const drEnd = drPt(drEndS);
  const drain = {
    radius: rDr,
    invert: drainInvert,
    points: [[xDr, drainInvert + rDr, zIn1], [xDr, drainInvert + rDr, drStart[1]], drEnd],
    daylight: drRun.found,
    end: drEnd,
    outfallHeight: drEnd[1] - rDr - Ffinal(drEnd[0], drEnd[2]),
    valveAt: [xDr, drainInvert + rDr, valveZ],
  };
  // supply line: from the outlet, downhill, below frost depth, steady fall
  const rSu = D.supplyPipeDiameter / 2;
  const frost = S.frostDepth;
  let supplyPts = [];
  let minCover = Infinity;
  let outletCover = 0;
  {
    // The pipe is drawn as straight runs between stations, so each station is
    // set no higher than the frost line anywhere in the two runs that meet at
    // it. Then every straight run stays below frost depth, also where the
    // ground has a kink (the edge and the toe of the soil banked round the box).
    const run = Math.max(2, Math.min(W.supplyRunShown, W.siteDownhill - W.siteEdgeMargin - zBox1));
    const dzS = 0.25;
    const n = Math.max(2, Math.ceil(run / dzS));
    const sub = 5;
    const line = (z) => Ffinal(0, z) - frost - W.supplyCoverAllowance; // the pipe invert stays at or below this
    const zAt = (k) => zBox1 + (run * k) / n;
    const low = new Float64Array(n + 1).fill(Infinity); // lowest point of the frost line within one run either side
    for (let k = 0; k < n; k++) {
      let m = Infinity;
      for (let j = 0; j <= sub; j++) m = Math.min(m, line(zAt(k) + ((zAt(k + 1) - zAt(k)) * j) / sub));
      if (m < low[k]) low[k] = m;
      if (m < low[k + 1]) low[k + 1] = m;
    }
    let inv = supplyInvert;
    outletCover = Ffinal(0, zBox1) - supplyInvert;
    const pts = [[0, inv + rSu, zBox1]];
    for (let k = 1; k <= n; k++) {
      const dz = zAt(k) - zAt(k - 1);
      const want = Math.min(inv - fall * dz, low[k]);
      inv = Math.max(want, inv - dz); // never steeper than 1 to 1
      pts.push([0, inv + rSu, zAt(k)]);
    }
    supplyPts = simplifyPolyline(pts, 0.004);
    // cover as drawn: least depth of the pipe invert below finished ground along the straight runs
    for (let i = 0; i + 1 < supplyPts.length; i++) {
      const a = supplyPts[i];
      const c = supplyPts[i + 1];
      const m = Math.max(1, Math.ceil((c[2] - a[2]) / 0.05));
      for (let j = 0; j <= m; j++) {
        const t = j / m;
        const z = a[2] + (c[2] - a[2]) * t;
        const cover = Ffinal(0, z) - (a[1] + (c[1] - a[1]) * t - rSu);
        if (cover < minCover) minCover = cover;
      }
    }
  }
  const supplyLine = {
    radius: rSu,
    points: supplyPts,
    minCover,
    outletCover,
    end: supplyPts[supplyPts.length - 1],
  };

  // ------------------------------------------------------ temporary channel
  const cbw = W.channelBottomWidth;
  const css = Math.max(0.1, W.channelSideSlope);
  const solidGrade = S.boxFall / S.boxDistance;
  const solidInvAt = (z) => invW - solidGrade * (z - zW);
  function buildChannel(mode) {
    if (mode === 'none') return null;
    const grade = W.channelGrade;
    const zJoin = zBox0 - cbw;
    const under = pipeWall + 0.02;
    // Floor levels where each stage of the channel starts.
    // 'A' (before the pipe is laid): from the cut floor at the old outlet.
    // 'B' (the pipe is laid): the trench the solid pipe lies in, down to its open end.
    const fA0 = state.cutProgress > 0 ? Tplane(zOut) : O(0, zOut) - W.channelStartDepth;
    const zJA = Math.max(zOut, zJoin);
    const fAJ = fA0 - grade * (zJA - zOut);
    const fBEnd = solidInvAt(zBox0) - under;
    // One plan route for both stages: it swings clear of the box pit and of the
    // deeper trench the pipe will need, so stage B only deepens what stage A dug.
    const depthAtBox = Math.max(0.5, O(0, zBox0) - Math.min(fAJ, fBEnd));
    const xs = -(bx1 + cbw + depthAtBox * css + W.channelClearBox);
    /** Swing aside from (0, zJ) at level fJ, then on downhill to daylight. */
    const tail = (zJ, fJ, out) => {
      const p2 = [xs, zJ + W.channelSwingRun * Math.abs(xs)];
      const l2 = Math.hypot(p2[0], p2[1] - zJ);
      const f2 = fJ - grade * l2;
      out.push({ ax: 0, az: zJ, bx: p2[0], bz: p2[1], fa: fJ, fb: f2 });
      const lMax = Math.max(2, Math.min(W.daylightSearch, W.siteDownhill - W.siteEdgeMargin - p2[1]));
      let lEnd = lMax;
      let daylight = false;
      for (let l = 0.5; l <= lMax; l += 0.5) {
        if (f2 - grade * l >= O(xs, p2[1] + l) - 0.02) {
          lEnd = l;
          daylight = true;
          break;
        }
      }
      out.push({ ax: xs, az: p2[1], bx: xs, bz: p2[1] + lEnd, fa: f2, fb: f2 - grade * lEnd });
      return daylight;
    };
    const segsA = [];
    if (zJA > zOut) segsA.push({ ax: 0, az: zOut, bx: 0, bz: zJA, fa: fA0, fb: fAJ });
    const dayA = tail(zJA, fAJ, segsA);
    let own = segsA; // the segments the water runs in at this stage
    let segs = segsA;
    let daylight = dayA;
    if (mode === 'B') {
      const segsB = [{ ax: 0, az: zW, bx: 0, bz: zBox0, fa: solidInvAt(zW) - under, fb: fBEnd }];
      daylight = tail(Math.max(zW, zJoin), fBEnd, segsB);
      own = segsB;
      // what stage A dug stays dug: the ground is the lower of the two
      segs = [...segsB, ...segsA];
    }
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    let fMin = Infinity;
    for (const s of segs) {
      x0 = Math.min(x0, s.ax, s.bx);
      x1 = Math.max(x1, s.ax, s.bx);
      z0 = Math.min(z0, s.az, s.bz);
      z1 = Math.max(z1, s.az, s.bz);
      fMin = Math.min(fMin, s.fa, s.fb);
      s.dx = s.bx - s.ax;
      s.dz = s.bz - s.az;
      s.l2 = s.dx * s.dx + s.dz * s.dz || 1;
    }
    /** Channel surface: flat floor, sloped sides. */
    const surf = (x, z) => {
      let best = Infinity;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - (s.ax + t * s.dx), z - (s.az + t * s.dz));
        const v = s.fa + t * (s.fb - s.fa) + Math.max(0, d - cbw / 2) / css;
        if (v < best) best = v;
      }
      return best;
    };
    const points = [];
    for (const s of own) {
      if (!points.length) points.push([s.ax, s.fa, s.az]);
      points.push([s.bx, s.fb, s.bz]);
    }
    return { mode, segs, surf, points, daylight, end: points[points.length - 1], box: { x0, x1, z0, z1 }, fMin, start: points[0] };
  }
  const channel = buildChannel(state.channel);

  // -------------------------------------------- tight layer drawn thickness
  let maxPen = 0;
  {
    const pen = (x, y, z) => {
      const t = Math.min(Tplane(z), O(x, z));
      if (t - y > maxPen) maxPen = t - y;
    };
    pen(bx0, boxBottom, zBox0);
    pen(bx1, boxBottom, zBox1);
    pen(0, boxBottom, zBox1);
    for (const p of supplyPts) pen(p[0], p[1] - rSu - pipeWall, p[2]);
    pen(0, inletInvert - pipeWall, zBox0);
    pen(overflow.end[0], overflow.end[1] - rOv - pipeWall, overflow.end[2]);
    pen(drain.end[0], drain.end[1] - rDr - pipeWall, drain.end[2]);
    for (const arm of ditch.arms) for (const p of arm.points) pen(p[0], p[1], p[2]);
    pen(0, wallBottomAt(zWd), zWd);
  }
  const tightThick = Math.max(W.tightLayerDrawnThickness, maxPen + W.tightBandMargin);

  // ---------------------------------------------- the layer stack at a point
  const hasKey = state.keyTrench || state.wall;
  const d2 = D.secondMembraneDepth;
  const blocked = state.demo === 'pipeBlocked' || state.pipeOpen === false;
  /**
   * Fill `st` with every layer interface at (x, z) for this build state.
   * Layers are stacked in build order; each one's top is at least its bottom.
   * @param {boolean|string} useDitch false = the same ground with no ditch and no berm;
   *   'force' = with the ditch and berm even in a state where they are not dug yet
   */
  function stackAt(x, z, st, useDitch = true) {
    const o = O(x, z);
    let od = o;
    let berm = 0;
    if (useDitch && (state.ditch || useDitch === 'force')) {
      const d = ditchAt(x, z);
      if (d.groove < od) od = d.groove;
      berm = d.berm;
    }
    const tp = Tplane(z);
    const t0 = tp < o ? tp : o;
    let nat = od;
    if (cutS) {
      const c = cutS.surf(x, z);
      if (c < nat) nat = c;
    }
    let atChannel = false; // inside the open temporary channel (below the ground beside it)
    if (channel) {
      const b = channel.box;
      if (x > b.x0 - 12 && x < b.x1 + 12 && z > b.z0 - 12 && z < b.z1 + 12) {
        const c = channel.surf(x, z);
        if (c < od - 1e-9) atChannel = true;
        if (c < nat) nat = c;
      }
    }
    const inW = inWall(x, z);
    if (hasKey && inW) {
      const k = tp - D.keyDepth;
      if (k < nat) nat = k;
    }
    const inPit = state.box && inBoxOuter(x, z);
    const natPit = inPit && boxBottom < nat ? boxBottom : nat;
    st.o = o;
    st.od = od;
    st.nat = natPit;
    st.base = t0 - tightThick;
    st.tTop = t0 < natPit ? t0 : natPit;
    st.nLo = t0;
    st.nHi = natPit > t0 ? natPit : t0;

    let s = nat;
    if (state.wall && inW && gT > s) s = gT;
    // gravel bed (and water backed up behind a blocked wall, same region).
    // Where there is none, the layer closes at its own top level and not up on
    // the bank: so the edge of the gravel never stands higher than the gravel.
    const wT = gT - 0.02;
    st.gLo = s < gT ? s : gT;
    st.wLo = st.wHi = s < wT ? s : wT;
    const bankD = cutD.surf(x, z);
    const behU = z + Math.abs(x) * cot < zW;
    const behD = z + Math.abs(x) * cot < zWd;
    const inG = behU && bankD <= gT + EPS;
    if (inG && blocked && state.wall && wT > s) st.wHi = wT;
    if (state.gravel && inG && gT > s) s = gT;
    st.gHi = s < gT ? s : gT;
    // membrane over the gravel and the wall top
    const m1 = inM1(x, z);
    st.m1Lo = gT;
    st.m1Hi = gT;
    st.overM1 = gT; // the bank above the top of the membrane (not a body: used for the mesh)
    if (state.membrane1 && m1) {
      st.m1Hi = gT + tM;
      st.overM1 = s > gT + tM ? s : gT + tM;
      if (gT + tM > s) s = gT + tM;
    }
    // clay cap
    const ct = clayTop(x, z);
    if (state.clayCap && behD && bankD <= ct + EPS) {
      st.cLo = s;
      if (ct > s) s = ct;
      st.cHi = s;
    } else {
      // no clay here: it closes at its own top where the bank stands higher
      st.cLo = st.cHi = behD ? (s < ct ? s : ct) : state.membrane1 ? gT + tM : gT;
    }
    // fill target
    const mo = moundAt(x, z, od);
    let ft;
    // The fill comes up to the mound, or to the old ground where a hole was dug.
    // Only the temporary channel stays open beyond the toe of the mound: there
    // the fill ends in a steep temporary face.
    if (mo >= od) ft = mo;
    else if (atChannel) ft = od - W.fillFaceSteepness * (od - (mo === -Infinity && spine.length >= 3 ? moundFull(x, z) : mo));
    else ft = od;
    st.mTop = mo > od ? mo : od; // the mound over the ground beside it (not a body: used for the mesh)
    // lower fill
    st.flLo = s;
    if (state.fillLower && !inPit) {
      const v = ft - d2 - (m1 ? tM : 0);
      if (v > s) s = v;
    }
    st.flHi = s;
    // second membrane
    {
      const lo = Math.max(s, ft - d2 - tM);
      st.m2Lo = lo;
      st.m2Hi = lo;
      if (state.membrane2 && m1 && !inPit) {
        st.m2Hi = Math.max(lo, ft - d2);
        s = st.m2Hi;
      }
    }
    // top fill
    st.ftLo = s;
    if (state.fillTop && !inPit && ft > s) s = ft;
    st.ftHi = s;
    // soil banked around the box
    st.pLo = s;
    if (state.pad && state.box && !inPit) {
      const p = padAt(x, z);
      if (p > s) s = p;
    }
    st.pHi = s;
    st.bLo = s;
    st.bHi = s + berm;
    st.top = inPit ? Gpad : s + berm;
    return st;
  }
  const _st = {};
  const N = (x, z) => stackAt(x, z, _st).nat;
  const F = (x, z) => stackAt(x, z, _st).top;
  const FnoDitch = (x, z) => stackAt(x, z, _st, false).top;
  const T = (x, z) => {
    const tp = Tplane(z) - (hasKey && inWall(x, z) ? D.keyDepth : 0);
    return Math.min(tp, O(x, z));
  };

  // ------------------------------------------------------ pipes: polylines
  const collector = {
    radius: rPipe,
    zCap,
    slope: sC,
    points: [
      [0, invertAt(zCap) + rPipe, zCap],
      [0, invertAt(zW) + rPipe, zW],
    ],
    invertAt,
  };
  const solidPipe = {
    radius: rPipe,
    grade: solidGrade,
    points: [
      [0, invW + rPipe, zW],
      [0, inletInvert + rPipe, zBox0],
    ],
    invertAt: solidInvAt,
  };
  const inletPipe = {
    radius: rPipe,
    points: [
      [0, inletInvert + rPipe, zBox0],
      [0, solidInvAt(zBox0 + bt + stubIn) + rPipe, zBox0 + bt + stubIn],
    ],
  };

  // ------------------------------------------------------------ keep clear
  const zBoxMid = (zBox0 + zBox1) / 2;
  const keepR = D.keepClear;
  const keepOutline = [];
  {
    const n = 48;
    for (let k = 0; k <= n; k++) {
      const a = Math.PI + (Math.PI * k) / n; // around the eye (uphill half)
      keepOutline.push([keepR * Math.cos(a), keepR * Math.sin(a)]);
    }
    for (let k = 0; k <= n; k++) {
      const a = (Math.PI * k) / n; // around the box (downhill half)
      keepOutline.push([keepR * Math.cos(a), zBoxMid + keepR * Math.sin(a)]);
    }
    keepOutline.push(keepOutline[0].slice());
  }

  // ---------------------------------------------------------------- extents
  // the whole site: every body lies inside this box (the tight layer is the lowest thing drawn)
  let siteLow = Math.min(boxBottom, supplyLine.end[1] - rSu - pipeWall, overflow.end[1] - rOv - pipeWall, drain.end[1] - rDr - pipeWall);
  let siteHigh = Math.max(Ecrest + crown, rim + W.lidDrawnThickness + W.ventRiseDrawn);
  for (const x of [-W.siteHalfWidth, 0, W.siteHalfWidth]) {
    for (const z of [-W.siteUphill, W.siteDownhill]) {
      const o = O(x, z);
      siteLow = Math.min(siteLow, Math.min(Tplane(z), o) - tightThick);
      siteHigh = Math.max(siteHigh, o + bermH);
    }
  }
  const siteExt = {
    min: [-W.siteHalfWidth, siteLow - 2, -W.siteUphill],
    max: [W.siteHalfWidth, siteHigh + 2, W.siteDownhill],
  };
  const worksExt = {
    min: [Math.min(spineBox.x0, bx0) - 4, Math.min(wallBottomAt(zWd), boxBottom) - 1, Math.min(zTie, zU) - 3],
    max: [Math.max(spineBox.x1, bx1) + 4, Math.max(Ecrest + crown, rim) + 1.5, zBox1 + 8],
  };

  // Sizes the model draws at something other than the number in the data file.
  // Each says which case applies, in the data file's own words (dims[].asDrawn).
  const asDrawn = {};
  {
    const def = A.dimDefs.get('collectorFall') || {};
    const basis = ts > D.collectorFall + EPS ? 'tightLayer' : 'least';
    const words = (def.asDrawn && def.asDrawn[basis]) || {};
    const values = { fall: formatPercent(sC), least: formatPercent(D.collectorFall), tight: formatPercent(ts), gravel: formatFeetInches(gap) };
    asDrawn.collectorFall = {
      specId: 'collectorFall',
      basis, // 'tightLayer': the pipe follows the tight layer; 'least': the least fall drawn
      value: sC,
      least: D.collectorFall,
      text: fillText(words.text || '', values),
      note: fillText(words.note || '', values),
      values,
    };
  }

  const layout = {
    spec,
    site,
    state,
    asDrawn,
    S,
    D,
    W,
    builtWrong,
    rules: A.dims,
    zOut,
    zBenchEnd,
    zW,
    zWd,
    zCap,
    zBox0,
    zBox1,
    invW,
    gT,
    Ecrest,
    sC,
    O00,
    T0,
    tightThickness: tightThick,
    membraneThickness: tM,
    eye: cutS ? [0, Tplane(cutS.zs), cutS.zs] : [0, O(0, zOut), zOut],
    eyeFinal: [0, Tplane(0), 0],
    outlet: [0, O(0, zOut), zOut],
    ground: { O, T, N, F, Tplane, Ffinal, FmFinal, FnoDitch, h: terrain.h },
    terrain,
    stackAt,
    cut: {
      floor: cutS ? cutS.floor : [],
      floorFinal: cutD.floor,
      bankSlope: slope,
      progress: state.cutProgress,
      surf: cutS ? cutS.surf : null,
      surfFinal: cutD.surf,
      planes: cutS ? cutS.planes : [],
      planesFinal: cutD.planes,
      halfWidthAt,
      bankPolygon: (level, off = 0, final = true) => bankPolygon(final || !cutS ? cutD : cutS, level, off),
      state: cutS,
      design: cutD,
    },
    wall: {
      footprint: wallPoly,
      top: gT,
      bottomAt: wallBottomAt,
      thickness: th,
      wingAngle: ang,
      wingLength: wingLen,
      wingEnds: [
        [(Ru[0] + Rd[0]) / 2, (Ru[1] + Rd[1]) / 2],
        [-(Ru[0] + Rd[0]) / 2, (Ru[1] + Rd[1]) / 2],
      ],
      apex: [0, zW],
      apexDownhill: [0, zWd],
      inWall,
    },
    bed: {
      gravelOutline: gravelPoly,
      cutAtGravelTop: Gfull,
      membraneOutline: m1Poly,
      inM1,
      inGravel,
      inClay,
      clayTop,
      bedHalfAt,
      behindUphillFace,
      behindDownhillFace,
      tuck,
    },
    collector,
    solidPipe,
    inletPipe,
    box: {
      x0: bx0,
      x1: bx1,
      z0: zBox0,
      z1: zBox1,
      wall: bt,
      inside: { x0: -bWd / 2, x1: bWd / 2, z0: zBox0 + bt, z1: zBox1 - bt, length: bL, width: bWd },
      rim,
      floor: boxFloor,
      bottom: boxBottom,
      Gpad,
      padWidth: padW,
      padFall,
      padProfile,
      padAt,
      inletInvert,
      overflowInvert,
      supplyInvert,
      drainInvert,
      waterLevel,
      waterDepth,
      gallons,
      lidOverlap: D.lidOverlap,
      height: S.boxHeight,
      minHeight: D.boxMinHeight,
      inOuter: inBoxOuter,
    },
    overflow,
    drain,
    supplyLine,
    supplyOutlet: {
      radius: rSu,
      points: [
        [0, supplyInvert + rSu, zIn1 - stubIn],
        [0, supplyInvert + rSu, zBox1],
      ],
    },
    ditch: {
      path: ditch.path,
      arms: ditch.arms,
      floorProfile: ditch.arms.map((a) => a.points.map((p, i) => ({ s: a.line.s[i], y: p[1] }))),
      bermSide: 'downhill (site side)',
      wrong: ditch.wrong,
      apex: ditch.apex,
      highPoint: ditch.highPoint,
      depth: ditchDepth,
      bottomWidth: dbw,
      sideSlope: dss,
      bermHeight: bermH,
      bermCentre: bermC,
      bermHalf,
      corridor: ditchCorridor,
      at: ditchAt,
      dug: state.ditch,
      marked: state.ditchMarked || state.ditch,
    },
    channel,
    mound: {
      crestY: Ecrest,
      crown,
      spine,
      tieInZ: zTie,
      uphillEndZ: zU,
      halfWidthUphill: xu,
      sideSlope: ms,
      at: moundAt,
      heightAboveOldGround: 0,
    },
    keepClear: {
      radius: keepR,
      centreLine: [
        [0, 0],
        [0, zBoxMid],
      ],
      outline: keepOutline,
    },
    extents: { works: worksExt, site: siteExt },
    siteRect: { x0: -W.siteHalfWidth, x1: W.siteHalfWidth, z0: -W.siteUphill, z1: W.siteDownhill },
  };

  // how high the finished mound stands above the old ground
  {
    let hmax = 0;
    for (let z = Math.min(zTie, zU); z <= zWd + ms * 8; z += 0.5) {
      for (let x = 0; x <= spineBox.x1 + 2; x += 0.5) {
        const o = O(x, z);
        const m = moundAt(x, z, o);
        if (m - o > hmax) hmax = m - o;
      }
    }
    layout.mound.heightAboveOldGround = hmax;
  }
  // The soil cover over the gravel at its thinnest: the one cover number. Check 8,
  // the dimension line and the cards all read it from here.
  {
    let cover = Infinity;
    let at = [0, zW / 2];
    const samples = samplePolygon(gravelPoly, 0.4);
    for (let z = 0; z <= zW; z += 0.4) samples.push([0, z]);
    for (const p of samples) {
      const c = FmFinal(p[0], p[1]) - gT;
      if (c < cover) {
        cover = c;
        at = [p[0], p[1]];
      }
    }
    layout.mound.thinnestCover = { cover, at };
  }

  // runoff traces are computed on demand and cached (used by flows and by check 14)
  let runoffCache = null;
  layout.runoff = () => {
    if (!runoffCache) runoffCache = traceRunoff(layout);
    return runoffCache;
  };
  return layout;
}

// Layout: every derived number and the analytic surfaces, as pure functions of
// spec + site values + build state. No meshes here.
//
// Coordinates: 1 unit = 1 ft. +Y up, +Z downhill, +X to the right when looking
// uphill. Plan origin = the eye. y = 0 = original ground on the flat spot.

import { readSpec, resolveSite, siteInternal, designDims } from './spec-access.js';
import { normalizeState } from './state.js';
import { makeTerrain } from './terrain.js';
import {
  Polyline,
  bisect,
  clamp,
  clipHalfPlane,
  distToRect,
  pointInPolygon,
  polygonFromHalfPlanes,
  samplePolygon,
  signedDistPolygon,
} from './geom2d.js';
import { traceRunoff } from './flows.js';

// Algorithm constants (not sizes of any part).
const FILL_FACE_STEEPNESS = 4; // temporary fill face where fill meets a still-open trench
const EPS = 1e-9;

/**
 * @param {object} spec  spec/model-spec.json
 * @param {object} siteIn site values in the spec's units (see resolveSite)
 * @param {object} stateIn build state (see state.js); none = everything built
 */
export function buildLayout(spec, siteIn, stateIn) {
  const A = readSpec(spec);
  const site = resolveSite(spec, siteIn || {});
  const S = siteInternal(spec, site);
  const D = designDims(spec, site); // sizes the model is drawn with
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
  const m1Planes = [...bankPlanes(cutD, gT, tuck), ...vPlanes(zWd)];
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
  const zTieLimit = -(W.siteUphill - 10);
  let zTie = zU;
  if (O(0, zU) < Ecrest) {
    const g = (z) => O(0, z) - Ecrest;
    zTie = g(zTieLimit) < 0 ? zTieLimit : bisect(g, zTieLimit, zU, 50);
  }
  // spine region: the membrane footprint plus a strip up the centre line
  let spine = m1Poly.slice();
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
    spine = [];
    for (let k = 0; k < m1Poly.length; k++) spine.push(m1Poly[(start + k) % m1Poly.length]);
    spine.push([-xu, zTie], [xu, zTie]);
  }
  const spineBox = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const p of spine) {
    spineBox.x0 = Math.min(spineBox.x0, p[0]);
    spineBox.x1 = Math.max(spineBox.x1, p[0]);
    spineBox.z0 = Math.min(spineBox.z0, p[1]);
    spineBox.z1 = Math.max(spineBox.z1, p[1]);
  }
  const ms = Math.max(0.25, D.moundSideSlope);
  const crown = W.moundCrown;
  const crownR = Math.max(1, xu);
  /** Mound surface (or -Infinity where it cannot be above ground level `o`). */
  const moundAt = (x, z, o) => {
    if (spine.length < 3) return -Infinity;
    const reach = (Ecrest + crown - o) * ms;
    if (reach <= 0) return -Infinity;
    if (x < spineBox.x0 - reach || x > spineBox.x1 + reach || z < spineBox.z0 - reach || z > spineBox.z1 + reach)
      return -Infinity;
    const sd = signedDistPolygon(x, z, spine);
    if (sd <= 0) {
      const u = Math.min(1, -sd / crownR);
      return Ecrest + crown * (1 - (1 - u) * (1 - u));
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
  let Gpad = -Infinity;
  for (const p of boxRectPts) {
    const o = O(p[0], p[1]);
    Gpad = Math.max(Gpad, o, moundAt(p[0], p[1], o));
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
  const padW = W.boxPadWidth;
  const padAt = (x, z) => Gpad - Math.max(0, distToRect(x, z, bx0, bx1, zBox0, zBox1) - padW) / ms;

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
    const zMax = W.siteDownhill - 12;
    const arms = [];
    for (const sgn of [1, -1]) {
      const pts = [];
      if (!wrong) {
        const R = half * 0.45;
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
        const zAim = Math.min(zTie, zU) - 3;
        const from = [half, -dd];
        const to = [1.5, zAim];
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const n = Math.max(2, Math.ceil(len / step));
        for (let k = 0; k <= n; k++) pts.push([from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]);
      }
      // floor: always falls, never ponds
      const floor = [O(sgn * pts[0][0], pts[0][1]) - ditchDepth];
      let end = pts.length - 1;
      for (let k = 1; k < pts.length; k++) {
        const dl = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        floor.push(Math.min(O(sgn * pts[k][0], pts[k][1]) - ditchDepth, floor[k - 1] - W.ditchMinGrade * dl));
        if (!wrong && floor[k] < boxBottom - 0.05 && pts[k][1] > zBox1 + 2) {
          end = k;
          break;
        }
      }
      const P = pts.slice(0, end + 1).map((p) => [sgn * p[0], p[1]]);
      const F = floor.slice(0, end + 1);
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
      });
    }
    const right = arms[0];
    const left = arms[1];
    const path = wrong
      ? [...right.line.pts.map((p) => p.slice())]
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
        const taper = Math.min(1, (arm.line.length - r.s) / 3, r.s / 0.5 + 0.0);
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
    if (dz > 0) s = Math.min(s, (W.siteDownhill - 6 - z0) / dz);
    if (dx > 0) s = Math.min(s, (W.siteHalfWidth - 6 - x0) / dx);
    if (dx < 0) s = Math.min(s, (-W.siteHalfWidth + 6 - x0) / dx);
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
  overflow.apron = [overflow.end[0] + ovDir[0] * 0.5, Ffinal(overflow.end[0] + ovDir[0] * 0.5, overflow.end[2] + ovDir[1] * 0.5), overflow.end[2] + ovDir[1] * 0.5];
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
  const supplyPts = [];
  let minCover = Infinity;
  let outletCover = 0;
  {
    const run = Math.max(2, Math.min(W.supplyRunShown, W.siteDownhill - 6 - zBox1));
    const n = Math.max(2, Math.ceil(run / 1));
    let inv = supplyInvert;
    let prevZ = zBox1;
    outletCover = Ffinal(0, zBox1 + 0.02) - supplyInvert;
    for (let k = 0; k <= n; k++) {
      const z = zBox1 + (run * k) / n;
      if (k > 0) {
        const dz = z - prevZ;
        const want = Math.min(inv - fall * dz, Ffinal(0, z) - frost);
        inv = Math.max(want, inv - dz); // never steeper than 1 to 1
      }
      const cover = Ffinal(0, k === 0 ? z + 0.02 : z) - inv;
      if (cover < minCover) minCover = cover;
      supplyPts.push([0, inv + rSu, z]);
      prevZ = z;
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
    const segs = [];
    const grade = W.channelGrade;
    let zStart;
    let fStart;
    let fJoin;
    const zJoin = zBox0 - cbw;
    if (mode === 'B') {
      zStart = zW;
      const under = pipeWall + 0.02;
      fStart = solidInvAt(zStart) - under;
      const fEnd = solidInvAt(zBox0) - under;
      segs.push({ ax: 0, az: zStart, bx: 0, bz: zBox0, fa: fStart, fb: fEnd });
      fJoin = fEnd;
    } else {
      zStart = zOut;
      fStart = state.cutProgress > 0 ? Tplane(zOut) : O(0, zOut) - W.channelStartDepth;
      fJoin = fStart - grade * Math.max(0, zJoin - zStart);
      if (zJoin > zStart) segs.push({ ax: 0, az: zStart, bx: 0, bz: zJoin, fa: fStart, fb: fJoin });
    }
    const zJ = Math.max(zStart, zJoin);
    const depthAtBox = Math.max(0.5, O(0, zBox0) - fJoin);
    const xs = -(bx1 + cbw + depthAtBox * css + 0.5);
    const p2 = [xs, zJ + 0.4 * Math.abs(xs)];
    const l2 = Math.hypot(p2[0], p2[1] - zJ);
    const f2 = fJoin - grade * l2;
    segs.push({ ax: 0, az: zJ, bx: p2[0], bz: p2[1], fa: fJoin, fb: f2 });
    // on downhill to daylight
    const lMax = Math.max(2, Math.min(W.daylightSearch, W.siteDownhill - 8 - p2[1]));
    let lEnd = lMax;
    let daylight = false;
    for (let l = 0.5; l <= lMax; l += 0.5) {
      if (f2 - grade * l >= O(xs, p2[1] + l) - 0.02) {
        lEnd = l;
        daylight = true;
        break;
      }
    }
    segs.push({ ax: xs, az: p2[1], bx: xs, bz: p2[1] + lEnd, fa: f2, fb: f2 - grade * lEnd });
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
    for (const s of segs) {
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
  const openChannel = state.channel !== 'none';
  /**
   * Fill `st` with every layer interface at (x, z) for this build state.
   * Layers are stacked in build order; each one's top is at least its bottom.
   * @param {boolean} useDitch false = the same ground with no ditch and no berm
   */
  function stackAt(x, z, st, useDitch = true) {
    const o = O(x, z);
    let od = o;
    let berm = 0;
    if (useDitch && state.ditch) {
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
    if (channel) {
      const b = channel.box;
      if (x > b.x0 - 12 && x < b.x1 + 12 && z > b.z0 - 12 && z < b.z1 + 12) {
        const c = channel.surf(x, z);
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
    // gravel bed (and water backed up behind a blocked wall, same region)
    st.gLo = s;
    st.wLo = s;
    st.wHi = s;
    const bankD = cutD.surf(x, z);
    const behU = z + Math.abs(x) * cot < zW;
    const behD = z + Math.abs(x) * cot < zWd;
    const inG = behU && bankD <= gT + EPS;
    if (inG && blocked && state.wall && gT - 0.02 > s) st.wHi = gT - 0.02;
    if (state.gravel && inG && gT > s) s = gT;
    st.gHi = s;
    // membrane over the gravel and the wall top
    const m1 = inM1(x, z);
    st.m1Lo = gT;
    st.m1Hi = gT;
    if (state.membrane1 && m1) {
      st.m1Hi = gT + tM;
      if (gT + tM > s) s = gT + tM;
    }
    // clay cap
    if (state.clayCap && behD && bankD <= clayTop(x, z) + EPS) {
      st.cLo = s;
      const ct = clayTop(x, z);
      if (ct > s) s = ct;
      st.cHi = s;
    } else {
      st.cLo = st.cHi = behD ? s : Math.max(gT + tM, Math.min(s, gT + tM));
    }
    // fill target
    const mo = moundAt(x, z, od);
    let ft;
    if (!openChannel) ft = mo > od ? mo : od;
    else ft = mo >= od ? mo : od - FILL_FACE_STEEPNESS * (od - mo);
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
      keepOutline.push([keepR * Math.cos(a) * -1, keepR * Math.sin(a)]);
    }
    for (let k = 0; k <= n; k++) {
      const a = (Math.PI * k) / n; // around the box (downhill half)
      keepOutline.push([keepR * Math.cos(a) * -1, zBoxMid + keepR * Math.sin(a)]);
    }
  }

  // ---------------------------------------------------------------- extents
  const siteExt = {
    min: [-W.siteHalfWidth, Math.min(T0 - tightThick, boxBottom) - 2, -W.siteUphill],
    max: [W.siteHalfWidth, Math.max(Ecrest + crown, O(W.siteHalfWidth, -W.siteUphill)) + 2, W.siteDownhill],
  };
  const worksExt = {
    min: [Math.min(spineBox.x0, bx0) - 4, Math.min(wallBottomAt(zWd), boxBottom) - 1, Math.min(zTie, zU) - 3],
    max: [Math.max(spineBox.x1, bx1) + 4, Math.max(Ecrest + crown, rim) + 1.5, zBox1 + 8],
  };

  const layout = {
    spec,
    site,
    state,
    S,
    D,
    W,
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

  // runoff traces are computed on demand and cached (used by flows and by check 14)
  let runoffCache = null;
  layout.runoff = () => {
    if (!runoffCache) runoffCache = traceRunoff(layout);
    return runoffCache;
  };
  return layout;
}

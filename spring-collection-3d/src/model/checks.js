// The 15 geometry rules, measured on the layout, and the advisories. Pure.
//
// Each result is { id, pass, reasons, messages, values, parts }.
//   reasons : ids of the spec's failReasons that apply (empty when it passes)
//   messages: one { id, text, fallback } per reason; text is the sentence of that
//             reason in spec/model-spec.json. fallback is true only if the data
//             file has no sentence for the reason (then text is the check's
//             catch-all "fail" sentence); the tests keep that from happening.
//   values  : every {name} used by the spec's text templates, as a ready-to-show
//             string ("4 ft 6 in", "8%"), plus the measured numbers under names
//             ending in Ft (feet), Ratio (slope) or as plain booleans / counts.

import { readSpec, toInternal } from './spec-access.js';
import { formatFeetInches, formatPercent } from './format.js';
import { samplePolygon } from './geom2d.js';

const EPS = 1e-6;
const POND_TOL = 0.02; // a low spot shallower than this (about 1/4 in) does not count as ponding
const CUT_TOL = 0.01; // a cut into the tight layer, or a pipe above the ground, by less than this (about 1/8 in) does not count

/**
 * Sentences the data file does not carry. EMPTY, and it stays empty: every
 * failure reason and every advisory the kernel can return has its sentence in
 * spec/model-spec.json (checks[].failReasons, advisories[]). The export is kept
 * so nothing that imports it breaks. tests/checks.test.js sweeps the site
 * sliders and the build states and fails if a reason or a note comes back
 * without a sentence from the data file.
 */
export const TEXT_FALLBACKS = { failReasons: {}, advisories: [] };

/** Feet-and-inches text; a negative size reads "minus 6 in". */
function ff(v) {
  if (!Number.isFinite(v)) return '';
  if (v < 0 && Math.round(-v * 24) > 0) return `minus ${formatFeetInches(-v)}`;
  return formatFeetInches(Math.abs(v));
}

/** A small size to the nearest 1/4 in ("1 1/4 in"): pipe sizes come in quarters, and ff() rounds to halves. */
function ffQuarter(v) {
  if (!Number.isFinite(v)) return '';
  const q = Math.round(Math.abs(v) * 48);
  if (q === 0) return '0 in';
  const feet = Math.floor(q / 48);
  const whole = Math.floor((q - feet * 48) / 4);
  const frac = ['', '1/4', '1/2', '3/4'][q % 4];
  const inch = [whole > 0 ? String(whole) : '', frac].filter(Boolean).join(' ');
  return [feet > 0 ? `${feet} ft` : '', inch ? `${inch} in` : ''].filter(Boolean).join(' ');
}

/** Where something sits, from how far BELOW the other thing it is: "3 in below", "3 in above", "level with". */
function where(below) {
  if (!Number.isFinite(below)) return '';
  if (Math.round(Math.abs(below) * 24) === 0) return 'level with';
  return below > 0 ? `${formatFeetInches(below)} below` : `${formatFeetInches(-below)} above`;
}

/**
 * Downhill of the wall: how far the trench for the solid pipe and the pit for
 * the spring box go below the top of the tight layer (negative: they stay above
 * it), and how far the top of the pipe stands above the finished ground on its
 * way to the box (negative: it stays under the ground). One measurement, used
 * by checks 2 and 9 and by the heads-up notes that go with them.
 */
function downhillOfWall(L) {
  const Tp = L.ground.Tplane;
  const O = L.ground.O;
  const T = (x, z) => Math.min(Tp(z), O(x, z));
  const b = L.box;
  let trench = -Infinity;
  for (let k = 0; k <= 30; k++) {
    const z = L.zWd + ((L.zBox0 - L.zWd) * k) / 30;
    trench = Math.max(trench, T(0, z) - (L.solidPipe.invertAt(z) - L.W.pipeWallDrawn));
  }
  let pit = -Infinity;
  for (const p of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [0, (b.z0 + b.z1) / 2]]) {
    pit = Math.max(pit, T(p[0], p[1]) - b.bottom);
  }
  const top = L.D.pipeDiameter + L.W.pipeWallDrawn;
  let pipeUp = -Infinity;
  const n = Math.max(4, Math.ceil((L.zBox0 - L.zWd) / 0.25));
  for (let k = 0; k <= n; k++) {
    const z = L.zWd + ((L.zBox0 - L.zWd) * k) / n;
    pipeUp = Math.max(pipeUp, L.solidPipe.invertAt(z) + top - L.ground.Ffinal(0, z));
  }
  return { trench, pit, pipeUp };
}

/**
 * @param {object} spec
 * @param {object} site  (unused when a layout is given; kept for the API)
 * @param {object} layout from buildLayout
 * @returns {Array<{id:number, pass:boolean, reasons:string[], values:object, parts:string[]}>}
 */
export function evaluateChecks(spec, site, layout) {
  const L = layout;
  const A = readSpec(spec);
  const R = A.dims; // the manual's numbers
  const D = L.D; // the sizes the model is drawn with
  const S = L.S;
  const W = L.W;
  const Tp = L.ground.Tplane;
  const O = L.ground.O;
  const T = (x, z) => Math.min(Tp(z), O(x, z));
  const b = L.box;
  const dia = D.pipeDiameter;
  const out = [];
  const down = downhillOfWall(L);
  const specChecks = new Map();
  if (Array.isArray(spec && spec.checks)) for (const c of spec.checks) if (c && c.id != null) specChecks.set(c.id, c);
  const push = (id, why, values, parts) => {
    const reasons = Object.keys(why).filter((k) => why[k]);
    const sc = specChecks.get(id);
    // the sentence for each reason that applies comes from the data file
    const messages = reasons.map((r) => {
      const fromSpec = sc && Array.isArray(sc.failReasons) ? sc.failReasons.find((x) => x && x.id === r && typeof x.text === 'string' && x.text) : null;
      const fb = fromSpec ? null : (TEXT_FALLBACKS.failReasons[id] || []).find((x) => x.id === r);
      const text = fromSpec ? fromSpec.text : fb ? fb.text : sc && sc.fail ? sc.fail : '';
      return { id: r, text, fallback: !fromSpec };
    });
    out.push({ id, pass: reasons.length === 0, reasons, messages, values, parts: sc && Array.isArray(sc.parts) && sc.parts.length ? sc.parts.slice() : parts });
  };

  // 1. water enters the cut at least 3 ft below original ground, or on rock
  {
    const depth = L.O00 - L.T0;
    const min = R.minWaterEntryDepth;
    const rock = !!S.tightIsRock;
    push(1, { tooShallow: !(depth >= min - EPS || rock) }, { depth: ff(depth), min: ff(min), depthFt: depth, minFt: min, rock }, ['cut', 'eye', 'tightLayer']);
  }

  // 2. founded on the tight layer; nothing cuts into it except the key trench
  {
    let floorGap = 0;
    // the floor of the cut (and so the base of the gravel) lies on the tight layer
    for (let z = 0.05; z < L.zW; z += 0.25) {
      const hw = L.cut.halfWidthAt(z) * 0.95;
      for (const x of [0, hw, -hw]) floorGap = Math.max(floorGap, Math.abs(L.cut.surfFinal(x, z) - T(x, z)));
    }
    // the deepest part of the works other than the wall key: the collector pipe
    let below = 0;
    for (let k = 0; k <= 10; k++) {
      const z = L.zCap + ((L.zW - L.zCap) * k) / 10;
      below = Math.max(below, Tp(z) - (L.collector.invertAt(z) - W.pipeWallDrawn));
    }
    // The key is compared with the thickness the spec draws the tight layer at.
    // (The band itself is drawn deeper where a buried part needs it, so that
    // nothing sticks out of its underside; that is not what this rule is about.)
    const key = D.keyDepth;
    // Downhill of the wall the manual has no rule. The safer reading is taken:
    // the trench for the pipe to the box and the pit for the box stay out of
    // the tight layer too. (Not looked at: the trenches for the supply line,
    // the overflow and the drain below the box.)
    const thick = W.tightLayerDrawnThickness;
    const pitThrough = down.pit >= thick - EPS;
    push(
      2,
      {
        notOnTight: floorGap > 1e-6,
        cutsIntoTight: below > EPS,
        noKey: !(key > 0),
        keyThrough: key > 0 && key >= thick - EPS,
        trenchInTight: down.trench > CUT_TOL,
        pitInTight: down.pit > CUT_TOL && !pitThrough,
        pitThroughTight: pitThrough,
      },
      {
        keyDepth: ff(key),
        below: ff(below),
        trenchDepth: ff(Math.max(0, down.trench)),
        pitDepth: ff(Math.max(0, down.pit)),
        tightThickness: ff(thick),
        keyDepthFt: key,
        belowFt: below,
        floorGapFt: floorGap,
        trenchDepthFt: down.trench,
        pitDepthFt: down.pit,
        tightThicknessFt: thick,
        tightBandDrawnFt: L.tightThickness,
      },
      ['tightLayer', 'cut', 'gravelBed', 'keyTrench'],
    );
  }

  // 3. wall: a V with its point downhill, keyed in, top level with the gravel
  {
    const wingZ = Math.max(L.wall.wingEnds[0][1], L.wall.wingEnds[1][1]);
    const pointDownhill = L.zW > wingZ + EPS;
    let keyMin = Infinity;
    for (const p of samplePolygon(L.wall.footprint, 0.25)) keyMin = Math.min(keyMin, T(p[0], p[1]) - L.wall.bottomAt(p[1]));
    const topGap = Math.abs(L.wall.top - L.gT);
    push(
      3,
      { pointNotDownhill: !pointDownhill, notKeyed: !(keyMin > EPS), topNotLevel: !(topGap < 1e-6) },
      { keyDepth: ff(keyMin), keyWhere: where(keyMin), topGap: ff(topGap), keyDepthFt: keyMin, topGapFt: topGap, pointZFt: L.zW, wingZFt: wingZ, pointDownhill },
      ['cutoffWall', 'keyTrench', 'gravelBed'],
    );
  }

  // 4. at least 10 in of gravel around the collector pipe on every side
  {
    let below = Infinity;
    let above = Infinity;
    let side = Infinity;
    for (let k = 0; k <= 20; k++) {
      const z = L.zCap + ((L.zW - L.zCap) * k) / 20;
      const inv = L.collector.invertAt(z);
      below = Math.min(below, inv - Tp(z));
      above = Math.min(above, L.gT - inv - dia);
      side = Math.min(side, L.cut.halfWidthAt(z) - dia / 2);
    }
    const end = L.zCap; // from the capped end back to the foot of the uphill face
    const min = R.gravelAroundPipe;
    const have = Math.min(below, above, side, end);
    // Not counted, and said so: where the pipe runs into the point of the V the
    // wall's wings close in on it. This is how much of the pipe, measured back
    // from the wall, has less than the minimum of gravel between it and a wing.
    const nearWall = Math.min(L.zW - L.zCap, (min + dia / 2 + W.pipeWallDrawn) / Math.max(0.05, Math.sin(L.wall.wingAngle)));
    push(
      4,
      { tooLittleGravel: !(have >= min - EPS) },
      { have: ff(have), min: ff(min), nearWall: ff(nearWall), haveFt: have, minFt: min, belowFt: below, aboveFt: above, sideFt: side, endFt: end, nearWallFt: nearWall, below: ff(below), above: ff(above), side: ff(side), end: ff(end) },
      ['gravelBed', 'collectorPipe'],
    );
  }

  // 5. steady falls, no dips, no humps
  {
    const c = L.collector.points;
    const collectorFall = (c[0][1] - c[1][1]) / Math.max(1e-6, c[1][2] - c[0][2]);
    const s = L.solidPipe.points;
    const solidFall = (s[0][1] - s[1][1]) / Math.max(1e-6, s[1][2] - s[0][2]);
    const steady = (fn, z0, z1) => {
      let prev = fn(z0);
      for (let k = 1; k <= 12; k++) {
        const v = fn(z0 + ((z1 - z0) * k) / 12);
        if (!(v < prev)) return false;
        prev = v;
      }
      return true;
    };
    push(
      5,
      {
        collectorNotFalling: !(collectorFall > 1e-5 && steady(L.collector.invertAt, L.zCap, L.zW)),
        solidNotFalling: !(solidFall > 1e-5 && steady(L.solidPipe.invertAt, L.zW, L.zBox0)),
      },
      { collectorFall: formatPercent(collectorFall), solidFall: formatPercent(solidFall), collectorFallRatio: collectorFall, solidFallRatio: solidFall },
      ['collectorPipe', 'solidPipe'],
    );
  }

  // 6. never dam the spring: the pipe through the wall is open at every step
  {
    const steps = Array.isArray(spec && spec.steps) ? spec.steps : [];
    const missing = [];
    const noOverflow = [];
    let checked = 0;
    for (const st of steps) {
      const s = st && st.state;
      if (!s || !s.wall) continue;
      checked++;
      if (!(s.solidPipe && s.pipeOpen !== false)) missing.push(st.id);
      if (s.box && s.inlet && !s.overflow) noOverflow.push(st.id);
    }
    const s = L.state;
    const blocked = s.demo === 'pipeBlocked' || (s.wall && s.solidPipe && !s.pipeOpen);
    const missingNow = s.wall && !s.solidPipe;
    const noOverflowNow = s.wall && s.box && s.inlet && !s.overflow;
    push(
      6,
      { pipeMissingAtStep: missing.length > 0 || missingNow, pipeBlocked: blocked, boxWithoutOverflow: noOverflow.length > 0 || noOverflowNow },
      { stepsChecked: checked, badSteps: [...missing, ...noOverflow], blockedNow: !!blocked },
      ['solidPipe', 'cutoffWall'],
    );
  }

  // 7. the membrane covers the gravel and the wall top; edges end in undisturbed soil
  {
    const tuck = L.bed.tuck;
    const m1 = L.bed.membraneOutline;
    let coverMargin = Infinity;
    const n = m1.length;
    // distance inside the membrane outline for each point that must be covered
    for (const p of [...L.bed.gravelOutline, ...L.wall.footprint]) {
      let inside = Infinity;
      for (let i = 0; i < n; i++) {
        const a = m1[i];
        const c = m1[(i + 1) % n];
        const ex = c[0] - a[0];
        const ez = c[1] - a[1];
        const l = Math.hypot(ex, ez) || 1;
        // left of each edge = inside (the outline runs counter-clockwise)
        const d = (ex * (p[1] - a[1]) - ez * (p[0] - a[0])) / l;
        if (d < inside) inside = d;
      }
      if (inside < coverMargin) coverMargin = inside;
    }
    if (n < 3) coverMargin = -1;
    // soil over the tucked edges (sides and uphill end; not the edge on the wall's downhill face)
    let soilOverEdge = Infinity;
    const top = L.gT + L.membraneThickness;
    const cot = Math.cos(L.wall.wingAngle) / Math.sin(L.wall.wingAngle);
    for (const p of samplePolygon(m1, 0.25)) {
      if (p[1] + Math.abs(p[0]) * cot > L.zWd - 1e-4) continue;
      soilOverEdge = Math.min(soilOverEdge, O(p[0], p[1]) - top);
    }
    // an edge that comes out of the ground is not tucked into soil at all
    const reach = soilOverEdge > 0 ? tuck : Math.min(tuck, 0);
    push(
      7,
      { notCovered: !(coverMargin >= -1e-5), edgeNotInSoil: !(tuck > 0 && soilOverEdge > 0) },
      { tuck: ff(reach), tuckFt: reach, coverMarginFt: coverMargin, soilOverEdgeFt: soilOverEdge, soilOverEdge: ff(soilOverEdge) },
      ['membrane', 'gravelBed', 'cutoffWall'],
    );
  }

  // 8. 5 ft or more of cover over the gravel; second membrane 12 to 18 in down
  {
    const cover = L.mound.thinnestCover.cover; // the least cover over the gravel (layout.js)
    const min = R.coverMin;
    const def = A.dimDefs.get('secondMembraneDepth') || {};
    const d2 = D.secondMembraneDepth;
    const d2Min = toInternal(def.rangeMin ?? def.value, def.unit);
    const d2Max = toInternal(def.rangeMax ?? def.value, def.unit);
    push(
      8,
      { coverTooThin: !(cover >= min - EPS), secondMembraneDepth: !(d2 >= d2Min - EPS && d2 <= d2Max + EPS) },
      { cover: ff(cover), min: ff(min), depth: ff(d2), rangeMin: ff(d2Min), rangeMax: ff(d2Max), coverFt: cover, minFt: min, depthFt: d2, rangeMinFt: d2Min, rangeMaxFt: d2Max },
      ['soilCover', 'secondMembrane', 'gravelBed'],
    );
  }

  // 9. inlet below the collector; overflow below the inlet and the collector
  const inletBelow = L.invW - b.inletInvert; // below the lowest point of the collector pipe
  const overflowBelowInlet = b.inletInvert - b.overflowInvert;
  const overflowBelow = L.invW - b.overflowInvert;
  const overflowAboveFloor = b.overflowInvert - b.floor;
  const inletBelowRim = b.rim - (b.inletInvert + dia);
  const inletBelowFloor = !(overflowAboveFloor >= -EPS);
  const inletAboveRim = !(inletBelowRim >= -EPS);
  // The water stands at the overflow level, and the supply outlet leaves from
  // below it: the overflow must be above the top of the supply outlet.
  const waterOverOutlet = b.overflowInvert - (b.supplyInvert + D.supplyPipeDiameter);
  const outletAboveWater = !inletBelowFloor && !(waterOverOutlet >= -EPS);
  const boxFit = {
    inletBelowFt: inletBelow,
    overflowBelowInletFt: overflowBelowInlet,
    overflowBelowFt: overflowBelow,
    overflowAboveFloorFt: overflowAboveFloor,
    inletBelowRimFt: inletBelowRim,
    waterOverOutletFt: waterOverOutlet,
    waterOverOutlet: ff(waterOverOutlet),
    waterShort: ff(Math.max(0, -waterOverOutlet)),
  };
  // The pipe from the wall stays under the finished ground all the way to the
  // box. The manual has no rule for this: it is the model's own reading.
  const pipeOutOfGround = down.pipeUp > CUT_TOL;
  push(
    9,
    {
      inletNotBelowCollector: !(inletBelow > EPS),
      overflowNotBelowInlet: !(overflowBelowInlet > EPS),
      overflowNotBelowCollector: !(overflowBelow > EPS),
      inletBelowFloor,
      inletAboveRim,
      outletAboveWater,
      pipeOutOfGround,
    },
    {
      inletBelow: ff(Math.max(0, inletBelow)),
      overflowBelowInlet: ff(Math.max(0, overflowBelowInlet)),
      overflowBelow: ff(Math.max(0, overflowBelow)),
      inletWhere: where(inletBelow),
      overflowWhereInlet: where(overflowBelowInlet),
      overflowWhere: where(overflowBelow),
      pipeUp: ff(Math.max(0, down.pipeUp)),
      pipeUpFt: down.pipeUp,
      ...boxFit,
    },
    ['inlet', 'overflow', 'collectorPipe', 'springBox'],
  );

  // 10. supply outlet at least 6 in above the floor; drain at the floor
  {
    const have = b.supplyInvert - b.floor;
    const min = R.supplyOutletAboveFloor;
    const drainAboveFloor = b.drainInvert - b.floor;
    push(
      10,
      { outletTooLow: !(have >= min - EPS), drainNotAtFloor: !(Math.abs(drainAboveFloor) < 1e-6) },
      { have: ff(have), min: ff(min), haveFt: have, minFt: min, drainAboveFloorFt: drainAboveFloor },
      ['supplyOutlet', 'drain', 'springBox'],
    );
  }

  // 11. box top at least 1 ft above finished ground; lid overlaps 2 in or more
  {
    let ground = -Infinity;
    for (const p of samplePolygon([[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]], 0.25)) {
      ground = Math.max(ground, L.ground.Ffinal(p[0], p[1]));
    }
    const have = b.rim - ground;
    const min = R.boxTopAboveGround;
    const overlap = b.lidOverlap;
    const minOverlap = R.lidOverlap;
    push(
      11,
      { topTooLow: !(have >= min - EPS), lidOverlapTooSmall: !(overlap >= minOverlap - EPS) },
      { have: ff(have), min: ff(min), overlap: ff(overlap), minOverlap: ff(minOverlap), haveFt: have, minFt: min, overlapFt: overlap, minOverlapFt: minOverlap },
      ['springBox', 'lid'],
    );
  }

  // 12. supply outlet and the whole supply line below frost depth
  {
    const frost = S.frostDepth;
    const outletDepth = L.supplyLine.outletCover;
    const cover = L.supplyLine.minCover;
    push(
      12,
      { outletAboveFrost: !(outletDepth >= frost - EPS), lineAboveFrost: !(cover >= frost - EPS) },
      { outletDepth: ff(outletDepth), cover: ff(cover), frost: ff(frost), outletDepthFt: outletDepth, coverFt: cover, frostFt: frost, outletMarginFt: outletDepth - frost },
      ['supplyOutlet', 'supplyLine', 'boxFrostHeight'],
    );
  }

  // 13. overflow and drain reach daylight downhill; drain outfall 6 in above ground
  {
    const need = R.drainOutfallAboveGround;
    const h = L.drain.outfallHeight;
    push(
      13,
      { overflowNoDaylight: !L.overflow.daylight, drainNoDaylight: !L.drain.daylight, outfallHeight: !!L.drain.daylight && !(Math.abs(h - need) < 2e-3) },
      {
        outfall: ff(h),
        outfallWhere: where(-h),
        need: ff(need),
        search: ff(W.daylightSearch),
        outfallFt: h,
        needFt: need,
        searchFt: W.daylightSearch,
        overflowDaylight: !!L.overflow.daylight,
        drainDaylight: !!L.drain.daylight,
        overflowRunFt: L.overflow.length,
      },
      ['overflow', 'drain'],
    );
  }

  // 14. the diversion ditch carries runoff away from the spring
  {
    const dt = L.ditch;
    let high = null;
    let falls = true;
    let away = true;
    let bermSiteSide = true;
    let clearTight = Infinity;
    let endMax = -Infinity;
    let endPocket = 0;
    for (const arm of dt.arms) {
      endPocket = Math.max(endPocket, arm.endPocket || 0);
      const P = arm.points;
      for (let k = 0; k < P.length; k++) {
        if (!high || P[k][1] > high[1]) high = P[k];
        if (k > 0) {
          if (!(P[k][1] < P[k - 1][1])) falls = false;
          if (Math.abs(P[k][0]) < Math.abs(P[k - 1][0]) - 1e-6 || P[k][2] < P[k - 1][2] - 1e-6) away = false;
        }
        // above flowing groundwater, the whole length of the arm
        clearTight = Math.min(clearTight, P[k][1] - T(P[k][0], P[k][2]));
      }
      endMax = Math.max(endMax, arm.endY);
      // berm side: is the berm between the ditch and the site?
      const mid = arm.line.at(arm.line.length * 0.5);
      const nx = -mid[4] * arm.bermSide;
      const nz = mid[3] * arm.bermSide;
      const d0 = Math.hypot(mid[0], mid[1] - L.zW);
      const d1 = Math.hypot(mid[0] + nx * dt.bermCentre, mid[1] + nz * dt.bermCentre - L.zW);
      if (!(d1 < d0)) bermSiteSide = false;
    }
    const highAtCentre = !!high && Math.abs(high[0]) < 0.5;
    const distance = high ? -high[2] : 0;
    const min = R.ditchDistance;
    const endBelow = b.bottom - endMax;
    const traces = L.runoff().withDitch;
    const reached = traces.filter((t) => t.reachesWorks).length;
    const caught = traces.filter((t) => t.caught).length;
    push(
      14,
      {
        highPointTooClose: !(distance >= min - EPS),
        highPointNotTopCentre: !highAtCentre,
        lowSpot: !falls,
        armEndPonds: endPocket > POND_TOL,
        armTowardSpring: !away,
        armEndsTooHigh: !(endBelow > 0),
        bermWrongSide: !bermSiteSide,
        groundwater: !(clearTight > -CUT_TOL),
        runoffReachesSpring: reached > 0,
      },
      {
        distance: ff(distance),
        min: ff(min),
        endBelow: ff(Math.max(0, endBelow)),
        endWhere: where(endBelow),
        tightCut: ff(Math.max(0, -clearTight)),
        distanceFt: distance,
        minFt: min,
        endBelowFt: endBelow,
        endPocket: ff(endPocket),
        endPocketFt: endPocket,
        clearTightFt: clearTight,
        traces: traces.length,
        caught,
        reached,
        wrong: !!dt.wrong,
      },
      ['diversionDitch', 'springBox'],
    );
  }

  // 15. enough fall: the box can sit below the collector and the overflow reaches daylight
  push(
    15,
    { tooLittleFall: !(inletBelow > EPS && overflowBelow > EPS), overflowNoDaylight: !L.overflow.daylight },
    { inletBelow: ff(Math.max(0, inletBelow)), inletWhere: where(inletBelow), ...boxFit, overflowDaylight: !!L.overflow.daylight },
    ['springBox', 'inlet', 'overflow', 'collectorPipe'],
  );
  return out;
}

/**
 * Advisories shown under the checks (not rules). ids match spec.advisories;
 * `active` says whether to show it. Values: template strings + numbers (..Ft).
 * Each note is { id, active, values, level, text, more, check, showWhen,
 * question, parts, fallback }: the words all come from spec.advisories (more,
 * check, showWhen and question are null where the data file has none).
 * fallback is true only for a note the data file has no sentence for (its text
 * is then empty); the tests keep that from happening.
 */
export function buildNotes(layout) {
  const L = layout;
  const Tp = L.ground.Tplane;
  const O = L.ground.O;
  const T = (x, z) => Math.min(Tp(z), O(x, z));
  const b = L.box;
  const notes = [];
  // (a) downhill of the wall the pipe trench and box pit go into the tight layer
  const down = downhillOfWall(L);
  {
    const pipeDepth = Math.max(0, down.trench);
    const boxDepth = Math.max(0, down.pit);
    notes.push({
      id: 'tightUnderBox',
      active: pipeDepth > CUT_TOL || boxDepth > CUT_TOL,
      values: { boxDepth: ff(boxDepth), pipeDepth: ff(pipeDepth), frost: ff(L.S.frostDepth), boxDepthFt: boxDepth, pipeDepthFt: pipeDepth, frostFt: L.S.frostDepth },
    });
  }
  // (b) the mound stands this high above the old ground
  {
    const height = L.mound.heightAboveOldGround;
    notes.push({ id: 'moundHeight', active: height > 0.02, values: { height: ff(height), cover: ff(L.rules.coverMin), heightFt: height, coverFt: L.rules.coverMin } });
  }
  // (c) the placeholder numbers put the tight layer this far under the flat spot at the old outlet
  {
    const depth = 0 - Tp(L.zOut); // the flat spot is level 0
    notes.push({ id: 'tightAtOutlet', active: depth > 0, values: { depth: ff(Math.max(0, depth)), depthFt: depth } });
  }
  // the tight layer above the flat spot at the old outlet (the other way round from the note above)
  notes.push({ id: 'tightAboveOutlet', active: Tp(L.zOut) - O(0, L.zOut) > 0.02, values: { height: ff(Math.max(0, Tp(L.zOut) - O(0, L.zOut))), heightFt: Tp(L.zOut) - O(0, L.zOut) } });
  // the pipe from the wall above finished ground before it reaches the box
  notes.push({ id: 'pipeAboveGround', active: down.pipeUp > CUT_TOL, values: { height: ff(Math.max(0, down.pipeUp)), heightFt: down.pipeUp } });
  // the gravel and the wall standing above the original ground
  {
    let up = -Infinity;
    for (const p of [...samplePolygon(L.bed.gravelOutline, 0.25), ...samplePolygon(L.wall.footprint, 0.25)]) up = Math.max(up, L.gT - O(p[0], p[1]));
    if (!Number.isFinite(up)) up = 0;
    notes.push({ id: 'bedAboveGround', active: up > 0.02, values: { height: ff(Math.max(0, up)), heightFt: up } });
  }
  // the ditch arms meet the tight layer downhill of the spring box (placeholder slopes)
  {
    let into = 0;
    for (const arm of L.ditch.arms) for (const p of arm.points) if (p[2] > L.zBox1) into = Math.max(into, T(p[0], p[2]) - p[1]);
    notes.push({ id: 'ditchTightBelowBox', active: into > CUT_TOL, values: { depth: ff(into), depthFt: into } });
  }
  // The supply outlet leaves the box right at frost depth: check 12 passes (it
  // measures to the bottom of the pipe), but the top of the pipe is above the
  // frost line. No margin.
  {
    const frost = L.S.frostDepth;
    const cover = L.supplyLine.outletCover; // to the bottom of the pipe
    const pipe = L.D.supplyPipeDiameter;
    const topAbove = frost - (cover - pipe); // how far the top of the pipe is above the frost line
    notes.push({
      id: 'frostNoMargin',
      active: cover >= frost - EPS && topAbove > CUT_TOL,
      values: {
        cover: ff(cover),
        frost: ff(frost),
        topAbove: ffQuarter(Math.max(0, topAbove)),
        boxHeight: ff(L.S.boxHeight),
        top: ff(L.D.boxTopAboveGround),
        aboveFloor: ff(L.D.supplyOutletAboveFloor),
        coverFt: cover,
        frostFt: frost,
        topAboveFt: topAbove,
      },
    });
  }
  // the wall's wings end uphill of the eye: the V wraps right round the head of the cut
  {
    let zMin = Infinity;
    for (const p of L.wall.footprint) zMin = Math.min(zMin, p[1]);
    const past = -zMin;
    notes.push({ id: 'wingsPastEye', active: past > CUT_TOL, values: { past: ff(Math.max(0, past)), pastFt: past, eyeToWall: ff(L.zW) } });
  }
  // stored water
  notes.push({
    id: 'storage',
    active: b.waterDepth > 0,
    values: { gallonsText: `${Math.round(b.gallons)} gal`, waterDepth: ff(b.waterDepth), gallons: b.gallons, waterDepthFt: b.waterDepth },
  });
  // The data file's advisories, in its order. Each note brings its words from there.
  const specAdv = Array.isArray(L.spec && L.spec.advisories) ? L.spec.advisories : [];
  const have = new Set();
  const out = [];
  const str = (v) => (typeof v === 'string' && v ? v : null);
  const from = (n, a, fallback) => ({
    ...n,
    level: a.level || 'note',
    text: a.text || '',
    more: str(a.more),
    check: typeof a.check === 'number' ? a.check : null,
    showWhen: str(a.showWhen),
    question: str(a.question),
    parts: Array.isArray(a.parts) ? a.parts.slice() : [],
    fallback,
  });
  for (const a of specAdv) {
    const n = a && notes.find((x) => x.id === a.id);
    if (!n || have.has(a.id)) continue;
    have.add(a.id);
    out.push(from(n, a, !(typeof a.text === 'string' && a.text)));
  }
  // A note the data file has no sentence for: kept (so it cannot go missing
  // unseen) and marked. TEXT_FALLBACKS is empty, so its text is empty too.
  for (const n of notes) {
    if (have.has(n.id)) continue;
    const a = TEXT_FALLBACKS.advisories.find((x) => x.id === n.id) || {};
    out.push(from(n, a, true));
  }
  return out;
}

// Dimension lines, label anchors, markers and outlines. Pure.
// Every dimension carries the spec id it shows, that entry's status, and
// ready-to-show text in feet and inches.

import { readSpec, statusOf, entryOf } from './spec-access.js';
import { dimText, fillText, formatFeetInches } from './format.js';
import { bisect, clamp, signedDistPolygon } from './geom2d.js';

// Which statuses make a worked-out number least certain, most uncertain first.
const WEAKNESS = ['placeholder', 'craig', 'noNumber', 'judgment', 'drawn', 'published'];

/** The status of a worked-out size: that of its least certain input (spec ids). */
export function leastCertain(spec, ids) {
  let worst = null;
  for (const id of ids) {
    const st = statusOf(spec, id);
    const rank = WEAKNESS.indexOf(st);
    if (rank < 0) continue;
    if (worst === null || rank < worst) worst = rank;
  }
  return worst === null ? 'drawn' : WEAKNESS[worst];
}

export function buildDims(L) {
  const { spec, state, S, D } = L;
  const A = readSpec(spec);
  const rules = A.dims;
  const dims = [];
  const Tp = L.ground.Tplane;
  const O = L.ground.O;
  const b = L.box;
  /**
   * @param {string} id       dimension id
   * @param {string} partId   part it belongs to
   * @param {string} specId   spec entry (site or dims) it shows
   * @param {number[]} a,b    end points
   * @param {number[]} offset where the dimension line sits relative to a-b
   * @param {number} measured the size in the model (ft)
   * @param {string[]} needs  state keys that must be built for it to show
   * @param {object} [extra]  { from, to }: the two points the size is measured between, when the
   *                          line a-b is drawn away from them (a level line over sloping ground):
   *                          draw a witness line from `from` to a and from `to` to b. { note }.
   * The length of a-b is always the size shown (`measured`), except for a slope
   * ({ kind: 'slope' }): there the line a-b lies along the sloping thing and
   * `measured` is the slope itself, in the data file's own sense (slopeAs:
   * 'fallPerRun' = drop for each foot along, 'runPerRise' = feet out for each foot
   * up or down).
   * Every dimension carries `caution`: the data file's caution text for that
   * size, or null.
   */
  const add = (id, partId, specId, a, bb, offset, measured, needs = [], textOverride = null, extra = null) => {
    for (const k of needs) {
      if (k === 'cut') {
        if (!(state.cutProgress >= 1)) return;
      } else if (!state[k]) return;
    }
    const entry = entryOf(spec, specId);
    let text = textOverride;
    if (text === null) {
      if (entry && A.siteDefs.has(specId)) {
        // a site value: show it; add the manual's minimum when there is one
        const minId = entry.manualMinDim;
        text = minId && rules[minId] !== undefined ? dimText(measured, { bound: 'min' }, rules[minId]) : formatFeetInches(measured);
      } else if (entry) {
        const rule = rules[specId];
        text = dimText(measured, entry, entry.bound === 'min' || entry.bound === 'about' || entry.bound === 'max' ? rule : null);
      } else text = formatFeetInches(measured);
    }
    const caution = entry && typeof entry.caution === 'string' && entry.caution ? entry.caution : null;
    dims.push({ id, partId, specId, status: statusOf(spec, specId), a, b: bb, offset, text, measured, bound: entry ? entry.bound || null : null, caution, ...(extra || {}) });
  };

  const zCap = L.zCap;
  const zW = L.zW;
  const zm = (zCap + zW) / 2;
  const inv = L.collector.invertAt;
  const dia = D.pipeDiameter;
  const wE = S.cutWidthEye;
  const wD = S.cutWidthDownhill;
  const gT = L.gT;
  const tM = L.membraneThickness;

  // the cut
  // The depth shown is the site value (a placeholder until it is measured); the
  // manual's minimum is the number in brackets. So the line carries the site
  // value's status, not the published status of the minimum.
  add('waterEntryDepth', 'cut', 'depthToTightAtEye', [0, L.O00, 0], [0, L.T0, 0], [-(wE / 2 + 0.8), 0, 0], L.O00 - L.T0, ['cut']);
  add('cutWidthEye', 'cut', 'cutWidthEye', [-wE / 2, L.T0, 0], [wE / 2, L.T0, 0], [0, 0.4, -0.5], wE, ['cut']);
  add('cutWidthDownhill', 'cut', 'cutWidthDownhill', [-wD / 2, Tp(L.zOut), L.zOut], [wD / 2, Tp(L.zOut), L.zOut], [0, 0.4, 0.5], wD, ['cut']);
  // distances along the hill are level distances: drawn as level lines, with a witness line down to the floor
  add('cutLength', 'cut', 'cutLength', [0, L.T0, 0], [0, L.T0, L.zOut], [wD / 2 + 1.2, 0, 0], L.zOut, ['cut'], null, { from: [0, L.T0, 0], to: [0, Tp(L.zOut), L.zOut] });
  add('eyeToWall', 'cutoffWall', 'eyeToWall', [0, L.T0, 0], [0, L.T0, zW], [-(wD / 2 + 1.2), 0, 0], zW, ['cut', 'wall'], null, { from: [0, L.T0, 0], to: [0, Tp(zW), zW] });
  // key trench and wall
  const zk = (zW + L.zWd) / 2;
  add('keyDepth', 'keyTrench', 'keyDepth', [0, Tp(zk), zk], [0, L.wall.bottomAt(zk), zk], [0, 0, 0.9], D.keyDepth, ['keyTrench']);
  {
    const Lw = L.wall.wingLength * 0.55;
    const sa = Math.sin(L.wall.wingAngle);
    const ca = Math.cos(L.wall.wingAngle);
    const p = [Lw * sa, zW - Lw * ca];
    add('wallThickness', 'cutoffWall', 'wallThickness', [p[0], gT, p[1]], [p[0] + L.wall.thickness * ca, gT, p[1] + L.wall.thickness * sa], [0, 0.5, 0], L.wall.thickness, ['wall']);
  }
  // gravel and pipe
  add('gravelBelowPipe', 'gravelBed', 'gravelAroundPipe', [0, Tp(zCap), zCap], [0, inv(zCap), zCap], [0.6, 0, 0], inv(zCap) - Tp(zCap), ['gravel']);
  add('gravelAbovePipe', 'gravelBed', 'gravelAroundPipe', [0, inv(zCap) + dia, zCap], [0, gT, zCap], [0.6, 0, 0], gT - inv(zCap) - dia, ['gravel']);
  add('pipeSize', 'collectorPipe', 'pipeDiameter', [0, inv(zm), zm], [0, inv(zm) + dia, zm], [0.6, 0, 0], dia, ['collector']);
  // the fall the collector is drawn with (it follows the tight layer when that is steeper
  // than the least fall): a line along the pipe, with the data file's words for which it is
  {
    const ad = L.asDrawn.collectorFall;
    // Drawn following the tight layer, the fall shown IS the slope of the tight layer (a site value), so
    // the line carries that number's status; drawn at the least fall, it is the model's own default.
    const follows = ad.basis === 'tightLayer';
    const inputs = follows ? ['collectorFall', 'tightSlope'] : ['collectorFall'];
    add('collectorFall', 'collectorPipe', 'collectorFall', [0, inv(zCap), zCap], [0, inv(zW), zW], [-0.6, 0, 0], L.collector.slope, ['collector'], ad.text, {
      kind: 'slope',
      slopeAs: 'fallPerRun',
      basis: ad.basis,
      note: ad.note,
      ...(follows ? { derived: true, inputs, status: leastCertain(spec, inputs), ruleStatus: statusOf(spec, 'collectorFall') } : {}),
    });
  }
  // side slope of the cut: up the left bank, square to the foot of the bank, from the floor to the original ground
  {
    const pl = L.cut.planesFinal.find((p) => p.name === 'left');
    const m = L.cut.bankSlope;
    if (pl && m > 0) {
      const z0 = clamp(zm, 0.2, Math.max(0.3, L.zOut - 0.5));
      const x0 = -L.cut.halfWidthAt(z0);
      const at = (t) => [x0 + pl.a * t, z0 + pl.b * t];
      const over = (t) => { const p = at(t); return O(p[0], p[1]) - L.cut.surfFinal(p[0], p[1]); };
      const far = 60;
      const t1 = over(0) > 0 && over(far) < 0 ? bisect(over, 0, far, 50) : Math.min(far, Math.max(0.5, (L.O00 - L.T0) * m));
      const p1 = at(t1);
      const entry = entryOf(spec, 'cutSideSlope') || {};
      const text = fillText(entry.dimText || '', { run: formatFeetInches(m) });
      add('cutSideSlope', 'cut', 'cutSideSlope', [x0, Tp(z0), z0], [p1[0], L.cut.surfFinal(p1[0], p1[1]), p1[1]], [0, 0.4, 0], m, ['cut'], text, { kind: 'slope', slopeAs: 'runPerRise' });
    }
  }
  // membrane tuck: from the edge of the gravel top out into the bank
  {
    const zt = clamp(zCap + 0.8, 0.2, Math.max(0.3, zW - 1.5));
    const f = (x) => L.cut.surfFinal(x, zt) - gT;
    const xg = f(0) < 0 && f(60) > 0 ? bisect(f, 0, 60, 40) : L.bed.bedHalfAt(zt);
    add('membraneTuck', 'membrane', 'membraneTuck', [xg, gT + tM, zt], [xg + L.bed.tuck, gT + tM, zt], [0, 0.4, 0], L.bed.tuck, ['membrane1']);
  }
  {
    const zc = Math.min(zW - 0.3, zm + 0.8);
    add('clayCapThickness', 'clayCap', 'clayCapThickness', [0, gT + tM, zc], [0, L.bed.clayTop(0, zc), zc], [-0.6, 0, 0], L.bed.clayTop(0, zc) - gT - tM, ['clayCap']);
  }
  {
    const z2 = Math.max(0.2, zm - 0.8);
    const Fz = L.ground.FmFinal(0, z2);
    add('secondMembraneDepth', 'secondMembrane', 'secondMembraneDepth', [0, Fz - D.secondMembraneDepth, z2], [0, Fz, z2], [-0.6, 0, 0], D.secondMembraneDepth, ['membrane2', 'fillTop']);
    // Soil cover: ONE number, the cover at its thinnest spot over the gravel, the
    // same one check 8 compares with the manual's minimum. It is worked out from
    // the cover asked for and from the shape of the ground, so it carries the
    // status of its least certain input, not "Published": only the minimum in
    // brackets is the manual's number.
    const tc = L.mound.thinnestCover;
    const inputs = ['coverDepth', 'moundSideSlope', 'depthToTightAtEye', 'tightSlope', 'cutLength', 'eyeToWall', 'hillSlope', 'slopeBelowBench', 'benchLength', 'benchWidth', 'swaleDepth', 'swaleWidth'];
    const words = (entryOf(spec, 'coverDepth') || {}).dimText;
    const text = words ? fillText(words, { cover: formatFeetInches(tc.cover), min: formatFeetInches(rules.coverMin) }) : dimText(tc.cover, { bound: 'min' }, rules.coverMin);
    add('coverDepth', 'soilCover', 'coverDepth', [tc.at[0], gT, tc.at[1]], [tc.at[0], gT + tc.cover, tc.at[1]], [0.9, 0, 0], tc.cover, ['fillTop'], text, {
      derived: true,
      inputs,
      status: leastCertain(spec, inputs),
      ruleStatus: statusOf(spec, 'coverMin'),
    });
  }
  // side slope of the mounded cover: down its right side, square to its edge, from the edge of the top to the ground
  {
    const sp = L.mound.spine;
    const m = L.mound.sideSlope;
    const sd = (x, z) => signedDistPolygon(x, z, sp);
    if (sp.length >= 3 && m > 0 && sd(0, zm) < 0 && sd(200, zm) > 0) {
      const x0 = bisect((x) => sd(x, zm), 0, 200, 50);
      // outward direction, square to the edge of the mound top
      const h = 0.05;
      let nx = sd(x0 + h, zm) - sd(x0 - h, zm);
      let nz = sd(x0, zm + h) - sd(x0, zm - h);
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl;
      nz /= nl;
      const at = (t) => [x0 + nx * t, zm + nz * t];
      const top = L.Ecrest;
      const over = (t) => { const p = at(t); return top - t / m - O(p[0], p[1]); };
      const far = 80;
      const t1 = over(0) > 0 && over(far) < 0 ? bisect(over, 0, far, 50) : far;
      if (t1 > 0.25) {
        const p1 = at(t1);
        const entry = entryOf(spec, 'moundSideSlope') || {};
        const text = fillText(entry.dimText || '', { run: formatFeetInches(m) });
        add('moundSideSlope', 'soilCover', 'moundSideSlope', [x0, top, zm], [p1[0], top - t1 / m, p1[1]], [0, 0.5, 0], m, ['fillTop'], text, { kind: 'slope', slopeAs: 'runPerRise' });
      }
    }
  }
  // ditch
  {
    const dd = D.ditchDistance;
    const apexGround = O(0, -dd);
    const needs = state.ditch ? [] : ['ditchMarked'];
    // a level line above everything between the ditch and the eye in this state
    const stD = {};
    let yTop = apexGround;
    let yEye = L.O00;
    for (let k = 0; k <= 50; k++) {
      const top = L.stackAt(0, (-dd * k) / 50, stD).top;
      if (top > yTop) yTop = top;
      if (k === 0) yEye = top;
    }
    const yLine = yTop + 2;
    add('ditchDistance', 'diversionDitch', 'ditchDistance', [0, yLine, -dd], [0, yLine, 0], [0, 0, 0], dd, needs, null, { from: [0, apexGround, -dd], to: [0, yEye, 0] });
    if (!L.ditch.wrong) {
      const fl = L.ditch.arms[0].floorY[0];
      add('ditchDepth', 'diversionDitch', 'ditchDepth', [0, fl, -dd], [0, apexGround, -dd], [-1.5, 0, 0], apexGround - fl, ['ditch']);
    }
  }
  // spring box
  const zMid = (b.z0 + b.z1) / 2;
  add('boxInsideLength', 'springBox', 'boxInsideLength', [b.inside.x1, b.rim, b.inside.z0], [b.inside.x1, b.rim, b.inside.z1], [0.9, 0.5, 0], b.inside.length, ['box']);
  add('boxInsideWidth', 'springBox', 'boxInsideWidth', [b.inside.x0, b.rim, b.inside.z1], [b.inside.x1, b.rim, b.inside.z1], [0, 0.5, 0.9], b.inside.width, ['box']);
  add('boxHeight', 'boxFrostHeight', 'boxHeight', [b.x1, b.floor, zMid], [b.x1, b.rim, zMid], [1.4, 0, 0], b.rim - b.floor, ['box']);
  add('boxTopAboveGround', 'springBox', 'boxTopAboveGround', [b.x0, b.Gpad, zMid], [b.x0, b.rim, zMid], [-0.9, 0, 0], b.rim - b.Gpad, ['box']);
  add('lidOverlap', 'lid', 'lidOverlap', [b.x1 - 0.5, b.rim - b.lidOverlap, b.z1], [b.x1 - 0.5, b.rim, b.z1], [0, 0, 0.7], b.lidOverlap, ['box', 'lid']);
  add('supplyOutletAboveFloor', 'supplyOutlet', 'supplyOutletAboveFloor', [0, b.floor, b.inside.z1 - 0.4], [0, b.supplyInvert, b.inside.z1 - 0.4], [0.5, 0, 0], b.supplyInvert - b.floor, ['box', 'supply']);
  {
    const e = L.drain.end;
    const g = L.ground.Ffinal(e[0], e[2]);
    add('drainOutfallAboveGround', 'drain', 'drainOutfallAboveGround', [e[0], g, e[2]], [e[0], e[1] - L.drain.radius, e[2]], [0.6, 0, 0], L.drain.outfallHeight, ['box', 'drain']);
  }
  {
    // where the supply outlet leaves the box: from the finished ground there down to the
    // bottom of the inside of the pipe (this is the cover that check 12 compares with frost depth)
    const z = b.z1;
    const cover = L.supplyLine.outletCover;
    const g = b.supplyInvert + cover;
    const frost = S.frostDepth;
    const same = Math.abs(cover - frost) < 1 / 48;
    const words = (entryOf(spec, 'frostDepth') || {}).dimText || '';
    const text = same ? formatFeetInches(frost) : fillText(words, { cover: formatFeetInches(cover), frost: formatFeetInches(frost) });
    add('frostDepthAtOutlet', 'supplyLine', 'frostDepth', [0, g, z], [0, b.supplyInvert, z], [0.9, 0, 0.4], cover, ['box', 'supply'], text, { measuredTo: 'pipeInvert' });
  }
  add('boxDistance', 'solidPipe', 'boxDistance', [0, L.invW, zW], [0, L.invW, L.zBox0], [0, 0.6, 0], L.zBox0 - zW, ['solidPipe']);
  add('boxFall', 'solidPipe', 'boxFall', [0, L.invW, L.zBox0], [0, b.inletInvert, L.zBox0], [-0.8, 0, 0], L.invW - b.inletInvert, ['solidPipe']);
  // keep-clear zone
  {
    // a level line from the box out to the edge of the zone (only as far as the drawn site goes)
    const r = L.keepClear.radius;
    const x1 = Math.min(r, L.siteRect.x1 - 1);
    const y = Math.max(b.rim, O(x1, zMid)) + 3;
    const extra = { from: [0, b.rim, zMid], to: [x1, O(x1, zMid), zMid] };
    if (x1 < r - 1e-9) extra.cutShort = true; // the line stops at the edge of the site; the size shown is the full distance
    add('keepClear', 'keepClear', 'keepClear', [0, y, zMid], [x1, y, zMid], [0, 0, 0], r, ['keepClear'], null, extra);
  }
  return dims;
}

function bboxOfBodies(bodies, partId) {
  let box = null;
  for (const bd of bodies) {
    if (bd.partId !== partId || bd.ghost) continue;
    if (!box) box = { min: bd.bbox.min.slice(), max: bd.bbox.max.slice() };
    else {
      for (let i = 0; i < 3; i++) {
        box.min[i] = Math.min(box.min[i], bd.bbox.min[i]);
        box.max[i] = Math.max(box.max[i], bd.bbox.max[i]);
      }
    }
  }
  return box;
}
const boxAround = (pts, pad = 0.5) => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) {
    for (let i = 0; i < 3; i++) {
      if (p[i] < min[i]) min[i] = p[i];
      if (p[i] > max[i]) max[i] = p[i];
    }
  }
  return { min: min.map((v) => v - pad), max: max.map((v) => v + pad) };
};

/** Label / focus target for every part: a point and a bounding box. */
export function buildAnchors(L, bodies) {
  const Tp = L.ground.Tplane;
  const O = L.ground.O;
  const F = L.ground.F;
  const b = L.box;
  const zm = (L.zCap + L.zW) / 2;
  const zMid = (b.z0 + b.z1) / 2;
  const gT = L.gT;
  const tM = L.membraneThickness;
  const anchors = {};
  const stA = {};
  const surface = (x, z) => L.stackAt(x, z, stA).top;
  /** Every anchor point lies inside its own box; `below` = how far under the surface of this state it is. */
  const put = (partId, point, box, extra = null) => {
    const bb = { min: box.min.slice(), max: box.max.slice() };
    for (let i = 0; i < 3; i++) {
      if (point[i] < bb.min[i]) bb.min[i] = point[i];
      if (point[i] > bb.max[i]) bb.max[i] = point[i];
    }
    const below = Math.max(0, surface(point[0], point[2]) - point[1]);
    anchors[partId] = { point, bbox: bb, below, ...(extra || {}) };
  };
  const set = (partId, point, fallbackBox, extra = null) => put(partId, point, bboxOfBodies(bodies, partId) || fallbackBox || boxAround([point], 1.5), extra);
  const wE = L.S.cutWidthEye;
  const wD = L.S.cutWidthDownhill;
  const fl = L.cut.floorFinal;
  const bedBox = boxAround(
    [
      [-wD / 2 - 3, Tp(L.zOut) - 1, -3],
      [wD / 2 + 3, gT + 1, L.zOut + 2],
    ],
    0,
  );
  set('tightLayer', [wD / 2 + 2, Tp(L.zOut * 0.6), L.zOut * 0.6], bedBox);
  set('eye', [L.eye[0], L.eye[1] + 0.15, L.eye[2]], boxAround([L.eye], 1.5));
  set('cut', [0, Tp(L.zOut * 0.75) + 0.05, L.zOut * 0.75], boxAround(fl.map((p) => [p[0], Tp(p[1]), p[1]]).concat([[0, O(0, 0), 0]]), 1));
  {
    const fp = L.wall.footprint;
    const zk = (L.zW + L.zWd) / 2;
    set('keyTrench', [0, L.wall.bottomAt(zk), zk], boxAround(fp.map((p) => [p[0], L.wall.bottomAt(p[1]), p[1]]).concat(fp.map((p) => [p[0], Tp(p[1]), p[1]])), 0.3));
    set('cutoffWall', [0, gT, zk], boxAround(fp.map((p) => [p[0], L.wall.bottomAt(p[1]), p[1]]).concat(fp.map((p) => [p[0], gT, p[1]])), 0.2));
  }
  {
    const s = L.solidPipe.points;
    set('solidPipe', [0, (s[0][1] + s[1][1]) / 2, (s[0][2] + s[1][2]) / 2], boxAround(s, 0.5));
    const c = L.collector.points;
    set('collectorPipe', [0, (c[0][1] + c[1][1]) / 2, zm], boxAround(c, 0.5));
  }
  const gp = L.bed.gravelOutline;
  set('gravelBed', [0, gT, zm], gp.length ? boxAround(gp.map((p) => [p[0], gT, p[1]]).concat([[0, Tp(zm), zm]]), 0.2) : bedBox);
  const mp = L.bed.membraneOutline;
  const mBox = mp.length ? boxAround(mp.map((p) => [p[0], gT, p[1]]), 0.2) : bedBox;
  set('membrane', [L.bed.bedHalfAt(zm) * 0.7, gT + tM, zm], mBox);
  set('clayCap', [0, L.bed.clayTop(0, zm), zm], mBox);
  {
    const Fz = L.ground.FmFinal(0, zm);
    set('secondMembrane', [0, Fz - L.D.secondMembraneDepth, zm], mBox);
    const sp = L.mound.spine;
    set('soilCover', [0, Fz, zm], sp.length ? boxAround(sp.map((p) => [p[0], L.Ecrest, p[1]]).concat([[0, gT, zm]]), 1) : bedBox);
  }
  // groundwater: the water on the tight layer coming to the eye, and the bed that collects it
  // (not the water bodies: water in the supply line runs far down the hill)
  put('groundwater', [0, Tp(-8) + 0.1, -8], boxAround([[-9, Tp(-30), -30], [9, Tp(L.zW) - 0.5, L.zW], [0, gT, 0]], 0.3));
  if (L.channel) {
    const p = L.channel.points;
    const mid = p[Math.min(p.length - 1, 1)];
    set('tempChannel', [mid[0], mid[1], mid[2]], boxAround(p, 2));
  } else {
    // no channel in this state: the place where it runs, on the surface
    const z = L.zOut + 3;
    set('tempChannel', [0, surface(0, z), z], boxAround([[0, surface(0, L.zOut), L.zOut], [0, surface(0, L.zBox0), L.zBox0]], 2), { absent: true });
  }
  {
    const pts = [];
    for (const arm of L.ditch.arms) for (const p of arm.points) pts.push(p);
    const hp = L.ditch.arms[0].points[0];
    put('diversionDitch', L.ditch.wrong ? hp.slice() : [0, hp[1] + L.ditch.depth, hp[2]], boxAround(pts, 3));
  }
  const boxBB = { min: [b.x0, b.bottom, b.z0], max: [b.x1, b.rim, b.z1] };
  set('springBox', [0, b.rim, zMid], boxBB);
  put('boxFrostHeight', [b.x1, (b.floor + b.rim - b.minHeight) / 2, zMid], boxBB);
  set('lid', [0, b.rim + L.W.lidDrawnThickness, zMid], { min: [b.x0, b.rim - 0.3, b.z0], max: [b.x1, b.rim + 0.3, b.z1] });
  {
    const ip = L.inletPipe.points;
    set('inlet', ip[0].slice(), boxAround(ip, 0.5));
    const ov = L.overflow.points;
    set('overflow', ov[2].slice(), boxAround(ov, 0.5));
    const so = L.supplyOutlet.points;
    set('supplyOutlet', so[1].slice(), boxAround(so, 0.5));
    set('drain', L.drain.valveAt.slice(), boxAround(L.drain.points, 0.5));
    set('vent', [b.inside.width / 4, b.rim + L.W.ventRiseDrawn, zMid - b.inside.length / 4], boxAround([[b.inside.width / 4, b.rim + L.W.ventRiseDrawn, zMid - b.inside.length / 4]], 0.6));
    const sl = L.supplyLine.points;
    const m = sl[Math.floor(sl.length / 3)];
    set('supplyLine', m.slice(), boxAround(sl, 0.5));
  }
  {
    const r = L.keepClear.radius;
    const R = L.siteRect;
    const x = Math.min(r, R.x1 - 1);
    // the box takes in the ground of the whole zone (as far as the drawn site goes)
    const x0 = Math.max(R.x0, -r);
    const x1 = Math.min(R.x1, r);
    const z0 = Math.max(R.z0, zMid - r);
    const z1 = Math.min(R.z1, zMid + r);
    let yLo = b.bottom;
    let yHi = L.Ecrest;
    for (let i = 0; i <= 8; i++) {
      for (let k = 0; k <= 8; k++) {
        const px = x0 + ((x1 - x0) * i) / 8;
        const pz = z0 + ((z1 - z0) * k) / 8;
        if (Math.hypot(px, pz - zMid) > r + 1e-9) continue;
        const g = O(px, pz);
        if (g < yLo) yLo = g;
        if (g > yHi) yHi = g;
      }
    }
    const pz = Math.max(R.z0 + 1, zMid - x * 0.7);
    put('keepClear', [x * 0.7, F(x * 0.7, pz), pz], { min: [x0, yLo, z0], max: [x1, yHi, z1] });
  }
  set('nativeSoil', [wD / 2 + 6, O(wD / 2 + 6, L.zOut * 0.5), L.zOut * 0.5]);
  put('runoff', [0, O(0, -(L.D.ditchDistance + 12)), -(L.D.ditchDistance + 12)], boxAround([[-40, O(0, -90), -90], [40, O(0, 0), 0]], 0));
  void wE;
  return anchors;
}

/** Point markers (the eye, old outlet, high point of the ditch, "To the house", ...). */
export function buildMarkers(L) {
  const { state } = L;
  const O = L.ground.O;
  const b = L.box;
  const out = [];
  // the words on the markers come from the data file (spec.markers)
  const words = (L.spec && L.spec.markers) || {};
  const say = (key) => (typeof words[key] === 'string' ? words[key] : '');
  const mk = (id, partId, kind, point, text) => out.push({ id, partId, kind, point, text });
  mk('eye', 'eye', 'eye', [L.eye[0], L.eye[1] + 0.1, L.eye[2]], say(state.cutProgress > 0 ? 'eye' : 'eyeBeforeDigging'));
  if (state.cutProgress > 0 && state.cutProgress < 1) mk('eyeAhead', 'eye', 'eyeAhead', [0, O(0, 0), 0], say('eyeAhead'));
  mk('outlet', 'cut', 'outlet', L.outlet.slice(), say('outlet'));
  if (state.ditch || state.ditchMarked) {
    const arms = L.ditch.arms;
    if (!L.ditch.wrong) {
      const hp = arms[0].points[0];
      mk('ditchHighPoint', 'diversionDitch', 'highPoint', [hp[0], O(hp[0], hp[2]), hp[2]], say('ditchHighPoint'));
    }
    arms.forEach((a, i) => {
      const e = a.end;
      mk(`ditchArmEnd${i}`, 'diversionDitch', 'armEnd', [e[0], O(e[0], e[2]), e[2]], say(L.ditch.wrong ? 'ditchArmEndWrong' : 'ditchArmEnd'));
    });
  }
  if (L.channel) {
    const p = L.channel.points[Math.min(1, L.channel.points.length - 1)];
    mk('tempChannel', 'tempChannel', 'channel', p.slice(), say('tempChannel'));
  }
  if (state.wall) mk('wallPoint', 'cutoffWall', 'point', [0, L.gT, L.zWd], say('wallPoint'));
  if (state.collector) {
    const c = L.collector.points[0];
    mk('cappedEnd', 'collectorPipe', 'cap', c.slice(), say('cappedEnd'));
  }
  const zMid = (b.z0 + b.z1) / 2;
  if (!state.box) mk('boxSite', 'springBox', 'boxSite', [0, O(0, zMid), zMid], say('boxSite'));
  if (state.box && state.inlet && state.solidPipe) mk('waterLevel', 'springBox', 'waterLevel', [b.inside.x0 + 0.3, b.waterLevel, zMid], say('waterLevel'));
  if (state.box && state.overflow) {
    mk('overflowEnd', 'overflow', 'daylight', L.overflow.end.slice(), say(L.overflow.daylight ? 'overflowEnd' : 'noDaylight'));
  }
  if (state.box && state.drain) {
    // The valve is buried beside the box (the manual says only "valve outside the box"). The
    // marker sits on the ground over it, with a leader down to the valve.
    {
      const v = L.drain.valveAt;
      const stM = {};
      out.push({ id: 'drainValve', partId: 'drain', kind: 'valve', point: [v[0], L.stackAt(v[0], v[2], stM).top + 0.1, v[2]], text: say('drainValve'), leaderTo: v.slice() });
    }
    mk('drainOutfall', 'drain', 'daylight', L.drain.end.slice(), say(L.drain.daylight ? 'drainOutfall' : 'noDaylight'));
  }
  if (state.supplyLine) mk('toHouse', 'supplyLine', 'toHouse', L.supplyLine.end.slice(), say('toHouse'));
  if (state.solidPipe && !(state.box && state.inlet)) {
    const e = L.solidPipe.points[1];
    mk('pipeOpenEnd', 'solidPipe', 'openEnd', e.slice(), say('pipeOpenEnd'));
  }
  return out;
}

/** Outlines as 3D polylines, by part (for highlighting parts that are a hole or a line). */
export function buildOutlines(L) {
  const Tp = L.ground.Tplane;
  const O = L.ground.O;
  const st = {};
  const F = (x, z) => L.stackAt(x, z, st).top;
  const out = {};
  const close = (pts) => (pts.length ? [...pts, pts[0]] : pts);
  if (L.cut.floor.length) out.cut = [close(L.cut.floor.map((p) => [p[0], Tp(p[1]) + 0.03, p[1]]))];
  out.keyTrench = [close(L.wall.footprint.map((p) => [p[0], Tp(p[1]) + 0.03, p[1]]))];
  out.gravelBed = [close(L.bed.gravelOutline.map((p) => [p[0], L.gT + 0.02, p[1]]))];
  out.membrane = [close(L.bed.membraneOutline.map((p) => [p[0], L.gT + L.membraneThickness + 0.02, p[1]]))];
  out.secondMembrane = [close(L.bed.membraneOutline.map((p) => [p[0], L.ground.FmFinal(p[0], p[1]) - L.D.secondMembraneDepth, p[1]]))];
  {
    const e = L.eye;
    const ring = [];
    for (let k = 0; k <= 16; k++) ring.push([e[0] + 0.45 * Math.cos((k * Math.PI) / 8), e[1] + 0.06, e[2] + 0.45 * Math.sin((k * Math.PI) / 8)]);
    out.eye = [ring];
  }
  if (L.channel) out.tempChannel = [L.channel.points.map((p) => [p[0], p[1] + 0.05, p[2]])];
  out.diversionDitch = L.ditch.arms.map((a) => a.points.map((p) => [p[0], (L.ditch.dug ? p[1] : O(p[0], p[2])) + 0.08, p[2]]));
  {
    const R = L.siteRect;
    out.keepClear = [
      L.keepClear.outline.map((p) => {
        const x = clamp(p[0], R.x0 + 0.5, R.x1 - 0.5);
        const z = clamp(p[1], R.z0 + 0.5, R.z1 - 0.5);
        return [x, F(x, z) + 0.15, z];
      }),
    ];
  }
  out.supplyLine = [L.supplyLine.points.map((p) => p.slice())];
  {
    const b = L.box;
    out.springBox = [close([[b.x0, b.rim, b.z0], [b.x1, b.rim, b.z0], [b.x1, b.rim, b.z1], [b.x0, b.rim, b.z1]])];
    const yF = b.rim - b.minHeight;
    out.boxFrostHeight = [close([[b.x0, yF, b.z0], [b.x1, yF, b.z0], [b.x1, yF, b.z1], [b.x0, yF, b.z1]])];
  }
  out.soilCover = [close(L.mound.spine.map((p) => [p[0], L.Ecrest + 0.03, p[1]]))];
  return out;
}

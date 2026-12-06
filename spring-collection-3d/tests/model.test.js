// Kernel: numbers, annotations, flows, robustness. Run with: npx vitest run
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { buildLayout, buildModel, resolveSite, formatFeetInches, FINAL_STATE, EMPTY_STATE, DRAWN_FALLBACKS, TEXT_FALLBACKS } from '../src/model/index.js';
import { fillHollows } from '../src/model/layout.js';

const spec = JSON.parse(fs.readFileSync(new URL('../spec/model-spec.json', import.meta.url), 'utf8'));
const site = resolveSite(spec, {});
const L = buildLayout(spec, site, FINAL_STATE);
const model = buildModel(spec, site, FINAL_STATE);
const IN = 1 / 12;

describe('default elevations (hand-checkable from the default site values)', () => {
  it('uses the spec defaults', () => {
    for (const s of spec.site) expect(site[s.id]).toBe(s.value);
  });
  it('original ground at the eye: hill slope 25% x cut length 12 ft = 3 ft above the flat spot', () => {
    expect(L.ground.O(0, 0)).toBeCloseTo(3.0, 2);
    expect(L.O00).toBeCloseTo(3.0, 2);
  });
  it('tight layer at the eye is 4 ft below the ground there', () => {
    expect(L.ground.Tplane(0)).toBeCloseTo(L.ground.O(0, 0) - 4, 9);
    expect(L.T0).toBeCloseTo(-1, 2);
  });
  it('tight layer falls 8% downhill', () => {
    expect(L.ground.Tplane(8)).toBeCloseTo(L.ground.Tplane(0) - 0.64, 9);
  });
  it('pipe invert at the wall is 10 in above the tight layer there', () => {
    expect(L.invW).toBeCloseTo(L.ground.Tplane(8) + 10 * IN, 9);
    expect(L.invW).toBeCloseTo(-0.8067, 3);
  });
  it('collector fall is 8% (never flatter than the tight layer, never under 2%)', () => {
    expect(L.sC).toBeCloseTo(0.08, 9);
  });
  it('gravel top = invert at the capped end + 4 in pipe + 10 in gravel', () => {
    expect(L.zCap).toBeCloseTo(10 * IN, 9);
    expect(L.gT).toBeCloseTo(L.collector.invertAt(L.zCap) + 4 * IN + 10 * IN, 9);
    expect(L.gT).toBeCloseTo(0.9333, 3);
  });
  it('wall top is level with the gravel top', () => {
    expect(L.wall.top).toBeCloseTo(L.gT, 9);
  });
  it('wall bottom is 12 in into the tight layer', () => {
    expect(L.wall.bottomAt(8)).toBeCloseTo(L.ground.Tplane(8) - 1, 9);
  });
  it('finished surface over the gravel is at least 5 ft above the gravel top', () => {
    expect(L.Ecrest).toBeCloseTo(L.gT + 5, 9);
    for (const p of L.bed.gravelOutline) expect(L.ground.Ffinal(p[0], p[1])).toBeGreaterThanOrEqual(L.gT + 5 - 1e-9);
    for (let z = 0; z <= 8; z += 0.5) expect(L.ground.Ffinal(0, z)).toBeGreaterThanOrEqual(L.gT + 5 - 1e-9);
  });
  it('spring box: rim 1 ft above the soil, 6 ft tall inside, inlet 3 ft below the collector, overflow 4 in below the inlet', () => {
    const b = L.box;
    expect(b.rim).toBeCloseTo(b.Gpad + 1, 9);
    expect(b.floor).toBeCloseTo(b.rim - 6, 9);
    expect(b.inletInvert).toBeCloseTo(L.invW - 3, 9);
    expect(b.overflowInvert).toBeCloseTo(b.inletInvert - 4 * IN, 9);
    expect(b.supplyInvert).toBeCloseTo(b.floor + 6 * IN, 9);
    expect(b.drainInvert).toBeCloseTo(b.floor, 9);
    expect(b.z0).toBeCloseTo(8 + 15, 9);
    expect(b.inside.length).toBeCloseTo(3, 9);
    expect(b.inside.width).toBeCloseTo(3, 9);
    // right height order, top to bottom
    expect(L.invW).toBeGreaterThan(b.inletInvert);
    expect(b.inletInvert).toBeGreaterThan(b.overflowInvert);
    expect(b.overflowInvert).toBeGreaterThan(b.supplyInvert);
    expect(b.supplyInvert).toBeGreaterThan(b.drainInvert);
  });
  it('stored water = inside area x depth to the overflow x 7.5 gal per cubic foot', () => {
    const b = L.box;
    expect(b.gallons).toBeCloseTo(3 * 3 * (b.overflowInvert - b.floor) * 7.5, 6);
  });
  it('ditch high point is 50 ft above the eye, on the centre line', () => {
    expect(L.ditch.apex[0]).toBeCloseTo(0, 9);
    expect(L.ditch.arms[0].points[0][2]).toBeCloseTo(-50, 9);
  });
});

describe('resolveSite', () => {
  it('clamps to the slider ranges and ignores unknown ids', () => {
    const s = resolveSite(spec, { hillSlope: 999, depthToTightAtEye: -5, bogus: 1 });
    const def = (id) => spec.site.find((d) => d.id === id);
    expect(s.hillSlope).toBe(def('hillSlope').max);
    expect(s.depthToTightAtEye).toBe(def('depthToTightAtEye').min);
    expect('bogus' in s).toBe(false);
  });
  it('keeps the wall inside the cut', () => {
    const s = resolveSite(spec, { cutLength: 10, eyeToWall: 20 });
    expect(s.eyeToWall).toBeLessThan(s.cutLength);
  });
  it('falls back to the default for values that are not numbers', () => {
    const s = resolveSite(spec, { hillSlope: NaN, cutLength: 'long', boxFall: Infinity });
    expect(s.hillSlope).toBe(25);
    expect(s.cutLength).toBe(12);
    expect(Number.isFinite(s.boxFall)).toBe(true);
  });
});

describe('formatFeetInches', () => {
  it('writes feet and inches', () => {
    expect(formatFeetInches(4.5)).toBe('4 ft 6 in');
    expect(formatFeetInches(10 / 12)).toBe('10 in');
    expect(formatFeetInches(3)).toBe('3 ft');
    expect(formatFeetInches(1.25 / 12)).toBe('1 1/2 in');
    expect(formatFeetInches(0)).toBe('0 in');
    expect(formatFeetInches(0.999999)).toBe('1 ft');
    expect(formatFeetInches(NaN)).toBe('');
  });
});

describe('model contents at the defaults', () => {
  const partIds = new Set(spec.parts.map((p) => p.id));
  const materialIds = new Set(spec.materialsLook.map((m) => m.id));
  const dimIds = new Set([...spec.dims, ...spec.site, ...spec.drawn].map((d) => d.id));

  it('builds without errors', () => {
    expect(model.errors).toEqual([]);
    expect(model.bodies.length).toBeGreaterThan(20);
  });
  it('every body carries the contract fields and known part / material ids', () => {
    const ids = new Set();
    for (const b of model.bodies) {
      expect(ids.has(b.id)).toBe(false);
      ids.add(b.id);
      expect(partIds.has(b.partId), `${b.id} partId ${b.partId}`).toBe(true);
      expect(materialIds.has(b.material), `${b.id} material ${b.material}`).toBe(true);
      expect(['slab', 'solid']).toContain(b.kind);
      expect(b.positions).toBeInstanceOf(Float32Array);
      expect(b.index).toBeInstanceOf(Uint32Array);
      expect(typeof b.capPriority).toBe('number');
      expect(typeof b.explodeRank).toBe('number');
      expect(b.bbox.min.length).toBe(3);
      for (let k = 0; k < 3; k++) expect(b.bbox.max[k]).toBeGreaterThan(b.bbox.min[k]);
    }
  });
  it('has a body for every part that is a thing', () => {
    const have = new Set(model.bodies.map((b) => b.partId));
    for (const id of ['tightLayer', 'nativeSoil', 'cutoffWall', 'solidPipe', 'collectorPipe', 'gravelBed', 'membrane', 'clayCap', 'secondMembrane', 'soilCover', 'groundwater', 'diversionDitch', 'springBox', 'boxFrostHeight', 'lid', 'inlet', 'overflow', 'supplyOutlet', 'drain', 'vent', 'supplyLine']) {
      expect(have.has(id), id).toBe(true);
    }
  });
  it('cap priority runs tight < native < fills < clay < gravel < membranes < wall < pipes < box and lid < water', () => {
    const cp = (id) => model.bodies.find((b) => b.id === id).capPriority;
    const order = ['tight', 'native', 'fillLower', 'clayCap', 'gravel', 'membrane1', 'wall', 'solidPipe', 'boxShell', 'waterBox'];
    for (let i = 1; i < order.length; i++) expect(cp(order[i]), order[i]).toBeGreaterThan(cp(order[i - 1]));
    expect(cp('lid')).toBe(cp('boxShell'));
  });
  it('has an anchor for all 25 parts and the two helper layers', () => {
    expect(spec.parts.length).toBe(27);
    for (const p of spec.parts) {
      const a = model.anchors[p.id];
      expect(a, p.id).toBeTruthy();
      expect(a.point.every(Number.isFinite), p.id).toBe(true);
      expect([...a.bbox.min, ...a.bbox.max].every(Number.isFinite), p.id).toBe(true);
    }
  });
  it('every anchor point lies inside its own box, and says how far under the surface it is', () => {
    const st = {};
    for (const [id, a] of Object.entries(model.anchors)) {
      for (let k = 0; k < 3; k++) {
        expect(a.point[k], `${id} axis ${k}`).toBeGreaterThanOrEqual(a.bbox.min[k] - 1e-9);
        expect(a.point[k], `${id} axis ${k}`).toBeLessThanOrEqual(a.bbox.max[k] + 1e-9);
      }
      expect(a.below, id).toBeCloseTo(Math.max(0, L.stackAt(a.point[0], a.point[2], st).top - a.point[1]), 6);
    }
    // the groundwater box frames the tight layer above the eye and the bed, not the supply line far downhill
    const g = model.anchors.groundwater.bbox;
    expect(g.max[2]).toBeLessThan(L.zWd + 2);
    expect(g.max[2] - g.min[2]).toBeLessThan(45);
    // the keep-clear box takes in the ground of the zone
    const k = model.anchors.keepClear;
    expect(k.bbox.max[1]).toBeGreaterThanOrEqual(k.point[1]);
    // no temporary channel in the finished system: its anchor is on the surface and says so
    expect(model.anchors.tempChannel.absent).toBe(true);
    expect(model.anchors.tempChannel.below).toBe(0);
    const open = buildModel(spec, site, spec.steps.find((x) => x.id === '2-6').state);
    expect(open.anchors.tempChannel.absent).toBeUndefined();
  });
  it('has the 27 dimension lines, each tied to a spec number, with its status and ready text', () => {
    const want = ['waterEntryDepth', 'cutWidthEye', 'cutWidthDownhill', 'cutLength', 'eyeToWall', 'keyDepth', 'wallThickness', 'gravelBelowPipe', 'gravelAbovePipe', 'pipeSize', 'membraneTuck', 'clayCapThickness', 'secondMembraneDepth', 'coverDepth', 'ditchDistance', 'ditchDepth', 'boxInsideLength', 'boxInsideWidth', 'boxHeight', 'boxTopAboveGround', 'lidOverlap', 'supplyOutletAboveFloor', 'drainOutfallAboveGround', 'frostDepthAtOutlet', 'boxDistance', 'boxFall', 'keepClear'];
    const byId = new Map(model.dims.map((d) => [d.id, d]));
    for (const id of want) {
      const d = byId.get(id);
      expect(d, id).toBeTruthy();
      expect(partIds.has(d.partId), `${id} partId`).toBe(true);
      expect(dimIds.has(d.specId), `${id} specId ${d.specId}`).toBe(true);
      expect(Object.keys(spec.statuses)).toContain(d.status);
      expect(d.text.length).toBeGreaterThan(0);
      expect([...d.a, ...d.b, ...d.offset].every(Number.isFinite), id).toBe(true);
    }
    expect(byId.get('waterEntryDepth').text).toBe('4 ft (at least 3 ft)');
    expect(byId.get('gravelBelowPipe').text).toBe('at least 10 in');
    expect(byId.get('gravelAbovePipe').text).toBe('at least 10 in');
    expect(byId.get('keyDepth').text).toBe('about 1 ft');
    expect(byId.get('ditchDistance').text).toBe('at least 50 ft');
    expect(byId.get('keepClear').text).toBe('at least 100 ft');
    expect(byId.get('boxHeight').text).toBe('6 ft (at least 4 ft)');
    expect(byId.get('wallThickness').text).toBe('6 in (4 to 6 in)');
    expect(byId.get('pipeSize').text).toBe('4 in');
  });
  it('measures what the dimension lines say', () => {
    const d = (id) => model.dims.find((x) => x.id === id);
    const len = (x) => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1], x.b[2] - x.a[2]);
    expect(len(d('waterEntryDepth'))).toBeCloseTo(4, 6);
    expect(len(d('cutWidthEye'))).toBeCloseTo(4.5, 6);
    expect(len(d('cutWidthDownhill'))).toBeCloseTo(7.5, 6);
    expect(len(d('gravelBelowPipe'))).toBeCloseTo(10 * IN, 6);
    expect(len(d('boxHeight'))).toBeCloseTo(6, 6);
    expect(len(d('lidOverlap'))).toBeCloseTo(2 * IN, 6);
    expect(len(d('secondMembraneDepth'))).toBeCloseTo(15 * IN, 6);
  });
  it('every dimension line is as long as the size it shows, in every build step', () => {
    const states = [FINAL_STATE, ...spec.steps.map((x) => x.state)];
    const seen = new Set();
    for (const st of states) {
      const m = st === FINAL_STATE ? model : { dims: buildModel(spec, site, st, { flows: false }).dims };
      for (const x of m.dims) {
        seen.add(x.id);
        if (x.cutShort) continue; // drawn only as far as the site goes; says so
        expect(Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1], x.b[2] - x.a[2]), x.id).toBeCloseTo(x.measured, 6);
      }
    }
    expect(seen.size).toBe(27);
    // distances along the hill are level lines; the points they measure between come with them
    for (const id of ['cutLength', 'eyeToWall', 'ditchDistance', 'keepClear']) {
      const x = model.dims.find((q) => q.id === id);
      expect(x.a[1], id).toBeCloseTo(x.b[1], 9);
      expect(x.from.length + x.to.length, id).toBe(6);
    }
    // the ditch distance is drawn above the finished surface all the way
    const dd = model.dims.find((q) => q.id === 'ditchDistance');
    const st = {};
    for (let z = dd.a[2]; z <= dd.b[2]; z += 1) expect(dd.a[1]).toBeGreaterThan(L.stackAt(0, z, st).top + 1);
    // frost depth at the outlet: from the finished ground at the box wall down to the pipe invert
    const fr = model.dims.find((q) => q.id === 'frostDepthAtOutlet');
    expect(fr.a[1] - fr.b[1]).toBeCloseTo(L.supplyLine.outletCover, 9);
    expect(fr.b[1]).toBeCloseTo(L.box.supplyInvert, 9);
    expect(fr.measuredTo).toBe('pipeInvert');
  }, 60000);
  it('has groundwater paths from the tight layer to the overflow, and markers', () => {
    const kinds = model.flows.groundwater.map((f) => f.kind);
    for (const k of ['tight', 'gravel', 'pipe', 'box', 'overflow']) expect(kinds).toContain(k);
    for (const f of model.flows.groundwater) {
      expect(f.points).toBeInstanceOf(Float32Array);
      expect(f.points.length % 3).toBe(0);
      expect(f.points.every(Number.isFinite)).toBe(true);
    }
    const mk = model.markers.map((m) => m.id);
    for (const id of ['eye', 'ditchHighPoint', 'wallPoint', 'cappedEnd', 'overflowEnd', 'drainValve', 'toHouse']) expect(mk).toContain(id);
    for (const m of model.markers) {
      expect(partIds.has(m.partId), m.id).toBe(true);
      expect(m.point.every(Number.isFinite)).toBe(true);
      expect(m.text.length).toBeGreaterThan(0);
    }
    // the drain valve is buried beside the box: its marker sits on the ground, with a leader to the valve
    const dv = model.markers.find((m) => m.id === 'drainValve');
    const st = {};
    expect(dv.point[1]).toBeGreaterThan(L.stackAt(dv.point[0], dv.point[2], st).top);
    expect(dv.leaderTo).toEqual(Array.from(L.drain.valveAt));
  });
  it('gives both sets of runoff traces, from the same seeds', () => {
    const { runoff, runoffDitch, runoffNoDitch } = model.flows;
    expect(runoff.length).toBeGreaterThan(10);
    expect(runoffNoDitch.length).toBe(runoff.length);
    expect(runoffDitch).toBe(runoff); // the ditch is dug in the final state
    expect(runoff.some((t) => t.caught)).toBe(true);
    expect(runoffNoDitch.every((t) => !t.caught)).toBe(true);
    for (const t of [...runoff, ...runoffNoDitch]) expect(t.points.every(Number.isFinite)).toBe(true);
  });
  it('gives the advisories of the spec, in its order, with the values their text needs', () => {
    // then the ones the kernel carries the sentence for, until the spec has them (TEXT_FALLBACKS)
    const own = TEXT_FALLBACKS.advisories.filter((a) => !spec.advisories.some((x) => x.id === a.id));
    expect(model.notes.map((n) => n.id)).toEqual([...spec.advisories.map((a) => a.id), ...own.map((a) => a.id)]);
    expect(model.notes.slice(0, spec.advisories.length).every((n) => n.fallback === false)).toBe(true);
    for (const a of [...spec.advisories, ...own]) {
      expect(model.notes.find((x) => x.id === a.id).text).toBe(a.text);
      const n = model.notes.find((x) => x.id === a.id);
      for (const key of a.text.match(/\{(\w+)\}/g).map((k) => k.slice(1, -1))) expect(typeof n.values[key], `${a.id}.${key}`).toBe('string');
      expect(typeof n.active).toBe('boolean');
    }
  });
  it('labels the wall by its part id cutoffWall', () => {
    expect(model.bodies.find((b) => b.id === 'wall').partId).toBe('cutoffWall');
  });
});

describe('shape details', () => {
  const body = (id) => model.bodies.find((b) => b.id === id);
  const volume = (b) => {
    const p = b.positions;
    let v = 0;
    for (let t = 0; t < b.index.length; t += 3) {
      const a = 3 * b.index[t];
      const c = 3 * b.index[t + 1];
      const d = 3 * b.index[t + 2];
      v += p[a] * (p[c + 1] * p[d + 2] - p[c + 2] * p[d + 1]) + p[a + 1] * (p[c + 2] * p[d] - p[c] * p[d + 2]) + p[a + 2] * (p[c] * p[d + 1] - p[c + 1] * p[d]);
    }
    return v / 6;
  };
  it('pipes are hollow: the solid pipe holds less plastic than a solid rod of the same size', () => {
    const b = body('solidPipe');
    const pts = L.solidPipe.points;
    const len = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]);
    const rIn = L.solidPipe.radius;
    const rOut = rIn + L.W.pipeWallDrawn;
    const rod = Math.PI * rOut * rOut * len;
    const wallOnly = Math.PI * (rOut * rOut - rIn * rIn) * len;
    expect(volume(b)).toBeLessThan(rod * 0.5);
    expect(volume(b)).toBeGreaterThan(wallOnly * 0.9);
    expect(volume(b)).toBeLessThan(wallOnly * 1.1);
  });
  it('the box is a hollow shell with a separate lid and water inside', () => {
    const b = L.box;
    const outer = (b.x1 - b.x0) * (b.z1 - b.z0) * (b.rim - b.bottom);
    const inner = b.inside.length * b.inside.width * (b.rim - b.floor);
    expect(volume(body('boxShell'))).toBeCloseTo(outer - inner, 3);
    expect(body('lid').partId).toBe('lid');
    expect(body('lid').bbox.max[1]).toBeGreaterThan(b.rim);
    const w = body('waterBox');
    expect(w.material).toBe('water');
    expect(w.bbox.max[1]).toBeCloseTo(b.overflowInvert, 2);
    expect(w.bbox.min[1]).toBeCloseTo(b.floor, 2);
  });
  it('the collector reads as slotted and its uphill end is capped', () => {
    expect(body('collectorSlots').material).toBe('pipeSlotted');
    expect(body('collectorSlots').index.length / 3).toBeGreaterThan(100);
    const cap = body('collectorCap');
    expect(cap.bbox.min[2]).toBeLessThan(L.zCap);
    expect(cap.bbox.max[2]).toBeLessThan(L.zCap + 0.2);
  });
  it('shows a ghost of the 4 ft minimum box for the part boxFrostHeight', () => {
    const g = model.bodies.find((b) => b.partId === 'boxFrostHeight');
    expect(g.ghost).toBe(true);
    // the floor of a 4 ft box would be 4 ft below the rim
    expect(g.bbox.min[1]).toBeCloseTo(L.box.rim - 4, 1);
  });
  it('the wall is keyed: it goes below the top of the tight layer and stops at the gravel top', () => {
    const w = body('wall');
    expect(w.bbox.max[1]).toBeCloseTo(L.gT, 5);
    expect(w.bbox.min[1]).toBeLessThan(L.ground.Tplane(L.zWd) - 0.9);
    // point downhill: the downhill-most part of the wall is on the centre line
    expect(w.bbox.max[2]).toBeGreaterThan(L.zW);
    expect(L.wall.wingEnds[0][1]).toBeLessThan(L.zW);
  });
  it('the gravel, as built, comes up to the top of the wall and no higher', () => {
    expect(body('gravel').bbox.max[1]).toBeCloseTo(body('wall').bbox.max[1], 5);
    expect(body('membrane1').bbox.min[1]).toBeCloseTo(body('wall').bbox.max[1], 5);
  });
  it('the mound ties into the hill with a ridge: no hollow at its uphill end', () => {
    // the ridge on the centre line is level from the tie-in to the bed, and the tie-in is where the hill is at that level
    const m = L.mound;
    const zTie = Math.min(...m.spine.map((p) => p[1]));
    const st = {};
    const ridge = L.stackAt(0, zTie + 0.5, st).top;
    expect(L.ground.O(0, zTie)).toBeCloseTo(ridge, 3);
    for (let z = zTie; z <= -1; z += 0.5) expect(L.stackAt(0, z, st).top).toBeGreaterThanOrEqual(ridge - 1e-6);
    // and it falls away to both sides from the ridge
    expect(L.stackAt(3, zTie + 4, st).top).toBeLessThan(ridge);
    expect(L.stackAt(-3, zTie + 4, st).top).toBeLessThan(ridge);
  });
  it('leaves no low spot where water ponds: at the mound, beside the box, at the ends of the ditch arms', () => {
    // fill every hollow of the finished surface on a fine grid; none may be deeper than 1/4 in
    const st = {};
    const deepest = (x0, x1, z0, z1, h) => {
      const nx = Math.round((x1 - x0) / h) + 1;
      const nz = Math.round((z1 - z0) / h) + 1;
      const g = new Float64Array(nx * nz);
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) g[k * nx + i] = L.stackAt(x0 + i * h, z0 + k * h, st).top;
      const f = fillHollows(g, nx, nz);
      let d = 0;
      for (let c = 0; c < g.length; c++) d = Math.max(d, f[c] - g[c]);
      return d;
    };
    const end = L.ditch.arms[0].end;
    expect(deepest(-10, 10, -22, -2, 0.1)).toBeLessThan(0.02); // uphill end of the mound
    expect(deepest(-9, 9, 17, 33, 0.1)).toBeLessThan(0.02); // around the box
    expect(deepest(end[0] - 7, end[0] + 7, end[2] - 8, end[2] + 6, 0.1)).toBeLessThan(0.02); // an arm end
    expect(deepest(-end[0] - 7, -end[0] + 7, end[2] - 8, end[2] + 6, 0.1)).toBeLessThan(0.02);
    // fillHollows itself: a bowl fills to its rim, a slope stays as it is
    const bowl = fillHollows(Float64Array.from([3, 3, 3, 3, 1, 3, 3, 2, 3]), 3, 3);
    expect(Array.from(bowl)).toEqual([3, 3, 3, 3, 2, 3, 3, 2, 3]);
  });
  it('each ditch arm runs out to the ground surface: its floor falls all the way and ends at grade', () => {
    for (const arm of L.ditch.arms) {
      expect(arm.daylight).toBe(true);
      expect(arm.endPocket).toBeLessThan(0.02);
      const e = arm.end;
      expect(arm.endY).toBeCloseTo(L.ground.O(e[0], e[2]), 2);
      expect(arm.endY).toBeLessThan(L.box.bottom);
      for (let k = 1; k < arm.points.length; k++) expect(arm.points[k][1]).toBeLessThan(arm.points[k - 1][1]);
    }
  });
  it('the supply line keeps its frost cover all along the line as drawn, between its bends too', () => {
    const sl = L.supplyLine;
    const frost = site.frostDepth;
    let least = Infinity;
    for (let k = 1; k < sl.points.length; k++) {
      const a = sl.points[k - 1];
      const c = sl.points[k];
      for (let j = 0; j <= 40; j++) {
        const t = j / 40;
        const z = a[2] + (c[2] - a[2]) * t;
        const invert = a[1] + (c[1] - a[1]) * t - sl.radius;
        least = Math.min(least, L.ground.Ffinal(0, z) - invert);
      }
    }
    expect(least).toBeGreaterThanOrEqual(frost - 1e-6);
    expect(sl.minCover).toBeCloseTo(least, 2);
    // the body is built from those same points
    const b = body('supplyLine');
    expect(b.bbox.max[2]).toBeCloseTo(sl.points[sl.points.length - 1][2], 1);
  });
  it('water in the pipes is one rod per run of pipe, with no discs inside a run', () => {
    // a disc inside a run would be two faces at the same place, facing each other
    const w = body('waterInPipes');
    const p = w.positions;
    const seen = new Map();
    let doubled = 0;
    for (let t = 0; t < w.index.length; t += 3) {
      const key = [0, 1, 2].map((k) => { const i = 3 * w.index[t + k]; return `${p[i].toFixed(4)},${p[i + 1].toFixed(4)},${p[i + 2].toFixed(4)}`; }).sort().join('|');
      if (seen.has(key)) doubled++;
      seen.set(key, 1);
    }
    expect(doubled).toBe(0);
    // from the capped end of the collector to the end of the supply line
    expect(w.bbox.min[2]).toBeLessThan(L.zCap + 0.01);
    expect(w.bbox.max[2]).toBeGreaterThan(L.supplyLine.end[2] - 0.5);
  });
  it('comes with one skin over the whole ground, saying what is on top where', () => {
    const g = model.groundSkin;
    expect(g.index.length % 3).toBe(0);
    expect(g.top.length).toBe(g.index.length / 3);
    expect(g.undisturbed.length).toBe(g.top.length);
    expect(g.bodies).toEqual(['tight', 'native', 'gravel', 'membrane1', 'clayCap', 'fillLower', 'membrane2', 'fillTop', 'boxPad', 'berm']);
    const names = new Set(Array.from(g.top, (c) => g.bodies[c]));
    for (const id of ['native', 'fillTop', 'boxPad', 'berm']) expect(names.has(id), id).toBe(true);
    for (const id of ['gravel', 'membrane1', 'clayCap', 'membrane2']) expect(names.has(id), id).toBe(false); // all buried
    // it is the finished surface, and it faces up
    const st = {};
    for (let v = 0; v < g.positions.length; v += 3 * 97) expect(g.positions[v + 1]).toBeCloseTo(L.stackAt(g.positions[v], g.positions[v + 2], st).top, 4);
    for (let t = 0; t < g.index.length; t += 3 * 53) {
      const [a, b, c] = [g.index[t], g.index[t + 1], g.index[t + 2]].map((i) => [g.positions[3 * i], g.positions[3 * i + 2]]);
      expect((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])).toBeGreaterThan(0);
    }
    // nothing of it inside the spring box
    const bx = L.box;
    for (let t = 0; t < g.index.length; t++) {
      const i = 3 * g.index[t];
      expect(g.positions[i] > bx.x0 && g.positions[i] < bx.x1 && g.positions[i + 2] > bx.z0 && g.positions[i + 2] < bx.z1).toBe(false);
    }
    // undisturbed ground is only ever native soil or the tight layer, away from everything dug or placed
    let und = 0;
    for (let t = 0; t < g.top.length; t++) if (g.undisturbed[t]) { und++; expect(g.top[t]).toBeLessThanOrEqual(1); }
    expect(und).toBeGreaterThan(g.top.length / 3);
  });
  it('the drawn site takes in everything that is drawn', () => {
    const ext = L.extents.site;
    for (const b of model.bodies) {
      expect(b.bbox.min[1], b.id).toBeGreaterThanOrEqual(ext.min[1] - 1e-6);
      expect(b.bbox.max[1], b.id).toBeLessThanOrEqual(ext.max[1] + 1e-6);
    }
  });
  it('the backed-up water of the blocked-pipe demo is marked as lying in the gravel', () => {
    const m = buildModel(spec, site, { ...FINAL_STATE, demo: 'pipeBlocked' }, { flows: false });
    const w = m.bodies.find((b) => b.id === 'waterBackedUp');
    expect(w.overlay).toBe(true);
    expect(w.within).toBe('gravel');
    expect(m.bodies.find((b) => b.id === 'gravel')).toBeTruthy();
  });
  it('second membrane sits 15 in under the finished surface', () => {
    const st = {};
    for (const [x, z] of [[0, 2], [1.5, 4], [-2, 6]]) {
      L.stackAt(x, z, st);
      expect(st.top - st.m2Hi).toBeCloseTo(15 * IN, 6);
      expect(st.m2Hi - st.m2Lo).toBeCloseTo(L.W.membraneDrawnThickness, 6);
      expect(st.cHi - st.cLo).toBeGreaterThan(0.49);
    }
  });
  it('illustration-only fallback sizes are marked as such', () => {
    for (const [id, d] of Object.entries(DRAWN_FALLBACKS)) {
      expect(typeof d.value, id).toBe('number');
      expect(d.note.length, id).toBeGreaterThan(10);
    }
  });
});

describe('robustness and budget', () => {
  it('is deterministic', () => {
    const a = buildModel(spec, site, FINAL_STATE);
    const b = buildModel(spec, site, FINAL_STATE);
    expect(a.bodies.map((x) => x.id)).toEqual(b.bodies.map((x) => x.id));
    for (let i = 0; i < a.bodies.length; i++) {
      expect(Buffer.from(a.bodies[i].positions.buffer).equals(Buffer.from(b.bodies[i].positions.buffer)), a.bodies[i].id).toBe(true);
      expect(Buffer.from(a.bodies[i].index.buffer).equals(Buffer.from(b.bodies[i].index.buffer)), a.bodies[i].id).toBe(true);
    }
    expect(JSON.stringify(a.dims)).toBe(JSON.stringify(b.dims));
    expect(JSON.stringify(a.notes)).toBe(JSON.stringify(b.notes));
  });
  it('never throws on odd input', () => {
    for (const [s, st] of [[undefined, undefined], [{ hillSlope: NaN }, null], [{ hillSlope: 'x', cutLength: Infinity }, { cutProgress: 'a', channel: 'Z' }], [null, { demo: 'nope' }], [site, { ...FINAL_STATE, cutProgress: 7 }]]) {
      const m = buildModel(spec, s, st);
      expect(m.errors).toEqual([]);
      expect(m.bodies.length).toBeGreaterThan(1);
    }
    const broken = buildModel({}, {}, null);
    expect(broken.bodies).toEqual([]);
    expect(broken.errors.length).toBe(1);
  });
  it('no state = everything built; the empty state = bare ground', () => {
    expect(buildModel(spec, site).bodies.length).toBe(model.bodies.length);
    const e = buildModel(spec, site, EMPTY_STATE);
    expect(e.bodies.map((b) => b.id)).toEqual(['tight', 'native']);
  });
  it('stays inside the budget at the defaults (under 200k triangles; build well under a second here)', () => {
    expect(model.stats.triangles).toBeLessThan(200000);
    const times = [];
    for (let i = 0; i < 5; i++) times.push(buildModel(spec, site, FINAL_STATE).stats.ms);
    times.sort((a, b) => a - b);
    console.log(`buildModel at defaults: ${model.stats.triangles} triangles, median ${times[2].toFixed(0)} ms, best ${times[0].toFixed(0)} ms`);
    expect(times[2]).toBeLessThan(1000);
  });
});

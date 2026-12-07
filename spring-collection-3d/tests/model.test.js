// Kernel: numbers, annotations, flows, robustness. Run with: npx vitest run
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { buildLayout, buildModel, resolveSite, readSpec, formatFeetInches, fillText, FINAL_STATE, EMPTY_STATE, DRAWN_FALLBACKS, TEXT_FALLBACKS } from '../src/model/index.js';
import { fillHollows } from '../src/model/layout.js';
import { distToRect } from '../src/model/geom2d.js';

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
  it('tight layer falls 25% downhill (a placeholder: it starts equal to the hillside slope)', () => {
    expect(site.tightSlope).toBe(site.hillSlope);
    expect(L.ground.Tplane(8)).toBeCloseTo(L.ground.Tplane(0) - 2, 9);
  });
  it('pipe invert at the wall is 10 in above the tight layer there', () => {
    expect(L.invW).toBeCloseTo(L.ground.Tplane(8) + 10 * IN, 9);
    expect(L.invW).toBeCloseTo(-2.1667, 3);
  });
  it('collector fall is 25% (never flatter than the tight layer, never under 2%)', () => {
    expect(L.sC).toBeCloseTo(0.25, 9);
  });
  it('gravel top = invert at the capped end + 4 in pipe + 10 in gravel', () => {
    expect(L.zCap).toBeCloseTo(10 * IN, 9);
    expect(L.gT).toBeCloseTo(L.collector.invertAt(L.zCap) + 4 * IN + 10 * IN, 9);
    expect(L.gT).toBeCloseTo(0.7917, 3);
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
  it('spring box: rim 1 ft above the soil, 6 ft tall inside, inlet 9 in below the collector, overflow 4 in below the inlet', () => {
    const b = L.box;
    expect(b.rim).toBeCloseTo(b.Gpad + 1, 9);
    expect(b.floor).toBeCloseTo(b.rim - 6, 9);
    expect(site.boxFall).toBe(0.75);
    expect(b.inletInvert).toBeCloseTo(L.invW - 0.75, 9);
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
  it('clamps overrides.design to each slider in the data file, the same way', () => {
    const withSlider = spec.dims.filter((d) => d.slider);
    expect(withSlider.map((d) => d.id)).toEqual(['wallThickness', 'wingAngle', 'wingEmbed', 'collectorFall', 'pipeFallMin', 'membraneTuck', 'clayCapThickness', 'secondMembraneDepth', 'cutSideSlope', 'moundSideSlope', 'overflowBelowInlet']);
    const tooHigh = resolveSite(spec, { design: Object.fromEntries(withSlider.map((d) => [d.id, 1e6])) }).design;
    const tooLow = resolveSite(spec, { design: Object.fromEntries(withSlider.map((d) => [d.id, -1e6])) }).design;
    for (const d of withSlider) {
      expect(tooHigh[d.id], d.id).toBe(d.slider.max);
      expect(tooLow[d.id], d.id).toBe(d.slider.min);
      const mid = (d.slider.min + d.slider.max) / 2;
      expect(resolveSite(spec, { design: { [d.id]: mid } }).design[d.id], d.id).toBe(mid);
    }
    // a value that is not a number is left out, so the data file's number is drawn
    expect(resolveSite(spec, { design: { collectorFall: NaN, wingAngle: '45', wingEmbed: Infinity } }).design).toBeUndefined();
    // resolving twice changes nothing (buildLayout resolves again)
    const once = resolveSite(spec, { design: { collectorFall: 9, wingAngle: 10 } });
    expect(resolveSite(spec, once)).toEqual(once);
  });
  it('ignores overrides.design for every size that has no slider in the data file, and for unknown ids', () => {
    const noSlider = spec.dims.filter((d) => !d.slider);
    expect(noSlider.length).toBe(spec.dims.length - 11);
    const o = { design: { bogus: 3, ...Object.fromEntries(noSlider.map((d) => [d.id, 0])) } };
    const s = resolveSite(spec, o);
    expect(s.design).toBeUndefined();
    // and the model is drawn exactly as at the defaults
    const plain = buildModel(spec, {}, FINAL_STATE, { flows: false });
    const same = buildModel(spec, o, FINAL_STATE, { flows: false });
    expect(JSON.stringify(same.dims)).toBe(JSON.stringify(plain.dims));
    for (const id of noSlider.map((d) => d.id)) expect(same.layout.D[id], id).toBe(plain.layout.D[id]);
    // drawn (illustration) sizes and site ids are not design values either
    expect(resolveSite(spec, { design: { pipeWallDrawn: 5, hillSlope: 50 } }).design).toBeUndefined();
    // odd shapes do no harm
    for (const bad of [null, 5, 'x', [], [1, 2]]) expect(resolveSite(spec, { design: bad }).design).toBeUndefined();
  });
  it('a clamped design value is what the model draws', () => {
    const m = buildModel(spec, { design: { wallThickness: 1, cutSideSlope: 99, overflowBelowInlet: -4 } }, FINAL_STATE, { flows: false });
    expect(m.errors).toEqual([]);
    expect(m.layout.wall.thickness).toBeCloseTo(4 * IN, 9);
    expect(m.layout.cut.bankSlope).toBeCloseTo(2, 9);
    expect(m.layout.box.inletInvert - m.layout.box.overflowInvert).toBeCloseTo(2 * IN, 9);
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
  it('has the 30 dimension lines, each tied to a spec number, with its status and ready text', () => {
    expect(model.dims.length).toBe(30);
    const want = ['waterEntryDepth', 'cutWidthEye', 'cutWidthDownhill', 'cutLength', 'eyeToWall', 'keyDepth', 'wallThickness', 'gravelBelowPipe', 'gravelAbovePipe', 'pipeSize', 'collectorFall', 'cutSideSlope', 'moundSideSlope', 'membraneTuck', 'clayCapThickness', 'secondMembraneDepth', 'coverDepth', 'ditchDistance', 'ditchDepth', 'boxInsideLength', 'boxInsideWidth', 'boxHeight', 'boxTopAboveGround', 'lidOverlap', 'supplyOutletAboveFloor', 'drainOutfallAboveGround', 'frostDepthAtOutlet', 'boxDistance', 'boxFall', 'keepClear'];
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
  it('the soil cover line is ONE worked-out number, at the thinnest spot, and is not labelled "Published"', () => {
    const d = model.dims.find((x) => x.id === 'coverDepth');
    const tc = L.mound.thinnestCover;
    // the number check 8 compares with the manual's minimum, drawn where it is found
    expect(d.measured).toBe(tc.cover);
    expect(tc.cover).toBeGreaterThanOrEqual(5);
    expect(tc.cover).toBeLessThan(5.25);
    expect([d.a[0], d.a[2]]).toEqual(tc.at);
    expect(d.b[1] - d.a[1]).toBeCloseTo(tc.cover, 9);
    expect(d.a[1]).toBeCloseTo(L.gT, 9);
    expect(d.b[1]).toBeCloseTo(L.ground.FmFinal(tc.at[0], tc.at[1]), 6);
    // no thinner spot anywhere over the gravel
    for (const p of L.bed.gravelOutline) expect(L.ground.FmFinal(p[0], p[1]) - L.gT).toBeGreaterThanOrEqual(tc.cover - 1e-9);
    // one size, and which of the two is the manual's
    expect(d.text).toBe('5 ft 1 in at the thinnest (at least 5 ft)');
    expect(d.text.match(/\d+ ft/g).length).toBe(2);
    // worked out from placeholders: it carries the status of its least certain input; only the minimum is Published
    expect(d.derived).toBe(true);
    expect(d.status).toBe('placeholder');
    expect(d.ruleStatus).toBe('published');
    for (const id of d.inputs) expect([...spec.site, ...spec.dims].some((e) => e.id === id), id).toBe(true);
    expect(d.inputs.some((id) => spec.site.find((e) => e.id === id)?.status === 'placeholder')).toBe(true);
    // the depth to the tight layer is the placeholder itself, not the published minimum
    const w = model.dims.find((x) => x.id === 'waterEntryDepth');
    expect([w.specId, w.status]).toEqual(['depthToTightAtEye', 'placeholder']);
    // every other line keeps the status of the number it shows
    for (const x of model.dims) {
      if (x.derived) continue;
      const def = [...spec.site, ...spec.dims, ...spec.drawn].find((e) => e.id === x.specId);
      expect(x.status, x.id).toBe(def.status ?? 'drawn');
    }
  });
  it('a pipe is hollow on a cut: each pipe has its bore, and the water in it fills the bore', () => {
    const bores = model.bodies.filter((b) => b.bore);
    expect(bores.map((b) => b.id).sort()).toEqual(['collectorBore', 'drainBore', 'inletBore', 'overflowBore', 'solidPipeBore', 'supplyLineBore', 'supplyOutletBore']);
    const radiusOf = (body, axisPts) => {
      // largest distance of a vertex from the pipe's centre line (a straight run)
      const [a, b] = axisPts;
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      let r = 0;
      const P = body.positions;
      for (let i = 0; i < P.length; i += 3) {
        const ap = [P[i] - a[0], P[i + 1] - a[1], P[i + 2] - a[2]];
        const t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
        r = Math.max(r, Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]));
      }
      return r;
    };
    for (const b of bores) {
      const pipe = model.bodies.find((x) => x.id === b.id.replace(/Bore$/, ''));
      expect(pipe, b.id).toBeTruthy();
      expect([b.partId, b.material], b.id).toEqual([pipe.partId, pipe.material]);
    }
    // the bore of the pipe to the box is the inside of the pipe, and the water rod is a hair inside the bore
    const sp = L.solidPipe;
    const boreR = radiusOf(model.bodies.find((b) => b.id === 'solidPipeBore'), sp.points);
    expect(boreR).toBeGreaterThan(sp.radius - 0.001);
    expect(boreR).toBeLessThanOrEqual(sp.radius);
    const water = model.bodies.find((b) => b.id === 'waterInPipes');
    expect(water).toBeTruthy();
    // before the pipe is laid there is no bore
    const early = buildModel(spec, site, spec.steps.find((x) => x.id === '4-1').state, { flows: false });
    expect(early.bodies.filter((b) => b.bore)).toEqual([]);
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
        if (x.kind === 'slope') {
          // a slope is not a length: the line lies along the sloping thing, and the size shown is its slope
          expect(['collectorFall', 'cutSideSlope', 'moundSideSlope'], x.id).toContain(x.id);
          expect(['fallPerRun', 'runPerRise'], x.id).toContain(x.slopeAs);
          continue; // each is measured on the model in its own test below
        }
        expect(Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1], x.b[2] - x.a[2]), x.id).toBeCloseTo(x.measured, 6);
      }
    }
    expect(seen.size).toBe(30);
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
    // every one of them has its sentence in the data file: the kernel carries none (TEXT_FALLBACKS is empty)
    expect(TEXT_FALLBACKS.advisories).toEqual([]);
    expect(model.notes.map((n) => n.id)).toEqual(spec.advisories.map((a) => a.id));
    expect(model.notes.every((n) => n.fallback === false)).toBe(true);
    for (const a of spec.advisories) {
      expect(model.notes.find((x) => x.id === a.id).text).toBe(a.text);
      const n = model.notes.find((x) => x.id === a.id);
      for (const key of a.text.match(/\{(\w+)\}/g).map((k) => k.slice(1, -1))) expect(typeof n.values[key], `${a.id}.${key}`).toBe('string');
      expect(typeof n.active).toBe('boolean');
    }
  });
  it('labels the wall by its part id cutoffWall', () => {
    expect(model.bodies.find((b) => b.id === 'wall').partId).toBe('cutoffWall');
  });
  it('takes the words on every marker from the data file, in every build state', () => {
    const { use, ...words } = spec.markers;
    const allowed = new Set(Object.values(words));
    const used = new Set();
    const states = [FINAL_STATE, EMPTY_STATE, ...spec.steps.map((x) => x.state), { ...FINAL_STATE, demo: 'ditchWrong' }];
    const sites = [site, resolveSite(spec, { slopeBelowBench: 0 })]; // the second one: nothing reaches daylight
    for (const s of sites) for (const st of states) {
      for (const k of buildModel(spec, s, st, { flows: false }).markers) {
        expect(k.text.length, k.id).toBeGreaterThan(0);
        expect(allowed.has(k.text), `${k.id}: "${k.text}"`).toBe(true);
        used.add(k.text);
      }
    }
    // every marker text of the data file is used somewhere, so none is dead
    expect([...allowed].filter((w) => !used.has(w))).toEqual([]);
    // a data file with no marker words gives markers with no words (the kernel has none of its own)
    const bare = JSON.parse(JSON.stringify(spec));
    delete bare.markers;
    expect(buildModel(bare, {}, FINAL_STATE, { flows: false }).markers.every((k) => k.text === '')).toBe(true);
  }, 60000);
});

describe('sizes the model draws its own way: the collector fall and the side slopes', () => {
  const dimOf = (m, id) => m.dims.find((d) => d.id === id);
  const fallDef = spec.dims.find((d) => d.id === 'collectorFall');
  it('the collector dimension line and the card show the fall actually drawn, and say it follows the tight layer', () => {
    // defaults: the tight layer falls 25%, the least fall drawn is 2%: the pipe is drawn at 25%
    expect(site.tightSlope).toBe(25);
    expect(fallDef.value).toBe(2);
    const ad = model.asDrawn.collectorFall;
    expect(ad).toBe(L.asDrawn ? model.layout.asDrawn.collectorFall : ad);
    expect(ad.specId).toBe('collectorFall');
    expect(ad.basis).toBe('tightLayer');
    expect(ad.value).toBeCloseTo(0.25, 9);
    expect(ad.text).toBe('25%, following the tight layer');
    expect(ad.text).toBe(fillText(fallDef.asDrawn.tightLayer.text, ad.values));
    expect(ad.note).toBe(fillText(fallDef.asDrawn.tightLayer.note, ad.values));
    expect(ad.note).toContain('least fall drawn (2%)');
    expect(`${ad.text} ${ad.note}`).not.toMatch(/[{}]/);
    const d = dimOf(model, 'collectorFall');
    // the 25% shown is the slope of the tight layer, a placeholder: the line says so, and keeps the status of the
    // model's own least fall (No published number) beside it
    expect([d.partId, d.specId, d.status, d.kind, d.slopeAs, d.basis]).toEqual(['collectorPipe', 'collectorFall', 'placeholder', 'slope', 'fallPerRun', 'tightLayer']);
    expect([d.derived, d.inputs, d.ruleStatus]).toEqual([true, ['collectorFall', 'tightSlope'], 'noNumber']);
    expect(d.text).toBe(ad.text);
    expect(d.text).not.toBe('2%');
    expect(d.note).toBe(ad.note);
    // the line lies on the pipe as drawn, from the capped end to the wall, and its own fall is the size it shows
    expect(d.a[2]).toBeCloseTo(L.zCap, 9);
    expect(d.b[2]).toBeCloseTo(L.zW, 9);
    expect(d.a[1]).toBeCloseTo(L.collector.invertAt(L.zCap), 9);
    expect(d.b[1]).toBeCloseTo(L.invW, 9);
    expect((d.a[1] - d.b[1]) / (d.b[2] - d.a[2])).toBeCloseTo(d.measured, 9);
    expect(d.measured).toBeCloseTo(0.25, 9);
    // the same fall the built pipe has, and the one check 5 reports
    const c = L.collector.points;
    expect((c[0][1] - c[1][1]) / (c[1][2] - c[0][2])).toBeCloseTo(d.measured, 9);
  });
  it('says so when the pipe is drawn at the least fall instead', () => {
    const flat = buildModel(spec, { tightSlope: 0 }, FINAL_STATE, { flows: false });
    const ad = flat.asDrawn.collectorFall;
    expect([ad.basis, ad.text]).toEqual(['least', '2%, the least fall drawn']);
    expect(ad.note).toBe(fillText(fallDef.asDrawn.least.note, ad.values));
    expect(ad.note).toContain('(0%)');
    const d = dimOf(flat, 'collectorFall');
    expect([d.text, d.basis, d.measured]).toEqual(['2%, the least fall drawn', 'least', 0.02]);
    expect([d.status, d.derived]).toEqual(['noNumber', undefined]); // the model's own default, drawn as it is
    expect((d.a[1] - d.b[1]) / (d.b[2] - d.a[2])).toBeCloseTo(0.02, 9);
    // the least-fall slider moved up past the tight layer: drawn at the slider's fall, and it says which
    const moved = buildModel(spec, { tightSlope: 3, design: { collectorFall: 5 } }, FINAL_STATE, { flows: false });
    expect([moved.asDrawn.collectorFall.basis, moved.asDrawn.collectorFall.text]).toEqual(['least', '5%, the least fall drawn']);
    // and below it: the tight layer wins again
    const under = buildModel(spec, { tightSlope: 3, design: { collectorFall: 1 } }, FINAL_STATE, { flows: false });
    expect([under.asDrawn.collectorFall.basis, under.asDrawn.collectorFall.text]).toEqual(['tightLayer', '3%, following the tight layer']);
    expect(under.asDrawn.collectorFall.note).toContain('least fall drawn (1%)');
  });
  it('the card can show the fall drawn in every build state, before the pipe is laid too', () => {
    for (const st of [EMPTY_STATE, spec.steps.find((x) => x.id === '4-4').state, spec.steps.find((x) => x.id === '4-5').state]) {
      const m = buildModel(spec, site, st, { flows: false });
      expect(m.asDrawn.collectorFall.text).toBe('25%, following the tight layer');
      expect(!!dimOf(m, 'collectorFall')).toBe(!!st.collector); // the line itself shows once the collector is laid
    }
    expect(buildModel({}, {}, null).asDrawn).toEqual({});
  });
  it('side-slope dimension lines carry the caution of the data file, and lie on the slopes as drawn', () => {
    const cutDef = spec.dims.find((d) => d.id === 'cutSideSlope');
    const moundDef = spec.dims.find((d) => d.id === 'moundSideSlope');
    for (const o of [{}, { design: { cutSideSlope: 0.5, moundSideSlope: 4 } }, { hillSlope: 40, swaleDepth: 3, design: { cutSideSlope: 2, moundSideSlope: 1.5 } }]) {
      const m = buildModel(spec, o, FINAL_STATE, { flows: false });
      const LL = m.layout;
      const Tp = LL.ground.Tplane;
      const c = dimOf(m, 'cutSideSlope');
      expect([c.partId, c.specId, c.status, c.kind, c.slopeAs]).toEqual(['cut', 'cutSideSlope', 'noNumber', 'slope', 'runPerRise']);
      expect(c.caution).toBe(cutDef.caution);
      expect(c.caution).toBe('Drawn shape only. The manual gives no safe slope.');
      expect(c.measured).toBeCloseTo(LL.cut.bankSlope, 9);
      expect(c.text).toBe(fillText(cutDef.dimText, { run: formatFeetInches(c.measured) }));
      // on the bank: from the foot on the floor of the cut up to the original ground
      expect(c.a[1]).toBeCloseTo(Tp(c.a[2]), 9);
      expect(c.b[1]).toBeCloseTo(LL.ground.O(c.b[0], c.b[2]), 4);
      for (let k = 0; k <= 10; k++) {
        const p = c.a.map((v, j) => v + ((c.b[j] - v) * k) / 10);
        expect(p[1], `cut bank point ${k}`).toBeCloseTo(LL.cut.surfFinal(p[0], p[2]), 6);
      }
      // feet out for each foot up, measured from the floor of the cut (which lies on the tight layer)
      const out = Math.hypot(c.b[0] - c.a[0], c.b[2] - c.a[2]);
      expect(out / (c.b[1] - Tp(c.b[2]))).toBeCloseTo(c.measured, 6);
      const d = dimOf(m, 'moundSideSlope');
      expect([d.partId, d.specId, d.status, d.kind, d.slopeAs]).toEqual(['soilCover', 'moundSideSlope', 'noNumber', 'slope', 'runPerRise']);
      expect(d.caution).toBe(moundDef.caution);
      expect(d.measured).toBeCloseTo(LL.mound.sideSlope, 9);
      expect(d.text).toBe(fillText(moundDef.dimText, { run: formatFeetInches(d.measured) }));
      // on the side of the mound: from the edge of its top down to the original ground
      expect(d.a[1]).toBeCloseTo(LL.Ecrest, 9);
      expect(d.b[1]).toBeCloseTo(LL.ground.O(d.b[0], d.b[2]), 4);
      for (let k = 1; k <= 9; k++) {
        const p = d.a.map((v, j) => v + ((d.b[j] - v) * k) / 10);
        expect(p[1], `mound side point ${k}`).toBeCloseTo(LL.mound.at(p[0], p[2], LL.ground.O(p[0], p[2])), 6);
      }
      expect(Math.hypot(d.b[0] - d.a[0], d.b[2] - d.a[2]) / (d.a[1] - d.b[1])).toBeCloseTo(d.measured, 6);
    }
    expect(dimOf(model, 'cutSideSlope').text).toBe('1 ft out for each 1 ft up');
    expect(dimOf(model, 'moundSideSlope').text).toBe('2 ft out for each 1 ft down');
    // at the defaults the side of the mound is the finished surface all along the line
    const d = dimOf(model, 'moundSideSlope');
    const st = {};
    for (let k = 1; k <= 9; k++) {
      const p = d.a.map((v, j) => v + ((d.b[j] - v) * k) / 10);
      expect(L.stackAt(p[0], p[2], st).top).toBeCloseTo(p[1], 4);
    }
  });
  it('every dimension line carries the caution of its spec entry, or null', () => {
    const entries = new Map([...spec.site, ...spec.dims, ...spec.drawn].map((e) => [e.id, e]));
    const withCaution = [...entries.values()].filter((e) => e.caution).map((e) => e.id);
    expect(withCaution).toEqual(['cutSideSlope', 'moundSideSlope']);
    for (const d of model.dims) expect(d.caution, d.id).toBe(entries.get(d.specId).caution ?? null);
  });
  it('the frost dimension takes its words from the data file', () => {
    const deep = buildModel(spec, { frostDepth: 3 }, FINAL_STATE, { flows: false });
    const d = dimOf(deep, 'frostDepthAtOutlet');
    const words = spec.site.find((e) => e.id === 'frostDepth').dimText;
    expect(d.text).toBe(fillText(words, { cover: formatFeetInches(d.measured), frost: '3 ft' }));
    expect(d.text).toMatch(/^\d.* \(frost depth 3 ft\)$/);
  });
});

describe('the ground around the spring box, and the pipe below the wall', () => {
  it('the soil banked around the box is drawn falling away from the box wall on every side, at boxPadFall', () => {
    const fall = spec.drawn.find((d) => d.id === 'boxPadFall').value / 100;
    const width = spec.drawn.find((d) => d.id === 'boxPadWidth').value;
    for (const o of [{}, { hillSlope: 40, slopeBelowBench: 5 }, { boxDistance: 30, boxFall: 6, swaleDepth: 3 }]) {
      const LL = buildLayout(spec, resolveSite(spec, o), FINAL_STATE);
      const b = LL.box;
      expect(b.padFall).toBeCloseTo(fall, 12);
      expect(b.padWidth).toBeCloseTo(width, 12);
      // the profile the model banks the soil to: level with the pad at the wall, falling 5% across the pad
      expect(b.padProfile(0)).toBeCloseTo(b.Gpad, 12);
      expect(b.padProfile(width)).toBeCloseTo(b.Gpad - fall * width, 12);
      expect(b.rim - b.Gpad).toBeCloseTo(1, 9); // the box top is measured from the banked soil
      // on the finished surface as drawn: walk straight out from the middle of each wall and from each corner
      const st = {};
      const top = (x, z) => LL.stackAt(x, z, st).top;
      const xm = 0;
      const zm = (b.z0 + b.z1) / 2;
      const rays = [[xm, b.z0, 0, -1], [xm, b.z1, 0, 1], [b.x0, zm, -1, 0], [b.x1, zm, 1, 0], [b.x0, b.z0, -0.7071, -0.7071], [b.x1, b.z0, 0.7071, -0.7071], [b.x0, b.z1, -0.7071, 0.7071], [b.x1, b.z1, 0.7071, 0.7071]];
      for (const [x, z, dx, dz] of rays) {
        let prev = top(x + dx * 0.02, z + dz * 0.02);
        expect(prev, 'at the wall the ground is no higher than the pad').toBeLessThanOrEqual(b.Gpad + 1e-6);
        expect(b.rim - prev, 'box top at least 1 ft above the ground at the wall').toBeGreaterThanOrEqual(1 - 1e-6);
        for (let d = 0.25; d <= width + 1e-9; d += 0.25) {
          const y = top(x + dx * d, z + dz * d);
          // never rising away from the box, and never above the 5% profile's start
          expect(y, `${JSON.stringify(o)} ray ${dx},${dz} at ${d} ft`).toBeLessThanOrEqual(prev + 1e-6);
          // where the banked soil is the surface it falls exactly boxPadFall
          const dist = distToRect(x + dx * d, z + dz * d, b.x0, b.x1, b.z0, b.z1);
          if (Math.abs(y - b.padProfile(dist)) < 1e-6) expect(y).toBeCloseTo(b.Gpad - fall * dist, 6);
          else expect(y, 'higher ground than the banked soil, still falling away').toBeGreaterThan(b.padProfile(dist));
          prev = y;
        }
      }
    }
    // at the defaults the banked soil is the surface on the downhill side, and it falls 5% there
    const b = L.box;
    const st = {};
    const zm = (b.z0 + b.z1) / 2;
    expect(L.stackAt(b.x1 + 1, zm, st).top).toBeCloseTo(b.Gpad - 0.05 * 1, 6);
    expect(L.stackAt(b.x1 + 2, zm, st).top).toBeCloseTo(b.Gpad - 0.05 * 2, 6);
  });
  it('steps 4-3 to 4-9: below the wall the pipe is drawn as laid, over open ground; nothing is put under it', () => {
    // how far the underside of the solid pipe is above the ground under it, between the wall and the old outlet
    const gapAt = (LL, z) => LL.solidPipe.invertAt(z) - LL.W.pipeWallDrawn - LL.stackAt(0, z, {}).top;
    const gapUnder = (LL) => {
      let gap = 0;
      for (let z = LL.zWd + 0.05; z <= LL.zOut; z += 0.05) gap = Math.max(gap, gapAt(LL, z));
      return gap;
    };
    const open = [];
    for (const s of spec.steps) {
      if (!s.state.solidPipe) continue;
      const LL = buildLayout(spec, site, s.state);
      const gap = gapUnder(LL);
      if (gap > 2 * IN) open.push(s.id);
      // the pipe itself is the same in every step: where the manual puts it (10 in above the tight layer at the wall), on a steady grade
      expect(LL.solidPipe.invertAt(LL.zW), s.id).toBeCloseTo(L.invW, 9);
      expect(LL.solidPipe.points, s.id).toEqual(L.solidPipe.points);
    }
    expect(open).toEqual(['4-3', '4-4', '4-5', '4-6', '4-7', '4-8', '4-9']);
    // those are the steps whose model note says so. The gap comes from where the manual puts the pipe: at the wall
    // it rests on the 10 in of gravel, so just below the wall it is about 10 in above the floor of the cut. From there
    // to the old outlet the floor of the cut follows the tight layer (25%) and the pipe falls 5%, so the gap grows
    for (const id of open) expect(spec.steps.find((s) => s.id === id).modelNote, id).toContain('drawn as laid');
    const at45 = buildModel(spec, site, spec.steps.find((s) => s.id === '4-5').state, { flows: false });
    const nearWall = gapAt(at45.layout, at45.layout.zWd + 0.05);
    expect(nearWall).toBeGreaterThan(8 * IN);
    expect(nearWall).toBeLessThan(12 * IN);
    const run = at45.layout.zOut - at45.layout.zWd;
    expect(gapUnder(at45.layout)).toBeGreaterThan(nearWall);
    expect(gapUnder(at45.layout)).toBeLessThan(nearWall + (site.tightSlope / 100 - at45.layout.solidPipe.grade) * run + 0.2);
    // with the tight layer as flat as the pipe, the gap stays what it is at the wall
    const flat = buildLayout(spec, resolveSite(spec, { tightSlope: 5 }), spec.steps.find((s) => s.id === '4-5').state);
    expect(gapUnder(flat)).toBeLessThan(11 * IN);
    // no body is invented to carry it: only ground, the wall, the pipes and the open water are drawn
    expect(at45.bodies.map((b) => b.partId).filter((p, i, a) => a.indexOf(p) === i).sort()).toEqual(['collectorPipe', 'cutoffWall', 'diversionDitch', 'groundwater', 'nativeSoil', 'solidPipe', 'tightLayer']);
    // once the cover goes on (step 4-10) the pipe is buried
    expect(gapUnder(buildLayout(spec, site, spec.steps.find((s) => s.id === '4-10').state))).toBe(0);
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
});

describe('one data file: the kernel reads no size that is missing from it', () => {
  const srcDir = new URL('../src/model/', import.meta.url);
  const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js'));
  const siteIds = new Set(spec.site.map((e) => e.id));
  const dimIdSet = new Set(spec.dims.map((e) => e.id));
  const drawnIds = new Set(spec.drawn.map((e) => e.id));
  it('the kernel carries no size of its own: DRAWN_FALLBACKS is empty', () => {
    expect(DRAWN_FALLBACKS).toEqual({});
    const a = readSpec(spec);
    expect(Object.keys(a.drawn).sort()).toEqual([...drawnIds].sort());
    expect([...a.drawnDefs.values()].some((d) => d.fallback)).toBe(false);
    for (const d of spec.drawn) expect(Number.isFinite(a.drawn[d.id]), d.id).toBe(true);
  });
  it('every size named in the kernel source is an id of the data file (W = drawn, D and rules = dims, S = site)', () => {
    // In src/model, W.<id> / L.W.<id> is an illustration size, D.<id> a build size as drawn,
    // rules.<id> the manual's number and S.<id> a site value. (R is the manual's numbers in
    // checks.js only; elsewhere R is the rectangle of ground shown.)
    const used = { W: new Set(), D: new Set(), S: new Set(), rules: new Set(), R: new Set() };
    for (const f of files) {
      const text = fs.readFileSync(new URL(f, srcDir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const m of text.matchAll(/(?<![\w$])(W|D|S|rules)\.([A-Za-z_]\w*)/g)) used[m[1]].add(m[2]);
      if (f === 'checks.js') for (const m of text.matchAll(/(?<![\w$.])R\.([A-Za-z_]\w*)/g)) used.R.add(m[1]);
      // no size is looked up by a name built at run time, which this scan could not see
      expect(text, f).not.toMatch(/(?<![\w$])(W|D)\[/);
    }
    expect(used.W.size).toBeGreaterThan(55);
    expect(used.D.size).toBeGreaterThan(20);
    expect(used.S.size).toBeGreaterThan(14);
    expect([...used.W].filter((id) => !drawnIds.has(id)), 'drawn sizes missing from spec.drawn').toEqual([]);
    expect([...used.D].filter((id) => !dimIdSet.has(id)), 'build sizes missing from spec.dims').toEqual([]);
    expect([...used.rules, ...used.R].filter((id) => !dimIdSet.has(id)), 'rule numbers missing from spec.dims').toEqual([]);
    expect([...used.S].filter((id) => !siteIds.has(id)), 'site values missing from spec.site').toEqual([]);
    // and the other way round: every drawn size of the data file is used by the kernel, except the four
    // that are for the viewer (scale figure, shovel, grid) and for the build steps (the dig share)
    expect([...drawnIds].filter((id) => !used.W.has(id)).sort()).toEqual(['cutProgressFirstStep', 'gridSpacing', 'personHeight', 'shovelLength']);
  });
  it('building the model in every state, at many site settings, reads only sizes the data file has', () => {
    // Watch the kernel at work: every read of a drawn size, a build size or a site value goes
    // through these three tables. A read of a name that is not there is recorded.
    const watched = JSON.parse(JSON.stringify(spec));
    const a = readSpec(watched);
    const missing = new Set();
    const read = { drawn: new Set(), dims: new Set() };
    const watch = (table, name) => new Proxy(table, {
      get(target, key) {
        if (typeof key === 'string') {
          if (key in target) read[name].add(key);
          else if (key !== 'then' && key !== 'toJSON') missing.add(`${name}.${key}`);
        }
        return target[key];
      },
    });
    a.drawn = watch(a.drawn, 'drawn');
    a.dims = watch(a.dims, 'dims');
    let seed = 31337;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sites = [{}];
    for (let i = 0; i < 6; i++) {
      const o = {};
      for (const d of spec.site) if (typeof d.min === 'number') o[d.id] = rnd() < 0.2 ? d.min : rnd() < 0.25 ? d.max : d.min + (d.max - d.min) * rnd();
      sites.push(o);
    }
    const states = [FINAL_STATE, EMPTY_STATE, ...spec.steps.map((x) => x.state), { ...FINAL_STATE, demo: 'pipeBlocked' }, { ...FINAL_STATE, demo: 'ditchWrong' }];
    let built = 0;
    for (const [i, o] of sites.entries()) {
      for (const st of i === 0 ? states : [FINAL_STATE, states[2 + ((i * 7) % spec.steps.length)]]) {
        const m = buildModel(watched, o, st, { flows: i < 2 });
        expect(m.errors).toEqual([]);
        for (const b of m.bodies) for (let k = 0; k < b.positions.length; k += 97) expect(Number.isFinite(b.positions[k]), b.id).toBe(true);
        built++;
      }
    }
    expect(built).toBe(states.length + 12);
    expect([...missing]).toEqual([]);
    // the watch really sees the reads: all but the four viewer-only drawn sizes were read from the data file's values
    expect([...drawnIds].filter((id) => !read.drawn.has(id)).sort()).toEqual(['cutProgressFirstStep', 'gridSpacing', 'personHeight', 'shovelLength']);
    expect(read.dims.size).toBeGreaterThan(20);
    // and it does catch a size that is missing: take one out of the data file and the model says so
    const broken = JSON.parse(JSON.stringify(spec));
    broken.drawn = broken.drawn.filter((d) => d.id !== 'pipeCapDrawn');
    const ab = readSpec(broken);
    const lost = new Set();
    ab.drawn = new Proxy(ab.drawn, { get: (target, key) => { if (typeof key === 'string' && !(key in target)) lost.add(key); return target[key]; } });
    buildModel(broken, {}, FINAL_STATE, { flows: false });
    expect([...lost]).toEqual(['pipeCapDrawn']);
  }, 120000);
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

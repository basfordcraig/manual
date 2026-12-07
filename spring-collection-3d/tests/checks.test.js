// The 15 checks: pass at the defaults, and each can be made to fail.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { buildLayout, buildModel, buildNotes, evaluateChecks, resolveSite, TEXT_FALLBACKS, FINAL_STATE, EMPTY_STATE } from '../src/model/index.js';

const spec = JSON.parse(fs.readFileSync(new URL('../spec/model-spec.json', import.meta.url), 'utf8'));
// `wrong`: sizes of spec.dims drawn wrong on purpose (not clamped). It is not a site value: it goes
// to buildLayout as { builtWrong }, which exists for these tests only. No slider can do this.
const run = (overrides = {}, state = FINAL_STATE, wrong = null) => {
  const site = resolveSite(spec, overrides);
  const layout = buildLayout(spec, site, state, wrong ? { builtWrong: wrong } : undefined);
  return { site, layout, checks: evaluateChecks(spec, site, layout) };
};
const kernelSource = fs.readFileSync(new URL('../src/model/checks.js', import.meta.url), 'utf8');
const failing = (checks) => checks.filter((c) => !c.pass).map((c) => c.id);
const keysIn = (text) => (text.match(/\{(\w+)\}/g) || []).map((k) => k.slice(1, -1));

describe('at the default site values, everything built', () => {
  const { site, layout, checks } = run();
  it('returns the 15 checks in order', () => {
    expect(checks.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });
  for (let id = 1; id <= 15; id++) {
    it(`check ${id} passes`, () => {
      const c = checks[id - 1];
      expect(c.pass, JSON.stringify(c)).toBe(true);
      expect(c.reasons).toEqual([]);
    });
  }
  it('builds a layout itself when none is given', () => {
    const again = evaluateChecks(spec, site);
    expect(again.map((c) => c.pass)).toEqual(checks.map((c) => c.pass));
    expect(JSON.stringify(again)).toBe(JSON.stringify(evaluateChecks(spec, site, layout)));
  });
  it('gives every {value} the spec texts use, as ready-to-show text', () => {
    for (const sc of spec.checks) {
      const c = checks.find((x) => x.id === sc.id);
      const texts = [sc.pass, sc.fail, ...(sc.failReasons || []).map((r) => r.text)];
      for (const key of new Set(texts.flatMap(keysIn))) {
        expect(typeof c.values[key], `check ${sc.id} {${key}}`).toBe('string');
        expect(c.values[key].length, `check ${sc.id} {${key}}`).toBeGreaterThan(0);
      }
      expect(c.parts).toEqual(sc.parts);
    }
  });
  it('gives the measured numbers too, all finite', () => {
    for (const c of checks) for (const [k, v] of Object.entries(c.values)) if (typeof v === 'number') expect(Number.isFinite(v), `check ${c.id} ${k}`).toBe(true);
    const v = (id) => checks[id - 1].values;
    expect(v(1).depthFt).toBeCloseTo(4, 9);
    expect(v(1).depth).toBe('4 ft');
    expect(v(1).min).toBe('3 ft');
    expect(v(3).keyDepthFt).toBeCloseTo(1, 6);
    expect(v(4).haveFt).toBeCloseTo(10 / 12, 6);
    expect(v(4).have).toBe('10 in');
    expect(v(5).collectorFall).toBe('25%'); // it follows the tight layer (placeholder: 25%, the hillside slope)
    expect(v(5).solidFall).toBe('5%'); // 9 in of fall over 15 ft
    expect(v(7).tuck).toBe('1 ft');
    expect(v(8).coverFt).toBeGreaterThanOrEqual(5);
    expect(v(8).depth).toBe('1 ft 3 in');
    expect(v(8).rangeMin).toBe('1 ft');
    expect(v(8).rangeMax).toBe('1 ft 6 in');
    expect(v(9).inletBelow).toBe('9 in');
    expect(v(9).overflowBelowInlet).toBe('4 in');
    expect(v(9).overflowBelow).toBe('1 ft 1 in');
    expect(v(9).inletWhere).toBe('9 in below');
    expect(v(9).pipeUpFt).toBeLessThan(-1); // the pipe to the box stays well under the ground
    expect(v(2).pitDepthFt).toBeLessThan(-0.5); // the box pit and the pipe trench stay out of the tight layer
    expect(v(2).trenchDepthFt).toBeLessThan(-0.5);
    expect(v(4).nearWall).toBe('1 ft 5 1/2 in');
    expect(v(10).have).toBe('6 in');
    expect(v(11).have).toBe('1 ft');
    expect(v(11).overlap).toBe('2 in');
    expect(v(12).outletDepth).toBe('4 ft 6 in');
    expect(v(12).frost).toBe('4 ft 6 in');
    expect(v(13).outfall).toBe('6 in');
    expect(v(14).distance).toBe('50 ft');
    expect(v(14).endBelowFt).toBeGreaterThan(0);
  });
  it('passes at every build step of the spec too (the checks describe the design, not the progress)', () => {
    for (const s of spec.steps || []) {
      const r = run({}, s.state);
      expect(failing(r.checks), `step ${s.id}`).toEqual([]);
    }
    expect(failing(run({}, EMPTY_STATE).checks)).toEqual([]);
  });
});

describe('each check can fail', () => {
  // [check id, what is changed, site overrides, state, a reason that must be named, sizes built wrong]
  // "built wrong" draws the model with a size other than the manual's, to prove
  // the check measures it. Checks 4, 5, 10 and 11 hold for every slider setting
  // (the model always draws those sizes as the manual gives them, and
  // resolveSite clamps every slider to its range), so only a size built wrong
  // on purpose can make them fail.
  const cases = [
    [1, 'tight layer only 2 ft down at the eye', { depthToTightAtEye: 2 }, FINAL_STATE, 'tooShallow'],
    [2, 'steep hill, flatter tight layer, wall far from the eye: the tight layer comes out of the ground in the bed', { hillSlope: 50, tightSlope: 8, eyeToWall: 11 }, FINAL_STATE, 'notOnTight'],
    [2, 'a flatter tight layer: the pit for the spring box cuts into it', { tightSlope: 8 }, FINAL_STATE, 'pitInTight'],
    [2, 'an 8 ft box: its pit cuts into the tight layer', { boxHeight: 8 }, FINAL_STATE, 'pitInTight'],
    [2, 'a flatter tight layer and 3 ft of fall to the box: the pipe trench cuts into it too', { tightSlope: 8, boxFall: 3 }, FINAL_STATE, 'trenchInTight'],
    [2, 'a level tight layer: the box pit goes right through it as it is drawn (4 ft)', { tightSlope: 0 }, FINAL_STATE, 'pitThroughTight'],
    [2, 'no key trench (built wrong)', {}, FINAL_STATE, 'noKey', { keyDepth: 0 }],
    [2, 'key trench 5 ft deep: through the tight layer as it is drawn, 4 ft (built wrong)', {}, FINAL_STATE, 'keyThrough', { keyDepth: 60 }],
    [3, 'steep hill, level tight layer, wall far from the eye: the wall has nothing to key into', { hillSlope: 50, tightSlope: 0, eyeToWall: 11 }, FINAL_STATE, 'notKeyed'],
    [4, 'only 6 in of gravel around the pipe (built wrong)', {}, FINAL_STATE, 'tooLittleGravel', { gravelAroundPipe: 6 }],
    [5, 'level collector pipe on a level tight layer (built wrong)', { tightSlope: 0 }, FINAL_STATE, 'collectorNotFalling', { collectorFall: 0 }],
    [6, 'demo: pipe blocked', {}, { ...FINAL_STATE, demo: 'pipeBlocked' }, 'pipeBlocked'],
    [6, 'wall built, solid pipe left out', {}, { ...FINAL_STATE, solidPipe: false }, 'pipeMissingAtStep'],
    [6, 'pipe into the box before the overflow is in', {}, { ...FINAL_STATE, overflow: false }, 'boxWithoutOverflow'],
    [7, 'long cut, wall 20 ft from the eye, flatter tight layer: the membrane edge comes out of the ground', { cutLength: 25, eyeToWall: 20, tightSlope: 8 }, FINAL_STATE, 'edgeNotInSoil'],
    [7, 'no tuck (built wrong)', {}, FINAL_STATE, 'edgeNotInSoil', { membraneTuck: 0 }],
    [8, 'only 3 ft of cover', { coverDepth: 3 }, FINAL_STATE, 'coverTooThin'],
    [8, 'second membrane 24 in down (built wrong)', {}, FINAL_STATE, 'secondMembraneDepth', { secondMembraneDepth: 24 }],
    [9, '8 ft of fall to a 6 ft box', { boxFall: 8 }, FINAL_STATE, 'inletBelowFloor'],
    [9, 'box 40 ft away: the ground falls further than the pipe', { boxDistance: 40 }, FINAL_STATE, 'inletAboveRim'],
    [9, '6 ft 6 in of cover: the mound reaches the box, the box sits higher, and the water would stand below the supply outlet', { coverDepth: 6.5 }, FINAL_STATE, 'outletAboveWater'],
    [9, '2 ft of fall to a 6 ft box: the overflow is below the supply outlet', { boxFall: 2 }, FINAL_STATE, 'outletAboveWater'],
    [9, 'box 28 ft away: the pipe from the wall comes out of the ground before the box', { boxDistance: 28 }, FINAL_STATE, 'pipeOutOfGround'],
    [9, 'the layout of the review: flatter tight layer, box 23 ft away, 6 in of fall', { tightSlope: 8, boxDistance: 23, boxFall: 0.5 }, FINAL_STATE, 'pipeOutOfGround'],
    [9, 'overflow above the inlet (built wrong)', {}, FINAL_STATE, 'overflowNotBelowInlet', { overflowBelowInlet: -2 }],
    [10, 'supply outlet 3 in above the floor (built wrong)', {}, FINAL_STATE, 'outletTooLow', { supplyOutletAboveFloor: 3 }],
    [11, 'lid overlap 1 in (built wrong)', {}, FINAL_STATE, 'lidOverlapTooSmall', { lidOverlap: 1 }],
    [11, 'box top 6 in above ground (built wrong)', {}, FINAL_STATE, 'topTooLow', { boxTopAboveGround: 0.5 }],
    [12, 'frost depth 5 ft with a 6 ft box', { frostDepth: 5 }, FINAL_STATE, 'outletAboveFrost'],
    [12, '4 ft box (the minimum) with 4 ft 6 in of frost', { boxHeight: 4 }, FINAL_STATE, 'outletAboveFrost'],
    [13, 'level ground below the flat spot: nowhere to daylight', { slopeBelowBench: 0 }, FINAL_STATE, 'overflowNoDaylight'],
    [14, 'demo: wrong ditch', {}, { ...FINAL_STATE, demo: 'ditchWrong' }, 'runoffReachesSpring'],
    [14, 'a flatter tight layer: it comes up to the surface below the box, and the ditch arms cut into it there', { tightSlope: 8 }, FINAL_STATE, 'groundwater'],
    [14, 'a gentle hill over a steeper tight layer: the tight layer comes up under the ditch uphill', { hillSlope: 12 }, FINAL_STATE, 'groundwater'],
    [14, 'level ground below the flat spot: the arms cannot run out to the surface and end in a pocket', { slopeBelowBench: 0 }, FINAL_STATE, 'armEndPonds'],
    [14, 'ditch only 30 ft above the spring (built wrong)', {}, FINAL_STATE, 'highPointTooClose', { ditchDistance: 30 }],
    [15, 'level ground below the flat spot', { slopeBelowBench: 0 }, FINAL_STATE, 'overflowNoDaylight'],
  ];
  it('has a failing case for every one of the 15 checks', () => {
    expect([...new Set(cases.map((c) => c[0]))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });
  it('has an in-range slider setting or a demo (nothing built wrong) for every check that the sliders can break', () => {
    const plain = new Set(cases.filter((c) => !c[5]).map((c) => c[0]));
    expect([...plain].sort((a, b) => a - b)).toEqual([1, 2, 3, 6, 7, 8, 9, 12, 13, 14, 15]);
    // no case smuggles a wrong size in through the site values
    for (const c of cases) expect(c[2].design, c[1]).toBeUndefined();
  });
  it('a size built wrong cannot come in through the site values: overrides.design is clamped to the sliders', () => {
    // the same wrong sizes, sent the way a slider or a saved link would send them
    const wrong = Object.assign({}, ...cases.filter((c) => c[5]).map((c) => c[5]));
    expect(Object.keys(wrong).sort()).toEqual(['boxTopAboveGround', 'collectorFall', 'ditchDistance', 'gravelAroundPipe', 'keyDepth', 'lidOverlap', 'membraneTuck', 'overflowBelowInlet', 'secondMembraneDepth', 'supplyOutletAboveFloor']);
    const viaSite = run({ design: wrong });
    const def = (id) => spec.dims.find((d) => d.id === id);
    const toFt = (id, v) => (def(id).unit === 'in' ? v / 12 : def(id).unit === 'pct' ? v / 100 : v);
    // a size with no slider in the data file is not adjustable: it is drawn as the data file gives it
    for (const id of ['boxTopAboveGround', 'ditchDistance', 'gravelAroundPipe', 'keyDepth', 'lidOverlap', 'supplyOutletAboveFloor']) {
      expect(def(id).slider, id).toBeUndefined();
      expect(viaSite.site.design[id], id).toBeUndefined();
      expect(viaSite.layout.D[id], id).toBeCloseTo(toFt(id, def(id).value), 9);
    }
    // a size with a slider is held to that slider's range
    expect(viaSite.site.design).toEqual({ collectorFall: 1, membraneTuck: 6, secondMembraneDepth: 18, overflowBelowInlet: 2 });
    for (const [id, v] of Object.entries(viaSite.site.design)) expect(viaSite.layout.D[id], id).toBeCloseTo(toFt(id, v), 9);
    // so none of the rules those sizes belong to can be broken that way
    const reasons = viaSite.checks.flatMap((c) => c.reasons);
    for (const r of ['noKey', 'keyThrough', 'tooLittleGravel', 'collectorNotFalling', 'secondMembraneDepth', 'overflowNotBelowInlet', 'outletTooLow', 'lidOverlapTooSmall', 'topTooLow', 'highPointTooClose']) expect(reasons, r).not.toContain(r);
    expect(viaSite.layout.builtWrong).toBe(null);
  });
  // Every reason has its sentence in the data file. The kernel carries none of its own.
  const specReasons = new Map(spec.checks.map((c) => [c.id, new Map((c.failReasons || []).map((r) => [r.id, r.text]))]));
  it('the kernel carries no sentence of its own: TEXT_FALLBACKS is empty', () => {
    expect(TEXT_FALLBACKS).toEqual({ failReasons: {}, advisories: [] });
    // no sentence is written in the kernel's checks: its only quoted words are ids, part names and units
    const quoted = [...kernelSource.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2]);
    for (const q of quoted) expect(q.trim().split(/\s+/).length, `"${q}"`).toBeLessThanOrEqual(2);
  });
  it('every reason id and every note id written in the kernel has its sentence in the data file', () => {
    // Read the kernel's own source: the reason ids are the keys of the second argument of each push(id, { ... }).
    const src = kernelSource.replace(/\/\/.*$/gm, '');
    const found = new Map();
    let at = 0;
    for (;;) {
      const m = /\bpush\(\s*(\d+),\s*\{/g;
      m.lastIndex = at;
      const hit = m.exec(src);
      if (!hit) break;
      let depth = 1;
      let i = m.lastIndex;
      let part = '';
      const parts = [];
      for (; i < src.length && depth > 0; i++) {
        const ch = src[i];
        if (ch === '{' || ch === '(' || ch === '[') depth++;
        else if (ch === '}' || ch === ')' || ch === ']') depth--;
        if (depth === 0) break;
        if (ch === ',' && depth === 1) { parts.push(part); part = ''; } else part += ch;
      }
      parts.push(part);
      const ids = parts.map((p) => (p.trim().match(/^(\w+)/) || [])[1]).filter(Boolean);
      found.set(Number(hit[1]), ids);
      at = i;
    }
    expect([...found.keys()].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    for (const [id, ids] of found) {
      expect(ids.length, `check ${id}`).toBeGreaterThan(0);
      // the same ids, in the same order, as the data file's failReasons
      expect(ids, `check ${id}`).toEqual([...specReasons.get(id).keys()]);
      for (const r of ids) expect(specReasons.get(id).get(r).length, `check ${id} ${r}`).toBeGreaterThan(20);
    }
    const noteIds = [...src.matchAll(/notes\.push\(\{\s*id: '(\w+)'/g)].map((m) => m[1]);
    expect(noteIds.length).toBe(10);
    expect([...noteIds].sort()).toEqual(spec.advisories.map((x) => x.id).sort());
  });
  for (const [id, label, overrides, state, reason, wrong] of cases) {
    it(`check ${id} fails: ${label}`, () => {
      const { checks } = run(overrides, state, wrong);
      const c = checks[id - 1];
      expect(c.pass, JSON.stringify(c.values)).toBe(false);
      expect(c.reasons).toContain(reason);
      // every reason given has a sentence, and every {value} in it is ready-to-show text
      expect(c.messages.map((m) => m.id)).toEqual(c.reasons);
      for (const m of c.messages) {
        const want = specReasons.get(id).get(m.id);
        expect(want, `check ${id} reason ${m.id} has no sentence in the data file`).toBeTruthy();
        expect(m.text).toBe(want);
        expect(m.fallback).toBe(false);
        for (const key of keysIn(m.text)) expect(typeof c.values[key], `check ${id} ${m.id} {${key}}`).toBe('string');
      }
      // and the model still draws
      const m = buildModel(spec, resolveSite(spec, overrides), state, wrong ? { builtWrong: wrong } : {});
      expect(m.errors).toEqual([]);
      expect(m.bodies.length).toBeGreaterThan(1);
    });
  }
  it('the water level is the overflow: with the outlet under water the rule passes, and says by how much', () => {
    const d = run();
    const ok = d.checks[8];
    expect(d.layout.box.waterDepth).toBeCloseTo(1.66, 2); // 1 ft 8 in of water
    expect(ok.values.waterOverOutletFt).toBeCloseTo(d.layout.box.waterDepth - 0.5 - 1.25 / 12, 6); // outlet 6 in up, 1 1/4 in pipe
    expect(ok.values.waterOverOutletFt).toBeGreaterThan(1); // a real margin at the defaults, not a couple of inches
    const dry = run({ boxFall: 2 }).checks[8];
    expect(dry.values.waterOverOutletFt).toBeLessThan(0);
    expect(dry.values.waterShort).toMatch(/in$/);
    // the model then draws no water in the supply outlet or the supply line
    const m = buildModel(spec, resolveSite(spec, { boxFall: 2 }), FINAL_STATE);
    const w = m.bodies.find((b) => b.id === 'waterInPipes');
    expect(w.bbox.max[2]).toBeLessThan(m.layout.box.z1 + 20); // only as far as the overflow end, not down the supply line
    const full = buildModel(spec, resolveSite(spec, {}), FINAL_STATE);
    expect(full.bodies.find((b) => b.id === 'waterInPipes').bbox.max[2]).toBeGreaterThan(full.layout.box.z1 + 40);
  });
  it('the key trench is compared with the thickness the tight layer is drawn at (4 ft), not with a band that grows with it', () => {
    expect(run({}, FINAL_STATE, { keyDepth: 47 }).checks[1].reasons).not.toContain('keyThrough');
    expect(run({}, FINAL_STATE, { keyDepth: 48 }).checks[1].reasons).toContain('keyThrough');
    expect(run({}, FINAL_STATE, { keyDepth: 100 }).checks[1].reasons).toContain('keyThrough');
  });
  it('some reasons only guard how the model is built: no slider setting can make them fire', () => {
    // The model always draws these as the manual gives them (the wall top IS the gravel top, the
    // ditch floor always falls, the high point is always at the top centre, the box inlet is the
    // "fall to the box" slider below the collector, which is never under 6 in). They stay in the
    // checks so that a later change to the layout cannot break the rule unseen. What is drawn is
    // tested on the built bodies in tests/model.test.js. If one of them fires here, the layout
    // has changed: add a failing case for it above.
    const guards = { 3: ['pointNotDownhill', 'topNotLevel'], 9: ['inletNotBelowCollector', 'overflowNotBelowCollector'], 14: ['highPointNotTopCentre', 'lowSpot', 'bermWrongSide'], 15: ['tooLittleFall'] };
    for (const [id, list] of Object.entries(guards)) for (const r of list) expect(specReasons.get(Number(id)).has(r), `${id} ${r}`).toBe(true);
    let seed = 99;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const fired = [];
    for (let i = 0; i < 40; i++) {
      const o = {};
      for (const d of spec.site) if (typeof d.min === 'number') o[d.id] = rnd() < 0.2 ? d.min : rnd() < 0.25 ? d.max : d.min + (d.max - d.min) * rnd();
      const { checks } = run(o);
      for (const [id, list] of Object.entries(guards)) for (const r of checks[id - 1].reasons) if (list.includes(r)) fired.push(`${id}:${r} ${JSON.stringify(o)}`);
    }
    expect(fired).toEqual([]);
  }, 60000);
  it('check 1 passes on rock however shallow', () => {
    expect(run({ depthToTightAtEye: 2, tightIsRock: true }).checks[0].pass).toBe(true);
  });
  it('check 14 names what is wrong with the wrong ditch', () => {
    const c = run({}, { ...FINAL_STATE, demo: 'ditchWrong' }).checks[13];
    expect(c.pass).toBe(false);
    expect(c.reasons).toEqual(expect.arrayContaining(['armTowardSpring', 'armEndsTooHigh', 'runoffReachesSpring']));
    expect(c.values.reached).toBeGreaterThan(0);
  });
  it('a size on the wrong side reads in plain words ("11 ft above"), never as "minus ... below"', () => {
    const c = run({ slopeBelowBench: 0 }).checks[13];
    expect(c.values.endBelowFt).toBeLessThan(0);
    expect(c.values.endWhere).toMatch(/^\d.* above$/);
    const said = c.messages.find((m) => m.id === 'armEndsTooHigh').text.replace(/\{(\w+)\}/g, (all, k) => c.values[k]);
    expect(said).toContain(`its end is now ${c.values.endWhere} the lowest part of the spring box`);
    expect(said).not.toMatch(/minus/);
    // at the defaults the same value reads "... below"
    expect(run().checks[13].values.endWhere).toMatch(/ below$/);
    // check 9: an inlet above the collector pipe (built wrong) reads "above"
    const up = run({}, FINAL_STATE, { overflowBelowInlet: -2 }).checks[8];
    expect(up.values.overflowWhereInlet).toBe('2 in above');
  });
  it('check 15 is about fall only: a pipe that arrives too low for the box fails check 9, once', () => {
    for (const o of [{ boxFall: 8 }, { boxFall: 2 }, { coverDepth: 6.5 }, { boxDistance: 40 }]) {
      const { checks } = run(o);
      expect(checks[8].pass, JSON.stringify(o)).toBe(false);
      expect(checks[14].pass, JSON.stringify(o)).toBe(true);
    }
    expect([...specReasons.get(15).keys()]).toEqual(['tooLittleFall', 'overflowNoDaylight']);
  });
  it('the defaults are not one slider step from failing: two steps either way on any slider keep checks 9 and 15 passing', () => {
    const tries = [];
    for (const d of spec.site) if (typeof d.min === 'number') for (const k of [-2, -1, 1, 2]) tries.push([`${d.id} ${k}`, { [d.id]: Math.min(d.max, Math.max(d.min, d.value + k * d.step)) }]);
    for (const d of spec.dims) if (d.slider) for (const k of [-2, -1, 1, 2]) tries.push([`${d.id} ${k}`, { design: { [d.id]: Math.min(d.slider.max, Math.max(d.slider.min, d.value + k * d.slider.step)) } }]);
    expect(tries.length).toBeGreaterThan(100);
    for (const [name, o] of tries) {
      const { checks } = run(o);
      expect(checks[8].reasons, name).toEqual([]);
      expect(checks[14].reasons, name).toEqual([]);
    }
  }, 120000);
  it('the membrane covers the wall top however far the wings go into the banks', () => {
    for (const o of [{ wingEmbed: 13 }, { wingEmbed: 24 }, { membraneTuck: 6 }, { wingEmbed: 24, membraneTuck: 6 }, { wingAngle: 30 }, { wingAngle: 60, wingEmbed: 24 }]) {
      const r = run({ design: o });
      expect(r.checks[6].reasons, JSON.stringify(o)).toEqual([]);
      // every corner of the wall top lies inside the membrane outline, and the edges that are
      // tucked into the soil are a full tuck beyond the gravel and the wall
      const m1 = r.layout.bed.membraneOutline;
      expect(r.checks[6].values.coverMarginFt, JSON.stringify(o)).toBeGreaterThanOrEqual(-1e-9);
      for (const p of r.layout.wall.footprint) expect(r.layout.bed.inM1(p[0], p[1]), JSON.stringify(o)).toBe(true);
      expect(m1.length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('advisories', () => {
  const notes = (o = {}, state = FINAL_STATE) => buildNotes(buildLayout(spec, resolveSite(spec, o), state));
  const get = (list, id) => list.find((n) => n.id === id);
  it('come as the data file\'s, in its order, with every word from the data file', () => {
    const n = notes();
    expect(n.map((x) => x.id)).toEqual(spec.advisories.map((a) => a.id));
    expect(n.map((x) => x.id)).toEqual(['tightUnderBox', 'moundHeight', 'tightAtOutlet', 'ditchTightBelowBox', 'storage', 'pipeAboveGround', 'bedAboveGround', 'tightAboveOutlet', 'frostNoMargin', 'wingsPastEye']);
    for (const x of n) {
      const a = spec.advisories.find((s) => s.id === x.id);
      expect(typeof x.active).toBe('boolean');
      expect(x.fallback, x.id).toBe(false);
      expect(x.text, x.id).toBe(a.text);
      expect(x.text.length, x.id).toBeGreaterThan(20);
      expect(x.level, x.id).toBe(a.level);
      expect(['note', 'warning']).toContain(x.level);
      expect(x.more, x.id).toBe(a.more ?? null);
      expect(x.check, x.id).toBe(a.check ?? null);
      expect(x.showWhen, x.id).toBe(a.showWhen ?? null);
      expect(x.question, x.id).toBe(a.question ?? null);
      expect(x.parts, x.id).toEqual(a.parts);
      for (const key of keysIn(`${x.text} ${x.more ?? ''}`)) expect(typeof x.values[key], `${x.id} {${key}}`).toBe('string');
    }
    // a warning names its check, and brings its longer text and its open question
    const w = get(n, 'pipeAboveGround');
    expect([w.level, w.check]).toEqual(['warning', 9]);
    expect(w.more).toContain('The manual has no rule for this.');
    expect(w.question).toMatch(/\?/);
  });
  it('a note the data file has no sentence for is not dropped: it comes back marked, with no text', () => {
    const bare = JSON.parse(JSON.stringify(spec));
    bare.advisories = bare.advisories.filter((a) => a.id !== 'bedAboveGround');
    bare.checks.find((c) => c.id === 14).failReasons = bare.checks.find((c) => c.id === 14).failReasons.filter((r) => r.id !== 'armEndPonds');
    const L = buildLayout(bare, resolveSite(bare, { slopeBelowBench: 0 }), FINAL_STATE);
    const n = buildNotes(L).find((x) => x.id === 'bedAboveGround');
    expect([n.fallback, n.text]).toEqual([true, '']);
    const m = evaluateChecks(bare, null, L)[13].messages.find((x) => x.id === 'armEndPonds');
    expect(m.fallback).toBe(true);
    expect(m.text).toBe(bare.checks.find((c) => c.id === 14).fail); // the check's catch-all sentence, from the data file
  });
  it('says when the pipe from the wall comes out of the ground before the box, and check 9 fails on it', () => {
    expect(get(notes(), 'pipeAboveGround').active).toBe(false);
    const r = run({ boxDistance: 28 });
    expect(failing(r.checks)).toEqual([9]);
    expect(r.checks[8].reasons).toEqual(['pipeOutOfGround']);
    const n = get(buildNotes(r.layout), 'pipeAboveGround');
    // the note and the check read the same measurement
    expect(n.values.heightFt).toBe(r.checks[8].values.pipeUpFt);
    expect(n.values.height).toBe(r.checks[8].values.pipeUp);
    expect(n.active).toBe(true);
    expect(n.values.heightFt).toBeGreaterThan(0.25);
    // measured on the drawn pipe: its outer top against the finished ground over it
    const L = r.layout;
    const z = L.zBox0 - 0.25;
    const sp = L.solidPipe.points;
    const yc = sp[0][1] + ((sp[1][1] - sp[0][1]) * (z - sp[0][2])) / (sp[1][2] - sp[0][2]);
    expect(yc + L.solidPipe.radius + L.W.pipeWallDrawn).toBeGreaterThan(L.ground.Ffinal(0, z));
  });
  it('says when the gravel and the wall stand above the original ground', () => {
    expect(get(notes(), 'bedAboveGround').active).toBe(false); // at the defaults the bed is down in the cut
    const d = get(notes({ tightSlope: 8 }), 'bedAboveGround');
    expect(d.active).toBe(true);
    expect(d.values.heightFt).toBeCloseTo(0.11, 2); // at the point of the wall
    expect(get(notes({ tightSlope: 8, eyeToWall: 11 }), 'bedAboveGround').values.heightFt).toBeGreaterThan(0.6);
    expect(get(notes({ hillSlope: 12, depthToTightAtEye: 6 }), 'bedAboveGround').active).toBe(false);
  });
  it('says when the tight layer comes out above the flat spot at the old outlet', () => {
    expect(get(notes(), 'tightAboveOutlet').active).toBe(false);
    expect(get(notes(), 'tightAtOutlet').active).toBe(true);
    const n = notes({ hillSlope: 50, tightSlope: 8 });
    expect(get(n, 'tightAboveOutlet').active).toBe(true);
    expect(get(n, 'tightAboveOutlet').values.heightFt).toBeGreaterThan(0.5);
    expect(get(n, 'tightAtOutlet').active).toBe(false);
  });
  it('says when the supply outlet leaves right at frost depth, with no margin (check 12 passes: it measures to the bottom of the pipe)', () => {
    const r = run();
    const n = get(buildNotes(r.layout), 'frostNoMargin');
    expect(r.checks[11].pass).toBe(true);
    expect(r.checks[11].values.outletMarginFt).toBeCloseTo(0, 6); // the manual's own numbers: 6 ft box, top 1 ft up, outlet 6 in above the floor, frost 4 ft 6 in
    expect([n.active, n.level, n.check]).toEqual([true, 'warning', 12]);
    expect(n.values.cover).toBe('4 ft 6 in');
    expect(n.values.topAboveFt).toBeCloseTo(1.25 / 12, 6); // the whole 1 1/4 in pipe is above the frost line
    expect(n.values.topAbove).toBe('1 1/4 in'); // said to the quarter inch: pipe sizes come in quarters
    expect(n.question).toMatch(/top of the pipe/);
    expect(spec.checks.find((c) => c.id === 12).advisory).toBe('frostNoMargin');
    // a slightly taller box gives a margin, and the note goes
    expect(get(notes({ boxHeight: 6.25 }), 'frostNoMargin').active).toBe(false);
    // and when the outlet is above frost depth the check fails; the note is not needed
    expect(get(notes({ frostDepth: 5 }), 'frostNoMargin').active).toBe(false);
  });
  it('says when the wall\'s wings end uphill of the eye', () => {
    expect(get(notes(), 'wingsPastEye').active).toBe(false);
    const n = get(notes({ eyeToWall: 4 }), 'wingsPastEye');
    expect(n.active).toBe(true);
    expect(n.values.pastFt).toBeGreaterThan(0.3);
    expect(get(notes({ design: { wingAngle: 30 } }), 'wingsPastEye').active).toBe(true);
  });
  it('the heads-up notes that go with checks 2, 9 and 14 are up exactly when the check fails on that count', () => {
    for (const o of [{}, { tightSlope: 8 }, { tightSlope: 0 }, { boxHeight: 8 }, { boxDistance: 28 }, { hillSlope: 12 }, { tightSlope: 8, boxFall: 3 }]) {
      const r = run(o);
      const n = buildNotes(r.layout);
      const has = (id, list) => list.some((x) => r.checks[id - 1].reasons.includes(x));
      expect(get(n, 'tightUnderBox').active, JSON.stringify(o)).toBe(has(2, ['trenchInTight', 'pitInTight', 'pitThroughTight']));
      expect(get(n, 'pipeAboveGround').active, JSON.stringify(o)).toBe(has(9, ['pipeOutOfGround']));
      if (get(n, 'ditchTightBelowBox').active) expect(r.checks[13].reasons, JSON.stringify(o)).toContain('groundwater');
    }
  });
});

describe('runoff and the ditch', () => {
  const { layout } = run();
  const r = layout.runoff();
  it('seeds the same traces uphill of the ditch for both sets', () => {
    expect(r.withDitch.length).toBe(r.noDitch.length);
    expect(r.withDitch.length).toBeGreaterThan(10);
    for (const t of r.withDitch) {
      expect(t.seedUphillOfDitch).toBe(true);
      expect(t.seed[1]).toBeLessThan(-50);
    }
  });
  it('with the ditch, no trace reaches the works', () => {
    expect(r.withDitch.filter((t) => t.reachesWorks).length).toBe(0);
    expect(r.withDitch.filter((t) => t.caught).length).toBeGreaterThan(5);
  });
  it('without the ditch, at least one does', () => {
    expect(r.noDitch.filter((t) => t.reachesWorks).length).toBeGreaterThan(0);
  });
  it('a caught trace leaves at the end of an arm, below the spring box', () => {
    const t = r.withDitch.find((x) => x.caught);
    const n = t.points.length / 3;
    const last = [t.points[3 * n - 3], t.points[3 * n - 2], t.points[3 * n - 1]];
    expect(last[2]).toBeGreaterThan(layout.zBox1);
    expect(Math.abs(last[0])).toBeGreaterThan(layout.box.x1 + 5);
  });
  it('with the wrong ditch, runoff is led to the works', () => {
    const w = run({}, { ...FINAL_STATE, demo: 'ditchWrong' }).layout.runoff();
    expect(w.withDitch.filter((t) => t.reachesWorks).length).toBeGreaterThan(0);
  });
  // how a trace is drawn, in every state it is shown in
  const shapes = [
    ['everything built', {}, FINAL_STATE],
    ['bare site', {}, EMPTY_STATE],
    ['wrong ditch', {}, { ...FINAL_STATE, demo: 'ditchWrong' }],
    ['steep hill', { hillSlope: 50 }, FINAL_STATE],
    ['level ground below', { slopeBelowBench: 0 }, FINAL_STATE],
  ];
  for (const [name, o, state] of shapes) {
    it(`${name}: traces only run downhill, lie on the surface they run on, and never pile up`, () => {
      const L = run(o, state).layout;
      const rr = L.runoff();
      const st = {};
      for (const [set, mode] of [[rr.withDitch, 'force'], [rr.noDitch, false]]) {
        for (const t of set) {
          const p = t.points;
          const n = p.length / 3;
          expect(n).toBeLessThan(600);
          let rises = 0;
          for (let i = 1; i < n; i++) {
            const step = Math.hypot(p[3 * i] - p[3 * i - 3], p[3 * i + 1] - p[3 * i - 2], p[3 * i + 2] - p[3 * i - 1]);
            expect(step, `${name} point ${i}`).toBeGreaterThan(0.19);
            if (p[3 * i + 1] > p[3 * i - 2] + 1e-4) rises++;
          }
          // the only rises are where a hollow fills before it spills, and each is on record
          expect(rises).toBeLessThanOrEqual(t.ponds.length);
          for (const pond of t.ponds) expect(pond.depth).toBeGreaterThanOrEqual(0);
          // on the surface: every 7th point against the ground it runs on (pond crossings are at the water level, above it)
          for (let i = 0; i < n; i += 7) {
            const y = L.stackAt(p[3 * i], p[3 * i + 2], st, mode).top;
            if (t.ponds.length) expect(p[3 * i + 1]).toBeGreaterThan(y + 0.08 - 1e-3);
            else expect(Math.abs(p[3 * i + 1] - (y + 0.08)), `${name} point ${i}`).toBeLessThan(2e-3);
          }
        }
      }
    });
  }
  it('at the defaults no trace meets a hollow: nothing ponds at the mound, at the arm ends or beside the box', () => {
    for (const t of [...r.withDitch, ...r.noDitch]) {
      expect(t.ponded).toBe(false);
      expect(t.ponds.filter((p) => p.depth > 0.02)).toEqual([]);
    }
    // without the ditch, the traces that come down the swale run on past the works and down the hill
    for (const t of r.noDitch.filter((x) => x.reachesWorks)) expect(t.points[t.points.length - 1]).toBeGreaterThan(layout.zBox1 + 20);
  });
  it('the wrong ditch ends in pockets where water stands, and says how deep', () => {
    const c = run({}, { ...FINAL_STATE, demo: 'ditchWrong' }).checks[13];
    expect(c.reasons).toContain('armEndPonds');
    expect(c.values.endPocketFt).toBeGreaterThan(0.1);
    const ok = run().checks[13];
    expect(ok.values.endPocketFt).toBeLessThan(0.02);
  });
});

describe('every sentence comes from the data file: a sweep of the site sliders and the build states', () => {
  const reasonText = new Map(spec.checks.map((c) => [c.id, new Map(c.failReasons.map((r) => [r.id, r.text]))]));
  const noteDef = new Map(spec.advisories.map((a) => [a.id, a]));
  const sliders = spec.site.filter((d) => typeof d.min === 'number');
  const designSliders = spec.dims.filter((d) => d.slider);
  let seed = 4242;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const randomSite = (withDesign) => {
    const o = {};
    for (const d of sliders) o[d.id] = rnd() < 0.2 ? d.min : rnd() < 0.25 ? d.max : d.min + (d.max - d.min) * rnd();
    for (const d of spec.site) if (typeof d.value === 'boolean') o[d.id] = rnd() < 0.5;
    if (withDesign) {
      o.design = {};
      for (const d of designSliders) o.design[d.id] = rnd() < 0.3 ? d.slider.min : rnd() < 0.4 ? d.slider.max : d.slider.min + (d.slider.max - d.slider.min) * rnd();
    }
    return o;
  };
  // site settings: the defaults, every slider alone at each end, every design slider alone at each end,
  // all at their lowest, all at their highest, and 40 random mixes (half of them with the design sliders moved)
  const sites = [['defaults', {}]];
  for (const d of sliders) for (const end of ['min', 'max']) sites.push([`${d.id} at its ${end}`, { [d.id]: d[end] }]);
  for (const d of designSliders) for (const end of ['min', 'max']) sites.push([`design ${d.id} at its ${end}`, { design: { [d.id]: d.slider[end] } }]);
  sites.push(['every slider at its lowest', Object.fromEntries(sliders.map((d) => [d.id, d.min]))]);
  sites.push(['every slider at its highest', Object.fromEntries(sliders.map((d) => [d.id, d.max]))]);
  for (let i = 0; i < 40; i++) sites.push([`random mix ${i}`, randomSite(i % 2 === 1)]);
  // build states: everything built, bare ground, every build step, both demos, and some states no step has
  const states = [['everything built', FINAL_STATE], ['bare ground', EMPTY_STATE]];
  for (const s of spec.steps) states.push([`step ${s.id}`, s.state]);
  states.push(['demo pipeBlocked', { ...FINAL_STATE, demo: 'pipeBlocked' }], ['demo ditchWrong', { ...FINAL_STATE, demo: 'ditchWrong' }]);
  states.push(['no solid pipe', { ...FINAL_STATE, solidPipe: false }], ['no overflow', { ...FINAL_STATE, overflow: false }], ['pipe shut', { ...FINAL_STATE, pipeOpen: false }]);

  const seenReasons = new Set();
  const seenNotes = new Set();
  let runs = 0;
  const sweep = (label, overrides, state) => {
    const site = resolveSite(spec, overrides);
    const layout = buildLayout(spec, site, state);
    const where = `${label}: ${JSON.stringify(overrides)}`;
    runs++;
    for (const c of evaluateChecks(spec, site, layout)) {
      expect(c.messages.map((m) => m.id), where).toEqual(c.reasons);
      expect(c.pass, where).toBe(c.reasons.length === 0);
      for (const m of c.messages) {
        seenReasons.add(`${c.id}:${m.id}`);
        const want = reasonText.get(c.id).get(m.id);
        if (!want || m.fallback || m.text !== want) throw new Error(`check ${c.id} reason "${m.id}" has no sentence in spec/model-spec.json (${where})`);
        for (const key of keysIn(m.text)) if (typeof c.values[key] !== 'string' || !c.values[key]) throw new Error(`check ${c.id} reason "${m.id}": {${key}} has no value (${where})`);
      }
    }
    for (const c of evaluateChecks(spec, site, layout)) {
      const def = spec.checks.find((x) => x.id === c.id);
      const shown = c.pass ? [def.pass] : [def.fail, ...c.messages.map((m) => m.text)];
      for (const t of shown) {
        const said = t.replace(/\{(\w+)\}/g, (all, k) => c.values[k]);
        if (/minus/.test(said)) throw new Error(`check ${c.id} says "minus": ${said} (${where})`);
      }
    }
    for (const n of buildNotes(layout)) {
      seenNotes.add(n.id);
      const a = noteDef.get(n.id);
      if (!a || n.fallback || !n.text || n.text !== a.text) throw new Error(`note "${n.id}" has no sentence in spec/model-spec.json (${where})`);
      for (const key of keysIn(`${n.text} ${n.more ?? ''}`)) if (typeof n.values[key] !== 'string' || !n.values[key]) throw new Error(`note "${n.id}": {${key}} has no value (${where})`);
    }
  };
  it('every site setting, with everything built', () => {
    for (const [label, o] of sites) sweep(label, o, FINAL_STATE);
    expect(runs).toBe(sites.length);
    expect(sites.length).toBeGreaterThan(95);
  }, 120000);
  it('every build state, at the defaults and at eight other site settings', () => {
    const before = runs;
    const some = [sites[0], sites[sites.length - 42], sites[sites.length - 41], ...sites.slice(-6)];
    expect(some.length).toBe(9);
    for (const [label, o] of some) for (const [name, state] of states) sweep(`${label}, ${name}`, o, state);
    expect(runs - before).toBe(9 * states.length);
    expect(states.length).toBe(spec.steps.length + 7);
  }, 240000);
  it('the sweep met most of the reasons and every note, so it is a real test of their sentences', () => {
    // every note id comes back on every run; the reasons that can fire from the sliders, the states and the demos
    expect([...seenNotes].sort()).toEqual(spec.advisories.map((a) => a.id).sort());
    for (const r of ['1:tooShallow', '2:notOnTight', '2:pitInTight', '2:trenchInTight', '2:pitThroughTight', '3:notKeyed', '6:pipeBlocked', '6:pipeMissingAtStep', '6:boxWithoutOverflow', '7:edgeNotInSoil', '8:coverTooThin', '9:inletBelowFloor', '9:inletAboveRim', '9:outletAboveWater', '9:pipeOutOfGround', '12:outletAboveFrost', '13:overflowNoDaylight', '14:armEndPonds', '14:groundwater', '14:runoffReachesSpring', '15:overflowNoDaylight']) {
      expect([...seenReasons], r).toContain(r);
    }
  });
});

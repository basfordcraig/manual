// The 15 checks: pass at the defaults, and each can be made to fail.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { buildLayout, buildModel, buildNotes, evaluateChecks, resolveSite, TEXT_FALLBACKS, FINAL_STATE, EMPTY_STATE } from '../src/model/index.js';

const spec = JSON.parse(fs.readFileSync(new URL('../spec/model-spec.json', import.meta.url), 'utf8'));
const run = (overrides = {}, state = FINAL_STATE) => {
  const site = resolveSite(spec, overrides);
  const layout = buildLayout(spec, site, state);
  return { site, layout, checks: evaluateChecks(spec, site, layout) };
};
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
    expect(v(5).collectorFall).toBe('8%');
    expect(v(5).solidFall).toBe('20%');
    expect(v(7).tuck).toBe('1 ft');
    expect(v(8).coverFt).toBeGreaterThanOrEqual(5);
    expect(v(8).depth).toBe('1 ft 3 in');
    expect(v(8).rangeMin).toBe('1 ft');
    expect(v(8).rangeMax).toBe('1 ft 6 in');
    expect(v(9).inletBelow).toBe('3 ft');
    expect(v(9).overflowBelowInlet).toBe('4 in');
    expect(v(9).overflowBelow).toBe('3 ft 4 in');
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
  // [check id, what is changed, site overrides, state, a reason that must be named]
  // "design" overrides draw the model with a size other than the manual's, to
  // prove the check measures it. Checks 4, 5, 10 and 11 hold for every slider
  // setting (the model always draws those sizes as the manual gives them), so
  // only a design override can make them fail.
  const cases = [
    [1, 'tight layer only 2 ft down at the eye', { depthToTightAtEye: 2 }, FINAL_STATE, 'tooShallow'],
    [2, 'steep hill, wall far from the eye: the tight layer comes out of the ground in the bed', { hillSlope: 50, eyeToWall: 11 }, FINAL_STATE, 'notOnTight'],
    [2, 'no key trench (design)', { design: { keyDepth: 0 } }, FINAL_STATE, 'noKey'],
    [2, 'key trench 5 ft deep: through the tight layer as it is drawn, 4 ft (design)', { design: { keyDepth: 60 } }, FINAL_STATE, 'keyThrough'],
    [3, 'steep hill, level tight layer, wall far from the eye: the wall has nothing to key into', { hillSlope: 50, tightSlope: 0, eyeToWall: 11 }, FINAL_STATE, 'notKeyed'],
    [4, 'only 6 in of gravel around the pipe (design)', { design: { gravelAroundPipe: 6 } }, FINAL_STATE, 'tooLittleGravel'],
    [5, 'level collector pipe on a level tight layer (design)', { tightSlope: 0, design: { collectorFall: 0 } }, FINAL_STATE, 'collectorNotFalling'],
    [6, 'demo: pipe blocked', {}, { ...FINAL_STATE, demo: 'pipeBlocked' }, 'pipeBlocked'],
    [6, 'wall built, solid pipe left out', {}, { ...FINAL_STATE, solidPipe: false }, 'pipeMissingAtStep'],
    [6, 'pipe into the box before the overflow is in', {}, { ...FINAL_STATE, overflow: false }, 'boxWithoutOverflow'],
    [7, 'long cut, wall 20 ft from the eye: the membrane edge comes out of the ground', { cutLength: 25, eyeToWall: 20 }, FINAL_STATE, 'edgeNotInSoil'],
    [7, 'no tuck (design)', { design: { membraneTuck: 0 } }, FINAL_STATE, 'edgeNotInSoil'],
    [8, 'only 3 ft of cover', { coverDepth: 3 }, FINAL_STATE, 'coverTooThin'],
    [8, 'second membrane 24 in down (design)', { design: { secondMembraneDepth: 24 } }, FINAL_STATE, 'secondMembraneDepth'],
    [9, '8 ft of fall to a 6 ft box', { boxFall: 8 }, FINAL_STATE, 'inletBelowFloor'],
    [9, 'box 40 ft away: the ground falls further than the pipe', { boxDistance: 40 }, FINAL_STATE, 'inletAboveRim'],
    [9, 'deep swale: the box sits higher, and the water would stand below the supply outlet', { swaleDepth: 4 }, FINAL_STATE, 'outletAboveWater'],
    [9, '3 ft 6 in of fall to a 6 ft box: the overflow is below the supply outlet', { boxFall: 3.5 }, FINAL_STATE, 'outletAboveWater'],
    [9, 'overflow above the inlet (design)', { design: { overflowBelowInlet: -2 } }, FINAL_STATE, 'overflowNotBelowInlet'],
    [10, 'supply outlet 3 in above the floor (design)', { design: { supplyOutletAboveFloor: 3 } }, FINAL_STATE, 'outletTooLow'],
    [11, 'lid overlap 1 in (design)', { design: { lidOverlap: 1 } }, FINAL_STATE, 'lidOverlapTooSmall'],
    [11, 'box top 6 in above ground (design)', { design: { boxTopAboveGround: 0.5 } }, FINAL_STATE, 'topTooLow'],
    [12, 'frost depth 5 ft with a 6 ft box', { frostDepth: 5 }, FINAL_STATE, 'outletAboveFrost'],
    [12, '4 ft box (the minimum) with 4 ft 6 in of frost', { boxHeight: 4 }, FINAL_STATE, 'outletAboveFrost'],
    [13, 'level ground below the flat spot: nowhere to daylight', { slopeBelowBench: 0 }, FINAL_STATE, 'overflowNoDaylight'],
    [14, 'demo: wrong ditch', {}, { ...FINAL_STATE, demo: 'ditchWrong' }, 'runoffReachesSpring'],
    [14, 'steep hill: the ditch arms reach the tight layer', { hillSlope: 50 }, FINAL_STATE, 'groundwater'],
    [14, 'level ground below the flat spot: the arms cannot run out to the surface and end in a pocket', { slopeBelowBench: 0 }, FINAL_STATE, 'armEndPonds'],
    [14, 'ditch only 30 ft above the spring (design)', { design: { ditchDistance: 30 } }, FINAL_STATE, 'highPointTooClose'],
    [15, 'level ground below the flat spot', { slopeBelowBench: 0 }, FINAL_STATE, 'overflowNoDaylight'],
    [15, '8 ft of fall to a 6 ft box', { boxFall: 8 }, FINAL_STATE, 'inletBelowFloor'],
    [15, 'wide swale: the water would stand below the supply outlet', { swaleWidth: 10 }, FINAL_STATE, 'outletAboveWater'],
  ];
  it('has a failing case for every one of the 15 checks', () => {
    expect([...new Set(cases.map((c) => c[0]))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });
  it('has an in-range slider setting or a demo (no design override) for every check that the sliders can break', () => {
    const plain = new Set(cases.filter((c) => !c[2].design).map((c) => c[0]));
    expect([...plain].sort((a, b) => a - b)).toEqual([1, 2, 3, 6, 7, 8, 9, 12, 13, 14, 15]);
  });
  // Every reason has a sentence: the spec's, or (until the spec has one for that id) the
  // kernel's own in TEXT_FALLBACKS. The check result carries the sentence either way.
  const specReasons = new Map(spec.checks.map((c) => [c.id, new Map((c.failReasons || []).map((r) => [r.id, r.text]))]));
  const fallbackReasons = new Map(Object.entries(TEXT_FALLBACKS.failReasons).map(([id, list]) => [Number(id), new Map(list.map((r) => [r.id, r.text]))]));
  it('the kernel carries a sentence only for reasons the spec has none for yet', () => {
    for (const [id, list] of fallbackReasons) {
      for (const [rid, text] of list) {
        expect(specReasons.get(id).has(rid), `check ${id} ${rid}: the spec has it now, remove the fallback`).toBe(false);
        expect(text.length, `${id} ${rid}`).toBeGreaterThan(40);
      }
    }
    expect([...fallbackReasons.keys()].sort((a, b) => a - b)).toEqual([9, 14, 15]);
  });
  for (const [id, label, overrides, state, reason] of cases) {
    it(`check ${id} fails: ${label}`, () => {
      const { checks } = run(overrides, state);
      const c = checks[id - 1];
      expect(c.pass, JSON.stringify(c.values)).toBe(false);
      expect(c.reasons).toContain(reason);
      // every reason given has a sentence, and every {value} in it is ready-to-show text
      expect(c.messages.map((m) => m.id)).toEqual(c.reasons);
      for (const m of c.messages) {
        const want = specReasons.get(id).get(m.id) ?? (fallbackReasons.get(id) || new Map()).get(m.id);
        expect(want, `check ${id} reason ${m.id} has no sentence`).toBeTruthy();
        expect(m.text).toBe(want);
        expect(m.fallback).toBe(!specReasons.get(id).has(m.id));
        for (const key of keysIn(m.text)) expect(typeof c.values[key], `check ${id} ${m.id} {${key}}`).toBe('string');
      }
      // and the model still draws
      const m = buildModel(spec, resolveSite(spec, overrides), state);
      expect(m.errors).toEqual([]);
      expect(m.bodies.length).toBeGreaterThan(1);
    });
  }
  it('the water level is the overflow: with the outlet under water the rule passes, and says by how much', () => {
    const ok = run().checks[8];
    expect(ok.values.waterOverOutletFt).toBeCloseTo(0.77 - 0.5 - 1.25 / 12, 2); // 9 1/4 in of water, outlet 6 in up, 1 1/4 in pipe
    const dry = run({ swaleDepth: 4 }).checks[8];
    expect(dry.values.waterOverOutletFt).toBeLessThan(0);
    expect(dry.values.waterShort).toMatch(/in$/);
    // the model then draws no water in the supply outlet or the supply line
    const m = buildModel(spec, resolveSite(spec, { swaleDepth: 4 }), FINAL_STATE);
    const w = m.bodies.find((b) => b.id === 'waterInPipes');
    expect(w.bbox.max[2]).toBeLessThan(m.layout.box.z1 + 20); // only as far as the overflow end, not down the supply line
    const full = buildModel(spec, resolveSite(spec, {}), FINAL_STATE);
    expect(full.bodies.find((b) => b.id === 'waterInPipes').bbox.max[2]).toBeGreaterThan(full.layout.box.z1 + 40);
  });
  it('the key trench is compared with the thickness the tight layer is drawn at (4 ft), not with a band that grows with it', () => {
    expect(run({ design: { keyDepth: 47 } }).checks[1].reasons).not.toContain('keyThrough');
    expect(run({ design: { keyDepth: 48 } }).checks[1].reasons).toContain('keyThrough');
    expect(run({ design: { keyDepth: 100 } }).checks[1].reasons).toContain('keyThrough');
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
  it('a failing size reads as text, with "minus" when it is on the wrong side', () => {
    const c = run({ slopeBelowBench: 0 }).checks[13];
    expect(c.values.endBelowFt).toBeLessThan(0);
    expect(c.values.endBelow.startsWith('minus ')).toBe(true);
  });
});

describe('advisories', () => {
  const notes = (o = {}, state = FINAL_STATE) => buildNotes(buildLayout(spec, resolveSite(spec, o), state));
  const get = (list, id) => list.find((n) => n.id === id);
  it('come as the spec\'s, in its order, then the ones the kernel still carries the sentence for', () => {
    const n = notes();
    const extra = TEXT_FALLBACKS.advisories.filter((a) => !spec.advisories.some((s) => s.id === a.id)).map((a) => a.id);
    expect(n.map((x) => x.id)).toEqual([...spec.advisories.map((a) => a.id), ...extra]);
    expect(extra).toEqual(['pipeAboveGround', 'bedAboveGround', 'tightAboveOutlet']);
    for (const x of n) {
      expect(typeof x.active).toBe('boolean');
      expect(x.text.length, x.id).toBeGreaterThan(20);
      expect(['note', 'warning']).toContain(x.level);
      for (const key of keysIn(x.text)) expect(typeof x.values[key], `${x.id} {${key}}`).toBe('string');
    }
  });
  it('says when the pipe from the wall comes out of the ground before the box (all 15 checks still pass)', () => {
    expect(get(notes(), 'pipeAboveGround').active).toBe(false);
    const r = run({ boxDistance: 22, boxFall: 0.5 });
    expect(failing(r.checks)).toEqual([]);
    const n = get(buildNotes(r.layout), 'pipeAboveGround');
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
    const d = get(notes(), 'bedAboveGround');
    expect(d.active).toBe(true);
    expect(d.values.heightFt).toBeCloseTo(0.11, 2); // at the point of the wall
    expect(get(notes({ eyeToWall: 11 }), 'bedAboveGround').values.heightFt).toBeGreaterThan(0.6);
    expect(get(notes({ hillSlope: 12, depthToTightAtEye: 6 }), 'bedAboveGround').active).toBe(false);
  });
  it('says when the tight layer comes out above the flat spot at the old outlet', () => {
    expect(get(notes(), 'tightAboveOutlet').active).toBe(false);
    expect(get(notes(), 'tightAtOutlet').active).toBe(true);
    const n = notes({ hillSlope: 50 });
    expect(get(n, 'tightAboveOutlet').active).toBe(true);
    expect(get(n, 'tightAboveOutlet').values.heightFt).toBeGreaterThan(0.5);
    expect(get(n, 'tightAtOutlet').active).toBe(false);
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

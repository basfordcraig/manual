// Tests for spec/model-spec.json (the one data file) against spec/manual.md (the source of truth).
// Run: npx vitest run tests/spec.test.js
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAudit, collectQuotes, feetInches, formatValue, locateRef, normalise, quoteIsAtRef } from '../scripts/build-audit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specText = fs.readFileSync(path.join(ROOT, 'spec/model-spec.json'), 'utf8');
const manualText = fs.readFileSync(path.join(ROOT, 'spec/manual.md'), 'utf8');
const drawingsText = fs.readFileSync(path.join(ROOT, 'spec/manual-drawings.md'), 'utf8');
const spec = JSON.parse(specText);
const manual = normalise(manualText);

const PART_IDS = [
  'tightLayer', 'eye', 'cut', 'keyTrench', 'cutoffWall', 'solidPipe', 'collectorPipe', 'gravelBed', 'membrane', 'clayCap',
  'secondMembrane', 'soilCover', 'groundwater', 'tempChannel', 'diversionDitch', 'springBox', 'boxFrostHeight', 'lid', 'inlet',
  'overflow', 'supplyOutlet', 'drain', 'vent', 'supplyLine', 'keepClear',
];
const HELPER_IDS = ['nativeSoil', 'runoff'];
const PART_STATUSES = ['published', 'judgment', 'noNumber', 'placeholder'];
const MATERIAL_IDS = ['tight', 'native', 'gravel', 'clay', 'fill', 'topsoil', 'grass', 'berm', 'concrete', 'membrane', 'pipeWater', 'pipeSlotted', 'boxShell', 'lid', 'water', 'runoff', 'rock', 'steel'];
const STATE_KEYS = [
  'ditchMarked', 'ditch', 'channel', 'cutProgress', 'keyTrench', 'wall', 'solidPipe', 'collector', 'gravel', 'membrane1', 'clayCap',
  'fillLower', 'membrane2', 'fillTop', 'box', 'inlet', 'overflow', 'supply', 'drain', 'vent', 'lid', 'pad', 'supplyLine', 'keepClear',
  'pipeOpen', 'demo',
];
const BOOLEAN_STATE_KEYS = STATE_KEYS.filter((k) => !['channel', 'cutProgress', 'demo'].includes(k));
const VIEW_PRESETS = ['site', 'works', 'box', 'ditch', 'bed', 'supply'];
const VIEW_DIRS = ['3d', 'top', 'side', 'front'];
const VIEW_SECTIONS = ['none', 'length', 'cross', 'level', 'corner'];
const OVERLAY_KEYS = ['water', 'runoff', 'frost', 'dimensions'];

// Pinned: [default, status, unit]. Statuses are from the brief's tables and the manual. Changing a number or a status
// here is a decision for the owner, not a side effect of an edit.
// Review 3 (findings 7, 28, 35): two placeholder defaults were changed so that the defaults keep a real margin on
// checks 2, 9, 14 and 15. tightSlope 8 -> 25 (it starts equal to the hillside slope; range up to 40) and
// boxFall 3 ft -> 9 in. Both are placeholders ("measure on site"), and both changes are listed for the owner.
const SITE_PINNED = {
  cutWidthEye: [4.5, 'craig', 'ft'], cutWidthDownhill: [7.5, 'craig', 'ft'], hillSlope: [25, 'placeholder', 'pct'], slopeBelowBench: [25, 'placeholder', 'pct'],
  benchLength: [10, 'placeholder', 'ft'], benchWidth: [8, 'placeholder', 'ft'], swaleDepth: [1.5, 'placeholder', 'ft'], swaleWidth: [20, 'placeholder', 'ft'],
  depthToTightAtEye: [4, 'placeholder', 'ft'], tightIsRock: [false, 'placeholder', undefined], tightSlope: [25, 'placeholder', 'pct'], cutLength: [12, 'placeholder', 'ft'],
  eyeToWall: [8, 'placeholder', 'ft'], boxDistance: [15, 'placeholder', 'ft'], boxFall: [0.75, 'placeholder', 'ft'],
  coverDepth: [5, 'published', 'ft'], boxHeight: [6, 'judgment', 'ft'], frostDepth: [4.5, 'published', 'ft'],
};
const SITE_RANGES = {
  cutWidthEye: [4, 5, 0.25], cutWidthDownhill: [7, 8, 0.25], hillSlope: [8, 50, 1], slopeBelowBench: [0, 50, 1], benchLength: [4, 30, 0.5], benchWidth: [4, 20, 0.5],
  swaleDepth: [0, 4, 0.25], swaleWidth: [10, 40, 1], depthToTightAtEye: [2, 10, 0.25], tightSlope: [0, 40, 0.5], cutLength: [6, 25, 0.5], eyeToWall: [4, 20, 0.5],
  boxDistance: [8, 40, 0.5], boxFall: [0.5, 8, 0.25], coverDepth: [3, 8, 0.25], boxHeight: [4, 8, 0.25], frostDepth: [2, 7, 0.25],
};
// [value, status, unit, bound]
const DIMS_PINNED = {
  minWaterEntryDepth: [3, 'published', 'ft', 'min'], keyDepth: [12, 'judgment', 'in', 'about'], wallThickness: [6, 'published', 'in', 'range'],
  wingAngle: [45, 'noNumber', 'deg', 'default'], wingEmbed: [12, 'noNumber', 'in', 'default'], pipeDiameter: [4, 'published', 'in', 'exact'],
  gravelAroundPipe: [10, 'published', 'in', 'min'], gravelStoneMin: [1, 'published', 'in', 'range'], gravelStoneMax: [2, 'published', 'in', 'range'],
  collectorFall: [2, 'noNumber', 'pct', 'default'], pipeFallMin: [2, 'noNumber', 'pct', 'default'], membraneTuck: [12, 'noNumber', 'in', 'default'],
  clayCapThickness: [12, 'noNumber', 'in', 'default'], clayMinFines: [20, 'published', 'pct', 'min'], secondMembraneDepth: [15, 'published', 'in', 'range'],
  coverMin: [5, 'published', 'ft', 'min'], cutSideSlope: [1, 'noNumber', 'ratio', 'default'], moundSideSlope: [2, 'noNumber', 'ratio', 'default'],
  steepCutLimit: [5, 'judgment', 'ft', 'max'], ditchDistance: [50, 'published', 'ft', 'min'], ditchDepth: [12, 'published', 'in', 'about'],
  boxInsideLength: [3, 'published', 'ft', 'min'], boxInsideWidth: [3, 'published', 'ft', 'min'], boxMinHeight: [4, 'published', 'ft', 'min'],
  boxTopAboveGround: [1, 'published', 'ft', 'min'], lidOverlap: [2, 'published', 'in', 'min'], overflowBelowInlet: [4, 'noNumber', 'in', 'default'],
  supplyOutletAboveFloor: [6, 'published', 'in', 'min'], drainOutfallAboveGround: [6, 'published', 'in', 'exact'], supplyPipeDiameter: [1.25, 'published', 'in', 'min'],
  gallonsPerCubicFoot: [7.5, 'published', 'gal/ft3', 'exact'], keepClear: [100, 'published', 'ft', 'min'],
};
const DRAWN_PINNED = {
  membraneDrawnThickness: 0.75, pipeWallDrawn: 0.25, boxWallDrawn: 3, lidDrawnThickness: 2, tightLayerDrawnThickness: 4, ditchBottomWidth: 1, ditchSideSlope: 1,
  bermHeight: 1, ditchHalfSpan: 34, ditchMinGrade: 1, channelBottomWidth: 1, channelSideSlope: 0.75, channelGrade: 2, swaleFadeUphill: 90, swaleFadeDownhill: 15,
  terrainRounding: 1.5, moundCrown: 4, clayCapEdgeThickness: 6, boxPadWidth: 2, rockApronSize: 3, pipeStubOut: 1, supplyRunShown: 60, daylightSearch: 100,
  overflowPipeDrawn: 4, drainPipeDrawn: 2, ventPipeDrawn: 2, channelStartDepth: 6, benchEase: 3, ditchArmAngle: 20, pipeSideAngle: 15, personHeight: 6,
  shovelLength: 5, gridSpacing: 1, siteHalfWidth: 115, siteUphill: 115, siteDownhill: 150,
};
// The brief's "Status" column for the 25 parts.
const PART_STATUS_PINNED = {
  tightLayer: 'published', eye: 'published', cut: 'published', keyTrench: 'judgment', cutoffWall: 'published', solidPipe: 'published', collectorPipe: 'published',
  gravelBed: 'published', membrane: 'published', clayCap: 'published', secondMembrane: 'published', soilCover: 'published', groundwater: 'published',
  tempChannel: 'published', diversionDitch: 'published', springBox: 'published', boxFrostHeight: 'judgment', lid: 'published', inlet: 'published',
  overflow: 'published', supplyOutlet: 'published', drain: 'published', vent: 'judgment', supplyLine: 'published', keepClear: 'published',
};
// Every way each check can fail, from the build contract (section 7). Each needs its own true sentence in the spec.
const FAIL_REASONS = {
  1: ['tooShallow'],
  2: ['notOnTight', 'cutsIntoTight', 'noKey', 'keyThrough', 'trenchInTight', 'pitInTight', 'pitThroughTight'],
  3: ['pointNotDownhill', 'notKeyed', 'topNotLevel'],
  4: ['tooLittleGravel'],
  5: ['collectorNotFalling', 'solidNotFalling'],
  6: ['pipeMissingAtStep', 'pipeBlocked', 'boxWithoutOverflow'],
  7: ['notCovered', 'edgeNotInSoil'],
  8: ['coverTooThin', 'secondMembraneDepth'],
  9: ['inletNotBelowCollector', 'overflowNotBelowInlet', 'overflowNotBelowCollector', 'inletBelowFloor', 'inletAboveRim', 'outletAboveWater', 'pipeOutOfGround'],
  10: ['outletTooLow', 'drainNotAtFloor'],
  11: ['topTooLow', 'lidOverlapTooSmall'],
  12: ['outletAboveFrost', 'lineAboveFrost'],
  13: ['overflowNoDaylight', 'drainNoDaylight', 'outfallHeight'],
  14: ['highPointTooClose', 'highPointNotTopCentre', 'lowSpot', 'armEndPonds', 'armTowardSpring', 'armEndsTooHigh', 'bermWrongSide', 'groundwater', 'runoffReachesSpring'],
  // check 15 is about fall only: a pipe that arrives too low or too high for the box is check 9's business, said once
  15: ['tooLittleFall', 'overflowNoDaylight'],
};

/** The manual's numbered steps: [{ stage, stageName, step, name, judgment, body }] */
function parseManualSteps() {
  const out = [];
  let stage = null;
  let stageName = null;
  let inInstall = false;
  for (const line of manualText.split('\n')) {
    if (line.startsWith('### ')) inInstall = line.startsWith('### Step-by-step install');
    if (!inInstall) continue;
    const st = line.match(/^\*\*Stage (\d+): (.+)\*\*$/);
    if (st) { stage = Number(st[1]); stageName = st[2]; continue; }
    const m = line.match(/^(\d+)\. \*\*(.+?):\*\*\s*(.*)$/);
    if (m && stage !== null) {
      const judgment = / \(Judgment\)$/.test(m[2]);
      out.push({ stage, stageName, step: Number(m[1]), name: m[2].replace(/ \(Judgment\)$/, ''), judgment, body: normalise(m[3]) });
    }
  }
  return out;
}
const manualSteps = parseManualSteps();
const manualHeadings = manualText.split('\n').filter((l) => l.startsWith('### ')).map((l) => l.slice(4).trim());

/**
 * A reference must name a place the manual really has: a numbered step, a section, a named row, bullet,
 * block or drawing inside a section, or a label on one of the manual's drawings. See locateRef.
 */
function refResolves(ref) {
  const m = ref.match(/^Stage (\d+), step (\d+)$/);
  if (m && !manualSteps.some((s) => s.stage === Number(m[1]) && s.step === Number(m[2]))) return false;
  return locateRef(manualText, ref, drawingsText) !== null;
}

function walk(node, fn, trail = 'spec') {
  if (Array.isArray(node)) node.forEach((v, i) => walk(v, fn, `${trail}[${v && v.id !== undefined ? v.id : i}]`));
  else if (node && typeof node === 'object') {
    fn(node, trail);
    for (const [k, v] of Object.entries(node)) walk(v, fn, `${trail}.${k}`);
  }
}

describe('spec file', () => {
  it('parses as JSON and has every section', () => {
    expect(() => JSON.parse(specText)).not.toThrow();
    for (const key of ['meta', 'statuses', 'site', 'dims', 'drawn', 'sources', 'materialsLook', 'parts', 'steps', 'checks', 'advisories', 'glossary', 'about', 'help']) {
      expect(spec, `missing section ${key}`).toHaveProperty(key);
    }
  });

  it('has unique ids in site, dims and drawn, and each has a value', () => {
    const ids = [...spec.site, ...spec.dims, ...spec.drawn].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of [...spec.site, ...spec.dims, ...spec.drawn]) expect(e.value, e.id).not.toBeUndefined();
  });

  it('keeps every pinned site value: id, default, status, unit and slider range', () => {
    expect(spec.site.map((e) => e.id)).toEqual(Object.keys(SITE_PINNED));
    for (const e of spec.site) {
      expect([e.value, e.status, e.unit], e.id).toEqual(SITE_PINNED[e.id]);
      if (SITE_RANGES[e.id]) expect([e.min, e.max, e.step], `${e.id} range`).toEqual(SITE_RANGES[e.id]);
      else expect(e.type, e.id).toBe('toggle');
    }
  });

  it('keeps every pinned build size: id, value, status, unit and bound', () => {
    expect(spec.dims.map((e) => e.id)).toEqual(Object.keys(DIMS_PINNED));
    for (const e of spec.dims) expect([e.value, e.status, e.unit, e.bound], e.id).toEqual(DIMS_PINNED[e.id]);
    // the three sizes the manual marks Judgment, and no others
    expect([...spec.site, ...spec.dims].filter((e) => e.status === 'judgment').map((e) => e.id).sort()).toEqual(['boxHeight', 'keyDepth', 'steepCutLimit']);
    // the two published ranges keep both ends
    expect([spec.dims.find((d) => d.id === 'wallThickness').rangeMin, spec.dims.find((d) => d.id === 'wallThickness').rangeMax]).toEqual([4, 6]);
    expect([spec.dims.find((d) => d.id === 'secondMembraneDepth').rangeMin, spec.dims.find((d) => d.id === 'secondMembraneDepth').rangeMax]).toEqual([12, 18]);
  });

  it('keeps every pinned drawn size, and explains any drawn size added since', () => {
    const byId = Object.fromEntries(spec.drawn.map((d) => [d.id, d]));
    for (const [id, value] of Object.entries(DRAWN_PINNED)) expect(byId[id]?.value, id).toBe(value);
    for (const d of spec.drawn) {
      expect(d.note.length, `${d.id} note`).toBeGreaterThan(10);
      expect(['ft', 'in', 'pct', 'deg', 'ratio'], `${d.id} unit`).toContain(d.unit);
    }
  });

  it('gives every drawn size a plain label and the status "drawn": illustration only, not a build size', () => {
    expect(spec.statuses.drawn.description).toContain('Not a build size');
    for (const d of spec.drawn) {
      expect(d.status, d.id).toBe('drawn');
      expect(typeof d.label, d.id).toBe('string');
      expect(d.label.length, `${d.id} label "${d.label}"`).toBeGreaterThan(8);
      expect(d.label.length, `${d.id} label "${d.label}"`).toBeLessThanOrEqual(64);
      expect(d.label, d.id).toMatch(/^[A-Z]/);
      expect(typeof d.value, d.id).toBe('number');
    }
    const labels = spec.drawn.map((d) => d.label);
    expect(new Set(labels).size, 'drawn labels are all different').toBe(labels.length);
    // the sizes the kernel used to carry itself are in the data file now, with the values they had
    const moved = { pipeCapDrawn: [1.5, 'in'], pipeStubInside: [3, 'in'], pipeLeadOut: [1, 'ft'], sealCollarDrawn: [1, 'in'], drainValveDistance: [1.5, 'ft'], drainValveDrawn: [5, 'in'], ventRiseDrawn: [8, 'in'], ventBendDrawn: [3, 'in'], lockDrawn: [3, 'in'], lidGapDrawn: [0.125, 'in'], screenDrawn: [0.25, 'in'], slotSpacingDrawn: [3, 'in'], slotWidthDrawn: [0.375, 'in'], rockStoneDrawn: [7, 'in'], tightBandMargin: [1, 'ft'], fillFaceSteepness: [4, 'ratio'], ditchCornerShare: [0.45, 'ratio'], ditchEndPastBox: [2, 'ft'], ditchEndBelowBox: [0.6, 'in'], bermEndTaper: [3, 'ft'], wrongDitchAimBack: [3, 'ft'], siteEdgeMargin: [6, 'ft'], channelClearBox: [0.5, 'ft'], channelSwingRun: [0.4, 'ratio'], padHollowGrid: [0.25, 'ft'], padHollowReach: [5, 'ft'], padHollowTolerance: [0.004, 'ft'], supplyCoverAllowance: [0.125, 'in'], ghostSkinDrawn: [0.25, 'in'] };
    const byId = Object.fromEntries(spec.drawn.map((d) => [d.id, d]));
    for (const [id, [value, unit]] of Object.entries(moved)) expect([byId[id]?.value, byId[id]?.unit], id).toEqual([value, unit]);
  });

  it('says what is drawn around the spring box: the ground falls away from the box wall on every side', () => {
    const fall = spec.drawn.find((d) => d.id === 'boxPadFall');
    const width = spec.drawn.find((d) => d.id === 'boxPadWidth');
    expect(fall.value).toBeGreaterThan(0);
    expect(fall.note).toContain('away from the box wall, on every side');
    expect(fall.note).toContain('The manual gives no number');
    expect(fall.note).toContain('slope the ground away from the box on every side');
    expect(quoteIsAtRef(manualText, 'Stage 5, step 9', 'Slope the ground away from the box on every side.')).toBe(true);
    expect(fall.note).toContain('boxPadWidth');
    expect(width.note).toContain('boxPadFall');
  });

  it('carries the words for sizes the model draws its own way: the collector fall and the side slopes', () => {
    const fall = spec.dims.find((d) => d.id === 'collectorFall');
    expect(Object.keys(fall.asDrawn)).toEqual(['tightLayer', 'least', 'values']);
    for (const key of ['tightLayer', 'least']) {
      const w = fall.asDrawn[key];
      expect(w.when, key).toMatch(/^[A-Z].*\.$/);
      expect(w.text, key).toMatch(/^\{fall\}, /);
      expect(w.text.length, key).toBeLessThanOrEqual(40);
      expect(w.note, key).toMatch(/^Drawn at \{fall\}.*\.$/);
      for (const m of `${w.text} ${w.note}`.matchAll(/\{(\w+)\}/g)) expect(Object.keys(fall.asDrawn.values), `${key} {${m[1]}}`).toContain(m[1]);
    }
    expect(fall.asDrawn.tightLayer.text).toContain('following the tight layer');
    expect(fall.asDrawn.least.text).toContain('the least fall drawn');
    expect(fall.asDrawn.least.note).toContain('The manual gives no number');
    expect(spec.meta.asDrawnText).toContain('asDrawn');
    // side slopes: words for the dimension line, and a caution that goes with the size
    for (const id of ['cutSideSlope', 'moundSideSlope']) {
      const e = spec.dims.find((d) => d.id === id);
      expect(e.dimText, id).toMatch(/^\{run\} out for each 1 ft (up|down)$/);
      expect(e.caution, id).toMatch(/^Drawn shape only\. /);
      expect(e.caution, id).toMatch(/gives no (safe )?slope\.$/);
    }
    expect(spec.site.find((e) => e.id === 'frostDepth').dimText).toBe('{cover} (frost depth {frost})');
  });

  it('carries the words on the point markers of the model', () => {
    const { use, ...words } = spec.markers;
    expect(use.length).toBeGreaterThan(20);
    expect(Object.keys(words)).toEqual(['eye', 'eyeBeforeDigging', 'eyeAhead', 'outlet', 'ditchHighPoint', 'ditchArmEnd', 'ditchArmEndWrong', 'tempChannel', 'wallPoint', 'cappedEnd', 'boxSite', 'waterLevel', 'overflowEnd', 'drainValve', 'drainOutfall', 'noDaylight', 'toHouse', 'pipeOpenEnd']);
    for (const [k, v] of Object.entries(words)) {
      expect(typeof v, k).toBe('string');
      expect(v.length, k).toBeGreaterThan(3);
      expect(v.length, k).toBeLessThanOrEqual(40);
    }
    // labels the manual's own drawings use stay in the manual's words
    expect(normalise(drawingsText)).toContain('Drain valve, outside the box');
    expect(normalise(drawingsText)).toContain('Water level');
    expect(words.wallPoint).toBe('Point downhill');
  });

  it('gives every site value and build size a short label for dimension lines and slider rows', () => {
    for (const e of [...spec.site, ...spec.dims]) {
      expect(typeof e.shortLabel, e.id).toBe('string');
      expect(e.shortLabel.length, `${e.id} shortLabel "${e.shortLabel}"`).toBeGreaterThan(3);
      expect(e.shortLabel.length, `${e.id} shortLabel "${e.shortLabel}"`).toBeLessThanOrEqual(28);
      expect(e.label.length, `${e.id} label "${e.label}"`).toBeLessThanOrEqual(64);
      expect(e.label.length, e.id).toBeGreaterThanOrEqual(e.shortLabel.length);
    }
    const shorts = spec.site.map((e) => e.shortLabel);
    expect(new Set(shorts).size, 'site short labels are all different').toBe(shorts.length);
  });

  it('tags a slider Published or Judgment only at the manual\'s own number, and says what to show once it is moved', () => {
    for (const e of spec.site) {
      if (e.status === 'published' || e.status === 'judgment') {
        expect(e.manualValue, `${e.id}.manualValue`).toBe(e.value);
        expect(e.changedLabel, `${e.id}.changedLabel`).toMatch(/^Your setting\. /);
        expect(e.changedLabel, `${e.id}.changedLabel names the manual's number`).toContain(feetInches(e.manualValue));
        expect(e.manual, `${e.id}.manual`).toBeTruthy();
      } else {
        expect(e.manualValue, `${e.id} is not from the manual, so it has no manualValue`).toBeUndefined();
      }
    }
    expect(spec.meta.statusText).toContain('manualValue');
  });

  it('gives every model default a clamped slider range that holds the default, so it can be made adjustable', () => {
    for (const d of spec.dims) {
      if (d.status === 'noNumber') {
        expect(d.slider, `${d.id}.slider`).toBeTruthy();
        expect(d.slider.from, d.id).toBe('model');
      }
      if (d.rangeMin !== undefined) {
        // a published range may be moved only inside the range the manual gives
        expect(d.slider, `${d.id}.slider`).toEqual({ min: d.rangeMin, max: d.rangeMax, step: d.slider.step, from: 'manual' });
      }
      if (!d.slider) continue;
      expect(['noNumber', 'published'], `${d.id}: only a model default or a published range gets a slider`).toContain(d.status);
      if (d.status === 'published') expect(d.rangeMin, `${d.id}: a published size is adjustable only if the manual gives a range`).not.toBeUndefined();
      expect(d.slider.min, d.id).toBeLessThan(d.slider.max);
      expect(d.value, d.id).toBeGreaterThanOrEqual(d.slider.min);
      expect(d.value, d.id).toBeLessThanOrEqual(d.slider.max);
      expect(d.slider.step, d.id).toBeGreaterThan(0);
      const stepsFromMin = (d.value - d.slider.min) / d.slider.step;
      expect(Math.abs(stepsFromMin - Math.round(stepsFromMin)), `${d.id}: the default sits on a slider step`).toBeLessThan(1e-9);
      if (d.unit === 'pct' || d.unit === 'ratio') expect(d.slider.min, `${d.id}: a fall or slope slider never reaches zero`).toBeGreaterThan(0);
    }
    expect(spec.statuses.noNumber.description).toContain('can be changed');
    expect(spec.statuses.noNumber.description).toContain('not from the manual');
  });

  it('does not let a drawn default read as a safe or exact number', () => {
    const cut = spec.dims.find((d) => d.id === 'cutSideSlope');
    expect(cut.label).toContain('as drawn');
    expect(cut.shortLabel).toContain('as drawn');
    expect(cut.caution).toContain('The manual gives no safe slope');
    // the collector is drawn at the larger of its default and the slope of the tight layer: the label must not promise the default
    const fall = spec.dims.find((d) => d.id === 'collectorFall');
    expect(fall.label).toContain('least drawn');
    expect(fall.note).toContain('follows the tight layer when that is steeper');
    expect(spec.parts.find((p) => p.id === 'collectorPipe').statusNote).toContain('follows the tight layer when that is steeper');
    // the mound's side slope is a model default in dims, so the soil cover card must not call it "drawn for illustration"
    const cover = spec.parts.find((p) => p.id === 'soilCover');
    expect(cover.dims).toContain('moundSideSlope');
    expect(cover.statusNote).toMatch(/No published number: the side slope of the mound/);
    expect(cover.statusNote).not.toMatch(/side slope[^.]*drawn for illustration/);
  });

  it('keeps the one in-between dig share in drawn, so no number lives only inside a build step', () => {
    const d = spec.drawn.find((x) => x.id === 'cutProgressFirstStep');
    expect(d.unit).toBe('pct');
    const shares = [...new Set(spec.steps.map((s) => s.state.cutProgress))].sort((a, b) => a - b);
    expect(shares).toEqual([0, d.value / 100, 1]);
  });

  it('explains the jargon it uses in one line each', () => {
    const terms = spec.glossary.map((g) => g.term.toLowerCase());
    for (const t of ['swale', 'daylight', 'outfall', 'berm', 'eye', 'tight layer', 'key trench', 'underflow', 'rock apron']) expect(terms, t).toContain(t);
    for (const g of spec.glossary) {
      expect(g.text, g.term).toMatch(/^[A-Z].*\.$/);
      expect(g.text.length, g.term).toBeLessThanOrEqual(90);
      expect(g.from.length, g.term).toBeGreaterThan(0);
      const quoted = g.from.match(/^The manual: "(.+)"$/);
      if (quoted) expect(manual, `glossary ${g.term}`).toContain(normalise(quoted[1]));
    }
    // the words Craig would not know are explained where the user first meets them
    for (const id of ['swaleDepth', 'swaleWidth']) expect(spec.site.find((e) => e.id === id).label, id).toMatch(/^Shallow V dip \(swale\)/);
    const c13 = spec.checks.find((c) => c.id === 13);
    for (const text of [c13.pass, c13.fail]) {
      expect(text).toContain('daylight (come out at the ground surface)');
      expect(text).toContain('outfall (its open end)');
    }
    expect(spec.parts.find((p) => p.id === 'drain').size).toContain('outfall (the open end of the pipe)');
    expect(spec.parts.find((p) => p.id === 'keyTrench').does).toContain('underflow (water passing under the wall)');
  });
});

describe('parts', () => {
  const numbered = spec.parts.filter((p) => p.num !== null);

  it('has all 25 part ids with nums 1..25 in order', () => {
    expect(numbered.map((p) => p.id)).toEqual(PART_IDS);
    expect(numbered.map((p) => p.num)).toEqual(PART_IDS.map((_, i) => i + 1));
  });

  it('has the helper layers nativeSoil and runoff with num null', () => {
    const helpers = spec.parts.filter((p) => p.num === null);
    expect(helpers.map((p) => p.id).sort()).toEqual([...HELPER_IDS].sort());
    expect(new Set(spec.parts.map((p) => p.id)).size).toBe(spec.parts.length);
  });

  it('gives every part the fields the info card needs', () => {
    for (const p of spec.parts) {
      for (const key of ['id', 'num', 'name', 'group', 'material', 'does', 'size', 'materialNote', 'status', 'statusNote', 'manualRefs', 'dims', 'sources']) {
        expect(p, `${p.id}.${key}`).toHaveProperty(key);
      }
      expect(['works', 'system'], `${p.id}.group`).toContain(p.group);
      expect(p.name.length, `${p.id}.name`).toBeGreaterThan(0);
      expect(p.size.length, `${p.id}.size`).toBeGreaterThan(0);
      expect(typeof p.materialNote).toBe('string');
      expect(p.manualRefs.length, `${p.id}.manualRefs`).toBeGreaterThan(0);
    }
    expect(numbered.slice(0, 14).every((p) => p.group === 'works')).toBe(true);
    expect(numbered.slice(14).every((p) => p.group === 'system')).toBe(true);
  });

  it('uses only valid statuses, and gives each numbered part the status in the brief\'s table', () => {
    for (const p of spec.parts) expect(PART_STATUSES, `${p.id}.status`).toContain(p.status);
    for (const e of [...spec.site, ...spec.dims]) expect(Object.keys(spec.statuses), `${e.id}.status`).toContain(e.status);
    expect(Object.fromEntries(numbered.map((p) => [p.id, p.status]))).toEqual(PART_STATUS_PINNED);
  });

  it('keeps the first line of each status note short, with the rest under "statusMore"', () => {
    for (const p of spec.parts) {
      expect(p.statusNote.length, `${p.id}.statusNote`).toBeGreaterThan(0);
      expect(p.statusNote.length, `${p.id}.statusNote is ${p.statusNote.length} characters`).toBeLessThanOrEqual(240);
      if (p.statusMore !== undefined) {
        expect(p.statusMore.length, `${p.id}.statusMore`).toBeGreaterThan(0);
        expect(p.statusMore.length, `${p.id}.statusMore is ${p.statusMore.length} characters`).toBeLessThanOrEqual(300);
      }
      expect(p.size.length, `${p.id}.size is ${p.size.length} characters`).toBeLessThanOrEqual(210);
    }
  });

  it('names the manual\'s own part numbers as the numbers on its drawings, never as bare "part N"', () => {
    // The model numbers 25 parts; the manual's drawings number 13 parts differently. A bare "part 5" would be read as model part 5.
    const expected = {
      diversionDitch: 1, soilCover: 2, membrane: 3, clayCap: 3, gravelBed: 4, tightLayer: 5, cutoffWall: 6, solidPipe: 7, collectorPipe: 7,
      springBox: 8, lid: 9, overflow: 10, supplyOutlet: 11, drain: 12, keepClear: 13,
    };
    const found = {};
    for (const p of spec.parts) {
      for (const ref of p.manualRefs) {
        expect(ref, `${p.id}: "${ref}"`).not.toMatch(/\bpart \d+$/);
        const m = ref.match(/, No\. (\d+) in the manual's drawings$/);
        if (m) found[p.id] = Number(m[1]);
      }
    }
    expect(found).toEqual(expected);
  });

  it('says what each part does in ONE sentence', () => {
    for (const p of spec.parts) {
      expect(p.does, p.id).toMatch(/^[A-Z].*\.$/);
      expect(p.does.slice(0, -1), `${p.id}.does must be one sentence`).not.toMatch(/[.!?]\s/);
    }
  });

  it('labels the wall "Cutoff wall (dam)" and keeps "Never dam the spring" as a separate idea', () => {
    const wall = spec.parts.find((p) => p.id === 'cutoffWall');
    expect(wall.name).toBe('Cutoff wall (dam)');
    expect(wall.statusNote).toContain('what Craig calls the dam');
    expect(wall.statusNote).toContain('Never dam the spring');
    expect(wall.statusNote).toContain('pipe through the wall open the whole time');
  });

  it("points every part's dims, siteValues, material and sources at things that exist", () => {
    const dimIds = new Set(spec.dims.map((d) => d.id));
    const siteIds = new Set(spec.site.map((d) => d.id));
    const materialIds = new Set(spec.materialsLook.map((m) => m.id));
    for (const p of spec.parts) {
      for (const d of p.dims) expect(dimIds.has(d), `${p.id}.dims: ${d}`).toBe(true);
      for (const d of p.siteValues ?? []) expect(siteIds.has(d), `${p.id}.siteValues: ${d}`).toBe(true);
      expect(materialIds.has(p.material), `${p.id}.material: ${p.material}`).toBe(true);
      for (const s of p.sources) expect(spec.sources, `${p.id}.sources: ${s}`).toHaveProperty(s);
    }
  });

  it('gives manual references that exist in the manual', () => {
    for (const p of spec.parts) for (const ref of p.manualRefs) expect(refResolves(ref), `${p.id}: "${ref}"`).toBe(true);
  });

  it('takes every material note word for word from the manual\'s "Part by part" table', () => {
    let covered = 0;
    for (const p of spec.parts) {
      for (const r of p.materialRows ?? []) {
        expect(manual, `${p.id}: ${r.row}`).toContain(normalise(`| ${r.row} | ${r.use} | ${r.avoid} |`));
        expect(p.materialNote).toContain(`Use: ${r.use}`);
        expect(p.materialNote).toContain(`Avoid: ${r.avoid}`);
        covered += 1;
      }
      if (!(p.materialRows ?? []).length) expect(p.materialNote, `${p.id}.materialNote`).toBe('');
    }
    expect(covered).toBeGreaterThan(10);
    for (const id of ['springBox', 'collectorPipe', 'solidPipe', 'gravelBed', 'cutoffWall', 'membrane']) {
      expect(spec.parts.find((p) => p.id === id).materialNote.length, id).toBeGreaterThan(0);
    }
  });

  it('marks a material row Judgment exactly where the manual\'s "Judgment rows" line names it', () => {
    expect(manual).toContain('**Judgment rows:** Collector pipe, pipe joints, screens, sealants and bleach type are my reasoning from the certification rule.');
    const judgmentRows = ['Slotted collector pipe', 'Pipe joints', 'Screens', 'Lid gasket and sealant'];
    for (const p of spec.parts) for (const r of p.materialRows ?? []) expect(r.judgment, `${p.id}: ${r.row}`).toBe(judgmentRows.includes(r.row));
  });

  it('does not give the second membrane a material the manual does not give it', () => {
    // The manual gives a material row for the cover over the gravel, and only a depth for the second membrane.
    const p = spec.parts.find((x) => x.id === 'secondMembrane');
    expect(manual).toContain('**Second membrane:** 12 to 18 inches below the finished surface. Shasta County.');
    expect(p.materialNote).toMatch(/^The manual names no material for the second membrane\. Its row for the cover over the gravel says: /);
    expect(p.materialRows.map((r) => r.row)).toEqual(['Cover over the gravel']);
    expect(p.materialRows[0].note).toContain('for reference only');
    expect(p.statusNote).toContain('The manual names no material for it');
    // the membrane over the gravel is the part that row belongs to, with no such caveat
    expect(spec.parts.find((x) => x.id === 'membrane').materialNote).toMatch(/^Use: /);
  });

  it('carries the manual\'s other material notes word for word, each at its place in the materials section', () => {
    const M = 'Materials that are safe for drinking water';
    let count = 0;
    for (const p of spec.parts) {
      for (const m of p.materialMore ?? []) {
        count += 1;
        expect(m.label.length, `${p.id} materialMore label`).toBeGreaterThan(0);
        expect(typeof m.judgment, `${p.id}: ${m.label}`).toBe('boolean');
        expect(m.manual.ref.startsWith(`${M}, `), `${p.id}: ${m.manual.ref}`).toBe(true);
        expect(m.manual.quote, `${p.id}: ${m.label}`).toBe(m.text);
        expect(quoteIsAtRef(manualText, m.manual.ref, m.text), `${p.id}: "${m.text}" is not under "${m.manual.ref}"`).toBe(true);
        // Judgment exactly where the manual's own heading for the line says judgment
        expect(m.judgment, `${p.id}: ${m.manual.ref}`).toBe(/judgment/i.test(m.manual.ref.slice(M.length)));
      }
    }
    expect(count).toBeGreaterThan(10);
    // the wall is drawn as concrete, so its card carries what "plain concrete" means for drinking water
    const wall = spec.parts.find((p) => p.id === 'cutoffWall').materialMore.map((m) => m.text);
    expect(wall).toContain('Any site-poured concrete uses portland cement, washed sand, washed stone and clean water only.');
    expect(wall).toContain('No admixtures. No form oil; line the forms with new polyethylene. Keep it wet while curing. Wait 28 days if the schedule allows. Flush before use.');
    expect(wall).toContain('Plain concrete or compacted clay for the wall.');
    expect(spec.parts.find((p) => p.id === 'springBox').materialMore.map((m) => m.text)).toContain('Certified tank for the box.');
    // every part that carries the "NSF-pw" row also explains the mark
    for (const p of spec.parts) {
      if (!/NSF-pw/.test(p.materialNote)) continue;
      expect((p.materialMore ?? []).some((m) => m.text.includes('"NSF-pw"')), `${p.id} uses NSF-pw without explaining it`).toBe(true);
    }
  });

  it('keeps the numbers in each "size" text in step with the spec numbers the part points to', () => {
    // If this fails after you changed a number in site/dims, update the part's "size" text to match.
    const byId = Object.fromEntries([...spec.dims, ...spec.site].map((e) => [e.id, e]));
    for (const p of spec.parts) {
      const allowed = new Set();
      for (const id of [...p.dims, ...(p.siteValues ?? [])]) {
        for (const k of ['value', 'min', 'max', 'rangeMin', 'rangeMax']) if (typeof byId[id][k] === 'number') allowed.add(byId[id][k]);
      }
      const text = p.size.replace(/(\d+) ft (\d+) in/g, (_, f, i) => String(Number(f) + Number(i) / 12));
      for (const m of text.matchAll(/\d+(?:\.\d+)?/g)) {
        expect(allowed.has(Number(m[0])), `${p.id}.size says ${m[0]}, which is not a value of ${[...p.dims, ...(p.siteValues ?? [])].join(', ') || '(no dims listed)'}`).toBe(true);
      }
    }
  });
});

describe('manual quotes', () => {
  it('every dims entry has a manual quote with ref, quote and source', () => {
    for (const d of spec.dims) {
      expect(d.manual, `dims.${d.id}.manual`).toBeTruthy();
      expect(typeof d.manual.ref, d.id).toBe('string');
      expect(d.manual.quote.length, d.id).toBeGreaterThan(0);
      expect(d.manual, d.id).toHaveProperty('source');
    }
  });

  it('site entries carry a manual quote where the manual says something', () => {
    for (const id of ['depthToTightAtEye', 'coverDepth', 'boxHeight', 'frostDepth']) {
      expect(spec.site.find((s) => s.id === id).manual, id).toBeTruthy();
    }
  });

  it('EVERY manual quote in the spec is a word-for-word substring of spec/manual.md', () => {
    const quotes = collectQuotes(spec);
    expect(quotes.length).toBeGreaterThan(spec.dims.length);
    for (const q of quotes) expect(manual.includes(normalise(q.quote)), `${q.path}: "${q.quote}"`).toBe(true);
  });

  it('EVERY manual quote sits at the place its ref names, not just somewhere in the manual', () => {
    const quotes = collectQuotes(spec);
    for (const q of quotes) {
      const place = locateRef(manualText, q.ref, drawingsText);
      expect(place, `${q.path}: the manual has no place called "${q.ref}"`).not.toBeNull();
      expect(place.includes(normalise(q.quote)), `${q.path}: "${q.quote}" is not at "${q.ref}"`).toBe(true);
    }
  });

  it('can tell a right ref from a wrong one (so the test above means something)', () => {
    const gravel = 'At least 10 inches around the pipe on every side.';
    expect(quoteIsAtRef(manualText, 'Stage 4, step 6', gravel)).toBe(true);
    expect(quoteIsAtRef(manualText, 'Stage 4, step 5', gravel)).toBe(false);
    expect(quoteIsAtRef(manualText, 'Stage 5, step 6', gravel)).toBe(false);
    expect(quoteIsAtRef(manualText, 'Dimensions at a glance, Gravel around the pipe', 'At least 10 in on every side')).toBe(true);
    expect(quoteIsAtRef(manualText, 'Dimensions at a glance, Gravel', 'At least 10 in on every side')).toBe(false);
    expect(quoteIsAtRef(manualText, 'Before you dig, 5. Lay of the site', 'The spring box inlet must sit lower than the collector pipe.')).toBe(true);
    expect(quoteIsAtRef(manualText, 'Before you dig, 4. The land uphill', 'The spring box inlet must sit lower than the collector pipe.')).toBe(false);
    expect(quoteIsAtRef(manualText, 'How a hillside spring system works, When Layout B wins', 'the site has too little slope to place a box below the collector')).toBe(true);
    expect(quoteIsAtRef(manualText, 'How a hillside spring system works, One way in', 'the site has too little slope to place a box below the collector')).toBe(false);
    expect(locateRef(manualText, "How a hillside spring system works, No. 5 in the manual's drawings")).toContain('**Tight layer:**');
    expect(locateRef(manualText, "How a hillside spring system works, No. 14 in the manual's drawings")).toBeNull();
    expect(locateRef(manualText, 'Dimensions at a glance, No such row')).toBeNull();
    expect(locateRef(manualText, 'No such section')).toBeNull();
    expect(locateRef(manualText, 'Stage 4, step 12')).toBeNull();
    expect(locateRef(manualText, 'Stage 5 drawings, label "To daylight downhill"', drawingsText)).not.toBeNull();
    expect(locateRef(manualText, 'Stage 4 drawings, label "To daylight downhill"', drawingsText)).toBeNull();
    for (const h of manualHeadings) expect(locateRef(manualText, h), h).not.toBeNull();
  });

  it('every quote names a place in the manual that exists, and a source id that exists (or null)', () => {
    walk(spec, (node, trail) => {
      if (typeof node.quote !== 'string') return;
      expect(typeof node.ref, trail).toBe('string');
      expect(refResolves(node.ref), `${trail}: ref "${node.ref}"`).toBe(true);
      if (node.source !== null) expect(spec.sources, `${trail}: source ${node.source}`).toHaveProperty(node.source);
      for (const id of node.sources ?? []) expect(spec.sources, `${trail}: sources ${id}`).toHaveProperty(id);
    });
  });
});

describe('sources', () => {
  it('lists every document in the manual\'s Sources section, with its title and URL as printed', () => {
    const lines = manualText.split('\n');
    const start = lines.findIndex((l) => l.startsWith('### Sources'));
    const end = lines.findIndex((l) => l.startsWith('**Reading limits**'));
    const printed = lines.slice(start, end).map((l) => l.match(/^- \[(.+?)\]\((.+?)\)/)).filter(Boolean).map((m) => ({ title: m[1], url: m[2] }));
    expect(printed.length).toBe(22);
    const mine = Object.values(spec.sources);
    expect(mine.length).toBe(printed.length);
    for (const p of printed) expect(mine.some((s) => s.title === p.title && s.url === p.url), p.title).toBe(true);
  });

  it('uses the names the manual uses', () => {
    for (const [id, s] of Object.entries(spec.sources)) expect(manual.includes(s.name), `${id}: ${s.name}`).toBe(true);
  });

  it('every source id used anywhere in the spec exists', () => {
    const used = new Set();
    walk(spec, (node, trail) => {
      if (trail === 'spec.sources' || trail.startsWith('spec.sources.')) return;
      // "sources" arrays always hold ids. "source" holds an id on quote objects and on contacts; on steps it holds the manual's source names.
      if (Array.isArray(node.sources)) node.sources.forEach((id) => used.add(id));
      if (typeof node.quote === 'string' && node.source) used.add(node.source);
    });
    used.add(spec.about.contacts.source);
    expect(used.size).toBeGreaterThan(8);
    for (const id of used) expect(spec.sources, `source id ${id}`).toHaveProperty(id);
  });
});

describe('materialsLook', () => {
  it('has every material id, each with a colour, a pattern and a hatch', () => {
    expect(spec.materialsLook.map((m) => m.id)).toEqual(MATERIAL_IDS);
    for (const m of spec.materialsLook) {
      expect(m.name.length, m.id).toBeGreaterThan(0);
      expect(m.colour, m.id).toMatch(/^#[0-9a-f]{6}$/);
      if (m.colourDark !== undefined) expect(m.colourDark, m.id).toMatch(/^#[0-9a-f]{6}$/);
      expect(m.pattern.length, m.id).toBeGreaterThan(0);
      expect(m.hatch.length, m.id).toBeGreaterThan(0);
    }
  });

  it('never tells two materials apart by colour alone: pattern names and hatch names are all different', () => {
    const patterns = spec.materialsLook.map((m) => m.pattern);
    const hatches = spec.materialsLook.map((m) => m.hatch);
    expect(new Set(patterns).size).toBe(patterns.length);
    expect(new Set(hatches).size).toBe(hatches.length);
    const colours = spec.materialsLook.map((m) => m.colour);
    expect(new Set(colours).size).toBe(colours.length);
  });

  it("keeps the manual's colour convention: blue water and water pipes, green runoff and ditch, orange membranes, dark wall", () => {
    const rgb = (id) => {
      const c = spec.materialsLook.find((m) => m.id === id).colour;
      return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    };
    for (const id of ['water', 'pipeWater', 'pipeSlotted']) { const [r, g, b] = rgb(id); expect(b > r && b > g, `${id} is blue`).toBe(true); }
    for (const id of ['runoff', 'berm']) { const [r, g, b] = rgb(id); expect(g > r && g > b, `${id} is green`).toBe(true); }
    { const [r, g, b] = rgb('membrane'); expect(r > g && g > b && r - b > 100, 'membrane is orange').toBe(true); }
    const luma = (id) => { const [r, g, b] = rgb(id); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    for (const m of spec.materialsLook) if (m.id !== 'concrete') expect(luma('concrete'), `the wall is darker than ${m.id}`).toBeLessThan(luma(m.id));
  });
});

describe('build steps', () => {
  const steps = spec.steps;
  const built = steps.slice(1);
  const expected = manualSteps.filter((s) => s.stage >= 2 && s.stage <= 7);

  it('starts with the Stage 1 card: Prepare and the New York approval check, with nothing built', () => {
    const first = steps[0];
    expect(first.id).toBe('1-0');
    expect(first.stage).toBe(1);
    expect(first.name).toBe('Prepare');
    expect(first.text).toContain('New York rule check comes before digging');
    expect(first.text).toContain('written reply from the NYSDOH Canton office and the town code officer');
    const s = first.state;
    for (const k of BOOLEAN_STATE_KEYS) expect(s[k], `1-0 ${k}`).toBe(k === 'pipeOpen');
    expect(s.channel).toBe('none');
    expect(s.cutProgress).toBe(0);
    expect(s.demo).toBe('none');
    // the card carries all five Stage 1 steps and the approval points, in the manual's words
    const stage1 = manualSteps.filter((m) => m.stage === 1);
    expect(first.items.map((i) => i.name)).toEqual(stage1.map((m) => m.name));
    first.items.forEach((item, i) => {
      expect(item.judgment, item.name).toBe(stage1[i].judgment);
      expect(stage1[i].body.includes(normalise(item.text)), `1-0 item ${item.name}`).toBe(true);
    });
    expect(first.approval.items.length).toBe(5);
    for (const item of first.approval.items) expect(manual.includes(normalise(`**${item.name}:** ${item.text}`)), `approval: ${item.name}`).toBe(true);
  });

  it('keeps the Judgment safety points of the Stage 1 card apart from its published points', () => {
    const first = steps[0];
    const safety = manualSteps.find((m) => m.stage === 1 && m.name === 'Safety');
    expect(safety.judgment).toBe(true);
    expect(first.judgment).toBe(false);
    expect(first.judgmentPart).toBe('part');
    // the whole of the manual's safety step is on the card, tagged Judgment, and none of it is in the untagged summary
    expect(manual).toContain(`**Safety (Judgment):** ${safety.body}`);
    expect(normalise(first.judgmentNote)).toBe(`Safety (Judgment): ${safety.body}`);
    for (const sentence of safety.body.split(/(?<=\.)\s+/)) expect(first.text, `"${sentence}" is Judgment`).not.toContain(sentence);
    expect(first.items.find((i) => i.name === 'Safety').judgment).toBe(true);
  });

  it('names the sources of each approval point as the manual does', () => {
    const items = Object.fromEntries(steps[0].approval.items.map((i) => [i.name, i]));
    expect(items['State position'].sources).toEqual(['nysdohFs5']);
    expect(items.Approval.sources).toEqual(['nysdohFs5']); // "Same fact sheet."
    // "The fact sheet says ..." is the fact sheet of the line above (5: "approvals, installer"); the link on the line is Fact Sheet 6
    expect(manual).toContain('Springs as a last resort, approvals, installer.');
    expect(items.Installer.sources).toEqual(['nysdohFs5', 'nysdohFs6']);
    expect(items.Installer.sourceNote.length).toBeGreaterThan(0);
    expect(items['Self-install'].sources).toEqual(['decFactSheet']);
    expect(items['Open question'].sources).toEqual([]);
    for (const i of steps[0].approval.items) expect(i.source, i.name).toBe(i.sources.length ? i.sources.map((id) => spec.sources[id].name).join(', ') : null);
  });

  it('covers EVERY numbered step of Stages 2 to 7, in the manual\'s order, with the manual\'s step names', () => {
    expect(expected.length).toBe(42);
    expect(built.map((s) => s.id)).toEqual(expected.map((m) => `${m.stage}-${m.step}`));
    expect(built.map((s) => s.name)).toEqual(expected.map((m) => m.name));
    built.forEach((s, i) => {
      expect(s.stage, s.id).toBe(expected[i].stage);
      expect(s.step, s.id).toBe(expected[i].step);
      expect(s.stageName, s.id).toBe(expected[i].stageName);
    });
  });

  it('tags a step Judgment exactly where the manual marks the step Judgment', () => {
    built.forEach((s, i) => expect(s.judgment, `${s.id} ${s.name}`).toBe(expected[i].judgment));
  });

  it('says how much of each step is Judgment, and what a named source backs', () => {
    built.forEach((s, i) => {
      const body = expected[i].body;
      const named = s.sources.length > 0;
      const judgmentInside = /(^|\s)Judgment:/.test(body);
      // all = the manual tags the step Judgment and names no source in it; none = no Judgment in the step
      const want = s.judgment ? (named ? 'part' : 'all') : (judgmentInside ? 'part' : 'none');
      expect(s.judgmentPart, `${s.id} ${s.name}`).toBe(want);
      if (want === 'part') {
        // a UI that shows "Judgment" beside a source name must also be able to say what the source backs
        expect(typeof s.sourceFor, `${s.id}.sourceFor`).toBe('string');
        expect(s.sourceFor, `${s.id}.sourceFor`).toMatch(/Judgment/);
      } else {
        expect(s.sourceFor, `${s.id}.sourceFor`).toBeUndefined();
      }
      if (!s.judgment && judgmentInside) {
        // the Judgment sentence is carried once, on its own, word for word, under the manual's own label
        expect(body, `${s.id}.judgmentNote`).toContain(normalise(s.judgmentNote));
        expect(s.judgmentNote).toMatch(/^Judgment:/);
        // the manual's order: the step's words, then the source names, then the Judgment sentence
        const at = body.indexOf(normalise(s.text));
        expect(at, `${s.id}.text is the manual's words`).toBe(0);
        expect(body.indexOf(normalise(s.judgmentNote)), `${s.id}: the Judgment sentence comes after the text`).toBeGreaterThanOrEqual(normalise(s.text).length);
        expect(body.endsWith(normalise(s.judgmentNote)), `${s.id}: the Judgment sentence ends the step`).toBe(true);
      } else {
        expect(s.judgmentNote, `${s.id}.judgmentNote`).toBeUndefined();
      }
      // a step the manual does not tag Judgment never carries a Judgment sentence in its untagged text
      if (!s.judgment) expect(`${s.text} ${s.more ?? ''}`, `${s.id}.text`).not.toMatch(/Judgment/);
    });
    expect(built.filter((s) => s.judgmentPart === 'part').map((s) => s.id)).toEqual(['3-6', '4-4', '5-10']);
    expect(spec.meta.stepText).toContain('judgmentPart');
  });

  it('gives each step a list label with its stage, so two steps with the same name can be told apart', () => {
    for (const s of steps) expect(s.listLabel, s.id).toBe(`Stage ${s.stage} · ${s.name}`);
    const names = built.map((s) => s.name);
    expect(names.filter((n) => n === 'Grade').length, 'the manual has two steps named Grade').toBe(2);
    const labels = steps.map((s) => s.listLabel);
    expect(new Set(labels).size, 'list labels are all different').toBe(labels.length);
  });

  it("uses the manual's own words: every sentence of every step text is in that manual step", () => {
    const sentences = (t) => normalise(t).split(/(?<=\.)\s+/);
    built.forEach((s, i) => {
      expect(s.text.length, s.id).toBeGreaterThan(0);
      for (const sentence of sentences(s.text)) expect(expected[i].body.includes(sentence), `${s.id}: "${sentence}"`).toBe(true);
      if (s.more) for (const sentence of sentences(s.more)) expect(expected[i].body.includes(sentence), `${s.id} more: "${sentence}"`).toBe(true);
    });
    for (const sentence of sentences(steps[0].text)) expect(manual.includes(sentence.replace(/\.$/, '')), `1-0: "${sentence}"`).toBe(true);
  });

  it('names the sources the manual names for each step, and no others', () => {
    const names = [...new Set(Object.values(spec.sources).map((s) => s.name))];
    built.forEach((s, i) => {
      const given = s.source ? s.source.split(', ') : [];
      for (const n of given) {
        expect(names, `${s.id}: ${n}`).toContain(n);
        expect(expected[i].body.includes(n), `${s.id}: the manual step does not name ${n}`).toBe(true);
      }
      expect(s.sources.length, s.id).toBe(given.length);
      s.sources.forEach((id, k) => expect(spec.sources[id].name, `${s.id}: ${id}`).toBe(given[k]));
      // a step that names no source and is not Judgment says so
      if (!s.source && !s.judgment) expect(Boolean(s.sourceNote || s.see), `${s.id} has no source and no note`).toBe(true);
      // the manual's source names that end a step ("... Shasta County, NC State.") are all carried over
      const tail = expected[i].body.match(/\.\s((?:[A-Z][A-Za-z0-9 ]+?)(?:, [A-Z][A-Za-z0-9 ]+?)*)\.$/);
      if (tail && tail[1].split(', ').every((n) => names.includes(n))) expect(s.source, `${s.id} source`).toBe(tail[1]);
    });
  });

  it('gives every step the full build state, with every key', () => {
    for (const s of steps) {
      expect(Object.keys(s.state).sort(), s.id).toEqual([...STATE_KEYS].sort());
      for (const k of BOOLEAN_STATE_KEYS) expect(typeof s.state[k], `${s.id}.${k}`).toBe('boolean');
      expect(['none', 'A', 'B'], s.id).toContain(s.state.channel);
      expect(s.state.cutProgress, s.id).toBeGreaterThanOrEqual(0);
      expect(s.state.cutProgress, s.id).toBeLessThanOrEqual(1);
      expect(s.state.demo, s.id).toBe('none');
    }
  });

  it('never dams the spring: from the first step with the wall, the pipe is in and open', () => {
    const firstWall = steps.findIndex((s) => s.state.wall);
    expect(steps[firstWall].id).toBe('4-3');
    for (const s of steps.slice(firstWall)) {
      expect(s.state.wall, s.id).toBe(true);
      expect(s.state.solidPipe, `${s.id} solidPipe`).toBe(true);
      expect(s.state.pipeOpen, `${s.id} pipeOpen`).toBe(true);
    }
    for (const s of steps) expect(s.state.pipeOpen, s.id).toBe(true);
  });

  it('never dams the spring at the box either: the pipe never runs into the box before the overflow is in', () => {
    // The overflow sets the water level. A sealed box with an inlet and no overflow would fill and back water up into the bed.
    expect(manual).toContain('the spring is never dammed at any point');
    expect(manual).toContain('The overflow must sit lower than the collector pipe, so water never backs up into the spring.');
    for (const s of steps) if (s.state.inlet) expect(s.state.overflow, `${s.id}: inlet without overflow`).toBe(true);
    for (const s of steps) if (s.state.inlet) expect(s.state.box, `${s.id}: inlet without a box`).toBe(true);
    const firstInlet = steps.find((s) => s.state.inlet);
    expect(firstInlet.id).toBe('5-3');
    expect(firstInlet.focus).toContain('overflow');
    expect(firstInlet.modelNote).toContain('the overflow goes in with the inlet');
    // the manual's own step for the overflow still has its card, and says why nothing new appears
    const overflowStep = steps.find((s) => s.id === '5-4');
    expect(overflowStep.focus).toEqual(['overflow']);
    expect(overflowStep.modelNote).toContain('the overflow went in with the inlet');
    // until the pipe is piped into the box, its open end drains to the temporary channel
    for (const s of steps) if (s.state.solidPipe && !s.state.inlet) expect(s.state.channel, `${s.id}: open pipe end needs the channel`).toBe('B');
    // a step that shows water running must have somewhere for it to go
    for (const s of steps) {
      if (!(s.overlays ?? {}).water) continue;
      const wayOut = s.state.inlet ? s.state.overflow : s.state.channel !== 'none' || (!s.state.wall && s.state.cutProgress === 0);
      expect(wayOut, `${s.id}: water shown with no way out`).toBe(true);
    }
  });

  it('follows the agreed step-to-state mapping, and states only ever add', () => {
    const patch = {
      '2-1': { ditchMarked: true }, '2-3': { ditch: true }, '2-6': { channel: 'A' },
      '3-1': { cutProgress: 0.4 }, '3-2': { cutProgress: 1 },
      '4-1': { keyTrench: true }, '4-3': { wall: true, solidPipe: true, channel: 'B' }, '4-5': { collector: true }, '4-6': { gravel: true },
      '4-8': { membrane1: true }, '4-9': { clayCap: true }, '4-10': { fillLower: true, membrane2: true }, '4-11': { fillTop: true },
      // 5-3: the overflow goes in with the inlet (as the pipe goes in with the wall at 4-3), so the spring is never dammed
      '5-1': { box: true }, '5-3': { inlet: true, overflow: true }, '5-5': { supply: true }, '5-6': { drain: true },
      // 5-7: the vent goes through the lid, so the lid is shown with it (a vent over an open box is not a picture
      // of anything); the manual's own lid step, 5-8, keeps its card and says the lid went on with the vent
      '5-7': { vent: true, lid: true }, '5-9': { pad: true, channel: 'none' },
      '6-1': { supplyLine: true }, '7-1': { keepClear: true },
    };
    let state = { ...steps[0].state };
    for (const s of built) {
      state = { ...state, ...(patch[s.id] ?? {}) };
      expect(s.state, s.id).toEqual(state);
    }
    for (let i = 1; i < steps.length; i += 1) {
      for (const k of BOOLEAN_STATE_KEYS) if (steps[i - 1].state[k]) expect(steps[i].state[k], `${steps[i].id}.${k} was switched off`).toBe(true);
      expect(steps[i].state.cutProgress).toBeGreaterThanOrEqual(steps[i - 1].state.cutProgress);
    }
    const last = steps[steps.length - 1].state;
    for (const k of BOOLEAN_STATE_KEYS) expect(last[k], `final ${k}`).toBe(true);
    expect(last.channel).toBe('none');
    expect(last.cutProgress).toBe(1);
  });

  it('gives every step a focus, a view and overlays the viewer understands', () => {
    const partIds = new Set(spec.parts.map((p) => p.id));
    for (const s of steps) {
      expect(Array.isArray(s.focus), s.id).toBe(true);
      for (const f of s.focus) expect(partIds.has(f), `${s.id} focus ${f}`).toBe(true);
      expect(VIEW_PRESETS, s.id).toContain(s.view.preset);
      expect(VIEW_DIRS, s.id).toContain(s.view.dir);
      expect(VIEW_SECTIONS, s.id).toContain(s.view.section);
      for (const [k, v] of Object.entries(s.overlays ?? {})) {
        expect(OVERLAY_KEYS, `${s.id} overlay ${k}`).toContain(k);
        expect(typeof v).toBe('boolean');
      }
    }
    // the new thing in a step is one of the things in focus
    for (const s of built) if (s.id !== '7-2') expect(s.focus.length, s.id).toBeGreaterThan(0);
  });
});

describe('checks', () => {
  const partIds = new Set(spec.parts.map((p) => p.id));

  it('has the 15 rules, ids 1..15, each with a title, pass and fail text, parts and a manual reference', () => {
    expect(spec.checks.map((c) => c.id)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    for (const c of spec.checks) {
      for (const key of ['title', 'pass', 'fail', 'manualRef']) expect(c[key].length, `check ${c.id}.${key}`).toBeGreaterThan(0);
      expect(c.title.length, `check ${c.id} title is short`).toBeLessThanOrEqual(60);
      expect(c.parts.length, `check ${c.id}.parts`).toBeGreaterThan(0);
      for (const p of c.parts) expect(partIds.has(p), `check ${c.id}: ${p}`).toBe(true);
      expect(c.pass).not.toBe(c.fail);
    }
  });

  it('gives every way a check can fail its own sentence (the failure conditions of the build contract, section 7)', () => {
    for (const c of spec.checks) {
      expect(c.failReasons.map((r) => r.id), `check ${c.id} failReasons`).toEqual(FAIL_REASONS[c.id]);
      for (const r of c.failReasons) {
        expect(r.when, `check ${c.id} ${r.id}.when`).toMatch(/^[A-Z].*\.$/);
        expect(r.text, `check ${c.id} ${r.id}.text`).toMatch(/^[A-Z].*\.$/);
        expect(r.text.length, `check ${c.id} ${r.id}.text is ${r.text.length} characters`).toBeLessThanOrEqual(260);
        expect(r.text, `check ${c.id} ${r.id}`).not.toBe(c.pass);
      }
      const texts = c.failReasons.map((r) => r.text);
      expect(new Set(texts).size, `check ${c.id}: each reason has its own sentence`).toBe(texts.length);
    }
    expect(spec.meta.checkText).toContain('failReasons');
  });

  it('never tells the user the box is "not low enough" when the pipe arrives below the floor or above the top', () => {
    // Both happen inside the slider ranges: boxFall 8 ft puts the inlet below the floor of even an 8 ft box;
    // boxDistance 40 ft with boxFall 0.5 ft puts the pipe above the box top.
    const fall = spec.site.find((e) => e.id === 'boxFall');
    expect(fall.max).toBeGreaterThan(spec.site.find((e) => e.id === 'boxHeight').max - spec.dims.find((d) => d.id === 'boxTopAboveGround').value);
    // these are said once, under check 9; check 15 is about fall only and points there
    const c15 = spec.checks.find((x) => x.id === 15);
    expect(c15.failReasons.map((r) => r.id)).toEqual(['tooLittleFall', 'overflowNoDaylight']);
    expect(c15.scope).toContain('is check 9.');
    expect(c15.scope).toMatch(/not above its top, not below its floor/);
    for (const id of [9]) {
      const c = spec.checks.find((x) => x.id === id);
      const reason = Object.fromEntries(c.failReasons.map((r) => [r.id, r.text]));
      expect(reason.inletBelowFloor, `check ${id}`).toContain('arrives too low for this box');
      expect(reason.inletBelowFloor, `check ${id}`).toContain('below the box floor');
      expect(reason.inletBelowFloor, `check ${id}`).toContain('less fall');
      expect(reason.inletAboveRim, `check ${id}`).toContain('arrives above the box top');
      expect(reason.inletAboveRim, `check ${id}`).toContain('more fall');
      for (const text of [reason.inletBelowFloor, reason.inletAboveRim]) {
        expect(text, `check ${id}`).not.toMatch(/not low enough|[Nn]ot enough fall|cannot sit below|Layout B/);
        expect(text, `check ${id}: no number that would read the wrong way round`).not.toMatch(/\{/);
      }
      // the catch-all text is true for every way the check can fail
      expect(c.fail, `check ${id}.fail`).not.toMatch(/is not low enough|^Not enough fall/);
      expect(c.fail, `check ${id}.fail`).toMatch(/floor/);
      expect(c.fail, `check ${id}.fail`).toMatch(/top/);
    }
  });

  it('check 2 claims only what it tests: the works from the eye to the wall', () => {
    const c = spec.checks.find((x) => x.id === 2);
    expect(c.title).toBe('The collection works sit on the tight layer');
    // the check now also looks downhill of the wall (the pipe trench and the box pit), and says so: it claims those
    // two, by name, and nothing wider ("everything", "nothing breaks through")
    expect(c.pass).toContain('Downhill of the wall, the pipe trench and the box pit stay out of it.');
    expect(c.fail).toContain('From the eye to the wall: ');
    expect(c.fail).toContain('Or, downhill of the wall: ');
    expect(`${c.title} ${c.pass}`).not.toMatch(/[Ee]verything|nothing breaks through|[Nn]othing cuts/);
    expect(c.scope).toContain('From the eye to the wall this is the manual\'s rule.');
    // downhill of the wall the manual has no rule: the scope says the model takes the safer reading, and what is still not looked at
    expect(c.scope).toContain('the model takes the safer reading');
    expect(c.scope).toContain('Not looked at: the trenches for the supply line, the overflow and the drain below the box.');
    for (const id of ['trenchInTight', 'pitInTight']) expect(c.failReasons.find((r) => r.id === id).text, id).toContain('so the model takes the safer reading');
    expect(c.parts).toEqual(expect.arrayContaining(['solidPipe', 'springBox']));
    expect(c.advisory).toBe('tightUnderBox');
    const a = spec.advisories.find((x) => x.id === 'tightUnderBox');
    expect(a.check).toBe(2);
    expect(a.level).toBe('warning');
    expect(a.showWhen.length).toBeGreaterThan(0);
    // the warning gives the reason in the manual's words, says the depth is a placeholder, and puts the open point as a question
    expect(a.text).toContain('"Do not break through. The water can drop away below and be lost."');
    expect(a.more).toContain('The depth and the slope of the tight layer are placeholders: measure on site.');
    expect(a.more).toContain('Until that is settled the model takes the safer reading, and check 2 fails.');
    expect(a.more).toContain('The manual does not say what to do where the box pit meets the tight layer.');
    expect(a.text.length, 'the first lines of a warning stay short').toBeLessThanOrEqual(260);
    expect(a.question).toMatch(/\?/);
    expect(quoteIsAtRef(manualText, 'Stage 3, step 6', 'Do not break through. The water can drop away below and be lost.')).toBe(true);
  });

  it('gives every check and advisory manual references that name real places', () => {
    for (const c of [...spec.checks, ...spec.advisories]) {
      for (const ref of c.manualRef.split('; ')) expect(refResolves(ref), `check/advisory ${c.id}: "${ref}"`).toBe(true);
      expect(c.manual, `check/advisory ${c.id}.manual`).toBeTruthy();
    }
    for (const a of spec.advisories) expect(['warning', 'note'], a.id).toContain(a.level);
  });

  it('documents every {placeholder} it uses, so the kernel knows which values to send', () => {
    for (const c of [...spec.checks, ...spec.advisories]) {
      const text = c.text !== undefined ? `${c.text} ${c.more ?? ''}` : [c.pass, c.fail, ...c.failReasons.map((r) => r.text)].join(' ');
      const used = new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
      expect([...used].sort(), `check/advisory ${c.id}`).toEqual(Object.keys(c.values).sort());
      expect(text, `check/advisory ${c.id} has a stray brace`).not.toMatch(/\{[^\w}]|\{\w+[^\w}]/);
    }
  });

  it('check 6 keeps the two ideas apart: the wall is the dam, and the pipe stays open', () => {
    const c = spec.checks.find((x) => x.id === 6);
    expect(c.title).toContain('Never dam the spring');
    expect(c.pass).toContain('Cutoff wall (dam)'.toLowerCase());
    expect(c.fail).toContain('Keep the pipe open the whole time.');
    for (const r of c.failReasons) expect(r.text, r.id).toMatch(/Keep the pipe open the whole time\.|The spring is never dammed at any point\./);
  });

  it("check 14 uses the manual's words for the ditch", () => {
    const c = spec.checks.find((x) => x.id === 14);
    expect(c.pass).toContain('Runoff is never led toward the spring.');
    expect(c.fail).toContain('Runoff is never led toward the spring.');
    // the ditch can also fail on groundwater or a low spot: the manual's "Limits" step, word for word
    const limits = manualSteps.find((m) => m.stage === 2 && m.name === 'Limits').body;
    for (const sentence of ['Do not dig deep enough to uncover flowing groundwater.', 'Leave no low spots where water ponds.']) {
      expect(limits).toContain(sentence);
      expect(c.fail).toContain(sentence);
    }
    const reason = Object.fromEntries(c.failReasons.map((r) => [r.id, r.text]));
    expect(reason.groundwater).toContain('Do not dig deep enough to uncover flowing groundwater.');
    expect(reason.lowSpot).toContain('Leave no low spots where water ponds.');
    expect(reason.armTowardSpring).toContain('Runoff is never led toward the spring.');
    expect(reason.runoffReachesSpring).toContain('Runoff is never led toward the spring.');
    expect(reason.bermWrongSide).toContain('Pile the soil on the downhill edge as a berm.');
  });

  it('check 15 points to the manual\'s "When Layout B wins" note in the manual\'s words', () => {
    const c = spec.checks.find((x) => x.id === 15);
    expect(c.fail).toContain('When Layout B wins');
    const clause = 'the site has too little slope to place a box below the collector';
    expect(c.fail).toContain(clause);
    expect(manual).toContain(clause);
    expect(manual).toContain('**When Layout B wins:**');
    // the pointer is shown where the trouble is too little fall, and only there
    for (const r of c.failReasons) {
      const lackOfFall = ['tooLittleFall', 'overflowNoDaylight'].includes(r.id);
      expect(r.text.includes('When Layout B wins') && r.text.includes(clause), `check 15 ${r.id}`).toBe(lackOfFall);
    }
  });

  it('has the three advisories of the build contract, then the ditch and storage notes, then the three the kernel used to carry, each with a text and parts', () => {
    expect(spec.advisories.map((a) => a.id)).toEqual(['tightUnderBox', 'moundHeight', 'tightAtOutlet', 'ditchTightBelowBox', 'storage', 'pipeAboveGround', 'bedAboveGround', 'tightAboveOutlet', 'frostNoMargin', 'wingsPastEye']);
    for (const a of spec.advisories) {
      expect(a.text.length).toBeGreaterThan(0);
      expect(a.parts.length, a.id).toBeGreaterThan(0);
      for (const p of a.parts) expect(partIds.has(p), `advisory ${a.id}: ${p}`).toBe(true);
      // a warning belongs to a check, and that check points back to it
      if (a.level === 'warning') {
        expect(spec.checks.find((c) => c.id === a.check).advisory, a.id).toBe(a.id);
        expect(a.showWhen.length, a.id).toBeGreaterThan(0);
        // a warning says where its numbers stand. All but one hang on placeholders; the frost warning hangs on the
        // manual's own numbers (a published frost depth and a Judgment on the box height), and says that instead
        if (a.id === 'frostNoMargin') expect(a.more, a.id).toContain('The manual\'s box height is a Judgment: "about 6 feet or more".');
        else expect(`${a.text} ${a.more}`, `${a.id} says its numbers are placeholders`).toMatch(/placeholders?: measure on site/);
        expect(a.text.length, `${a.id}.text`).toBeLessThanOrEqual(260);
        expect(a.question, a.id).toMatch(/\?$|\? /);
      }
    }
    for (const c of spec.checks) if (c.advisory) expect(spec.advisories.find((a) => a.id === c.advisory).check, `check ${c.id}`).toBe(c.id);
  });

  it('has a sentence in the data file for the water level, the pocket at an arm end and the pipe above ground', () => {
    // water level: the manual's own caption, word for word, at the place the check names
    const caption = 'the water stands at the overflow level, and the supply outlet leaves from below it';
    expect(manual).toContain(caption);
    const c9 = spec.checks.find((c) => c.id === 9);
    const r9 = c9.failReasons.find((r) => r.id === 'outletAboveWater');
    expect(r9.text).toContain('The water stands at the overflow level, and the supply outlet leaves from below it.');
    expect(r9.text).toContain('{waterShort}');
    expect(c9.fail).toContain('The water stands at the overflow level, and the supply outlet leaves from below it.');
    expect(c9.manualRef.split('; ')).toContain('Step-by-step install, Stage 5, 3D cutaway');
    expect(quoteIsAtRef(manualText, 'Step-by-step install, Stage 5, 3D cutaway', 'The box cut in half: the water stands at the overflow level, and the supply outlet leaves from below it.')).toBe(true);
    expect(r9.text).toContain('In the model, use less fall to the box or a taller box.');
    expect(r9.text).not.toMatch(/Layout B|[Nn]ot enough fall/);
    // it is said once, under check 9: check 15 (fall) no longer repeats it, and its scope sends the reader to check 9
    const c15 = spec.checks.find((c) => c.id === 15);
    expect(c15.failReasons.find((r) => r.id === 'outletAboveWater')).toBeUndefined();
    expect(c15.scope).toContain('not so low that the water stands below the supply outlet');
    // the pocket at the end of a ditch arm: the manual's "Limits" step
    const r14 = spec.checks.find((c) => c.id === 14).failReasons.find((r) => r.id === 'armEndPonds');
    expect(r14.text).toContain('Leave no low spots where water ponds.');
    expect(r14.text).toContain('{endPocket}');
    // the pipe above ground fails check 9 and has a warning under it: the manual has no rule for it, and both say so
    const rUp = c9.failReasons.find((r) => r.id === 'pipeOutOfGround');
    expect(rUp.text).toContain('The manual has no rule for this');
    expect(rUp.text).toContain("the model's own reading");
    expect(rUp.text).toContain('{pipeUp}');
    expect(c9.advisory).toBe('pipeAboveGround');
    expect(c9.scope).toContain('pipeAboveGround');
    const a = spec.advisories.find((x) => x.id === 'pipeAboveGround');
    expect([a.level, a.check]).toEqual(['warning', 9]);
    expect(a.more).toContain('The manual has no rule for this.');
    expect(a.more).toContain('"Solid pipe from the wall on a steady downhill grade."');
    expect(quoteIsAtRef(manualText, 'Stage 5, step 3', 'Solid pipe from the wall on a steady downhill grade.')).toBe(true);
    expect(quoteIsAtRef(manualText, 'Stage 4, step 6', 'Fill the bed to the top of the wall.')).toBe(true);
    for (const id of ['bedAboveGround', 'tightAboveOutlet']) {
      const n = spec.advisories.find((x) => x.id === id);
      expect(n.level, id).toBe('note');
      expect(n.text, id).toMatch(/placeholders: measure on site\.$/);
      expect(n.text, id).toContain('{height}');
    }
  });

  it('says on build steps 4-3 to 4-9 that the pipe below the wall is drawn as laid, and invents no bedding step', () => {
    const LAID = 'Below the wall the pipe is drawn as laid, with a gap under it until the backfill goes in. The manual gives no bedding step here.';
    const withNote = spec.steps.filter((s) => (s.modelNote || '').includes('drawn as laid')).map((s) => s.id);
    expect(withNote).toEqual(['4-3', '4-4', '4-5', '4-6', '4-7', '4-8', '4-9']);
    for (const id of withNote) {
      const s = spec.steps.find((x) => x.id === id);
      expect(s.modelNote.endsWith(LAID), id).toBe(true);
      // the pipe is laid and still open to the air in these steps: the wall and the pipe are in, the soil cover is not
      expect([s.state.wall, s.state.solidPipe, s.state.fillLower], id).toEqual([true, true, false]);
    }
    // the manual's only bedding step is for the supply line (Stage 6); it has none for the pipe from the wall
    const bedding = manualSteps.filter((m) => /\bbedding\b/i.test(`${m.name} ${m.body}`));
    expect(bedding.map((m) => m.stage)).toEqual([6]);
    // and no step text of the data file gains one
    for (const s of spec.steps.filter((x) => x.stage !== 6)) expect(`${s.text} ${s.more ?? ''}`, s.id).not.toMatch(/\bbedding\b/i);
  });

  it('the ditch note covers where the tight layer comes to the surface below the box, in the manual\'s words', () => {
    // With the default placeholder slopes the tight layer runs parallel to the ground below the flat spot (both 25%)
    // and never reaches the surface. With a flatter tight layer (8%, well inside the slider) it reaches the surface
    // about 16 ft below the flat spot, inside the drawn site, and the ditch arms must run past there to end below the box.
    const d = (id) => spec.site.find((e) => e.id === id).value;
    const outcropBelowBench = (tight) => (d('depthToTightAtEye') - d('cutLength') * d('hillSlope') / 100 + tight / 100 * (d('cutLength') + d('benchLength'))) / ((d('slopeBelowBench') - tight) / 100);
    expect(d('tightSlope')).toBe(d('slopeBelowBench'));
    expect(Number.isFinite(outcropBelowBench(d('tightSlope')))).toBe(false);
    const tightRange = spec.site.find((e) => e.id === 'tightSlope');
    expect(tightRange.min).toBeLessThanOrEqual(8);
    expect(outcropBelowBench(8)).toBeGreaterThan(0);
    expect(outcropBelowBench(8)).toBeLessThan(spec.drawn.find((x) => x.id === 'siteDownhill').value);
    expect(spec.checks.find((c) => c.id === 14).advisory).toBe('ditchTightBelowBox');
    expect(spec.checks.find((c) => c.id === 14).failReasons.find((r) => r.id === 'groundwater').text).toContain('{tightCut}');
    const a = spec.advisories.find((x) => x.id === 'ditchTightBelowBox');
    expect(a.text).toContain('"Do not dig deep enough to uncover flowing groundwater."');
    expect(spec.checks.find((c) => c.id === 14).scope).toContain('ditchTightBelowBox');
  });
});

describe('about card', () => {
  const about = spec.about;

  it('says plainly that this is a learning aid, not an engineered design', () => {
    expect(about.title.length).toBeGreaterThan(0);
    expect(about.learningAid).toBe('This is a learning aid, not an engineered design.');
  });

  it("carries the manual's four opening warnings in the manual's wording", () => {
    expect(about.warnings.length).toBe(4);
    expect(about.warnings[0]).toContain('New York treats a spring as a last-resort drinking water source');
    expect(about.warnings[1]).toContain('written reply from the NYSDOH Canton office and the town code officer');
    expect(about.warnings[2]).toBe('Nobody drinks the water until a lab result is back.');
    expect(about.warnings[3]).toContain('full time');
    for (const w of about.warnings) {
      expect(typeof w).toBe('string');
      for (const sentence of normalise(w).split(/(?<=\.)\s+/)) expect(manual.includes(sentence.replace(/\.$/, '')), `"${sentence}"`).toBe(true);
    }
  });

  it('prints the "Who to ask" contact lines exactly as the manual does', () => {
    const lines = manualText.split('\n');
    const start = lines.findIndex((l) => l.trim() === '**Who to ask**');
    const printed = [];
    for (const l of lines.slice(start + 1)) {
      if (l.startsWith('- ')) printed.push(l.slice(2));
      else if (printed.length) break;
    }
    expect(printed.length).toBe(5);
    expect(about.contacts.title).toBe('Who to ask');
    expect(about.contacts.lines).toEqual(printed);
  });
});

describe('dimension audit', () => {
  it('finds no problems and qa/dimension-audit.md is up to date (if this fails, run: npm run audit)', () => {
    const { markdown, problems } = buildAudit(spec, manualText, drawingsText);
    expect(problems).toEqual([]);
    const file = path.join(ROOT, 'qa/dimension-audit.md');
    expect(fs.existsSync(file), 'qa/dimension-audit.md is missing: run npm run audit').toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe(markdown);
  });

  it('lists every site, dims and drawn id', () => {
    const { markdown } = buildAudit(spec, manualText, drawingsText);
    for (const e of [...spec.site, ...spec.dims, ...spec.drawn]) expect(markdown, e.id).toContain('`' + e.id + '`');
    expect(markdown).toContain('Drawn for illustration: not a build size');
  });

  it('shows every number of the data file with its status and, where the manual has one, its sentence', () => {
    const { markdown } = buildAudit(spec, manualText, drawingsText);
    const rows = markdown.split('\n').filter((l) => l.startsWith('| '));
    const esc = (s) => String(s).replace(/\|/g, '\\|');
    const rowsFor = (id) => rows.filter((l) => l.includes('`' + id + '`<br>') || l.includes('<br>`' + id + '` |'));
    for (const [section, list] of [['site', spec.site], ['dims', spec.dims], ['drawn', spec.drawn]]) {
      for (const e of list) {
        const own = rows.filter((l) => l.includes('<br>`' + e.id + '` |'));
        expect(own.length, `${section}.${e.id} has exactly one row`).toBe(1);
        const row = own[0];
        // its number, as the audit writes it, and its label
        expect(row, `${e.id} value`).toContain(esc(formatValue(e.value, e.unit)));
        expect(row, `${e.id} label`).toContain(esc(e.label));
        // its status, by the label of spec.statuses
        expect(spec.statuses[e.status], `${e.id} status`).toBeTruthy();
        expect(row, `${e.id} status`).toContain(spec.statuses[e.status].label);
        // every other number the entry carries: slider range, manual range
        if (typeof e.min === 'number') for (const v of [e.min, e.max]) expect(row, `${e.id} range`).toContain(esc(e.unit === 'ratio' ? `${v} to 1` : formatValue(v, e.unit)));
        if (e.slider) for (const v of [e.slider.min, e.slider.max]) expect(row, `${e.id} slider`).toContain(esc(e.unit === 'ratio' ? `${v} to 1` : formatValue(v, e.unit)));
        if (typeof e.rangeMin === 'number') for (const v of [e.rangeMin, e.rangeMax]) expect(row, `${e.id} manual range`).toContain(esc(formatValue(v, e.unit)));
        // the manual sentence(s), word for word, and the place
        if (e.manual) {
          expect(section, `${e.id}: only site values and build sizes have a manual sentence`).not.toBe('drawn');
          expect(row, `${e.id} quote`).toContain(esc(`"${e.manual.quote}"`));
          expect(row, `${e.id} ref`).toContain(esc(e.manual.ref));
          for (const a of e.manual.also ?? []) expect(row, `${e.id} also`).toContain(esc(`"${a.quote}"`));
        } else if (section === 'site') {
          expect(row, e.id).toContain('Not in the manual');
        }
        if (e.caution) expect(row, `${e.id} caution`).toContain(esc(e.caution));
        if (e.note) expect(row, `${e.id} note`).toContain(esc(e.note));
      }
    }
    expect(rowsFor('collectorFall')[0]).toContain('{fall}, following the tight layer');
    expect(rowsFor('collectorFall')[0]).toContain('{fall}, the least fall drawn');
    // all 67 drawn sizes are listed as illustration only
    expect(rows.filter((l) => l.endsWith('| Drawn for illustration: not a build size |')).length).toBe(spec.drawn.length);
    expect(spec.drawn.length).toBe(67);
    expect(markdown).toContain(`${spec.site.length} site values, ${spec.dims.length} build sizes, ${spec.drawn.length} sizes drawn for illustration`);
    // a drawn size without its label or status, or a number with a status the file does not know, is reported
    const bare = JSON.parse(specText);
    delete bare.drawn.find((d) => d.id === 'pipeCapDrawn').label;
    bare.drawn.find((d) => d.id === 'lockDrawn').status = 'published';
    bare.dims.find((d) => d.id === 'keyDepth').status = 'guess';
    const found = buildAudit(bare, manualText, drawingsText).problems.join('\n');
    expect(found).toContain('drawn.pipeCapDrawn has no label');
    expect(found).toContain('drawn.lockDrawn must have the status "drawn"');
    expect(found).toContain('dims.keyDepth has no known status ("guess")');
  });

  it('never shows a published source beside a number that source did not give', () => {
    const { markdown } = buildAudit(spec, manualText, drawingsText);
    const rows = markdown.split('\n').filter((l) => l.startsWith('| '));
    const rowFor = (id) => rows.find((l) => l.includes('`' + id + '`'));
    const lastCell = (id) => rowFor(id).split(/(?<!\\)\|/).slice(-2)[0].trim();
    // Craig's two widths are his description, not the manual's Judgment
    for (const id of ['cutWidthEye', 'cutWidthDownhill']) expect(lastCell(id), id).toBe("Craig's description (not from the manual)");
    for (const e of [...spec.site, ...spec.dims]) {
      const cellText = lastCell(e.id);
      if (e.status === 'placeholder') expect(cellText, e.id).toMatch(/Number: placeholder, not measured$/);
      if (e.status === 'noNumber') expect(cellText, e.id).toMatch(/^Rule: .+\. Number: model default, not from the manual$/);
      if (e.status === 'judgment') expect(cellText, e.id).toMatch(/^The manual's Judgment/);
      if (e.status === 'craig' || e.status === 'placeholder' || e.status === 'noNumber') {
        // a source name may appear only after "Rule:", never alone
        for (const src of Object.values(spec.sources)) if (cellText.includes(src.name)) expect(cellText, e.id).toMatch(/^Rule: /);
      }
    }
  });

  it('accounts for every number in the spec, and flags a number it does not know', () => {
    const { markdown } = buildAudit(spec, manualText, drawingsText);
    expect(markdown).toContain('## 4. Other numbers in the file: not sizes');
    expect(markdown).toContain('`cutProgressFirstStep`');
    // a number hidden in a build step, or a new numeric field, is reported instead of slipping through
    const stray = JSON.parse(specText);
    stray.steps.find((s) => s.id === '3-1').state.cutProgress = 0.55;
    expect(buildAudit(stray, manualText, drawingsText).problems.join('\n')).toContain('steps.3-1.state.cutProgress = 0.55');
    const extra = JSON.parse(specText);
    extra.parts[0].thickness = 9;
    expect(buildAudit(extra, manualText, drawingsText).problems.join('\n')).toContain('parts[].thickness = 9');
    const moved = JSON.parse(specText);
    moved.dims.find((d) => d.id === 'gravelAroundPipe').manual.ref = 'Stage 4, step 5';
    expect(buildAudit(moved, manualText, drawingsText).problems.join('\n')).toContain('not at the place its ref names ("Stage 4, step 5")');
    const untagged = JSON.parse(specText);
    delete untagged.site.find((e) => e.id === 'frostDepth').manualValue;
    expect(buildAudit(untagged, manualText, drawingsText).problems.join('\n')).toContain('site.frostDepth is a slider tagged published with no manualValue');
  });
});

// Tests of the app's own logic (no browser needed): typed values, named sites,
// loading a site from a file or pasted text, and the worked-out sizes.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFtIn, parseNumber, readEntry, snapToStep, nudge, fmtValue, fmtRange, sliderOf, splitFtIn } from './units.js';
import { defaultsSite, measurableIds, measuredCount, designDefs, overridesOf, valueOf, statusOfValue, uniqueName, nextSiteName, copySite, sanitizeSite, exportSite, parseImport, siteAsText, isChanged, DEFAULTS_NAME, MEASURED_LABEL } from './sites.js';
import { planFor, derivedRows, keyNumbers, planAsLines } from './derived.js';
import { readSiteQuestions } from '../../vite.config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const spec = JSON.parse(fs.readFileSync(path.join(root, 'spec/model-spec.json'), 'utf8'));
const manual = fs.readFileSync(path.join(root, 'spec/manual.md'), 'utf8');
const siteDef = (id) => spec.site.find((d) => d.id === id);
const firstFt = spec.site.find((d) => d.unit === 'ft');
const firstPct = spec.site.find((d) => d.unit === 'pct');

describe('typed values', () => {
  it('reads feet and inches, with fractions', () => {
    expect(parseFtIn('4', '7 1/2')).toBeCloseTo(4 + 7.5 / 12, 9);
    expect(parseFtIn('4', '7.5')).toBeCloseTo(4 + 7.5 / 12, 9);
    expect(parseFtIn('', '18')).toBeCloseTo(1.5, 9);
    expect(parseFtIn('abc', '2')).toBeNull();
    expect(parseNumber('2,5')).toBeCloseTo(2.5, 9);
    expect(parseNumber('x')).toBeNull();
  });
  it('splits feet back into feet and inches', () => {
    const p = splitFtIn(4.625);
    expect(p.feet).toBe(4);
    expect(Number(p.inches)).toBeCloseTo(7.5, 6);
  });
  it('refuses a value outside the range, in plain words, and keeps the range from the data file', () => {
    const s = sliderOf(firstFt);
    const r = readEntry(firstFt, { feet: String(Math.ceil(s.max) + 3), inches: '0' });
    expect(r.ok).toBe(false);
    expect(r.outOfRange).toBe(true);
    expect(r.message).toBe(`Outside the range this model draws: ${fmtRange(firstFt)}`);
    const low = readEntry(firstPct, { number: String(sliderOf(firstPct).min - 1) });
    expect(low.ok).toBe(false);
    expect(low.message).toContain('Outside the range this model draws');
  });
  it('accepts an exact value between slider steps', () => {
    const s = sliderOf(firstFt);
    const mid = s.min + s.step / 3;
    const p = splitFtIn(mid);
    const r = readEntry(firstFt, { feet: String(p.feet), inches: String(p.inches) });
    expect(r.ok).toBe(true);
    expect(Math.abs(r.value - mid)).toBeLessThan(1 / 12 / 16 + 1e-9);
  });
  it('rejects text that is not a number', () => {
    expect(readEntry(firstPct, { number: 'steep' }).ok).toBe(false);
    expect(readEntry(firstFt, { feet: 'four', inches: '' }).ok).toBe(false);
  });
  it('snaps and nudges on the slider step, inside the range', () => {
    const s = sliderOf(firstFt);
    expect(snapToStep(s.min + s.step * 1.4, s)).toBeCloseTo(s.min + s.step, 9);
    expect(nudge(s.max, s, 1)).toBeCloseTo(s.max, 9);
    expect(nudge(s.min, s, -1)).toBeCloseTo(s.min, 9);
    expect(nudge(s.min, s, 1)).toBeCloseTo(s.min + s.step, 9);
  });
  it('formats every site value and design size with its unit', () => {
    for (const def of [...spec.site, ...designDefs(spec)]) {
      const text = fmtValue(def, def.value);
      expect(typeof text).toBe('string');
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/NaN|undefined/);
    }
  });
});

describe('named sites', () => {
  it('counts only values that have to be measured on site', () => {
    const ids = measurableIds(spec);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(['placeholder', 'craig']).toContain(siteDef(id).status);
    const site = copySite(defaultsSite(), 'Test');
    expect(measuredCount(spec, site)).toEqual({ done: 0, total: ids.length });
    site.measured[ids[0]] = '2026-05-01';
    expect(measuredCount(spec, site).done).toBe(1);
  });
  it('labels a ticked value "Measured on site" with its date, and an untouched one with the data file status', () => {
    const id = measurableIds(spec)[0];
    const def = siteDef(id);
    const site = copySite(defaultsSite(), 'Test');
    expect(statusOfValue(spec, def, site).key).toBe(def.status);
    expect(statusOfValue(spec, def, site).label).toBe(spec.statuses[def.status].label);
    site.measured[id] = '2026-05-01';
    const st = statusOfValue(spec, def, site);
    expect(st.key).toBe('measured');
    expect(st.label.startsWith(MEASURED_LABEL)).toBe(true);
    expect(st.label).toMatch(/2026/);
  });
  it('gives new and copied sites names that are not taken', () => {
    const sites = [{ name: 'Site 1' }, { name: 'Upper spring' }];
    expect(nextSiteName(sites)).toBe('Site 2');
    expect(uniqueName(sites, 'Upper spring')).toBe('Upper spring (2)');
    expect(uniqueName(sites, DEFAULTS_NAME)).not.toBe(DEFAULTS_NAME);
    expect(uniqueName(sites, '   ')).toBe('Site');
  });
  it('passes a site to the kernel as overrides, design sizes under "design"', () => {
    const site = copySite(defaultsSite(), 'Test');
    const d = designDefs(spec)[0];
    site.values[firstFt.id] = sliderOf(firstFt).min;
    site.design[d.id] = d.slider.max;
    const o = overridesOf(site);
    expect(o[firstFt.id]).toBe(sliderOf(firstFt).min);
    expect(o.design[d.id]).toBe(d.slider.max);
    expect(valueOf(d, site)).toBe(d.slider.max);
    expect(isChanged(spec, site)).toBe(true);
    expect(isChanged(spec, copySite(defaultsSite(), 'Same'))).toBe(false);
  });
});

describe('loading a site from a file or pasted text', () => {
  it('round-trips a site through the file format', () => {
    const site = copySite(defaultsSite(), 'Round trip');
    site.values[firstFt.id] = sliderOf(firstFt).min;
    site.measured[measurableIds(spec)[0]] = '2026-04-30';
    site.note = 'By the old stone wall';
    const text = JSON.stringify(exportSite(spec, site));
    const parsed = parseImport(text);
    expect(parsed.ok).toBe(true);
    const { site: back, notes } = sanitizeSite(spec, parsed.raw, []);
    expect(notes).toEqual([]);
    expect(back.name).toBe('Round trip');
    expect(back.values).toEqual(site.values);
    expect(back.measured).toEqual(site.measured);
    expect(back.note).toBe(site.note);
  });
  it('round-trips through "Copy site as text"', () => {
    const site = copySite(defaultsSite(), 'Pasted');
    site.values[firstPct.id] = sliderOf(firstPct).max;
    const text = siteAsText(spec, site, ['A question?'], ['- a worked-out line']);
    expect(text).toContain('Learning aid, not an engineered design');
    const parsed = parseImport(text);
    expect(parsed.ok).toBe(true);
    expect(sanitizeSite(spec, parsed.raw, []).site.values[firstPct.id]).toBe(sliderOf(firstPct).max);
  });
  it('never throws on rubbish, and says why nothing was loaded', () => {
    for (const bad of ['', '   ', 'hello', '{', '[]', '[1,2]', 'null', '42', '"text"', '{}', '{"app":"another-app","site":{"values":{}}}', '{"site":5}', '{"site":{"values":7}}', '\u0000\u0001']) {
      const r = parseImport(bad);
      expect(r.ok).toBe(false);
      expect(typeof r.message).toBe('string');
    }
    expect(parseImport(null).ok).toBe(false);
    expect(parseImport('x'.repeat(500000)).ok).toBe(false);
  });
  it('clamps out-of-range numbers and reports them, drops unknown keys and wrong types', () => {
    const s = sliderOf(firstFt);
    const raw = {
      name: 12345,
      note: { not: 'text' },
      values: { [firstFt.id]: s.max + 100, [firstPct.id]: 'steep', inventedKey: 3, constructor: 9 },
      design: { inventedDim: 4, [designDefs(spec)[0].id]: -9999 },
      measured: { [firstFt.id]: true, inventedKey: '2020-01-01', [firstPct.id]: 'not a date' },
      questions: 'none',
      extra: { deep: [1, 2, 3] },
    };
    const { site, notes } = sanitizeSite(spec, raw, []);
    expect(site.values[firstFt.id]).toBe(s.max);
    expect(firstPct.id in site.values).toBe(false);
    expect('inventedKey' in site.values).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(site.values, 'constructor')).toBe(false);
    expect('inventedDim' in site.design).toBe(false);
    expect(site.design[designDefs(spec)[0].id]).toBe(designDefs(spec)[0].slider.min);
    expect('inventedKey' in site.measured).toBe(false);
    expect(notes.length).toBe(2);
    expect(typeof site.name).toBe('string');
    expect(typeof site.note).toBe('string');
    expect(site.questions).toEqual({});
    expect('extra' in site).toBe(false);
  });
  it('survives every kind of non-object', () => {
    for (const raw of [null, undefined, 5, 'x', [], true]) {
      const { site } = sanitizeSite(spec, raw, []);
      expect(site.values).toEqual({});
      expect(typeof site.id).toBe('string');
    }
  });
});

describe('worked-out sizes', () => {
  const rec = defaultsSite();
  const plan = planFor(spec, rec);
  it('works out the finished system and all the checks for a site', () => {
    expect(plan.checks.length).toBe(spec.checks.length);
    expect(plan.checks.every((c) => typeof c.pass === 'boolean')).toBe(true);
  });
  it('gives every worked-out size a value and a status, never a bare number', () => {
    const rows = derivedRows(spec, rec, plan);
    expect(rows.length).toBeGreaterThan(8);
    for (const r of rows) {
      expect(r.label, r.id).toBeTruthy();
      expect(String(r.value), r.id).not.toMatch(/NaN|undefined|null/);
      expect(r.status && r.status.label, r.id).toBeTruthy();
    }
  });
  it('reports the compare-view numbers from the layout and the checks', () => {
    const k = keyNumbers(plan);
    expect(k.total).toBe(spec.checks.length);
    expect(k.passed + k.failed.length).toBe(k.total);
    expect(typeof k.overflowDaylight).toBe('boolean');
    expect(k.cover).toBeTruthy();
  });
  it('the two mistakes each fail a check', () => {
    expect(planFor(spec, rec, 'ditchWrong').checks.some((c) => !c.pass)).toBe(true);
    expect(planFor(spec, rec, 'pipeBlocked').checks.some((c) => !c.pass)).toBe(true);
  });
  it('writes the plan as plain lines for "Copy site as text"', () => {
    const lines = planAsLines(spec, rec, plan);
    expect(lines.length).toBeGreaterThan(5);
    expect(lines.join('\n')).not.toMatch(/NaN|undefined/);
  });
});

describe('site questions', () => {
  it('are read from the manual word for word', () => {
    const { heading, questions } = readSiteQuestions(manual);
    expect(heading).toBe('Site questions that would change the plan');
    expect(questions.length).toBe(10);
    for (const q of questions) expect(manual).toContain(q);
  });
});

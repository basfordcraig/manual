// Tests of the app's own logic (no browser needed): typed values, named sites,
// loading a site from a file or pasted text, and the worked-out sizes.
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFtIn, parseNumber, parseWithUnit, parseWholeLength, readEntry, snapToStep, nudge, fmtValue, fmtRange, sliderOf, splitFtIn } from './units.js';
import { defaultsSite, measurableIds, measuredCount, designDefs, overridesOf, valueOf, statusOfValue, uniqueName, nextSiteName, copySite, sanitizeSite, exportSite, parseImport, siteAsText, isChanged, DEFAULTS_NAME, MEASURED_LABEL } from './sites.js';
import { planFor, derivedRows, keyNumbers, planAsLines, scopeText } from './derived.js';
import { defaultState, loadState, saveState, STORE_KEY } from './store.js';
import { trailing, debounce, guardRange } from './dom.js';
import { readSiteQuestions } from '../../vite.config.js';
import { uiNames, quotedNames, TABS, VIEWS, ZOOMS, SWITCHES, SECTION_MODES, NAMES } from './labels.js';
import { helpContent, statusRows, firstSentence, fillHelp } from './help.js';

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

describe('typed values, as people write them', () => {
  it('takes the unit marks people put after a number', () => {
    expect(parseFtIn("4'", '6"')).toBeCloseTo(4.5, 9);
    expect(parseFtIn('4 ft', '6 in')).toBeCloseTo(4.5, 9);
    expect(parseFtIn('4 feet', '6 inches')).toBeCloseTo(4.5, 9);
    expect(parseFtIn('4ft.', '6in.')).toBeCloseTo(4.5, 9);
    expect(parseWithUnit('22.5%', 'pct')).toBeCloseTo(22.5, 9);
    expect(parseWithUnit('22,5 %', 'pct')).toBeCloseTo(22.5, 9);
    expect(parseWithUnit('45 deg', 'deg')).toBe(45);
  });
  it('takes a hyphen between the inches and the fraction', () => {
    expect(parseNumber('7-1/2')).toBeCloseTo(7.5, 9);
    expect(parseNumber('7 - 1/2')).toBeCloseTo(7.5, 9);
    expect(parseFtIn('4', '7-1/2"')).toBeCloseTo(4 + 7.5 / 12, 9);
    expect(parseNumber('-3')).toBe(-3); // a minus sign is still a minus sign
    expect(parseFtIn('-3', '0')).toBeNull();
  });
  it('reads a whole length typed into the first box, and never guesses between two inch values', () => {
    expect(parseWholeLength('16\' 6"')).toEqual({ feet: 16, inches: 6 });
    expect(parseWholeLength('21 ft 3 in')).toEqual({ feet: 21, inches: 3 });
    expect(parseWholeLength('4 ft 7 1/2')).toEqual({ feet: 4, inches: 7.5 });
    expect(parseWholeLength('10"')).toEqual({ feet: 0, inches: 10 });
    expect(parseWholeLength("6''")).toEqual({ feet: 0, inches: 6 });
    expect(parseWholeLength('4')).toBeNull();
    expect(parseWholeLength("4'")).toBeNull();
    expect(parseWholeLength('four ft 2 in')).toBeNull();
    const s = sliderOf(firstFt);
    const whole = Math.floor(s.min) + 1;
    if (whole + 0.25 <= s.max) {
      expect(readEntry(firstFt, { feet: `${whole}' 3"`, inches: '' })).toMatchObject({ ok: true, value: whole + 0.25 });
      expect(readEntry(firstFt, { feet: `${whole} ft 3 in`, inches: '0' })).toMatchObject({ ok: true, value: whole + 0.25 });
      expect(readEntry(firstFt, { feet: `${whole}' 3"`, inches: '3' })).toMatchObject({ ok: true, value: whole + 0.25 });
      expect(readEntry(firstFt, { feet: `${whole}' 3"`, inches: '6' })).toMatchObject({ ok: false, field: 'inches' });
    }
  });
  it('still refuses what is not a number, and says which box', () => {
    expect(readEntry(firstFt, { feet: 'four', inches: '2' })).toMatchObject({ ok: false, field: 'feet' });
    expect(readEntry(firstFt, { feet: '4', inches: 'two' })).toMatchObject({ ok: false, field: 'inches' });
    expect(readEntry(firstPct, { number: '' })).toMatchObject({ ok: false, field: 'number' });
    expect(readEntry(firstPct, { number: '%' })).toMatchObject({ ok: false, field: 'number' });
    const s = sliderOf(firstPct);
    expect(readEntry(firstPct, { number: `${s.min}%` })).toMatchObject({ ok: true, value: s.min });
    expect(readEntry(firstFt, { feet: String(Math.ceil(sliderOf(firstFt).max) + 3), inches: '' })).toMatchObject({ ok: false, outOfRange: true, field: 'feet' });
  });
});

describe('what the app remembers', () => {
  const fakeStorage = (initial = {}, { failWrite = false, failRead = false } = {}) => {
    const data = { ...initial };
    return {
      data,
      getItem: (k) => {
        if (failRead) throw new Error('blocked');
        return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
      },
      setItem: (k, v) => {
        if (failWrite) throw new Error('full');
        data[k] = String(v);
      },
      removeItem: (k) => {
        delete data[k];
      },
    };
  };
  afterEach(() => {
    delete globalThis.window;
  });
  it('opens a first visit on the corner cutaway of the collection works, with name tags and the hint', () => {
    globalThis.window = { localStorage: fakeStorage() };
    const r = loadState();
    expect(r.stored).toBe(false);
    expect(r.available).toBe(true);
    expect(r.state.ui.section.mode).toBe('corner');
    expect(r.state.ui.zoom).toBe('works');
    expect(r.state.ui.nameTags).toBe(true);
    expect(r.state.ui.hint).toBe(true);
    expect(r.state.ui.helpIntro).toBe(true); // the "How to use" card opens by itself, this once
  });
  it('a state saved by an earlier visit wins over the first-visit look', () => {
    // saved before the cut, the name tags and the hint existed
    const old = { v: 1, theme: 'dark', activeSite: 'defaults', sites: [], ui: { zoom: 'site', overlays: { dimensions: true }, sheetFrac: 0.7 } };
    globalThis.window = { localStorage: fakeStorage({ [STORE_KEY]: JSON.stringify(old) }) };
    const r = loadState();
    expect(r.stored).toBe(true);
    expect(r.state.theme).toBe('dark');
    expect(r.state.ui.zoom).toBe('site');
    expect(r.state.ui.section.mode).toBe('none');
    expect(r.state.ui.nameTags).toBe(false);
    expect(r.state.ui.hint).toBe(false);
    expect(r.state.ui.helpIntro).toBe(false); // saved before the help card existed: it does not open by itself
    expect(r.state.ui.overlays.dimensions).toBe(true);
    // and a state saved now comes back as it was saved
    const now = defaultState();
    now.ui.section.mode = 'length';
    now.ui.hint = false;
    now.ui.sheetFracs = { site: 0.7, checks: 5, about: 'tall' };
    const store = fakeStorage();
    globalThis.window = { localStorage: store };
    expect(saveState(now)).toBe(true);
    const back = loadState();
    expect(back.state.ui.section.mode).toBe('length');
    expect(back.state.ui.nameTags).toBe(true);
    expect(back.state.ui.hint).toBe(false);
    expect(back.state.ui.sheetFracs).toEqual({ site: 0.7 }); // one height per panel; rubbish dropped
  });
  it('opens the "How to use" card by itself on a first visit only: never again once anything is saved', () => {
    // whatever the saved state says about it (here: still "not shown yet"), a later visit is not a first visit
    for (const saved of [{ helpIntro: true }, { helpIntro: false }, {}, { helpIntro: 'yes' }]) {
      const st = defaultState();
      Object.assign(st.ui, saved);
      if (!('helpIntro' in saved)) delete st.ui.helpIntro;
      globalThis.window = { localStorage: fakeStorage({ [STORE_KEY]: JSON.stringify(st) }) };
      const r = loadState();
      expect(r.stored).toBe(true);
      expect(r.state.ui.helpIntro, JSON.stringify(saved)).toBe(false);
    }
    // a saved state with no "ui" at all (the oldest kind), and one from the QA scripts
    for (const old of [{ v: 1 }, { v: 1, ui: { section: { mode: 'none' }, nameTags: false, hint: false } }]) {
      globalThis.window = { localStorage: fakeStorage({ [STORE_KEY]: JSON.stringify(old) }) };
      expect(loadState().state.ui.helpIntro, JSON.stringify(old)).toBe(false);
    }
    // nothing readable saved (rubbish, or another version): that is a first visit again
    for (const raw of ['not json', JSON.stringify({ v: 99, ui: { helpIntro: false } })]) {
      globalThis.window = { localStorage: fakeStorage({ [STORE_KEY]: raw }) };
      const r = loadState();
      expect(r.stored).toBe(false);
      expect(r.state.ui.helpIntro).toBe(true);
    }
  });
  it('knows when the device will not keep anything, so the app never says "saved"', () => {
    globalThis.window = { localStorage: fakeStorage({}, { failRead: true, failWrite: true }) };
    expect(loadState().available).toBe(false);
    expect(saveState(defaultState())).toBe(false);
    // reading works, writing does not (a full phone)
    globalThis.window = { localStorage: fakeStorage({}, { failWrite: true }) };
    expect(loadState().available).toBe(false);
    expect(saveState(defaultState())).toBe(false);
  });
});

describe('loading a site: values that were moved', () => {
  it('names each moved value and takes its Measured tick away', () => {
    const can = measurableIds(spec).map(siteDef).filter((d) => d && sliderOf(d));
    const [a, b] = can;
    const raw = { name: 'Lower spring', values: { [a.id]: sliderOf(a).max + 50, [b.id]: sliderOf(b).min + sliderOf(b).step }, measured: { [a.id]: '2026-05-01', [b.id]: '2026-05-01' } };
    const { site, notes } = sanitizeSite(spec, raw, []);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain(a.shortLabel || a.label);
    expect(site.values[a.id]).toBe(sliderOf(a).max);
    expect(site.measured[a.id]).toBeUndefined(); // moved: no longer a measurement
    expect(site.measured[b.id]).toBe('2026-05-01'); // kept as typed: still one
  });
});

describe('the checks in plain words', () => {
  it('never shows a code name where the data file points to a heads-up note', () => {
    const withScope = spec.checks.filter((c) => c.scope);
    expect(withScope.length).toBeGreaterThan(0);
    const ids = spec.advisories.map((a) => a.id);
    for (const c of withScope) {
      const s = scopeText(spec, c);
      for (const id of ids) expect(s.text).not.toContain(id);
      expect(s.text).not.toMatch(/"[a-z]+[A-Z]\w*"/);
      // every note it points to is a real one, and belongs to this check
      for (const id of s.refs) expect(spec.advisories.find((n) => n.id === id).check).toBe(c.id);
    }
    expect(scopeText(spec, { scope: 'See the note "notAThing".' }).text).toContain('notAThing'); // unknown: left as written
    expect(scopeText(spec, {})).toBeNull();
  });
  it('every quote of a check has its own place in the manual', () => {
    for (const c of spec.checks) {
      if (c.manual && c.manual.quote) expect(typeof c.manual.ref).toBe('string');
      for (const a of (c.manual && c.manual.also) || []) if (a.quote) expect(typeof a.ref).toBe('string');
    }
  });
});

describe('sliders in a list that scrolls', () => {
  // a stand-in for <input type="range">: it hears events and holds a value
  class FakeRange extends EventTarget {
    constructor(v) {
      super();
      this.value = String(v);
    }
    fire(type, props = {}) {
      this.dispatchEvent(Object.assign(new Event(type), props));
    }
  }
  const setup = (v = 5) => {
    const input = new FakeRange(v);
    const log = [];
    guardRange(input, { onStart: () => log.push('start'), onLive: (x) => log.push(`live ${x}`), onCommit: (x, o) => log.push(`commit ${x} from ${o.from}${o.cancelled ? ' cancelled' : ''} ${o.via}`), onTap: () => log.push('tap') });
    return { input, log };
  };
  const touch = (x, y) => ({ pointerId: 7, pointerType: 'touch', clientX: x, clientY: y });
  it('a thumb scrolling over a slider changes nothing', () => {
    const { input, log } = setup(5);
    input.fire('pointerdown', touch(200, 300));
    input.value = '8'; // the browser moves the slider under the finger at once
    input.fire('input');
    expect(input.value).toBe('5');
    input.fire('pointermove', touch(202, 280));
    input.value = '8.1';
    input.fire('input');
    input.fire('pointercancel', touch(202, 240)); // the browser takes the gesture as a scroll
    input.fire('change');
    expect(input.value).toBe('5');
    expect(log).toEqual([]);
  });
  it('a tap on the track changes nothing, and says so', () => {
    const { input, log } = setup(5);
    input.fire('pointerdown', touch(200, 300));
    input.value = '8';
    input.fire('input');
    input.fire('pointerup', touch(201, 301));
    input.fire('change');
    expect(input.value).toBe('5');
    expect(log).toEqual(['tap']);
  });
  it('a sideways drag is taken, live while it moves and once when the finger lifts', () => {
    const { input, log } = setup(5);
    input.fire('pointerdown', touch(200, 300));
    input.value = '5.1';
    input.fire('input');
    expect(input.value).toBe('5');
    input.fire('pointermove', touch(212, 302));
    input.value = '6';
    input.fire('input');
    input.fire('pointermove', touch(240, 303));
    input.value = '7';
    input.fire('input');
    input.fire('pointerup', touch(240, 303));
    input.fire('change');
    expect(log).toEqual(['start', 'live 6', 'live 7', 'commit 7 from 5 touch']);
    expect(input.value).toBe('7');
  });
  it('a drag the browser takes over goes back to where it began', () => {
    const { input, log } = setup(5);
    input.fire('pointerdown', touch(200, 300));
    input.fire('pointermove', touch(215, 300));
    input.value = '6';
    input.fire('input');
    input.fire('pointercancel', touch(215, 300));
    expect(input.value).toBe('5');
    expect(log).toEqual(['start', 'live 6', 'commit 5 from 5 cancelled touch']);
  });
  it('a mouse and the keyboard work as on any slider', () => {
    const { input, log } = setup(5);
    input.fire('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 });
    input.value = '6';
    input.fire('input');
    input.value = '6.5';
    input.fire('input');
    input.fire('pointerup', { pointerId: 1, pointerType: 'mouse' });
    input.fire('change');
    input.fire('keydown', { key: 'End' });
    input.value = '9';
    input.fire('input');
    input.fire('change');
    expect(log).toEqual(['start', 'live 6', 'live 6.5', 'commit 6.5 from 5 mouse', 'start', 'live 9', 'commit 9 from 6.5 key']);
  });
});

describe('work held back while a slider moves', () => {
  afterEach(() => vi.useRealTimers());
  it('trailing: never on the first call, once per burst, with the newest value, at a pace that can change', () => {
    vi.useFakeTimers();
    const seen = [];
    let pace = 100;
    const f = trailing((x) => seen.push(x), () => pace);
    f(1);
    expect(seen).toEqual([]); // the first touch of a slider costs nothing
    f(2);
    f(3);
    vi.advanceTimersByTime(99);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(seen).toEqual([3]);
    pace = 300;
    f(4);
    vi.advanceTimersByTime(200);
    f(5); // a long drag still gets its updates: the timer is not pushed back
    vi.advanceTimersByTime(100);
    expect(seen).toEqual([3, 5]);
    f(6);
    f.flush(); // letting go
    expect(seen).toEqual([3, 5, 6]);
    f(7);
    f.cancel();
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual([3, 5, 6]);
  });
  it('debounce: waits for a rest, and can be told to run now or not at all', () => {
    vi.useFakeTimers();
    const seen = [];
    const f = debounce((x) => seen.push(x), () => 50);
    f(1);
    vi.advanceTimersByTime(40);
    f(2);
    vi.advanceTimersByTime(40);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(10);
    expect(seen).toEqual([2]);
    f(3);
    f.flush();
    expect(seen).toEqual([2, 3]);
    f(4);
    f.cancel();
    vi.advanceTimersByTime(100);
    expect(seen).toEqual([2, 3]);
  });
});

describe('the "How to use" card', () => {
  const help = spec.help;
  const install = help.install;
  const CASES = ['single', 'installed', 'canInstall', 'fromFile', 'browserMenu'];
  const ctxFor = (installCase, savingWorks = true, ready = install.ready) => ({ savingWorks, installCase, installText: install[installCase], offlineReadyText: installCase === 'single' || installCase === 'fromFile' ? '' : ready });
  const textOf = (sections, id) => sections.find((s) => s.id === id).items.map((i) => i.text);

  it('the label list is the one the bars and panels are drawn from, with no name twice under two spellings', () => {
    const names = uiNames();
    expect(names.length).toBe(TABS.length + VIEWS.length + ZOOMS.length + SWITCHES.length + SECTION_MODES.length + Object.keys(NAMES).length);
    for (const n of names) {
      expect(typeof n).toBe('string');
      expect(n.trim()).toBe(n);
      expect(n.length).toBeGreaterThan(0);
    }
    expect(TABS.map((t) => t[1])).toEqual(['Steps', 'Layers', 'Sections', 'My site', 'Checks', 'About']);
    expect(VIEWS.map((t) => t[1])).toEqual(['3D', 'Top', 'Side', 'Front', 'Reset']);
    expect(quotedNames('Open "Steps", then "Step list".')).toEqual(['Steps', 'Step list']);
    // the modules that draw the controls take their words from the list (no second copy typed in)
    const src = (f) => fs.readFileSync(path.join(root, 'src/ui', f), 'utf8');
    for (const [file, uses] of [
      ['shell.js', ['TABS', 'VIEWS', 'ZOOMS', 'SWITCHES', 'NAMES.seeThrough', 'NAMES.next', 'NAMES.finishedSystem']],
      ['panels/sections.js', ['SECTION_MODES', 'NAMES.faceCut']],
      ['panels/layers.js', ['NAMES.peel', 'NAMES.pullApart', 'NAMES.scaleHelpers']],
      ['panels/steps.js', ['NAMES.back', 'NAMES.next', 'NAMES.stepList', 'NAMES.finishedSystem']],
      ['panels/mysite.js', ['NAMES.newSite', 'NAMES.siteValues', 'NAMES.measured', 'NAMES.copyAsText', 'NAMES.saveFile', 'NAMES.loadFile', 'NAMES.siteSheet', 'NAMES.compare']],
      ['panels/checks.js', ['NAMES.rightAndWrong']],
      ['panels/about.js', ['NAMES.install']],
    ]) {
      const text = src(file);
      for (const u of uses) expect(text.includes(u), `${file} uses ${u}`).toBe(true);
    }
    // every single name of the list is used by a module that draws it
    const all = ['shell.js', 'panels/sections.js', 'panels/layers.js', 'panels/steps.js', 'panels/mysite.js', 'panels/checks.js', 'panels/about.js'].map(src).join('\n');
    for (const key of Object.keys(NAMES)) expect(all.includes(`NAMES.${key}`), `NAMES.${key} is drawn somewhere`).toBe(true);
  });

  it('every name the card puts in double quotes is on a button, tab or heading of the app', () => {
    const known = new Set([...uiNames(), ...help.otherNames]);
    for (const c of CASES) {
      for (const saving of [true, false]) {
        for (const sec of helpContent(spec, ctxFor(c, saving))) for (const it of sec.items) for (const name of quotedNames(it.text)) expect(known.has(name), `${sec.id} (${c}): "${name}"`).toBe(true);
      }
    }
    for (const t of [help.intro, help.hint, help.closing]) for (const name of quotedNames(t)) expect(known.has(name), name).toBe(true);
  });

  it('fills every section in every case, with whole sentences and no gaps left to fill', () => {
    for (const c of CASES) {
      for (const saving of [true, false]) {
        const sections = helpContent(spec, ctxFor(c, saving));
        expect(sections.map((s) => s.id)).toEqual(help.sections.map((s) => s.id));
        for (const sec of sections) {
          expect(sec.items.length, `${sec.id} (${c})`).toBeGreaterThan(0);
          for (const it of sec.items) {
            expect(it.text, `${sec.id} (${c})`).toMatch(/^["A-Z].*[.…]$/);
            expect(it.text).not.toMatch(/[{}]|undefined|null|NaN/);
            if (it.status) expect(it.status.label.length).toBeGreaterThan(0);
          }
        }
      }
    }
    expect(fillHelp('the {checks} rules', spec)).toBe(`the ${spec.checks.length} rules`);
    expect(textOf(helpContent(spec, ctxFor('browserMenu')), 'checks')[0]).toContain(` ${spec.checks.length} rules`);
  });

  it('stays short: each section is about twenty seconds of reading at most', () => {
    // about 240 words a minute; the list of status labels is a table to look things up in, and is a little longer
    for (const c of CASES) {
      for (const sec of helpContent(spec, ctxFor(c))) {
        const words = sec.items.map((i) => `${i.status ? `${i.status.label} ` : ''}${i.text}`).join(' ').split(/\s+/).length;
        expect(words, `${sec.id} (${c}): ${words} words`).toBeLessThanOrEqual(sec.id === 'labels' ? 110 : 80);
      }
    }
  });

  it('says where the sites are kept the same way the app does: saved on this device, or not saved at all', () => {
    const saved = textOf(helpContent(spec, ctxFor('browserMenu', true)), 'site').join(' ');
    const blocked = textOf(helpContent(spec, ctxFor('browserMenu', false)), 'site').join(' ');
    expect(saved).toContain('Sites are saved on this device only.');
    expect(saved).not.toContain('not letting the app save');
    expect(blocked).toContain('This browser is not letting the app save on this device.');
    expect(blocked).not.toContain('Sites are saved on this device only.');
    for (const t of [saved, blocked]) expect(t).toContain('"Save file" makes a backup.');
  });

  it('says about installing exactly what About says, for each way the app can be opened', () => {
    for (const c of CASES) {
      const lines = textOf(helpContent(spec, ctxFor(c)), 'offline');
      expect(lines, c).toContain(install[c]); // the same sentence About shows under "Use it with no connection"
      const names = lines.flatMap((l) => quotedNames(l));
      if (c === 'canInstall') expect(lines[0]).toBe(`Open "About" and tap "${NAMES.install}".`);
      else if (c === 'browserMenu') expect(names).toContain(NAMES.install);
      else expect(names).not.toContain(NAMES.install); // no button to point at in these cases
    }
    // the single-file copy: nothing about installing, nothing about itself as "also"
    expect(textOf(helpContent(spec, ctxFor('single')), 'offline')).toEqual([install.single]);
    expect(textOf(helpContent(spec, ctxFor('installed')), 'offline')[0]).toBe(install.installed);
    // whether the files are saved yet is said only where that applies, in About's own words
    expect(textOf(helpContent(spec, ctxFor('browserMenu', true, install.saving)), 'offline')).toContain(install.saving);
    expect(textOf(helpContent(spec, ctxFor('fromFile')), 'offline')).not.toContain(install.ready);
    // a copy the app gives no way to get is not offered: only the single-file copy names itself
    for (const c of CASES.filter((x) => x !== 'single')) expect(textOf(helpContent(spec, ctxFor(c)), 'offline').join(' '), c).not.toMatch(/single-file/);
  });

  it('lists each status label once, with the first sentence of its description from the data file', () => {
    expect(firstSentence('One. Two. Three.')).toBe('One.');
    expect(firstSentence('No full stop')).toBe('No full stop');
    expect(firstSentence('')).toBe('');
    const rows = helpContent(spec, ctxFor('browserMenu')).find((s) => s.id === 'labels').items.filter((i) => i.status);
    const labels = rows.map((r) => r.status.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(['Published', 'Judgment', 'No published number', 'Placeholder, measure on site', "Craig's description", MEASURED_LABEL, 'Your setting', 'Worked out']);
    for (const r of rows) {
      const src = Object.values(spec.statuses).find((s) => s.label === r.status.label) || help.addedStatuses.find((s) => s.label === r.status.label);
      expect(src.description.startsWith(r.text), r.status.label).toBe(true);
      expect(r.text).toMatch(/\.$/);
      // the line says what the label means, not only that the label exists
      expect(r.text.split(/\s+/).length, r.status.label).toBeGreaterThanOrEqual(6);
    }
    expect(rows.find((r) => r.status.label === 'Judgment').text).toMatch(/reasoning, not a published number\.$/);
    // About lists every status of the data file and the same three added ones, whole
    const about = statusRows(spec);
    expect(about.map((r) => r.label)).toEqual([...Object.values(spec.statuses).map((s) => s.label), MEASURED_LABEL, 'Your setting', 'Worked out']);
    // the two added labels are the ones the app puts on a value (sites.js)
    const def = siteDef(measurableIds(spec)[0]);
    const site = copySite(defaultsSite(), 'Test');
    site.measured[def.id] = '2026-05-01';
    expect(statusOfValue(spec, def, site).short).toBe(help.addedStatuses[0].label);
    const moved = spec.site.find((d) => d.manualValue !== undefined && sliderOf(d));
    const site2 = copySite(defaultsSite(), 'Test 2');
    site2.values[moved.id] = moved.manualValue === sliderOf(moved).min ? sliderOf(moved).max : sliderOf(moved).min;
    expect(statusOfValue(spec, moved, site2).short).toBe(help.addedStatuses[1].label);
  });
});

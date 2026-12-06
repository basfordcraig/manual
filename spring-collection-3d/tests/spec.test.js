// Tests for spec/model-spec.json (the one data file) against spec/manual.md (the source of truth).
// Run: npx vitest run tests/spec.test.js
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAudit, collectQuotes, normalise } from '../scripts/build-audit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specText = fs.readFileSync(path.join(ROOT, 'spec/model-spec.json'), 'utf8');
const manualText = fs.readFileSync(path.join(ROOT, 'spec/manual.md'), 'utf8');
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

/** "Stage 4, step 6" must be a real step; anything else must start with one of the manual's section headings. */
function refResolves(ref) {
  const m = ref.match(/^Stage (\d+), step (\d+)$/);
  if (m) return manualSteps.some((s) => s.stage === Number(m[1]) && s.step === Number(m[2]));
  if (/^Stage \d/.test(ref)) return false;
  return manualHeadings.some((h) => ref === h || ref.startsWith(h + ', '));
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
    for (const key of ['meta', 'statuses', 'site', 'dims', 'drawn', 'sources', 'materialsLook', 'parts', 'steps', 'checks', 'advisories', 'about']) {
      expect(spec, `missing section ${key}`).toHaveProperty(key);
    }
  });

  it('has unique ids in site, dims and drawn, and each has a value', () => {
    const ids = [...spec.site, ...spec.dims, ...spec.drawn].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of [...spec.site, ...spec.dims, ...spec.drawn]) expect(e.value, e.id).not.toBeUndefined();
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

  it('uses only valid statuses', () => {
    for (const p of spec.parts) expect(PART_STATUSES, `${p.id}.status`).toContain(p.status);
    for (const e of [...spec.site, ...spec.dims]) expect(Object.keys(spec.statuses), `${e.id}.status`).toContain(e.status);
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

  it('follows the agreed step-to-state mapping, and states only ever add', () => {
    const patch = {
      '2-1': { ditchMarked: true }, '2-3': { ditch: true }, '2-6': { channel: 'A' },
      '3-1': { cutProgress: 0.4 }, '3-2': { cutProgress: 1 },
      '4-1': { keyTrench: true }, '4-3': { wall: true, solidPipe: true, channel: 'B' }, '4-5': { collector: true }, '4-6': { gravel: true },
      '4-8': { membrane1: true }, '4-9': { clayCap: true }, '4-10': { fillLower: true, membrane2: true }, '4-11': { fillTop: true },
      '5-1': { box: true }, '5-3': { inlet: true }, '5-4': { overflow: true }, '5-5': { supply: true }, '5-6': { drain: true },
      '5-7': { vent: true }, '5-8': { lid: true }, '5-9': { pad: true, channel: 'none' },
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

  it('documents every {placeholder} it uses, so the kernel knows which values to send', () => {
    for (const c of [...spec.checks, ...spec.advisories]) {
      const text = c.text ?? `${c.pass} ${c.fail}`;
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
  });

  it("check 14 uses the manual's words for the ditch", () => {
    const c = spec.checks.find((x) => x.id === 14);
    expect(c.pass).toContain('Runoff is never led toward the spring.');
    expect(c.fail).toContain('Runoff is never led toward the spring.');
  });

  it('check 15 points to the manual\'s "When Layout B wins" note in the manual\'s words', () => {
    const c = spec.checks.find((x) => x.id === 15);
    expect(c.fail).toContain('When Layout B wins');
    const clause = 'the site has too little slope to place a box below the collector';
    expect(c.fail).toContain(clause);
    expect(manual).toContain(clause);
    expect(manual).toContain('**When Layout B wins:**');
  });

  it('has the three advisories, each with a text and parts', () => {
    expect(spec.advisories.map((a) => a.id)).toEqual(['tightUnderBox', 'moundHeight', 'tightAtOutlet']);
    for (const a of spec.advisories) {
      expect(a.text.length).toBeGreaterThan(0);
      for (const p of a.parts) expect(partIds.has(p), `advisory ${a.id}: ${p}`).toBe(true);
    }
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
    const { markdown, problems } = buildAudit(spec, manualText);
    expect(problems).toEqual([]);
    const file = path.join(ROOT, 'qa/dimension-audit.md');
    expect(fs.existsSync(file), 'qa/dimension-audit.md is missing: run npm run audit').toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe(markdown);
  });

  it('lists every site, dims and drawn id', () => {
    const { markdown } = buildAudit(spec, manualText);
    for (const e of [...spec.site, ...spec.dims, ...spec.drawn]) expect(markdown, e.id).toContain('`' + e.id + '`');
    expect(markdown).toContain('Drawn for illustration: not a build size');
  });
});

// Builds qa/dimension-audit.md: every number in spec/model-spec.json (site, dims, drawn)
// beside the manual sentence it came from, with its status and source.
//
// Run:  npm run audit      (or: node scripts/build-audit.mjs)
// The file is generated. Do not edit it by hand: change spec/model-spec.json and run this again.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPEC_PATH = path.join(ROOT, 'spec/model-spec.json');
const MANUAL_PATH = path.join(ROOT, 'spec/manual.md');
const OUT_PATH = path.join(ROOT, 'qa/dimension-audit.md');

/** Collapse all whitespace so a quote can be matched across line breaks. */
export const normalise = (s) => String(s).replace(/\s+/g, ' ').trim();

/** Every object in the spec that carries a "quote" string, with the path to it. */
export function collectQuotes(node, trail = 'spec', out = []) {
  if (Array.isArray(node)) node.forEach((v, i) => collectQuotes(v, `${trail}[${v && v.id !== undefined ? v.id : i}]`, out));
  else if (node && typeof node === 'object') {
    if (typeof node.quote === 'string') out.push({ path: trail, ref: node.ref, quote: node.quote, source: node.source ?? null });
    for (const [k, v] of Object.entries(node)) collectQuotes(v, `${trail}.${k}`, out);
  }
  return out;
}

/** 4.5 -> "4 ft 6 in". Rounds to the nearest 1/2 in. */
export function feetInches(ft) {
  const sign = ft < 0 ? '-' : '';
  const halfInches = Math.round(Math.abs(ft) * 24);
  const feet = Math.floor(halfInches / 24);
  const inches = (halfInches - feet * 24) / 2;
  if (feet === 0) return `${sign}${inches} in`;
  return inches === 0 ? `${sign}${feet} ft` : `${sign}${feet} ft ${inches} in`;
}

/** A spec number with its unit, in plain words. */
export function formatValue(value, unit) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  switch (unit) {
    case 'ft': return feetInches(value);
    case 'in': return `${value} in`;
    case 'pct': return `${value}%`;
    case 'deg': return `${value} degrees`;
    case 'ratio': return `${value} to 1`;
    case 'gal/ft3': return `${value} gallons per cubic foot`;
    default: return unit ? `${value} ${unit}` : String(value);
  }
}

const BOUND_WORDS = {
  min: (v) => `At least ${v}`,
  max: (v) => `No more than ${v}`,
  about: (v) => `About ${v}`,
  exact: (v) => v,
  default: (v) => `${v} (model default)`,
};

function dimValueText(d) {
  const v = formatValue(d.value, d.unit);
  if (d.bound === 'range' && d.rangeMin !== undefined) {
    return `${formatValue(d.rangeMin, d.unit)} to ${formatValue(d.rangeMax, d.unit)}. The model uses ${v}`;
  }
  if (d.bound === 'range') return `${v} (one end of a range)`;
  return (BOUND_WORDS[d.bound] ?? ((x) => x))(v);
}

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function sourceText(spec, m) {
  const ids = m.sources ?? (m.source ? [m.source] : []);
  if (!ids.length) return '';
  return ids.map((id) => (spec.sources[id] ? spec.sources[id].name : `UNKNOWN SOURCE ${id}`)).join(', ');
}

function manualCells(spec, entry, fallbackSentence) {
  const m = entry.manual;
  if (!m) return { where: 'Not in the manual', sentence: fallbackSentence, source: 'None' };
  const lines = [`"${m.quote}"`];
  for (const a of m.also ?? []) {
    const src = sourceText(spec, a);
    lines.push(`Also, ${a.ref}${src ? ` (${src})` : ''}: "${a.quote}"`);
  }
  if (m.note) lines.push(`Note: ${m.note}`);
  return { where: m.ref, sentence: lines.join('<br>'), source: sourceText(spec, m) || 'None named (the manual\'s Judgment, or no source given)' };
}

/**
 * @param {object} spec parsed spec/model-spec.json
 * @param {string} manualText spec/manual.md
 * @returns {{ markdown: string, problems: string[] }}
 */
export function buildAudit(spec, manualText) {
  const manual = normalise(manualText);
  const problems = [];
  const statusLabel = (s) => (spec.statuses[s] ? spec.statuses[s].label : `UNKNOWN STATUS ${s}`);
  const dimById = Object.fromEntries(spec.dims.map((d) => [d.id, d]));

  const quotes = collectQuotes(spec);
  for (const q of quotes) if (!manual.includes(normalise(q.quote))) problems.push(`Quote not found word for word in spec/manual.md: ${q.path}: "${q.quote}"`);
  for (const d of spec.dims) if (!d.manual || !d.manual.quote) problems.push(`dims.${d.id} has no manual quote`);

  const L = [];
  L.push('# Dimension audit');
  L.push('');
  L.push('Every number in `spec/model-spec.json` beside the manual sentence it came from, with its status and source.');
  L.push('');
  L.push(`- **Manual:** ${spec.meta.manualTitle} (${spec.meta.manualDate}), kept word for word in \`spec/manual.md\`.`);
  L.push('- **Generated file:** made by `npm run audit` (`scripts/build-audit.mjs`). Do not edit it by hand. Change the number in `spec/model-spec.json`, then run the script again.');
  L.push(`- **Counts:** ${spec.site.length} site values, ${spec.dims.length} build sizes, ${spec.drawn.length} sizes drawn for illustration.`);
  L.push(`- **Quote check:** ${quotes.length} manual quotes in the spec. ${problems.length === 0 ? 'All were found word for word in `spec/manual.md`.' : `${problems.length} PROBLEM(S): see the end of this file.`}`);
  L.push('- **Model scale:** 1 unit = 1 foot. Lengths are shown in feet and inches.');
  L.push('');
  L.push('## Status key');
  L.push('');
  L.push('| Status | What it means |');
  L.push('| --- | --- |');
  for (const s of Object.values(spec.statuses)) L.push(`| ${cell(s.label)} | ${cell(s.description)} |`);
  L.push('');

  // ---- site values
  L.push('## 1. Site values (the "My site" sliders)');
  L.push('');
  L.push('These describe the ground, not the build. Unless the status says otherwise, they have not been measured.');
  L.push('');
  L.push('| # | Site value | Default in the model | Slider range | Status | Where in the manual | Manual sentence | Source |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  spec.site.forEach((s, i) => {
    const range = s.min !== undefined
      ? `${formatValue(s.min, s.unit)} to ${formatValue(s.max, s.unit)}, in steps of ${formatValue(s.step, s.unit)}`
      : 'On or off';
    const m = manualCells(spec, s, 'The manual gives no number for this. Measure on site.');
    const extra = [];
    if (s.manualMinDim) {
      const d = dimById[s.manualMinDim];
      if (d) extra.push(`Manual minimum: ${formatValue(d.value, d.unit)} (see \`${d.id}\` below).`);
      else problems.push(`site.${s.id}.manualMinDim points to a dims id that does not exist: ${s.manualMinDim}`);
    }
    if (s.note) extra.push(`Model note: ${s.note}`);
    const sentence = [m.sentence, ...extra].join('<br>');
    L.push(`| ${i + 1} | ${cell(s.label)}<br>\`${s.id}\` | ${cell(formatValue(s.value, s.unit))} | ${cell(range)} | ${cell(statusLabel(s.status))} | ${cell(m.where)} | ${cell(sentence)} | ${cell(m.source)} |`);
  });
  L.push('');

  // ---- build sizes
  L.push('## 2. Build sizes');
  L.push('');
  L.push('Sizes of the parts. "No published number" means the manual gives a rule but no size: the model uses a default so the part can be drawn, and the sentence shown is the rule the default serves.');
  L.push('');
  L.push('| # | Size | In the model | Status | Where in the manual | Manual sentence | Source |');
  L.push('| --- | --- | --- | --- | --- | --- | --- |');
  spec.dims.forEach((d, i) => {
    const m = manualCells(spec, d, 'NO MANUAL QUOTE');
    L.push(`| ${i + 1} | ${cell(d.label)}<br>\`${d.id}\` | ${cell(dimValueText(d))} | ${cell(statusLabel(d.status))} | ${cell(m.where)} | ${cell(m.sentence)} | ${cell(m.source)} |`);
  });
  L.push('');

  // ---- drawn
  L.push('## 3. Drawn for illustration: not a build size');
  L.push('');
  L.push('These numbers only shape the picture. None of them comes from the manual, and none is a size to build to.');
  L.push('');
  L.push('| # | Drawn size | Value | Why it is there | Status |');
  L.push('| --- | --- | --- | --- | --- |');
  spec.drawn.forEach((d, i) => {
    L.push(`| ${i + 1} | \`${d.id}\` | ${cell(formatValue(d.value, d.unit))} | ${cell(d.note ?? '')} | Drawn for illustration: not a build size |`);
  });
  L.push('');

  // ---- sources
  L.push('## 4. Sources named in this audit');
  L.push('');
  L.push('Names are the ones the manual uses. Links are from the manual\'s Sources section.');
  L.push('');
  const used = new Set();
  for (const e of [...spec.site, ...spec.dims]) {
    const m = e.manual;
    if (!m) continue;
    for (const x of [m, ...(m.also ?? [])]) for (const id of x.sources ?? (x.source ? [x.source] : [])) used.add(id);
  }
  L.push('| Name in the manual | Full title | Link |');
  L.push('| --- | --- | --- |');
  for (const [id, s] of Object.entries(spec.sources)) {
    if (!used.has(id)) continue;
    L.push(`| ${cell(s.name)} | ${cell(s.title)} | ${cell(s.url)} |`);
  }
  for (const id of used) if (!spec.sources[id]) problems.push(`Source id used but not defined: ${id}`);
  L.push('');
  L.push('The manual\'s own caution applies to every row: "Check any number against its link before building to it."');
  L.push('');

  if (problems.length) {
    L.push('## Problems found');
    L.push('');
    for (const p of problems) L.push(`- ${p}`);
    L.push('');
  }
  return { markdown: L.join('\n'), problems };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const spec = JSON.parse(fs.readFileSync(SPEC_PATH, 'utf8'));
  const manualText = fs.readFileSync(MANUAL_PATH, 'utf8');
  const { markdown, problems } = buildAudit(spec, manualText);
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, markdown);
  console.log(`Wrote ${path.relative(ROOT, OUT_PATH)}: ${spec.site.length} site values, ${spec.dims.length} build sizes, ${spec.drawn.length} drawn sizes.`);
  if (problems.length) {
    console.error(`${problems.length} problem(s):`);
    for (const p of problems) console.error(' - ' + p);
    process.exitCode = 1;
  } else {
    console.log('All manual quotes were found word for word in spec/manual.md.');
  }
}

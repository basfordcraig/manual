// Builds qa/dimension-audit.md: every number in spec/model-spec.json (site, dims, drawn, and the
// few numbers that are not sizes) beside the manual sentence it came from, with its status and source.
//
// Run:  npm run audit      (or: node scripts/build-audit.mjs)
// The file is generated. Do not edit it by hand: change spec/model-spec.json and run this again.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPEC_PATH = path.join(ROOT, 'spec/model-spec.json');
const MANUAL_PATH = path.join(ROOT, 'spec/manual.md');
const DRAWINGS_PATH = path.join(ROOT, 'spec/manual-drawings.md');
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

/**
 * The text of the place in the manual that a reference names, whitespace-normalised, or null if
 * the manual has no such place. A quote must be found INSIDE this text, not just somewhere in the manual.
 *
 * Reference forms:
 *   "Stage 4, step 6"                         that numbered step of the install
 *   "Dimensions at a glance"                  a whole section (a "### " heading)
 *   "Dimensions at a glance, Gravel"          inside that section: the table row whose first cell is "Gravel",
 *                                             or the bullet / numbered item named "Gravel", or the block under
 *                                             the bold heading "Gravel", or the drawing "Gravel" with its caption
 *   "How a hillside spring system works, No. 5 in the manual's drawings"   item 5 of the manual's numbered parts list
 *   'Stage 5 drawings, label "To daylight downhill"'   a label on one of that stage's drawings (spec/manual-drawings.md)
 *
 * @param {string} manualText spec/manual.md
 * @param {string} ref
 * @param {string} [drawingsText] spec/manual-drawings.md
 * @returns {string|null}
 */
export function locateRef(manualText, ref, drawingsText = '') {
  if (typeof ref !== 'string' || !ref) return null;
  const lines = manualText.split('\n');

  const stepRef = ref.match(/^Stage (\d+), step (\d+)$/);
  if (stepRef) {
    let inInstall = false;
    let stage = null;
    for (const line of lines) {
      if (line.startsWith('### ')) inInstall = line.startsWith('### Step-by-step install');
      if (!inInstall) continue;
      const st = line.match(/^\*\*Stage (\d+): .+\*\*$/);
      if (st) { stage = st[1]; continue; }
      if (stage === stepRef[1] && line.startsWith(`${stepRef[2]}. **`)) return normalise(line);
    }
    return null;
  }

  const labelRef = ref.match(/^Stage (\d+) drawings, label "(.+)"$/);
  if (labelRef) {
    for (const para of drawingsText.split(/\n\s*\n/)) {
      if (!para.startsWith(`**Stage ${labelRef[1]},`)) continue;
      const at = para.indexOf('Labels:');
      if (at < 0) continue;
      const labels = para.slice(at + 'Labels:'.length).split(';').map((l) => normalise(l).replace(/\.$/, ''));
      if (labels.includes(labelRef[2])) return normalise(para);
    }
    return null;
  }

  // a section heading, alone or followed by ", <place inside the section>"
  const headings = lines.map((l, i) => ({ i, h: l.startsWith('### ') ? l.slice(4).trim() : null })).filter((x) => x.h);
  const hit = headings.filter((x) => ref === x.h || ref.startsWith(`${x.h}, `)).sort((a, b) => b.h.length - a.h.length)[0];
  if (!hit) return null;
  const next = headings.find((x) => x.i > hit.i);
  const body = lines.slice(hit.i, next ? next.i : lines.length);
  if (ref === hit.h) return normalise(body.join('\n'));

  const sub = ref.slice(hit.h.length + 2);
  const isBoldHeading = (l) => /^\*\*[^*]+\*\*$/.test(l.trim());
  const found = [];

  const partNo = sub.match(/^No\. (\d+) in the manual's drawings$/);
  if (partNo) {
    const start = body.findIndex((l) => l.trim() === '**Parts, numbered the same in all three drawings**');
    if (start < 0) return null;
    for (const l of body.slice(start + 1)) {
      if (isBoldHeading(l)) break;
      if (l.startsWith(`${partNo[1]}. **`)) return normalise(l);
    }
    return null;
  }

  body.forEach((l, i) => {
    // a table row whose first cell is the name
    if (l.startsWith('| ')) {
      const first = l.split('|')[1];
      if (first !== undefined && first.trim() === sub) found.push(l);
      return;
    }
    // a bullet or a numbered item with that bold name
    const item = l.match(/^(?:- |\d+\. )\*\*(.+?):\*\*/);
    if (item && item[1] === sub) { found.push(l); return; }
    // the block under that bold heading, up to the next bold heading
    if (l.trim() === `**${sub}**`) {
      const block = [l];
      for (const m of body.slice(i + 1)) { if (isBoldHeading(m)) break; block.push(m); }
      found.push(block.join('\n'));
      return;
    }
    // a drawing with its caption (the paragraph after it)
    if (l.startsWith(`[Drawing: ${sub} ·`)) {
      const caption = body.slice(i + 1).find((m) => m.trim() !== '');
      found.push(`${l}\n${caption ?? ''}`);
    }
  });
  return found.length ? normalise(found.join('\n')) : null;
}

/** True when the quote is word for word inside the place its ref names. */
export function quoteIsAtRef(manualText, ref, quote, drawingsText = '') {
  const place = locateRef(manualText, ref, drawingsText);
  return place !== null && place.includes(normalise(quote));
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

/** A slider range in plain words. */
function rangeText(min, max, step, unit) {
  if (unit === 'ratio') return `${min} to 1 up to ${max} to 1, in steps of ${step}`;
  return `${formatValue(min, unit)} to ${formatValue(max, unit)}, in steps of ${formatValue(step, unit)}`;
}

function dimValueText(d) {
  const v = formatValue(d.value, d.unit);
  let text;
  if (d.bound === 'range' && d.rangeMin !== undefined) text = `${formatValue(d.rangeMin, d.unit)} to ${formatValue(d.rangeMax, d.unit)}. The model uses ${v}`;
  else if (d.bound === 'range') text = `${v} (one end of a range)`;
  else text = (BOUND_WORDS[d.bound] ?? ((x) => x))(v);
  if (d.slider) {
    const range = rangeText(d.slider.min, d.slider.max, d.slider.step, d.unit);
    text += d.slider.from === 'manual'
      ? `<br>Can be set anywhere in the manual's range: ${range}`
      : `<br>Can be changed: ${range}. This range is the model's, not the manual's`;
  }
  return text;
}

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function sourceNames(spec, m) {
  const ids = m.sources ?? (m.source ? [m.source] : []);
  if (!ids.length) return '';
  return ids.map((id) => (spec.sources[id] ? spec.sources[id].name : `UNKNOWN SOURCE ${id}`)).join(', ');
}

/**
 * The Source cell. It says where the NUMBER comes from, so a placeholder or a model default is
 * never shown beside a published source as if that source gave the number.
 */
function sourceCell(spec, entry) {
  const named = entry.manual ? sourceNames(spec, entry.manual) : '';
  const rule = named || (entry.manual ? (entry.manual.judgment ? "the manual's Judgment" : 'the manual (it names no source here)') : '');
  switch (entry.status) {
    case 'craig': return "Craig's description (not from the manual)";
    case 'placeholder': return rule ? `Rule: ${rule}. Number: placeholder, not measured` : 'None. Number: placeholder, not measured';
    case 'noNumber': return `Rule: ${rule || 'the manual'}. Number: model default, not from the manual`;
    case 'judgment': return named ? `The manual's Judgment. It names: ${named}` : "The manual's Judgment (no published number)";
    default: return named || 'The manual names no source at this place';
  }
}

function manualCells(spec, entry, fallbackSentence) {
  const m = entry.manual;
  if (!m) return { where: 'Not in the manual', sentence: fallbackSentence, source: sourceCell(spec, entry) };
  const lines = [`"${m.quote}"`];
  for (const a of m.also ?? []) {
    const src = sourceNames(spec, a);
    lines.push(`Also, ${a.ref}${src ? ` (${src})` : ''}: "${a.quote}"`);
  }
  if (m.note) lines.push(`Note: ${m.note}`);
  return { where: m.ref, sentence: lines.join('<br>'), source: sourceCell(spec, entry) };
}

/** Numbers in the spec that are not in site, dims or drawn: what each kind is. First match wins. */
const OTHER_NUMBERS = [
  [/^meta\.specVersion$/, 'File version', 'The version of the data file. Not a size.'],
  [/^parts\[\]\.num$/, 'Part numbers', "The brief's numbering of the 25 parts. Not a size. (The manual's drawings number 13 parts their own way.)"],
  [/^steps\[\]\.(stage|step)$/, 'Stage and step numbers', "The manual's own stage and step numbers. Not a size."],
  [/^steps\[\]\.state\.cutProgress$/, 'Share of the cut shown dug at a build step', '0 = nothing dug, 1 = all dug. The in-between value is `cutProgressFirstStep` in section 3.'],
  [/^checks\[\]\.id$/, 'Check numbers', "The brief's 15 rules. Not a size."],
  [/^advisories\[\]\.check$/, 'Check a note belongs to', 'A check number. Not a size.'],
  [/^materialsLook\[\]\.opacity$/, 'How see-through a colour is drawn', '1 = solid. Look only. Not a size.'],
];
const ENTRY_NUMBER_KEYS = new Set(['value', 'min', 'max', 'step', 'rangeMin', 'rangeMax', 'manualValue', 'slider.min', 'slider.max', 'slider.step']);

/** Every number in the spec, as { path (array indexes dropped), value }. */
function collectNumbers(node, trail, out) {
  if (typeof node === 'number') out.push({ path: trail, value: node });
  else if (Array.isArray(node)) node.forEach((v) => collectNumbers(v, `${trail}[]`, out));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) collectNumbers(v, trail ? `${trail}.${k}` : k, out);
  return out;
}

/**
 * @param {object} spec parsed spec/model-spec.json
 * @param {string} manualText spec/manual.md
 * @param {string} [drawingsText] spec/manual-drawings.md
 * @returns {{ markdown: string, problems: string[] }}
 */
export function buildAudit(spec, manualText, drawingsText = '') {
  const manual = normalise(manualText);
  const problems = [];
  const statusLabel = (s) => (spec.statuses[s] ? spec.statuses[s].label : `UNKNOWN STATUS ${s}`);
  const dimById = Object.fromEntries(spec.dims.map((d) => [d.id, d]));

  const quotes = collectQuotes(spec);
  for (const q of quotes) {
    if (!manual.includes(normalise(q.quote))) problems.push(`Quote not found word for word in spec/manual.md: ${q.path}: "${q.quote}"`);
    else if (!quoteIsAtRef(manualText, q.ref, q.quote, drawingsText)) problems.push(`Quote is in the manual, but not at the place its ref names ("${q.ref}"): ${q.path}: "${q.quote}"`);
  }
  for (const d of spec.dims) if (!d.manual || !d.manual.quote) problems.push(`dims.${d.id} has no manual quote`);
  // every number has a status this file knows
  for (const [section, list] of [['site', spec.site], ['dims', spec.dims], ['drawn', spec.drawn]]) {
    for (const e of list) if (!spec.statuses[e.status]) problems.push(`${section}.${e.id} has no known status ("${e.status}")`);
  }
  for (const d of spec.drawn) {
    if (d.status !== 'drawn') problems.push(`drawn.${d.id} must have the status "drawn" (it has "${d.status}")`);
    if (typeof d.label !== 'string' || !d.label) problems.push(`drawn.${d.id} has no label`);
    if (d.manual) problems.push(`drawn.${d.id} carries a manual quote: a size from the manual belongs in dims, not in drawn`);
  }

  // every number in the file is either a row below or one of the known kinds that are not sizes
  const others = new Map();
  for (const n of collectNumbers(spec, '', [])) {
    const entry = n.path.match(/^(site|dims|drawn)\[\]\.(.+)$/);
    if (entry) {
      if (!ENTRY_NUMBER_KEYS.has(entry[2])) problems.push(`A number in ${entry[1]} is not shown by this audit: ${n.path} = ${n.value}`);
      continue;
    }
    const kind = OTHER_NUMBERS.find(([re]) => re.test(n.path));
    if (!kind) { problems.push(`A number in the spec is not covered by this audit: ${n.path} = ${n.value}`); continue; }
    if (!others.has(kind)) others.set(kind, new Set());
    others.get(kind).add(n.value);
  }
  // the one in-between dig share must be the drawn value, so the number lives in one place
  const firstDig = spec.drawn.find((d) => d.id === 'cutProgressFirstStep');
  for (const s of spec.steps) {
    const p = s.state.cutProgress;
    if (p !== 0 && p !== 1 && !(firstDig && Math.abs(p - firstDig.value / 100) < 1e-9)) problems.push(`steps.${s.id}.state.cutProgress = ${p} is not 0, 1 or drawn cutProgressFirstStep`);
  }

  const L = [];
  L.push('# Dimension audit');
  L.push('');
  L.push('Every number in `spec/model-spec.json` beside the manual sentence it came from, with its status and source.');
  L.push('');
  L.push(`- **Manual:** ${spec.meta.manualTitle} (${spec.meta.manualDate}), kept word for word in \`spec/manual.md\`.`);
  L.push('- **Generated file:** made by `npm run audit` (`scripts/build-audit.mjs`). Do not edit it by hand. Change the number in `spec/model-spec.json`, then run the script again.');
  L.push(`- **Counts:** ${spec.site.length} site values, ${spec.dims.length} build sizes, ${spec.drawn.length} sizes drawn for illustration.`);
  const lost = problems.filter((p) => p.startsWith('Quote')).length;
  L.push(`- **Quote check:** ${quotes.length} manual quotes in the spec. ${lost === 0 ? 'Each was found word for word in `spec/manual.md`, at the place its reference names.' : `${lost} PROBLEM(S): see the end of this file.`}`);
  L.push('- **Source column:** it says where the NUMBER comes from. For a placeholder or a model default, the source named is the source of the rule, not of the number.');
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
  L.push('These describe the ground, not the build. Unless the status says otherwise, they have not been measured. The slider ranges are the model\'s, not the manual\'s.');
  L.push('');
  L.push('| # | Site value | Default in the model | Slider range | Status | Where in the manual | Manual sentence | Where the number comes from |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  spec.site.forEach((s, i) => {
    const range = s.min !== undefined ? rangeText(s.min, s.max, s.step, s.unit) : 'On or off';
    const m = manualCells(spec, s, 'The manual gives no number for this. Measure on site.');
    const extra = [];
    if (s.manualMinDim) {
      const d = dimById[s.manualMinDim];
      if (d) extra.push(`Manual minimum: ${formatValue(d.value, d.unit)} (see \`${d.id}\` below).`);
      else problems.push(`site.${s.id}.manualMinDim points to a dims id that does not exist: ${s.manualMinDim}`);
    }
    if (s.note) extra.push(`Model note: ${s.note}`);
    if (s.dimText) extra.push(`Words on its dimension line when the size drawn differs: "${s.dimText}"`);
    let status = statusLabel(s.status);
    if (s.manualValue !== undefined) {
      if (s.manualValue !== s.value) problems.push(`site.${s.id}: the default (${s.value}) is not the manual's value (${s.manualValue}), so its status is wrong`);
      status += `<br>Only at ${formatValue(s.manualValue, s.unit)}. If the slider is moved, the model shows: "${s.changedLabel}"`;
    } else if (s.status === 'published' || s.status === 'judgment') {
      problems.push(`site.${s.id} is a slider tagged ${s.status} with no manualValue: the tag would stay on after the slider is moved`);
    }
    const sentence = [m.sentence, ...extra].join('<br>');
    L.push(`| ${i + 1} | ${cell(s.label)}<br>\`${s.id}\` | ${cell(formatValue(s.value, s.unit))} | ${cell(range)} | ${cell(status)} | ${cell(m.where)} | ${cell(sentence)} | ${cell(m.source)} |`);
  });
  L.push('');

  // ---- build sizes
  L.push('## 2. Build sizes');
  L.push('');
  L.push('Sizes of the parts. "No published number" means the manual gives a rule but no size: the model uses a default so the part can be drawn, and the sentence shown is the rule the default serves. The default itself is not from the manual.');
  L.push('');
  L.push('| # | Size | In the model | Status | Where in the manual | Manual sentence | Where the number comes from |');
  L.push('| --- | --- | --- | --- | --- | --- | --- |');
  spec.dims.forEach((d, i) => {
    const m = manualCells(spec, d, 'NO MANUAL QUOTE');
    const extra = [];
    if (d.caution) extra.push(`Caution shown with this size: ${d.caution}`);
    if (d.note) extra.push(`Model note: ${d.note}`);
    if (d.dimText) extra.push(`Words on its dimension line: "${d.dimText}"`);
    if (d.asDrawn) {
      for (const [key, w] of Object.entries(d.asDrawn)) {
        if (key === 'values' || !w || typeof w !== 'object') continue;
        extra.push(`As drawn. ${w.when} The model then shows: "${w.text}". ${w.note}`);
      }
    }
    if (d.auditNote) extra.push(`Audit note: ${d.auditNote}`);
    if (d.status === 'noNumber' && !d.slider) problems.push(`dims.${d.id} is a model default with no slider range, so the app cannot make it adjustable`);
    L.push(`| ${i + 1} | ${cell(d.label)}<br>\`${d.id}\` | ${cell(dimValueText(d))} | ${cell(statusLabel(d.status))} | ${cell(m.where)} | ${cell([m.sentence, ...extra].join('<br>'))} | ${cell(m.source)} |`);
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
    L.push(`| ${i + 1} | ${cell(d.label ?? '')}<br>\`${d.id}\` | ${cell(formatValue(d.value, d.unit))} | ${cell(d.note ?? '')} | ${cell(statusLabel(d.status))}: not a build size |`);
  });
  L.push('');

  // ---- numbers that are not sizes
  L.push('## 4. Other numbers in the file: not sizes');
  L.push('');
  L.push('The remaining numbers in the file. None of them is a size, and none comes from a measurement.');
  L.push('');
  L.push('| Kind | Values in the file | What it is |');
  L.push('| --- | --- | --- |');
  for (const kind of OTHER_NUMBERS) {
    const values = others.get(kind);
    if (!values) continue;
    const sorted = [...values].sort((a, b) => a - b);
    const run = sorted.length > 4 && sorted.every((v, i) => Number.isInteger(v) && (i === 0 || v === sorted[i - 1] + 1));
    L.push(`| ${cell(kind[1])} | ${cell(run ? `${sorted[0]} to ${sorted[sorted.length - 1]}` : sorted.join(', '))} | ${cell(kind[2])} |`);
  }
  L.push('');

  // ---- sources
  L.push('## 5. Sources named in this audit');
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
  const drawingsText = fs.readFileSync(DRAWINGS_PATH, 'utf8');
  const { markdown, problems } = buildAudit(spec, manualText, drawingsText);
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, markdown);
  console.log(`Wrote ${path.relative(ROOT, OUT_PATH)}: ${spec.site.length} site values, ${spec.dims.length} build sizes, ${spec.drawn.length} drawn sizes.`);
  if (problems.length) {
    console.error(`${problems.length} problem(s):`);
    for (const p of problems) console.error(' - ' + p);
    process.exitCode = 1;
  } else {
    console.log('All manual quotes were found word for word in spec/manual.md, each at the place its reference names.');
  }
}

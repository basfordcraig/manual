// Named sites: the sets of "My site" values the owner saves on the device.
// Pure (no DOM, no storage): see sites.test.js.
//
// A site: { id, name, note, values: { [siteId]: number|boolean }, design: { [dimId]: number },
//           measured: { [siteId]: 'YYYY-MM-DD' }, questions: { [questionText]: { done, answer } },
//           created, modified }
// "Defaults (placeholders)" is always there, is never stored and cannot be changed:
// the first change made while it is open goes into a new saved site.

import { fmtValue, sliderOf, fmtDate } from './units.js';

export const DEFAULTS_ID = 'defaults';
export const DEFAULTS_NAME = 'Defaults (placeholders)';
export const FILE_APP = 'spring-collection-3d';
export const FILE_KIND = 'site';
export const FILE_VERSION = 1;
export const MEASURED_LABEL = 'Measured on site';
const MAX_NAME = 60;
const MAX_NOTE = 2000;
const MAX_ANSWER = 500;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max) => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, max) : '');
const isIsoDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function defaultsSite() {
  return { id: DEFAULTS_ID, name: DEFAULTS_NAME, note: '', values: {}, design: {}, measured: {}, questions: {}, builtIn: true };
}

/** Ids of the site values that are waiting to be measured (placeholders and Craig's description). */
export function measurableIds(spec) {
  return (spec.site || []).filter((d) => d.status === 'placeholder' || d.status === 'craig').map((d) => d.id);
}

export function measuredCount(spec, site) {
  const ids = measurableIds(spec);
  const m = (site && site.measured) || {};
  return { done: ids.filter((id) => !!m[id]).length, total: ids.length };
}

/** The dims entries of the data file that have a slider. */
export function designDefs(spec) {
  return (spec.dims || []).filter((d) => !!sliderOf(d) && d.slider);
}

/** What the kernel's resolveSite takes: the site values plus overrides.design. */
export function overridesOf(site) {
  const o = { ...((site && site.values) || {}) };
  const d = (site && site.design) || {};
  if (Object.keys(d).length) o.design = { ...d };
  return o;
}

/** The value a slider shows: the saved one, else the data file's default. */
export function valueOf(def, site) {
  const from = def.slider ? (site && site.design) || {} : (site && site.values) || {};
  const v = from[def.id];
  if (def.type === 'toggle' || typeof def.value === 'boolean') return typeof v === 'boolean' ? v : !!def.value;
  return typeof v === 'number' && Number.isFinite(v) ? v : def.value;
}

const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b);

/**
 * The status to show beside a site value (or a design size), by the data file's own rule
 * (meta.statusText): the entry's status while it is at the manual's value, its "changedLabel"
 * once it is moved, and "Measured on site" with the date once the owner has ticked it.
 * -> { key, label, date }
 */
export function statusOfValue(spec, def, site) {
  const statuses = spec.statuses || {};
  const base = statuses[def.status] || { label: def.status || '' };
  const v = valueOf(def, site);
  if (!def.slider && site && site.measured && site.measured[def.id]) {
    const date = fmtDate(site.measured[def.id]);
    return { key: 'measured', label: date ? `${MEASURED_LABEL}, ${date}` : MEASURED_LABEL, short: MEASURED_LABEL, date };
  }
  const manualValue = def.manualValue !== undefined ? def.manualValue : def.slider && def.slider.from === 'manual' ? def.value : undefined;
  if (manualValue !== undefined && !same(v, manualValue)) {
    const quote = def.manual && def.manual.quote ? `Your setting. The manual says: "${def.manual.quote}"` : 'Your setting.';
    return { key: 'changed', label: def.changedLabel || quote, short: 'Your setting' };
  }
  return { key: def.status || 'drawn', label: base.label || '', short: String(base.label || '').split(',')[0] };
}

/** Has anything in this site been moved away from the data file's defaults? */
export function isChanged(spec, site) {
  for (const def of spec.site || []) if (!same(valueOf(def, site), def.value)) return true;
  for (const def of designDefs(spec)) if (!same(valueOf(def, site), def.value)) return true;
  return false;
}

export function uniqueName(sites, base) {
  const taken = new Set([DEFAULTS_NAME.toLowerCase(), ...sites.map((s) => String(s.name).toLowerCase())]);
  const clean = str(base, MAX_NAME).trim() || 'Site';
  if (!taken.has(clean.toLowerCase())) return clean;
  for (let n = 2; n < 1000; n++) {
    const name = `${clean.slice(0, MAX_NAME - 7)} (${n})`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  return `${clean} ${Date.now()}`;
}

export function nextSiteName(sites) {
  for (let n = 1; n < 1000; n++) {
    const name = `Site ${n}`;
    if (!sites.some((s) => String(s.name).toLowerCase() === name.toLowerCase())) return name;
  }
  return `Site ${Date.now()}`;
}

let seq = 0;
export function newId() {
  seq += 1;
  return `s${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function copySite(from, name) {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name,
    note: (from && from.note) || '',
    values: { ...((from && from.values) || {}) },
    design: { ...((from && from.design) || {}) },
    measured: { ...((from && from.measured) || {}) },
    questions: JSON.parse(JSON.stringify((from && from.questions) || {})),
    created: now,
    modified: now,
  };
}

/**
 * Clean a site that came from storage, a file or the clipboard.
 * Unknown keys are dropped; a number outside its slider's range is moved to the nearest
 * end and listed in `notes`; anything that is not a number is dropped. Never throws.
 * -> { site, notes: string[] }
 */
export function sanitizeSite(spec, raw, questionList = []) {
  const notes = [];
  const src = isObj(raw) ? raw : {};
  const site = {
    id: typeof src.id === 'string' && /^[\w-]{1,40}$/.test(src.id) && src.id !== DEFAULTS_ID ? src.id : newId(),
    name: str(src.name, MAX_NAME).trim() || 'Site',
    note: str(src.note, MAX_NOTE),
    values: {},
    design: {},
    measured: {},
    questions: {},
    created: typeof src.created === 'string' ? src.created.slice(0, 40) : new Date().toISOString(),
    modified: typeof src.modified === 'string' ? src.modified.slice(0, 40) : new Date().toISOString(),
  };
  const clampInto = (def, v, target) => {
    if (def.type === 'toggle' || typeof def.value === 'boolean') {
      if (typeof v === 'boolean') target[def.id] = v;
      return true;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) return true;
    const s = sliderOf(def);
    let c = v;
    let moved = false;
    if (s) {
      if (c < s.min) {
        c = s.min;
        moved = true;
      } else if (c > s.max) {
        c = s.max;
        moved = true;
      }
    }
    if (moved) notes.push(`${def.shortLabel || def.label}: ${fmtValue(def, v)} is outside the range this model draws. Set to ${fmtValue(def, c)}.`);
    if (!same(c, def.value)) target[def.id] = c;
    return !moved;
  };
  const values = isObj(src.values) ? src.values : {};
  const measured = isObj(src.measured) ? src.measured : {};
  const canMeasure = new Set(measurableIds(spec));
  for (const def of spec.site || []) {
    const inRange = Object.prototype.hasOwnProperty.call(values, def.id) ? clampInto(def, values[def.id], site.values) : true;
    // a tick stays only on a value that was kept as it was typed
    if (inRange && canMeasure.has(def.id) && isIsoDate(measured[def.id])) site.measured[def.id] = measured[def.id];
  }
  const design = isObj(src.design) ? src.design : {};
  for (const def of designDefs(spec)) {
    if (Object.prototype.hasOwnProperty.call(design, def.id)) clampInto(def, design[def.id], site.design);
  }
  const q = isObj(src.questions) ? src.questions : {};
  for (const text of questionList) {
    const a = q[text];
    if (!isObj(a)) continue;
    const answer = str(a.answer, MAX_ANSWER);
    if (a.done === true || answer) site.questions[text] = { done: a.done === true, answer };
  }
  return { site, notes };
}

/** The small JSON file a site is saved as. */
export function exportSite(spec, site) {
  return {
    app: FILE_APP,
    kind: FILE_KIND,
    formatVersion: FILE_VERSION,
    specVersion: (spec.meta && spec.meta.specVersion) || null,
    manualDate: (spec.meta && spec.meta.manualDate) || null,
    exportedAt: new Date().toISOString(),
    warning: 'Learning aid, not an engineered design. Placeholders are not measurements.',
    site: {
      name: site.name,
      note: site.note || '',
      values: { ...(site.values || {}) },
      design: { ...(site.design || {}) },
      measured: { ...(site.measured || {}) },
      questions: JSON.parse(JSON.stringify(site.questions || {})),
    },
  };
}

/**
 * Read a site from the text of a file or from pasted text (the "Copy site as text"
 * output ends with the same JSON on one line). -> { ok, raw } or { ok: false, message }.
 */
export function parseImport(text) {
  const fail = (message) => ({ ok: false, message });
  if (typeof text !== 'string' || !text.trim()) return fail('Nothing to load: the text is empty.');
  if (text.length > 400000) return fail('This is too large to be a site file.');
  let data = null;
  const tryParse = (s) => {
    try {
      return JSON.parse(s);
    } catch (e) {
      return undefined;
    }
  };
  data = tryParse(text.trim());
  if (data === undefined) {
    // pasted text: find the JSON part
    const a = text.indexOf('{"app"');
    const b = text.lastIndexOf('}');
    if (a >= 0 && b > a) data = tryParse(text.slice(a, b + 1));
    if (data === undefined || data === null) {
      const a2 = text.indexOf('{');
      if (a2 >= 0 && b > a2) data = tryParse(text.slice(a2, b + 1));
    }
  }
  if (!isObj(data)) return fail('This is not a site from Spring Collection 3D. Nothing was changed.');
  if (data.app !== undefined && data.app !== FILE_APP) return fail('This file is from a different app. Nothing was changed.');
  const raw = isObj(data.site) ? data.site : isObj(data.values) ? data : null;
  if (!raw) return fail('This file holds no site values. Nothing was changed.');
  if (!isObj(raw.values) && !isObj(raw.design)) return fail('This file holds no site values. Nothing was changed.');
  return { ok: true, raw, newer: typeof data.formatVersion === 'number' && data.formatVersion > FILE_VERSION };
}

/** A safe file name for a site. */
export function fileNameFor(site) {
  const base = String(site.name || 'site')
    .normalize('NFKD')
    .replace(/[^\w\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 40);
  return `spring-site-${base || 'site'}.json`;
}

/**
 * Plain text for "Copy site as text". `extra` = lines the app adds (worked-out sizes, checks).
 * The last line is the site as JSON, so the same text can be pasted back in.
 */
export function siteAsText(spec, site, questionList = [], extra = []) {
  const out = [];
  const m = measuredCount(spec, site);
  out.push(`Spring Collection 3D: site "${site.name}"`);
  out.push('Learning aid, not an engineered design. Placeholders are not measurements.');
  if (site.note) out.push(`Note: ${site.note}`);
  out.push(`${m.done} of ${m.total} measured`);
  out.push('');
  out.push('Site values');
  for (const def of spec.site || []) {
    const st = statusOfValue(spec, def, site);
    out.push(`- ${def.label}: ${fmtValue(def, valueOf(def, site))} (${st.label})`);
  }
  const moved = designDefs(spec).filter((def) => !same(valueOf(def, site), def.value));
  if (moved.length) {
    out.push('');
    out.push('Other sizes the model draws, changed here');
    for (const def of moved) out.push(`- ${def.label}: ${fmtValue(def, valueOf(def, site))} (${statusOfValue(spec, def, site).label})`);
  }
  if (extra.length) {
    out.push('');
    out.push(...extra);
  }
  const answered = questionList.filter((q) => site.questions && site.questions[q]);
  if (answered.length) {
    out.push('');
    out.push('Site questions that would change the plan');
    for (const q of questionList) {
      const a = site.questions && site.questions[q];
      if (!a) continue;
      out.push(`- [${a.done ? 'x' : ' '}] ${q}${a.answer ? `: ${a.answer}` : ''}`);
    }
  }
  out.push('');
  out.push('To load this site on another device: copy this whole text, then use "Paste a site" in My site.');
  out.push(JSON.stringify(exportSite(spec, site)));
  return out.join('\n');
}

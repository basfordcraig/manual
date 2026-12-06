// Spec access: the ONE place where numbers leave spec/model-spec.json and where
// units are converted (in, pct, deg -> feet, ratio, radians).
// Pure module: no DOM, no WebGL. Runs in Node.

/**
 * Illustration-only sizes the data file does not carry. EMPTY, and it stays
 * empty: every size the kernel draws with is in spec/model-spec.json (site,
 * dims or drawn). The export is kept so nothing that imports it breaks.
 * tests/model.test.js fails if the kernel reads a size the data file lacks.
 */
export const DRAWN_FALLBACKS = {};

const CONVERT = {
  ft: (v) => v,
  in: (v) => v / 12,
  pct: (v) => v / 100,
  deg: (v) => (v * Math.PI) / 180,
  ratio: (v) => v,
  'gal/ft3': (v) => v,
};

/** Convert a spec value to internal units (feet, ratio, radians). */
export function toInternal(value, unit) {
  if (typeof value !== 'number') return value;
  const f = CONVERT[unit];
  return f ? f(value) : value;
}

const cache = new WeakMap();

/**
 * Index the spec once. Returns
 *  { siteDefs:Map, dimDefs:Map, dims:{id:internal}, drawn:{id:internal}, drawnDefs:Map }
 */
export function readSpec(spec) {
  let a = cache.get(spec);
  if (a) return a;
  const siteDefs = new Map();
  for (const s of spec.site || []) siteDefs.set(s.id, s);
  const dimDefs = new Map();
  const dims = {};
  for (const d of spec.dims || []) {
    dimDefs.set(d.id, d);
    dims[d.id] = toInternal(d.value, d.unit);
  }
  const drawnDefs = new Map();
  const drawn = {};
  for (const [id, d] of Object.entries(DRAWN_FALLBACKS)) {
    // DRAWN_FALLBACKS is empty; this loop is kept so the rule stays visible
    drawnDefs.set(id, { id, ...d, fallback: true });
    drawn[id] = toInternal(d.value, d.unit);
  }
  for (const d of spec.drawn || []) {
    drawnDefs.set(d.id, d);
    drawn[d.id] = toInternal(d.value, d.unit);
  }
  a = { siteDefs, dimDefs, dims, drawn, drawnDefs };
  cache.set(spec, a);
  return a;
}

function clampNum(v, lo, hi) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  if (typeof lo === 'number' && v < lo) v = lo;
  if (typeof hi === 'number' && v > hi) v = hi;
  return v;
}

/**
 * Site values (in the spec's own units, as the sliders show them), clamped to
 * each slider's range. eyeToWall is kept at least 1 ft shorter than the cut.
 *
 * `overrides.design` (optional) may carry values for the entries of spec.dims
 * that have a "slider" in the data file, in that entry's own unit. Each is
 * clamped to its slider's min and max, the same way the site values are. An id
 * with no slider in the data file is ignored: that size is not adjustable.
 * The layout draws with the value while the checks still compare against the
 * manual's number in the spec.
 */
export function resolveSite(spec, overrides = {}) {
  const a = readSpec(spec);
  const out = {};
  const o = overrides || {};
  for (const def of a.siteDefs.values()) {
    const given = o[def.id];
    if (def.type === 'toggle' || typeof def.value === 'boolean') {
      out[def.id] = typeof given === 'boolean' ? given : !!def.value;
    } else {
      const v = clampNum(given, def.min, def.max);
      out[def.id] = v === null ? def.value : v;
    }
  }
  if (typeof out.eyeToWall === 'number' && typeof out.cutLength === 'number') {
    out.eyeToWall = Math.min(out.eyeToWall, out.cutLength - 1);
  }
  if (o.design && typeof o.design === 'object') {
    const design = {};
    for (const [id, v] of Object.entries(o.design)) {
      const def = a.dimDefs.get(id);
      const sl = def && def.slider;
      if (!sl || typeof sl.min !== 'number' || typeof sl.max !== 'number') continue; // no slider: not adjustable
      const c = clampNum(v, sl.min, sl.max);
      if (c !== null) design[id] = c;
    }
    if (Object.keys(design).length) out.design = design;
  }
  return out;
}

/** Site values in internal units (feet, ratios, booleans). */
export function siteInternal(spec, site) {
  const a = readSpec(spec);
  const out = {};
  for (const def of a.siteDefs.values()) {
    const v = site && site[def.id] !== undefined ? site[def.id] : def.value;
    out[def.id] = toInternal(v, def.unit);
  }
  return out;
}

/**
 * Design values of spec.dims in internal units, with any site.design values
 * applied (already clamped by resolveSite).
 *
 * `builtWrong` (optional; tests only) draws sizes of spec.dims wrong on
 * purpose, in each entry's own unit, NOT clamped, so a test can prove that a
 * check measures the size and fails when it is wrong. It is not part of the
 * site values: no slider, saved setting or link can reach it.
 */
export function designDims(spec, site, builtWrong) {
  const a = readSpec(spec);
  const design = site && site.design && typeof site.design === 'object' ? site.design : null;
  const wrong = builtWrong && typeof builtWrong === 'object' ? builtWrong : null;
  if (!design && !wrong) return a.dims;
  const out = { ...a.dims };
  for (const from of [design, wrong]) {
    if (!from) continue;
    for (const [id, v] of Object.entries(from)) {
      const def = a.dimDefs.get(id);
      if (def && typeof v === 'number' && Number.isFinite(v)) out[id] = toInternal(v, def.unit);
    }
  }
  return out;
}

/** Status of a spec entry (site, dims or drawn) by id. */
export function statusOf(spec, id) {
  const a = readSpec(spec);
  const s = a.siteDefs.get(id);
  if (s) return s.status;
  const d = a.dimDefs.get(id);
  if (d) return d.status;
  if (a.drawnDefs.has(id)) return 'drawn';
  return 'drawn';
}

/** The spec entry (site, dims or drawn) by id, or null. */
export function entryOf(spec, id) {
  const a = readSpec(spec);
  return a.siteDefs.get(id) || a.dimDefs.get(id) || a.drawnDefs.get(id) || null;
}

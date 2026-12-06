// Spec access: the ONE place where numbers leave spec/model-spec.json and where
// units are converted (in, pct, deg -> feet, ratio, radians).
// Pure module: no DOM, no WebGL. Runs in Node.

/**
 * Illustration-only sizes that the spec's "drawn" section does not carry yet.
 * They are used only so a part can be seen in the model. They are NOT build sizes.
 * If the spec gains an entry with the same id, the spec wins.
 */
export const DRAWN_FALLBACKS = {
  pipeCapDrawn: { value: 1.5, unit: 'in', note: 'Length of the cap on the uphill end of the collector pipe, as drawn.' },
  pipeStubInside: { value: 3, unit: 'in', note: 'How far a pipe end sticks into the spring box, as drawn.' },
  pipeLeadOut: { value: 1, unit: 'ft', note: 'Straight run of the overflow and drain pipes before they swing aside, as drawn.' },
  sealCollarDrawn: { value: 1, unit: 'in', note: 'Size of the seal drawn where a pipe enters the spring box.' },
  drainValveDistance: { value: 1.5, unit: 'ft', note: 'How far outside the box the drain valve is drawn.' },
  drainValveDrawn: { value: 5, unit: 'in', note: 'Drain valve body size as drawn.' },
  ventRiseDrawn: { value: 8, unit: 'in', note: 'Height of the vent above the lid, as drawn.' },
  ventBendDrawn: { value: 3, unit: 'in', note: 'Radius of the turned-down vent bend, as drawn.' },
  lockDrawn: { value: 3, unit: 'in', note: 'Size of the lid lock as drawn.' },
  lidGapDrawn: { value: 0.125, unit: 'in', note: 'Gap drawn between the lid and the box (gasket space).' },
  screenDrawn: { value: 0.25, unit: 'in', note: 'Thickness of a pipe-end screen as drawn.' },
  slotSpacingDrawn: { value: 3, unit: 'in', note: 'Spacing of the slot marks drawn on the collector pipe.' },
  slotWidthDrawn: { value: 0.375, unit: 'in', note: 'Width of the slot marks drawn on the collector pipe (drawn wider than real so they can be seen).' },
  rockStoneDrawn: { value: 7, unit: 'in', note: 'Size of the stones drawn in the rock apron.' },
  tightBandMargin: { value: 1, unit: 'ft', note: 'The tight layer is drawn at least this far below the deepest buried part.' },
  fillFaceSteepness: { value: 4, unit: 'ratio', note: 'How steep the temporary face of the fill is drawn where it meets a trench that is still open (rise per run).' },
  ditchCornerShare: { value: 0.45, unit: 'ratio', note: 'Radius of the bend in each ditch arm, as a share of the ditch half-span drawn.' },
  ditchEndPastBox: { value: 2, unit: 'ft', note: 'Each ditch arm is drawn at least this far downhill past the spring box.' },
  ditchEndBelowBox: { value: 0.6, unit: 'in', note: 'Each ditch arm is drawn on downhill until its floor is at least this far below the lowest part of the spring box.' },
  bermEndTaper: { value: 3, unit: 'ft', note: 'Length over which the berm is drawn tapering out at the end of a ditch arm.' },
  wrongDitchAimBack: { value: 3, unit: 'ft', note: 'In the "wrong ditch" demo the arms are aimed at a point this far uphill of the works.' },
  siteEdgeMargin: { value: 6, unit: 'ft', note: 'Pipes, the ditch and the temporary channel are drawn no closer than this to the edge of the ground shown.' },
  channelClearBox: { value: 0.5, unit: 'ft', note: 'Clear space drawn between the temporary channel and the spring box pit.' },
  channelSwingRun: { value: 0.4, unit: 'ratio', note: 'How far downhill the temporary channel runs while it swings aside around the box site (run per unit of sideways move).' },
  padHollowGrid: { value: 0.25, unit: 'ft', note: 'Grid used to find hollows that the soil banked around the box would shut in.' },
  padHollowReach: { value: 5, unit: 'ft', note: 'How far beyond the banked soil the search for such hollows goes.' },
  padHollowTolerance: { value: 0.004, unit: 'ft', note: 'A hollow shallower than this is not filled.' },
  supplyCoverAllowance: { value: 0.125, unit: 'in', note: 'The supply line is drawn this much deeper than frost depth, so that its straight runs between bends never come above frost depth.' },
  ghostSkinDrawn: { value: 0.25, unit: 'in', note: 'Skin thickness of the ghost outline of the 4 ft minimum box.' },
};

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
 * `overrides.design` (optional, not used by the app's sliders) may carry
 * design-value overrides for entries of spec.dims, in that entry's own unit.
 * The layout then draws with the override while the checks still compare
 * against the manual's number in the spec. It exists so tests and
 * "right and wrong" demos can show a rule failing.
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
      if (a.dimDefs.has(id) && typeof v === 'number' && Number.isFinite(v)) design[id] = v;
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

/** Design values of spec.dims in internal units, with any site.design overrides applied. */
export function designDims(spec, site) {
  const a = readSpec(spec);
  if (!site || !site.design) return a.dims;
  const out = { ...a.dims };
  for (const [id, v] of Object.entries(site.design)) {
    const def = a.dimDefs.get(id);
    if (def) out[id] = toInternal(v, def.unit);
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

/** The spec entry (site or dims) by id, or null. */
export function entryOf(spec, id) {
  const a = readSpec(spec);
  return a.siteDefs.get(id) || a.dimDefs.get(id) || a.drawnDefs.get(id) || null;
}

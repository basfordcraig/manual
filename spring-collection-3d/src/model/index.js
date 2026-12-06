// Spring Collection 3D: pure geometry kernel (no DOM, no WebGL; runs in Node).
// The contract between kernel, viewer and UI. Units: 1 = 1 ft, +Y up,
// +Z downhill, +X to the right looking uphill; the eye is at x = 0, z = 0 and
// the flat spot at the old outlet is level 0.
//
//   resolveSite(spec, overrides)        -> site values (spec units) clamped to their ranges
//   FINAL_STATE                         -> everything built
//   buildLayout(spec, site, state)      -> every derived number + the analytic surfaces
//   buildModel(spec, site, state, opts) -> { layout, bodies, dims, anchors, flows, markers, notes,
//                                            outlines, errors, stats }   (never throws)
//   evaluateChecks(spec, site, layout)  -> [{ id, pass, reasons, values, parts }] for the 15 rules
//   formatFeetInches(ft)                -> "4 ft 6 in"
//
// bodies : { id, partId, material, kind:'slab'|'solid', positions:Float32Array, index:Uint32Array,
//            capPriority, stateFlag, explodeRank, bbox } plus, on some, detail / ghost / grass / dark.
//            Each is a closed manifold wound outward.
// checks : values[name] for every {name} in the spec's texts is ready-to-show text; the measured
//          numbers sit beside them under names ending in Ft (feet) or Ratio. reasons = ids of the
//          failure reasons that apply; messages = [{ id, text, fallback }] the sentence (a template
//          with {names}) for each of them.
// notes  : { id, active, values, level, text, parts, fallback } for spec.advisories, same convention,
//          then the advisories the kernel still carries the sentence for.
// TEXT_FALLBACKS : sentences for failure reasons and advisories the spec does not carry yet. If the
//          spec gains an entry with the same id, the spec wins (same rule as DRAWN_FALLBACKS).
// flows  : groundwater [{ kind, points }], runoff (this state), runoffDitch, runoffNoDitch
//          [{ points, caught, reachesWorks, seed }]; points are xyz triples.
// Every size comes from the spec through spec-access.js (the one place units are converted).

export { resolveSite, readSpec, toInternal, statusOf, entryOf, DRAWN_FALLBACKS } from './spec-access.js';
export { FINAL_STATE, EMPTY_STATE, normalizeState } from './state.js';
export { buildLayout } from './layout.js';
export { buildModel } from './model.js';
export { buildNotes, TEXT_FALLBACKS } from './checks.js';
export { formatFeetInches, formatPercent, dimText } from './format.js';
export { CAP as CAP_PRIORITY, RANK as EXPLODE_RANK } from './bodies.js';

import { evaluateChecks as evalChecks } from './checks.js';
import { buildLayout as layoutOf } from './layout.js';

/** The 15 checks. A layout is built from `site` when none is given. */
export function evaluateChecks(spec, site, layout) {
  return evalChecks(spec, site, layout || layoutOf(spec, site));
}

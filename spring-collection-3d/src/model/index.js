// Spring Collection 3D: pure geometry kernel (no DOM, no WebGL; runs in Node).
// The contract between kernel, viewer and UI. Units: 1 = 1 ft, +Y up,
// +Z downhill, +X to the right looking uphill; the eye is at x = 0, z = 0 and
// the flat spot at the old outlet is level 0.
//
//   resolveSite(spec, overrides)        -> site values (spec units) clamped to their ranges;
//                                          overrides.design = values for the dims that have a slider in
//                                          the data file, clamped to that slider; other ids are ignored
//   FINAL_STATE                         -> everything built
//   buildLayout(spec, site, state)      -> every derived number + the analytic surfaces
//   buildModel(spec, site, state, opts) -> { layout, bodies, dims, asDrawn, anchors, flows, markers,
//                                            notes, outlines, errors, stats }   (never throws)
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
// notes  : { id, active, values, level, text, more, check, showWhen, question, parts, fallback } for
//          spec.advisories, in its order, same convention. Every word comes from the data file.
// dims   : { id, partId, specId, status, a, b, offset, text, measured, bound } plus, on some, caution
//          (the data file's caution text for that size), note and basis (the collector fall: which
//          fall is drawn), from / to, cutShort, measuredTo.
// asDrawn: { [specId]: { specId, basis, value, text, note, values } } for a size the model draws at
//          something other than the data file's number. Today: collectorFall (basis 'tightLayer' when
//          the pipe follows the tight layer, 'least' when it is drawn at the least fall). Show text in
//          place of the number on the card and the dimension line, and note under it.
// markers: { id, partId, kind, point, text }; text comes from spec.markers.
// TEXT_FALLBACKS, DRAWN_FALLBACKS : empty, and kept only so imports do not break. Every sentence and
//          every size comes from spec/model-spec.json; the tests fail if the kernel needs one it lacks.
// flows  : groundwater [{ kind, points }], runoff (this state), runoffDitch, runoffNoDitch
//          [{ points, caught, reachesWorks, seed }]; points are xyz triples.
// Every size comes from the spec through spec-access.js (the one place units are converted).

export { resolveSite, readSpec, toInternal, statusOf, entryOf, DRAWN_FALLBACKS } from './spec-access.js';
export { FINAL_STATE, EMPTY_STATE, normalizeState } from './state.js';
export { buildLayout } from './layout.js';
export { buildModel } from './model.js';
export { buildNotes, TEXT_FALLBACKS } from './checks.js';
export { formatFeetInches, formatPercent, dimText, fillText } from './format.js';
export { CAP as CAP_PRIORITY, RANK as EXPLODE_RANK } from './bodies.js';

import { evaluateChecks as evalChecks } from './checks.js';
import { buildLayout as layoutOf } from './layout.js';

/** The 15 checks. A layout is built from `site` when none is given. */
export function evaluateChecks(spec, site, layout) {
  return evalChecks(spec, site, layout || layoutOf(spec, site));
}

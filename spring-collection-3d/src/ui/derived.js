// The plan for one site: the finished system's layout, its 15 checks and its
// heads-up notes, and the sizes the model works out from the site values.
// Every number here is read from the kernel (buildLayout / evaluateChecks);
// every word about the manual comes from the data file. Pure (no DOM).

import { resolveSite, buildLayout, evaluateChecks, buildNotes, FINAL_STATE, formatFeetInches, formatPercent, fillText } from '../model/index.js';
import { overridesOf, statusOfValue, designDefs, MEASURED_LABEL } from './sites.js';

/** The finished system for a saved site (demo: 'none' | 'ditchWrong' | 'pipeBlocked'). */
export function planFor(spec, siteRecord, demo = 'none') {
  const site = resolveSite(spec, overridesOf(siteRecord));
  const state = demo && demo !== 'none' ? { ...FINAL_STATE, demo } : FINAL_STATE;
  const layout = buildLayout(spec, site, state);
  const checks = evaluateChecks(spec, site, layout);
  const notes = buildNotes(layout);
  return { site, state, layout, checks, notes };
}

/** The sentence(s) to show for one check result, filled with its values. */
export function checkLines(spec, result) {
  const def = (spec.checks || []).find((c) => c.id === result.id) || {};
  if (result.pass) return [fillText(def.pass || '', result.values)];
  const lines = (result.messages || []).map((m) => fillText(m.text, result.values)).filter(Boolean);
  return lines.length ? lines : [fillText(def.fail || '', result.values)];
}

export function noteText(note) {
  return fillText(note.text || '', note.values);
}

function pathLength(points) {
  let l = 0;
  for (let i = 1; i < (points || []).length; i++) l += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
  return l;
}

// Which statuses make a worked-out number least certain, most uncertain first.
const WEAKNESS = ['placeholder', 'craig', 'changed', 'noNumber', 'judgment', 'measured', 'published'];

/**
 * The status of a worked-out number: that of its least certain input.
 * -> { key, label } e.g. { key: 'placeholder', label: 'Worked out. Includes: Placeholder, measure on site' }
 */
export function basisStatus(spec, siteRecord, ids) {
  const defs = new Map([...(spec.site || []), ...(spec.dims || [])].map((d) => [d.id, d]));
  let worst = null;
  for (const id of ids) {
    const def = defs.get(id);
    if (!def) continue;
    const st = statusOfValue(spec, def, siteRecord);
    const rank = WEAKNESS.indexOf(st.key);
    if (!worst || (rank >= 0 && rank < worst.rank)) worst = { rank: rank < 0 ? WEAKNESS.length : rank, key: st.key, short: st.short };
  }
  if (!worst) return { key: 'drawn', label: 'Worked out by the model' };
  const name = worst.key === 'measured' ? MEASURED_LABEL : worst.key === 'changed' ? 'Your setting' : (spec.statuses[worst.key] || {}).label || worst.short;
  return { key: worst.key, label: `Worked out. Least certain input: ${name}` };
}

/** The manual sentence behind a size: 'dimOrSiteId', or 'part:<partId>' for a part's first build step. */
const manualOf = (spec, id) => {
  if (id.startsWith('part:')) {
    const part = (spec.parts || []).find((p) => p.id === id.slice(5));
    const refs = (part && part.manualRefs) || [];
    const ref = refs.find((r) => /^Stage \d/.test(r)) || refs[0];
    return ref ? { ref, quote: '' } : null;
  }
  const def = [...(spec.site || []), ...(spec.dims || [])].find((d) => d.id === id);
  const m = def && def.manual;
  return m && m.quote ? { ref: m.ref || '', quote: m.quote } : null;
};

/**
 * The sizes the model works out for this site.
 * -> [{ id, label, value, detail, basis: [ids], status: { key, label }, rule: { ref, quote } | null }]
 */
export function derivedRows(spec, siteRecord, plan) {
  const L = plan.layout;
  const b = L.box;
  const check = (id) => plan.checks.find((c) => c.id === id) || { values: {} };
  const ff = (v) => (v < 0 ? `minus ${formatFeetInches(-v)}` : formatFeetInches(v));
  const ground = ['hillSlope', 'slopeBelowBench', 'benchLength', 'benchWidth', 'swaleDepth', 'swaleWidth'];
  const bed = ['depthToTightAtEye', 'tightSlope', 'cutLength', 'eyeToWall', 'gravelAroundPipe', 'pipeDiameter', 'collectorFall'];
  const boxSet = ['boxDistance', 'boxFall', 'boxHeight', 'boxTopAboveGround', ...bed, ...ground];
  const rows = [];
  const row = (id, label, value, basis, ruleId, detail = '') => {
    rows.push({ id, label, value, detail, basis, status: basisStatus(spec, siteRecord, basis), rule: ruleId ? manualOf(spec, ruleId) : null });
  };
  const aboveTight = L.gT - L.ground.Tplane(L.zW);
  const c1 = check(1).values;
  const c5 = check(5).values;
  const c8 = check(8).values;
  const c9 = check(9).values;
  const c11 = check(11).values;
  const c12 = check(12).values;
  const c13 = check(13).values;
  row('entryDepth', 'Water enters the cut this far below original ground', c1.depth, ['depthToTightAtEye'], 'minWaterEntryDepth', `Manual minimum ${c1.min}, or rock`);
  row('gravelTop', 'Top of the gravel above the tight layer, at the wall', ff(aboveTight), bed, 'gravelAroundPipe');
  row('wallHeight', 'Wall height: above the tight layer, plus the key', `${ff(aboveTight)} + ${ff(L.D.keyDepth)} = ${ff(aboveTight + L.D.keyDepth)}`, [...bed, 'keyDepth'], 'keyDepth');
  const asDrawn = L.asDrawn && L.asDrawn.collectorFall;
  row('collectorFall', 'Collector pipe fall toward the wall', asDrawn && asDrawn.text ? asDrawn.text : c5.collectorFall, ['collectorFall', 'tightSlope'], 'collectorFall', asDrawn ? asDrawn.note : '');
  row('solidFall', 'Solid pipe fall, wall to box', c5.solidFall, ['boxFall', 'boxDistance'], 'boxFall');
  row('cover', 'Soil cover over the gravel, at its thinnest', c8.cover, ['coverDepth', ...bed, ...ground, 'moundSideSlope'], 'coverMin', `Manual minimum ${c8.min}`);
  row('moundHeight', 'Mounded cover above the old ground, at its highest', ff(L.mound.heightAboveOldGround), ['coverDepth', ...bed, ...ground, 'moundSideSlope'], 'coverMin');
  row('inletBelow', 'Box inlet below the collector pipe', c9.inletBelow, ['boxFall'], 'boxFall');
  row('boxTop', 'Box top above finished ground', c11.have, ['boxTopAboveGround'], 'boxTopAboveGround', `Manual minimum ${c11.min}`);
  row('boxFloor', 'Box floor below finished ground at the box', ff(b.Gpad - b.floor), ['boxHeight', 'boxTopAboveGround'], 'boxHeight');
  row('waterDepth', 'Water depth in the box, floor up to the overflow', ff(b.waterDepth), [...boxSet, 'overflowBelowInlet'], 'overflowBelowInlet');
  row('gallons', 'Water held in the box', `about ${Math.round(b.gallons)} gal`, [...boxSet, 'overflowBelowInlet', 'boxInsideLength', 'boxInsideWidth', 'gallonsPerCubicFoot'], 'gallonsPerCubicFoot');
  row('outletDepth', 'Supply outlet below finished ground', c12.outletDepth, [...boxSet, 'supplyOutletAboveFloor'], 'frostDepth', `Frost depth ${c12.frost}`);
  row('lineDepth', 'Supply line, least depth below finished ground', c12.cover, [...boxSet, 'supplyOutletAboveFloor', 'pipeFallMin', 'frostDepth'], 'frostDepth', `Frost depth ${c12.frost}`);
  const run = ['pipeFallMin', ...boxSet, 'overflowBelowInlet'];
  row('overflowRun', 'Overflow pipe, box to daylight', L.overflow.daylight ? ff(L.overflow.length) : `Does not reach daylight within ${c13.search}`, run, 'part:overflow');
  row('drainRun', 'Drain pipe, box to daylight', L.drain.daylight ? ff(pathLength(L.drain.points)) : `Does not reach daylight within ${c13.search}`, run, 'drainOutfallAboveGround', L.drain.daylight ? `Outfall ${c13.outfall} above ground` : '');
  const c14 = check(14).values;
  row('ditchDistance', 'High point of the ditch above the spring', c14.distance, ['ditchDistance'], 'ditchDistance', `Manual minimum ${c14.min}`);
  row('ditchEndBelow', 'Ditch arms end this far below the spring box', c14.endBelow, ['ditchDepth', ...boxSet], 'part:diversionDitch');
  return rows;
}

/** The few numbers the "Compare sites" view shows for one site. */
export function keyNumbers(plan) {
  const L = plan.layout;
  const c8 = (plan.checks.find((c) => c.id === 8) || { values: {} }).values;
  const failed = plan.checks.filter((c) => !c.pass).map((c) => c.id);
  return {
    cover: c8.cover || '',
    coverMin: c8.min || '',
    mound: formatFeetInches(L.mound.heightAboveOldGround),
    fall: formatFeetInches(L.S.boxFall),
    solidFall: formatPercent(L.solidPipe.grade),
    overflowDaylight: !!L.overflow.daylight,
    passed: plan.checks.length - failed.length,
    total: plan.checks.length,
    failed,
  };
}

/** Lines for "Copy site as text": worked-out sizes, checks and heads-up notes. */
export function planAsLines(spec, siteRecord, plan) {
  const out = ['Sizes the model works out from these values'];
  for (const r of derivedRows(spec, siteRecord, plan)) out.push(`- ${r.label}: ${r.value} (${r.status.label})`);
  const failed = plan.checks.filter((c) => !c.pass);
  out.push('');
  out.push(`Checks: ${plan.checks.length - failed.length} of ${plan.checks.length} pass`);
  for (const c of plan.checks) {
    const def = (spec.checks || []).find((x) => x.id === c.id) || {};
    out.push(`- ${c.pass ? 'Pass' : 'FAIL'} ${c.id}. ${def.title || ''}${c.pass ? '' : `: ${checkLines(spec, c).join(' ')}`}`);
  }
  const notes = plan.notes.filter((n) => n.active && n.text);
  if (notes.length) {
    out.push('');
    out.push('Heads-up');
    for (const n of notes) out.push(`- ${noteText(n)}`);
  }
  return out;
}

export { designDefs };

/**
 * The scope sentence of a check in words only. The data file points to a heads-up note by its
 * id (the note "tightUnderBox"); a reader is pointed to the note itself, never shown the id.
 * -> { text, refs: ids of the notes it points to } or null when the check has no scope.
 */
export function scopeText(spec, def) {
  if (!def || !def.scope) return null;
  const known = new Set((spec.advisories || []).map((a) => a.id));
  const refs = [];
  const text = String(def.scope).replace(/the note "([A-Za-z]\w*)"/g, (all, id) => {
    if (!known.has(id)) return all;
    refs.push(id);
    return 'a separate heads-up, under the checks';
  });
  return { text, refs };
}

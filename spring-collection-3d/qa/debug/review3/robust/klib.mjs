import { readFileSync } from 'node:fs';
import * as K from '../../../../src/model/index.js';
export { K };
export const spec = JSON.parse(readFileSync(new URL('../../../../spec/model-spec.json', import.meta.url)));
export const siteDefs = spec.site;
export const designDefs = spec.dims.filter((d) => d.slider);

export function manifold(b) {
  // same definition as tests/model-mesh.test.js: directed edges by vertex index
  const idx = b.index; const m = new Map(); let bad = 0; let degenerate = 0; let vol = 0; const pos = b.positions;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], c = idx[t+1], d = idx[t+2];
    if (a === c || c === d || a === d) { degenerate++; continue; }
    for (const [p, q] of [[a, c], [c, d], [d, a]]) { const k = p * 4294967296 + q; m.set(k, (m.get(k) || 0) + 1); }
    vol += pos[3*a]*(pos[3*c+1]*pos[3*d+2]-pos[3*c+2]*pos[3*d+1]) + pos[3*a+1]*(pos[3*c+2]*pos[3*d]-pos[3*c]*pos[3*d+2]) + pos[3*a+2]*(pos[3*c]*pos[3*d+1]-pos[3*c+1]*pos[3*d]);
  }
  for (const [k, v] of m) { const p = Math.floor(k / 4294967296), q = k - p * 4294967296; if (v !== 1 || !m.has(q * 4294967296 + p)) bad++; }
  if (!(vol / 6 > 1e-9)) bad += 100000;
  return { bad: bad + degenerate * 1000, degenerate };
}
function finiteDeep(o, path, out, depth = 0) {
  if (depth > 6 || o == null) return;
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(path); return; }
  if (ArrayBuffer.isView(o)) { for (let i = 0; i < o.length; i++) if (!Number.isFinite(o[i])) { out.push(path + '[' + i + ']'); break; } return; }
  if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) finiteDeep(o[i], path + '[' + i + ']', out, depth + 1); return; }
  if (typeof o === 'object') for (const k of Object.keys(o)) { if (typeof o[k] === 'function') continue; finiteDeep(o[k], path + '.' + k, out, depth + 1); }
}
let DEFAULT_IDS = null;
export function run(overrides, state, opts = {}) {
  const r = { overrides, threw: null, errors: [], nan: [], missing: [], empty: [], nonManifold: [], fails: {}, notes: {}, key: {} };
  let m, site;
  const t0 = performance.now();
  try {
    site = K.resolveSite(spec, overrides);
    m = K.buildModel(spec, site, state || K.FINAL_STATE, opts);
  } catch (e) { r.threw = String(e && e.stack || e); return r; }
  r.ms = Math.round(performance.now() - t0);
  r.site = site;
  r.errors = m.errors;
  if (!m.layout) return r;
  for (const b of m.bodies) {
    if (!b.index.length || !b.positions.length) r.empty.push(b.id);
    for (let i = 0; i < b.positions.length; i++) if (!Number.isFinite(b.positions[i])) { r.nan.push('body ' + b.id); break; }
    if (opts.manifold !== false) { const mf = manifold(b); if (mf.bad) r.nonManifold.push(b.id + ':' + mf.bad); }
    const bb = b.bbox; if (bb.max[1] - bb.min[1] > 200 || bb.max[1] > 120 || bb.min[1] < -120) r.nan.push('bbox ' + b.id + JSON.stringify(bb));
  }
  finiteDeep(m.dims, 'dims', r.nan); finiteDeep(m.anchors, 'anchors', r.nan); finiteDeep(m.markers, 'markers', r.nan);
  finiteDeep(m.flows, 'flows', r.nan); finiteDeep(m.outlines, 'outlines', r.nan);
  for (const k of ['zOut','zBenchEnd','zW','zWd','zCap','zBox0','zBox1','invW','gT','Ecrest','sC','O00','T0']) if (!Number.isFinite(m.layout[k])) r.nan.push('layout.' + k);
  finiteDeep(m.layout.box, 'box', r.nan); finiteDeep(m.layout.overflow, 'overflow', r.nan); finiteDeep(m.layout.drain, 'drain', r.nan); finiteDeep(m.layout.supplyLine, 'supplyLine', r.nan);
  finiteDeep(m.layout.wall, 'wall', r.nan); finiteDeep(m.layout.mound, 'mound', r.nan);
  r.bodyIds = m.bodies.map((b) => b.id);
  r.tris = m.stats.triangles;
  let checks;
  try { checks = K.evaluateChecks(spec, site, m.layout); } catch (e) { r.threw = 'checks: ' + String(e && e.stack || e); return r; }
  for (const c of checks) { if (!c.pass) r.fails[c.id] = c.reasons; if (c.messages.some((x) => x.fallback || !x.text)) r.errors.push('check ' + c.id + ' reason without text'); }
  r.checkValues = Object.fromEntries(checks.map((c) => [c.id, c.values]));
  for (const n of m.notes) if (n.active) r.notes[n.id] = Object.fromEntries(Object.entries(n.values).filter(([k]) => /Ft$|gallons$/.test(k)).map(([k, v]) => [k, +(+v).toFixed(2)]));
  const L = m.layout; const b = L.box;
  r.key = {
    zW: L.zW, zOut: L.zOut, zBox0: L.zBox0, gT: +L.gT.toFixed(2), invW: +L.invW.toFixed(2), Ecrest: +L.Ecrest.toFixed(2),
    rim: +b.rim.toFixed(2), floor: +b.floor.toFixed(2), inlet: +b.inletInvert.toFixed(2), Gpad: +b.Gpad.toFixed(2), water: +b.waterDepth.toFixed(2),
    wingZ: L.wall.wingEnds.map((p) => +p[1].toFixed(2)), mound: +L.mound.heightAboveOldGround.toFixed(2),
    ovLen: +(+L.overflow.length).toFixed(1), ovDay: L.overflow.daylight, drDay: L.drain.daylight,
    supplyCover: +L.supplyLine.minCover.toFixed(2),
    dims: m.dims.length, flowsG: m.flows.groundwater.length, flowsR: m.flows.runoff.length,
  };
  r.model = opts.keepModel ? m : undefined;
  return r;
}
export function summary(r) {
  const f = Object.entries(r.fails).map(([k, v]) => k + '(' + v.join(',') + ')').join(' ');
  return `${JSON.stringify(r.overrides)} | ${r.threw ? 'THREW ' + r.threw.slice(0, 300) : ''} ${r.errors.length ? 'ERRORS ' + JSON.stringify(r.errors) : ''} ${r.nan.length ? 'NAN ' + JSON.stringify(r.nan.slice(0, 5)) : ''} ${r.empty.length ? 'EMPTY ' + r.empty : ''} ${r.nonManifold.length ? 'NONMANIFOLD ' + r.nonManifold : ''} | fails: ${f || 'none'} | notes: ${JSON.stringify(r.notes)}`;
}

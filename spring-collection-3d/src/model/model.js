// buildModel: layout + plan mesh + slab bodies + crisp solids + annotations.
// Deterministic. Never throws: problems are collected in model.errors and the
// rest of the model is still returned.

import { buildLayout } from './layout.js';
import { buildPlanMesh } from './planmesh.js';
import { buildSlab, SLAB_TOL } from './slabs.js';
import { buildSolidBodies, CAP, RANK } from './bodies.js';
import { groundwaterFlows } from './flows.js';
import { buildAnchors, buildDims, buildMarkers, buildOutlines } from './dims.js';
import { buildNotes } from './checks.js';

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

function finish(body) {
  const pos = body.positions;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let ok = true;
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = pos[i + k];
      if (!Number.isFinite(v)) ok = false;
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  body.bbox = { min, max };
  return ok;
}

/**
 * @param {object} spec  spec/model-spec.json
 * @param {object} site  site values (spec units); see resolveSite
 * @param {object} state build state; none = everything built
 * @param {object} [opts] { quality: 1, flows: true, runoff: true }
 *                 (and, in tests only, builtWrong: see buildLayout)
 */
export function buildModel(spec, site, state, opts = {}) {
  const t0 = now();
  const errors = [];
  const guard = (label, fn, fallback) => {
    try {
      return fn();
    } catch (e) {
      errors.push(`${label}: ${e && e.message ? e.message : e}`);
      return fallback;
    }
  };
  let layout;
  try {
    layout = buildLayout(spec, site, state, opts);
  } catch (e) {
    // only a broken spec file gets here: hand back an empty model, not an exception
    return {
      layout: null,
      bodies: [],
      dims: [],
      asDrawn: {},
      anchors: {},
      flows: { groundwater: [], runoff: [], runoffDitch: [], runoffNoDitch: [] },
      markers: [],
      notes: [],
      outlines: {},
      groundSkin: null,
      errors: [`layout: ${e && e.message ? e.message : e}`],
      stats: { triangles: 0, bodies: 0, ms: now() - t0, plan: null },
    };
  }
  const st = layout.state;
  const bodies = [];
  const pushBody = (b) => {
    if (!b) return;
    if (finish(b)) bodies.push(b);
    else errors.push(`body ${b.id}: not finite`);
  };

  // ------------------------------------------------ heightfield slab bodies
  let groundSkin = null;
  const hasWallTop = !!st.wall;
  guard('slabs', () => {
    const mesh = buildPlanMesh(layout, opts);
    const n = mesh.n;
    const names = ['base', 'tTop', 'nLo', 'nHi', 'gLo', 'gHi', 'wLo', 'wHi', 'm1Lo', 'm1Hi', 'cLo', 'cHi', 'flLo', 'flHi', 'm2Lo', 'm2Hi', 'ftLo', 'ftHi', 'pLo', 'pHi', 'bLo', 'bHi'];
    const arr = {};
    for (const k of names) arr[k] = new Float64Array(n);
    const s = {};
    for (let i = 0; i < n; i++) {
      layout.stackAt(mesh.px[i], mesh.pz[i], s);
      for (let k = 0; k < names.length; k++) arr[names[k]][i] = s[names[k]];
    }
    const slab = (id, partId, material, lo, hi, capPriority, stateFlag, explodeRank, extra = {}) => {
      const m = buildSlab(mesh, arr[lo], arr[hi]);
      if (!m) return;
      pushBody({ id, partId, material, kind: 'slab', positions: m.positions, index: m.index, capPriority, stateFlag, explodeRank, ...extra });
    };
    slab('tight', 'tightLayer', 'tight', 'base', 'tTop', CAP.tight, null, RANK.tight);
    slab('native', 'nativeSoil', 'native', 'nLo', 'nHi', CAP.native, null, RANK.native);
    if (st.gravel) slab('gravel', 'gravelBed', 'gravel', 'gLo', 'gHi', CAP.gravel, 'gravel', RANK.gravel);
    if (st.wall && (st.demo === 'pipeBlocked' || st.pipeOpen === false)) {
      // The water stands in the gravel: this body takes up the same space as the
      // gravel (overlay: true, within: 'gravel'). Draw it see-through over the
      // gravel, and its cut face over the gravel's without hiding it.
      slab('waterBackedUp', 'groundwater', 'water', 'wLo', 'wHi', CAP.gravel + 0.5, 'wall', RANK.gravel, { detail: 'backedUp', overlay: true, within: 'gravel' });
    }
    if (st.membrane1) slab('membrane1', 'membrane', 'membrane', 'm1Lo', 'm1Hi', CAP.membrane, 'membrane1', RANK.membrane1);
    if (st.clayCap) slab('clayCap', 'clayCap', 'clay', 'cLo', 'cHi', CAP.clay, 'clayCap', RANK.clay);
    if (st.fillLower) slab('fillLower', 'soilCover', 'fill', 'flLo', 'flHi', CAP.fill, 'fillLower', RANK.fillLower);
    if (st.membrane2) slab('membrane2', 'secondMembrane', 'membrane', 'm2Lo', 'm2Hi', CAP.membrane, 'membrane2', RANK.membrane2);
    if (st.fillTop) slab('fillTop', 'soilCover', 'topsoil', 'ftLo', 'ftHi', CAP.fill, 'fillTop', RANK.fillTop, { grass: true });
    if (st.pad && st.box) slab('boxPad', 'springBox', 'fill', 'pLo', 'pHi', CAP.fill, 'pad', RANK.site, { detail: 'pad', grass: true });
    if (st.ditch) slab('berm', 'diversionDitch', 'berm', 'bLo', 'bHi', CAP.fill, 'ditch', RANK.site, { detail: 'berm' });
    layout.planStats = { vertices: n, triangles: mesh.tris.length / 3, spacing: mesh.zones.h, conformPoints: mesh.conformPoints, conformMoved: mesh.conformMoved };

    // One skin over the whole ground, so the viewer can draw the surface as one
    // sheet (grass, bare soil) whatever bodies it is made of. Per triangle:
    // which body is on top there, and whether the ground there was never dug or
    // covered. The triangles inside the spring box outline are left out.
    const order = [
      ['tight', null, null, true],
      ['native', 'nLo', 'nHi', true],
      ['gravel', 'gLo', 'gHi', st.gravel],
      ['membrane1', 'm1Lo', 'm1Hi', st.membrane1],
      ['clayCap', 'cLo', 'cHi', st.clayCap],
      ['fillLower', 'flLo', 'flHi', st.fillLower],
      ['membrane2', 'm2Lo', 'm2Hi', st.membrane2],
      ['fillTop', 'ftLo', 'ftHi', st.fillTop],
      ['boxPad', 'pLo', 'pHi', st.pad && st.box],
      ['berm', 'bLo', 'bHi', st.ditch],
    ];
    const code = new Uint8Array(n);
    const dug = new Uint8Array(n);
    const pit = new Uint8Array(n);
    const pos = new Float32Array(n * 3);
    const b = layout.box;
    for (let i = 0; i < n; i++) {
      layout.stackAt(mesh.px[i], mesh.pz[i], s);
      let c = 0;
      for (let k = 1; k < order.length; k++) if (order[k][3] && s[order[k][2]] - s[order[k][1]] > SLAB_TOL) c = k;
      code[i] = c;
      dug[i] = s.nat < s.o - 1e-6 || (hasWallTop && s.gLo > s.nat + 1e-6) ? 1 : 0;
      pit[i] = st.box && mesh.px[i] > b.x0 && mesh.px[i] < b.x1 && mesh.pz[i] > b.z0 && mesh.pz[i] < b.z1 ? 1 : 0;
      pos[3 * i] = mesh.px[i];
      pos[3 * i + 1] = s.top;
      pos[3 * i + 2] = mesh.pz[i];
    }
    const idx = [];
    const top = [];
    const undisturbed = [];
    const T = mesh.tris;
    for (let t = 0; t < T.length; t += 3) {
      const a0 = T[t];
      const a1 = T[t + 1];
      const a2 = T[t + 2];
      if (pit[a0] || pit[a1] || pit[a2]) continue;
      if (mesh.flip) idx.push(a0, a2, a1);
      else idx.push(a0, a1, a2);
      const c = Math.max(code[a0], code[a1], code[a2]);
      top.push(c);
      undisturbed.push(c <= 1 && !dug[a0] && !dug[a1] && !dug[a2] ? 1 : 0);
    }
    groundSkin = { positions: pos, index: Uint32Array.from(idx), top: Uint8Array.from(top), undisturbed: Uint8Array.from(undisturbed), bodies: order.map((o) => o[0]) };
  });

  // ------------------------------------------------------------ crisp solids
  guard('solids', () => {
    for (const b of buildSolidBodies(layout)) {
      const { mesh, ...rest } = b;
      pushBody({ ...rest, positions: Float32Array.from(mesh.positions), index: Uint32Array.from(mesh.index) });
    }
  });

  // ------------------------------------------------------------ annotations
  const dims = guard('dims', () => buildDims(layout), []);
  const anchors = guard('anchors', () => buildAnchors(layout, bodies), {});
  const markers = guard('markers', () => buildMarkers(layout), []);
  const outlines = guard('outlines', () => buildOutlines(layout), {});
  const notes = guard('notes', () => buildNotes(layout), []);
  const flows = { groundwater: [], runoff: [], runoffDitch: [], runoffNoDitch: [] };
  if (opts.flows !== false) {
    flows.groundwater = guard('groundwater', () => groundwaterFlows(layout), []);
    if (opts.runoff !== false) {
      guard('runoff', () => {
        const r = layout.runoff();
        // runoff for this state: caught by the ditch once the ditch is dug
        flows.runoff = st.ditch ? r.withDitch : r.noDitch;
        flows.runoffDitch = r.withDitch;
        flows.runoffNoDitch = r.noDitch;
      });
    }
  }
  let triangles = 0;
  for (const b of bodies) triangles += b.index.length / 3;
  return {
    layout,
    bodies,
    dims,
    asDrawn: layout.asDrawn, // sizes drawn at something other than the data file's number (the collector fall)
    anchors,
    flows,
    markers,
    notes,
    outlines,
    groundSkin,
    errors,
    stats: { triangles, bodies: bodies.length, ms: now() - t0, plan: layout.planStats || null },
  };
}

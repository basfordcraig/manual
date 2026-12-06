// Kernel meshes: every body is a closed, outward-wound manifold with positive
// volume and no NaN, in every build state and across the slider ranges.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { buildModel, buildLayout, evaluateChecks, resolveSite, FINAL_STATE, EMPTY_STATE } from '../src/model/index.js';
import { buildPlanMesh } from '../src/model/planmesh.js';
import { SLAB_TOL } from '../src/model/slabs.js';

const spec = JSON.parse(fs.readFileSync(new URL('../spec/model-spec.json', import.meta.url), 'utf8'));
const site = resolveSite(spec, {});

/** Directed-edge test: closed (every edge has its opposite), consistent winding (no directed edge twice). */
function inspect(body) {
  const pos = body.positions;
  const idx = body.index;
  const edges = new Map();
  let degenerate = 0;
  let vol = 0;
  let nan = 0;
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) nan++;
  for (let i = 0; i < idx.length; i++) if (!(idx[i] < pos.length / 3)) nan++;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    if (a === b || b === c || a === c) {
      degenerate++;
      continue;
    }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = u * 4294967296 + v;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
    vol += pos[3 * a] * (pos[3 * b + 1] * pos[3 * c + 2] - pos[3 * b + 2] * pos[3 * c + 1]) + pos[3 * a + 1] * (pos[3 * b + 2] * pos[3 * c] - pos[3 * b] * pos[3 * c + 2]) + pos[3 * a + 2] * (pos[3 * b] * pos[3 * c + 1] - pos[3 * b + 1] * pos[3 * c]);
  }
  let repeated = 0;
  let open = 0;
  for (const [k, n] of edges) {
    if (n !== 1) repeated++;
    const u = Math.floor(k / 4294967296);
    const v = k - u * 4294967296;
    if (!edges.has(v * 4294967296 + u)) open++;
  }
  return { degenerate, repeated, open, nan, volume: vol / 6, triangles: idx.length / 3 };
}

function problems(model) {
  const out = [...model.errors.map((e) => `error: ${e}`)];
  for (const b of model.bodies) {
    const r = inspect(b);
    if (r.degenerate || r.repeated || r.open || r.nan || !(r.volume > 1e-9)) out.push(`${b.id} ${JSON.stringify(r)}`);
  }
  // the gravel is level with the top of the wall: no part of it stands higher, up the bank
  const gravel = model.bodies.find((b) => b.id === 'gravel');
  const wall = model.bodies.find((b) => b.id === 'wall');
  if (gravel && wall && gravel.bbox.max[1] > wall.bbox.max[1] + 1e-5) out.push(`gravel stands ${(gravel.bbox.max[1] - wall.bbox.max[1]).toFixed(4)} ft above the wall top`);
  const water = model.bodies.find((b) => b.id === 'waterBackedUp');
  if (water && wall && water.bbox.max[1] > wall.bbox.max[1] + 1e-5) out.push('backed-up water stands above the wall top');
  const finite = (arr) => arr.every(Number.isFinite);
  for (const d of model.dims) if (!finite([...d.a, ...d.b, ...d.offset])) out.push(`dim ${d.id} not finite`);
  for (const m of model.markers) if (!finite(m.point)) out.push(`marker ${m.id} not finite`);
  for (const [id, a] of Object.entries(model.anchors)) if (!finite([...a.point, ...a.bbox.min, ...a.bbox.max])) out.push(`anchor ${id} not finite`);
  for (const f of [...model.flows.groundwater, ...model.flows.runoff, ...model.flows.runoffNoDitch]) if (!finite(Array.from(f.points))) out.push('flow not finite');
  return out;
}

// every distinct build state: the spec's steps, plus our own progression
const states = new Map();
const addState = (name, st) => {
  const key = JSON.stringify(st);
  if (!states.has(key)) states.set(key, [name, st]);
};
addState('final', FINAL_STATE);
addState('empty', EMPTY_STATE);
for (const s of spec.steps || []) addState(`step ${s.id}`, s.state);
{
  // our own progression, so the test does not depend on the steps being written
  const order = ['ditchMarked', 'ditch', 'keyTrench', 'wall', 'solidPipe', 'collector', 'gravel', 'membrane1', 'clayCap', 'fillLower', 'membrane2', 'fillTop', 'box', 'inlet', 'overflow', 'supply', 'drain', 'vent', 'lid', 'pad', 'supplyLine', 'keepClear'];
  let st = { ...EMPTY_STATE };
  for (const flag of order) {
    st = { ...st, [flag]: true };
    if (flag === 'ditch') {
      for (const cutProgress of [0, 0.4, 1]) addState(`own cut ${cutProgress} channel A`, { ...st, channel: 'A', cutProgress });
      st = { ...st, channel: 'A', cutProgress: 1 };
    }
    if (flag === 'solidPipe') st = { ...st, channel: 'B' };
    if (flag === 'overflow') st = { ...st, channel: 'none' };
    addState(`own +${flag}`, st);
  }
  for (const channel of ['A', 'B']) for (const cutProgress of [0, 0.4, 1]) addState(`final channel ${channel} cut ${cutProgress}`, { ...FINAL_STATE, channel, cutProgress });
  for (const channel of ['A', 'B']) for (const cutProgress of [0, 0.4, 1]) addState(`open cut channel ${channel} cut ${cutProgress}`, { ...EMPTY_STATE, ditchMarked: true, ditch: true, channel, cutProgress });
  addState('demo pipeBlocked', { ...FINAL_STATE, demo: 'pipeBlocked' });
  addState('demo ditchWrong', { ...FINAL_STATE, demo: 'ditchWrong' });
  addState('pipe closed', { ...FINAL_STATE, pipeOpen: false });
}

describe('default final model', () => {
  const model = buildModel(spec, site, FINAL_STATE);
  it('every body is a closed manifold, wound outward, with positive volume and no NaN', () => {
    expect(problems(model)).toEqual([]);
  });
  it('body boxes match their vertices', () => {
    for (const b of model.bodies) {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < b.positions.length; i += 3) for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], b.positions[i + k]);
        max[k] = Math.max(max[k], b.positions[i + k]);
      }
      expect(b.bbox.min).toEqual(min);
      expect(b.bbox.max).toEqual(max);
    }
  });
  it('no layer has its top below its bottom, anywhere along the works', () => {
    const L = model.layout;
    const st = {};
    const pairs = [['base', 'tTop'], ['nLo', 'nHi'], ['gLo', 'gHi'], ['m1Lo', 'm1Hi'], ['cLo', 'cHi'], ['flLo', 'flHi'], ['m2Lo', 'm2Hi'], ['ftLo', 'ftHi'], ['pLo', 'pHi'], ['bLo', 'bHi']];
    for (let z = -20; z <= 40; z += 0.85) {
      for (const x of [0.3, 2.1, 4.4, 7.7]) {
        L.stackAt(x, z, st);
        for (const [lo, hi] of pairs) {
          expect(Number.isFinite(st[lo]) && Number.isFinite(st[hi]), `${lo}/${hi} at ${x},${z}`).toBe(true);
          expect(st[hi], `${hi} at ${x},${z}`).toBeGreaterThanOrEqual(st[lo] - 1e-9);
        }
        expect(Number.isFinite(st.top)).toBe(true);
      }
    }
  });
});

/**
 * How far the drawn outline of a layer misses its real edge, in plan. A plan
 * edge that runs from "layer" to "no layer" is drawn with the layer thinning to
 * nothing at the far end; the real edge is found along it. Edges across an
 * upright face (the layer starts at full thickness) are left out: they are the
 * diagonals of the face itself.
 */
function outlineMiss(L, mesh, lo, hi) {
  const st = {};
  const th = new Float64Array(mesh.n);
  for (let v = 0; v < mesh.n; v++) {
    L.stackAt(mesh.px[v], mesh.pz[v], st);
    th[v] = st[hi] - st[lo];
  }
  const at = (f, t, u) => {
    L.stackAt(mesh.px[f] + (mesh.px[t] - mesh.px[f]) * u, mesh.pz[f] + (mesh.pz[t] - mesh.pz[f]) * u, st);
    return st[hi] - st[lo];
  };
  let worst = 0;
  let atBox = 0;
  let edges = 0;
  for (let e = 0; e < mesh.tris.length; e++) {
    const o = mesh.halfedges[e];
    if (o !== -1 && o < e) continue;
    const a = mesh.tris[e];
    const b = mesh.tris[e % 3 === 2 ? e - 2 : e + 1];
    if (th[a] > SLAB_TOL === th[b] > SLAB_TOL) continue;
    const [f, t] = th[a] > SLAB_TOL ? [b, a] : [a, b];
    if (th[t] < 0.05) continue; // a hair of the layer: nothing to see
    const len = Math.hypot(mesh.px[a] - mesh.px[b], mesh.pz[a] - mesh.pz[b]);
    let u0 = 0;
    let u1 = 1;
    for (let k = 0; k < 14; k++) {
      const um = 0.5 * (u0 + u1);
      if (at(f, t, um) > SLAB_TOL) u1 = um;
      else u0 = um;
    }
    if (at(f, t, Math.min(1, u1 + 0.02 / len)) > 0.03) continue; // an upright face
    edges++;
    // Right against the spring box the mesh keeps new points clear of the rows
    // that make the upright box wall: counted on its own.
    const x = mesh.px[f] + (mesh.px[t] - mesh.px[f]) * u0;
    const z = mesh.pz[f] + (mesh.pz[t] - mesh.pz[f]) * u0;
    const bx = L.box;
    const dBox = Math.hypot(Math.max(bx.x0 - x, 0, x - bx.x1), Math.max(bx.z0 - z, 0, z - bx.z1));
    if (L.state.box && dBox < 0.25) atBox = Math.max(atBox, u0 * len);
    else worst = Math.max(worst, u0 * len);
  }
  return { worst, atBox, edges };
}

describe('the plan mesh follows the edge of each layer', () => {
  // the layers that thin out to nothing at their edge (the others end at an upright face)
  const soft = [['fillLower', 'flLo', 'flHi'], ['fillTop', 'ftLo', 'ftHi']];
  const cases = [
    ['final', FINAL_STATE],
    ['final with the temporary channel open', { ...FINAL_STATE, channel: 'B', cutProgress: 1 }],
  ];
  for (const [name, st] of cases) {
    it(`${name}: the outline of the fill is within 0.1 ft of where the fill really ends`, () => {
      const L = buildLayout(spec, site, st);
      const mesh = buildPlanMesh(L, {});
      const plain = buildPlanMesh(L, { conform: false });
      expect(mesh.conformPoints).toBeGreaterThan(0);
      for (const [id, lo, hi] of soft) {
        const r = outlineMiss(L, mesh, lo, hi);
        expect(r.edges, id).toBeGreaterThan(50);
        expect(r.worst, id).toBeLessThan(0.1);
        expect(r.atBox, id).toBeLessThan(0.25);
      }
      // the measure has teeth: without that pass the same outlines are off by whole triangles
      expect(outlineMiss(L, plain, 'flLo', 'flHi').worst).toBeGreaterThan(0.5);
      expect(outlineMiss(L, plain, 'ftLo', 'ftHi').worst).toBeGreaterThan(0.5);
    });
  }
  it('across 12 random sites the fill outline stays within 0.15 ft', () => {
    let seed = 99;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let worst = 0;
    for (let i = 0; i < 12; i++) {
      const o = {};
      for (const d of spec.site) if (typeof d.min === 'number' && typeof d.max === 'number') o[d.id] = d.min + (d.max - d.min) * rnd();
      const L = buildLayout(spec, resolveSite(spec, o), FINAL_STATE);
      const mesh = buildPlanMesh(L, {});
      for (const [, lo, hi] of soft) {
        const r = outlineMiss(L, mesh, lo, hi);
        worst = Math.max(worst, r.worst);
        expect(r.atBox).toBeLessThan(0.25);
      }
    }
    console.log(`fill outline, 12 random sites: worst miss ${worst.toFixed(3)} ft`);
    expect(worst).toBeLessThan(0.15);
  }, 60000);
});

describe('gravel and clay close at their own top level', () => {
  it('no part of the gravel or the clay cap stands up the bank above its own top', () => {
    const model = buildModel(spec, site, FINAL_STATE, { flows: false });
    const L = model.layout;
    const st = {};
    const gT = L.stackAt(0, 2, st).gHi; // top of the gravel, mid bed
    let crown = -Infinity; // highest point of the clay cap: on the centre line
    let onBank = 0;
    for (let z = -8; z <= 10; z += 0.01) {
      L.stackAt(0, z, st);
      if (st.cHi - st.cLo > 1e-9) crown = Math.max(crown, st.cHi);
    }
    for (let z = -8; z <= 10; z += 0.07) {
      for (const x of [0, 0.9, 2.2, 3.6, 4.7, 6.1]) {
        L.stackAt(x, z, st);
        expect(st.gHi, `gravel top at ${x},${z}`).toBeLessThanOrEqual(gT + 1e-9);
        expect(st.cHi, `clay top at ${x},${z}`).toBeLessThanOrEqual(crown + 1e-9);
        // the membrane lies on the gravel (it is tucked on into the bank past the gravel: that is meant)
        if (st.m1Hi - st.m1Lo > 1e-9) expect(st.gHi, `gravel in the membrane at ${x},${z}`).toBeLessThanOrEqual(st.m1Lo + 1e-9);
        if (st.nHi > gT + 0.2) onBank++;
      }
    }
    expect(onBank).toBeGreaterThan(20); // the sweep did reach up the bank
    const body = (id) => model.bodies.find((b) => b.id === id);
    expect(body('gravel').bbox.max[1]).toBeLessThanOrEqual(gT + 1e-5);
    expect(body('clayCap').bbox.max[1]).toBeLessThanOrEqual(crown + 1e-4);
  });
});

describe('every build state', () => {
  it(`has at least 30 distinct states to try (${states.size})`, () => {
    expect(states.size).toBeGreaterThanOrEqual(30);
  });
  for (const [name, st] of states.values()) {
    it(`${name}: closed bodies, no NaN, same twice`, () => {
      const a = buildModel(spec, site, st);
      expect(problems(a)).toEqual([]);
      const b = buildModel(spec, site, st);
      expect(b.bodies.length).toBe(a.bodies.length);
      for (let i = 0; i < a.bodies.length; i++) {
        expect(b.bodies[i].id).toBe(a.bodies[i].id);
        expect(Buffer.from(a.bodies[i].positions.buffer).equals(Buffer.from(b.bodies[i].positions.buffer)), a.bodies[i].id).toBe(true);
      }
    });
  }
});

describe('across the slider ranges', () => {
  it('200 random in-range site combinations: no throw, no NaN, all bodies closed', () => {
    let seed = 20261206;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const list = [...states.values()];
    const bad = [];
    let worst = 0;
    for (let i = 0; i < 200; i++) {
      const o = {};
      for (const d of spec.site) {
        if (typeof d.min === 'number' && typeof d.max === 'number') {
          const r = rnd();
          o[d.id] = r < 0.12 ? d.min : r > 0.88 ? d.max : d.min + (d.max - d.min) * rnd();
        } else if (typeof d.value === 'boolean') o[d.id] = rnd() < 0.3;
      }
      const [name, st] = i % 2 === 0 ? ['final', FINAL_STATE] : list[Math.floor(rnd() * list.length)];
      let model;
      try {
        const s = resolveSite(spec, o);
        model = buildModel(spec, s, st);
        const checks = evaluateChecks(spec, s, model.layout);
        if (checks.length !== 15) bad.push(`#${i}: ${checks.length} checks`);
        for (const c of checks) for (const [k, v] of Object.entries(c.values)) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`#${i} check ${c.id} value ${k} = ${v}`);
      } catch (e) {
        bad.push(`#${i} ${name} ${JSON.stringify(o)} THROWS ${e.message}`);
        continue;
      }
      worst = Math.max(worst, model.stats.triangles);
      const p = problems(model);
      if (p.length) bad.push(`#${i} ${name} ${JSON.stringify(o)}: ${p.slice(0, 3).join('; ')}`);
    }
    console.log(`random sweep: 200 site combinations, most triangles ${worst}`);
    expect(bad).toEqual([]);
  }, 180000);

  it('each slider at each end of its range, one at a time', () => {
    const bad = [];
    for (const d of spec.site) {
      if (typeof d.min !== 'number') continue;
      for (const v of [d.min, d.max]) {
        const model = buildModel(spec, resolveSite(spec, { [d.id]: v }), FINAL_STATE);
        const p = problems(model);
        if (p.length) bad.push(`${d.id}=${v}: ${p.slice(0, 3).join('; ')}`);
      }
    }
    expect(bad).toEqual([]);
  }, 60000);
});

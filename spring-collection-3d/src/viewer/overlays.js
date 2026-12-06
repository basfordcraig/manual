// Everything drawn over the model: dimension lines, water and runoff flow,
// the frost surface, the scale helpers (person, shovel, 1 ft grid), the
// keep-clear ring, marker leaders, the marked ditch line, pull-apart guides and
// the outlines of highlighted parts. Sizes come from the model and the spec.

import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { paintTile } from './patterns.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Fat (pixel-width) line segments. `seg` = xyz pairs. */
export function fatLines(seg, o = {}) {
  const g = new LineSegmentsGeometry();
  g.setPositions(seg.length ? seg : [0, 0, 0, 0, 0, 0]);
  const m = new LineMaterial({
    color: o.color ?? 0x000000,
    linewidth: o.width ?? 2,
    transparent: true,
    opacity: o.opacity ?? 1,
    depthTest: o.depthTest ?? true,
    depthWrite: false,
    dashed: !!o.dashed,
    dashSize: o.dashSize ?? 1,
    gapSize: o.gapSize ?? 1,
  });
  if (o.depthFunc !== undefined) m.depthFunc = o.depthFunc;
  const l = new LineSegments2(g, m);
  if (o.dashed) l.computeLineDistances();
  l.frustumCulled = false;
  l.renderOrder = o.renderOrder ?? 0;
  l.visible = seg.length > 0;
  return l;
}

/** xyz polyline (Float32Array or array of [x,y,z]) -> segment pairs appended to `out`. */
function pushPolyline(out, pts, dy = 0) {
  const flat = pts.length && typeof pts[0] === 'number';
  const n = flat ? pts.length / 3 : pts.length;
  const get = (i, k) => (flat ? pts[3 * i + k] : pts[i][k]);
  for (let i = 0; i + 1 < n; i++) {
    out.push(get(i, 0), get(i, 1) + dy, get(i, 2), get(i + 1, 0), get(i + 1, 1) + dy, get(i + 1, 2));
  }
}

function disposeObject(obj) {
  if (!obj) return;
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (m.map && m.userData && m.userData.ownMap) m.map.dispose();
        m.dispose();
      }
    }
  });
  if (obj.parent) obj.parent.remove(obj);
}

// ------------------------------------------------------------------ flows
const _q = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);
const _t = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/**
 * A set of flow paths: a thin line with arrowheads that travel along it.
 * Drawn twice: full strength where it is in view, fainter where something hides it.
 */
function buildFlowSet(paths, o) {
  const group = new THREE.Group();
  const seg = [];
  const tracks = [];
  const owner = new Map();
  let capacity = 0;
  paths.forEach((pts, ti) => {
    const n = pts.length / 3;
    if (n < 2) return;
    pushPolyline(seg, pts);
    const cum = new Float32Array(n);
    const mask = new Uint8Array(n);
    for (let i = 1; i < n; i++) {
      cum[i] = cum[i - 1] + Math.hypot(pts[3 * i] - pts[3 * i - 3], pts[3 * i + 1] - pts[3 * i - 2], pts[3 * i + 2] - pts[3 * i - 1]);
      mask[i - 1] = 1;
      if (o.dedupe) {
        // where paths run together (in the ditch), only the first one carries arrows
        const key = `${Math.round((pts[3 * i] + pts[3 * i - 3]) / 3)},${Math.round((pts[3 * i + 2] + pts[3 * i - 1]) / 3)}`;
        const who = owner.get(key);
        if (who === undefined) owner.set(key, ti);
        else if (who !== ti) mask[i - 1] = 0;
      }
    }
    const len = cum[n - 1];
    if (!(len > 0.05)) return;
    tracks.push({ pts, cum, mask, len, n, phase: ((ti * 0.6180339) % 1) * o.spacing });
    capacity += Math.ceil(len / o.spacing) + 1;
  });
  const lineA = fatLines(seg, { color: o.color, width: o.width, opacity: 0.9, renderOrder: 600 });
  const lineB = fatLines(seg, { color: o.color, width: o.width, opacity: 0.3, depthFunc: THREE.GreaterDepth, renderOrder: 599 });
  group.add(lineB, lineA);
  const cone = new THREE.ConeGeometry(0.32, 1, 10, 1);
  const matA = new THREE.MeshBasicMaterial({ color: o.color });
  const matB = new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.3, depthFunc: THREE.GreaterDepth, depthWrite: false });
  capacity = Math.max(1, capacity);
  const arrowsA = new THREE.InstancedMesh(cone, matA, capacity);
  const arrowsB = new THREE.InstancedMesh(cone, matB, capacity);
  arrowsB.instanceMatrix = arrowsA.instanceMatrix;
  arrowsA.frustumCulled = arrowsB.frustumCulled = false;
  arrowsA.renderOrder = 601;
  arrowsB.renderOrder = 598;
  group.add(arrowsB, arrowsA);
  const set = {
    group,
    tracks,
    time: 0,
    materials: [lineA.material, lineB.material, matA, matB],
    /** The fainter copy that shows through whatever hides the flow: wanted for flow under the ground when the soil is see-through. */
    showHidden(on) {
      lineB.visible = !!on;
      arrowsB.visible = !!on;
    },
    setColor(c) {
      for (const m of set.materials) m.color.set(c);
    },
    /** Move the arrowheads. `size` = arrow length in feet. */
    place(size) {
      let k = 0;
      const head = size;
      for (const tr of tracks) {
        const s0 = (set.time * o.speed + tr.phase) % o.spacing;
        let i = 1;
        for (let s = s0; s < tr.len && k < capacity; s += o.spacing) {
          while (i < tr.n - 1 && tr.cum[i] < s) i++;
          if (!tr.mask[i - 1]) continue;
          const a = 3 * (i - 1);
          const b = 3 * i;
          const span = tr.cum[i] - tr.cum[i - 1] || 1;
          const u = clamp((s - tr.cum[i - 1]) / span, 0, 1);
          const pts = tr.pts;
          _t.set(pts[b] - pts[a], pts[b + 1] - pts[a + 1], pts[b + 2] - pts[a + 2]).normalize();
          _p.set(pts[a] + (pts[b] - pts[a]) * u, pts[a + 1] + (pts[b + 1] - pts[a + 1]) * u, pts[a + 2] + (pts[b + 2] - pts[a + 2]) * u);
          _q.setFromUnitVectors(_y, _t);
          _s.set(head, head, head);
          _m.compose(_p, _q, _s);
          arrowsA.setMatrixAt(k++, _m);
        }
      }
      arrowsA.count = arrowsB.count = k;
      arrowsA.instanceMatrix.needsUpdate = true;
    },
  };
  return set;
}

// ------------------------------------------------------------ scale helpers
function buildPerson(h, colour) {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color: colour });
  const add = (geo, x, y, z, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rz;
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  const leg = 0.47 * h;
  add(new THREE.CapsuleGeometry(0.045 * h, leg - 0.09 * h, 4, 10), -0.055 * h, leg / 2, 0);
  add(new THREE.CapsuleGeometry(0.045 * h, leg - 0.09 * h, 4, 10), 0.055 * h, leg / 2, 0);
  const torso = add(new THREE.CapsuleGeometry(0.085 * h, 0.2 * h, 4, 12), 0, leg + 0.185 * h, 0);
  torso.scale.set(1.25, 1, 0.75);
  add(new THREE.CapsuleGeometry(0.032 * h, 0.27 * h, 4, 8), -0.155 * h, leg + 0.16 * h, 0, -0.1);
  add(new THREE.CapsuleGeometry(0.032 * h, 0.27 * h, 4, 8), 0.155 * h, leg + 0.16 * h, 0, 0.1);
  add(new THREE.CylinderGeometry(0.03 * h, 0.03 * h, 0.04 * h, 8), 0, h - 0.15 * h, 0);
  add(new THREE.SphereGeometry(0.068 * h, 14, 10), 0, h - 0.068 * h, 0);
  return g;
}

function buildShovel(len, colour, steel) {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: colour });
  const metal = new THREE.MeshLambertMaterial({ color: steel });
  const blade = 0.19 * len;
  const handle = len - blade;
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, handle, 8), wood);
  sh.position.y = blade + handle / 2;
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 12), wood);
  grip.position.y = len - 0.1;
  const shape = new THREE.Shape();
  const w = 0.31;
  shape.moveTo(-w, blade);
  shape.lineTo(w, blade);
  shape.lineTo(w, blade * 0.3);
  shape.quadraticCurveTo(w * 0.7, 0, 0, 0);
  shape.quadraticCurveTo(-w * 0.7, 0, -w, blade * 0.3);
  shape.closePath();
  const bl = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false }), metal);
  bl.position.z = -0.0175;
  for (const o of [sh, grip, bl]) {
    o.castShadow = true;
    g.add(o);
  }
  return g;
}

/**
 * @param {object} env {
 *   root: THREE.Group, spec, look(id) -> colour hex for the theme, theme() -> { ink, paper, accent, dark },
 *   drawn: illustration sizes in feet, statusLabel(status), entry(id), fmt(ft),
 *   state() -> viewer state, model() -> model, partVisible(partId), offsetOfPart(partId),
 *   exposed(point) -> boolean, surfaceTop(x, z) }
 */
export function createOverlays(env) {
  const root = env.root;
  const O = {
    water: null,
    runoff: null,
    runoffNo: null,
    dims: [],
    leaders: [],
    frost: null,
    person: null,
    shovel: null,
    grid: null,
    ring: null,
    marked: null,
    guides: null,
    outlines: null,
  };
  let clip = { planes: [], intersection: false };
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const inkLine = (seg, o = {}) => fatLines(seg, { color: env.theme().ink, width: 1.6, depthTest: false, renderOrder: 800, ...o });

  function clearAll() {
    for (const k of ['water', 'runoff', 'runoffNo']) {
      if (O[k]) disposeObject(O[k].group);
      O[k] = null;
    }
    for (const d of O.dims) disposeObject(d.line);
    O.dims = [];
    for (const l of O.leaders) disposeObject(l.line);
    O.leaders = [];
    for (const k of ['frost', 'person', 'shovel', 'grid', 'ring', 'marked', 'guides', 'outlines']) {
      if (O[k]) disposeObject(O[k]);
      O[k] = null;
    }
  }

  // ---------------------------------------------------------- dimensions
  function buildDims(model) {
    const tickOf = (len) => clamp(len * 0.07, 0.1, 2.2);
    for (const d of model.dims) {
      const a = new THREE.Vector3().fromArray(d.a);
      const b = new THREE.Vector3().fromArray(d.b);
      const off = new THREE.Vector3().fromArray(d.offset || [0, 0, 0]);
      const A = a.clone().add(off);
      const B = b.clone().add(off);
      const seg = [];
      const line = (p, q) => seg.push(p.x, p.y, p.z, q.x, q.y, q.z);
      line(A, B);
      const from = d.from ? new THREE.Vector3().fromArray(d.from) : a;
      const to = d.to ? new THREE.Vector3().fromArray(d.to) : b;
      if (from.distanceTo(A) > 0.02) line(from, A);
      if (to.distanceTo(B) > 0.02) line(to, B);
      // tick ends: short strokes across the line
      const along = B.clone().sub(A);
      const len = along.length() || 1;
      along.divideScalar(len);
      let across = off.lengthSq() > 1e-6 ? off.clone() : new THREE.Vector3(0, 1, 0);
      across.addScaledVector(along, -across.dot(along));
      if (across.lengthSq() < 1e-6) across = new THREE.Vector3(1, 0, 0).addScaledVector(along, -along.x);
      across.normalize();
      const tk = tickOf(len);
      const slash = across.clone().multiplyScalar(tk).addScaledVector(along, tk * 0.5);
      for (const P of [A, B]) line(P.clone().sub(slash), P.clone().add(slash));
      const obj = inkLine(seg);
      root.add(obj);
      const entry = env.entry(d.specId);
      O.dims.push({
        d,
        line: obj,
        mid: A.clone().add(B).multiplyScalar(0.5),
        probes: [A.clone(), B.clone(), a.clone().add(b).multiplyScalar(0.5)],
        caption: (entry && (entry.shortLabel || entry.label)) || '',
      });
    }
    for (const mk of model.markers) {
      if (!mk.leaderTo) continue;
      const seg = [mk.point[0], mk.point[1], mk.point[2], mk.leaderTo[0], mk.leaderTo[1], mk.leaderTo[2]];
      const obj = inkLine(seg, { width: 1.2, dashed: true, dashSize: 0.25, gapSize: 0.18 });
      root.add(obj);
      O.leaders.push({ mk, line: obj });
    }
  }

  // --------------------------------------------------------------- flows
  function buildFlows(model) {
    const f = model.flows || {};
    const water = (f.groundwater || []).map((p) => p.points);
    if (water.length) {
      O.water = buildFlowSet(water, { color: env.look('water'), width: 3, spacing: 3.2, speed: 1.6 });
      root.add(O.water.group);
    }
    const mk = (list) => buildFlowSet((list || []).map((p) => p.points), { color: env.look('runoff'), width: 2.4, spacing: 9, speed: 4.5, dedupe: true });
    if ((f.runoff || []).length) {
      O.runoff = mk(f.runoff);
      root.add(O.runoff.group);
    }
    if ((f.runoffNoDitch || []).length) {
      O.runoffNo = mk(f.runoffNoDitch);
      root.add(O.runoffNo.group);
    }
  }

  // --------------------------------------------------------------- frost
  function buildFrost(model) {
    const L = model.layout;
    const frost = L.S.frostDepth;
    const F = L.ground.Ffinal;
    const ext = L.extents.works;
    const end = L.supplyLine.end;
    const x0 = Math.floor(ext.min[0]) - 1;
    const x1 = Math.ceil(ext.max[0]) + 1;
    const z0 = Math.floor(ext.min[2]);
    const z1 = Math.ceil(Math.max(ext.max[2], end[2]));
    const step = 1;
    const nx = Math.round((x1 - x0) / step);
    const nz = Math.round((z1 - z0) / step);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
    const uv = new Float32Array((nx + 1) * (nz + 1) * 2);
    let k = 0;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = x0 + i * step;
        const z = z0 + j * step;
        pos[3 * k] = x;
        pos[3 * k + 1] = F(x, z) - frost;
        pos[3 * k + 2] = z;
        uv[2 * k] = x / 2.5;
        uv[2 * k + 1] = z / 2.5;
        k++;
      }
    }
    const idx = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const tex = new THREE.CanvasTexture(paintTile(document.createElement('canvas'), 'frost', '#bfe3fb', 'hatch'));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const g = new THREE.Group();
    const mk = (opacity, hidden) => {
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
      m.userData.ownMap = !hidden;
      if (hidden) m.depthFunc = THREE.GreaterDepth;
      const mesh = new THREE.Mesh(geo, m);
      mesh.renderOrder = hidden ? 500 : 501;
      g.add(mesh);
      return mesh;
    };
    mk(0.5, false);
    mk(0.2, true);
    // the frost line on the centre line (where the pipes run), and the edge of the sheet
    const centre = [];
    const cl = [];
    for (let z = z0; z <= z1 + 1e-6; z += 0.5) cl.push([0, F(0, z) - frost, z]);
    pushPolyline(centre, cl);
    const line = fatLines(centre, { color: 0x4aa3e0, width: 2.2, dashed: true, dashSize: 0.7, gapSize: 0.45, depthTest: false, renderOrder: 790 });
    g.add(line);
    g.userData.label = [0, F(0, L.zBox1 + 7) - frost, L.zBox1 + 7];
    // other points of the same line, for when that one is out of the picture (close in on the box)
    const zB0 = L.box && Number.isFinite(L.box.z0) ? L.box.z0 : NaN;
    g.userData.labelAlts = [L.zBox1 + 3.5, L.zBox1 + 1.5, L.zBox1 + 12, (L.zBox1 + end[2]) / 2, zB0 - 2, (L.zW + zB0) / 2].filter((z) => Number.isFinite(z) && z >= z0 && z <= z1).map((z) => [0, F(0, z) - frost, z]);
    O.frost = g;
    root.add(g);
  }

  // ------------------------------------------------------- scale helpers
  function standPoint(model) {
    // beside the mound, on the right looking uphill, level with the middle of the bed
    const L = model.layout;
    const z = (L.zCap + L.zW) / 2;
    let x = Math.max(L.cut.halfWidthAt(z) + 2, 4);
    for (; x < 30; x += 0.25) {
      if (L.ground.Ffinal(x, z) - L.ground.O(x, z) < 0.02 && env.surfaceTop(x, z) >= L.ground.O(x, z) - 0.05) break;
    }
    return { x: x + 1.5, z };
  }
  function buildPersonAt(model) {
    const t = env.theme();
    const h = env.drawn.personHeight || 6;
    const p = standPoint(model);
    const g = buildPerson(h, t.dark ? 0xb8c1ca : 0x59636d);
    g.position.set(p.x, env.surfaceTop(p.x, p.z), p.z);
    g.rotation.y = -0.6;
    O.person = g;
    root.add(g);
  }
  function buildShovelAt(model) {
    const t = env.theme();
    const len = env.drawn.shovelLength || 5;
    const p = standPoint(model);
    const x = p.x + 0.4;
    const z = p.z + 2.6;
    const g = buildShovel(len, t.dark ? 0xc9b48f : 0x8a6f4a, t.dark ? 0xd3dae1 : 0x7c8791);
    // stuck in the ground, leaning a little
    g.position.set(x, env.surfaceTop(x, z) - 0.19 * len * 0.55, z);
    g.rotation.set(0.1, -0.5, 0.07);
    O.shovel = g;
    root.add(g);
  }
  function buildGrid(model) {
    const L = model.layout;
    const sp = env.drawn.gridSpacing || 1;
    const ext = L.extents.works;
    const x0 = Math.floor(ext.min[0] / sp) * sp;
    const x1 = Math.ceil(ext.max[0] / sp) * sp;
    const z0 = Math.floor(ext.min[2] / sp) * sp;
    const z1 = Math.ceil(ext.max[2] / sp) * sp;
    const lift = 0.05;
    const b = L.box;
    const inBox = (x, z) => L.state.box && x > b.x0 - 0.05 && x < b.x1 + 0.05 && z > b.z0 - 0.05 && z < b.z1 + 0.05;
    const fine = [];
    const bold = [];
    const run = (fixed, alongX, from, to, out) => {
      const h = sp / 2;
      let prev = null;
      for (let s = from; s <= to + 1e-6; s += h) {
        const x = alongX ? s : fixed;
        const z = alongX ? fixed : s;
        const cur = inBox(x, z) ? null : [x, env.surfaceTop(x, z) + lift, z];
        if (prev && cur) out.push(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2]);
        prev = cur;
      }
    };
    const every = 5;
    for (let x = x0, i = Math.round(x0 / sp); x <= x1 + 1e-6; x += sp, i++) run(x, false, z0, z1, i % every === 0 ? bold : fine);
    for (let z = z0, i = Math.round(z0 / sp); z <= z1 + 1e-6; z += sp, i++) run(z, true, x0, x1, i % every === 0 ? bold : fine);
    const g = new THREE.Group();
    const ink = env.theme().ink;
    const mk = (seg, opacity) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3));
      const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity, depthWrite: false }));
      l.renderOrder = 5;
      g.add(l);
    };
    mk(fine, 0.3);
    mk(bold, 0.75);
    O.grid = g;
    root.add(g);
  }

  // --------------------------------------------------- rings and guides
  function drape(points, lift, stepFt) {
    const out = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i];
      const b = points[i + 1];
      const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const n = Math.max(1, Math.ceil(d / stepFt));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n;
        const z = a[2] + ((b[2] - a[2]) * k) / n;
        out.push([x, env.surfaceTop(x, z) + lift, z]);
      }
    }
    return out;
  }
  function buildRing(model) {
    const ol = model.outlines && model.outlines.keepClear;
    if (!ol || !ol.length || !model.layout.state.keepClear) return;
    const seg = [];
    for (const pl of ol) pushPolyline(seg, drape(pl, 0.25, 2));
    O.ring = fatLines(seg, { color: env.theme().ink, width: 2.4, dashed: true, dashSize: 3.2, gapSize: 2.2, renderOrder: 590, opacity: 0.9 });
    root.add(O.ring);
  }
  function buildMarked(model) {
    const L = model.layout;
    if (!L.ditch.marked || L.ditch.dug) return;
    const ol = model.outlines && model.outlines.diversionDitch;
    if (!ol) return;
    const seg = [];
    for (const pl of ol) pushPolyline(seg, drape(pl, 0.2, 1.5));
    O.marked = fatLines(seg, { color: env.look('berm'), width: 3.2, dashed: true, dashSize: 1.6, gapSize: 1.1, renderOrder: 590 });
    root.add(O.marked);
  }
  function buildGuides(model) {
    const st = env.state();
    if (!(st.explode > 0.01)) return;
    const L = model.layout;
    const ol = L.bed.membraneOutline;
    if (!ol || ol.length < 3) return;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of ol) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      z0 = Math.min(z0, p[1]);
      z1 = Math.max(z1, p[1]);
    }
    const top = L.Ecrest + env.maxOffset() + 0.6;
    const seg = [];
    const zm = (z0 + z1) / 2;
    for (const [x, z] of [[x0, zm], [x1, zm], [0, z0], [0, z1], [0, zm]]) {
      seg.push(x, L.ground.Tplane(z), z, x, top, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3));
    const l = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: env.theme().ink, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.75 }));
    l.computeLineDistances();
    l.renderOrder = 6;
    O.guides = l;
    root.add(l);
  }
  function buildOutlines(model) {
    const st = env.state();
    if (!st.highlight.size) return;
    const seg = [];
    for (const partId of st.highlight) {
      const ol = model.outlines && model.outlines[partId];
      if (!ol || !env.partVisible(partId)) continue;
      const dy = env.offsetOfPart(partId);
      for (const pl of ol) pushPolyline(seg, pl, dy);
    }
    if (!seg.length) return;
    O.outlines = fatLines(seg, { color: env.theme().accent, width: 3, depthTest: false, renderOrder: 905 });
    root.add(O.outlines);
  }

  // ------------------------------------------------------------- public
  function rebuild() {
    clearAll();
    const model = env.model();
    if (!model || !model.layout) return;
    buildDims(model);
    buildFlows(model);
    buildRing(model);
    buildMarked(model);
    sync();
  }

  /** Bring the overlays in line with the switches, the layers and the pull-apart. */
  function sync() {
    const model = env.model();
    if (!model || !model.layout) return;
    const st = env.state();
    const ov = st.overlays;
    const apart = st.explode > 0.02;
    const waterOn = !!ov.water && env.partVisible('groundwater') && !apart;
    const runoffOn = !!ov.runoff && env.partVisible('runoff') && !apart;
    if (O.water) O.water.group.visible = waterOn;
    if (O.runoff) O.runoff.group.visible = runoffOn && ov.runoffDitch !== false;
    if (O.runoffNo) O.runoffNo.group.visible = runoffOn && ov.runoffDitch === false;
    // the frost surface and the helpers are built the first time they are wanted
    const want = (key, on, build) => {
      if (on && !O[key]) build(model);
      if (O[key]) O[key].visible = !!on;
    };
    want('frost', ov.frost, buildFrost);
    want('person', ov.person, buildPersonAt);
    want('shovel', ov.shovel, buildShovelAt);
    want('grid', ov.grid && !apart, buildGrid);
    if (O.ring) O.ring.visible = env.partVisible('keepClear');
    if (O.marked) O.marked.visible = env.partVisible('diversionDitch');
    if (O.guides) disposeObject(O.guides);
    O.guides = null;
    buildGuides(model);
    if (O.outlines) disposeObject(O.outlines);
    O.outlines = null;
    buildOutlines(model);
    for (const d of O.dims) {
      d.offset = env.offsetOfPart(d.d.partId);
      d.line.position.y = d.offset;
      d.enabled = !!ov.dimensions && env.partVisible(d.d.partId) && d.probes.some((p) => env.exposed([p.x, p.y, p.z]));
      if (!d.enabled) d.line.visible = false;
    }
    for (const l of O.leaders) {
      l.enabled = ov.labels !== false && env.partVisible(l.mk.partId) && !apart;
      if (!l.enabled) l.line.visible = false;
    }
    applyClip();
  }

  /** Labels for the label layer (dimension labels, markers, name tags, frost). */
  function labelItems() {
    const model = env.model();
    const items = [];
    if (!model || !model.layout) return items;
    const st = env.state();
    const ov = st.overlays;
    const hl = st.highlight;
    for (const d of O.dims) {
      if (!d.enabled) continue;
      items.push({
        id: `dim:${d.d.id}`,
        kind: 'dim',
        world: [d.mid.x, d.mid.y + d.offset, d.mid.z],
        // the sizes of a part that is being pointed out are placed before its name tag: the tag has a
        // leader line and can move aside, a size has to sit on its own dimension line
        priority: (hl.has(d.d.partId) ? 110 : 40) + (d.d.partId === 'keepClear' ? -6 : 0),
        partId: d.d.partId,
        caption: d.caption,
        text: d.d.text,
        tag: env.statusLabel(d.d.status),
        tagStatus: d.d.status,
      });
    }
    const apart = st.explode > 0.02;
    if (ov.labels !== false) {
      for (const mk of model.markers) {
        if (!env.partVisible(mk.partId)) continue;
        const dy = env.offsetOfPart(mk.partId);
        const hidden = apart ? false : !env.exposed(mk.point);
        if (hidden) continue;
        items.push({
          id: `mk:${mk.id}`,
          kind: 'marker',
          world: [mk.point[0], mk.point[1] + dy, mk.point[2]],
          priority: (hl.has(mk.partId) ? 70 : 50) + (mk.kind === 'eye' ? 3 : 0),
          partId: mk.partId,
          text: mk.text,
        });
      }
      if (O.ring && O.ring.visible && model.anchors.keepClear) {
        const p = env.part('keepClear');
        items.push({ id: 'ring', kind: 'marker', world: model.anchors.keepClear.point, priority: 45, partId: 'keepClear', text: (p && p.name) || 'Keep-clear zone' });
      }
    }
    for (const partId of hl) {
      const a = model.anchors[partId];
      const p = env.part(partId);
      if (!a || !p) continue;
      if (!a.absent && !env.partVisible(partId)) continue;
      const dy = env.offsetOfPart(partId);
      // if the anchor is out of the picture, the tag may sit on another point of the part itself
      const alts = a.absent || !env.partPoints ? null : env.partPoints(partId).map((q) => [q[0], q[1] + dy, q[2]]);
      items.push({ id: `name:${partId}`, kind: 'name', world: [a.point[0], a.point[1] + dy, a.point[2]], alts, priority: 100, partId, text: p.name, absent: !!a.absent });
    }
    if (ov.frost && O.frost) {
      const e = env.entry('frostDepth');
      items.push({
        id: 'frost',
        kind: 'frost',
        world: O.frost.userData.label,
        alts: O.frost.userData.labelAlts,
        priority: 80,
        partId: 'supplyLine',
        caption: (e && (e.shortLabel || e.label)) || 'Frost depth',
        text: env.fmt(model.layout.S.frostDepth),
        tag: env.statusLabel(e ? e.status : 'published'),
        tagStatus: e ? e.status : 'published',
      });
    }
    return items;
  }

  /** After the label layer has placed the labels: show the lines of the labels that made it. */
  function showLines(shown) {
    for (const d of O.dims) d.line.visible = !!d.enabled && shown.get(`dim:${d.d.id}`) === true;
    for (const l of O.leaders) l.line.visible = !!l.enabled && shown.get(`mk:${l.mk.id}`) === true;
  }

  function applyClip() {
    const sets = [O.water, O.runoff, O.runoffNo];
    for (const s of sets) {
      if (!s) continue;
      for (const m of s.materials) {
        m.clippingPlanes = clip.planes;
        m.clipIntersection = clip.intersection;
        m.needsUpdate = true;
      }
    }
    const withMats = [O.frost, O.grid, O.ring, O.marked];
    for (const g of withMats) {
      if (!g) continue;
      g.traverse((o) => {
        if (!o.material) return;
        if (o.material.depthTest === false) return; // annotation lines stay whole
        o.material.clippingPlanes = clip.planes;
        o.material.clipIntersection = clip.intersection;
        o.material.needsUpdate = true;
      });
    }
  }
  function setClip(planes, intersection) {
    clip = { planes, intersection };
    applyClip();
  }

  /** @returns {boolean} true while something is moving */
  function animate(dtMs, distance) {
    let moving = false;
    const step = (set, lo, hi, k) => {
      if (!set || !set.group.visible) return;
      if (!reduceMotion) {
        set.time += dtMs / 1000;
        moving = true;
      }
      // arrowheads keep a readable size on screen; stepped so they do not swim while zooming
      const raw = clamp(distance * k, lo, hi);
      const size = Math.pow(1.25, Math.round(Math.log(raw) / Math.log(1.25)));
      set.place(size);
    };
    step(O.water, 0.22, 1.5, 0.0085);
    step(O.runoff, 0.5, 3.2, 0.0095);
    step(O.runoffNo, 0.5, 3.2, 0.0095);
    return moving;
  }
  function animating() {
    if (reduceMotion) return false;
    return [O.water, O.runoff, O.runoffNo].some((s) => s && s.group.visible);
  }

  /** Helpers that sit on the ground are rebuilt when the ground or the theme changes. */
  function dropBuilt(keys = ['frost', 'person', 'shovel', 'grid']) {
    for (const k of keys) {
      if (O[k]) disposeObject(O[k]);
      O[k] = null;
    }
  }

  return { rebuild, sync, labelItems, showLines, setClip, animate, animating, dropBuilt, dispose: clearAll, objects: O };
}

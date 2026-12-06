// One shared plan triangulation for all heightfield layers.
// Feature-conforming: points are placed along every crease and outline, and
// vertical steps get a pair of rows a hair apart so each vertex is clearly on
// one side. Graded density: fine at the works, coarse far away. Pure.

import Delaunator from 'delaunator';
import { distToSegment, offsetPolygon, bisect } from './geom2d.js';

const PAIR = 0.004; // half the gap between the two rows of a vertical step (ft)
const HARD_CLEAR = 0.07; // other points keep this far from a vertical-step line

class PointSet {
  constructor(cell = 0.5) {
    this.x = [];
    this.z = [];
    this.cell = cell;
    this.map = new Map();
  }
  _key(ix, iz) {
    return (ix + 100000) * 262144 + (iz + 100000);
  }
  anyWithin(x, z, r) {
    const c = this.cell;
    const ix0 = Math.floor((x - r) / c);
    const ix1 = Math.floor((x + r) / c);
    const iz0 = Math.floor((z - r) / c);
    const iz1 = Math.floor((z + r) / c);
    const r2 = r * r;
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const list = this.map.get(this._key(ix, iz));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          const dx = this.x[i] - x;
          const dz = this.z[i] - z;
          if (dx * dx + dz * dz < r2) return true;
        }
      }
    }
    return false;
  }
  push(x, z) {
    const i = this.x.length;
    this.x.push(x);
    this.z.push(z);
    const k = this._key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    const list = this.map.get(k);
    if (list) list.push(i);
    else this.map.set(k, [i]);
    return i;
  }
}

/** First t in (0, tMax] where g turns from negative to >= 0, or null. */
function rayRoot(g, tMax, step) {
  let t0 = 0;
  if (!(g(0) < 0)) return null;
  for (let t = step; t <= tMax + 1e-9; t += step) {
    if (g(t) >= 0) return bisect(g, t0, t, 24);
    t0 = t;
  }
  return null;
}

/**
 * @param {object} layout from buildLayout
 * @param {object} [opts] { quality: 1 } larger = finer
 * @returns {{n:number, px:Float64Array, pz:Float64Array, tris:Uint32Array, halfedges:Int32Array, flip:boolean, zones:object}}
 */
export function buildPlanMesh(layout, opts = {}) {
  const q = Math.max(0.4, Math.min(2.5, opts.quality || 1));
  const { state, siteRect: R, ground, W, D } = layout;
  const O = ground.O;
  const st = {};
  const stack = (x, z) => layout.stackAt(x, z, st);

  // ------------------------------------------------------------- zones
  const grow = (b, m) => ({ x0: b.x0 - m, x1: b.x1 + m, z0: b.z0 - m, z1: b.z1 + m });
  const bboxOf = (pts, b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }) => {
    for (const p of pts) {
      if (p[0] < b.x0) b.x0 = p[0];
      if (p[0] > b.x1) b.x1 = p[0];
      if (p[1] < b.z0) b.z0 = p[1];
      if (p[1] > b.z1) b.z1 = p[1];
    }
    return b;
  };
  const clipRect = (b) => ({
    x0: Math.max(b.x0, R.x0 + 1),
    x1: Math.min(b.x1, R.x1 - 1),
    z0: Math.max(b.z0, R.z0 + 1),
    z1: Math.min(b.z1, R.z1 - 1),
  });
  const area = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.z1 - b.z0);
  const cap = (b, h, maxPts) => Math.max(h, Math.sqrt(area(b) / (0.87 * maxPts)));

  const bed = bboxOf(layout.wall.footprint, bboxOf(layout.bed.membraneOutline, bboxOf(layout.cut.floorFinal)));
  const zFine = clipRect(grow(bed, 1.2));
  const moundReach = Math.min(40, layout.mound.sideSlope * Math.max(1, layout.mound.heightAboveOldGround) + 2);
  const sp = bboxOf(layout.mound.spine);
  let midB = { x0: sp.x0 - moundReach, x1: sp.x1 + moundReach, z0: sp.z0 - moundReach * 0.6, z1: sp.z1 + moundReach };
  const padR = layout.box.padWidth + 5;
  midB = bboxOf(
    [
      [layout.box.x0 - padR, layout.box.z0 - padR],
      [layout.box.x1 + padR, layout.box.z1 + padR + 3],
    ],
    midB,
  );
  if (layout.channel) {
    const cb = layout.channel.box;
    midB = bboxOf(
      [
        [cb.x0 - 6, cb.z0 - 3],
        [cb.x1 + 6, Math.min(cb.z1 + 4, layout.zBox1 + 14)],
      ],
      midB,
    );
  }
  const zMid = clipRect(midB);
  let nearB = grow(zMid, 9);
  nearB = bboxOf([[layout.overflow.end[0] - 5, layout.overflow.end[2] + 5], [layout.drain.end[0] + 5, layout.drain.end[2] + 5]], nearB);
  if (layout.channel) nearB = bboxOf([[layout.channel.box.x0 - 6, layout.channel.box.z1 + 6]], nearB);
  // keep the near zone from growing along a very long buried pipe
  nearB.z1 = Math.min(nearB.z1, zMid.z1 + 45);
  nearB.x0 = Math.max(nearB.x0, zMid.x0 - 30);
  nearB.x1 = Math.min(nearB.x1, zMid.x1 + 30);
  const zNear = clipRect(nearB);
  const h3 = cap(zFine, 0.42 / q, 2400 * q * q);
  const h2 = cap(zMid, 0.85 / q, 4200 * q * q);
  const h1 = cap(zNear, 2.4 / q, 1700 * q * q);
  const h0 = 9 / q;
  const inside = (b, x, z, m = 0) => x >= b.x0 + m && x <= b.x1 - m && z >= b.z0 + m && z <= b.z1 - m;
  const spacingAt = (x, z) => (inside(zFine, x, z) ? h3 : inside(zMid, x, z) ? h2 : inside(zNear, x, z) ? h1 : h0);

  // ----------------------------------------------------------- collect
  const P = new PointSet(0.5);
  const hardEdges = []; // [ax, az, bx, bz]
  const nearHard = (x, z, r) => {
    for (let i = 0; i < hardEdges.length; i++) {
      const e = hardEdges[i];
      if (x < e[4] - r || x > e[5] + r || z < e[6] - r || z > e[7] + r) continue;
      if (distToSegment(x, z, e[0], e[1], e[2], e[3]) < r) return true;
    }
    return false;
  };
  const inSite = (x, z, m) => x > R.x0 + m && x < R.x1 - m && z > R.z0 + m && z < R.z1 - m;

  // site boundary (the hull)
  {
    const nx = Math.max(2, Math.round((R.x1 - R.x0) / h0));
    const nz = Math.max(2, Math.round((R.z1 - R.z0) / h0));
    for (let i = 0; i < nx; i++) {
      const x = R.x0 + ((R.x1 - R.x0) * i) / nx;
      P.push(x, R.z0);
      P.push(R.x1 - ((R.x1 - R.x0) * i) / nx, R.z1);
    }
    for (let i = 0; i < nz; i++) {
      const z = R.z0 + ((R.z1 - R.z0) * i) / nz;
      P.push(R.x1, z);
      P.push(R.x0, R.z1 - ((R.z1 - R.z0) * i) / nz);
    }
  }

  // 1. vertical steps: paired rows around a polygon
  const hardPolys = [];
  const addPaired = (poly, spacing) => {
    if (!poly || poly.length < 3) return;
    hardPolys.push({ poly, spacing });
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      hardEdges.push([a[0], a[1], b[0], b[1], Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
    }
  };
  const hasKey = state.keyTrench || state.wall;
  const bedBuilt = state.gravel || state.membrane1 || state.clayCap || state.fillLower || state.membrane2 || state.fillTop;
  if (hasKey || bedBuilt) addPaired(layout.wall.footprint, Math.min(0.3, h3));
  if (state.membrane1 || state.membrane2 || state.fillLower) addPaired(layout.bed.membraneOutline, h3);
  if (state.box) {
    const b = layout.box;
    addPaired(
      [
        [b.x0, b.z0],
        [b.x1, b.z0],
        [b.x1, b.z1],
        [b.x0, b.z1],
      ],
      Math.min(0.35, h2),
    );
  }
  for (const hp of hardPolys) {
    const outer = offsetPolygon(hp.poly, PAIR);
    const inner = offsetPolygon(hp.poly, -PAIR);
    const n = hp.poly.length;
    for (let i = 0; i < n; i++) {
      const a = hp.poly[i];
      const b = hp.poly[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const m = Math.max(1, Math.ceil(len / hp.spacing));
      for (const ring of [outer, inner]) {
        const ra = ring[i];
        const rb = ring[(i + 1) % n];
        for (let k = 0; k < m; k++) {
          const t = k / m;
          const x = ra[0] + (rb[0] - ra[0]) * t;
          const z = ra[1] + (rb[1] - ra[1]) * t;
          if (inSite(x, z, 0.5) && !P.anyWithin(x, z, 0.0015)) P.push(x, z);
        }
      }
    }
  }

  // 2. creases and outlines: single rows
  const addSoft = (x, z, sp) => {
    if (!inSite(x, z, 0.3 * sp)) return;
    if (nearHard(x, z, HARD_CLEAR)) return;
    if (P.anyWithin(x, z, 0.38 * sp)) return;
    P.push(x, z);
  };
  const addLine = (a, b, maxSp = Infinity) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-9) return;
    let s = 0;
    while (s < len) {
      const x = a[0] + ((b[0] - a[0]) * s) / len;
      const z = a[1] + ((b[1] - a[1]) * s) / len;
      const sp = Math.min(maxSp, spacingAt(x, z));
      addSoft(x, z, sp);
      s += sp;
    }
    addSoft(b[0], b[1], Math.min(maxSp, spacingAt(b[0], b[1])));
  };
  const addRing = (poly, maxSp) => {
    for (let i = 0; i < poly.length; i++) addLine(poly[i], poly[(i + 1) % poly.length], maxSp);
  };

  // the cut as dug: floor edges, mitre lines, rim
  const cut = layout.cut.state;
  if (cut) {
    const od = (x, z) => stack(x, z).od;
    addRing(cut.floor);
    const pl = cut.planes;
    const corners = cut.floor;
    // corner i lies between edge (i-1) and edge i  (edges: uphill, right, downhill, left)
    const cornerEdges = [
      [3, 0],
      [0, 1],
      [1, 2],
      [2, 3],
    ];
    for (let i = 0; i < 4; i++) {
      const [e1, e2] = cornerEdges[i];
      let dx = pl[e1].a + pl[e2].a;
      let dz = pl[e1].b + pl[e2].b;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      const c = corners[i];
      const g = (t) => cut.surf(c[0] + dx * t, c[1] + dz * t) - od(c[0] + dx * t, c[1] + dz * t);
      const t = rayRoot(g, 45, 0.5);
      if (t !== null) addLine(c, [c[0] + dx * t, c[1] + dz * t]);
    }
    // rim: where each bank plane meets the ground
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-6) continue;
      const ux = (b[0] - a[0]) / len;
      const uz = (b[1] - a[1]) / len;
      const nx = pl[i].a;
      const nz = pl[i].b;
      const ext = 14;
      let s = -ext;
      while (s <= len + ext) {
        const bx = a[0] + ux * s;
        const bz = a[1] + uz * s;
        const g = (t) => cut.surf(bx + nx * t, bz + nz * t) - od(bx + nx * t, bz + nz * t);
        const t = rayRoot(g, 45, 0.5);
        let sp = h2;
        if (t !== null) {
          const x = bx + nx * t;
          const z = bz + nz * t;
          sp = spacingAt(x, z);
          const sdI = pl[i].a * x + pl[i].b * z - pl[i].c;
          if (sdI >= cut.sdMax(x, z) - 1e-6) addSoft(x, z, sp);
        }
        s += sp;
      }
    }
  }
  // design outlines of the bed
  if (state.gravel || state.demo === 'pipeBlocked') addRing(layout.bed.gravelOutline);
  if (state.clayCap) {
    // clay edge: where the bank meets the top of the clay
    const cd = layout.cut.design;
    const corners = cd.floor;
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / len;
      const uz = (b[1] - a[1]) / len;
      const nx = cd.planes[i].a;
      const nz = cd.planes[i].b;
      for (let s = -6; s <= len + 6; s += h3) {
        const bx = a[0] + ux * s;
        const bz = a[1] + uz * s;
        const g = (t) => cd.surf(bx + nx * t, bz + nz * t) - layout.bed.clayTop(bx + nx * t, bz + nz * t);
        const t = rayRoot(g, 12, 0.25);
        if (t === null) continue;
        const x = bx + nx * t;
        const z = bz + nz * t;
        if (!layout.bed.behindDownhillFace(x, z)) continue;
        const sdI = cd.planes[i].a * x + cd.planes[i].b * z - cd.planes[i].c;
        if (sdI >= cd.sdMax(x, z) - 1e-6) addSoft(x, z, h3);
      }
    }
  }
  // mound: spine edge and toe
  if (state.fillLower || state.fillTop) {
    const spine = layout.mound.spine;
    addRing(spine, h2);
    const ms = layout.mound.sideSlope;
    const E = layout.Ecrest;
    const n = spine.length;
    const ccw = spine.reduce((a, p, i) => a + p[0] * spine[(i + 1) % n][1] - spine[(i + 1) % n][0] * p[1], 0) >= 0 ? 1 : -1;
    const normals = [];
    for (let i = 0; i < n; i++) {
      const a = spine[i];
      const b = spine[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      normals.push([(ccw * (b[1] - a[1])) / len, (-ccw * (b[0] - a[0])) / len]);
    }
    for (const drop of state.fillLower ? [0, D.secondMembraneDepth] : [0]) {
      const toe = (bx, bz, nx, nz) => {
        const g = (t) => stack(bx + nx * t, bz + nz * t).od - (E - drop - t / ms);
        const t = rayRoot(g, 60, 0.75);
        if (t !== null) addSoft(bx + nx * t, bz + nz * t, spacingAt(bx + nx * t, bz + nz * t));
      };
      for (let i = 0; i < n; i++) {
        const a = spine[i];
        const b = spine[(i + 1) % n];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const m = Math.max(1, Math.ceil(len / h2));
        for (let k = 0; k <= m; k++) {
          const t = k / m;
          toe(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, normals[i][0], normals[i][1]);
        }
        // fan around the corner at b
        const n1 = normals[i];
        const n2 = normals[(i + 1) % n];
        const a1 = Math.atan2(n1[1], n1[0]);
        let da = Math.atan2(n2[1], n2[0]) - a1;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        if (ccw * da > 0.05) {
          const steps = Math.max(1, Math.ceil(Math.abs(da) / 0.2));
          for (let k = 1; k < steps; k++) {
            const aa = a1 + (da * k) / steps;
            toe(b[0], b[1], Math.cos(aa), Math.sin(aa));
          }
        }
      }
    }
  }
  // soil banked around the box: level edge and toe
  if (state.pad && state.box) {
    const b = layout.box;
    const pw = b.padWidth;
    const ms = layout.mound.sideSlope;
    const rect = [
      [b.x0, b.z0],
      [b.x1, b.z0],
      [b.x1, b.z1],
      [b.x0, b.z1],
    ];
    const rn = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    const ray = (bx, bz, nx, nz) => {
      addSoft(bx + nx * pw, bz + nz * pw, h2);
      const g = (t) => {
        const s = stack(bx + nx * t, bz + nz * t);
        return s.ftHi - (b.Gpad - Math.max(0, t - pw) / ms);
      };
      // start just outside the box so the stack is not inside the pit
      const g2 = (t) => g(t + 0.02);
      const t = rayRoot(g2, 40, 0.5);
      if (t !== null) addSoft(bx + nx * (t + 0.02), bz + nz * (t + 0.02), h2);
    };
    for (let i = 0; i < 4; i++) {
      const a = rect[i];
      const c = rect[(i + 1) % 4];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const m = Math.max(1, Math.ceil(len / h2));
      for (let k = 0; k <= m; k++) ray(a[0] + ((c[0] - a[0]) * k) / m, a[1] + ((c[1] - a[1]) * k) / m, rn[i][0], rn[i][1]);
      const a1 = Math.atan2(rn[i][1], rn[i][0]);
      for (let k = 1; k < 6; k++) {
        const aa = a1 + ((Math.PI / 2) * k) / 6;
        ray(c[0], c[1], Math.cos(aa), Math.sin(aa));
      }
    }
  }
  // temporary channel: centre, floor edges, banks, rim
  if (layout.channel) {
    const ch = layout.channel;
    const half = W.channelBottomWidth / 2;
    const css = Math.max(0.1, W.channelSideSlope);
    for (const s of ch.segs) {
      const len = Math.sqrt(s.l2);
      const ux = s.dx / len;
      const uz = s.dz / len;
      const nx = -uz;
      const nz = ux;
      let t = 0;
      while (t <= len + 1e-9) {
        const cx = s.ax + ux * t;
        const cz = s.az + uz * t;
        const sp = Math.min(spacingAt(cx, cz), 1.2);
        const fl = s.fa + ((s.fb - s.fa) * t) / len;
        const depth = Math.max(0, O(cx, cz) - fl);
        const rimOff = half + depth * css;
        addSoft(cx, cz, sp);
        for (const sg of [1, -1]) {
          addSoft(cx + sg * nx * half, cz + sg * nz * half, sp * 0.8);
          if (depth > 0.3) {
            addSoft(cx + sg * nx * rimOff, cz + sg * nz * rimOff, sp);
            if (rimOff - half > 1.6 * sp) addSoft(cx + sg * nx * (half + rimOff) * 0.5, cz + sg * nz * (half + rimOff) * 0.5, sp);
          }
        }
        t += sp;
      }
    }
  }
  // diversion ditch and berm: rows along each arm
  if (state.ditch) {
    const dt = layout.ditch;
    const half = dt.bottomWidth / 2;
    for (const arm of dt.arms) {
      const line = arm.line;
      const step = 2.2 / Math.sqrt(q);
      const nS = Math.max(1, Math.ceil(line.length / step));
      for (let k = 0; k <= nS; k++) {
        const s = (line.length * k) / nS;
        const [cx, cz, fl, ux, uz] = line.at(s);
        // left normal (side = +1)
        const nx = -uz;
        const nz = ux;
        const depth = Math.max(0.2, O(cx, cz) - fl);
        const top = half + depth * dt.sideSlope;
        const inner = arm.bermSide;
        const offs = [0, half, -half, top, -top, inner * dt.bermCentre, inner * (dt.bermCentre + dt.bermHalf), -inner * (top + 2.2), inner * (dt.bermCentre + dt.bermHalf + 2.4)];
        for (const o of offs) addSoft(cx + nx * o, cz + nz * o, 1.1);
      }
    }
  }
  // terrain creases: centre line, swale edges, flat-spot edges, slope breaks
  {
    const ter = layout.terrain;
    const zTop = R.z0 + 0.5;
    const zEndSwale = Math.min(R.z1 - 0.5, layout.zBenchEnd + W.swaleFadeDownhill);
    addLine([0, zTop], [0, zEndSwale]);
    if (layout.S.swaleDepth > 0) {
      for (const sg of [1, -1]) addLine([sg * ter.halfW, zTop], [sg * ter.halfW, zEndSwale]);
      if (ter.bMax > 0.2) {
        const ease = W.benchEase;
        for (const sg of [1, -1]) {
          let prev = null;
          for (let z = layout.zOut - ease; z <= layout.zBenchEnd + ease + 1e-9; z += 0.75) {
            const p = [sg * ter.b(z), z];
            if (prev) addLine(prev, p);
            prev = p;
          }
        }
      }
    }
    const r = ter.rounding;
    for (const z of [layout.zOut - r, layout.zOut, layout.zOut + r, layout.zBenchEnd - r, layout.zBenchEnd, layout.zBenchEnd + r]) {
      addLine([R.x0 + 0.5, z], [R.x1 - 0.5, z]);
    }
  }

  // 3. graded grids, finest first
  const zonesList = [
    { b: zFine, h: h3, skip: null },
    { b: zMid, h: h2, skip: zFine },
    { b: zNear, h: h1, skip: zMid },
    { b: { x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1 }, h: h0, skip: zNear },
  ];
  for (const zn of zonesList) {
    const { b, h } = zn;
    if (area(b) <= 0) continue;
    const dz = h * 0.866;
    let row = 0;
    for (let z = b.z0 + dz * 0.5; z < b.z1; z += dz, row++) {
      const off = row % 2 ? h * 0.5 : 0;
      for (let x = b.x0 + h * 0.25 + off; x < b.x1; x += h) {
        if (zn.skip && inside(zn.skip, x, z, -0.3 * h)) continue;
        if (!inSite(x, z, 0.45 * h)) continue;
        if (nearHard(x, z, Math.max(HARD_CLEAR, 0.3 * h))) continue;
        if (P.anyWithin(x, z, 0.62 * h)) continue;
        P.push(x, z);
      }
    }
  }

  // ------------------------------------------------------- triangulate
  const n = P.x.length;
  const coords = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    coords[2 * i] = P.x[i];
    coords[2 * i + 1] = P.z[i];
  }
  const del = new Delaunator(coords);
  const tris = del.triangles;
  // orientation: do triangles as given have their normal up (+Y)?
  let flip = false;
  if (tris.length >= 3) {
    const a = tris[0];
    const b = tris[1];
    const c = tris[2];
    const cross = (P.x[b] - P.x[a]) * (P.z[c] - P.z[a]) - (P.z[b] - P.z[a]) * (P.x[c] - P.x[a]);
    // normal.y of (a,b,c) = -(cross); we want +Y, so flip when cross > 0
    flip = cross > 0;
  }
  return {
    n,
    px: Float64Array.from(P.x),
    pz: Float64Array.from(P.z),
    tris,
    halfedges: del.halfedges,
    flip,
    zones: { fine: zFine, mid: zMid, near: zNear, h: [h3, h2, h1, h0] },
  };
}

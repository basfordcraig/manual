// Flow paths for animation and for the checks: groundwater (blue) and
// surface runoff (green). Polylines of 3D points. Pure.

import { pointInPolygon, signedDistPolygon, distToRect } from './geom2d.js';

const LIFT = 0.08; // drawn just above the surface they run on

function pack(pts) {
  const out = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i++) {
    out[3 * i] = pts[i][0];
    out[3 * i + 1] = pts[i][1];
    out[3 * i + 2] = pts[i][2];
  }
  return out;
}

/** Is this plan point at the works (bed, mound spine, old cut, spring box)? */
export function atWorks(layout, x, z, margin = 1.5) {
  const b = layout.box;
  if (distToRect(x, z, b.x0, b.x1, b.z0, b.z1) < b.padWidth + margin) return true;
  const sp = layout.mound.spine;
  if (sp.length >= 3 && signedDistPolygon(x, z, sp) < margin) return true;
  const fl = layout.cut.floorFinal;
  if (pointInPolygon(x, z, fl) || signedDistPolygon(x, z, fl) < margin) return true;
  return false;
}

/** A small binary heap of [height, cell] pairs, lowest first (ties: lower cell number). */
class Heap {
  constructor() {
    this.h = [];
    this.c = [];
  }
  get size() {
    return this.h.length;
  }
  _less(i, j) {
    return this.h[i] < this.h[j] || (this.h[i] === this.h[j] && this.c[i] < this.c[j]);
  }
  _swap(i, j) {
    const h = this.h[i];
    const c = this.c[i];
    this.h[i] = this.h[j];
    this.c[i] = this.c[j];
    this.h[j] = h;
    this.c[j] = c;
  }
  push(h, c) {
    let i = this.h.length;
    this.h.push(h);
    this.c.push(c);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this._less(i, p)) break;
      this._swap(i, p);
      i = p;
    }
  }
  pop() {
    const out = [this.h[0], this.c[0]];
    const n = this.h.length - 1;
    this._swap(0, n);
    this.h.pop();
    this.c.pop();
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this._less(l, m)) m = l;
      if (r < n && this._less(r, m)) m = r;
      if (m === i) break;
      this._swap(i, m);
      i = m;
    }
    return out;
  }
}

const STEP = 0.9; // length of one step of a trace (ft)
const MIN_GAP = 0.2; // no two points of a trace are closer than this
const FALL = 1e-4; // a step counts as downhill when it falls at least this much
const POND_TOL = 0.02; // a hollow shallower than this (about 1/4 in) is not a pond
const POND_CELL = 0.25; // grid used to fill a hollow and find where it spills
const POND_CELLS = 5000;
const DIRS = 24;

/**
 * Runoff traces from seeds uphill of the ditch. Two sets from the same seeds,
 * each run on the real surface it is about:
 *  - noDitch: this state's ground with no ditch and no berm;
 *  - withDitch: the same ground with the ditch and its berm (also in the states
 *    before the ditch is dug, so the two sets can always be compared).
 * A trace only ever steps downhill. On level ground it runs on to the nearest
 * lower ground. In a hollow the water fills it and the trace carries on from
 * the place where it spills (one rise, to the water level, recorded in
 * `ponds`); a hollow too big to fill ends the trace (`ponded`). A trace that
 * runs into the ditch follows the ditch floor to the end of the arm (`caught`).
 * Every height is the height of the surface the trace runs on, plus LIFT.
 * @returns {{withDitch:Array, noDitch:Array}}
 */
export function traceRunoff(layout) {
  const { siteRect: R, ditch, D, ground } = layout;
  const st = {};
  const O = ground.O;
  // Away from the works the ground is the original ground (with the ditch cut
  // into it, for the ditch set): skip the full stack there.
  const ext = layout.extents.works;
  let x0 = ext.min[0] - 22;
  let x1 = ext.max[0] + 22;
  let z0 = ext.min[2] - 12;
  let z1 = ext.max[2] + 30;
  if (layout.channel) {
    x0 = Math.min(x0, layout.channel.box.x0 - 10);
    z1 = Math.max(z1, layout.channel.box.z1 + 10);
  }
  const far = (x, z) => x < x0 || x > x1 || z < z0 || z > z1;
  const surfN = (x, z) => (far(x, z) ? O(x, z) : layout.stackAt(x, z, st, false).top);
  const surfD = (x, z) => {
    if (!far(x, z)) return layout.stackAt(x, z, st, 'force').top;
    const o = O(x, z);
    const d = ditch.at(x, z);
    return (d.groove < o ? d.groove : o) + d.berm;
  };
  const capture = ditch.bottomWidth / 2 + ditch.depth * ditch.sideSlope;
  const zStop = Math.min(R.z1 - 3, layout.zBox1 + 45);
  const inSite = (x, z) => x >= R.x0 + 2 && x <= R.x1 - 2 && z >= R.z0 + 2 && z <= zStop;
  const H = 0.15;

  const seeds = [];
  const zA = Math.max(R.z0 + 6, -(D.ditchDistance + 24));
  const zB = Math.max(R.z0 + 4, -(D.ditchDistance + 44));
  const span = Math.min(R.x1 - 8, 44);
  for (let x = -span; x <= span + 1e-9; x += 4) seeds.push([x, zA]);
  for (let x = -span + 6; x <= span - 6 + 1e-9; x += 8) seeds.push([x + 0.5, zB]);

  /**
   * Fill the hollow at (x, z) on `surf` and find where it spills.
   * @returns {{level:number, spill:number[], out:number[]}|null} null = too big to fill
   */
  function spillOf(surf, x, z, cache) {
    const key = `${Math.round(x / POND_CELL)},${Math.round(z / POND_CELL)}`;
    if (cache.has(key)) return cache.get(key);
    const N = 400; // cells each way from the start
    const id = (i, k) => (i + N) * (2 * N + 1) + (k + N);
    const seen = new Set();
    const heap = new Heap();
    const cx = Math.round(x / POND_CELL);
    const cz = Math.round(z / POND_CELL);
    const hAt = (i, k) => surf((cx + i) * POND_CELL, (cz + k) * POND_CELL);
    heap.push(surf(x, z), id(0, 0));
    seen.add(id(0, 0));
    let level = -Infinity;
    let spill = [x, z];
    let result = null;
    for (let count = 0; heap.size && count < POND_CELLS; count++) {
      const [h, c] = heap.pop();
      const i = Math.floor(c / (2 * N + 1)) - N;
      const k = (c % (2 * N + 1)) - N;
      const px = (cx + i) * POND_CELL;
      const pz = (cz + k) * POND_CELL;
      if (h < level - 1e-3) {
        // over the lip and going down: the water gets away here
        result = { level, spill, out: [px, pz] };
        break;
      }
      if (h > level) {
        level = h;
        spill = [px, pz];
      }
      if (!inSite(px, pz) || Math.abs(i) >= N || Math.abs(k) >= N) break;
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const cc = id(i + di, k + dk);
        if (seen.has(cc)) continue;
        seen.add(cc);
        heap.push(hAt(i + di, k + dk), cc);
      }
    }
    cache.set(key, result);
    return result;
  }

  function trace(seed, withDitch, cache) {
    const surf = withDitch ? surfD : surfN;
    let x = seed[0];
    let z = seed[1];
    let y = surf(x, z);
    const pts = [[x, y + LIFT, z]];
    const free = [true];
    const ponds = [];
    let caught = false;
    let ponded = false;
    let reaches = atWorks(layout, x, z);
    const used = new Set();
    const put = (px, py, pz, isFree) => {
      const q = pts[pts.length - 1];
      if (Math.hypot(px - q[0], pz - q[2]) < MIN_GAP && Math.abs(py + LIFT - q[1]) < MIN_GAP) return;
      pts.push([px, py + LIFT, pz]);
      free.push(isFree);
      if (!reaches && atWorks(layout, px, pz)) reaches = true;
    };
    const moveTo = (nx, ny, nz) => {
      x = nx;
      y = ny;
      z = nz;
      put(x, y, z, true);
    };
    for (let i = 0; i < 900; i++) {
      if (withDitch) {
        // in the ditch: follow its floor to the end of the arm
        let took = false;
        for (let a = 0; a < ditch.arms.length && !took; a++) {
          if (used.has(a)) continue;
          const arm = ditch.arms[a];
          const r = arm.line.nearest(x, z, capture);
          if (!r) continue;
          if (!(ditch.at(x, z).groove < O(x, z) - 1e-6)) continue; // beside the ditch, not in it
          const len = arm.line.length;
          if (!(arm.line.at(r.s)[2] <= y + FALL)) continue;
          caught = true;
          used.add(a);
          took = true;
          let last = null;
          for (let s = r.s; s < len; s += 1.5) {
            last = arm.line.at(s);
            put(last[0], last[2], last[1], false);
          }
          last = arm.line.at(len);
          put(last[0], last[2], last[1], false);
          x = last[0];
          z = last[1];
          y = last[2];
        }
        if (took) continue;
      }
      // 1. straight down the slope
      const gx = (surf(x + H, z) - surf(x - H, z)) / (2 * H);
      const gz = (surf(x, z + H) - surf(x, z - H)) / (2 * H);
      const gl = Math.hypot(gx, gz);
      let done = false;
      if (gl > 1e-6) {
        for (const len of [STEP, STEP / 2, STEP / 4]) {
          const nx = x - (len * gx) / gl;
          const nz = z - (len * gz) / gl;
          const ny = surf(nx, nz);
          if (ny < y - FALL) {
            if (!inSite(nx, nz)) return finish();
            moveTo(nx, ny, nz);
            done = true;
            break;
          }
        }
      }
      if (done) continue;
      // 2. the lowest way on, looking all round (a ridge, a crease, a corner)
      {
        let best = null;
        for (const len of [STEP, STEP / 3]) {
          for (let k = 0; k < DIRS; k++) {
            const a = (2 * Math.PI * k) / DIRS;
            const nx = x + len * Math.cos(a);
            const nz = z + len * Math.sin(a);
            const ny = surf(nx, nz);
            if (ny < y - FALL && (!best || ny < best[1] - 1e-9)) best = [nx, ny, nz];
          }
          if (best) break;
        }
        if (best) {
          if (!inSite(best[0], best[2])) return finish();
          moveTo(best[0], best[1], best[2]);
          continue;
        }
      }
      // 3. level ground: run on to the nearest lower ground, if nothing higher is in the way
      {
        let best = null;
        for (let r = 2 * STEP; r <= 48 && !best; r *= 1.6) {
          for (let k = 0; k < 2 * DIRS; k++) {
            const a = (Math.PI * k) / DIRS;
            const nx = x + r * Math.cos(a);
            const nz = z + r * Math.sin(a);
            const ny = surf(nx, nz);
            if (!(ny < y - FALL) || (best && !(ny < best[1] - 1e-9))) continue;
            let clear = true;
            const m = Math.ceil(r / 0.4);
            for (let j = 1; j < m && clear; j++) if (surf(x + ((nx - x) * j) / m, z + ((nz - z) * j) / m) > y + POND_TOL) clear = false;
            if (clear) best = [nx, ny, nz, r];
          }
        }
        if (best) {
          const m = Math.max(1, Math.round(best[3] / STEP));
          const xa = x;
          const za = z;
          let top = y; // never drawn rising: a ripple of up to POND_TOL is drawn level
          for (let j = 1; j < m; j++) {
            const px = xa + ((best[0] - xa) * j) / m;
            const pz = za + ((best[2] - za) * j) / m;
            top = Math.min(top, Math.max(surf(px, pz), best[1]));
            put(px, top, pz, false);
          }
          if (!inSite(best[0], best[2])) return finish();
          x = best[0];
          y = best[1];
          z = best[2];
          put(x, y, z, false);
          continue;
        }
      }
      // 4. a hollow: the water fills it, then carries on from where it spills
      const sp = ponds.length < 6 ? spillOf(surf, x, z, cache) : null;
      if (!sp || !inSite(sp.out[0], sp.out[1])) {
        ponded = true;
        break;
      }
      ponds.push({ point: [x, y, z], level: sp.level, depth: sp.level - y });
      put(x, sp.level, z, false);
      put(sp.spill[0], sp.level, sp.spill[1], false);
      x = sp.out[0];
      z = sp.out[1];
      y = surf(x, z);
      put(x, y, z, false);
    }
    return finish();

    function finish() {
      return { points: pack(pts), caught, reachesWorks: reaches, ponded, ponds, seed, seedUphillOfDitch: true };
    }
  }
  const cacheD = new Map();
  const cacheN = new Map();
  return {
    withDitch: seeds.map((s) => trace(s, true, cacheD)),
    noDitch: seeds.map((s) => trace(s, false, cacheN)),
  };
}

/** Groundwater paths for this build state, in flow order. */
export function groundwaterFlows(layout) {
  const L = layout;
  const { state, ground } = L;
  const Tp = ground.Tplane;
  const O = ground.O;
  const flows = [];
  const add = (kind, pts) => {
    if (pts.length >= 2) flows.push({ kind, points: pack(pts) });
  };
  const hasCut = state.cutProgress > 0;
  const zEye = L.eye[2];
  const target = hasCut ? [0, Tp(zEye) + LIFT, zEye] : [0, O(0, L.zOut) + LIFT, L.zOut];

  // 1. along the top of the tight layer, gathering toward the eye
  for (const sx of [-9, -4.5, 0, 4.5, 9]) {
    const zStart = target[2] - 34;
    const pts = [];
    const n = 18;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const z = zStart + (target[2] - zStart) * t;
      const x = sx * (1 - t) * (1 - t);
      let y = Math.min(Tp(z), O(x, z) - 0.2) + LIFT;
      if (!hasCut && t > 0.8) y += (target[1] - y) * ((t - 0.8) / 0.2);
      pts.push([x, y, z]);
    }
    add('tight', pts);
  }

  const channelPts = (from) => {
    if (!L.channel) return [];
    const pts = L.channel.points.slice(from).map((p) => [p[0], p[1] + LIFT, p[2]]);
    return pts;
  };

  if (!hasCut) {
    // the spring as found: out at the old outlet and away over the ground
    if (L.channel) add('channel', [target, ...channelPts(0)]);
    else {
      const pts = [];
      for (let z = L.zOut; z <= L.zOut + 26; z += 1) pts.push([0, O(0, z) + LIFT, z]);
      add('surface', pts);
    }
    return flows;
  }

  const wallBuilt = state.wall;
  const floorPt = (z) => [0, Tp(z) + LIFT, z];
  if (!wallBuilt) {
    add('cutFloor', [floorPt(zEye), floorPt((zEye + L.zOut) / 2), floorPt(L.zOut)]);
    if (L.channel) add('channel', [floorPt(L.zOut), ...channelPts(0)]);
    return flows;
  }

  const blocked = state.demo === 'pipeBlocked' || state.pipeOpen === false || !state.solidPipe;
  const col = L.collector;
  const yc = (z) => col.invertAt(z) + col.radius;
  if (state.gravel || state.collector) {
    // through the gravel into the slotted pipe (or to the pipe through the wall)
    const stations = state.collector ? [L.zCap + 0.5, (L.zCap + L.zW) / 2, L.zW - 1] : [L.zW - 0.2];
    stations.forEach((zk, i) => {
      const sx = (i % 2 ? -1 : 1) * Math.min(0.9, L.cut.halfWidthAt(0) * 0.4);
      const zz = Math.max(L.zCap + 0.2, zk);
      add('gravel', [
        [0, Tp(zEye) + LIFT, zEye + 0.05],
        [sx, Tp(zz * 0.55) + 0.3, zz * 0.55],
        [0, yc(zz), zz],
      ]);
    });
  } else {
    add('cutFloor', [floorPt(zEye), floorPt(zEye + (L.zW - zEye) * 0.5), [0, L.invW + col.radius, L.zW - 0.15]]);
  }
  if (blocked) {
    // the mistake: nowhere to go, so water backs up behind the wall
    add('backup', [
      [0, Tp(L.zW) + LIFT, L.zW - 0.4],
      [0, (Tp(L.zW) + L.gT) / 2, L.zW - 0.6],
      [0, L.gT - 0.05, L.zW - 0.4],
    ]);
    return flows;
  }
  const pipePts = [];
  if (state.collector) pipePts.push([0, yc(L.zCap), L.zCap]);
  pipePts.push([0, yc(L.zW), L.zW]);
  const sp = L.solidPipe.points;
  pipePts.push([sp[1][0], sp[1][1], sp[1][2]]);
  const connected = state.box && state.inlet;
  if (!connected) {
    add('pipe', pipePts);
    if (L.channel) {
      const from = L.channel.mode === 'B' ? 1 : 0;
      add('channel', [[sp[1][0], sp[1][1] - col.radius + LIFT, sp[1][2]], ...channelPts(from)]);
    }
    return flows;
  }
  const ip = L.inletPipe.points[1];
  pipePts.push([ip[0], ip[1], ip[2]]);
  add('pipe', pipePts);
  const b = L.box;
  const wl = Math.max(b.floor + 0.05, Math.min(b.waterLevel, b.rim - 0.05));
  const drop = [ip[0], wl, ip[2] + 0.25];
  if (!state.overflow) {
    add('box', [ip, drop]);
    return flows;
  }
  const ov = L.overflow.points;
  add('box', [ip, drop, [ov[0][0], wl, ov[0][2] - 0.2], [ov[0][0], ov[0][1], ov[0][2]]]);
  add('overflow', [ov[0], ov[1], ov[2], L.overflow.apron]);
  return flows;
}

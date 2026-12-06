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

/**
 * Steepest-descent runoff traces from seeds uphill of the ditch, on this
 * state's ground. Two sets from the same seeds: with the ditch (a trace that
 * meets the ditch is caught and follows the arm to its end) and without it.
 * @returns {{withDitch:Array, noDitch:Array}}
 */
export function traceRunoff(layout) {
  const { siteRect: R, ditch, D, ground } = layout;
  const st = {};
  const O = ground.O;
  // Away from the works the ground is the original ground: skip the full stack there.
  const ext = layout.extents.works;
  let x0 = ext.min[0] - 22;
  let x1 = ext.max[0] + 22;
  let z0 = ext.min[2] - 12;
  let z1 = ext.max[2] + 30;
  if (layout.channel) {
    x0 = Math.min(x0, layout.channel.box.x0 - 10);
    z1 = Math.max(z1, layout.channel.box.z1 + 10);
  }
  const surf = (x, z) => (x < x0 || x > x1 || z < z0 || z > z1 ? O(x, z) : layout.stackAt(x, z, st, false).top);
  const capture = ditch.bottomWidth / 2 + ditch.depth * ditch.sideSlope;
  const zStop = Math.min(R.z1 - 3, layout.zBox1 + 45);
  const STEP = 0.9;
  const H = 0.15;

  const seeds = [];
  const zA = Math.max(R.z0 + 6, -(D.ditchDistance + 24));
  const zB = Math.max(R.z0 + 4, -(D.ditchDistance + 44));
  const span = Math.min(R.x1 - 8, 44);
  for (let x = -span; x <= span + 1e-9; x += 4) seeds.push([x, zA]);
  for (let x = -span + 6; x <= span - 6 + 1e-9; x += 8) seeds.push([x + 0.5, zB]);

  function trace(seed, withDitch) {
    let x = seed[0];
    let z = seed[1];
    let y = surf(x, z);
    const pts = [[x, y + LIFT, z]];
    const free = [true];
    let caught = false;
    let reaches = atWorks(layout, x, z);
    const used = new Set();
    let rising = 0;
    for (let i = 0; i < 900; i++) {
      if (withDitch) {
        let took = false;
        for (let a = 0; a < ditch.arms.length; a++) {
          if (used.has(a)) continue;
          const arm = ditch.arms[a];
          const r = arm.line.nearest(x, z, capture);
          if (!r) continue;
          // caught: follow the ditch floor to the end of the arm
          caught = true;
          used.add(a);
          const len = arm.line.length;
          let last = null;
          for (let s = r.s; s < len; s += 1.5) {
            last = arm.line.at(s);
            pts.push([last[0], last[2] + LIFT, last[1]]);
            free.push(false);
            if (!reaches && atWorks(layout, last[0], last[1])) reaches = true;
          }
          last = arm.line.at(len);
          pts.push([last[0], last[2] + LIFT, last[1]]);
          free.push(false);
          // leave the end of the arm, carrying on in its direction
          x = last[0] + last[3] * (capture + 0.6);
          z = last[1] + last[4] * (capture + 0.6);
          y = surf(x, z);
          took = true;
          break;
        }
        if (took) {
          pts.push([x, y + LIFT, z]);
          free.push(true);
          if (!reaches && atWorks(layout, x, z)) reaches = true;
          continue;
        }
      }
      const gx = (surf(x + H, z) - surf(x - H, z)) / (2 * H);
      const gz = (surf(x, z + H) - surf(x, z - H)) / (2 * H);
      const gl = Math.hypot(gx, gz);
      if (!(gl > 3e-4)) break; // level ground: it ponds
      x -= (STEP * gx) / gl;
      z -= (STEP * gz) / gl;
      if (x < R.x0 + 2 || x > R.x1 - 2 || z < R.z0 + 2 || z > zStop) break;
      const yn = surf(x, z);
      rising = yn > y + 1e-3 ? rising + 1 : 0;
      y = yn;
      pts.push([x, y + LIFT, z]);
      free.push(true);
      if (!reaches && atWorks(layout, x, z)) reaches = true;
      if (rising >= 4) break; // a hollow: it ponds
    }
    // smooth the free-running parts a little (descent zig-zags along valley lines)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < pts.length - 1; i++) {
        if (!free[i - 1] || !free[i] || !free[i + 1]) continue;
        pts[i][0] = (pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4;
        pts[i][2] = (pts[i - 1][2] + 2 * pts[i][2] + pts[i + 1][2]) / 4;
      }
    }
    for (let i = 1; i < pts.length - 1; i++) if (free[i]) pts[i][1] = surf(pts[i][0], pts[i][2]) + LIFT;
    return { points: pack(pts), caught, reachesWorks: reaches, seed, seedUphillOfDitch: true };
  }
  return {
    withDitch: seeds.map((s) => trace(s, true)),
    noDitch: seeds.map((s) => trace(s, false)),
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

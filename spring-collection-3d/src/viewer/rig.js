// Camera rig: orbit / pan / zoom with touch, mouse and trackpad, gentle inertia,
// eased moves between views, and the two guards the brief asks for: the camera
// never goes under the ground and never gets lost.
//
//   one finger / left drag ........ rotate
//   pinch / wheel / trackpad pinch . zoom (toward the fingers or the pointer)
//   two fingers / right drag / shift + drag . pan
//   tap ............................ hooks.onTap      double tap .. hooks.onDoubleTap
//
// State: target (the point looked at), distance, theta (turn about the vertical;
// 0 = camera downhill of the target, looking uphill) and phi (0 = straight down,
// 90 degrees = level).

import * as THREE from 'three';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const PHI_MIN = 0.0006;
const PHI_MAX = (89.6 * Math.PI) / 180;
const ROTATE_PER_PX = 0.0078;
const TAP_MOVE = 9; // px
const TAP_TIME = 400; // ms
/** When an input event happened, on the page's clock. */
const stamp = (e) => (e && Number.isFinite(e.timeStamp) && e.timeStamp > 0 ? e.timeStamp : performance.now());
const DOUBLE_TIME = 330;
const DOUBLE_MOVE = 34;
// How far from the ground the point looked at may sit, as a share of the camera's distance. Close
// in it is held near the ground (bounds.below / bounds.above, in feet); far out, where the whole
// block of land is in the picture, the middle of the picture is the middle of the block, which is
// well under the grass. A share of the distance keeps the land on the screen either way.
const TARGET_BAND = 0.12;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrapAngle = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

export class CameraRig {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {HTMLElement} dom element that receives the gestures
   * @param {object} hooks { onChange, onSettle, onTap, onDoubleTap, groundAt(x, z), surfaceAt(x, z) }
   */
  constructor(camera, dom, hooks = {}) {
    this.camera = camera;
    this.dom = dom;
    this.hooks = hooks;
    this.state = { target: new THREE.Vector3(0, 0, 8), distance: 80, theta: -0.8, phi: 1.0 };
    this.bounds = { min: [-100, -40, -100], max: [100, 40, 150] };
    this.minDistance = 2.5;
    this.maxDistance = 600;
    this.groundMargin = 1;
    this.width = 1;
    this.height = 1;
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.enabled = true;
    this._tween = null;
    this._vel = { theta: 0, phi: 0, panX: 0, panY: 0 };
    this._coast = false;
    this._pointers = new Map();
    this._tap = null;
    this._lastTap = null;
    this._lastMoveTime = 0;
    this._moved = false;
    this._settleTimer = 0;
    this._v = { dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), pos: new THREE.Vector3() };
    this._bind();
    this.apply();
  }

  // ------------------------------------------------------------------ maths
  _basis(theta, phi, out = this._v) {
    const sp = Math.sin(phi);
    out.dir.set(sp * Math.sin(theta), Math.cos(phi), sp * Math.cos(theta)); // target -> camera
    out.right.set(Math.cos(theta), 0, -Math.sin(theta));
    out.up.crossVectors(out.right, out.dir).multiplyScalar(-1); // right x forward, forward = -dir
    return out;
  }

  _usable() {
    const i = this.insets;
    const w = Math.max(40, this.width - i.left - i.right);
    const h = Math.max(40, this.height - i.top - i.bottom);
    return { w, h, cx: i.left + w / 2, cy: i.top + h / 2 };
  }

  /** Keep a state inside the site, at a sane distance, and above the ground. */
  _guard(s) {
    const b = this.bounds;
    s.target.x = clamp(s.target.x, b.min[0], b.max[0]);
    s.target.z = clamp(s.target.z, b.min[2], b.max[2]);
    // the point looked at stays near the ground under it: a pan can slide along the land,
    // not off into the sky above it or the nothing below it
    s.distance = clamp(s.distance, this.minDistance, this.maxDistance);
    const surf = this.hooks.surfaceAt ? this.hooks.surfaceAt(s.target.x, s.target.z) : NaN;
    if (Number.isFinite(surf)) {
      const band = this._band(s.distance);
      s.target.y = clamp(s.target.y, surf - band.below, surf + band.above);
    }
    s.target.y = clamp(s.target.y, b.min[1], b.max[1]);
    s.phi = clamp(s.phi, PHI_MIN, PHI_MAX);
    s.theta = wrapAngle(s.theta);
    const ground = this.hooks.groundAt;
    if (!ground) return s;
    const v = this._v;
    const under = () => {
      this._basis(s.theta, s.phi, v);
      const x = s.target.x + v.dir.x * s.distance;
      const y = s.target.y + v.dir.y * s.distance;
      const z = s.target.z + v.dir.z * s.distance;
      return y < ground(x, z) + this.groundMargin;
    };
    // first lift the eye by looking down more steeply; if even straight down is not enough, back away
    for (let k = 0; k < 80 && s.phi > PHI_MIN + 1e-4 && under(); k++) s.phi = Math.max(PHI_MIN, s.phi - 0.025);
    for (let k = 0; k < 80 && s.distance < this.maxDistance && under(); k++) s.distance = Math.min(this.maxDistance, s.distance * 1.1 + 0.5);
    return s;
  }

  /** How far under and over the ground the point looked at may be, from this far away (feet). */
  _band(distance) {
    const b = this.bounds;
    const far = distance * TARGET_BAND;
    return { below: Math.max(b.below ?? 12, far), above: Math.max(b.above ?? 8, far) };
  }

  /** Put the camera where the state says. */
  apply() {
    const s = this._guard(this.state);
    const v = this._basis(s.theta, s.phi);
    const cam = this.camera;
    cam.position.set(s.target.x + v.dir.x * s.distance, s.target.y + v.dir.y * s.distance, s.target.z + v.dir.z * s.distance);
    cam.up.set(0, 1, 0);
    cam.lookAt(s.target);
    cam.near = Math.max(0.2, s.distance * 0.04);
    cam.far = s.distance + 650;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }

  setViewport(width, height, insets) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (insets) this.insets = { top: 0, right: 0, bottom: 0, left: 0, ...insets };
    const cam = this.camera;
    cam.aspect = this.width / this.height;
    const u = this._usable();
    const dx = u.cx - this.width / 2;
    const dy = u.cy - this.height / 2;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) cam.setViewOffset(this.width, this.height, -dx, -dy, this.width, this.height);
    else cam.clearViewOffset();
    this.apply();
  }

  /** Distance from which a box fits the usable part of the view, looking from (theta, phi). */
  fitDistance(box, theta, phi, margin = 1.1) {
    const pts = [];
    for (let i = 0; i < 8; i++) pts.push([i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] : box.min[1], i & 4 ? box.max[2] : box.min[2]]);
    const centre = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
    return this.fitPoints(pts, centre, theta, phi, margin);
  }

  /** Distance from which all the points are in the usable part of the view, looking at `centre` from (theta, phi). */
  fitPoints(points, centre, theta, phi, margin = 1.1) {
    const v = this._basis(theta, clamp(phi, PHI_MIN, PHI_MAX), { dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() });
    const u = this._usable();
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanV = (t * u.h) / this.height;
    const tanH = (t * u.w) / this.height;
    let d = 0;
    for (const p of points) {
      const x = p[0] - centre[0];
      const y = p[1] - centre[1];
      const z = p[2] - centre[2];
      const px = x * v.right.x + y * v.right.y + z * v.right.z;
      const py = x * v.up.x + y * v.up.y + z * v.up.z;
      const pz = x * v.dir.x + y * v.dir.y + z * v.dir.z;
      d = Math.max(d, Math.abs(px) / tanH + pz, Math.abs(py) / tanV + pz);
    }
    return clamp(d * margin, this.minDistance, this.maxDistance);
  }

  /**
   * Where to look from (theta, phi) so that the points sit in the middle of the usable part of the
   * view and fill it. fitPoints keeps a given centre in the middle of the picture, which leaves one
   * side emptier than the other for anything seen at a slant; this centres what is seen.
   * The distance is not held to maxDistance (the caller decides how far out is allowed).
   * `pivot` (optional, [x, y, z]): the middle of what is shown. The point looked at is then the
   * point of the picture's centre line nearest to it, so a turn by hand goes round the middle of
   * the thing and a zoom closes in on it.
   * @returns {{ target: number[], distance: number }}
   */
  fitView(points, theta, phi, margin = 1.1, pivot = null) {
    const v = this._basis(theta, clamp(phi, PHI_MIN, PHI_MAX), { dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() });
    const u = this._usable();
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanV = (t * u.h) / this.height / margin;
    const tanH = (t * u.w) / this.height / margin;
    // the points in the camera's own axes: across, up the screen, toward the eye
    const P = [];
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const p of points) {
      const q = [p[0] * v.right.x + p[1] * v.right.y + p[2] * v.right.z, p[0] * v.up.x + p[1] * v.up.y + p[2] * v.up.z, p[0] * v.dir.x + p[1] * v.dir.y + p[2] * v.dir.z];
      if (!q.every(Number.isFinite)) continue;
      P.push(q);
      for (let i = 0; i < 3; i++) {
        if (q[i] < lo[i]) lo[i] = q[i];
        if (q[i] > hi[i]) hi[i] = q[i];
      }
    }
    if (!P.length) return { target: this.state.target.toArray(), distance: this.state.distance };
    let ox = (lo[0] + hi[0]) / 2;
    let oy = (lo[1] + hi[1]) / 2;
    let d = 0; // of the eye along the view line, in the same axes
    for (let it = 0; it < 40; it++) {
      d = -Infinity;
      for (const q of P) d = Math.max(d, Math.abs(q[0] - ox) / tanH + q[2], Math.abs(q[1] - oy) / tanV + q[2]);
      d = Math.max(d, hi[2] + this.minDistance);
      // how far off the middle the picture sits, as seen: slide across until left and right (top and bottom) match
      const m = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, wx0: 1, wx1: 1, wy0: 1, wy1: 1 };
      for (const q of P) {
        const w = d - q[2];
        const sx = (q[0] - ox) / w;
        const sy = (q[1] - oy) / w;
        if (sx < m.x0) (m.x0 = sx), (m.wx0 = w);
        if (sx > m.x1) (m.x1 = sx), (m.wx1 = w);
        if (sy < m.y0) (m.y0 = sy), (m.wy0 = w);
        if (sy > m.y1) (m.y1 = sy), (m.wy1 = w);
      }
      const ex = (m.x0 + m.x1) / 2;
      const ey = (m.y0 + m.y1) / 2;
      if (Math.abs(ex) < tanH * 2e-4 && Math.abs(ey) < tanV * 2e-4) break;
      ox += (ex * (m.wx0 + m.wx1)) / 2;
      oy += (ey * (m.wy0 + m.wy1)) / 2;
    }
    // The point looked at can be anywhere on the line through the middle of the picture: the picture
    // is the same. It is put where _guard will leave it alone: over the middle of the site, and
    // either as near the given pivot as the line comes, or (no pivot) as near the ground as it
    // comes there. It is also the point a turn by hand goes round.
    const at = (k) => [v.right.x * ox + v.up.x * oy + v.dir.x * k, v.right.y * ox + v.up.y * oy + v.dir.y * k, v.right.z * ox + v.up.z * oy + v.dir.z * k];
    const k0 = (lo[2] + hi[2]) / 2;
    let k = k0;
    const surf = this.hooks.surfaceAt;
    if (surf) {
      const b = this.bounds;
      // the stretch of the line that is over the middle of the site
      let a = lo[2] - 2;
      let c = hi[2] + 2;
      const p0 = at(0);
      for (const i of [0, 2]) {
        const dirI = i === 0 ? v.dir.x : v.dir.z;
        if (Math.abs(dirI) < 1e-9) continue;
        const k1 = (b.min[i] - p0[i]) / dirI;
        const k2 = (b.max[i] - p0[i]) / dirI;
        a = Math.max(a, Math.min(k1, k2));
        c = Math.min(c, Math.max(k1, k2));
      }
      if (c >= a && pivot && pivot.every(Number.isFinite)) {
        // nearest the pivot, as long as _guard would leave the point alone from that far away
        const kp = pivot[0] * v.dir.x + pivot[1] * v.dir.y + pivot[2] * v.dir.z;
        let best = Infinity;
        const tryK = (kk) => {
          const p = at(kk);
          const f = p[1] - surf(p[0], p[2]);
          if (!Number.isFinite(f)) return;
          const band = this._band(Math.max(this.minDistance, d - kk));
          const off = Math.max(0, -f - (band.below - 2), f - (band.above - 2)) * 1e6 + Math.abs(kk - kp);
          if (off < best) (best = off), (k = kk);
        };
        tryK(clamp(kp, a, c));
        for (let i = 0; i <= 96; i++) tryK(a + ((c - a) * i) / 96);
      } else if (c >= a) {
        const below = (b.below ?? 12) - 2;
        const above = (b.above ?? 8) - 2;
        let best = Infinity;
        const tryK = (kk) => {
          const p = at(kk);
          const f = p[1] - surf(p[0], p[2]);
          if (!Number.isFinite(f)) return;
          const off = Math.max(0, -f - below, f - above) * 1e6 + Math.abs(f) + Math.abs(kk - k0) * 0.01;
          if (off < best) (best = off), (k = kk);
        };
        tryK(clamp(k0, a, c));
        for (let i = 0; i <= 64; i++) tryK(a + ((c - a) * i) / 64);
      }
    }
    return { target: at(k), distance: Math.max(this.minDistance, d - k) };
  }

  // ------------------------------------------------------------ programmatic
  /** Move to a new state. Missing fields keep their current (or already planned) value. */
  goTo(goal, { animate = true, duration = 650 } = {}) {
    const base = this._tween ? this._tween.to : this.state;
    const to = {
      target: (goal.target ? new THREE.Vector3().fromArray(goal.target.toArray ? goal.target.toArray() : goal.target) : base.target.clone()),
      distance: goal.distance ?? base.distance,
      theta: goal.theta ?? base.theta,
      phi: goal.phi ?? base.phi,
    };
    this._coast = false;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce || duration <= 0) {
      this._tween = null;
      this.state.target.copy(to.target);
      this.state.distance = to.distance;
      this.state.theta = to.theta;
      this.state.phi = to.phi;
      this.apply();
      this._changed();
      this._settleSoon();
      return;
    }
    const from = { target: this.state.target.clone(), distance: this.state.distance, theta: this.state.theta, phi: this.state.phi };
    this._tween = { from, to, t: 0, duration };
    this._changed();
  }

  /** The state the camera is heading for (or is in). */
  goal() {
    return this._tween ? this._tween.to : this.state;
  }

  get busy() {
    return !!this._tween || this._coast || this._pointers.size > 0;
  }

  /** Advance animations. @returns {boolean} true while something is still moving */
  update(dtMs) {
    let moving = false;
    if (this._tween) {
      const tw = this._tween;
      tw.t = Math.min(1, tw.t + dtMs / tw.duration);
      const e = ease(tw.t);
      const s = this.state;
      s.target.lerpVectors(tw.from.target, tw.to.target, e);
      // distance eases in log space: an even zoom
      s.distance = Math.exp(Math.log(tw.from.distance) + (Math.log(tw.to.distance) - Math.log(tw.from.distance)) * e);
      s.theta = tw.from.theta + wrapAngle(tw.to.theta - tw.from.theta) * e;
      s.phi = tw.from.phi + (tw.to.phi - tw.from.phi) * e;
      this.apply();
      if (tw.t >= 1) {
        this._tween = null;
        this._settleSoon();
      } else moving = true;
    } else if (this._coast) {
      const v = this._vel;
      const k = Math.exp(-dtMs / 260);
      const dt = Math.min(dtMs, 50);
      this.state.theta += v.theta * dt;
      this.state.phi += v.phi * dt;
      if (v.panX || v.panY) this._pan(v.panX * dt, v.panY * dt);
      v.theta *= k;
      v.phi *= k;
      v.panX *= k;
      v.panY *= k;
      this.apply();
      if (Math.abs(v.theta) + Math.abs(v.phi) < 0.00002 && Math.abs(v.panX) + Math.abs(v.panY) < 0.004) {
        this._coast = false;
        this._settleSoon();
      } else moving = true;
    }
    return moving;
  }

  _changed() {
    if (this.hooks.onChange) this.hooks.onChange();
  }
  _settleSoon() {
    clearTimeout(this._settleTimer);
    this._settleTimer = setTimeout(() => {
      if (!this.busy && this.hooks.onSettle) this.hooks.onSettle();
    }, 140);
  }

  // ------------------------------------------------------------- gestures
  _worldPerPx() {
    return (2 * this.state.distance * Math.tan((this.camera.fov * Math.PI) / 360)) / this.height;
  }
  _pan(dxPx, dyPx) {
    const v = this._basis(this.state.theta, this.state.phi);
    const k = this._worldPerPx();
    this.state.target.addScaledVector(v.right, -dxPx * k).addScaledVector(v.up, dyPx * k);
  }
  _zoomAt(px, py, factor) {
    const s = this.state;
    const d0 = s.distance;
    const d1 = clamp(d0 * factor, this.minDistance, this.maxDistance);
    const f = d1 / d0;
    if (f === 1) return;
    const u = this._usable();
    const v = this._basis(s.theta, s.phi);
    const k = this._worldPerPx();
    // The eye moves along the line of sight through the pointer, so what is under the pointer stays
    // under it. The point looked at closes in on the land under the pointer (t: how far along that
    // line the land is, 1 = as far as the point looked at): zoomed right in, it is on the thing
    // zoomed in on, not somewhere behind it under the ground.
    const ax = (px - u.cx) * k;
    const ay = -(py - u.cy) * k;
    const t = this._landAlong(ax, ay, v, d0);
    s.target
      .addScaledVector(v.right, ax * t * (1 - f))
      .addScaledVector(v.up, ay * t * (1 - f))
      .addScaledVector(v.dir, d0 * (1 - t) * (1 - f));
    s.distance = d1;
  }
  /**
   * Where the line of sight through a point of the screen meets the land. The point is given by
   * its offsets (ax, ay, in feet) from the point looked at, across and up the screen.
   * @returns {number} how far along the line from the eye, 1 = level with the point looked at
   *   (also when the line meets no land: the sky, or beyond the edge of the site)
   */
  _landAlong(ax, ay, v, d0) {
    const ground = this.hooks.groundAt;
    if (!ground) return 1;
    const T = this.state.target;
    const ex = T.x + v.dir.x * d0;
    const ey = T.y + v.dir.y * d0;
    const ez = T.z + v.dir.z * d0;
    const rx = v.right.x * ax + v.up.x * ay - v.dir.x * d0;
    const ry = v.right.y * ax + v.up.y * ay - v.dir.y * d0;
    const rz = v.right.z * ax + v.up.z * ay - v.dir.z * d0;
    const under = (q) => ey + ry * q < ground(ex + rx * q, ez + rz * q);
    const N = 80;
    const far = 4;
    let lo = 0;
    for (let i = 1; i <= N; i++) {
      // even steps as seen from the eye: fine near it, coarser far off
      const q = (far * i) / (N + (N - i) * (far - 1));
      if (under(q)) {
        let hi = q;
        for (let j = 0; j < 12; j++) {
          const m = (lo + hi) / 2;
          if (under(m)) hi = m;
          else lo = m;
        }
        return clamp(hi, 0.02, far);
      }
      lo = q;
    }
    return 1;
  }
  _local(e) {
    const r = this.dom.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _bind() {
    const dom = this.dom;
    const opts = { passive: false };
    this._onDown = (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse' && e.button > 2) return;
      const p = this._local(e);
      try {
        dom.setPointerCapture(e.pointerId);
      } catch (err) {
        /* not capturable: fine */
      }
      this._tween = null;
      this._coast = false;
      this._vel.theta = this._vel.phi = this._vel.panX = this._vel.panY = 0;
      const pan = e.pointerType === 'mouse' && (e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey || e.metaKey);
      this._pointers.set(e.pointerId, { x: p.x, y: p.y, pan });
      if (this._pointers.size === 1) {
        this._tap = { x: p.x, y: p.y, t: stamp(e), target: e.target, id: e.pointerId };
        this._moved = false;
      } else {
        this._tap = null;
        this._pinch = this._pinchInfo();
      }
      this._lastMoveTime = performance.now();
      this._changed();
    };
    this._onMove = (e) => {
      const rec = this._pointers.get(e.pointerId);
      if (!rec) return;
      const p = this._local(e);
      const dx = p.x - rec.x;
      const dy = p.y - rec.y;
      const now = performance.now();
      const dt = Math.max(1, now - this._lastMoveTime);
      if (this._pointers.size === 1) {
        if (this._tap && Math.hypot(p.x - this._tap.x, p.y - this._tap.y) > TAP_MOVE) {
          this._tap = null;
          this._moved = true;
        }
        if (this._tap) return; // still a tap: do not turn the model for a shaky finger
        rec.x = p.x;
        rec.y = p.y;
        const v = this._vel;
        if (rec.pan) {
          this._pan(dx, dy);
          v.panX = v.panX * 0.5 + (dx / dt) * 0.5;
          v.panY = v.panY * 0.5 + (dy / dt) * 0.5;
          v.theta = v.phi = 0;
        } else {
          const dTheta = -dx * ROTATE_PER_PX;
          const dPhi = -dy * ROTATE_PER_PX;
          this.state.theta += dTheta;
          this.state.phi = clamp(this.state.phi + dPhi, PHI_MIN, PHI_MAX);
          v.theta = v.theta * 0.5 + (dTheta / dt) * 0.5;
          v.phi = v.phi * 0.5 + (dPhi / dt) * 0.5;
          v.panX = v.panY = 0;
        }
      } else if (this._pointers.size === 2) {
        rec.x = p.x;
        rec.y = p.y;
        const now2 = this._pinchInfo();
        const was = this._pinch || now2;
        if (was.dist > 4 && now2.dist > 4) this._zoomAt(now2.cx, now2.cy, was.dist / now2.dist);
        this._pan(now2.cx - was.cx, now2.cy - was.cy);
        this._pinch = now2;
        this._vel.theta = this._vel.phi = this._vel.panX = this._vel.panY = 0;
      } else {
        rec.x = p.x;
        rec.y = p.y;
      }
      this._lastMoveTime = now;
      this.userMoved = true;
      this.apply();
      this._changed();
    };
    this._onUp = (e) => {
      const rec = this._pointers.get(e.pointerId);
      if (!rec) return;
      this._pointers.delete(e.pointerId);
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch (err) {
        /* already released */
      }
      const now = performance.now();
      if (this._pointers.size === 0) {
        const tap = this._tap;
        this._tap = null;
        // Taps are timed by when the finger touched (the event's own time), not by when the page got
        // round to it: the first tap of a double tap can open a panel, which takes a slow phone a while.
        const at = stamp(e);
        if (tap && e.type === 'pointerup' && at - tap.t < TAP_TIME) {
          const last = this._lastTap;
          const info = { x: tap.x, y: tap.y, target: tap.target, event: e };
          if (last && at - last.t < DOUBLE_TIME && Math.hypot(tap.x - last.x, tap.y - last.y) < DOUBLE_MOVE) {
            this._lastTap = null;
            if (this.hooks.onDoubleTap) this.hooks.onDoubleTap(info);
          } else {
            this._lastTap = { x: tap.x, y: tap.y, t: at };
            if (this.hooks.onTap) this.hooks.onTap(info);
          }
          this._settleSoon();
        } else {
          const v = this._vel;
          const fresh = now - this._lastMoveTime < 70;
          const speed = Math.abs(v.theta) + Math.abs(v.phi) + (Math.abs(v.panX) + Math.abs(v.panY)) * 0.002;
          if (fresh && this._moved && speed > 0.0003) {
            // gentle: carry on at a part of the release speed
            v.theta *= 0.7;
            v.phi *= 0.7;
            v.panX *= 0.7;
            v.panY *= 0.7;
            this._coast = true;
          } else this._settleSoon();
        }
      } else {
        this._pinch = this._pointers.size === 2 ? this._pinchInfo() : null;
        this._moved = true;
      }
      this._changed();
    };
    this._onWheel = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      const p = this._local(e);
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= 400;
      dy = clamp(dy, -240, 240);
      const k = e.ctrlKey ? 0.012 : 0.0016; // ctrl + wheel is how a trackpad pinch arrives
      this._tween = null;
      this._coast = false;
      this._zoomAt(p.x, p.y, Math.exp(dy * k));
      this.userMoved = true;
      this.apply();
      this._changed();
      this._settleSoon();
    };
    this._onContext = (e) => e.preventDefault();
    dom.addEventListener('pointerdown', this._onDown, opts);
    dom.addEventListener('pointermove', this._onMove, opts);
    dom.addEventListener('pointerup', this._onUp, opts);
    dom.addEventListener('pointercancel', this._onUp, opts);
    dom.addEventListener('wheel', this._onWheel, opts);
    dom.addEventListener('contextmenu', this._onContext);
  }

  _pinchInfo() {
    const pts = [...this._pointers.values()];
    const a = pts[0];
    const b = pts[1] || pts[0];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  getState() {
    const s = this.goal();
    return { target: [s.target.x, s.target.y, s.target.z], distance: s.distance, theta: s.theta, phi: s.phi };
  }

  dispose() {
    const dom = this.dom;
    clearTimeout(this._settleTimer);
    dom.removeEventListener('pointerdown', this._onDown);
    dom.removeEventListener('pointermove', this._onMove);
    dom.removeEventListener('pointerup', this._onUp);
    dom.removeEventListener('pointercancel', this._onUp);
    dom.removeEventListener('wheel', this._onWheel);
    dom.removeEventListener('contextmenu', this._onContext);
  }
}

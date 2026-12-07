// Tests of the camera rig's own sums (no browser, no picture): where a whole-site view looks,
// what a zoom at the pointer keeps still, and how far from the ground the point looked at may be.
// Run: npx vitest run tests/viewer-rig.test.js
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CameraRig } from '../src/viewer/rig.js';

const dom = { addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {}, releasePointerCapture() {} };
// a hillside falling toward +z, with a block of ground 230 ft by 265 ft and deep under it (the middle of the picture is then well under the grass)
const ground = (x, z) => -0.2 * (z - 17.5);
const RECT = { x0: -115, x1: 115, z0: -115, z1: 150 };
const inRect = (x, z) => x >= RECT.x0 && x <= RECT.x1 && z >= RECT.z0 && z <= RECT.z1;
function blockPoints() {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    for (let j = 0; j <= 10; j++) {
      const x = RECT.x0 + ((RECT.x1 - RECT.x0) * i) / 10;
      const z = RECT.z0 + ((RECT.z1 - RECT.z0) * j) / 10;
      pts.push([x, ground(x, z), z]);
      if (i === 0 || j === 0 || i === 10 || j === 10) pts.push([x, -70, z]);
    }
  }
  return pts;
}
const PIVOT = [0, ground(0, 17.5), 17.5];
function makeRig(width, height, insets = { top: 100, right: 0, bottom: 60, left: 0 }) {
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.5, 4000);
  const rig = new CameraRig(camera, dom, { surfaceAt: ground, groundAt: (x, z) => (inRect(x, z) ? ground(x, z) : -Infinity) });
  rig.bounds = { min: [-69, -120, -62], max: [69, 60, 97], below: 12, above: 8 };
  rig.maxDistance = 5000;
  rig.setViewport(width, height, insets);
  return rig;
}
const DIRS = { '3d': [-0.87, 1.15], side: [-Math.PI / 2, 1.33], front: [0, 1.26], top: [0, 0.001] };
const SCREENS = { 'phone upright': [412, 915], 'phone on its side': [915, 412], desktop: [1280, 800] };
/** Where a point of the world is on the screen, in px. */
function onScreen(rig, p) {
  const v = new THREE.Vector3(p[0], p[1], p[2]).project(rig.camera);
  return [(v.x * 0.5 + 0.5) * rig.width, (-v.y * 0.5 + 0.5) * rig.height];
}
const eyeOf = (to, theta, phi) => {
  const sp = Math.sin(phi);
  return [to.target[0] + sp * Math.sin(theta) * to.distance, to.target[1] + Math.cos(phi) * to.distance, to.target[2] + sp * Math.cos(theta) * to.distance];
};

describe('whole-site views', () => {
  it('look at the middle of the block, whatever the shape of the screen, with the same picture', () => {
    const pts = blockPoints();
    for (const [screen, [w, h]] of Object.entries(SCREENS)) {
      const rig = makeRig(w, h);
      for (const [name, [theta, phi]] of Object.entries(DIRS)) {
        const plain = rig.fitView(pts, theta, phi, 1.04);
        const to = rig.fitView(pts, theta, phi, 1.04, PIVOT);
        // the same eye: the picture is the one the fit worked out, only the point looked at moved along its centre line
        const a = eyeOf(plain, theta, phi);
        const b = eyeOf(to, theta, phi);
        for (let i = 0; i < 3; i++) expect(b[i], `${screen} ${name} eye`).toBeCloseTo(a[i], 6);
        // near the middle of the block, not out at its edge: a turn by hand goes round the block
        const off = Math.hypot(to.target[0] - PIVOT[0], to.target[2] - PIVOT[2]);
        expect(off, `${screen} ${name}: ${off.toFixed(1)} ft from the middle`).toBeLessThan(30);
        // and the guard leaves it where it was put (else the picture would slide off centre)
        rig.goTo({ target: to.target, distance: to.distance, theta, phi }, { animate: false });
        const s = rig.getState();
        for (let i = 0; i < 3; i++) expect(s.target[i], `${screen} ${name} guard`).toBeCloseTo(to.target[i], 6);
        expect(s.distance).toBeCloseTo(to.distance, 6);
        // the block fills the free part of the screen and stays inside it
        const u = rig._usable();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const p of pts) {
          const q = onScreen(rig, p);
          x0 = Math.min(x0, q[0]);
          x1 = Math.max(x1, q[0]);
          y0 = Math.min(y0, q[1]);
          y1 = Math.max(y1, q[1]);
        }
        expect(x0).toBeGreaterThan(u.cx - u.w / 2 - 1);
        expect(x1).toBeLessThan(u.cx + u.w / 2 + 1);
        expect(y0).toBeGreaterThan(u.cy - u.h / 2 - 1);
        expect(y1).toBeLessThan(u.cy + u.h / 2 + 1);
        expect(Math.abs((x0 + x1) / 2 - u.cx), `${screen} ${name} centred across`).toBeLessThan(2);
        expect(Math.abs((y0 + y1) / 2 - u.cy), `${screen} ${name} centred up and down`).toBeLessThan(2);
      }
    }
  });
});

describe('zooming at the pointer', () => {
  it('keeps the land under the pointer under the pointer, and closes in on it', () => {
    const pts = blockPoints();
    const box = [3, ground(3, 25), 25]; // a thing on the ground near the works
    for (const [screen, [w, h]] of Object.entries(SCREENS)) {
      for (const [name, [theta, phi]] of Object.entries(DIRS)) {
        const rig = makeRig(w, h);
        const to = rig.fitView(pts, theta, phi, 1.04, PIVOT);
        rig.goTo({ target: to.target, distance: to.distance, theta, phi }, { animate: false });
        const at = onScreen(rig, box);
        for (let i = 0; i < 11; i++) {
          rig._zoomAt(at[0], at[1], Math.exp(-120 * 0.0016));
          rig.apply();
        }
        const now = onScreen(rig, box);
        const s = rig.getState();
        expect(to.distance / s.distance).toBeGreaterThan(8);
        expect(Math.hypot(now[0] - at[0], now[1] - at[1]), `${screen} ${name}: the box moved off the pointer`).toBeLessThan(3);
        // the point looked at has come to the box: the next turn by hand goes round it
        expect(Math.hypot(s.target[0] - box[0], s.target[1] - box[1], s.target[2] - box[2]), `${screen} ${name}`).toBeLessThan(to.distance / 8 + 1);
        // and back out again the same way
        for (let i = 0; i < 11; i++) {
          rig._zoomAt(at[0], at[1], Math.exp(120 * 0.0016));
          rig.apply();
        }
        const back = onScreen(rig, box);
        expect(Math.hypot(back[0] - at[0], back[1] - at[1]), `${screen} ${name}: out again`).toBeLessThan(3);
      }
    }
  });

  it('with no land under the pointer (the sky), zooms as before: about the point looked at', () => {
    const rig = makeRig(1280, 800);
    rig.goTo({ target: [0, 0, 17.5], distance: 300, theta: 0, phi: 1.5 }, { animate: false });
    const v = rig._basis(rig.state.theta, rig.state.phi);
    expect(rig._landAlong(0, 250, v, rig.state.distance)).toBe(1); // well above the skyline
    expect(rig._landAlong(0, -30, v, rig.state.distance)).toBeLessThan(1); // the slope in front
  });
});

describe('the point looked at', () => {
  it('is held near the ground close in, and may be deeper only in step with the distance', () => {
    const rig = makeRig(412, 915);
    rig.goTo({ target: [0, -80, 17.5], distance: 40, theta: -0.8, phi: 1 }, { animate: false });
    expect(rig.getState().target[1]).toBeCloseTo(ground(0, 17.5) - 12, 6);
    rig.goTo({ target: [0, 80, 17.5], distance: 40, theta: -0.8, phi: 1 }, { animate: false });
    expect(rig.getState().target[1]).toBeCloseTo(ground(0, 17.5) + 8, 6);
    rig.goTo({ target: [0, -30, 17.5], distance: 500, theta: -0.8, phi: 1 }, { animate: false });
    expect(rig.getState().target[1]).toBeCloseTo(-30, 6); // the middle of a block seen whole is under the grass
    rig.goTo({ target: [0, -300, 17.5], distance: 500, theta: -0.8, phi: 1 }, { animate: false });
    const deep = ground(0, 17.5) - rig.getState().target[1];
    expect(deep).toBeGreaterThan(12);
    expect(deep).toBeLessThan(500 * 0.2); // never so far that the land leaves the screen
  });
});

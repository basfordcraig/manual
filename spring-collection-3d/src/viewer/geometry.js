// Body mesh (positions + index) -> render geometry.
//  - creased normals: smooth across gentle folds, sharp across hard ones;
//  - pattern coordinates in feet, taken from the two axes a face is most square to,
//    so a pattern keeps its size on every face and "level" patterns stay level;
//  - crease lines for the subtle edge drawing.

import * as THREE from 'three';

/**
 * @param {Float32Array} positions xyz
 * @param {Uint32Array|number[]} index triangles
 * @param {object} [o] { crease: degrees, uvMode: 'box'|'pipe', triangles: Uint32Array (subset, by triangle number) }
 * @returns {THREE.BufferGeometry} non-indexed, with position, normal, uv
 */
export function buildSurfaceGeometry(positions, index, o = {}) {
  const creaseCos = Math.cos(((o.crease ?? 40) * Math.PI) / 180);
  const pipe = o.uvMode === 'pipe';
  const nV = positions.length / 3;
  const nT = index.length / 3;
  const fn = new Float32Array(nT * 3); // area-weighted
  const fu = new Float32Array(nT * 3); // unit
  for (let f = 0; f < nT; f++) {
    const a = index[3 * f] * 3;
    const b = index[3 * f + 1] * 3;
    const c = index[3 * f + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    fn[3 * f] = nx;
    fn[3 * f + 1] = ny;
    fn[3 * f + 2] = nz;
    if (l > 1e-12) {
      fu[3 * f] = nx / l;
      fu[3 * f + 1] = ny / l;
      fu[3 * f + 2] = nz / l;
    }
  }
  // faces around each vertex
  const start = new Uint32Array(nV + 1);
  for (let i = 0; i < index.length; i++) start[index[i] + 1]++;
  for (let v = 0; v < nV; v++) start[v + 1] += start[v];
  const fill = start.slice(0, nV);
  const adj = new Uint32Array(index.length);
  for (let f = 0; f < nT; f++) {
    for (let c = 0; c < 3; c++) adj[fill[index[3 * f + c]]++] = f;
  }
  const subset = o.triangles || null;
  const count = subset ? subset.length : nT;
  const pos = new Float32Array(count * 9);
  const nrm = new Float32Array(count * 9);
  const uv = new Float32Array(count * 6);
  for (let k = 0; k < count; k++) {
    const f = subset ? subset[k] : k;
    const fx = fu[3 * f];
    const fy = fu[3 * f + 1];
    const fz = fu[3 * f + 2];
    const ax = Math.abs(fx);
    const ay = Math.abs(fy);
    const az = Math.abs(fz);
    const axis = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
    for (let c = 0; c < 3; c++) {
      const v = index[3 * f + c];
      const px = positions[3 * v];
      const py = positions[3 * v + 1];
      const pz = positions[3 * v + 2];
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (let j = start[v]; j < start[v + 1]; j++) {
        const g = adj[j];
        if (g === f || fx * fu[3 * g] + fy * fu[3 * g + 1] + fz * fu[3 * g + 2] >= creaseCos) {
          sx += fn[3 * g];
          sy += fn[3 * g + 1];
          sz += fn[3 * g + 2];
        }
      }
      let l = Math.hypot(sx, sy, sz);
      if (!(l > 1e-12)) {
        sx = fx;
        sy = fy || 1;
        sz = fz;
        l = Math.hypot(sx, sy, sz) || 1;
      }
      const o9 = 9 * k + 3 * c;
      pos[o9] = px;
      pos[o9 + 1] = py;
      pos[o9 + 2] = pz;
      nrm[o9] = sx / l;
      nrm[o9 + 1] = sy / l;
      nrm[o9 + 2] = sz / l;
      const o6 = 6 * k + 2 * c;
      if (pipe) {
        uv[o6] = px + py;
        uv[o6 + 1] = pz;
      } else if (axis === 1) {
        uv[o6] = px;
        uv[o6 + 1] = pz;
      } else if (axis === 0) {
        uv[o6] = pz;
        uv[o6 + 1] = py;
      } else {
        uv[o6] = px;
        uv[o6 + 1] = py;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Crease lines of a closed mesh: every edge whose two faces meet at more than `deg`.
 * With skipKnife, edges where a layer feathers out (faces back to back) are left out.
 * @returns {Float32Array} line segments (xyz, xyz, ...)
 */
export function buildEdgeSegments(positions, index, deg = 35, skipKnife = false) {
  const cosT = Math.cos((deg * Math.PI) / 180);
  const cosKnife = skipKnife ? -0.9 : -2; // a layer thinning out to nothing is not an edge worth a line
  const nV = positions.length / 3;
  const nT = index.length / 3;
  const fu = new Float32Array(nT * 3);
  const flat = new Uint8Array(nT);
  for (let f = 0; f < nT; f++) {
    const a = index[3 * f] * 3;
    const b = index[3 * f + 1] * 3;
    const c = index[3 * f + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-10) {
      fu[3 * f] = nx / l;
      fu[3 * f + 1] = ny / l;
      fu[3 * f + 2] = nz / l;
    } else flat[f] = 1; // a sliver: it never makes a crease
  }
  const open = new Map();
  const out = [];
  const emit = (a, b) => {
    out.push(positions[3 * a], positions[3 * a + 1], positions[3 * a + 2], positions[3 * b], positions[3 * b + 1], positions[3 * b + 2]);
  };
  for (let f = 0; f < nT; f++) {
    for (let c = 0; c < 3; c++) {
      const a = index[3 * f + c];
      const b = index[3 * f + ((c + 1) % 3)];
      if (a === b) continue;
      const key = a < b ? a * nV + b : b * nV + a;
      const g = open.get(key);
      if (g === undefined) {
        open.set(key, f);
        continue;
      }
      open.delete(key);
      if (flat[f] || flat[g]) continue;
      const d = fu[3 * f] * fu[3 * g] + fu[3 * f + 1] * fu[3 * g + 1] + fu[3 * f + 2] * fu[3 * g + 2];
      if (d < cosT && d > cosKnife) emit(a, b);
    }
  }
  return new Float32Array(out);
}

export function lineGeometry(segments) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(segments, 3));
  return g;
}

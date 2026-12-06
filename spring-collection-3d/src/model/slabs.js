// Heightfield slab bodies: a slab is the solid between a lower and an upper
// height on the shared plan triangulation. Every slab comes out as a closed,
// consistently outward-wound manifold:
//  - where the thickness is zero the top and bottom share one vertex (pinch-out);
//  - pinched vertices are split per fan of triangles, so no edge is ever shared
//    by more than two triangles;
//  - the site boundary is closed with a skirt.
// Pure.

/**
 * @param {object} mesh from buildPlanMesh
 * @param {Float64Array} lo lower height per plan vertex
 * @param {Float64Array} hi upper height per plan vertex
 * @param {number} [tol] thickness below this counts as zero
 * @returns {{positions:Float32Array, index:Uint32Array}|null}
 */
export function buildSlab(mesh, lo, hi, tol = 2e-4) {
  const { tris, halfedges, px, pz, flip, n } = mesh;
  const nT = tris.length / 3;
  const thick = new Uint8Array(n);
  let any = false;
  for (let v = 0; v < n; v++) {
    if (hi[v] - lo[v] > tol) {
      thick[v] = 1;
      any = true;
    }
  }
  if (!any) return null;
  const emitted = new Uint8Array(nT);
  let nEm = 0;
  for (let t = 0; t < nT; t++) {
    if (thick[tris[3 * t]] || thick[tris[3 * t + 1]] || thick[tris[3 * t + 2]]) {
      emitted[t] = 1;
      nEm++;
    }
  }
  const next = (e) => (e % 3 === 2 ? e - 2 : e + 1);

  // union-find over triangle corners, used only for pinched vertices
  const parent = new Int32Array(tris.length);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let e = 0; e < tris.length; e++) {
    const o = halfedges[e];
    if (o < e) continue; // hull (-1) or already handled
    if (!emitted[(e / 3) | 0] || !emitted[(o / 3) | 0]) continue;
    const a = tris[e];
    const b = tris[next(e)];
    // corner of a in this triangle: e; in the opposite triangle: next(o)
    if (!thick[a] && thick[b]) union(e, next(o));
    if (!thick[b] && thick[a]) union(next(e), o);
  }

  const topId = new Int32Array(n).fill(-1);
  const botId = new Int32Array(n).fill(-1);
  const cornerId = new Int32Array(tris.length).fill(-1);
  const pos = [];
  const idx = [];
  const alloc = (v, y) => {
    pos.push(px[v], y, pz[v]);
    return pos.length / 3 - 1;
  };
  const ids = (e) => {
    const v = tris[e];
    if (thick[v]) {
      if (topId[v] < 0) {
        topId[v] = alloc(v, hi[v]);
        botId[v] = alloc(v, lo[v]);
      }
      return [topId[v], botId[v]];
    }
    const r = find(e);
    if (cornerId[r] < 0) cornerId[r] = alloc(v, lo[v]);
    return [cornerId[r], cornerId[r]];
  };
  for (let t = 0; t < nT; t++) {
    if (!emitted[t]) continue;
    const e0 = 3 * t;
    const A = ids(e0);
    const B = ids(e0 + 1);
    const C = ids(e0 + 2);
    if (!flip) {
      idx.push(A[0], B[0], C[0], C[1], B[1], A[1]);
    } else {
      idx.push(A[0], C[0], B[0], B[1], C[1], A[1]);
    }
    // skirt on the site boundary
    for (let c = 0; c < 3; c++) {
      const e = e0 + c;
      if (halfedges[e] !== -1) continue;
      const P = c === 0 ? A : c === 1 ? B : C;
      const Q = c === 0 ? B : c === 1 ? C : A;
      const pT = P[0] !== P[1];
      const qT = Q[0] !== Q[1];
      if (!pT && !qT) continue;
      // top triangle runs P -> Q (or Q -> P when flipped); the skirt runs the other way
      if (!flip) {
        if (pT && qT) idx.push(Q[0], P[0], P[1], Q[0], P[1], Q[1]);
        else if (pT) idx.push(Q[0], P[0], P[1]);
        else idx.push(Q[0], P[0], Q[1]);
      } else {
        if (pT && qT) idx.push(P[0], Q[0], Q[1], P[0], Q[1], P[1]);
        else if (pT) idx.push(P[0], Q[0], P[1]);
        else idx.push(P[0], Q[0], Q[1]);
      }
    }
  }
  if (!idx.length) return null;
  return { positions: Float32Array.from(pos), index: Uint32Array.from(idx), planTriangles: nEm };
}

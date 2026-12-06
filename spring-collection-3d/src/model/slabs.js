// Heightfield slab bodies: a slab is the solid between a lower and an upper
// height on the shared plan triangulation. Every slab comes out as a closed,
// consistently outward-wound manifold:
//  - where the thickness is zero the top and bottom share one vertex (pinch-out);
//  - pinched vertices are split per fan of triangles, so no edge is ever shared
//    by more than two triangles;
//  - the site boundary is closed with a skirt.
// Pure.

/** A layer thinner than this (about 1/16 in) is not drawn: its top and bottom share one vertex. */
export const SLAB_TOL = 0.005;

/**
 * The layers that are there in a build state, as [lower, upper] names of
 * layout.stackAt. Used to make the plan mesh follow the edge of each layer.
 * The others are not bodies: where the ditch is dug, where anything is dug
 * below the ground (rims of the cut and the channel), and the toe of the mound.
 */
export function activeLayers(st) {
  const out = [['nLo', 'nHi']];
  if (st.gravel) out.push(['gLo', 'gHi']);
  if (st.wall && (st.demo === 'pipeBlocked' || st.pipeOpen === false)) out.push(['wLo', 'wHi']);
  if (st.clayCap) out.push(['cLo', 'cHi']);
  if (st.fillLower) out.push(['flLo', 'flHi']);
  if (st.membrane2) out.push(['m2Lo', 'm2Hi']);
  if (st.fillTop) out.push(['ftLo', 'ftHi']);
  if (st.pad && st.box) out.push(['pLo', 'pHi']);
  if (st.ditch) out.push(['bLo', 'bHi'], ['od', 'o']);
  out.push(['nat', 'od']);
  // where the bank comes up through the top of the first membrane (the layers above start there)
  if (st.membrane1 && (st.clayCap || st.fillLower)) out.push(['m1Hi', 'overM1']);
  // the crest of the temporary face of the fill, where the fill stops at the open channel
  if ((st.fillLower || st.fillTop) && st.channel && st.channel !== 'none') out.push(['od', 'mTop']);
  return out;
}

/**
 * @param {object} mesh from buildPlanMesh
 * @param {Float64Array} lo lower height per plan vertex
 * @param {Float64Array} hi upper height per plan vertex
 * @param {number} [tol] thickness below this counts as zero
 * @returns {{positions:Float32Array, index:Uint32Array}|null}
 */
export function buildSlab(mesh, lo, hi, tol = SLAB_TOL) {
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
  const next = (e) => (e % 3 === 2 ? e - 2 : e + 1);
  const emitted = new Uint8Array(nT);
  const parent = new Int32Array(tris.length);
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
  // A lone edge where the slab pinches to nothing while it is thick all round
  // would be shared by four faces. Such an edge gets a hair of thickness at one
  // end (bumped), and the grouping is done again.
  let bumped = null;
  let nEm = 0;
  for (let pass = 0; pass < 12; pass++) {
    emitted.fill(0);
    nEm = 0;
    for (let t = 0; t < nT; t++) {
      if (thick[tris[3 * t]] || thick[tris[3 * t + 1]] || thick[tris[3 * t + 2]]) {
        emitted[t] = 1;
        nEm++;
      }
    }
    // union-find over triangle corners, used only for pinched vertices
    for (let i = 0; i < parent.length; i++) parent[i] = i;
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
    let conflicts = 0;
    for (let e = 0; e < tris.length; e++) {
      const o = halfedges[e];
      if (o < e) continue;
      if (!emitted[(e / 3) | 0] || !emitted[(o / 3) | 0]) continue;
      const a = tris[e];
      const b = tris[next(e)];
      if (thick[a] || thick[b]) continue;
      if (find(e) === find(next(o)) && find(next(e)) === find(o)) {
        if (!bumped) bumped = new Uint8Array(n);
        bumped[a] = 1;
        thick[a] = 1;
        conflicts++;
      }
    }
    if (!conflicts) break;
  }
  const BUMP = 5 * tol;
  const hiAt = (v) => (bumped && bumped[v] ? lo[v] + BUMP : hi[v]);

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
        topId[v] = alloc(v, hiAt(v));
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

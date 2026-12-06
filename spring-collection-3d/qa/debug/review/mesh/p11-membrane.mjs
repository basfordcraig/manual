// Probe 11: membranes against the finished surface (poke-through) and thin-film area of slabs (z-fight at distance).
import { build, stateOf } from './meshlib.mjs';
for (const s of ['4-8', '4-11', 'final']) {
  const m = build(stateOf(s), undefined, { flows: false });
  const L = m.layout; const st = {};
  for (const id of ['membrane1', 'membrane2']) {
    const b = m.bodies.find((x) => x.id === id); if (!b) continue;
    const p = b.positions; let minCover = Infinity, at = null, above = 0;
    for (let i = 0; i < p.length; i += 3) { L.stackAt(p[i], p[i + 2], st); const c = st.top - p[i + 1]; if (c < minCover) { minCover = c; at = [p[i], p[i + 1], p[i + 2]]; } if (c < -1e-4) above++; }
    console.log(`[${s}] ${id}: least cover over any vertex ${minCover.toFixed(4)} ft at [${at.map((v) => v.toFixed(2))}], vertices above the surface ${above}`);
  }
}
// thin film: top faces of a slab whose thickness is under 0.01 ft at all three vertices (these fight with the body below at site distance)
{
  const m = build(stateOf('final'), undefined, { flows: false });
  const L = m.layout; const st = {};
  const KEYS = { native: ['nLo', 'nHi'], gravel: ['gLo', 'gHi'], clayCap: ['cLo', 'cHi'], fillLower: ['flLo', 'flHi'], fillTop: ['ftLo', 'ftHi'], boxPad: ['pLo', 'pHi'], berm: ['bLo', 'bHi'] };
  for (const [id, [lo, hi]] of Object.entries(KEYS)) {
    const b = m.bodies.find((x) => x.id === id); if (!b) continue;
    const p = b.positions, ix = b.index; let n = 0, area = 0, big = 0; let at = null;
    for (let t = 0; t < ix.length; t += 3) {
      const v = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3];
      const ny = (p[v[1] + 2] - p[v[0] + 2]) * (p[v[2]] - p[v[0]]) - (p[v[1]] - p[v[0]]) * (p[v[2] + 2] - p[v[0] + 2]);
      if (!(ny > 1e-12)) continue;
      let mx = 0; for (const a of v) { L.stackAt(p[a], p[a + 2], st); mx = Math.max(mx, st[hi] - st[lo]); }
      if (mx < 0.01) { n++; area += ny / 2; if (ny / 2 > big) { big = ny / 2; at = [p[v[0]], p[v[0] + 1], p[v[0] + 2]]; } }
    }
    console.log(`[final] ${id}: top faces thinner than 0.01 ft everywhere: ${n}, plan area ${area.toFixed(2)} sq ft${at ? `, largest ${big.toFixed(2)} sq ft near [${at.map((v) => v.toFixed(1))}]` : ''}`);
  }
}

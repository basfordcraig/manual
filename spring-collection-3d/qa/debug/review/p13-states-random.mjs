import { spec, buildModel, FINAL_STATE } from './lib.mjs';
let seed = 777; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const defs = spec.site.filter((d) => typeof d.value === 'number');
function manifold(b) { const idx = b.index, m = new Map(); let bad = 0; for (let t = 0; t < idx.length; t += 3) { const a = idx[t], c = idx[t + 1], d = idx[t + 2]; for (const [u, v] of [[a, c], [c, d], [d, a]]) { const k = u < v ? u * 4294967296 + v : v * 4294967296 + u; const s = u < v ? 1 : -1; const e = m.get(k); if (!e) m.set(k, [1, s]); else { e[0]++; e[1] += s; } } } for (const e of m.values()) if (e[0] !== 2 || e[1] !== 0) bad++; return bad; }
const seen = new Set(); const states = [];
for (const st of spec.steps) { const k = JSON.stringify(st.state); if (!seen.has(k)) { seen.add(k); states.push([st.id, st.state]); } }
states.push(['ditchWrong', { ...FINAL_STATE, demo: 'ditchWrong' }], ['pipeBlocked', { ...FINAL_STATE, demo: 'pipeBlocked' }]);
let builds = 0, thrown = 0, errs = 0, nonman = 0, nan = 0, tMax = 0; const ex = [];
for (let k = 0; k < 45; k++) {
  const site = k === 0 ? Object.fromEntries(defs.map((d) => [d.id, d.min])) : k === 1 ? Object.fromEntries(defs.map((d) => [d.id, d.max])) : Object.fromEntries(defs.map((d) => [d.id, k % 3 === 0 ? (rnd() < 0.5 ? d.min : d.max) : d.min + rnd() * (d.max - d.min)]));
  for (const [id, state] of states) {
    builds++; let M; const t0 = performance.now();
    try { M = buildModel(spec, site, state, { runoff: k < 6 }); } catch (e) { thrown++; ex.push(['THROW', id, e.message, JSON.stringify(site)]); continue; }
    tMax = Math.max(tMax, performance.now() - t0);
    if (M.errors.length) { errs++; if (ex.length < 8) ex.push(['errors', id, M.errors.join('|'), JSON.stringify(site)]); }
    for (const b of M.bodies) { let bad = false; for (let i = 0; i < b.positions.length; i++) if (!Number.isFinite(b.positions[i])) { bad = true; break; } if (bad) { nan++; ex.push(['NaN', id, b.id]); } const m = manifold(b); if (m) { nonman++; if (ex.length < 8) ex.push(['nonmanifold', id, b.id, m, JSON.stringify(site)]); } if (b.stateFlag && !M.layout.state[b.stateFlag]) ex.push(['leak', id, b.id]); }
  }
}
console.log({ builds, thrown, errs, nonman, nan, tMax: +tMax.toFixed(1), states: states.length }); for (const e of ex.slice(0, 10)) console.log(JSON.stringify(e).slice(0, 700));

import { K, spec } from './klib.mjs';
const site = K.resolveSite(spec, JSON.parse(process.argv[2] || '{}'));
const m = K.buildModel(spec, site, K.FINAL_STATE, { flows: false });
const L = m.layout; const g = L.ground;
console.log(Object.keys(g), 'gT', L.gT.toFixed(3), 'Ecrest', L.Ecrest.toFixed(3));
for (const z of [-1, 0, 1, 2, 4, 6, 7.9, 8.4]) console.log('z', z, 'x=0: F', g.Ffinal(0, z).toFixed(3), 'Fm', g.FmFinal(0, z).toFixed(3), 'F(0)-gT', (g.Ffinal(0, z) - L.gT).toFixed(3), '| x=hw*.9:', (g.Ffinal(L.cut.halfWidthAt(Math.max(0, z)) * 0.9, z) - L.gT).toFixed(3), '| O', g.O(0, z).toFixed(2));
// independent: the meshes. top of gravel body vs top of fillTop body straight above each gravel-top vertex
const gravel = m.bodies.find((b) => b.id === 'gravel'); const top = m.bodies.find((b) => b.id === 'fillTop'); const skin = m.groundSkin;
// build a quick height lookup from the ground skin triangles
const P = skin.positions, I = skin.index;
function heightAt(x, z) { let best = -Infinity; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; const x1 = P[a], z1 = P[a + 2], x2 = P[b], z2 = P[b + 2], x3 = P[c], z3 = P[c + 2]; const d = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(d) < 1e-12) continue; const l1 = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / d, l2 = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / d, l3 = 1 - l1 - l2; if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue; best = Math.max(best, l1 * P[a + 1] + l2 * P[b + 1] + l3 * P[c + 1]); } return best; }
let minCover = Infinity, at = null, n = 0; const gp = gravel.positions; const gmax = gravel.bbox.max[1];
for (let i = 0; i < gp.length; i += 3) { if (gp[i + 1] < gmax - 1e-4) continue; n++; const h = heightAt(gp[i], gp[i + 2]); const c = h - gp[i + 1]; if (c < minCover) { minCover = c; at = [gp[i], gp[i + 1], gp[i + 2], h]; } }
console.log('gravel top y', gmax.toFixed(3), 'vertices on top', n, 'least soil over the gravel top, measured on the meshes:', minCover.toFixed(3), 'at', at.map((v) => +v.toFixed(2)));
const ch = K.evaluateChecks(spec, site, L).find((c) => c.id === 8); console.log('check 8', ch.pass, ch.values.cover, ch.values.coverFt.toFixed(3));
console.log('dim labels', m.dims.filter((d) => /cover/i.test(d.id + d.specId)).map((d) => [d.id, d.specId, d.text, d.a.map((v) => +v.toFixed(2)), d.b.map((v) => +v.toFixed(2))]));

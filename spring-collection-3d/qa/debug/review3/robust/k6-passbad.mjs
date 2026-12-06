// layouts that pass all 15 checks: look for clearly bad ones, with measurements made here (not the kernel's checks)
import { K, spec, siteDefs, designDefs } from './klib.mjs';
import { writeFileSync } from 'node:fs';
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = rng(77); const N = +(process.argv[2] || 3000);
const found = []; let pass = 0; const tally = {};
for (let i = 0; i < N; i++) {
  const o = {}; const design = {};
  for (const d of siteDefs) { if (typeof d.value !== 'number') { if (r() < 0.2) o[d.id] = true; continue; } if (r() < 0.45) { const n = Math.round((d.max - d.min) / d.step); o[d.id] = +(d.min + Math.round(r() * n) * d.step).toFixed(4); } }
  for (const d of designDefs) if (r() < 0.2) { const n = Math.round((d.slider.max - d.slider.min) / d.slider.step); design[d.id] = +(d.slider.min + Math.round(r() * n) * d.slider.step).toFixed(4); }
  if (Object.keys(design).length) o.design = design;
  let site, L, c;
  try { site = K.resolveSite(spec, o); L = K.buildLayout(spec, site, K.FINAL_STATE); c = K.evaluateChecks(spec, site, L); } catch (e) { console.log('THREW', JSON.stringify(o), e.stack.slice(0, 300)); continue; }
  if (c.some((x) => !x.pass)) continue; pass++;
  const b = L.box; const F = L.ground.Ffinal; const O = L.ground.O; const Tp = L.ground.Tplane; const flags = [];
  const notes = Object.fromEntries(K.buildNotes(L).filter((n) => n.active).map((n) => [n.id, n.values]));
  // own measurements
  // 1. solid pipe top above finished ground anywhere between wall and box
  let up = -9; for (let z = L.zWd; z <= L.zBox0; z += 0.25) up = Math.max(up, L.solidPipe.invertAt(z) + L.D.pipeDiameter - F(0, z)); if (up > 0.01) flags.push('pipe above ground ' + up.toFixed(2));
  // 2. overflow / drain pipes above ground before their ends; overflow running uphill
  for (const [nm, p] of [['overflow', L.overflow], ['drain', L.drain]]) { const P = p.points; let rise = 0; let air = -9; for (let k = 1; k < P.length; k++) { rise = Math.max(rise, P[k][1] - P[k - 1][1]); if (k < P.length - 1) air = Math.max(air, P[k][1] - F(P[k][0], P[k][2])); } if (rise > 1e-6) flags.push(nm + ' rises ' + rise.toFixed(2)); if (air > 0.35) flags.push(nm + ' in the air mid-run ' + air.toFixed(2)); }
  // 3. supply line cover
  { const P = L.supplyLine.points; let minC = 99; let rise = 0; for (let k = 0; k < P.length; k++) { minC = Math.min(minC, F(P[k][0], P[k][2]) - P[k][1]); if (k) rise = Math.max(rise, P[k][1] - P[k - 1][1]); } if (minC < L.S.frostDepth - 0.01) flags.push('supply cover ' + minC.toFixed(2) + ' < frost ' + L.S.frostDepth); if (rise > 1e-6) flags.push('supply line hump ' + rise.toFixed(3)); }
  // 4. box against ground: rim above ground on every side, bottom buried, box into tight layer
  { let gmax = -99, gmin = 99; for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [0, b.z0], [0, b.z1]]) { gmax = Math.max(gmax, F(x, z)); gmin = Math.min(gmin, F(x, z)); }
    if (b.rim - gmax < 1 - 1e-3) flags.push('rim ' + (b.rim - gmax).toFixed(2) + ' above ground'); if (b.rim - gmin > 3.5) flags.push('box stands ' + (b.rim - gmin).toFixed(2) + ' out of the ground on one side');
    const into = Tp((b.z0 + b.z1) / 2) - b.bottom; if (into > L.W.tightLayerDrawnThickness) flags.push('box through the drawn tight layer ' + into.toFixed(2)); else if (into > 3) flags.push('box ' + into.toFixed(2) + ' into tight'); }
  // 5. water in the box
  if (b.waterDepth < 0.5) flags.push('water only ' + b.waterDepth.toFixed(2)); if (b.waterLevel > b.rim - 0.3) flags.push('water near rim');
  if (b.inletInvert + L.D.pipeDiameter > F(0, b.z0) + 0.01) flags.push('inlet enters above ground ' + (b.inletInvert + L.D.pipeDiameter - F(0, b.z0)).toFixed(2));
  // 6. bed: gravel top above original ground; tight layer above ground; cover
  if (notes.bedAboveGround && notes.bedAboveGround.heightFt > 1) flags.push('bed ' + notes.bedAboveGround.heightFt.toFixed(2) + ' above original ground');
  if (notes.tightAboveOutlet) flags.push('tight above outlet ' + notes.tightAboveOutlet.heightFt.toFixed(2));
  { let minCover = 99; for (let z = 0; z <= L.zW; z += 0.25) for (const x of [0, L.cut.halfWidthAt(z) * 0.9, -L.cut.halfWidthAt(z) * 0.9]) minCover = Math.min(minCover, F(x, z) - L.gT); if (minCover < 5 - 1e-3) flags.push('cover ' + minCover.toFixed(2)); }
  // 7. wall: wings uphill of the eye; wall beyond the cut; box overlapping wall / mound core
  const wingZ = Math.min(...L.wall.wingEnds.map((p) => p[1])); if (wingZ < -0.5) flags.push('wing ends ' + (-wingZ).toFixed(2) + ' uphill of the eye');
  if (L.zBox0 < L.zOut) flags.push('box inside the cut (zBox0 ' + L.zBox0 + ' < outlet ' + L.zOut + ')');
  if (L.mound.heightAboveOldGround > 9) flags.push('mound ' + L.mound.heightAboveOldGround.toFixed(1) + ' ft high');
  // 8. collector
  if (L.zW - L.zCap < 2) flags.push('collector only ' + (L.zW - L.zCap).toFixed(2) + ' long');
  // 9. ditch: floor above tight everywhere, ends below box
  for (const f of flags) { const k = f.replace(/[-\d.]+/g, '#'); tally[k] = (tally[k] || 0) + 1; }
  if (flags.length) found.push({ o, flags, water: +b.waterDepth.toFixed(2) });
}
console.log('samples', N, 'all-pass', pass, 'flagged', found.length); console.log(tally);
const seen = new Set(); for (const f of found) { const k = f.flags.map((x) => x.replace(/[-\d.]+/g, '#')).join(';'); if (seen.has(k)) continue; seen.add(k); console.log(JSON.stringify(f)); }
writeFileSync(new URL('./k6-passbad.json', import.meta.url), JSON.stringify(found));

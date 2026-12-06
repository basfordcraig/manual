import { spec, buildLayout, buildModel, evaluateChecks, FINAL_STATE, resolveSite } from './lib.mjs';
const f = (v) => +(+v).toFixed(3);
// deterministic rng
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const defs = spec.site.filter((d) => typeof d.value === 'number');
const sites = [];
sites.push(['defaults', {}]);
for (const d of defs) { sites.push([d.id + '=min', { [d.id]: d.min }]); sites.push([d.id + '=max', { [d.id]: d.max }]); }
sites.push(['all-min', Object.fromEntries(defs.map((d) => [d.id, d.min]))]);
sites.push(['all-max', Object.fromEntries(defs.map((d) => [d.id, d.max]))]);
for (let k = 0; k < 40; k++) sites.push(['corner' + k, Object.fromEntries(defs.map((d) => [d.id, rnd() < 0.5 ? d.min : d.max]))]);
for (let k = 0; k < 300; k++) sites.push(['rand' + k, Object.fromEntries(defs.map((d) => [d.id, d.min + rnd() * (d.max - d.min)]))]);
const mode = process.argv[2] || 'layout';
function manifold(b) {
  const idx = b.index, m = new Map(); let bad = 0, degenerate = 0; const P = b.positions;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], c = idx[t + 1], d = idx[t + 2];
    if (a === c || c === d || a === d) degenerate++;
    for (const [u, v] of [[a, c], [c, d], [d, a]]) { const k = u < v ? u * 4294967296 + v : v * 4294967296 + u; const s = u < v ? 1 : -1; const e = m.get(k); if (!e) m.set(k, [1, s]); else { e[0]++; e[1] += s; } }
  }
  for (const e of m.values()) if (e[0] !== 2 || e[1] !== 0) bad++;
  return { bad, degenerate };
}
const stat = { thrown: 0, errors: 0, nan: 0, badManifold: 0, failCounts: {}, allPass: 0 };
const issues = [];
let tMax = 0;
for (const [name, site] of sites) {
  let L;
  try { L = buildLayout(spec, site, FINAL_STATE); } catch (e) { stat.thrown++; issues.push([name, 'THROW layout', e.message, JSON.stringify(site)]); continue; }
  const rs = resolveSite(spec, site);
  let checks; try { checks = evaluateChecks(spec, site, L); } catch (e) { stat.thrown++; issues.push([name, 'THROW checks', e.message]); continue; }
  const fails = checks.filter((c) => !c.pass).map((c) => c.id);
  for (const id of fails) stat.failCounts[id] = (stat.failCounts[id] || 0) + 1;
  if (!fails.length) stat.allPass++;
  for (const c of checks) for (const [k, v] of Object.entries(c.values)) if (typeof v === 'number' && !Number.isFinite(v)) issues.push([name, 'check value not finite', c.id, k, v]);
  // layout numbers finite
  for (const k of ['invW', 'gT', 'Ecrest', 'zW', 'zCap', 'zBox0']) if (!Number.isFinite(L[k])) issues.push([name, 'layout NaN', k]);
  const g = L.ground, st = {}, b = L.box;
  // grid invariants
  let maxNF = 0, cov = Infinity, covAt = null, bad = 0, gravAboveO = -Infinity, nanS = 0;
  for (let z = -30; z <= 60; z += 0.5) for (let x = -25; x <= 25; x += 0.5) {
    L.stackAt(x, z, st);
    for (const k in st) if (!Number.isFinite(st[k])) nanS++;
    if (st.nat - st.top > maxNF) maxNF = st.nat - st.top;
    for (const [lo, hi] of [['base','tTop'],['nLo','nHi'],['gLo','gHi'],['m1Lo','m1Hi'],['cLo','cHi'],['flLo','flHi'],['m2Lo','m2Hi'],['ftLo','ftHi'],['pLo','pHi']]) if (st[lo] - st[hi] > 1e-9) bad++;
    if (st.gHi > st.gLo + 1e-6) { const c = st.top - L.gT; if (c < cov) { cov = c; covAt = [x, z]; } gravAboveO = Math.max(gravAboveO, L.gT - st.o); }
  }
  if (nanS) issues.push([name, 'stack NaN', nanS]);
  if (maxNF > 1e-6) issues.push([name, 'N>F', f(maxNF)]);
  if (bad) issues.push([name, 'stack order', bad]);
  const c8 = checks.find((c) => c.id === 8);
  if (Number.isFinite(cov) && (cov >= 5 - 1e-6) !== !c8.reasons.includes('coverTooThin')) issues.push([name, 'check8 disagrees with grid', 'grid cover', f(cov), covAt, 'check cover', f(c8.values.coverFt), c8.pass]);
  // solid pipe exposure (top of pipe above the finished ground), outside the box
  const sp = L.solidPipe; let expo = -Infinity, expoAt = 0;
  for (let z = L.zWd + 0.05; z < L.zBox0 - 0.05; z += 0.1) { const top = sp.invertAt(z) + L.D.pipeDiameter + L.W.pipeWallDrawn; const e = top - g.F(0, z); if (e > expo) { expo = e; expoAt = z; } }
  // collector / gravel above the original ground
  // overflow & drain at the box wall: buried?
  const ovTop = b.overflowInvert + 2 * L.overflow.radius, inTop = b.inletInvert + L.D.pipeDiameter;
  const rec = { name, fails: fails.join(','), expo: f(expo), expoAt: f(expoAt), gravAboveO: f(gravAboveO), inletAboveGpad: f(inTop - b.Gpad), ovAboveGpad: f(ovTop - b.Gpad), waterBelowSupply: f(b.supplyInvert - b.waterLevel), waterDepth: f(b.waterDepth), ovLen: f(L.overflow.length), wingLen: f(L.wall.wingLength), mound: f(L.mound.heightAboveOldGround), tie: f(L.mound.tieInZ), zW: L.zW, gal: f(b.gallons) };
  rec.site = rs;
  issues.push(['REC', rec]);
  if (mode === 'model') {
    const t0 = performance.now(); let M;
    try { M = buildModel(spec, site, FINAL_STATE, { runoff: false }); } catch (e) { stat.thrown++; issues.push([name, 'THROW model', e.message]); continue; }
    const dt = performance.now() - t0; if (dt > tMax) tMax = dt;
    if (M.errors.length) { stat.errors++; issues.push([name, 'model.errors', M.errors.join(' | '), JSON.stringify(rs)]); }
    for (const bd of M.bodies) {
      let nn = 0; for (let i = 0; i < bd.positions.length; i++) if (!Number.isFinite(bd.positions[i])) nn++;
      if (nn) { stat.nan++; issues.push([name, 'NaN body', bd.id, nn]); }
      const m = manifold(bd); if (m.bad) { stat.badManifold++; issues.push([name, 'non-manifold', bd.id, m.bad, 'degenerate', m.degenerate, JSON.stringify(rs)]); }
      const ext = L.extents.site; for (let k = 0; k < 3; k++) if (bd.bbox.min[k] < ext.min[k] - 5 || bd.bbox.max[k] > ext.max[k] + 5) issues.push([name, 'body outside site', bd.id, k, f(bd.bbox.min[k]), f(bd.bbox.max[k])]);
    }
  }
}
console.log(JSON.stringify(stat), 'sites', sites.length, 'tMax ms', f(tMax));
const recs = issues.filter((i) => i[0] === 'REC').map((i) => i[1]);
for (const i of issues) if (i[0] !== 'REC') console.log(JSON.stringify(i));
// summaries
const passAll = recs.filter((r) => !r.fails);
const sum = (label, pred, show) => { const hit = recs.filter(pred); const hitPass = hit.filter((r) => !r.fails); console.log(label, 'count', hit.length, 'with ALL checks passing', hitPass.length); for (const r of (hitPass.length ? hitPass : hit).slice(0, 3)) console.log('   e.g.', r.name, 'fails[' + r.fails + ']', show(r), JSON.stringify(Object.fromEntries(Object.entries(r.site).map(([k, v]) => [k, typeof v === 'number' ? f(v) : v])))); };
sum('solid pipe pokes above finished ground (>0.02)', (r) => r.expo > 0.02, (r) => `expo ${r.expo} at z ${r.expoAt}`);
sum('water level below supply outlet', (r) => r.waterBelowSupply > 0, (r) => `supply is ${r.waterBelowSupply} above water; depth ${r.waterDepth}`);
sum('overflow leaves box above pad ground', (r) => r.ovAboveGpad > 0, (r) => `ovTop-Gpad ${r.ovAboveGpad}`);
sum('inlet top above pad ground', (r) => r.inletAboveGpad > 0, (r) => `inTop-Gpad ${r.inletAboveGpad}`);
sum('gravel top above original ground (>0.25)', (r) => r.gravAboveO > 0.25, (r) => `gT-O ${r.gravAboveO}`);
sum('mound > 8 ft above old ground', (r) => r.mound > 8, (r) => `mound ${r.mound}`);
console.log('all pass', passAll.length, 'of', recs.length);

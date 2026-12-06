import { spec, buildLayout, FINAL_STATE, evaluateChecks } from './lib.mjs';
import { atWorks } from '../../../src/model/flows.js';
const f = (v) => +v.toFixed(4);
function realTrace(L, surf, seed, maxSteps = 6000) {
  let [x, z] = seed; const R = L.siteRect; let reached = false; let y = surf(x, z); let stuck = 0; const H = 0.05, STEP = 0.1;
  for (let i = 0; i < maxSteps; i++) {
    const gx = (surf(x + H, z) - surf(x - H, z)) / (2 * H), gz = (surf(x, z + H) - surf(x, z - H)) / (2 * H); const gl = Math.hypot(gx, gz);
    if (!(gl > 1e-5)) return { end: [x, z, y], why: 'flat', reached };
    let nx = x - STEP * gx / gl, nz = z - STEP * gz / gl; let ny = surf(nx, nz);
    if (ny > y + 1e-4) { // try the 16 directions for any lower neighbour (valley tracking)
      let best = null; for (let a = 0; a < 32; a++) { const px = x + STEP * Math.cos(a * Math.PI / 16), pz = z + STEP * Math.sin(a * Math.PI / 16), py = surf(px, pz); if (py < y - 1e-6 && (!best || py < best[2])) best = [px, pz, py]; }
      if (!best) return { end: [x, z, y], why: 'pit', reached };
      [nx, nz, ny] = best;
    }
    x = nx; z = nz; y = ny;
    if (atWorks(L, x, z)) reached = true;
    if (x < R.x0 + 2 || x > R.x1 - 2 || z < R.z0 + 2 || z > 70) return { end: [x, z, y], why: 'edge', reached };
  }
  return { end: [x, z, y], why: 'steps', reached };
}
function ditchReport(site, state, label) {
  const L = buildLayout(spec, site, state); const g = L.ground; const D = L.ditch;
  console.log('==', label);
  // arm geometry
  for (const arm of D.arms) {
    const P = arm.points; let mono = true, away = true, maxUp = 0, minGrade = 1e9;
    for (let k = 1; k < P.length; k++) { const dl = Math.hypot(P[k][0]-P[k-1][0], P[k][2]-P[k-1][2]); const gr = (P[k-1][1]-P[k][1])/dl; minGrade = Math.min(minGrade, gr); if (!(P[k][1] < P[k-1][1])) mono = false; if (Math.abs(P[k][0]) < Math.abs(P[k-1][0]) - 1e-9 || P[k][2] < P[k-1][2]-1e-9) away = false; }
    // depth below original ground, and groove actually at floor
    let maxDepth = 0, minDepth = 1e9, grooveErr = 0, minTight = 1e9;
    for (const p of P) { const o = g.O(p[0], p[2]); maxDepth = Math.max(maxDepth, o - p[1]); minDepth = Math.min(minDepth, o - p[1]); grooveErr = Math.max(grooveErr, Math.abs(g.F(p[0], p[2]) - p[1])); minTight = Math.min(minTight, p[1] - Math.min(g.Tplane(p[2]), o)); }
    // berm: crest height on inner (site) side vs outer side, along the arm
    let minCrestIn = 1e9, maxCrestOut = -1e9, at = null;
    const len = arm.line.length;
    for (let s = 0; s <= len - 3.5; s += 0.5) { const q = arm.line.at(s); // inward normal = toward site
      const nxL = -q[4], nzL = q[3]; // left normal
      const sideIn = arm.bermSide; let cin = -1e9, cout = -1e9;
      for (let d = 0.5; d <= D.corridor; d += 0.1) { const xi = q[0] + sideIn * nxL * d, zi = q[1] + sideIn * nzL * d; cin = Math.max(cin, g.F(xi, zi) - g.O(xi, zi)); const xo = q[0] - sideIn * nxL * d, zo = q[1] - sideIn * nzL * d; cout = Math.max(cout, g.F(xo, zo) - g.O(xo, zo)); }
      if (cin < minCrestIn) { minCrestIn = cin; at = [f(q[0]), f(q[1]), f(s)]; } maxCrestOut = Math.max(maxCrestOut, cout);
    }
    console.log(' arm', arm.sign, 'n', P.length, 'mono', mono, 'away', away, 'minGrade', f(minGrade), 'depth min/max', f(minDepth), f(maxDepth), 'grooveErr', f(grooveErr), 'minAboveTight', f(minTight), 'end', arm.end.map(f), 'box bottom', f(L.box.bottom), 'boxfloor', f(L.box.floor), 'minBermCrestInner', f(minCrestIn), at, 'maxRaiseOuter', f(maxCrestOut));
  }
  // inner side of the berm faces the site? distance from berm centre to the eye smaller than ditch centre
  // real traces on F
  const seeds = []; for (let x = -60; x <= 60; x += 1.5) { seeds.push([x, -62]); seeds.push([x + 0.7, -80]); } for (let z = -45; z <= 20; z += 5) { seeds.push([45, z]); seeds.push([-45, z]); seeds.push([38, z]); seeds.push([-38,z]); }
  let reached = 0, pits = 0, flat = 0; const ex = [];
  for (const s of seeds) { const r = realTrace(L, g.F, s); if (r.reached) { reached++; if (ex.length < 4) ex.push(['REACH', s, r.end.map(f), r.why]); } if (r.why === 'pit') { pits++; if (ex.length < 12) ex.push(['pit', s, r.end.map(f)]); } if (r.why === 'flat') flat++; }
  console.log(' real traces on F:', seeds.length, 'reached works', reached, 'end in pit', pits, 'flat', flat, JSON.stringify(ex));
  let reachedND = 0; for (const s of seeds) if (realTrace(L, g.FnoDitch, s).reached) reachedND++;
  console.log(' real traces on FnoDitch reached works', reachedND);
  const kt = L.runoff(); console.log(' kernel traces withDitch', kt.withDitch.length, 'caught', kt.withDitch.filter(t=>t.caught).length, 'reach', kt.withDitch.filter(t=>t.reachesWorks).length, '| noDitch reach', kt.noDitch.filter(t=>t.reachesWorks).length);
  const c = evaluateChecks(spec, site, L).find(c => c.id === 14); console.log(' check14', c.pass, c.reasons.join(','), JSON.stringify(Object.fromEntries(Object.entries(c.values).filter(([k,v])=>typeof v!=='string'))));
  return L;
}
ditchReport({}, FINAL_STATE, 'defaults final');
ditchReport({}, { ...FINAL_STATE, demo: 'ditchWrong' }, 'ditchWrong');
ditchReport({ hillSlope: 8 }, FINAL_STATE, 'hillSlope 8');
ditchReport({ hillSlope: 8, swaleDepth: 4, swaleWidth: 10 }, FINAL_STATE, 'hillSlope 8, deep narrow swale');
ditchReport({ swaleDepth: 4, swaleWidth: 10 }, FINAL_STATE, 'deep narrow swale');
ditchReport({ hillSlope: 50, slopeBelowBench: 0 }, FINAL_STATE, 'hill 50, below 0');
ditchReport({ slopeBelowBench: 0 }, FINAL_STATE, 'below 0');

import { spec, buildLayout, FINAL_STATE, evaluateChecks, depressions } from './lib.mjs';
import { atWorks } from '../../../src/model/flows.js';
const f = (v) => +(+v).toFixed(3);
function realTrace(L, surf, seed) { let [x, z] = seed; const R = L.siteRect; let reached = false; let y = surf(x, z); const H = 0.05, STEP = 0.1;
  for (let i = 0; i < 8000; i++) { const gx = (surf(x + H, z) - surf(x - H, z)) / (2 * H), gz = (surf(x, z + H) - surf(x, z - H)) / (2 * H); const gl = Math.hypot(gx, gz); if (!(gl > 1e-5)) return { end: [x, z, y], why: 'flat', reached };
    let nx = x - STEP * gx / gl, nz = z - STEP * gz / gl, ny = surf(nx, nz);
    if (ny > y + 1e-4) { let best = null; for (let a = 0; a < 32; a++) { const px = x + STEP * Math.cos(a * Math.PI / 16), pz = z + STEP * Math.sin(a * Math.PI / 16), py = surf(px, pz); if (py < y - 1e-6 && (!best || py < best[2])) best = [px, pz, py]; } if (!best) return { end: [x, z, y], why: 'pit', reached }; [nx, nz, ny] = best; }
    x = nx; z = nz; y = ny; if (atWorks(L, x, z)) reached = true; if (x < R.x0 + 2 || x > R.x1 - 2 || z < R.z0 + 2 || z > 70) return { end: [x, z, y], why: 'edge', reached }; }
  return { end: [x, z, y], why: 'steps', reached }; }
for (const site of [{}, { hillSlope: 12, coverDepth: 8 }, { hillSlope: 10, coverDepth: 8 }, { hillSlope: 8, coverDepth: 8 }, { hillSlope: 8, coverDepth: 6 }, { hillSlope: 8 }, { swaleDepth: 4, swaleWidth: 10 }, { hillSlope: 50 }, { coverDepth: 8 }]) {
  const L = buildLayout(spec, site, FINAL_STATE); const g = L.ground; const dd = L.D.ditchDistance;
  const apexO = g.O(0, -dd), apexF = g.F(0, -dd), floor = L.ditch.arms[0].floorY[0];
  const pond = depressions(g.F, -10, 10, L.mound.tieInZ - 4, L.mound.tieInZ + 6, 0.05);
  let reached = 0, n = 0; const ends = {}; for (let x = -30; x <= 30; x += 1.5) for (const z0 of [-(dd + 12), -(dd + 30)]) { n++; const r = realTrace(L, g.F, [x, z0]); if (r.reached) reached++; ends[r.why] = (ends[r.why] || 0) + 1; }
  // how much of each arm polyline is buried under fill (F above original ground at the ditch centre line)
  let buried = 0, tot = 0; for (const arm of L.ditch.arms) for (const p of arm.points) { tot++; if (g.F(p[0], p[2]) > p[1] + 0.05) buried++; }
  const c = evaluateChecks(spec, site, L); const c14 = c.find((x) => x.id === 14);
  console.log(JSON.stringify(site), '| Ecrest', f(L.Ecrest), 'tieInZ', f(L.mound.tieInZ), 'mound above old ground', f(L.mound.heightAboveOldGround), '| at ditch apex: O', f(apexO), 'ditch floor', f(floor), 'F', f(apexF), '| arm points buried', buried + '/' + tot, '| pond at tie-in: depth', f(pond.maxD), 'at', pond.at && pond.at.slice(0, 2).map(f), 'area', f(pond.area), '| TRUE-surface traces reaching works', reached + '/' + n, JSON.stringify(ends), '| check14', c14.pass, c14.reasons.join(','), 'kernel reached', c14.values.reached, '| failing checks', c.filter((x) => !x.pass).map((x) => x.id).join(','));
}

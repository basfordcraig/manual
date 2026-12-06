// Probe 2: crispness. Compare every slab face with the analytic layer stack at the face centroid,
// and measure how vertical the "vertical" faces are.
import fs from 'node:fs';
import path from 'node:path';
import { spec, K, build, defaultSite, HERE, stateOf } from './meshlib.mjs';

const KEYS = {
  tight: ['base', 'tTop'], native: ['nLo', 'nHi'], gravel: ['gLo', 'gHi'], membrane1: ['m1Lo', 'm1Hi'], clayCap: ['cLo', 'cHi'],
  fillLower: ['flLo', 'flHi'], membrane2: ['m2Lo', 'm2Hi'], fillTop: ['ftLo', 'ftHi'], boxPad: ['pLo', 'pHi'], berm: ['bLo', 'bHi'], waterBackedUp: ['wLo', 'wHi'],
};
const stateArg = process.argv[2] || 'final';
const state = stateOf(stateArg);
const model = build(state);
const L = model.layout;
const R = L.siteRect;
const st = {};
const svgParts = [];
const zoom = { x0: -12, x1: 12, z0: -16, z1: 32 };
const sc = 40;
const X = (x) => (x - zoom.x0) * sc;
const Z = (z) => (z - zoom.z0) * sc;
const colours = { tight: '#555', native: '#a0522d', gravel: '#888', membrane1: '#ff7f0e', clayCap: '#c49a6c', fillLower: '#6b8e23', membrane2: '#d62728', fillTop: '#2ca02c', boxPad: '#17becf', berm: '#9467bd' };

for (const b of model.bodies) {
  if (b.kind !== 'slab') continue;
  const [kLo, kHi] = KEYS[b.id];
  const pos = b.positions, idx = b.index;
  let nBad = 0, areaBad = 0, maxErr = 0, nSteepSlanted = 0, nSteepVertical = 0, maxSlantRun = 0;
  const worst = [];
  const slanted = [];
  const errHist = [0, 0, 0, 0, 0]; // >0.01, >0.02, >0.05, >0.1, >0.25
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], bb = idx[t + 1], c = idx[t + 2];
    const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2];
    const bx = pos[3 * bb], by = pos[3 * bb + 1], bz = pos[3 * bb + 2];
    const cx = pos[3 * c], cy = pos[3 * c + 1], cz = pos[3 * c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    const planA = Math.abs(ny) / 2;
    const gx = (ax + bx + cx) / 3, gz = (az + bz + cz) / 3, gy = (ay + by + cy) / 3;
    const onEdge = Math.min(gx - R.x0, R.x1 - gx, gz - R.z0, R.z1 - gz) < 1e-3;
    if (planA < 1e-9) continue; // site skirt
    // steepness
    const e1 = Math.hypot(ux, uz), e2 = Math.hypot(vx, vz), e3 = Math.hypot(cx - bx, cz - bz);
    const longest = Math.max(e1, e2, e3);
    const run = (2 * planA) / longest; // plan width of the face
    const hgt = Math.max(ay, by, cy) - Math.min(ay, by, cy);
    const steep = Math.abs(ny) / nl < 0.5; // steeper than 60 degrees
    if (steep && hgt > 0.04) {
      if (run <= 0.0125) nSteepVertical++;
      else {
        nSteepSlanted++;
        if (run > maxSlantRun) maxSlantRun = run;
        slanted.push({ x: gx, z: gz, y: gy, run, hgt, tri: [[ax, az], [bx, bz], [cx, cz]] });
      }
    }
    L.stackAt(gx, gz, st);
    const want = ny > 0 ? st[kHi] : st[kLo];
    const err = gy - want;
    const ae = Math.abs(err);
    if (planA > 0.004 && !onEdge) {
      if (ae > 0.01) errHist[0]++;
      if (ae > 0.02) errHist[1]++;
      if (ae > 0.05) errHist[2]++;
      if (ae > 0.1) errHist[3]++;
      if (ae > 0.25) errHist[4]++;
      if (ae > 0.05) {
        nBad++;
        areaBad += planA;
        worst.push({ x: gx, z: gz, err, planA, top: ny > 0, tri: [[ax, az], [bx, bz], [cx, cz]] });
      }
      if (ae > maxErr) maxErr = ae;
    }
  }
  worst.sort((p, q) => Math.abs(q.err) - Math.abs(p.err));
  slanted.sort((p, q) => q.run * q.hgt - p.run * p.hgt);
  console.log(`\n${b.id}: faces off the analytic surface by >0.05 ft: ${nBad} (plan area ${areaBad.toFixed(2)} sq ft), max ${maxErr.toFixed(3)} ft; hist >0.01/.02/.05/.1/.25: ${errHist.join('/')}`);
  for (const w of worst.slice(0, 8)) console.log(`   err ${w.err.toFixed(3)} ${w.top ? 'top' : 'bot'} at x ${w.x.toFixed(2)} z ${w.z.toFixed(2)} planA ${w.planA.toFixed(3)}`);
  console.log(`   steep faces: vertical(run<=0.0125) ${nSteepVertical}, slanted ${nSteepSlanted}, widest slanted run ${maxSlantRun.toFixed(3)} ft`);
  for (const s of slanted.slice(0, 8)) console.log(`   slanted run ${s.run.toFixed(3)} hgt ${s.hgt.toFixed(3)} at x ${s.x.toFixed(2)} y ${s.y.toFixed(2)} z ${s.z.toFixed(2)}`);
  const col = colours[b.id] || '#000';
  for (const w of worst) {
    if (w.x < zoom.x0 || w.x > zoom.x1 || w.z < zoom.z0 || w.z > zoom.z1) continue;
    svgParts.push(`<polygon points="${w.tri.map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ')}" fill="${col}" fill-opacity="0.55" stroke="${col}" stroke-width="0.5"/>`);
  }
}
// overlay: analytic outlines
const poly = (pts, stroke, dash = '') => `<polygon points="${pts.map((p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="1.2" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
svgParts.push(poly(L.cut.floorFinal, '#000'));
svgParts.push(poly(L.wall.footprint, '#000'));
svgParts.push(poly(L.bed.gravelOutline, '#06c', '4 3'));
svgParts.push(poly(L.bed.membraneOutline, '#f60', '6 3'));
svgParts.push(poly(L.mound.spine, '#080', '2 3'));
svgParts.push(poly([[L.box.x0, L.box.z0], [L.box.x1, L.box.z0], [L.box.x1, L.box.z1], [L.box.x0, L.box.z1]], '#000'));
const legend = Object.entries(colours).map(([k, c], i) => `<rect x="10" y="${10 + i * 18}" width="14" height="14" fill="${c}"/><text x="30" y="${22 + i * 18}" font-size="13" font-family="sans-serif">${k}</text>`).join('');
const W = (zoom.x1 - zoom.x0) * sc, H = (zoom.z1 - zoom.z0) * sc;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${svgParts.join('')}${legend}<text x="${W - 380}" y="20" font-size="13" font-family="sans-serif">faces more than 0.05 ft off the analytic surface (plan, ${stateArg})</text></svg>`;
fs.writeFileSync(path.join(HERE, `crisp-error-map-${stateArg}.svg`), svg);
console.log('wrote', path.join(HERE, `crisp-error-map-${stateArg}.svg`));

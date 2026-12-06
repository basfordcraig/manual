// Kernel self-check pictures. Slices the real model meshes (not the formulas)
// and writes SVG + PNG drawings to qa/debug/:
//   length-section        lengthwise section on the centre line
//   length-bed, length-box  the same, zoomed on the collection bed / the spring box
//   cross-section         across the bed, half way between the eye and the wall
//   cross-section-uphill  across the bed near the eye (membrane tuck)
//   plan-pipe-level       plan cut at the level of the collector pipe
//   site-plan             top view: ditch, berm, runoff traces, works, keep-clear
// Usage: node scripts/debug-sections.mjs [--state=<step id>|final|empty] [--no-png] [site overrides id=value ...]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildModel, evaluateChecks, resolveSite, FINAL_STATE, EMPTY_STATE, formatFeetInches } from '../src/model/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const spec = JSON.parse(fs.readFileSync(path.join(root, 'spec/model-spec.json'), 'utf8'));
const outDir = path.join(root, 'qa/debug');
fs.mkdirSync(outDir, { recursive: true });

const args = process.argv.slice(2);
const overrides = {};
let state = FINAL_STATE;
let tag = '';
let png = true;
for (const a of args) {
  if (a === '--no-png') png = false;
  else if (a.startsWith('--state=')) {
    const id = a.slice(8);
    tag = `-${id}`;
    if (id === 'empty') state = EMPTY_STATE;
    else if (id === 'final') state = FINAL_STATE;
    else if (id === 'pipeBlocked' || id === 'ditchWrong') state = { ...FINAL_STATE, demo: id };
    else {
      const st = (spec.steps || []).find((s) => s.id === id);
      if (!st) throw new Error(`no step ${id}`);
      state = st.state;
    }
  } else if (a.includes('=')) {
    const [k, v] = a.split('=');
    overrides[k] = v === 'true' ? true : v === 'false' ? false : Number(v);
    tag += `-${k}${v}`;
  }
}

const site = resolveSite(spec, overrides);
const model = buildModel(spec, site, state);
const L = model.layout;
const checks = evaluateChecks(spec, site, L);

const look = new Map((spec.materialsLook || []).map((m) => [m.id, m.colour]));
const FALLBACK = { tight: '#77726a', native: '#b9a37e', gravel: '#c9c4b8', clay: '#a8623d', fill: '#9c8560', topsoil: '#5d4a33', berm: '#7d6a48', concrete: '#bdbdbd', membrane: '#111111', pipeWater: '#2f7fd0', pipeSlotted: '#2f7fd0', boxShell: '#9aa0a6', lid: '#5f666d', water: '#58b0f0', rock: '#8a8a8a', steel: '#444444' };
const colourOf = (b) => (b.material === 'membrane' ? '#111111' : look.get(b.material) || FALLBACK[b.material] || '#ff00ff');

/** Slice a closed mesh with the plane coord[axis] = value. Returns loops of [u, v]. */
function slice(body, axis, value, uAxis, vAxis) {
  const pos = body.positions;
  const idx = body.index;
  const side = (i) => (pos[3 * i + axis] > value ? 1 : -1); // nothing lies "on" the plane
  const next = new Map();
  const pt = new Map();
  const key = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
  const cross = (a, b) => {
    const k = key(a, b);
    if (!pt.has(k)) {
      const da = pos[3 * a + axis] - value;
      const db = pos[3 * b + axis] - value;
      const t = da / (da - db);
      pt.set(k, [pos[3 * a + uAxis] + (pos[3 * b + uAxis] - pos[3 * a + uAxis]) * t, pos[3 * a + vAxis] + (pos[3 * b + vAxis] - pos[3 * a + vAxis]) * t]);
    }
    return k;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]];
    const s = v.map(side);
    if (s[0] === s[1] && s[1] === s[2]) continue;
    let from = null;
    let to = null;
    for (let e = 0; e < 3; e++) {
      const a = v[e];
      const b = v[(e + 1) % 3];
      if (side(a) === side(b)) continue;
      if (side(a) > 0) to = cross(a, b);
      else from = cross(a, b);
    }
    if (from !== null && to !== null) next.set(from, to);
  }
  const loops = [];
  const seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let k = start;
    let guard = 0;
    while (k !== undefined && !seen.has(k) && guard++ < 1e6) {
      seen.add(k);
      loop.push(pt.get(k));
      k = next.get(k);
    }
    if (loop.length >= 3) loops.push({ pts: loop, closed: k === start });
  }
  return loops;
}

function drawing({ name, title, axis, value, uAxis, vAxis, u0, u1, v0, v1, scale, flipV = true, flipU = false, labels = [], overlay = () => '', bodies = model.bodies, note = '' }) {
  const M = { l: 70, r: 190, t: 46, b: 34 };
  const w = (u1 - u0) * scale + M.l + M.r;
  const h = (v1 - v0) * scale + M.t + M.b;
  const X = (u) => M.l + (flipU ? u1 - u : u - u0) * scale;
  const Y = (v) => M.t + (flipV ? v1 - v : v - v0) * scale;
  const order = [...bodies].sort((a, b) => a.capPriority - b.capPriority);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(0)}" height="${h.toFixed(0)}" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" font-family="system-ui, sans-serif" font-size="12">\n`;
  s += `<rect width="100%" height="100%" fill="#eef4f8"/>\n<defs><clipPath id="c"><rect x="${M.l}" y="${M.t}" width="${(u1 - u0) * scale}" height="${(v1 - v0) * scale}"/></clipPath></defs>\n`;
  s += `<text x="${M.l}" y="20" font-size="15" font-weight="600">${title}</text>\n<text x="${M.l}" y="36" fill="#555">${note}</text>\n`;
  // grid every foot / 5 ft
  const step = scale >= 20 ? 1 : scale >= 6 ? 5 : 10;
  s += '<g stroke="#000" stroke-opacity="0.08">';
  for (let u = Math.ceil(u0 / step) * step; u <= u1; u += step) s += `<line x1="${X(u)}" y1="${M.t}" x2="${X(u)}" y2="${h - M.b}"/>`;
  for (let v = Math.ceil(v0 / step) * step; v <= v1; v += step) s += `<line x1="${M.l}" y1="${Y(v)}" x2="${w - M.r}" y2="${Y(v)}"/>`;
  s += '</g>\n<g clip-path="url(#c)">\n';
  for (const b of order) {
    if (b.ghost) continue;
    const loops = slice(b, axis, value, uAxis, vAxis);
    if (!loops.length) continue;
    const d = loops.map((lp) => 'M' + lp.pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L') + (lp.closed ? 'Z' : '')).join('');
    const open = loops.some((lp) => !lp.closed);
    s += `<path d="${d}" fill="${colourOf(b)}" fill-rule="evenodd" stroke="${open ? '#f0f' : '#222'}" stroke-width="${open ? 2 : 0.5}"><title>${b.id}</title></path>\n`;
  }
  s += overlay(X, Y);
  s += '</g>\n';
  // axis numbers
  s += '<g fill="#555" font-size="10">';
  for (let u = Math.ceil(u0 / step) * step; u <= u1; u += step) s += `<text x="${X(u)}" y="${h - M.b + 12}" text-anchor="middle">${u}</text>`;
  for (let v = Math.ceil(v0 / step) * step; v <= v1; v += step) s += `<text x="${M.l - 6}" y="${Y(v) + 3}" text-anchor="end">${v}</text>`;
  s += '</g>\n';
  // labelled levels (right margin), spread so they do not overlap
  const ls = labels.filter((l) => l.v >= v0 && l.v <= v1).sort((a, b) => Y(a.v) - Y(b.v));
  let lastY = -1e9;
  for (const l of ls) {
    const y = Y(l.v);
    const ty = Math.max(y, lastY + 13);
    lastY = ty;
    const x0 = l.u !== undefined ? X(l.u) : M.l;
    s += `<line x1="${x0}" y1="${y}" x2="${w - M.r}" y2="${y}" stroke="${l.c || '#c00'}" stroke-width="0.7" stroke-dasharray="4 3"/>`;
    s += `<line x1="${w - M.r}" y1="${y}" x2="${w - M.r + 8}" y2="${ty - 3}" stroke="${l.c || '#c00'}" stroke-width="0.7"/>`;
    s += `<text x="${w - M.r + 10}" y="${ty}" fill="${l.c || '#900'}" font-size="11">${l.t} ${l.v.toFixed(2)}</text>\n`;
  }
  s += '</svg>\n';
  fs.writeFileSync(path.join(outDir, `${name}${tag}.svg`), s);
  return { name: `${name}${tag}`, w, h };
}

const X0 = 0.013; // just off the centre line (the mesh has a row of points on x = 0)
const b = L.box;
const lv = [
  { t: 'ground at eye O(0,0)', v: L.O00, c: '#060' },
  { t: 'tight layer at eye', v: L.T0, c: '#444' },
  { t: 'pipe invert at wall', v: L.invW, c: '#06c' },
  { t: 'gravel top = wall top', v: L.gT, c: '#860' },
  { t: 'mound crest', v: L.Ecrest, c: '#060' },
  { t: 'bench', v: 0, c: '#060' },
];
if (state.box) {
  lv.push(
    { t: 'box rim', v: b.rim, c: '#333' },
    { t: 'box floor', v: b.floor, c: '#333' },
    { t: 'inlet invert', v: b.inletInvert, c: '#06c' },
    { t: 'overflow invert', v: b.overflowInvert, c: '#06c' },
    { t: 'supply outlet invert', v: b.supplyInvert, c: '#06c' },
    { t: 'drain invert', v: b.drainInvert, c: '#06c' },
    { t: 'pad ground', v: b.Gpad, c: '#060' },
  );
}
const eyeMark = (X, Y) => `<circle cx="${X(L.eye[2])}" cy="${Y(L.eye[1])}" r="5" fill="none" stroke="#06c" stroke-width="2"/><text x="${X(L.eye[2]) + 7}" y="${Y(L.eye[1]) - 6}" fill="#06c">eye</text>`;
const origGround = (X, Y, zA, zB) => {
  let d = '';
  for (let z = zA; z <= zB; z += 0.25) d += `${d ? 'L' : 'M'}${X(z).toFixed(1)},${Y(L.ground.O(X0, z)).toFixed(1)}`;
  return `<path d="${d}" fill="none" stroke="#080" stroke-width="1" stroke-dasharray="6 4"/>`;
};
const boxElev = (X, Y) => {
  if (!state.box) return '';
  // pipes that are off the section plane, projected onto it as centre-lines
  let s = '';
  const line = (pts, c) => `<path d="M${pts.map((p) => `${X(p[2]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L')}" fill="none" stroke="${c}" stroke-width="1.5" stroke-dasharray="5 3"/>`;
  if (state.overflow) s += line(L.overflow.points, '#06c');
  if (state.drain) s += line(L.drain.points, '#0a6');
  if (state.supplyLine) s += line(L.supplyLine.points, '#c0c');
  return s;
};

const made = [];
const zA = -16;
const zB = Math.max(52, L.zBox1 + 26);
const yLo = Math.min(-9, b.bottom - 3);
const yHi = Math.max(9, L.Ecrest + 2);
made.push(drawing({ name: 'length-section', title: `Lengthwise section on the centre line (x = ${X0} ft). Uphill is left.`, note: 'dashed green = original ground; dashed blue/green/magenta = overflow / drain / supply line, projected', axis: 0, value: X0, uAxis: 2, vAxis: 1, u0: zA, u1: zB, v0: yLo, v1: yHi, scale: 22, labels: lv, overlay: (X, Y) => origGround(X, Y, zA, zB) + eyeMark(X, Y) + boxElev(X, Y) }));
made.push(drawing({ name: 'length-bed', title: 'Collection bed, lengthwise section (zoom)', note: 'tight layer, cut, wall keyed in, pipe on gravel, membrane, clay cap, second membrane, cover', axis: 0, value: X0, uAxis: 2, vAxis: 1, u0: -7, u1: L.zWd + 5, v0: L.T0 - 2.5, v1: L.Ecrest + 1, scale: 70, labels: lv, overlay: (X, Y) => origGround(X, Y, -7, L.zWd + 5) + eyeMark(X, Y) }));
made.push(drawing({ name: 'length-box', title: 'Spring box, lengthwise section (zoom)', note: 'inlet from the left; dashed = overflow (blue), drain (green), supply line (magenta), projected', axis: 0, value: X0, uAxis: 2, vAxis: 1, u0: b.z0 - 4, u1: b.z1 + 5, v0: b.bottom - 1.5, v1: b.rim + 2.5, scale: 70, labels: lv.filter((l) => !/eye|mound|bench|gravel/.test(l.t)), overlay: (X, Y) => origGround(X, Y, b.z0 - 4, b.z1 + 5) + boxElev(X, Y) }));
const zc = L.zW * 0.5;
made.push(drawing({ name: 'cross-section', title: `Cross-section at z = ${zc.toFixed(1)} ft (half way from the eye to the wall), looking uphill`, note: 'banks, gravel bed, membrane tucked into the banks, clay cap, cover', axis: 2, value: zc + 0.013, uAxis: 0, vAxis: 1, u0: -13, u1: 13, v0: L.T0 - 3, v1: L.Ecrest + 1, scale: 50, labels: lv.filter((l) => !/box|inlet|overflow|supply|drain|pad|eye/.test(l.t)) }));
const zu = Math.min(1, L.zW * 0.25);
made.push(drawing({ name: 'cross-section-uphill', title: `Cross-section at z = ${zu.toFixed(1)} ft (near the eye), looking uphill`, note: 'the membrane edges are tucked into undisturbed soil past the bank line', axis: 2, value: zu + 0.013, uAxis: 0, vAxis: 1, u0: -13, u1: 13, v0: L.T0 - 3, v1: L.Ecrest + 1, scale: 50, labels: lv.filter((l) => !/box|inlet|overflow|supply|drain|pad|eye/.test(l.t)) }));
const yPipe = L.collector.invertAt((L.zCap + L.zW) / 2) + L.collector.radius;
made.push(drawing({ name: 'plan-pipe-level', title: `Plan cut at pipe level (y = ${yPipe.toFixed(2)} ft). Uphill is up.`, note: 'V wall with its point downhill, gravel bed, collector pipe, cut banks', axis: 1, value: yPipe, uAxis: 0, vAxis: 2, u0: -11, u1: 11, v0: -6, v1: L.zWd + 4, scale: 45, flipV: false, flipU: false, overlay: (X, Y) => {
  const poly = (pts, c, dash = '') => `<path d="M${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L')}Z" fill="none" stroke="${c}" stroke-width="1.2" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
  return poly(L.bed.membraneOutline, '#000', '6 3') + poly(L.bed.gravelOutline, '#a60', '2 2') + poly(L.cut.floorFinal, '#06c', '1 3') + `<text x="${X(0) + 6}" y="${Y(0) - 6}" fill="#06c">eye</text><circle cx="${X(0)}" cy="${Y(0)}" r="4" fill="#06c"/>`;
} }));

// site plan (top view from the layout outlines + runoff traces)
{
  const R = L.siteRect;
  const u0 = Math.max(R.x0, -70);
  const u1 = Math.min(R.x1, 70);
  const v0 = Math.max(R.z0, -(L.D.ditchDistance + 50));
  const v1 = Math.min(R.z1, L.zBox1 + 75);
  const sc = 5;
  const M = 40;
  const w = (u1 - u0) * sc + 2 * M;
  const h = (v1 - v0) * sc + 2 * M + 20;
  const X = (x) => M + (x - u0) * sc;
  const Y = (z) => M + 20 + (z - v0) * sc;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="system-ui, sans-serif" font-size="12"><rect width="100%" height="100%" fill="#e9f0e2"/>\n`;
  s += `<text x="${M}" y="20" font-size="15" font-weight="600">Site plan. Uphill is up. Contours every 2 ft.</text>\n<text x="${M}" y="36" fill="#555">orange = diversion ditch floor, brown = berm, green = runoff with the ditch, grey = runoff without it</text>\n`;
  // contours of the finished ground by marching squares on a coarse grid
  const st = {};
  const top = (x, z) => L.stackAt(x, z, st).top;
  const g = 1.5;
  let c = '';
  for (let x = u0; x < u1; x += g) {
    for (let z = v0; z < v1; z += g) {
      const q = [top(x, z), top(x + g, z), top(x + g, z + g), top(x, z + g)];
      const lo = Math.min(...q);
      const hi = Math.max(...q);
      for (let lev = Math.ceil(lo / 2) * 2; lev < hi; lev += 2) {
        const P = [[x, z], [x + g, z], [x + g, z + g], [x, z + g]];
        const hits = [];
        for (let e = 0; e < 4; e++) {
          const a = q[e];
          const bq = q[(e + 1) % 4];
          if (a < lev !== bq < lev) {
            const t = (lev - a) / (bq - a);
            hits.push([P[e][0] + (P[(e + 1) % 4][0] - P[e][0]) * t, P[e][1] + (P[(e + 1) % 4][1] - P[e][1]) * t]);
          }
        }
        if (hits.length >= 2) c += `M${X(hits[0][0]).toFixed(1)},${Y(hits[0][1]).toFixed(1)}L${X(hits[1][0]).toFixed(1)},${Y(hits[1][1]).toFixed(1)}`;
      }
    }
  }
  s += `<path d="${c}" stroke="#7a8a6a" stroke-width="0.6" fill="none"/>\n`;
  const tr = (list, col, wd) => list.map((t) => { const p = t.points; let d = ''; for (let i = 0; i < p.length; i += 3) d += `${d ? 'L' : 'M'}${X(p[i]).toFixed(1)},${Y(p[i + 2]).toFixed(1)}`; return `<path d="${d}" fill="none" stroke="${t.reachesWorks ? '#d00' : col}" stroke-width="${wd}"/>`; }).join('');
  const ro = L.runoff();
  s += tr(ro.noDitch, '#999', 0.8) + tr(ro.withDitch, '#0a0', 1.2) + '\n';
  for (const arm of L.ditch.arms) {
    const d = arm.points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[2]).toFixed(1)}`).join('');
    s += `<path d="${d}" fill="none" stroke="#e07000" stroke-width="3"/>`;
    // berm centre line
    let bd = '';
    for (let q = 0; q <= arm.line.length; q += 2) { const a = arm.line.at(q); bd += `${bd ? 'L' : 'M'}${X(a[0] - a[4] * arm.bermSide * L.ditch.bermCentre).toFixed(1)},${Y(a[1] + a[3] * arm.bermSide * L.ditch.bermCentre).toFixed(1)}`; }
    s += `<path d="${bd}" fill="none" stroke="#6b4a1f" stroke-width="2"/>`;
    s += `<text x="${X(arm.end[0]) + 4}" y="${Y(arm.end[2]) + 12}" fill="#a04000" font-size="10">end ${arm.endY.toFixed(1)}</text>`;
  }
  const poly = (pts, col, fill = 'none') => `<path d="M${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L')}Z" fill="${fill}" stroke="${col}" stroke-width="1.2"/>`;
  s += poly(L.bed.membraneOutline, '#000') + poly(L.wall.footprint, '#555', '#bbb') + poly(L.mound.spine, '#060');
  s += poly([[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]], '#222', '#9aa0a6');
  const pl = (pts, col) => `<path d="M${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[2]).toFixed(1)}`).join('L')}" fill="none" stroke="${col}" stroke-width="1.6"/>`;
  s += pl(L.solidPipe.points, '#06c') + pl(L.overflow.points, '#06c') + pl(L.drain.points, '#0a6') + pl(L.supplyLine.points, '#c0c');
  if (L.keepClear.outline) s += poly(L.keepClear.outline.map((p) => [p[0], p[p.length - 1]]), '#c00');
  s += `<circle cx="${X(0)}" cy="${Y(0)}" r="3" fill="#06c"/><text x="${X(0) + 5}" y="${Y(0) - 4}" fill="#06c">eye</text>`;
  s += `<text x="${X(L.ditch.apex[0]) + 6}" y="${Y(-L.D.ditchDistance) - 6}" fill="#a04000">ditch high point, ${formatFeetInches(L.D.ditchDistance)} above the eye</text>`;
  s += '</svg>\n';
  fs.writeFileSync(path.join(outDir, `site-plan${tag}.svg`), s);
  made.push({ name: `site-plan${tag}`, w, h });
}

console.log(`state: ${tag || 'final'}; bodies ${model.bodies.length}; triangles ${model.stats.triangles}; errors ${model.errors.length}`);
console.log('checks failing:', checks.filter((c) => !c.pass).map((c) => `${c.id}(${c.reasons.join(',')})`).join(' ') || 'none');
console.log('key levels (ft):', lv.map((l) => `${l.t} ${l.v.toFixed(3)}`).join('; '));

if (png) {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    try {
      const { createRequire } = await import('node:module');
      const { execSync } = await import('node:child_process');
      const globalRoot = execSync('npm root -g').toString().trim();
      ({ chromium } = createRequire(path.join(globalRoot, 'x.js'))('playwright'));
    } catch (e) {
      console.log('Playwright not found; SVG only.', e.message);
    }
  }
  if (chromium) {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    for (const m of made) {
      const svg = fs.readFileSync(path.join(outDir, `${m.name}.svg`), 'utf8');
      await page.setViewportSize({ width: Math.ceil(m.w), height: Math.ceil(m.h) });
      await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
      await page.screenshot({ path: path.join(outDir, `${m.name}.png`) });
    }
    await browser.close();
  }
}
console.log('wrote', made.map((m) => `qa/debug/${m.name}.svg`).join(', '));

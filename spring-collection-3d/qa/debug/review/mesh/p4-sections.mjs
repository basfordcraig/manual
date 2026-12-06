// Probe 4: slice every body with a plane, chain the cut into loops, report closure, render SVG.
// Usage: node p4-sections.mjs [stateId|final]
import fs from 'node:fs';
import path from 'node:path';
import { spec, K, build, slice, chain, area2, HERE, stateOf } from './meshlib.mjs';

const stateArg = process.argv[2] || 'final';
const state = stateOf(stateArg);
const model = build(state);
const L = model.layout;

const COL = {
  tight: '#6d6f7a', native: '#b98d5f', gravel: '#c9c9c9', clay: '#a8693b', fill: '#8a7a4a', topsoil: '#5d8a3a', berm: '#7c6a3a',
  membrane: '#ff7f0e', concrete: '#2b2b2b', pipeWater: '#1f77b4', pipeSlotted: '#4aa3df', boxShell: '#9aa5ad', lid: '#59636b', water: '#7fd0ff', rock: '#8c8c8c', steel: '#444',
};

function section(name, n, d, ui, vi, view, flipU = false, flipV = true, opts = {}) {
  // view: {u0,u1,v0,v1} window in plane coords, scale px/ft
  const sc = opts.scale || 60;
  const U = (u) => ((flipU ? view.u1 - u : u - view.u0) * sc);
  const V = (v) => ((flipV ? view.v1 - v : v - view.v0) * sc);
  const W = (view.u1 - view.u0) * sc, H = (view.v1 - view.v0) * sc;
  const order = model.bodies.map((b, i) => ({ b, i })).sort((p, q) => p.b.capPriority - q.b.capPriority || p.i - q.i);
  const parts = [];
  const lines = [];
  const rows = [];
  for (const { b } of order) {
    if (b.ghost) continue;
    const segs = slice(b, n, d);
    if (!segs.length) continue;
    const { loops, open, zero } = chain(segs);
    let A = 0;
    let minLoopA = Infinity;
    let dPath = '';
    for (const lp of loops) {
      const a = area2(lp, ui, vi);
      A += a;
      if (Math.abs(a) < minLoopA) minLoopA = Math.abs(a);
      dPath += 'M' + lp.map((p) => `${U(p[ui]).toFixed(2)},${V(p[vi]).toFixed(2)}`).join('L') + (lp.open ? '' : 'Z');
    }
    rows.push({ id: b.id, segs: segs.length, loops: loops.length, open, zero, area: Math.abs(A), minLoopA });
    const col = COL[b.material] || '#f0f';
    parts.push(`<path d="${dPath}" fill="${col}" fill-rule="evenodd" stroke="none"/>`);
    lines.push(`<path d="${dPath}" fill="none" stroke="#000" stroke-opacity="0.55" stroke-width="${opts.lineWidth || 0.6}"/>`);
  }
  console.log(`\n--- ${name} (${stateArg}) ---`);
  for (const r of rows) console.log(`  ${r.id.padEnd(16)} segs ${String(r.segs).padStart(5)} loops ${String(r.loops).padStart(3)} open ${r.open} zeroLen ${r.zero} area ${r.area.toFixed(4)} smallestLoop ${r.minLoopA.toExponential(2)}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(0)}" height="${H.toFixed(0)}" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}"><rect width="100%" height="100%" fill="#eef3f7"/>${parts.join('')}${opts.noLines ? '' : lines.join('')}<text x="8" y="18" font-size="14" font-family="sans-serif">${name} (${stateArg})</text></svg>`;
  const f = path.join(HERE, `sec-${stateArg}-${name}.svg`);
  fs.writeFileSync(f, svg);
  return f;
}

const files = [];
const pipeY = (L.collector.points[0][1] + L.collector.points[1][1]) / 2;
// lengthwise on the centre line: plane x = 0; u = z, v = y
files.push(section('length-x0-bed', [1, 0, 0], 0, 2, 1, { u0: -6, u1: 12, v0: -3.5, v1: 8 }, false, true, { scale: 80 }));
files.push(section('length-x0-all', [1, 0, 0], 0, 2, 1, { u0: -16, u1: 46, v0: -11, v1: 9 }, false, true, { scale: 28 }));
files.push(section('length-x0-box', [1, 0, 0], 0, 2, 1, { u0: 20, u1: 30, v0: -6.5, v1: 2.5 }, false, true, { scale: 110 }));
files.push(section('length-x0.37-bed', [1, 0, 0], 0.37, 2, 1, { u0: -6, u1: 12, v0: -3.5, v1: 8 }, false, true, { scale: 80 }));
// crosswise: plane z = c; u = x, v = y (looking uphill: +x to the right)
for (const z of [-1, 0.5, 2, 4, 6, 7.5, 8.35, 9.5]) {
  files.push(section(`cross-z${z}`, [0, 0, 1], z, 0, 1, { u0: -9, u1: 9, v0: -3.5, v1: 8 }, false, true, { scale: 70 }));
}
files.push(section('cross-z24.75-box', [0, 0, 1], 24.75, 0, 1, { u0: -6, u1: 6, v0: -6.5, v1: 2.5 }, false, true, { scale: 100 }));
// level: plane y = c; u = x, v = z (plan, uphill at the top)
files.push(section(`level-pipe-y${pipeY.toFixed(2)}`, [0, 1, 0], pipeY, 0, 2, { u0: -9, u1: 9, v0: -6, v1: 12 }, false, false, { scale: 70 }));
files.push(section(`level-y${(L.gT - 0.05).toFixed(2)}-justUnderGravelTop`, [0, 1, 0], L.gT - 0.05, 0, 2, { u0: -9, u1: 9, v0: -6, v1: 12 }, false, false, { scale: 70 }));
files.push(section(`level-y${(L.gT + 0.03).toFixed(2)}-membrane`, [0, 1, 0], L.gT + 0.03, 0, 2, { u0: -9, u1: 9, v0: -6, v1: 12 }, false, false, { scale: 70 }));
files.push(section(`level-y-1.5-keyAndPipe`, [0, 1, 0], -1.5, 0, 2, { u0: -9, u1: 9, v0: -6, v1: 30 }, false, false, { scale: 40 }));
files.push(section(`level-y-4.3-box`, [0, 1, 0], -4.3, 0, 2, { u0: -6, u1: 6, v0: 20, v1: 30 }, false, false, { scale: 100 }));
console.log('\nFILES ' + files.join(' '));

import { readFileSync } from 'node:fs';
export * from '../../../src/model/index.js';
export const spec = JSON.parse(readFileSync(new URL('../../../spec/model-spec.json', import.meta.url)));

// priority-flood depression fill. returns list of pits {x,z,depth}
export function depressions(surf, x0, x1, z0, z1, h) {
  const nx = Math.round((x1 - x0) / h) + 1, nz = Math.round((z1 - z0) / h) + 1;
  const Z = new Float64Array(nx * nz), Fl = new Float64Array(nx * nz), done = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) Z[j * nx + i] = surf(x0 + i * h, z0 + j * h);
  // simple binary heap
  const heap = []; const push = (k) => { heap.push(k); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (Fl[heap[p]] <= Fl[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const t = heap[0]; const l = heap.pop(); if (heap.length) { heap[0] = l; let p = 0; for (;;) { let a = 2 * p + 1, b = a + 1, m = p; if (a < heap.length && Fl[heap[a]] < Fl[heap[m]]) m = a; if (b < heap.length && Fl[heap[b]] < Fl[heap[m]]) m = b; if (m === p) break; [heap[p], heap[m]] = [heap[m], heap[p]]; p = m; } } return t; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) { const k = j * nx + i; Fl[k] = Z[k]; done[k] = 1; push(k); }
  while (heap.length) {
    const k = pop(); const i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const q = b * nx + a; if (done[q]) continue;
      Fl[q] = Math.max(Z[q], Fl[k]); done[q] = 1; push(q);
    }
  }
  let maxD = 0, at = null, cells = 0; const pits = [];
  for (let k = 0; k < Z.length; k++) { const d = Fl[k] - Z[k]; if (d > 0.02) { cells++; pits.push([x0 + (k % nx) * h, z0 + Math.floor(k / nx) * h, d, Z[k]]); } if (d > maxD) { maxD = d; at = [x0 + (k % nx) * h, z0 + Math.floor(k / nx) * h, Z[k], Fl[k]]; } }
  return { maxD, at, cells, area: cells * h * h, pits };
}
// cluster pits
export function clusters(pits, r = 1.0) {
  const cl = [];
  for (const p of pits) { let c = cl.find((c) => Math.abs(c.x0 - r) <= p[0] + 0 && p[0] <= c.x1 + r && p[1] >= c.z0 - r && p[1] <= c.z1 + r); if (!c) { c = { x0: p[0], x1: p[0], z0: p[1], z1: p[1], maxD: 0, n: 0, at: null }; cl.push(c); } c.x0 = Math.min(c.x0, p[0]); c.x1 = Math.max(c.x1, p[0]); c.z0 = Math.min(c.z0, p[1]); c.z1 = Math.max(c.z1, p[1]); c.n++; if (p[2] > c.maxD) { c.maxD = p[2]; c.at = p; } }
  return cl;
}

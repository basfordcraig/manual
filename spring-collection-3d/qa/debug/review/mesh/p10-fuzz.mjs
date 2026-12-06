// Probe 10: slider fuzz. Random and extreme site values: closed bodies, no NaN, time, triangle count.
import { spec, K, manifold } from './meshlib.mjs';
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const defs = spec.site;
const mk = (pick) => { const o = {}; for (const d of defs) { if (d.type === 'toggle' || typeof d.value === 'boolean') o[d.id] = pick(d) > 0.5; else { const t = pick(d); const v = d.min + (d.max - d.min) * t; o[d.id] = d.step ? Math.round(v / d.step) * d.step : v; } } return o; };
const cases = [['defaults', {}], ['allMin', mk(() => 0)], ['allMax', mk(() => 1)]];
for (const d of defs) { if (typeof d.value === 'number') { cases.push([`${d.id}=min`, { [d.id]: d.min }]); cases.push([`${d.id}=max`, { [d.id]: d.max }]); } else cases.push([`${d.id}=${!d.value}`, { [d.id]: !d.value }]); }
for (let i = 0; i < 40; i++) cases.push([`random${i}`, mk(() => rnd())]);
const states = [K.FINAL_STATE, ...spec.steps.map((s) => s.state), { ...K.FINAL_STATE, demo: 'pipeBlocked' }, { ...K.FINAL_STATE, demo: 'ditchWrong' }];
let bad = 0, maxT = 0, maxTri = 0, worstT = '', worstTri = ''; const times = [];
for (let ci = 0; ci < cases.length; ci++) {
  const [name, ov] = cases[ci];
  const site = K.resolveSite(spec, ov);
  const stList = ci < 3 || name.endsWith('min') || name.endsWith('max') ? [states[0]] : [states[0], states[1 + Math.floor(rnd() * (states.length - 1))]];
  for (const st of stList) {
    let m; const t0 = performance.now();
    try { m = K.buildModel(spec, site, st); } catch (e) { bad++; console.log(`THROW ${name}: ${e.message}`); continue; }
    const dt = performance.now() - t0; times.push(dt);
    let tri = 0; const probs = [];
    for (const b of m.bodies) {
      tri += b.index.length / 3;
      let nan = 0; for (let i = 0; i < b.positions.length; i++) if (!Number.isFinite(b.positions[i])) nan++;
      const r = manifold(b);
      if (nan || r.open || r.nonManifold || r.misoriented || r.degenerate || r.zeroArea || !(r.volume > 0)) probs.push(`${b.id}{nan ${nan} open ${r.open} nm ${r.nonManifold} mis ${r.misoriented} deg ${r.degenerate} zero ${r.zeroArea} vol ${r.volume.toFixed(4)}}`);
    }
    for (const d of m.dims || []) for (const k of ['a', 'b']) if (d[k] && d[k].some((v) => !Number.isFinite(v))) probs.push(`dim ${d.id} NaN`);
    { const walk = (o, path) => { if (typeof o === 'number') { if (!Number.isFinite(o)) probs.push('flow NaN at ' + path); } else if (Array.isArray(o) || ArrayBuffer.isView(o)) { for (let i = 0; i < o.length && probs.length < 6; i++) walk(o[i], path); } else if (o && typeof o === 'object') for (const k of Object.keys(o)) walk(o[k], path + '.' + k); }; walk(m.flows, 'flows'); }
    if (m.errors && m.errors.length) probs.push('errors ' + JSON.stringify(m.errors).slice(0, 300));
    if (dt > maxT) { maxT = dt; worstT = name; }
    if (tri > maxTri) { maxTri = tri; worstTri = name; }
    if (probs.length) { bad++; console.log(`BAD ${name} ${JSON.stringify(ov).slice(0, 400)}\n    ${probs.slice(0, 6).join('\n    ')}`); }
  }
}
times.sort((a, b) => a - b);
console.log(`cases ${cases.length}, builds ${times.length}, bad ${bad}; time median ${times[times.length >> 1].toFixed(0)} ms, p95 ${times[Math.floor(times.length * 0.95)].toFixed(0)} ms, max ${maxT.toFixed(0)} ms (${worstT}); max triangles ${maxTri} (${worstTri})`);

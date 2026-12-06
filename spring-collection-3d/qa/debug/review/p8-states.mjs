import { spec, buildLayout, buildModel, evaluateChecks, FINAL_STATE, EMPTY_STATE, depressions } from './lib.mjs';
const f = (v) => +(+v).toFixed(3);
function manifold(b) { const idx = b.index, m = new Map(); let bad = 0; for (let t = 0; t < idx.length; t += 3) { const a = idx[t], c = idx[t + 1], d = idx[t + 2]; for (const [u, v] of [[a, c], [c, d], [d, a]]) { const k = u < v ? u * 4294967296 + v : v * 4294967296 + u; const s = u < v ? 1 : -1; const e = m.get(k); if (!e) m.set(k, [1, s]); else { e[0]++; e[1] += s; } } } for (const e of m.values()) if (e[0] !== 2 || e[1] !== 0) bad++; return bad; }
function volume(b) { const P = b.positions, I = b.index; let v = 0; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3; v += (P[a] * (P[c + 1] * P[d + 2] - P[c + 2] * P[d + 1]) - P[a + 1] * (P[c] * P[d + 2] - P[c + 2] * P[d]) + P[a + 2] * (P[c] * P[d + 1] - P[c + 1] * P[d])) / 6; } return v; }
const seen = new Map();
const states = [];
for (const st of spec.steps) { const k = JSON.stringify(st.state); if (!seen.has(k)) { seen.set(k, st.id); states.push([st.id + ' ' + st.name, st.state]); } }
states.push(['demo ditchWrong', { ...FINAL_STATE, demo: 'ditchWrong' }], ['demo pipeBlocked', { ...FINAL_STATE, demo: 'pipeBlocked' }], ['EMPTY', EMPTY_STATE], ['cut 0.4 no channel', { ...EMPTY_STATE, cutProgress: 0.4 }], ['cut 1 channel none', { ...EMPTY_STATE, cutProgress: 1 }], ['cut 0 channel A', { ...EMPTY_STATE, channel: 'A' }], ['cut0.4 A', { ...EMPTY_STATE, channel: 'A', cutProgress: 0.4 }], ['wall+pipe B, pipeBlocked', { ...EMPTY_STATE, cutProgress: 1, keyTrench: true, wall: true, solidPipe: true, channel: 'B', demo: 'pipeBlocked' }]);
const flagOf = { gravel: 'gravel', membrane1: 'membrane1', clayCap: 'clayCap', fillLower: 'fillLower', membrane2: 'membrane2', fillTop: 'fillTop', boxPad: 'pad', berm: 'ditch', wall: 'wall', collector: 'collector', solidPipe: 'solidPipe', boxShell: 'box', lid: 'lid', vent: 'vent', inlet: 'inlet', overflow: 'overflow', supplyOutlet: 'supply', supplyLine: 'supplyLine', drain: 'drain' };
let prevIds = null;
for (const [name, state] of states) {
  const t0 = performance.now(); const M = buildModel(spec, {}, state); const ms = performance.now() - t0; const L = M.layout; const s = L.state;
  const ids = M.bodies.map((b) => b.id);
  const probs = [];
  if (M.errors.length) probs.push('ERRORS ' + M.errors.join('|'));
  for (const b of M.bodies) { const bad = manifold(b); if (bad) probs.push('nonmanifold ' + b.id + ' ' + bad); const v = volume(b); if (!(v > 0)) probs.push('volume<=0 ' + b.id + ' ' + f(v)); if (b.stateFlag && !s[b.stateFlag]) probs.push('LEAK body ' + b.id + ' flag ' + b.stateFlag); for (let i = 0; i < b.positions.length; i++) if (!Number.isFinite(b.positions[i])) { probs.push('NaN ' + b.id); break; } }
  // grid
  const st = {}; let leakTop = 0, leakAt = null, maxNF = 0, TN = 0, order = 0;
  for (let z = -30; z <= 60; z += 0.25) for (let x = -20; x <= 20; x += 0.25) {
    L.stackAt(x, z, st);
    if (st.nat - st.top > maxNF) maxNF = st.nat - st.top;
    for (const [lo, hi] of [['base','tTop'],['nLo','nHi'],['gLo','gHi'],['m1Lo','m1Hi'],['cLo','cHi'],['flLo','flHi'],['m2Lo','m2Hi'],['ftLo','ftHi'],['pLo','pHi']]) if (st[lo] - st[hi] > 1e-9) order++;
    // what is the highest thing allowed here?
    let allow = st.nat;
    const inBed = L.bed.inM1(x, z) || L.wall.inWall(x, z) || L.bed.inClay(x, z) || L.bed.inGravel(x, z);
    if (s.wall && L.wall.inWall(x, z)) allow = Math.max(allow, L.gT);
    if (s.gravel && L.bed.inGravel(x, z)) allow = Math.max(allow, L.gT);
    if (s.membrane1 && L.bed.inM1(x, z)) allow = Math.max(allow, L.gT + L.membraneThickness);
    if (s.clayCap && L.bed.inClay(x, z)) allow = Math.max(allow, L.bed.clayTop(x, z));
    if (s.fillLower || s.fillTop || s.membrane2) allow = Math.max(allow, L.ground.FmFinal(x, z));
    if (s.pad && s.box) allow = Math.max(allow, L.box.padAt(x, z));
    if (s.box && L.box.inOuter(x, z)) allow = Math.max(allow, L.box.Gpad);
    if (s.ditch) allow += L.ditch.bermHeight;
    if (st.top - allow > leakTop) { leakTop = st.top - allow; leakAt = [x, z]; }
  }
  if (leakTop > 1e-6) probs.push('surface above anything built: ' + f(leakTop) + ' at ' + leakAt);
  if (maxNF > 1e-6) probs.push('N>F ' + f(maxNF)); if (order) probs.push('order ' + order);
  // pipe support / exposure in this state
  let hang = -1e9, hangAt = 0, expo = -1e9;
  if (s.solidPipe) for (let z = L.zWd + 0.05; z < L.zBox0 - 0.05; z += 0.05) { L.stackAt(0, z, st); const bot = L.solidPipe.invertAt(z) - L.W.pipeWallDrawn; const gapUnder = bot - Math.max(st.nat, st.flHi > st.flLo ? st.flHi : -1e9, st.ftHi > st.ftLo ? st.ftHi : -1e9); const below = bot - st.nat; if (st.top < bot && below > hang) { hang = below; hangAt = z; } const e = L.solidPipe.invertAt(z) + L.D.pipeDiameter + L.W.pipeWallDrawn - st.top; if (e > expo) expo = e; }
  const dep = depressions(L.ground.F, -12, 12, -16, 34, 0.1);
  const newIds = prevIds ? ids.filter((i) => !prevIds.includes(i)) : ids; const gone = prevIds ? prevIds.filter((i) => !ids.includes(i)) : [];
  console.log(`${name} | ${f(ms)} ms | tris ${M.stats.triangles} | +[${newIds.join(',')}] -[${gone.join(',')}] | pipe hangs ${hang > -1e8 ? f(hang) + '@z' + f(hangAt) : '-'} expo ${expo > -1e8 ? f(expo) : '-'} | deepest closed low spot ${f(dep.maxD)} at ${dep.at ? dep.at.slice(0, 2).map(f) : ''} | gw flows: ${M.flows.groundwater.map((g) => g.kind).join(',')} | dims ${M.dims.length} markers ${M.markers.map((m) => m.id).join(',')} | ${probs.length ? 'PROBLEMS: ' + probs.join(' ; ') : 'ok'}`);
  if (name.startsWith('2-6') || name.startsWith('3-1') || name.startsWith('4-3') || name.startsWith('cut 0 ')) { const c = L.channel; console.log('     channel', c.mode, 'start', c.start.map(f), 'end', c.end.map(f), 'daylight', c.daylight, 'pts', JSON.stringify(c.points.map((p) => p.map(f))), 'eye', L.eye.map(f), 'cut floor', JSON.stringify(L.cut.floor.map((p) => p.map(f)))); }
  prevIds = ids;
}

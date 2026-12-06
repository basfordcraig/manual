import { spec, buildLayout, evaluateChecks, FINAL_STATE } from './lib.mjs';
const f = (v) => +(+v).toFixed(4);
function show(label, site) {
  const L = buildLayout(spec, site, FINAL_STATE); const b = L.box; const g = L.ground;
  const ch = evaluateChecks(spec, site, L); const fails = ch.filter((c) => !c.pass).map((c) => c.id + ':' + c.reasons.join('/'));
  let expo = -1e9, at = 0, len = 0; for (let z = L.zWd + 0.05; z < L.zBox0 - 0.02; z += 0.05) { const e = L.solidPipe.invertAt(z) + L.D.pipeDiameter + L.W.pipeWallDrawn - g.F(0, z); if (e > 0) len += 0.05; if (e > expo) { expo = e; at = z; } }
  console.log('==', label, JSON.stringify(site));
  console.log('   fails:', fails.join(' ') || 'NONE (all 15 pass)');
  console.log('   Gpad', f(b.Gpad), 'rim', f(b.rim), 'floor', f(b.floor), 'inlet', f(b.inletInvert), 'overflow=water', f(b.waterLevel), 'supply', f(b.supplyInvert), 'drain', f(b.drainInvert), 'waterDepth', f(b.waterDepth), 'gal', f(b.gallons), '| supply above water', f(b.supplyInvert - b.waterLevel));
  console.log('   solid pipe top above finished ground: max', f(expo), 'at z', f(at), 'exposed length', f(len), '| invW', f(L.invW), 'gT', f(L.gT), 'O(0,zW)', f(g.O(0, L.zW)), 'O(0,zWd)', f(g.O(0, L.zWd)), 'gT-O(0,zW)', f(L.gT - g.O(0, L.zW)), 'wallTop-O(0,zWd)', f(L.gT - g.O(0, L.zWd)));
  console.log('   overflow daylight', L.overflow.daylight, 'len', f(L.overflow.length), 'drain', L.drain.daylight, f(L.drain.outfallHeight), 'supply minCover', f(L.supplyLine.minCover), 'outletCover', f(L.supplyLine.outletCover));
  return L;
}
show('defaults', {});
show('swaleDepth 4', { swaleDepth: 4 });
show('swaleDepth 2.5', { swaleDepth: 2.5 });
show('swaleWidth 10', { swaleWidth: 10 });
show('boxFall 3.5', { boxFall: 3.5 });
show('boxFall 4', { boxFall: 4 });
show('boxFall 8', { boxFall: 8 });
show('boxDistance 21, boxFall 0.5', { boxDistance: 21, boxFall: 0.5 });
show('boxDistance 22, boxFall 0.5', { boxDistance: 22, boxFall: 0.5 });
show('boxDistance 24, boxFall 1', { boxDistance: 24, boxFall: 1 });
show('eyeToWall 11', { eyeToWall: 11 });
show('eyeToWall 10', { eyeToWall: 10 });
show('slopeBelowBench 0', { slopeBelowBench: 0 });
show('slopeBelowBench 3', { slopeBelowBench: 3 });
show('benchLength 30', { benchLength: 30 });
show('hillSlope 50', { hillSlope: 50 });
show('boxHeight 4', { boxHeight: 4 });
show('frost 7', { frostDepth: 7 });
show('depth 2', { depthToTightAtEye: 2 });
show('tightSlope 20', { tightSlope: 20 });
show('tightSlope 0', { tightSlope: 0 });
show('boxDistance 8', { boxDistance: 8 });

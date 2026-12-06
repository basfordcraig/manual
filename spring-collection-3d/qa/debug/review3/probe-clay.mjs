import fs from 'node:fs';
import * as K from '../../../src/model/index.js';
const spec = JSON.parse(fs.readFileSync(new URL('../../../spec/model-spec.json', import.meta.url), 'utf8'));
const site = K.resolveSite(spec, {});
const L = K.buildLayout(spec, site, K.FINAL_STATE);
const fi = K.formatFeetInches;
const g = L.ground, bed = L.bed;
console.log('gT', L.gT, 'membrane thick', L.membraneThickness);
console.log('--- clay top along centre line (x=0): z, clayTop, thickness above membrane top, inClay, inM1, inGravel');
for (let z=-3; z<=9.2; z+=0.5) { const ct = bed.clayTop(0,z); console.log(z.toFixed(2), ct===undefined?ct:(+ct).toFixed(3), ct!=null?(ct-(L.gT+L.membraneThickness)).toFixed(3):'', bed.inClay(0,z), bed.inM1(0,z), bed.inGravel(0,z)); }
for (const zz of [1, 3, 4.5, 6, 7.5]) { console.log('--- clay top across x at z='+zz);
for (let x=-7; x<=7; x+=0.5) { const ct = bed.clayTop(x,zz); console.log(x.toFixed(2), (+ct).toFixed(3), (ct-(L.gT+L.membraneThickness)).toFixed(3), 'inClay', bed.inClay(x,zz), 'inM1', bed.inM1(x,zz), 'inGravel', bed.inGravel(x,zz), 'cut', L.cut.surf(x,zz).toFixed(2), 'N', g.N(x,zz).toFixed(2), 'F', g.F(x,zz).toFixed(2)); } }
console.log('stackAt(0,4.5)', JSON.stringify(L.stackAt(0,4.5)));
console.log('stackAt(0,7.9)', JSON.stringify(L.stackAt(0,7.9)));
console.log('stackAt(0,8.3)', JSON.stringify(L.stackAt(0,8.3)));
console.log('stackAt(3,4.5)', JSON.stringify(L.stackAt(3,4.5)));

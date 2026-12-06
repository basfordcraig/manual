import { open, settle, shot, ev } from './lib.mjs';
import { execSync } from 'node:child_process';
const { browser, page, errors } = await open({ dsf: 2 });
const cam = (c) => ev(page, (c) => window.__viewer.setCamera({ ...c, moved: true }), c);
// default lengthwise + side view: where is the collector on screen?
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await ev(page, () => window.__app.setView('side'));
const proj = (p) => page.evaluate((p) => { const v = window.__viewer.three; const THREE = null; const c = v.camera; const e = c.projectionMatrix.elements; const vec = { x: p[0], y: p[1], z: p[2] };
  const m = c.matrixWorldInverse.elements; const x = m[0]*vec.x+m[4]*vec.y+m[8]*vec.z+m[12], y = m[1]*vec.x+m[5]*vec.y+m[9]*vec.z+m[13], z = m[2]*vec.x+m[6]*vec.y+m[10]*vec.z+m[14];
  const cx = e[0]*x+e[4]*y+e[8]*z+e[12], cy = e[1]*x+e[5]*y+e[9]*z+e[13], cw = e[3]*x+e[7]*y+e[11]*z+e[15];
  return [ (cx/cw*0.5+0.5)*v.rig.width, (-cy/cw*0.5+0.5)*v.rig.height ]; }, p);
let q = await proj([0, -0.4, 4.4]);
console.log('pipe at', q);
await shot(page, 'd01-length-side-default-pipe', { x: Math.max(0, q[0] - 100), y: q[1] - 60, width: 200, height: 120 });
// orbit series: fraction of blue inside the pipe band
for (let i = 0; i < 6; i++) {
  await cam({ target: [0, -0.3, 4.5], distance: 14, theta: -Math.PI / 2 + i * 0.12, phi: 1.3 });
  q = await proj([0.02, -0.52, 4.4]);
  await shot(page, `d02-orbit-${i}`, { x: q[0] - 80, y: q[1] - 50, width: 160, height: 100 });
}
// step 4-5 collector (app's own view)
await ev(page, () => window.__app.goStep('4-5'));
await shot(page, 'd03-step-4-5');
q = await proj([0.02, -0.52, 4.4]);
await shot(page, 'd03-step-4-5-pipe', { x: q[0] - 100, y: q[1] - 60, width: 200, height: 120 });
await ev(page, () => window.__app.goStep('4-7'));
await shot(page, 'd04-step-4-7');
await ev(page, () => window.__app.goStep(null));
await ev(page, () => window.__app.setSection({ mode: 'cross' }));
await ev(page, () => window.__app.setView('front'));
q = await proj([0, -0.5, 4.4167]);
await shot(page, 'd05-cross-front-default');
await shot(page, 'd05-cross-front-default-pipe', { x: q[0] - 60, y: q[1] - 40, width: 120, height: 80 });
console.log(errors);
await browser.close();

import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open();
const info = await page.evaluate(() => ({ r: window.__viewer.sectionRanges, L: (({zW,zCap,zBox0,zOut,gT,invW,Ecrest}) => ({zW,zCap,zBox0,zOut,gT,invW,Ecrest}))(window.__app.model.layout) }));
console.log(JSON.stringify(info));
const r = info.r;
// default section views (panel closed)
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await shot(page, 'b01-length');
console.log('cam length', await page.evaluate(() => JSON.stringify(window.__viewer.getCamera())));
await ev(page, () => window.__app.setView('side'));
await shot(page, 'b02-length-side');
await ev(page, () => window.__app.setView('3d'));
for (const z of [r.crossZ[0], 0, 0.9, 3, r.crossZ[2], 7.5, 8.2, 9, 12, 20, r.crossZ[1]]) {
  await ev(page, (z) => window.__app.setSection({ mode: 'cross', crossZ: z }), z);
  await shot(page, `b03-cross-z${z.toFixed(1)}`);
}
await ev(page, () => window.__app.setView('front'));
await ev(page, (z) => window.__app.setSection({ mode: 'cross', crossZ: z }), r.crossZ[2]);
await shot(page, 'b04-cross-front');
await ev(page, () => window.__app.setView('3d'));
for (const y of [r.levelY[0], -3.5, r.levelY[2], -1.5, 0, 2, r.levelY[1]]) {
  await ev(page, (y) => window.__app.setSection({ mode: 'level', levelY: y }), y);
  await shot(page, `b05-level-y${y.toFixed(2)}`);
}
await ev(page, () => window.__app.setView('top'));
await ev(page, (y) => window.__app.setSection({ mode: 'level', levelY: y }), r.levelY[2]);
await shot(page, 'b06-level-top');
await ev(page, () => window.__app.setView('3d'));
await ev(page, () => window.__app.setSection({ mode: 'corner' }));
await shot(page, 'b07-corner');
for (const z of [0, 8.2, 20]) {
  await ev(page, (z) => window.__app.setSection({ mode: 'corner', crossZ: z }), z);
  await shot(page, `b07-corner-z${z}`);
}
console.log(errors);
await browser.close();

import { open, settle } from './lib.mjs';
const { browser, page, errs } = await open({ w: 1300, h: 800 });
const cam = async (c) => { await page.evaluate((c) => { const v = window.__viewer; v.setCamera({ ...v.getCamera(), ...c, moved: true }); }, c); await settle(page, 700); };
const shot = async (name) => { await page.screenshot({ path: name + '.png' }); console.log('shot', name); };
// 1 lengthwise section, straight side view of the bed
await page.evaluate(() => window.__app.setSection({ mode: 'length' }));
await settle(page);
for (const th of [Math.PI/2, -Math.PI/2]) {
  await cam({ target: [0, 0.8, 4], distance: 26, theta: th, phi: Math.PI/2 - 0.02 });
  await shot('A-length-bed-theta' + (th>0?'p':'n'));
}
console.log(JSON.stringify(await page.evaluate(() => window.__viewer.getCamera())));
// with dimensions
await page.evaluate(() => window.__app.setOverlay('dimensions', true));
await cam({ target: [0, 0.8, 4], distance: 30, theta: Math.PI/2, phi: Math.PI/2 - 0.02 });
await shot('A2-length-bed-dims');
await page.evaluate(() => window.__app.setOverlay('dimensions', false));
// box area
await cam({ target: [0, -2, 25], distance: 30, theta: Math.PI/2, phi: Math.PI/2 - 0.02 });
await shot('B-length-box');
await page.evaluate(() => window.__app.setOverlay('water', true));
await cam({ target: [0, -1, 14], distance: 55, theta: Math.PI/2, phi: Math.PI/2 - 0.02 });
await shot('B2-length-water');
await page.evaluate(() => window.__app.setOverlay('water', false));
// crosswise at 4.5
await page.evaluate(() => window.__app.setSection({ mode: 'cross', crossZ: 4.5 }));
await settle(page);
for (const th of [0, Math.PI]) { await cam({ target: [0, 1.5, 4.5], distance: 28, theta: th, phi: Math.PI/2 - 0.02 }); await shot('C-cross-4.5-theta' + (th?'pi':'0')); }
await page.evaluate(() => window.__app.setSection({ mode: 'cross', crossZ: 1 }));
await settle(page);
for (const th of [0, Math.PI]) { await cam({ target: [0, 1.5, 1], distance: 28, theta: th, phi: Math.PI/2 - 0.02 }); await shot('C-cross-1-theta' + (th?'pi':'0')); }
// level cut at pipe level, top view
await page.evaluate(() => window.__app.setSection({ mode: 'level', levelY: -0.35 }));
await settle(page);
await cam({ target: [0, -0.35, 5], distance: 30, theta: 0, phi: 0.02 });
await shot('D-level-pipe-top');
await page.evaluate(() => window.__app.setSection({ mode: 'level', levelY: 0.5 }));
await settle(page);
await cam({ target: [0, 0.5, 5], distance: 30, theta: 0, phi: 0.02 });
await shot('D-level-0.5-top');
console.log('errs', errs);
await browser.close();

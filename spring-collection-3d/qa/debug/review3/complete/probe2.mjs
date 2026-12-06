import { open, settle, ready, diffCount, save, OUT } from './lib.mjs';
import fs from 'node:fs';
const { browser, context, page, errors, requests } = await open();
const cam = () => page.evaluate(() => { const c = window.__viewer.getCamera(); return c; });
const log = (...a) => console.log(...a);
log('CAMERA KEYS', JSON.stringify(await cam()));
// ---------- view buttons
for (const z of ['Collection works', 'Whole site']) {
  await page.click(`.seg-zoom button:has-text("${z}")`);
  await settle(page, 1200);
  for (const v of ['3D', 'Top', 'Side', 'Front', 'Reset']) {
    await page.click(`.seg-views button:has-text("${v}")`);
    await page.waitForTimeout(120);
    const mid = await cam();
    await settle(page, 1300);
    const end = await cam();
    log('VIEW', z, v, 'mid', JSON.stringify({ t: +mid.theta?.toFixed(2), p: +mid.phi?.toFixed(2), d: +mid.distance?.toFixed(1) }), 'end', JSON.stringify({ t: +end.theta?.toFixed(2), p: +end.phi?.toFixed(2), d: +end.distance?.toFixed(1), dir: end.dir, preset: end.preset, zoom: end.zoomLevel }));
    save(`view-${z.split(' ')[0]}-${v}.png`, await page.screenshot());
  }
}
await page.click(`.seg-zoom button:has-text("Collection works")`);
await settle(page, 1200);
// ---------- sections
await page.click('button.tab[data-tab="sections"]');
await settle(page, 300);
const secInfo = await page.evaluate(() => ({ ranges: window.__viewer.sectionRanges, modes: [...document.querySelectorAll('.mode-btn')].map(b => b.innerText.replace(/\n/g, ' / ')), keyItems: [...document.querySelectorAll('.key-grid > *')].map(k => k.innerText.trim()), L: { zW: window.__app.model.layout.zW, zCap: window.__app.model.layout.zCap, zBox1: window.__app.model.layout.zBox1 } }));
log('SECTIONS', JSON.stringify(secInfo));
for (const m of ['Lengthwise', 'Crosswise', 'Level', 'Corner cutaway']) {
  await page.click(`.mode-btn:has-text("${m}")`);
  await settle(page, 1500);
  save(`section-${m.split(' ')[0]}-panel.png`, await page.screenshot());
  await page.evaluate(() => window.__app.closePanel());
  await settle(page, 1500);
  save(`section-${m.split(' ')[0]}.png`, await page.screenshot());
  if (m === 'Level') { await page.click('.seg-views button:has-text("Top")'); await settle(page, 1500); save('section-Level-top.png', await page.screenshot()); await page.click('.seg-views button:has-text("3D")'); await settle(page, 1200); }
  await page.click('button.tab[data-tab="sections"]');
  await settle(page, 300);
}
// ---------- slider while rotating (CDP multi touch)
await page.click(`.mode-btn:has-text("Crosswise")`);
await settle(page, 1500);
const cdp = await context.newCDPSession(page);
const sliderBox = await page.locator('input[aria-label="Crosswise cut position"]').boundingBox();
log('slider box', JSON.stringify(sliderBox));
const before = { cam: await cam(), z: await page.evaluate(() => window.__viewer.state.section.crossZ), val: await page.locator('input[aria-label="Crosswise cut position"]').inputValue() };
const A = { x: 200, y: 200 };
const sy = sliderBox.y + sliderBox.height / 2;
const thumbX = sliderBox.x + sliderBox.width * ((Number(before.val) - secInfo.ranges.crossZ[0]) / (secInfo.ranges.crossZ[1] - secInfo.ranges.crossZ[0]));
const tp = (id, x, y) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, A.x, A.y)] });
for (let i = 1; i <= 5; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, A.x + i * 8, A.y)] }); await page.waitForTimeout(30); }
const midCam = await cam();
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, A.x + 40, A.y), tp(2, thumbX, sy)] });
for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, A.x + 40 + i * 8, A.y), tp(2, thumbX + i * 12, sy)] }); await page.waitForTimeout(30); }
const during = { cam: await cam(), z: await page.evaluate(() => window.__viewer.state.section.crossZ), val: await page.locator('input[aria-label="Crosswise cut position"]').inputValue() };
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await settle(page, 800);
log('ROTATE+SLIDER before', JSON.stringify({ theta: before.cam.theta, z: before.z, val: before.val }), 'after 1-finger', midCam.theta, 'during 2 touches', JSON.stringify({ theta: during.cam.theta, z: during.z, val: during.val }));
save('rotate-plus-slider.png', await page.screenshot());
await page.evaluate(() => { window.__app.setSection({ mode: 'none' }); window.__app.closePanel(); });
await page.click('.seg-views button:has-text("Reset")');
await settle(page, 1500);
// ---------- gestures
const c0 = await cam();
// one finger rotate
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 200, 450)] });
for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 200 + i * 10, 450)] }); await page.waitForTimeout(16); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const c1 = await cam(); await page.waitForTimeout(350); const c1b = await cam(); await settle(page, 900); const c1c = await cam();
log('ROTATE theta', c0.theta, '->', c1.theta, 'inertia +350ms', c1b.theta, 'settled', c1c.theta, 'target moved', JSON.stringify(c0.target) !== JSON.stringify(c1c.target), 'dist', c0.distance, c1c.distance);
// pinch
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 180, 450), tp(2, 240, 450)] });
for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 180 - i * 8, 450), tp(2, 240 + i * 8, 450)] }); await page.waitForTimeout(16); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await settle(page, 900); const c2 = await cam();
log('PINCH OUT distance', c1c.distance, '->', c2.distance, 'theta', c1c.theta, c2.theta);
// two finger pan
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 180, 450), tp(2, 240, 450)] });
for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 180 + i * 8, 450 + i * 6), tp(2, 240 + i * 8, 450 + i * 6)] }); await page.waitForTimeout(16); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await settle(page, 900); const c3 = await cam();
log('PAN target', JSON.stringify(c2.target), '->', JSON.stringify(c3.target), 'distance', c2.distance, c3.distance);
// under the ground: drag up a lot (tilt down to horizon) many times
for (let k = 0; k < 6; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 200, 300)] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 200, 300 + i * 40)] }); await page.waitForTimeout(10); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
}
await settle(page, 900);
const under1 = await page.evaluate(() => { const v = window.__viewer; const c = v.getCamera(); const L = window.__app.model.layout; const st = c; const pos = v.cameraPosition ? v.cameraPosition() : null; return { c, pos }; });
log('TILT DOWN', JSON.stringify(under1));
save('gesture-tilt-down.png', await page.screenshot());
for (let k = 0; k < 6; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 200, 800)] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 200, 800 - i * 40)] }); await page.waitForTimeout(10); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
}
await settle(page, 900);
log('TILT UP', JSON.stringify(await cam()));
save('gesture-tilt-up.png', await page.screenshot());
// pan far away + zoom far out: lost?
for (let k = 0; k < 15; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 100, 300), tp(2, 160, 300)] });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 100 + i * 25, 300 + i * 40), tp(2, 160 + i * 25, 300 + i * 40)] }); await page.waitForTimeout(8); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(120);
}
await settle(page, 900);
log('PAN FAR', JSON.stringify(await cam()));
save('gesture-pan-far.png', await page.screenshot());
for (let k = 0; k < 12; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 60, 450), tp(2, 350, 450)] });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 60 + i * 13, 450), tp(2, 350 - i * 13, 450)] }); await page.waitForTimeout(8); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(120);
}
await settle(page, 900);
log('ZOOM FAR OUT', JSON.stringify(await cam()));
save('gesture-zoom-out.png', await page.screenshot());
await page.click('.seg-views button:has-text("Reset")');
await settle(page, 1500);
log('AFTER RESET', JSON.stringify(await cam()));
save('gesture-after-reset.png', await page.screenshot());
log('ERRORS', errors);
const ext = requests.filter(u => !u.startsWith('http://127.0.0.1:4315/') && !u.startsWith('data:') && !u.startsWith('blob:'));
log('REQUESTS', requests.length, 'external', ext);
await browser.close();

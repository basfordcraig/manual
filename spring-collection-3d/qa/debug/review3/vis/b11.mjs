// Reviewer probe: dark theme, camera limits, ghost box, key swatches, cut slider while rotated.
import { open, settle, shot, ev } from './lib.mjs';

const { browser, page, errors } = await open({ dsf: 2 });
const log = (...a) => console.log(...a);

// ghost vs shell extents
log('boxes', JSON.stringify(await page.evaluate(() => {
  const out = {};
  for (const e of window.__viewer.three.entries()) {
    const id = e.body ? e.body.id : e.id;
    if (/^box|lid$/i.test(id)) { const b = e.bbox || (e.mesh && e.mesh.geometry && (e.mesh.geometry.computeBoundingBox(), e.mesh.geometry.boundingBox)); out[id] = b ? { min: (b.min.toArray ? b.min.toArray() : b.min).map((v) => +v.toFixed(3)), max: (b.max.toArray ? b.max.toArray() : b.max).map((v) => +v.toFixed(3)) } : Object.keys(e); }
  }
  return out;
})));

// pan far away with two fingers, then try to dive under ground
const client = await page.context().newCDPSession(page);
async function twoFinger(dx, dy, steps = 20) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 450, id: 1 }, { x: 250, y: 450, id: 2 }] });
  for (let i = 1; i <= steps; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150 + (dx * i) / steps, y: 450 + (dy * i) / steps, id: 1 }, { x: 250 + (dx * i) / steps, y: 450 + (dy * i) / steps, id: 2 }] });
    await page.waitForTimeout(20);
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
}
for (let k = 0; k < 8; k++) await twoFinger(200, 250);
await settle(page);
log('after pan x8', JSON.stringify(await page.evaluate(() => window.__viewer.getCamera())));
await shot(page, 'j01-panned-far.png');
// one-finger drag upward many times: try to get below the ground
async function oneFinger(dx, dy, steps = 20) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 500, id: 1 }] });
  for (let i = 1; i <= steps; i++) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200 + (dx * i) / steps, y: 500 + (dy * i) / steps, id: 1 }] }); await page.waitForTimeout(20); }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
}
await ev(page, () => window.__app.setView('reset'));
for (let k = 0; k < 6; k++) await oneFinger(0, -300);
await settle(page);
log('after tilt-down x6', JSON.stringify(await page.evaluate(() => { const c = window.__viewer.getCamera(); const p = window.__viewer.three.camera.position; return { ...c, camY: +p.y.toFixed(2) }; })));
await shot(page, 'j02-tilted-low.png');
// programmatic: target deep under ground, phi beyond limit
await ev(page, () => window.__viewer.setCamera({ target: [0, -30, 10], distance: 3, theta: 0.4, phi: 3, moved: true }));
log('forced under', JSON.stringify(await page.evaluate(() => { const c = window.__viewer.getCamera(); const p = window.__viewer.three.camera.position; return { ...c, cam: p.toArray().map((v) => +v.toFixed(2)) }; })));
await shot(page, 'j03-forced-under.png');
await ev(page, () => window.__viewer.setCamera({ target: [500, 0, 900], distance: 40, theta: 2, phi: 1.2, moved: true }));
log('forced far', JSON.stringify(await page.evaluate(() => window.__viewer.getCamera())));
await shot(page, 'j04-forced-far.png');
// low camera near the hillside uphill of the works: is the camera inside the hill?
await ev(page, () => window.__viewer.setCamera({ target: [0, 0, 4], distance: 30, theta: Math.PI, phi: 1.55, moved: true }));
log('uphill low', JSON.stringify(await page.evaluate(() => { const c = window.__viewer.getCamera(); const p = window.__viewer.three.camera.position; return { ...c, cam: p.toArray().map((v) => +v.toFixed(2)) }; })));
await shot(page, 'j05-uphill-low.png');
await ev(page, () => window.__viewer.setCamera({ target: [0, 0, 4], distance: 30, theta: Math.PI / 2, phi: 1.55, moved: true }));
await shot(page, 'j05-side-low.png');

// cut sliders while rotated, with pull-apart and see-through
await ev(page, () => { window.__app.setView('reset'); window.__app.setSection({ mode: 'cross', crossZ: 6 }); });
await ev(page, () => { const c = window.__viewer.getCamera(); window.__viewer.setCamera({ target: [0, 0, 6], distance: 26, theta: 0.9, phi: 1.2, moved: true }); });
await shot(page, 'j06-cross-z6-rotated.png');
await ev(page, () => window.__app.setSection({ crossZ: 12 }));
await shot(page, 'j06-cross-z12-rotated.png');
await ev(page, () => { window.__app.setSection({ crossZ: 6 }); window.__viewer.setCamera({ target: [0, 0, 6], distance: 26, theta: Math.PI - 0.6, phi: 1.2, moved: true }); });
await shot(page, 'j06-cross-z6-from-behind.png');
await ev(page, () => { window.__app.setSection({ mode: 'length' }); window.__viewer.setCamera({ target: [0, 0, 8], distance: 34, theta: Math.PI / 2 - 0.2, phi: 1.25, moved: true }); });
await shot(page, 'j07-length-from-cut-away-side.png');
await ev(page, () => { window.__app.setView('reset'); window.__app.setSection({ mode: 'length' }); window.__app.setExplode(0.6); });
await shot(page, 'j08-length-explode-0.6.png');
await ev(page, () => { window.__app.setSection({ mode: 'cross', crossZ: 4.4 }); });
await shot(page, 'j08-cross-explode-0.6.png');
await ev(page, () => { window.__app.setExplode(0); window.__app.setPeel(3); window.__app.setSection({ mode: 'length' }); });
await shot(page, 'j09-length-peel3.png');
await ev(page, () => { window.__app.setPeel(0); window.__app.setSeeThrough(true); });
await shot(page, 'j10-length-seethrough.png');
await ev(page, () => { window.__app.setSection({ mode: 'level', levelY: -0.35 }); });
await shot(page, 'j10-level-seethrough.png');
await ev(page, () => { window.__app.setSeeThrough(false); window.__app.setSection({ mode: 'none' }); window.__app.setView('reset'); });

// key in the Sections panel, light
await ev(page, () => { window.__app.setSection({ mode: 'length' }); window.__app.openPanel('sections'); });
await page.waitForTimeout(400);
await shot(page, 'k01-sections-panel-light.png');
await page.evaluate(() => { const p = document.querySelector('.panel-body, .sheet-body, [class*=panel] [class*=body]'); const k = document.querySelector('[class*=key]'); if (k) k.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(300);
await shot(page, 'k02-sections-key-light.png');
log('key', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[class*=key] li, [class*=key-row], [class*=swatch]')].slice(0, 40).map((e) => e.textContent.trim().slice(0, 40)))));
await ev(page, () => window.__app.openPanel(null));

// dark theme
await ev(page, () => { window.__app.setTheme('dark'); window.__app.setSection({ mode: 'none' }); window.__app.setView('reset'); });
await shot(page, 'l01-dark-opening.png');
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await shot(page, 'l02-dark-length.png');
await ev(page, () => window.__viewer.setCamera({ target: [0, 0.2, 4.5], distance: 22, theta: -Math.PI / 2, phi: 1.5, moved: true }));
await shot(page, 'l03-dark-length-close.png');
await ev(page, () => { window.__app.setView('reset'); window.__app.setSection({ mode: 'cross', crossZ: 4.4 }); window.__app.setOverlay('dimensions', true); });
await shot(page, 'l04-dark-cross-dims.png');
await ev(page, () => { window.__app.setSection({ mode: 'level', levelY: -0.35 }); window.__app.setOverlay('dimensions', false); window.__app.setOverlay('water', true); });
await shot(page, 'l05-dark-level-water.png');
await ev(page, () => { window.__app.setSection({ mode: 'length' }); window.__app.setOverlay('frost', true); window.__app.setOverlay('water', false); });
await shot(page, 'l06-dark-length-frost.png');
await ev(page, () => { window.__app.setOverlay('frost', false); window.__app.setSection({ mode: 'none' }); window.__app.setZoom('site'); window.__app.setOverlay('runoff', true); });
await shot(page, 'l07-dark-site-runoff.png');
await ev(page, () => { window.__app.setOverlay('runoff', false); window.__app.setZoom('works'); window.__app.setSeeThrough(true); });
await shot(page, 'l08-dark-seethrough.png');
await ev(page, () => { window.__app.setSeeThrough(false); window.__app.goStep('4-3'); });
await shot(page, 'l09-dark-step-4-3.png');
await ev(page, () => { window.__app.goStep(null); window.__app.setSection({ mode: 'length' }); window.__app.openPanel('sections'); });
await page.waitForTimeout(400);
await page.evaluate(() => { const k = document.querySelector('[class*=key]'); if (k) k.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(300);
await shot(page, 'l10-dark-sections-key.png');

// adaptive sharpness during a touch orbit at 2x
await ev(page, () => { window.__app.openPanel(null); window.__app.setTheme('light'); });
await page.evaluate(() => { window.__r = []; window.__ron = true; (function t() { if (!window.__ron) return; window.__r.push(+(+window.__viewer.pixelRatio).toFixed(2)); requestAnimationFrame(t); })(); });
await oneFinger(250, 40, 40);
log('ratios during touch orbit (2x)', JSON.stringify(await page.evaluate(() => { window.__ron = false; return [...new Set(window.__r)]; })));
await settle(page, 800);
log('ratio after', await page.evaluate(() => window.__viewer.pixelRatio));
log('errors', JSON.stringify(errors));
await browser.close();

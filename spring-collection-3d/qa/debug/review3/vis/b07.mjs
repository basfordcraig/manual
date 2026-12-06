import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open({ dsf: 1 });
const cam = (c) => ev(page, (c) => window.__viewer.setCamera({ ...c, moved: true }), c);
console.log('peel', await page.evaluate(() => JSON.stringify(window.__viewer.peelSteps.map(p => p.label))));
// helpers
for (const h of ['person', 'shovel', 'grid']) await ev(page, (h) => window.__app.setHelper(h, true), h);
await shot(page, 'g01-helpers-works-3d');
await ev(page, () => window.__app.setZoom('site'));
await shot(page, 'g01-helpers-site-3d');
await ev(page, () => window.__app.setZoom('works'));
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await shot(page, 'g01-helpers-length');
await ev(page, () => window.__app.setView('side'));
await shot(page, 'g01-helpers-length-side');
await cam({ target: [3, 3, 6], distance: 26, theta: -0.7, phi: 1.2 });
await shot(page, 'g01-helpers-close');
await ev(page, () => window.__app.setSection({ mode: 'none' }));
await cam({ target: [3, 5, 6], distance: 30, theta: -0.5, phi: 1.1 });
await shot(page, 'g01-helpers-close-nosection');
await cam({ target: [0, 5, 6], distance: 40, theta: 0, phi: 0.01 });
await shot(page, 'g01-helpers-top');
for (const h of ['person', 'shovel', 'grid']) await ev(page, (h) => window.__app.setHelper(h, false), h);
// peel
await ev(page, () => window.__app.setView('reset'));
await ev(page, () => window.__app.viewer.frame('bed'));
for (let n = 0; n <= 8; n++) { await ev(page, (n) => window.__app.setPeel(n), n); await shot(page, `g02-peel-${n}`); }
await ev(page, () => window.__app.setSection({ mode: 'length' }));
for (const n of [2, 4, 6, 7]) { await ev(page, (n) => window.__app.setPeel(n), n); await shot(page, `g03-peel-length-${n}`); }
await ev(page, () => window.__app.setPeel(0));
// explode
await ev(page, () => window.__app.setSection({ mode: 'none' }));
for (const t of [0.3, 1]) { await ev(page, (t) => window.__app.setExplode(t), t); await shot(page, `g04-explode-${t}`); }
for (const m of ['length', 'cross', 'level', 'corner']) { await ev(page, (m) => window.__app.setSection({ mode: m }), m); await shot(page, `g05-explode-1-${m}`); }
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await ev(page, () => window.__app.setView('side'));
await shot(page, 'g05-explode-1-length-side');
await ev(page, () => window.__app.setOverlay('dimensions', true));
await shot(page, 'g05-explode-1-length-side-dims');
await ev(page, () => window.__app.setOverlay('dimensions', false));
await ev(page, () => window.__app.setOverlay('water', true));
await shot(page, 'g05-explode-1-length-side-water');
await ev(page, () => window.__app.setOverlay('water', false));
await ev(page, () => window.__app.setExplode(0.5));
await ev(page, () => window.__app.setView('3d'));
await shot(page, 'g05-explode-0.5-length');
await ev(page, () => window.__app.setExplode(0));
// see-through
await ev(page, () => window.__app.setSection({ mode: 'none' }));
await ev(page, () => window.__app.setSeeThrough(true));
await ev(page, () => window.__app.setView('reset'));
await shot(page, 'g06-see-works-3d');
await ev(page, () => window.__app.viewer.frame('bed'));
await shot(page, 'g06-see-bed-3d');
for (const v of ['top', 'side', 'front']) { await ev(page, (v) => window.__app.setView(v), v); await shot(page, 'g06-see-bed-' + v); }
await ev(page, () => window.__app.setView('3d'));
for (const m of ['length', 'cross', 'level', 'corner']) { await ev(page, (m) => window.__app.setSection({ mode: m }), m); await shot(page, `g07-see-${m}`); }
await ev(page, () => window.__app.setSection({ mode: 'none' }));
await ev(page, () => window.__app.setExplode(1));
await shot(page, 'g08-see-explode');
console.log(errors);
await browser.close();

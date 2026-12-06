import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open({ dsf: 1 });
const cam = (c) => ev(page, (c) => window.__viewer.setCamera({ ...c, moved: true }), c);
const labelsInfo = () => page.evaluate(() => {
  const els = [...document.querySelectorAll('.scv-label')].filter(e => e.style.display !== 'none');
  const rects = els.map(e => { const b = e.querySelector('.scv-box').getBoundingClientRect(); return { id: e.dataset.id, x0: b.left, y0: b.top, x1: b.right, y1: b.bottom, t: e.textContent.slice(0, 40) }; });
  const over = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0) over.push([a.id, b.id]); }
  // labels under the top bar / tab bar / sheet
  const ui = [...document.querySelectorAll('.topbar .tb-row > *, .tabbar, .sheet:not([hidden]), .stepbar:not([hidden]), .banner:not([hidden])')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
  const under = rects.filter(a => ui.some(b => a.x0 < b.right && a.x1 > b.left && a.y0 < b.bottom && a.y1 > b.top)).map(a => a.id);
  return { n: rects.length, over, under, ids: rects.map(r => r.id) };
});
const go = async (name) => { await shot(page, name); console.log(name, JSON.stringify(await labelsInfo())); };
// dimensions
await ev(page, () => window.__app.setOverlay('dimensions', true));
await go('e01-dims-works-3d');
for (const v of ['top', 'side', 'front']) { await ev(page, (v) => window.__app.setView(v), v); await go('e01-dims-works-' + v); }
await ev(page, () => window.__app.setView('3d'));
await ev(page, () => window.__app.setZoom('site'));
await go('e02-dims-site-3d');
await ev(page, () => window.__app.setView('top'));
await go('e02-dims-site-top');
await ev(page, () => window.__app.setView('3d'));
await ev(page, () => window.__app.setZoom('works'));
for (const m of ['length', 'cross', 'level', 'corner']) {
  await ev(page, (m) => window.__app.setSection({ mode: m }), m);
  await go('e03-dims-' + m);
  if (m === 'length') { await ev(page, () => window.__app.setView('side')); await go('e03-dims-length-side'); await ev(page, () => window.__app.setView('3d')); }
  if (m === 'cross') { await ev(page, () => window.__app.setView('front')); await go('e03-dims-cross-front'); await ev(page, () => window.__app.setView('3d')); }
  if (m === 'level') { await ev(page, () => window.__app.setView('top')); await go('e03-dims-level-top'); await ev(page, () => window.__app.setView('3d')); }
}
// close ups with dims
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await cam({ target: [0, 0.2, 4.5], distance: 22, theta: -Math.PI / 2, phi: 1.5 });
await go('e04-dims-length-close-bed');
await cam({ target: [0, -2.5, 25], distance: 24, theta: -Math.PI / 2, phi: 1.5 });
await go('e04-dims-length-close-box');
await cam({ target: [0, 2, 4.5], distance: 34, theta: -1.0, phi: 1.2 });
await go('e04-dims-length-oblique');
console.log(errors);
await browser.close();

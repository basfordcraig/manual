import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open({ dsf: 2 });
await ev(page, () => { window.__app.setSection({ mode: 'length' }); window.__app.openPanel('sections'); });
await page.waitForTimeout(400);
// full key text + scroll shots
const info = await page.evaluate(() => {
  const sw = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /Washed gravel|Surface runoff/.test(e.textContent));
  const row = sw[0];
  let list = row; for (let i = 0; i < 4 && list.parentElement; i++) { list = list.parentElement; if (list.children.length >= 8) break; }
  let sc = list; while (sc && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
  window.__sc = sc;
  return { items: [...list.children].map((c) => c.textContent.trim()), cls: list.className, sc: sc ? sc.className : null, sh: sc ? [sc.scrollHeight, sc.clientHeight] : null };
});
console.log(JSON.stringify(info));
for (let i = 0; i < 4; i++) {
  await page.evaluate((i) => { if (window.__sc) window.__sc.scrollTop = i * (window.__sc.clientHeight - 30); }, i);
  await page.waitForTimeout(250);
  await shot(page, `k1${i}-sections-scroll-${i}.png`);
}
const close = async () => { await page.evaluate(() => { const b = document.querySelector('button[aria-label*="Close"], button[title*="Close"]'); if (b) b.click(); }); await page.waitForTimeout(400); await settle(page); };
await close();
console.log('panel open?', await page.evaluate(() => !!document.querySelector('.sheet.is-open, .panel.is-open, [class*=sheet][class*=open]')));
await ev(page, () => { window.__app.setTheme('dark'); window.__app.setSection({ mode: 'none' }); window.__app.setView('reset'); });
await shot(page, 'n01-dark-opening.png');
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await shot(page, 'n02-dark-length.png');
await ev(page, () => window.__viewer.setCamera({ target: [0, 0.2, 4.5], distance: 22, theta: -Math.PI / 2, phi: 1.5, moved: true }));
await shot(page, 'n03-dark-length-close.png');
await ev(page, () => { window.__app.setView('reset'); window.__app.setSection({ mode: 'cross', crossZ: 4.4 }); window.__app.setOverlay('dimensions', true); });
await shot(page, 'n04-dark-cross-dims.png');
await ev(page, () => { window.__app.setSection({ mode: 'none' }); window.__app.setOverlay('dimensions', false); window.__app.setSeeThrough(true); });
await shot(page, 'n05-dark-seethrough.png');
await ev(page, () => { window.__app.setSeeThrough(false); window.__app.setZoom('site'); });
await shot(page, 'n06-dark-site.png');
await ev(page, () => { window.__app.setZoom('works'); window.__app.goStep('4-3'); });
await shot(page, 'n07-dark-step-4-3.png');
await ev(page, () => { window.__app.goStep(null); window.__app.setSection({ mode: 'level', levelY: -0.35 }); window.__app.setView('top'); });
await shot(page, 'n08-dark-level-top.png');
// light: finished box walls from the side for the pink ghost
await ev(page, () => { window.__app.setTheme('light'); window.__app.setSection({ mode: 'none' }); window.__app.setView('reset'); });
await ev(page, () => window.__viewer.setCamera({ target: [0, 0.5, 24.7], distance: 14, theta: 0.6, phi: 1.25, moved: true }));
await shot(page, 'n09-finished-box-pink.png');
console.log('ghost', JSON.stringify(await page.evaluate(() => { const e = window.__viewer.three.entries().find((e) => (e.body ? e.body.id : e.id) === 'boxGhostMin'); const b = e.body || {}; return { keys: Object.keys(b), label: b.label, ghost: b.ghost, material: b.material, note: b.note, visible: e.mesh ? e.mesh.visible : null }; })));
console.log('errors', JSON.stringify(errors));
await browser.close();

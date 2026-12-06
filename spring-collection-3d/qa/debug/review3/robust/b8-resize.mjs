import { launch, open, settle, shot } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch();
const out = {};
const { page, log } = await open(b);
const geom = () => page.evaluate(() => {
  const v = window.__viewer; const r = v.three.renderer; const c = r.domElement; const cam = v.three.camera; const rect = c.getBoundingClientRect(); const stage = c.parentElement.getBoundingClientRect();
  const cc = v.getCamera(); const st = v.state;
  const vw = window.innerWidth, vh = window.innerHeight;
  const labels = [...document.querySelectorAll('.scv-label')].filter((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.1).map((e) => { const q = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 30), off: q.right < 0 || q.bottom < 0 || q.left > vw || q.top > vh, clipped: q.left < -1 || q.top < -1 || q.right > vw + 1 || q.bottom > vh + 1 }; });
  const over = [...document.querySelectorAll('.topbar, .tabbar, .sheet, header, nav')].map((e) => { const q = e.getBoundingClientRect(); return { cls: e.className.slice(0, 30), w: Math.round(q.width), h: Math.round(q.height), right: Math.round(q.right), bottom: Math.round(q.bottom) }; });
  return { vw, vh, canvasCss: [Math.round(rect.width), Math.round(rect.height)], buffer: [c.width, c.height], pixelRatio: v.pixelRatio, aspectCam: +cam.aspect.toFixed(4), aspectCss: +(rect.width / rect.height).toFixed(4), stage: [Math.round(stage.width), Math.round(stage.height)],
    dist: +cc.distance.toFixed(1), target: cc.target.map((x) => +x.toFixed(1)), moved: st.userMoved, preset: st.preset, section: st.section.mode, labelsOff: labels.filter((l) => l.off).length, labelsClipped: labels.filter((l) => l.clipped).map((l) => l.t), nLabels: labels.length, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, over };
});
const sizes = [[412, 915, 'portrait'], [915, 412, 'landscape'], [412, 915, 'portrait-again'], [1280, 800, 'desktop'], [360, 640, 'small-phone'], [412, 915, 'portrait-3']];
const run = async (tag) => {
  for (const [w, h, name] of sizes) {
    await page.setViewportSize({ width: w, height: h }); await settle(page, 400);
    const g = await geom(); out[tag + '-' + name] = g;
    console.log(tag, name, JSON.stringify({ ...g, over: undefined }));
    if (g.canvasCss[0] !== g.stage[0] || g.canvasCss[1] !== g.stage[1] || Math.abs(g.aspectCam - g.aspectCss) > 0.01 || g.scrollW > g.vw || g.scrollH > g.vh) console.log('  !!! mismatch');
    await shot(page, `b8-${tag}-${name}.png`);
  }
};
// A. finished system, named view (must refit)
await run('A-named');
// B. a build step with a section, panel open
await page.evaluate(() => { window.__app.openPanel('steps'); window.__app.goStep('4-6'); }); await settle(page, 400);
await run('B-step4-6');
// C. hand-turned camera with lengthwise cut and water, no panel: must keep the user's view, no stretching
await page.evaluate(() => { const a = window.__app; a.goStep(null); a.closePanel(); a.setSection({ mode: 'length' }); a.setOverlay('water', true); a.setOverlay('dimensions', true); }); await settle(page, 400);
await page.mouse.move(200, 500); await page.mouse.down(); await page.mouse.move(120, 470, { steps: 8 }); await page.mouse.up(); await settle(page, 500);
await run('C-user-moved');
// D. fast back-and-forth 20 times (a phone being turned while the model rebuilds)
for (let i = 0; i < 20; i++) { await page.setViewportSize(i % 2 ? { width: 412, height: 915 } : { width: 915, height: 412 }); if (i === 7) await page.evaluate(() => { const a = window.__app; a.sites.setValue(a.spec.site.find((d) => d.id === 'coverDepth'), 6); }); await page.waitForTimeout(30); }
await settle(page, 500); out.D = await geom(); console.log('D', JSON.stringify({ ...out.D, over: undefined })); await shot(page, 'b8-D-after-flips.png');
// E. zero-size and tiny windows
await page.setViewportSize({ width: 120, height: 120 }); await settle(page, 300); out.E = await geom(); console.log('E tiny', JSON.stringify({ ...out.E, over: undefined }));
await page.setViewportSize({ width: 412, height: 915 }); await settle(page, 400); out.E2 = await geom(); await shot(page, 'b8-E-back.png');
out.log = log; writeFileSync(new URL('./b8-resize.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('LOG all', log.length, 'non-screenshot', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
await b.close();

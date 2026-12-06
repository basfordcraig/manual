import { launch, open, settle, shot } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch();
const { page, log, ctx } = await open(b);
const out = {};
const st = () => page.evaluate(() => {
  const a = window.__app; const v = a.viewer; const m = a.model; const c = v.getCamera();
  const fl = m.flows;
  return { demo: a.demo, stepId: a.stepId, fails: a.plan.checks.filter((x) => !x.pass).map((x) => ({ id: x.id, reasons: x.reasons, lines: x.messages.map((mm) => mm.text) })),
    modelDemo: m.layout.state.demo, pipeOpen: m.layout.state.pipeOpen, bodies: m.bodies.map((x) => x.id).filter((x) => /water|Backed/.test(x)),
    runoff: { n: fl.runoff.length, reach: fl.runoff.filter((t) => t.reachesWorks).length, caught: fl.runoff.filter((t) => t.caught).length },
    gw: fl.groundwater.map((g) => g.kind), section: v.state.section.mode, uiSection: a.ui.section.mode, overlays: Object.entries(v.state.overlays).filter(([k, x]) => x).map(([k]) => k).join(','), uiOverlays: JSON.stringify(a.ui.overlays), runoffDitch: a.ui.runoffDitch,
    highlight: v.state.highlight.join(','), cam: [...c.target, c.distance, c.theta, c.phi].map((x) => +x.toFixed(2)).join(' '), badge: (document.querySelector('.tab-badge, .badge') || {}).textContent,
    summary: (document.querySelector('.check-summary .verdict') || {}).textContent,
    failTexts: [...document.querySelectorAll('.check.is-fail .check-main')].map((e) => e.innerText.replace(/\n/g, ' / ')),
    labels: [...document.querySelectorAll('.scv-label')].filter((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.1).map((e) => e.textContent.trim()) };
});
// a hand-turned camera and own switches first, so "show it right" has something to restore
await page.evaluate(() => { const a = window.__app; a.setOverlay('frost', true); a.setSection({ mode: 'corner' }); });
await settle(page);
await page.mouse.move(200, 400); await page.mouse.down(); await page.mouse.move(260, 430, { steps: 6 }); await page.mouse.up(); await settle(page, 400);
out.before = await st(); console.log('before', JSON.stringify(out.before));
await page.evaluate(() => window.__app.openPanel('checks')); await settle(page);
const sw = async (label, on) => { await page.evaluate(([label, on]) => { const row = [...document.querySelectorAll('.panel-checks label, .panel-checks .sw, .panel-checks .sw-row')].find((e) => e.textContent.includes(label)); const inp = row.querySelector('input') || row.closest('label').querySelector('input'); if (inp.checked !== on) inp.click(); }, [label, on]); await settle(page, 500); };
for (const [label, key] of [['A ditch aimed at the spring', 'ditchWrong'], ['A blocked pipe that dams the spring', 'pipeBlocked']]) {
  await sw(label, true);
  out[key] = await st(); console.log(key, JSON.stringify(out[key]));
  await shot(page, `b7-${key}-panel.png`);
  // scroll the failing check into view in the panel
  await page.evaluate(() => { const f = document.querySelector('.check.is-fail'); if (f) f.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(200);
  await shot(page, `b7-${key}-panel-failing-check.png`);
  await page.evaluate(() => window.__app.closePanel()); await settle(page, 400);
  await shot(page, `b7-${key}-model.png`);
  // change a site value while the mistake is on: the mistake must stay on, the check must still fail
  await page.evaluate(() => { const a = window.__app; a.sites.setValue(a.spec.site.find((d) => d.id === 'coverDepth'), 5.5); }); await settle(page, 400);
  out[key + 'AfterSlider'] = await st(); console.log(key, 'after slider', JSON.stringify({ demo: out[key + 'AfterSlider'].demo, modelDemo: out[key + 'AfterSlider'].modelDemo, fails: out[key + 'AfterSlider'].fails.map((f) => f.id), bodies: out[key + 'AfterSlider'].bodies }));
  await page.evaluate(() => { const a = window.__app; a.sites.setValue(a.spec.site.find((d) => d.id === 'coverDepth'), 5); }); await settle(page, 300);
  await page.evaluate(() => window.__app.openPanel('checks')); await settle(page);
  await sw(label, false);
  out[key + 'Off'] = await st(); console.log(key, 'off', JSON.stringify({ ...out[key + 'Off'], labels: undefined, failTexts: undefined }));
}
// switch straight from one mistake to the other, then go to a build step, then reload while a mistake is on
await sw('A ditch aimed at the spring', true); await sw('A blocked pipe that dams the spring', true);
out.direct = await st(); console.log('ditch->pipe direct', JSON.stringify({ demo: out.direct.demo, fails: out.direct.fails.map((f) => f.id), section: out.direct.section, overlays: out.direct.overlays, boxes: await page.evaluate(() => [...document.querySelectorAll('.panel-checks input[type=checkbox]')].map((i) => i.checked)) }));
await page.evaluate(() => window.__app.goStep('4-6')); await settle(page, 400);
out.stepFromDemo = await st(); console.log('step from demo', JSON.stringify({ demo: out.stepFromDemo.demo, stepId: out.stepFromDemo.stepId, fails: out.stepFromDemo.fails.map((f) => f.id), section: out.stepFromDemo.section, overlays: out.stepFromDemo.overlays, bodies: out.stepFromDemo.bodies }));
await page.evaluate(() => window.__app.goStep(null)); await settle(page, 400);
out.backToFinished = await st(); console.log('finished again', JSON.stringify({ section: out.backToFinished.section, overlays: out.backToFinished.overlays, uiOverlays: out.backToFinished.uiOverlays, runoffDitch: out.backToFinished.runoffDitch, cam: out.backToFinished.cam }));
await page.evaluate(() => { window.__app.openPanel('checks'); }); await settle(page); await sw('A blocked pipe that dams the spring', true);
await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => window.__app && window.__app.ready); await settle(page, 400);
out.afterReload = await st(); console.log('after reload with mistake on', JSON.stringify({ demo: out.afterReload.demo, fails: out.afterReload.fails.map((f) => f.id), section: out.afterReload.section, uiSection: out.afterReload.uiSection, overlays: out.afterReload.overlays, uiOverlays: out.afterReload.uiOverlays, runoffDitch: out.afterReload.runoffDitch }));
await shot(page, 'b7-after-reload.png');
out.log = log; writeFileSync(new URL('./b7-demos.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('LOG', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
await b.close();

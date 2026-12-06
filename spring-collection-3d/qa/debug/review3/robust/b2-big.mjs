// bigger pictures of chosen settings, for looking at only
import { launch, open, settle, shot } from './blib.mjs';
const b = await launch();
const sets = JSON.parse(process.argv[2]);
const frames = (process.argv[3] || 'works:side,box:side,bed:3d').split(',').map((s) => s.split(':'));
for (const [name, over, opt] of sets) {
  const { page, log, ctx } = await open(b, { viewport: { width: 1100, height: 760 } });
  await page.evaluate(([over, opt]) => {
    const a = window.__app; const defs = [...a.spec.site, ...a.spec.dims.filter((d) => d.slider)];
    for (const [id, v] of Object.entries(over)) a.sites.setValue(defs.find((d) => d.id === id), v);
    a.setSection({ mode: (opt && opt.section) || 'length' }); a.setOverlay('water', true);
    if (opt && opt.demo) a.setDemo(opt.demo);
    if (opt && opt.step) a.goStep(opt.step);
  }, [over, opt || null]);
  await settle(page, 400);
  for (const [preset, dir] of frames) {
    await page.evaluate(([preset, dir, opt]) => { const a = window.__app; a.closePanel(); document.querySelectorAll('.toast').forEach((t) => t.remove()); if (!(opt && opt.keepView)) { a.viewer.frame(preset, { animate: false }); a.viewer.setView(dir, { animate: false }); } }, [preset, dir, opt || null]);
    await settle(page, 300);
    await shot(page, `b2-${name}-${preset}-${dir}.png`);
  }
  const s = await page.evaluate(() => ({ fails: window.__app.plan.checks.filter((c) => !c.pass).map((c) => c.id + ':' + c.reasons), notes: window.__app.model.notes.filter((n) => n.active).map((n) => n.id + ' ' + JSON.stringify(n.values).slice(0, 120)), errors: window.__app.model.errors }));
  console.log(name, JSON.stringify(s), log.filter((l) => !/GPU stall/.test(l)));
  await ctx.close();
}
await b.close();

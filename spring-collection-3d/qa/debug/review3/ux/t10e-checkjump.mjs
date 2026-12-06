import { open, settle, tap } from './lib.mjs';
const log = (...a) => console.log(...a);
for (const first of ['site', 'layers', 'steps', 'about', 'sections']) for (const how of ['tap', 'js-click']) {
  if (first !== 'site' && how === 'js-click') continue;
  const { browser, page, cdp } = await open();
  await settle(page, 400);
  await page.evaluate(() => { const a = window.__app; a.sites.create('T', null); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 8); });
  await settle(page, 1000);
  await page.evaluate((first) => window.__app.openPanel(first), first); await page.waitForTimeout(300); await page.evaluate(() => window.__app.openPanel('checks'));
  await settle(page, 400);
  const st = () => page.evaluate(() => Math.round(document.querySelector('.sheet-body').scrollTop));
  const pos = await page.evaluate(() => { const el = document.querySelector('.panel-checks .check.is-fail'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.waitForTimeout(300);
  const before = await st();
  if (how === 'tap') await tap(cdp, pos.x, pos.y); else await page.evaluate(() => document.querySelector('.panel-checks .check.is-fail .check-head').click());
  await page.waitForTimeout(1200);
  log(`opened "${first}" first, ${how}: scrollTop ${before} -> ${await st()}`, await page.evaluate(() => { const b = document.querySelector('.sheet-body'); return { scrollH: b.scrollHeight, kids: [...b.children].map((c) => c.dataset.panel + (c.hidden ? '' : '*') + ':' + c.offsetHeight) }; }));
  await browser.close();
}

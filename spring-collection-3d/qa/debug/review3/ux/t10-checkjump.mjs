import { open, settle, shot, tap } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { const a = window.__app; a.sites.create('T', null); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 8); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxHeight'), 4); });
await settle(page, 1200);
await page.evaluate(() => window.__app.openPanel('checks'));
await settle(page, 500);
const st = () => page.evaluate(() => Math.round(document.querySelector('.sheet-body').scrollTop));
for (const which of [9, 12, 15, 3]) {
  await page.evaluate((which) => { const li = [...document.querySelectorAll('.panel-checks .check')][which - 1]; li.scrollIntoView({ block: 'center' }); }, which);
  await page.waitForTimeout(250);
  const before = await st();
  const p = await page.evaluate((which) => { const li = [...document.querySelectorAll('.panel-checks .check')][which - 1]; const r = li.querySelector('.check-head').getBoundingClientRect(); const sb = document.querySelector('.sheet-body').getBoundingClientRect(); const y = Math.min(Math.max(r.top + r.height / 2, sb.top + 10), sb.bottom - 10); return [r.left + r.width / 2, y, Math.round(r.height)]; }, which);
  await tap(cdp, p[0], p[1]);
  const seq = [];
  for (const ms of [100, 300, 600, 1200]) { await page.waitForTimeout(ms === 100 ? 100 : ms / 2); seq.push(await st()); }
  log(`check ${which} (head ${p[2]} px tall): scrollTop before ${before} -> after`, seq.join(', '), '| expanded', await page.evaluate((which) => [...document.querySelectorAll('.panel-checks .check')][which - 1].querySelector('.check-head').getAttribute('aria-expanded'), which), '| li top now', await page.evaluate((which) => Math.round([...document.querySelectorAll('.panel-checks .check')][which - 1].getBoundingClientRect().top), which));
  if (which === 9) await shot(page, 'b1-after-tapping-check-9');
}
await browser.close();

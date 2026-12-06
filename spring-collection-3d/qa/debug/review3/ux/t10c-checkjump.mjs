import { open, settle, shot, tap } from './lib.mjs';
const log = (...a) => console.log(...a);
for (const variant of ['api-open, went through My site', 'api-open only', 'tab-tap only']) {
  const { browser, page, cdp } = await open();
  await settle(page, 500);
  await page.evaluate(() => { const b = document.querySelector('.sheet-body'); const d = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop'); window.__sets = []; Object.defineProperty(b, 'scrollTop', { get() { return d.get.call(this); }, set(v) { window.__sets.push(v + ' ' + new Error().stack.split('\n').slice(2, 5).map((s) => s.trim().slice(0, 90)).join(' | ')); d.set.call(this, v); } }); b.addEventListener('scroll', () => window.__sets.push('scroll event -> ' + Math.round(d.get.call(b)))); });
  const tabTap = async (id) => { const p = await page.evaluate((id) => { const r = document.querySelector(`.tab[data-tab="${id}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id); await tap(cdp, p[0], p[1]); await page.waitForTimeout(400); };
  await page.evaluate(() => { const a = window.__app; a.sites.create('T', null); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 8); });
  await settle(page, 1200);
  if (variant.startsWith('api-open, went')) { await page.evaluate(() => window.__app.openPanel('site')); await page.waitForTimeout(300); await page.evaluate(() => window.__app.openPanel('checks')); }
  else if (variant === 'api-open only') await page.evaluate(() => window.__app.openPanel('checks'));
  else await tabTap('checks');
  await settle(page, 500);
  const st = () => page.evaluate(() => Math.round(document.querySelector('.sheet-body').scrollTop));
  const pos = await page.evaluate(() => { const el = document.querySelector('.panel-checks .check.is-fail'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.waitForTimeout(300);
  await page.evaluate(() => (window.__sets.length = 0));
  const before = await st();
  await tap(cdp, pos.x, pos.y);
  await page.waitForTimeout(1500);
  log(variant, ': scrollTop', before, '->', await st(), '| active element', await page.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className));
  log('   ', (await page.evaluate(() => window.__sets)).slice(0, 6));
  await browser.close();
}

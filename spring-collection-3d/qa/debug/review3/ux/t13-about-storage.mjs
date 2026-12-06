import { open, settle, shot, tap, drag, cam } from './lib.mjs';
import fs from 'node:fs';
const log = (...a) => console.log(...a);
{
  const { browser, page, cdp, errs } = await open();
  await settle(page, 500);
  await page.evaluate(() => window.__app.openPanel('about'));
  await settle(page, 500);
  await page.evaluate(() => document.querySelectorAll('.panel-about details').forEach((d) => (d.open = true)));
  await shot(page, 'E0-about');
  const txt = await page.evaluate(() => document.querySelector('.panel-about').innerText);
  fs.writeFileSync('/home/user/manual/spring-collection-3d/qa/debug/review3/ux/about.txt', txt);
  log('ABOUT text:\n' + txt);
  log('links', await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')])));
  log('about buttons', await page.evaluate(() => [...document.querySelectorAll('.panel-about button, .panel-about select, .panel-about input')].map((b) => (b.textContent || b.getAttribute('aria-label') || b.type).trim())));
  for (const y of [400, 900, 1500, 2100]) { await page.evaluate((y) => { document.querySelector('.sheet-body').scrollTop = y; }, y); await page.waitForTimeout(120); await shot(page, 'E1-about-' + y); }
  // theme switch by tap
  const pos = await page.evaluate(() => { const b = [...document.querySelectorAll('.panel-about button')].find((x) => /^dark$/i.test(x.textContent.trim())); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  if (pos) { await tap(cdp, pos[0], pos[1]); await settle(page, 700); await shot(page, 'E2-about-dark'); }
  log('theme', await page.evaluate(() => document.documentElement.dataset.theme));
  // dark: several key screens
  await page.evaluate(() => { window.__app.closePanel(); window.__app.setSection({ mode: 'length' }); window.__app.setOverlay('dimensions', true); });
  await settle(page, 2500);
  await shot(page, 'E3-dark-length-dims');
  await page.evaluate(() => { window.__app.setOverlay('dimensions', false); window.__app.setSection({ mode: 'none' }); window.__app.goStep('4-6'); });
  await settle(page, 2500);
  await shot(page, 'E4-dark-step-4-6');
  await page.evaluate(() => { window.__app.goStep(null); window.__app.openPanel('site'); });
  await settle(page, 1500);
  await page.evaluate(() => { document.querySelector('.sheet-body').scrollTop = 260; });
  await shot(page, 'E5-dark-site');
  await page.evaluate(() => window.__app.openPanel('checks'));
  await settle(page, 500);
  await shot(page, 'E6-dark-checks');
  await page.evaluate(() => window.__app.showInfo('gravelBed'));
  await settle(page, 1200);
  await shot(page, 'E7-dark-info');
  await browser.close();
}
// ---- storage blocked
for (const mode of ['throws', 'missing']) {
  const init = mode === 'throws'
    ? () => { const bad = () => { throw new DOMException('denied', 'SecurityError'); }; Object.defineProperty(window, 'localStorage', { get: bad, configurable: true }); }
    : () => { const store = { getItem: () => null, setItem: () => { throw new DOMException('quota', 'QuotaExceededError'); }, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 }; Object.defineProperty(window, 'localStorage', { get: () => store, configurable: true }); };
  const { browser, page, cdp, errs } = await open({ init });
  await settle(page, 600);
  log(`STORAGE ${mode}: ready`, await page.evaluate(() => ({ storageOk: window.__app.storageOk, toast: document.querySelector('.toast')?.textContent || null, toastShown: !!document.querySelector('.toast.show') })));
  await shot(page, 'F0-storage-' + mode);
  // use it: change a value, make a site, step, reload
  await page.evaluate(() => { const a = window.__app; a.openPanel('site'); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 4); });
  await settle(page, 1500);
  log(`STORAGE ${mode}: after a change`, await page.evaluate(() => ({ storageOk: window.__app.storageOk, sites: window.__app.sites.list.map((s) => s.name), toast: document.querySelector('.toast.show')?.textContent || null, note: document.querySelector('.panel-site .site-top .fine')?.textContent })));
  await shot(page, 'F1-storage-' + mode + '-after-change');
  await page.evaluate(() => window.__app.openPanel('about'));
  await settle(page, 400);
  log(`STORAGE ${mode}: about mentions saving?`, await page.evaluate(() => (document.querySelector('.panel-about').innerText.match(/[^.\n]*(sav|stor|kept)[^.\n]*\./gi) || []).slice(0, 6)));
  await page.reload();
  await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
  await settle(page, 600);
  log(`STORAGE ${mode}: after reload`, await page.evaluate(() => ({ sites: window.__app.sites.list.map((s) => s.name), toast: document.querySelector('.toast.show')?.textContent || null })));
  log('errs', errs.filter((e) => !/GPU stall/.test(e)));
  await browser.close();
}

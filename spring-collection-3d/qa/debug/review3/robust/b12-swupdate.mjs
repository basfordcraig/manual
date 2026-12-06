import { launch, settle, shot, BASE } from './blib.mjs';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/x.js')('playwright');
const sw = async (to) => (await fetch(BASE + '__switch?to=' + to)).text();
const hits = async () => JSON.parse(await (await fetch(BASE + '__hits')).text());
const dir = mkdtempSync('/tmp/claude-0/s/132329664151/scratchpad/swprofile-');
const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 412, height: 915 }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const log = []; const out = [];
const visit = async (label, { waitUpdate = true, keep = false } = {}) => {
  const page = await ctx.newPage(); const net = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text())) log.push(label + ' console.' + m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => log.push(label + ' pageerror: ' + String(e).slice(0, 300)));
  page.on('response', (r) => net.push(r.status() + ' ' + r.url().replace(BASE, '/') + (r.fromServiceWorker() ? ' (sw)' : ' (net)')));
  page.on('requestfailed', (r) => log.push(label + ' requestfailed ' + r.url()));
  let ready = true;
  await page.goto(BASE, { waitUntil: 'load' }).catch((e) => { log.push(label + ' goto: ' + e.message.slice(0, 200)); });
  await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 20000 }).catch(() => { ready = false; });
  if (waitUpdate) await page.waitForTimeout(3500); // let a newer service worker install and take over
  const s = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration(); const keys = await caches.keys(); const per = {};
    for (const k of keys) per[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname);
    return { script: (document.querySelector('script[type=module][src]') || {}).src, mark: window.__BUILD_MARK__ || 'v1', title: document.title, appReady: !!(window.__app && window.__app.ready), boot: (document.getElementById('boot') || {}).textContent || null,
      controller: navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : null, regState: reg ? { active: !!reg.active, waiting: !!reg.waiting, installing: !!reg.installing } : null, caches: per };
  }).catch((e) => ({ error: String(e) }));
  const row = { label, ready, script: s.script && s.script.split('/').pop(), mark: s.mark, title: s.title, boot: s.boot, reg: s.regState, caches: Object.fromEntries(Object.entries(s.caches || {}).map(([k, v]) => [k.slice(-8), v.filter((x) => /assets/.test(x)).map((x) => x.split('/').pop())])), net: net.filter((n) => !/icons|manifest/.test(n)), server: (await hits()).filter((h) => !/icons|manifest/.test(h)) };
  out.push(row); console.log(JSON.stringify(row));
  // still usable after whatever the worker did underneath it?
  if (ready) { const ok = await page.evaluate(async () => { const a = window.__app; a.goStep('4-6'); await new Promise((r) => setTimeout(r, 900)); a.setSection({ mode: 'cross' }); a.openPanel('checks'); return { step: a.stepId, bodies: a.model.bodies.length, errors: a.model.errors }; }); row.usable = ok; await page.evaluate(() => { window.__app.goStep(null); window.__app.closePanel(); window.__app.setSection({ mode: 'none' }); }); await page.waitForTimeout(700); }
  await shot(page, `b12-${label}.png`);
  if (!keep) await page.close();
  return page;
};
await sw('v1');
await visit('1-first-visit-build-v1');
await visit('2-second-visit-build-v1');
await sw('v2');                                  // a new build is published; the old script file is gone from the host
const open2 = await visit('3-first-visit-after-new-build', { keep: true });
// the tab opened before the update is still open: reload it, as a person would
await (await fetch(BASE + '__switch?to=v2')).text();
await open2.reload({ waitUntil: 'load' }); await open2.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 20000 }).catch(() => log.push('reload of the old tab: app not ready'));
console.log('old tab after reload:', JSON.stringify(await open2.evaluate(() => ({ mark: window.__BUILD_MARK__ || 'v1', script: document.querySelector('script[type=module][src]').src.split('/').pop(), ready: !!(window.__app && window.__app.ready) }))));
await open2.close();
await visit('4-second-visit-after-new-build');
// offline now (server answers nothing useful: switch it to an empty folder)
await sw('nothing');
await visit('5-offline-after-update', { waitUpdate: false });
// a broken deploy: the worker lists a file the host does not have
await sw('v3');
await visit('6-first-visit-broken-deploy');
await visit('7-second-visit-broken-deploy');
await sw('nothing');
await visit('8-offline-after-broken-deploy', { waitUpdate: false });
writeFileSync(new URL('./b12-swupdate.json', import.meta.url), JSON.stringify({ out, log }, null, 1));
console.log('LOG', log);
await ctx.close();

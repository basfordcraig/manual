import { open, settle, ready, diffCount, save } from './lib.mjs';
const { browser, context, page, errors, requests } = await open();
const cdp = await context.newCDPSession(page);
// installability
const man = await cdp.send('Page.getAppManifest');
console.log('MANIFEST url', man.url, 'errors', JSON.stringify(man.errors));
const inst = await cdp.send('Page.getInstallabilityErrors');
console.log('INSTALLABILITY', JSON.stringify(inst));
await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== undefined);
const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; const keys = await caches.keys(); const out = {}; for (const k of keys) out[k] = (await (await caches.open(k)).keys()).map(q => q.url); return { scope: r.scope, active: !!r.active, controller: !!navigator.serviceWorker.controller, caches: out }; });
console.log('SW', JSON.stringify(sw, null, 1));
// --- set things away from default through the real UI where practical
await page.click('.seg-zoom button:has-text("Whole site")'); await settle(page, 1200);
await page.click('.seg-views button:has-text("Top")'); await settle(page, 1200);
await page.click('.pill-dimensions'); await page.click('.pill-frost'); await page.click('.pill-see');
await page.click('button.tab[data-tab="layers"]'); await settle(page, 300);
await page.evaluate(() => { const set = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }; set('input[aria-label="Peel layers"]', 2); set('input[aria-label="Pull the layers apart"]', 40); });
await page.locator('input[aria-label="Show Lid"]').evaluate(el => el.click());
await page.locator('.helper-row input').first().evaluate(el => el.click());
await page.click('button.tab[data-tab="sections"]'); await settle(page, 300);
await page.click('.mode-btn:has-text("Crosswise")'); await settle(page, 800);
await page.evaluate(() => { const el = document.querySelector('input[aria-label="Crosswise cut position"]'); el.value = 6; el.dispatchEvent(new Event('input', { bubbles: true })); });
await page.click('button.tab[data-tab="site"]'); await settle(page, 400);
// change hillside slope by its plus button twice
const siteText0 = await page.evaluate(() => document.querySelector('.panel-site, [data-panel="site"]').innerText.slice(0, 1500));
console.log('MY SITE (head)', siteText0.replace(/\n+/g, ' | ').slice(0, 900));
const plus = page.locator('[data-panel="site"] button[aria-label*="Hillside slope"]').last();
console.log('plus buttons for hillside', await page.locator('[data-panel="site"] button[aria-label*="Hillside slope"]').count());
if (await plus.count()) { await plus.click(); await page.waitForTimeout(300); await plus.click(); }
await settle(page, 2500);
const stateOf = () => page.evaluate(() => { const a = window.__app; const c = a.viewer.getCamera(); return { zoom: a.ui.zoom, dir: c.dir, theta: +c.theta.toFixed(3), phi: +c.phi.toFixed(3), dist: +c.distance.toFixed(1), overlays: a.overlaysNow(), seeThrough: a.ui.seeThrough, visible: a.ui.visible, peel: a.ui.peel, explode: a.ui.explode, helpers: a.ui.helpers, section: a.sectionNow(), panel: a.shell.current, site: a.sites.active.name, hillSlope: a.site.hillSlope, theme: a.themeNow(), step: a.stepId, vstate: { section: a.viewer.state.section, peel: a.viewer.state.peel, explode: a.viewer.state.explode, seeThrough: a.viewer.state.seeThrough } }; });
const s1 = await stateOf();
await page.evaluate(() => window.__app.closePanel()); await settle(page, 800);
const s1b = await stateOf();
const shot1 = await page.screenshot(); save('persist-before.png', shot1);
await page.waitForTimeout(800);
await page.reload(); await ready(page); await settle(page, 1500);
const s2 = await stateOf();
const shot2 = await page.screenshot(); save('persist-after.png', shot2);
console.log('BEFORE', JSON.stringify(s1b)); console.log('AFTER ', JSON.stringify(s2));
console.log('STATE EQUAL', JSON.stringify(s1b) === JSON.stringify(s2), 'pixel diff', diffCount(shot1, shot2));
// step persistence
await page.evaluate(() => window.__app.goStep('4-6')); await settle(page, 2500);
const st1 = await page.screenshot();
await page.reload(); await ready(page); await settle(page, 2000);
console.log('STEP AFTER RELOAD', await page.evaluate(() => window.__app.stepId), 'pixel diff', diffCount(st1, await page.screenshot()));
save('persist-step-before.png', st1); save('persist-step-after.png', await page.screenshot());
// offline
const n0 = requests.length;
await context.setOffline(true);
await page.reload(); await ready(page); await settle(page, 1200);
console.log('OFFLINE RELOAD ready:', await page.evaluate(() => window.__app.ready), 'requests during offline reload', requests.slice(n0));
save('offline-reload.png', await page.screenshot());
const ext = requests.filter(u => !u.startsWith('http://127.0.0.1:4315/') && !u.startsWith('data:') && !u.startsWith('blob:'));
console.log('ALL REQUESTS', requests.length, [...new Set(requests)], 'EXTERNAL', ext);
console.log('ERRORS', errors);
await browser.close();

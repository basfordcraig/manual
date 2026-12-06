import { open, settle, ready, save, diffCount } from './lib.mjs';
const { browser, context, page, errors } = await open();
await page.click('button.tab[data-tab="site"]'); await settle(page, 400);
// box height minus 8 times => 4 ft (the manual's published minimum)
const minus = page.locator('button[aria-label="Box height: one step less"]');
for (let i = 0; i < 8; i++) { await minus.evaluate(el => el.click()); await page.waitForTimeout(60); }
await settle(page, 2500);
console.log('SITE', await page.evaluate(() => ({ site: window.__app.sites.active.name, boxHeight: window.__app.site.boxHeight, badge: document.querySelector('.badge').textContent, toast: (document.querySelector('.toast') || {}).innerText })));
await page.click('button.tab[data-tab="checks"]'); await settle(page, 400);
const fails = await page.evaluate(() => [...document.querySelectorAll('.check.is-fail')].map(li => li.innerText.replace(/\n+/g, ' | ')));
console.log('FAILS at box height 4 ft:', fails.length); for (const f of fails) console.log('  ', f.slice(0, 700));
save('checks-fail-boxheight4.png', await page.screenshot());
const camBefore = await page.evaluate(() => window.__viewer.getCamera());
await page.locator('.check.is-fail .check-head').first().evaluate(el => el.click());
await settle(page, 1500);
console.log('AFTER TAP highlight', await page.evaluate(() => JSON.stringify([...(window.__viewer.state.highlight || [])])), 'camera moved', JSON.stringify(camBefore.target) !== JSON.stringify((await page.evaluate(() => window.__viewer.getCamera())).target));
save('checks-fail-tapped.png', await page.screenshot());
// reload: site value persists
await page.waitForTimeout(700); await page.reload(); await ready(page);
console.log('AFTER RELOAD', await page.evaluate(() => ({ site: window.__app.sites.active.name, boxHeight: window.__app.site.boxHeight })));
// reset to defaults via UI
await page.click('button.tab[data-tab="site"]'); await settle(page, 400);
const reset = page.locator('[data-panel="site"] button:has-text("Reset to defaults")');
console.log('reset disabled?', await reset.isDisabled());
await reset.evaluate(el => el.click()); await page.waitForTimeout(500);
const dlg = await page.evaluate(() => { const d = document.querySelector('dialog[open], .dialog, .modal'); return d ? d.innerText : null; });
console.log('DIALOG', dlg);
if (dlg) { const ok = page.locator('dialog[open] button, .dialog button, .modal button').last(); console.log('pressing', await ok.innerText()); await ok.click(); }
await settle(page, 2500);
console.log('AFTER RESET', await page.evaluate(() => ({ site: window.__app.sites.active.name, boxHeight: window.__app.site.boxHeight, fails: window.__app.plan.checks.filter(c => !c.pass).map(c => c.id) })));
// live: move a slider via input event and watch the checks summary update without release
console.log('ERRORS', errors);
await browser.close();

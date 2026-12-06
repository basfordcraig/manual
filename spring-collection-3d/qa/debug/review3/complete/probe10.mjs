import { open, settle, save, diffCount } from './lib.mjs';
const { browser, context, page, errors } = await open();
const shot = async () => { await settle(page, 700); return page.screenshot(); };
async function t(step, id, pre) {
  await page.evaluate((s) => window.__app.goStep(s), step); await settle(page, 2500);
  if (pre) await page.evaluate(pre);
  await page.evaluate(() => window.__viewer.highlight(null));
  const a = await shot();
  await page.evaluate((i) => window.__app.setVisible(i, false), id); const b = await shot();
  await page.evaluate((i) => window.__app.setVisible(i, true), id); const c = await shot();
  console.log('STEP', step, 'switch', id, 'changed px', diffCount(a, b), '(noise between two "on" shots:', diffCount(a, c) + ')');
  save(`sw-${step}-${id}-on.png`, a); save(`sw-${step}-${id}-off.png`, b);
}
await t('2-6', 'tempChannel', () => window.__app.setOverlay('water', false));
await t('3-1', 'tempChannel', () => window.__app.setOverlay('water', false));
await t('4-2', 'keyTrench');
await t('4-1', 'keyTrench');
await t('3-7', 'cut');
// cut a section during a step, then go Next
await page.evaluate(() => window.__app.goStep('4-6')); await settle(page, 2500);
await page.click('button.tab[data-tab="sections"]'); await settle(page, 300);
await page.click('.mode-btn:has-text("Crosswise")'); await settle(page, 1500);
console.log('SECTION DURING STEP 4-6:', await page.evaluate(() => window.__viewer.state.section.mode), 'step still', await page.evaluate(() => window.__app.stepId));
save('step-4-6-crosswise.png', await page.screenshot());
console.log('ERRORS', errors);
await browser.close();

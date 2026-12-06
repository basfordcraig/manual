import { open, settle, save, diffCount } from './lib.mjs';
const { browser, page, errors } = await open();
const shot = async () => { await settle(page, 900); return page.screenshot(); };
for (const step of ['4-2', '4-3']) {
  await page.evaluate((s) => window.__app.goStep(s), step); await settle(page, 4000);
  await page.evaluate(() => { window.__app.setOverlay('water', false); window.__viewer.highlight(null); });
  await settle(page, 2500);
  const a0 = await shot(); const a = await shot();
  await page.evaluate(() => window.__app.setVisible('keyTrench', false)); const b = await shot();
  await page.evaluate(() => window.__app.setVisible('keyTrench', true)); const c = await shot();
  console.log('STEP', step, 'keyTrench: idle noise', diffCount(a0, a), 'off vs on', diffCount(a, b), 'on again vs on', diffCount(a, c));
  save(`sw2-${step}-keyTrench-on.png`, a); save(`sw2-${step}-keyTrench-off.png`, b);
}
console.log('ERRORS', errors);
await browser.close();

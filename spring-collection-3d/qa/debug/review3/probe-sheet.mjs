import { open, settle } from './lib.mjs';
import fs from 'node:fs';
const { browser, page, errs } = await open({ w: 412, h: 915 });
let out = '';
await page.evaluate(() => window.__app.openPanel('site'));
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Site sheet' }).click();
await page.waitForTimeout(600);
out += 'SITE SHEET\n' + await page.evaluate(() => document.querySelector('.page').innerText) + '\n\n';
await page.screenshot({ path: 'E-site-sheet.png', fullPage: false });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Compare' }).click();
await page.waitForTimeout(600);
out += 'COMPARE\n' + await page.evaluate(() => document.querySelector('.page').innerText) + '\n\n';
await page.keyboard.press('Escape');
// demos
for (const demo of ['ditchWrong', 'pipeBlocked']) {
  await page.evaluate((d) => window.__app.setDemo(d), demo);
  await settle(page, 1500);
  await page.evaluate(() => window.__app.openPanel('checks'));
  await page.waitForTimeout(400);
  out += 'DEMO ' + demo + '\n' + await page.evaluate(() => [...document.querySelectorAll('.check.is-fail')].map(e => e.innerText).join('\n--\n')) + '\nSUMMARY ' + await page.evaluate(() => document.querySelector('.check-summary').innerText) + '\nLABELS ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.scv-label')].filter(e => e.offsetParent !== null).map(e => e.innerText.replace(/\n/g,' | ')))) + '\n\n';
  await page.evaluate(() => window.__app.closePanel());
  await settle(page, 600);
  await page.screenshot({ path: 'E-demo-' + demo + '.png' });
}
await page.evaluate(() => window.__app.setDemo('none'));
fs.writeFileSync('sheet-live.txt', out);
console.log('errs', errs);
await browser.close();

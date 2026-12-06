import { open, settle, shot, tap, drag, two, cam } from './lib.mjs';
const log = (...a) => console.log(...a);
const vvf = (page) => page.evaluate(() => ({ scale: +window.visualViewport.scale.toFixed(2), left: Math.round(window.visualViewport.offsetLeft), top: Math.round(window.visualViewport.offsetTop), w: Math.round(window.visualViewport.width), h: Math.round(window.visualViewport.height) }));
const cases = {
  'one finger on the Water pill, one on the model': [[140, 122], [250, 320], [110, 122], [300, 440]],
  'both fingers on the model': [[150, 400], [250, 400], [80, 400], [330, 400]],
  'one finger on the model, one on the open sheet': [[200, 420], [220, 560], [200, 330], [230, 700]],
  'both on the tab bar': [[150, 885], [250, 885], [60, 885], [350, 885]],
  'one finger on the sheet handle, one on model': [[206, 500], [206, 380], [206, 560], [206, 250]],
};
for (const [name, [a0, b0, a1, b1]] of Object.entries(cases)) {
  const { browser, page, cdp } = await open();
  await settle(page, 500);
  if (/sheet/.test(name)) { await page.evaluate(() => window.__app.openPanel('layers')); await settle(page, 500); }
  const c0 = await cam(page);
  await two(cdp, a0, b0, a1, b1);
  await page.waitForTimeout(600);
  const v = await vvf(page);
  const c1 = await cam(page);
  log(name, '-> page scale', v.scale, 'visible', `${v.w}x${v.h}`, '| model distance', Math.round(c0.distance), '->', Math.round(c1.distance), '| water', await page.evaluate(() => window.__app.overlaysNow().water), 'sheet', await page.evaluate(() => { const s = document.querySelector('.sheet'); return s.hidden ? null : Math.round(s.getBoundingClientRect().height); }));
  if (v.scale > 1.01) {
    // can the user get back by pinching in on the model?
    const cx = v.left + v.w / 2, cy = v.top + v.h / 2;
    await two(cdp, [80, 450], [330, 450], [190, 450], [220, 450]);
    await page.waitForTimeout(500);
    log('   pinch-in on the model afterwards -> page scale', (await vvf(page)).scale);
    const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
    (await import('node:fs')).writeFileSync(`/home/user/manual/spring-collection-3d/qa/debug/review3/ux/a-zoom-${name.replace(/\W+/g, '-').slice(0, 30)}.png`, Buffer.from(s.data, 'base64'));
  }
  await browser.close();
}

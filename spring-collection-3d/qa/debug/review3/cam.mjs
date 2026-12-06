import { open, settle } from './lib.mjs';
const { browser, page } = await open({ w: 1200, h: 800 });
console.log(JSON.stringify(await page.evaluate(() => window.__viewer.getCamera())));
console.log(JSON.stringify(await page.evaluate(() => window.__viewer.sectionRanges)));
console.log(JSON.stringify(await page.evaluate(() => Object.keys(window.__viewer))));
await browser.close();

import { open, settle, save, diffCount } from './lib.mjs';
import fs from 'node:fs';
const { browser, context, page, errors } = await open();
console.log('PEEL STEPS', JSON.stringify(await page.evaluate(() => window.__viewer.peelSteps)));
// tap targets in every panel + main
async function targets(label) {
  const small = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, input, select, textarea, summary, a[href], [role=button], label.sw, label.toggle')) {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
      if (el.closest('[hidden]')) continue;
      // use the label box for inputs wrapped in a label
      let box = r; const lab = el.closest('label'); if (lab && (el.type === 'checkbox' || el.type === 'radio')) box = lab.getBoundingClientRect();
      if (box.width < 43.5 || box.height < 43.5) out.push({ tag: el.tagName, cls: el.className && String(el.className).slice(0, 40), text: (el.innerText || el.getAttribute('aria-label') || el.type || '').slice(0, 40), w: Math.round(box.width), h: Math.round(box.height) });
    }
    return out;
  });
  console.log('SMALL TARGETS', label, small.length, JSON.stringify(small.slice(0, 12)));
}
await targets('main');
for (const tab of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) {
  await page.click(`button.tab[data-tab="${tab}"]`); await settle(page, 400);
  await targets(tab);
  const txt = await page.evaluate((t) => document.querySelector(`[data-panel="${t}"]`).innerText, tab);
  fs.writeFileSync(`/home/user/manual/spring-collection-3d/qa/debug/review3/complete/panel-${tab}.txt`, txt);
}
// expand my site details
await page.click('button.tab[data-tab="site"]'); await settle(page, 300);
await page.evaluate(() => document.querySelectorAll('[data-panel="site"] details').forEach(d => d.open = true));
fs.writeFileSync('/home/user/manual/spring-collection-3d/qa/debug/review3/complete/panel-site-open.txt', await page.evaluate(() => document.querySelector('[data-panel="site"]').innerText));
await targets('site-open');
// structure of a value row
console.log('ROW HTML', (await page.evaluate(() => { const rows = document.querySelectorAll('[data-panel="site"] .value-row, [data-panel="site"] .site-row, [data-panel="site"] .val'); return rows.length ? rows[2].outerHTML.slice(0, 1500) : document.querySelector('[data-panel="site"]').innerHTML.slice(3000, 5200); })));
await browser.close();

import { open, settle, shot } from './lib.mjs';
const log = (...a) => console.log(...a);
const scan = (page) => page.evaluate(() => { const vis = (el) => { let p = el; while (p) { if (p.hidden) return false; p = p.parentElement; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }; const out = []; for (const e of document.querySelectorAll('body *')) { if (!vis(e) || e.closest('.scv-root')) continue; const cs = getComputedStyle(e); if ((cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis') && e.scrollWidth > e.clientWidth + 1 && e.textContent.trim() && e.children.length <= 2) out.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${e.textContent.trim().slice(0, 40)}" ${e.clientWidth}/${e.scrollWidth}`); if (e.tagName === 'SELECT') { const c = document.createElement('canvas').getContext('2d'); c.font = cs.font; const w = c.measureText(e.selectedOptions[0].textContent).width; if (w > e.clientWidth - 40) out.push(`select "${e.selectedOptions[0].textContent}" text ${Math.round(w)} px in ${e.clientWidth} px box`); } } return [...new Set(out)]; });
{
  const { browser, page } = await open();
  await settle(page, 500);
  await page.evaluate(() => { const a = window.__app; a.sites.create('Upper spring', null); });
  for (const p of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) { await page.evaluate((p) => window.__app.openPanel(p), p); await page.waitForTimeout(300); log('412', p, await scan(page)); }
  for (const s of ['4-7', '3-5', '4-4', '5-10', '6-5']) { await page.evaluate((s) => { window.__app.goStep(s); window.__app.closePanel(); }, s); await settle(page, 1500); log('412 step', s, await scan(page)); }
  await shot(page, 'J0-step-chip');
  await browser.close();
}
{
  const { browser, page } = await open({ w: 360, h: 780 });
  await settle(page, 800);
  await shot(page, 'J1-360-main');
  log('360 main', await scan(page), await page.evaluate(() => ({ docW: document.documentElement.scrollWidth, pills: [...document.querySelectorAll('.switches .pill')].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, Math.round(r.left), Math.round(r.right), Math.round(r.top)]; }), views: [...document.querySelectorAll('.seg-views button')].map((b) => Math.round(b.getBoundingClientRect().width)), topbarBottom: Math.round(document.querySelector('#topbar').getBoundingClientRect().bottom) })));
  await page.evaluate(() => window.__app.setOverlay('runoff', true));
  await settle(page, 800);
  await shot(page, 'J2-360-runoff');
  log('360 runoff on', await page.evaluate(() => ({ pills: [...document.querySelectorAll('.switches .pill')].filter((b) => getComputedStyle(b).display !== 'none' && !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, Math.round(r.left), Math.round(r.right), Math.round(r.top)]; }), topbarBottom: Math.round(document.querySelector('#topbar').getBoundingClientRect().bottom) })));
  await page.evaluate(() => window.__app.openPanel('site'));
  await settle(page, 600);
  await shot(page, 'J3-360-site');
  log('360 site', await scan(page));
  await browser.close();
}

import { open, settle, shot, tap, drag, cam } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp, errs } = await open();
await settle(page, 500);
const pt = (x, y) => ({ x, y, id: 0, radiusX: 8, radiusY: 8, force: 1 });
const sheetRect = () => page.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return s.hidden ? null : { top: Math.round(r.top), h: Math.round(r.height), title: document.querySelector('.sheet-title').textContent }; });
// A. drag My site tall (to see more than one slider), close it, then tap a part
await page.evaluate(() => window.__app.openPanel('site'));
await settle(page, 500);
let r = await sheetRect();
await drag(cdp, 206, r.top + 14, 206, 230, 14, 20);
await settle(page, 800);
log('A1 My site dragged tall', await sheetRect(), 'rows fully visible', await page.evaluate(() => { const sb = document.querySelector('.sheet-body').getBoundingClientRect(); return [...document.querySelectorAll('.panel-site .vrow')].filter((v) => { const b = v.getBoundingClientRect(); return b.top >= sb.top && b.bottom <= sb.bottom; }).length; }));
await shot(page, 'H0-site-tall');
const closeP = await page.evaluate(() => { const b = document.querySelector('.sheet-close').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
await tap(cdp, closeP[0], closeP[1]);
await settle(page, 1200);
await shot(page, 'H1-after-close');
log('A2 after close: camera', JSON.stringify(await cam(page)).slice(0, 140));
// tap the mound
await tap(cdp, 206, 430);
await settle(page, 1200);
log('A3 tapped a part: card', await sheetRect(), 'model area left (px between top bar and sheet):', await page.evaluate(() => Math.round(document.querySelector('.sheet').getBoundingClientRect().top - document.querySelector('#topbar').getBoundingClientRect().bottom)));
await shot(page, 'H2-card-after-tall');
// is the highlighted part's label on screen?
log('A4 highlighted label visible?', await page.evaluate(() => { const top = document.querySelector('#topbar').getBoundingClientRect().bottom; const sh = document.querySelector('.sheet').getBoundingClientRect().top; return [...document.querySelectorAll('.scv-root *')].filter((e) => e.children.length === 0 && /Soil cover|Spring box|Diversion/.test(e.textContent)).map((e) => { const b = e.getBoundingClientRect(); return [e.textContent, Math.round(b.top), b.top > top && b.bottom < sh]; }); }));
// after reload does the tall sheet come back?
await page.reload();
await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
await settle(page, 800);
await page.evaluate(() => window.__app.openPanel('steps'));
await settle(page, 500);
log('A5 after reload, Steps opens at', await sheetRect());
// reset sheet
await page.evaluate(() => { window.__app.ui.sheetFrac = 0.4; window.__app.closePanel(); });
// B. reset to defaults with taps
await page.evaluate(() => { const a = window.__app; a.sites.create('R', null); const d = (id) => a.spec.site.find((x) => x.id === id); a.sites.setValue(d('boxFall'), 4); a.sites.setMeasured(d('boxFall'), true); a.sites.setNote('keep me'); a.openPanel('site'); });
await settle(page, 800);
const rb = await page.evaluate(() => { const b = [...document.querySelectorAll('.panel-site button')].find((x) => x.textContent === 'Reset to defaults'); b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, document.querySelector('.sheet-body').scrollTop]; });
log('B1 Reset button is', Math.round(rb[2]), 'px down the My site list');
await tap(cdp, rb[0], rb[1]);
await page.waitForTimeout(400);
log('B2 dialog', await page.evaluate(() => document.querySelector('dialog[open]')?.innerText));
await shot(page, 'H3-reset-dialog');
const ok = await page.evaluate(() => { const b = [...document.querySelectorAll('dialog[open] button')].find((x) => x.textContent === 'Reset'); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
await tap(cdp, ok[0], ok[1]);
await settle(page, 900);
log('B3 after reset', await page.evaluate(() => { const s = window.__app.sites.active; return JSON.stringify({ values: s.values, measured: s.measured, note: s.note, toast: document.querySelector('.toast.show')?.textContent }); }));
// C. "Change these in My site" from a card: where does it land?
await page.evaluate(() => window.__app.showInfo('springBox'));
await settle(page, 600);
const cb = await page.evaluate(() => { const b = [...document.querySelectorAll('.panel-info button')].find((x) => /Change these/.test(x.textContent)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
if (cb) { await tap(cdp, cb[0], cb[1]); await settle(page, 600); log('C1 "Change these in My site" ->', await sheetRect(), 'scrollTop', await page.evaluate(() => document.querySelector('.sheet-body').scrollTop), 'box height row is at', await page.evaluate(() => Math.round(document.querySelector('.vrow[data-id="boxHeight"]').getBoundingClientRect().top - document.querySelector('.sheet-body').getBoundingClientRect().top)), 'px below the top of the list'); }
// D. Back: does anything listen? open the site sheet and go back in history
await page.evaluate(() => [...document.querySelectorAll('.panel-site button')].find((b) => b.textContent === 'Site sheet').click());
await page.waitForTimeout(300);
log('D1 page open', await page.evaluate(() => [!!document.querySelector('.page'), history.length]));
await page.evaluate(() => history.back());
await page.waitForTimeout(800);
log('D2 after history.back(): url', page.url(), 'page still open?', await page.evaluate(() => !!document.querySelector('.page')).catch(() => 'document gone'));
await browser.close();

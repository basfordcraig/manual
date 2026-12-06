import { open, settle, shot, tap } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { window.__opens = []; const o = window.__app.shell.open; window.__app.shell.open = function (id, opts) { window.__opens.push(id + ' ' + new Error().stack.split('\n').slice(2, 4).join(' | ')); return o.call(this, id, opts); }; });
const tabTap = async (id) => { const p = await page.evaluate((id) => { const r = document.querySelector(`.tab[data-tab="${id}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id); await tap(cdp, p[0], p[1]); await page.waitForTimeout(400); };
await page.evaluate(() => { const a = window.__app; a.sites.create('T', null); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 8); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxHeight'), 4); });
await settle(page, 1200);
await tabTap('site');
await tabTap('checks');
await settle(page, 500);
const st = () => page.evaluate(() => Math.round(document.querySelector('.sheet-body').scrollTop));
const pos = await page.evaluate(() => { const el = document.querySelector('.panel-checks .check.is-fail'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, h: r.height, top: top.tagName + '.' + top.className }; });
log('tap at', pos, 'scrollTop before', await st());
await page.waitForTimeout(80);
await tap(cdp, pos.x, pos.y);
for (const ms of [100, 300, 600, 1200, 2000]) { await page.waitForTimeout(400); log('  scrollTop', await st(), 'panel', await page.evaluate(() => window.__app.shell.current)); }
log('opens', await page.evaluate(() => window.__opens));
await browser.close();

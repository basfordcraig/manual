import { open, settle, shot, tap, drag, two, cam, OUT } from './lib.mjs';
const { browser, page, errs, cdp } = await open();
const log = (...a) => console.log(...a);
await settle(page);
async function tapEl(sel, text = null, { scroll = true } = {}) {
  const pos = await page.evaluate(({ sel, text, scroll }) => {
    const list = [...document.querySelectorAll(sel)].filter((e) => { if (text !== null && !e.textContent.trim().includes(text)) return false; let p = e; while (p) { if (p.hidden) return false; p = p.parentElement; } return true; });
    const el = list[0];
    if (!el) return null;
    if (scroll) el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }, { sel, text, scroll });
  if (!pos) { log('  !! not found', sel, text); return null; }
  await page.waitForTimeout(80);
  await tap(cdp, pos.x, pos.y);
  await page.waitForTimeout(350);
  return pos;
}
const vv = () => page.evaluate(() => ({ scale: +window.visualViewport.scale.toFixed(2), left: Math.round(window.visualViewport.offsetLeft), top: Math.round(window.visualViewport.offsetTop) }));
log('viewport meta', await page.evaluate(() => document.querySelector('meta[name=viewport]').content));
// ---- A. page pinch-zoom on the chrome (top bar / tab bar / sheet)
await two(cdp, [150, 80], [250, 80], [60, 80], [350, 80]);
await page.waitForTimeout(500);
log('A1 pinch-out on the top bar ->', await vv());
await shot(page, 'a0-page-zoomed-topbar');
// try to undo it on the model (where the fingers naturally are)
await two(cdp, [60, 500], [350, 500], [180, 500], [230, 500]);
await page.waitForTimeout(500);
log('A2 pinch-in on the model ->', await vv(), JSON.stringify(await cam(page)).slice(0, 120));
await shot(page, 'a1-page-still-zoomed');
// one-finger drag on the model: does the page pan back?
await drag(cdp, 100, 500, 300, 700);
await page.waitForTimeout(400);
log('A3 one-finger drag on the model ->', await vv());
// what is on screen: is there any non-canvas area to pinch back on?
log('A4 elements under the 4 corners + centre', await page.evaluate(() => { const v = window.visualViewport; const pts = [[10, 10], [v.width - 10, 10], [10, v.height - 10], [v.width - 10, v.height - 10], [v.width / 2, v.height / 2]]; return pts.map(([x, y]) => { const e = document.elementFromPoint(x + v.offsetLeft, y + v.offsetTop); return e ? e.tagName + '.' + String(e.className).slice(0, 20) : null; }); }));
await page.reload();
await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
await settle(page, 800);
log('after reload', await vv());
// pinch where one finger is on a pill and the other on the model
await two(cdp, [150, 122], [250, 300], [100, 122], [300, 420]);
await page.waitForTimeout(500);
log('A5 pinch with one finger on a top-bar pill, one on the model ->', await vv(), 'switches', await page.evaluate(() => window.__app.overlaysNow()));
await page.reload();
await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
await settle(page, 800);
// double-tap on a top bar button zooms?
const dt = async (x, y) => { await tap(cdp, x, y, 30); await page.waitForTimeout(90); await tap(cdp, x, y, 30); await page.waitForTimeout(600); };
await dt(140, 122);
log('A6 double-tap on Water pill ->', await vv(), await page.evaluate(() => window.__app.overlaysNow().water));
// ---- B. Checks list jumps to the top when a check is tapped
await page.evaluate(() => { const a = window.__app; a.sites.create('T', null); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 8); });
await settle(page, 1200);
await tapEl('.tab[data-tab="checks"]');
await settle(page, 400);
await page.evaluate(() => document.querySelector('.panel-checks .check.is-fail').scrollIntoView({ block: 'start' }));
await page.waitForTimeout(200);
const b0 = await page.evaluate(() => Math.round(document.querySelector('.sheet-body').scrollTop));
await shot(page, 'b0-check-9-in-view');
const p = await page.evaluate(() => { const r = document.querySelector('.panel-checks .check.is-fail .check-head').getBoundingClientRect(); return [r.left + 100, r.top + 20]; });
await tap(cdp, p[0], p[1]);
await settle(page, 1500);
log('B tapped check 9: scrollTop', b0, '->', await page.evaluate(() => Math.round(document.querySelector('.sheet-body').scrollTop)), 'expanded:', await page.evaluate(() => document.querySelector('.panel-checks .check.is-fail .check-head').getAttribute('aria-expanded')));
await shot(page, 'b1-after-tapping-check-9');
// tap a part chip inside an expanded check: goes to info card; closing it -> back to checks?
await page.evaluate(() => document.querySelector('.panel-checks .check.is-fail .linkchip').scrollIntoView({ block: 'center' }));
await tapEl('.panel-checks .check.is-fail .linkchip');
await settle(page, 800);
log('B2 chip in check ->', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title').textContent]));
await tapEl('.sheet-close', null, { scroll: false });
await settle(page, 400);
log('B3 after closing the card: panel', await page.evaluate(() => window.__app.shell.current));
// ---- C. info card, double-tap centring
await page.evaluate(() => { window.__app.sites.select('defaults'); });
await page.evaluate(() => { const a = window.__app; for (const s of [...a.sites.list]) if (!s.builtIn) a.sites.remove(s.id); a.setView('reset'); a.closePanel(); });
await settle(page, 1500);
const c0 = await cam(page);
await dt(206, 300);
await settle(page, 1200);
const c1 = await cam(page);
log('C1 double-tap upper half: target', c0.target.map((v) => +v.toFixed(1)), '->', c1.target.map((v) => +v.toFixed(1)), 'dist', +c0.distance.toFixed(0), '->', +c1.distance.toFixed(0), 'panel', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title').textContent]));
await shot(page, 'c1-double-tap-upper');
await page.evaluate(() => { window.__app.closePanel(); window.__app.setView('reset'); });
await settle(page, 1500);
const c2 = await cam(page);
await dt(260, 590);
await settle(page, 1200);
const c3 = await cam(page);
log('C2 double-tap lower half (the box at 260,590): target', c2.target.map((v) => +v.toFixed(1)), '->', c3.target.map((v) => +v.toFixed(1)), 'dist', +c2.distance.toFixed(0), '->', +c3.distance.toFixed(0), 'panel', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title').textContent]));
await shot(page, 'c2-double-tap-lower');
// info card: Centre on it, Shown switch, scroll length, "Change these in My site"
await page.evaluate(() => { window.__app.closePanel(); window.__app.setView('reset'); });
await settle(page, 1200);
for (const id of ['springBox', 'collectorPipe', 'cutoffWall', 'keepClear', 'boxFrostHeight', 'groundwater']) {
  await page.evaluate((id) => window.__app.showInfo(id), id);
  await settle(page, 500);
  log('C3 card', id, await page.evaluate(() => { const b = document.querySelector('.sheet-body'); return { scrollH: b.scrollHeight, client: b.clientHeight, screens: +(b.scrollHeight / b.clientHeight).toFixed(1), heads: [...document.querySelectorAll('.panel-info .group-head')].map((h) => h.textContent) }; }));
}
await page.evaluate(() => window.__app.showInfo('collectorPipe'));
await settle(page, 600);
log('C4 collector card text:\n' + (await page.evaluate(() => document.querySelector('.panel-info').innerText)));
await tapEl('.panel-info button', 'Centre on it');
await settle(page, 1500);
await shot(page, 'c4-centre-on-collector');
log('C5 after Centre on it', JSON.stringify(await cam(page)).slice(0, 200));
// Shown switch off: part hidden; card says?
await tapEl('.panel-info .sw-inline, .panel-info label.sw', null);
await settle(page, 600);
log('C6 shown off', await page.evaluate(() => window.__app.ui.visible));
await shot(page, 'c6-collector-hidden');
// tap on bare ground (no part): closes the card?
await page.evaluate(() => { window.__app.showAll(); window.__app.setView('reset'); });
await settle(page, 1500);
await page.evaluate(() => window.__app.showInfo('springBox'));
await settle(page, 1500);
await shot(page, 'c7-box-card');
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

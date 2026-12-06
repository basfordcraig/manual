import { open, settle, tap } from './lib.mjs';
const log = (...a) => console.log(...a);
const { browser, page, cdp } = await open();
await settle(page, 500);
await page.evaluate(() => { const a = window.__app; a.sites.create('T', null); a.sites.setValue(a.spec.site.find((d) => d.id === 'boxFall'), 8); });
await settle(page, 1200);
await page.evaluate(() => window.__app.openPanel('site')); await page.waitForTimeout(300); await page.evaluate(() => window.__app.openPanel('checks'));
await settle(page, 500);
await page.evaluate(() => {
  window.__log = [];
  let empty = false;
  const list = document.querySelector('.check-list');
  const rc = Node.prototype.removeChild; Node.prototype.removeChild = function (c) { const r = rc.call(this, c); if (this === list && !list.firstChild) { empty = true; window.__log.push('list emptied'); } return r; };
  const ac = Node.prototype.appendChild; Node.prototype.appendChild = function (c) { if (this === list && empty) { empty = false; window.__log.push('list refilled'); } return ac.call(this, c); };
  const note = (name) => { if (empty) window.__log.push('LAYOUT READ while empty: ' + name + ' ' + new Error().stack.split('\n').slice(3, 7).map((s) => s.trim().slice(0, 80)).join(' | ')); };
  for (const [proto, props] of [[Element.prototype, ['scrollTop', 'scrollHeight', 'clientHeight', 'clientWidth', 'scrollWidth']], [HTMLElement.prototype, ['offsetHeight', 'offsetWidth', 'offsetTop', 'innerText']]]) for (const p of props) { const d = Object.getOwnPropertyDescriptor(proto, p); Object.defineProperty(proto, p, { get() { note(p); return d.get.call(this); }, set: d.set ? function (v) { return d.set.call(this, v); } : undefined, configurable: true }); }
  const g = Element.prototype.getBoundingClientRect; Element.prototype.getBoundingClientRect = function () { note('getBoundingClientRect'); return g.call(this); };
  const f = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (...a) { window.__log.push('focus() on ' + this.tagName + '.' + this.className + (empty ? ' WHILE EMPTY' : '')); return f.apply(this, a); };
  const gcs = window.getComputedStyle; window.getComputedStyle = function (...a) { note('getComputedStyle'); return gcs.apply(window, a); };
  document.addEventListener('focusin', (e) => window.__log.push('focusin ' + e.target.tagName + '.' + e.target.className), true);
  document.addEventListener('focusout', (e) => window.__log.push('focusout ' + e.target.tagName + '.' + e.target.className), true);
});
const pos = await page.evaluate(() => { const el = document.querySelector('.panel-checks .check.is-fail'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await page.waitForTimeout(300);
await page.evaluate(() => (window.__log.length = 0));
await tap(cdp, pos.x, pos.y);
await page.waitForTimeout(1200);
log((await page.evaluate(() => window.__log)).join('\n'));
await browser.close();

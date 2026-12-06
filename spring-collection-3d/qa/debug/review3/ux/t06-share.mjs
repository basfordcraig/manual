import { open, settle, shot, tap, OUT } from './lib.mjs';
import fs from 'node:fs';
const { browser, ctx, page, errs, cdp } = await open();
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
const state = () => page.evaluate(() => { const a = window.__app; return JSON.stringify({ sites: a.sites.list.map((s) => s.name), active: a.sites.active.name, values: a.sites.active.values, measured: a.sites.active.measured, toast: document.querySelector('.toast.show')?.textContent || null }); });
await tapEl('.tab[data-tab="site"]');
// make a site with values, note, measured, question
await page.evaluate(() => { const a = window.__app; const d = (id) => a.spec.site.find((x) => x.id === id); a.sites.create('Upper spring', null); a.sites.setValue(d('boxDistance'), 20); a.sites.setValue(d('boxFall'), 4); a.sites.setMeasured(d('boxDistance'), true); a.sites.setNote('North slope, by the old stone wall'); a.sites.setQuestion(a.siteQuestions[0], { done: true, answer: '1.5 gpm in September' }); });
await settle(page, 900);
// open the share group with a real tap on its summary
const sum = await tapEl('.panel-site details.group summary', 'Share and back up');
log('share summary size', sum && [Math.round(sum.w), Math.round(sum.h)]);
await page.waitForTimeout(300);
await shot(page, '70-share-group');
log('share group text', await page.evaluate(() => [...document.querySelectorAll('.panel-site details.group')].pop().innerText));
// copy
await tapEl('.panel-site button', 'Copy site as text');
await page.waitForTimeout(300);
const clip = await page.evaluate(() => navigator.clipboard.readText());
log('copy toast', JSON.parse(await state()).toast);
fs.writeFileSync(OUT + 'copied-site.txt', clip);
log('clipboard text:\n' + clip);
// save
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), tapEl('.panel-site button', 'Save site file')]);
let savedPath = null;
if (dl) { savedPath = OUT + dl.suggestedFilename(); await dl.saveAs(savedPath); log('downloaded', dl.suggestedFilename(), fs.readFileSync(savedPath, 'utf8').slice(0, 700)); } else log('no download event');
log('save toast', JSON.parse(await state()).toast);
// load: the saved file
const load = async (name, content, label) => {
  const p = OUT + name;
  if (content !== null) fs.writeFileSync(p, content);
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null), tapEl('.panel-site button', 'Load site file')]);
  if (!fc) { log(label, 'no file chooser'); return; }
  await fc.setFiles(p);
  await page.waitForTimeout(700);
  log(label, '->', await state());
};
if (savedPath) await load(savedPath.split('/').pop(), null, 'load the saved file');
await shot(page, '71-after-load');
await load('broken-1.json', '{"app":"spring-collection-3d","site":{"name":"Cut off","values":{"boxFall":4', 'broken: cut-off JSON');
await shot(page, '72-broken-toast');
await load('broken-2.json', 'hello this is not a site', 'broken: plain text');
await load('broken-3.json', '', 'broken: empty file');
await load('broken-4.json', '[1,2,3]', 'broken: an array');
await load('broken-5.json', '{"app":"other","site":{"values":{}}}', 'broken: other app');
await load('broken-6.json', JSON.stringify({ app: 'spring-collection-3d', site: { name: '<img src=x onerror=alert(1)>', note: 'x'.repeat(5000), values: { boxFall: 99, boxDistance: 'far', hillSlope: null, cutLength: -5, nonsense: 3, eyeToWall: 19 }, design: { wallThickness: 40 }, measured: { boxFall: '2026-01-01', cutLength: 'yes' }, questions: { foo: { done: true } } } }), 'odd: out-of-range and wrong types');
await shot(page, '73-odd-loaded');
log('odd site now', await page.evaluate(() => { const s = window.__app.sites.active; return JSON.stringify({ name: s.name, values: s.values, design: s.design, measured: s.measured, noteLen: s.note.length }); }), 'failing', await page.evaluate(() => window.__app.plan.checks.filter((c) => !c.pass).map((c) => c.id)));
await load('broken-7.json', '{"site":{"values":{"boxFall":4}}}', 'no app field');
await load('broken-8.bin', Buffer.from([0xff, 0xfe, 0, 1, 2, 3, 0x7b, 0x7d]).toString('latin1'), 'binary');
// paste
await tapEl('.panel-site button', 'Paste a site');
await page.waitForTimeout(200);
await shot(page, '74-paste-dialog');
await page.evaluate((t) => { document.querySelector('dialog[open] textarea').value = t; }, clip);
await tapEl('dialog[open] button', 'Load', { scroll: false });
await page.waitForTimeout(400);
log('paste the copied text ->', await state());
await tapEl('.panel-site button', 'Paste a site');
await page.evaluate((t) => { document.querySelector('dialog[open] textarea').value = t; }, clip.split('\n').slice(0, 12).join('\n'));
await tapEl('dialog[open] button', 'Load', { scroll: false });
await page.waitForTimeout(400);
log('paste only the readable half ->', await state());
await tapEl('.panel-site button', 'Paste a site');
await tapEl('dialog[open] button', 'Load', { scroll: false });
await page.waitForTimeout(400);
log('paste nothing ->', await state(), 'dialog open?', await page.evaluate(() => !!document.querySelector('dialog[open]')));
// persistence: reload
await page.evaluate(() => { const a = window.__app; a.setOverlay('frost', true); a.setTheme('dark'); });
await page.waitForTimeout(800);
const before = await state();
await page.reload();
await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
await settle(page, 800);
log('after reload same sites/active?', before.replace(/"toast":.*$/, '') === (await state()).replace(/"toast":.*$/, ''), await page.evaluate(() => ({ panel: window.__app.shell.current, theme: document.documentElement.dataset.theme, frost: window.__app.overlaysNow().frost })));
await shot(page, '75-after-reload-dark');
log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

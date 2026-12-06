import { createRequire } from 'node:module'; const require = createRequire('/opt/node22/lib/node_modules/x.js'); const { chromium } = require('playwright');
import fs from 'node:fs';
const URL = 'http://127.0.0.1:4311/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
page.on('pageerror', e => errs.push('PAGEERR '+e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
await page.waitForTimeout(800);
const out = {};
const panelText = async () => page.evaluate(() => { const s = document.querySelector('.sheet, .panel-host, [class*=sheet]'); const p = [...document.querySelectorAll('.panel')].filter(e => e.offsetParent !== null); return p.map(e => e.innerText).join('\n----\n'); });
const sheetTitle = async () => page.evaluate(() => { const t = document.querySelector('.sheet-title, .sheet h2'); return t ? t.innerText : ''; });
const labels = async () => page.evaluate(() => [...document.querySelectorAll('.scv-label')].filter(e => e.style.display !== 'none' && e.offsetParent !== null).map(e => e.className.replace('scv-label ','') + ' :: ' + e.innerText.replace(/\n/g,' | ')));
// parts
out.parts = {};
const partIds = await page.evaluate(() => window.__app.spec.parts.map(p => p.id));
for (const id of partIds) {
  await page.evaluate((id) => window.__app.showInfo(id), id);
  await page.waitForTimeout(250);
  // open details
  await page.evaluate(() => document.querySelectorAll('.panel details').forEach(d => d.open = true));
  out.parts[id] = { title: await sheetTitle(), text: await panelText() };
}
// steps
out.steps = {};
const stepIds = await page.evaluate(() => window.__app.steps.map(s => s.id));
await page.evaluate(() => window.__app.openPanel('steps'));
for (const id of stepIds) {
  await page.evaluate((id) => window.__app.goStep(id, { animate: false }), id);
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelectorAll('.panel details').forEach(d => d.open = true));
  out.steps[id] = { text: await panelText(), labels: await labels(), dims: await page.evaluate(() => (window.__app.model.dims||[]).map(d => d.id+' ['+d.status+'] '+d.text)), overlays: await page.evaluate(() => window.__app.overlaysNow()), section: await page.evaluate(() => window.__app.sectionNow()) };
}
await page.evaluate(() => window.__app.goStep(null, { animate: false }));
await page.waitForTimeout(800);
for (const name of ['checks','about','site','layers','sections']) {
  await page.evaluate((n) => window.__app.openPanel(n), name);
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll('.panel details').forEach(d => d.open = true));
  // open each check
  out[name] = await panelText();
}
// checks expanded
await page.evaluate(() => window.__app.openPanel('checks'));
await page.waitForTimeout(300);
out.checksExpanded = [];
const n = await page.locator('.check-head').count();
for (let i=0;i<n;i++){ await page.locator('.check-head').nth(i).click({force:true}); await page.waitForTimeout(150); out.checksExpanded.push(await page.locator('.check').nth(i).innerText()); }
// final dims
out.finalDims = await page.evaluate(() => window.__app.model.dims.map(d => ({id:d.id, partId:d.partId, specId:d.specId, status:d.status, text:d.text, a:d.a, b:d.b, note:d.note, caution:d.caution})));
out.plan = await page.evaluate(() => ({ checks: window.__app.plan.checks, notes: window.__app.plan.notes }));
out.errs = errs;
fs.writeFileSync('text-dump.json', JSON.stringify(out, null, 1));
console.log('done', errs.length, Object.keys(out.parts).length, Object.keys(out.steps).length);
await browser.close();

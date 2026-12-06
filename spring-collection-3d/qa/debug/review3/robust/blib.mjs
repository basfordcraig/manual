import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/x.js')('playwright');
export const BASE = 'http://127.0.0.1:4314/';
export const OUT = new URL('./', import.meta.url).pathname;
export async function launch(extra = []) {
  let browser = await chromium.launch({ args: extra });
  const p = await browser.newPage();
  const ok = await p.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  await p.close();
  if (!ok) { await browser.close(); browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...extra] }); }
  return browser;
}
export function watch(page, log, tag = '') {
  page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warning') log.push(`${tag}console.${t}: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => log.push(`${tag}pageerror: ${String(e && e.stack || e).slice(0, 600)}`));
  page.on('requestfailed', (r) => log.push(`${tag}requestfailed: ${r.url()} ${r.failure() && r.failure().errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) log.push(`${tag}http ${r.status()}: ${r.url()}`); });
}
export async function open(browser, { url = BASE, viewport = { width: 412, height: 915 }, dsf = 1, log = [], storage = null, tag = '' } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, hasTouch: true, isMobile: false });
  const page = await ctx.newPage();
  watch(page, log, tag);
  await page.goto(url);
  await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
  await settle(page);
  return { ctx, page, log };
}
export async function settle(page, ms = 150) {
  await page.waitForFunction(() => {
    const a = window.__app; if (!a || !a.ready) return false;
    const root = document.getElementById('app');
    if (root.classList.contains('is-building')) return false;
    const v = a.viewer; return !(v && v.state && v.state.busy);
  }, null, { timeout: 60000, polling: 50 });
  await page.waitForTimeout(ms);
  await page.evaluate(() => window.__viewer && window.__viewer.renderNow && window.__viewer.renderNow());
}
export async function shot(page, name) { await page.screenshot({ path: OUT + name }); return OUT + name; }
export async function info(page) {
  return page.evaluate(() => {
    const v = window.__viewer; const i = v.three.renderer.info;
    return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : null, calls: i.render.calls, tris: i.render.triangles,
      sceneObjects: (() => { let n = 0; v.three.scene.traverse(() => n++); return n; })(), entries: v.three.entries().length,
      heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, labels: document.querySelectorAll('.scv-labels *, .scv-label').length, dom: document.querySelectorAll('*').length };
  });
}

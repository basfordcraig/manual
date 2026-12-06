import { launch, open, settle, shot, info, BASE } from './blib.mjs';
import { writeFileSync, statSync } from 'node:fs';
const b = await launch();
const FILE = 'file://' + new URL('../../../../spring-collection-3d-offline.html', import.meta.url).pathname;
const reqs = { pwa: [], file: [] };
// same browser context: two tabs side by side
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true });
const log = [];
const mk = async (tag, url) => { const p = await ctx.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.push(tag + ' console.' + m.type() + ': ' + m.text().slice(0, 300)); }); p.on('pageerror', (e) => log.push(tag + ' pageerror: ' + String(e.stack || e).slice(0, 400))); p.on('request', (r) => reqs[tag].push(r.url().slice(0, 120))); p.on('requestfailed', (r) => log.push(tag + ' requestfailed ' + r.url().slice(0, 100))); await p.goto(url); await p.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 }); await settle(p, 400); return p; };
const pwa = await mk('pwa', BASE); const file = await mk('file', FILE);
const facts = (p) => p.evaluate(async () => { const a = window.__app; const m = a.model; let h = 0; for (const bd of m.bodies) { const q = bd.positions; for (let i = 0; i < q.length; i += 31) h = (h * 31 + Math.round(q[i] * 1000)) | 0; }
  return { version: a.version, single: !!window.__SINGLE_FILE__, bodies: m.bodies.length, tris: m.stats.triangles, posHash: h, checks: a.plan.checks.map((c) => (c.pass ? 'P' : 'F')).join(''), dims: m.dims.map((d) => d.text).join('|').length, steps: a.steps.length, parts: a.spec.parts.length,
    sw: 'serviceWorker' in navigator ? !!(await navigator.serviceWorker.getRegistration().catch(() => null)) : false, controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller), manifest: !!document.querySelector('link[rel=manifest]'), csp: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || null,
    storageOk: a.storageOk, sites: a.sites.list.map((s) => s.name), aboutVersion: null, title: document.title, lang: document.documentElement.lang }; });
const fp = await facts(pwa), ff = await facts(file);
console.log('PWA ', JSON.stringify(fp)); console.log('FILE', JSON.stringify(ff));
const same = ['version', 'bodies', 'tris', 'posHash', 'checks', 'dims', 'steps', 'parts', 'title'].filter((k) => fp[k] !== ff[k]); console.log('differences in what must match:', same);
await shot(pwa, 'b11-pwa.png'); await shot(file, 'b11-file.png');
// same actions on both; compare pictures
for (const p of [pwa, file]) { await p.evaluate(() => { const a = window.__app; a.setSection({ mode: 'length' }); a.setOverlay('dimensions', true); a.goStep('4-9'); }); await settle(p, 800); }
await shot(pwa, 'b11-pwa-step.png'); await shot(file, 'b11-file-step.png');
// a site made in one must not appear in the other; both must survive a reload
await pwa.evaluate(() => { const a = window.__app; a.sites.setValue(a.spec.site.find((d) => d.id === 'boxHeight'), 7); }); await settle(pwa, 700);
await file.evaluate(() => { const a = window.__app; a.sites.setValue(a.spec.site.find((d) => d.id === 'frostDepth'), 5); }); await settle(file, 700);
await pwa.waitForTimeout(600);
await pwa.reload(); await pwa.waitForFunction(() => window.__app && window.__app.ready); await settle(pwa, 400);
await file.reload(); await file.waitForFunction(() => window.__app && window.__app.ready); await settle(file, 400);
const after = async (p) => p.evaluate(() => { const a = window.__app; return { sites: a.sites.list.map((s) => s.name + ':' + JSON.stringify(s.values || {})), active: a.sites.active.name, step: a.stepId, boxHeight: a.site.boxHeight, frost: a.site.frostDepth, section: a.viewer.state.section.mode, dims: a.viewer.state.overlays.dimensions, lsKeys: Object.keys(localStorage) }; });
console.log('PWA  after reload', JSON.stringify(await after(pwa))); console.log('FILE after reload', JSON.stringify(await after(file)));
// a second copy of the same file under another name: does it share the saved sites? (README says they may not follow)
console.log('requests pwa', reqs.pwa.length, [...new Set(reqs.pwa)].slice(0, 20)); console.log('requests file', reqs.file.length, [...new Set(reqs.file)]);
const off = [...reqs.pwa, ...reqs.file].filter((u) => !u.startsWith(BASE) && !u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')); console.log('requests that left the origin:', off);
console.log('LOG', log.filter((l) => !/GPU stall due to ReadPixels/.test(l)));
await b.close();

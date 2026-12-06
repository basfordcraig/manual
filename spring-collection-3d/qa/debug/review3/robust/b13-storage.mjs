import { launch, open, settle, shot, BASE } from './blib.mjs';
import { writeFileSync } from 'node:fs';
const b = await launch();
const KEY = 'spring-collection-3d:v1';
const base = () => ({ v: 1, theme: 'system', ui: { overlays: { dimensions: false, water: false, runoff: false, frost: false }, runoffDitch: true, seeThrough: false, helpers: { person: false, shovel: false, grid: false }, section: { mode: 'none', crossZ: null, levelY: null }, zoom: 'works', visible: {}, peel: 0, explode: 0, stepId: null, camera: null, panel: null, sheetFrac: 0.4 }, sites: [], activeSite: 'defaults' });
const mod = (f) => { const s = base(); f(s); return JSON.stringify(s); };
const cases = {
  'not-json': '{{{', 'empty-string': '', 'json-null': 'null', 'json-array': '[]', 'wrong-version': JSON.stringify({ v: 99, ui: 'x' }),
  'ui-is-string': JSON.stringify({ v: 1, ui: 'hello', sites: 'x', activeSite: 5 }),
  'peel-huge': mod((s) => { s.ui.peel = 999; }), 'peel-negative-fraction': mod((s) => { s.ui.peel = -3.7; }),
  'explode-infinity': mod((s) => { s.ui.explode = 0; }).replace('"explode":0', '"explode":1e999'), 'explode-negative': mod((s) => { s.ui.explode = -40; }),
  'section-bad-mode': mod((s) => { s.ui.section.mode = 'diagonal'; }), 'section-cross-far': mod((s) => { s.ui.section = { mode: 'cross', crossZ: 1e7, levelY: -1e7 }; }), 'section-level-far': mod((s) => { s.ui.section = { mode: 'level', crossZ: -500, levelY: 9000 }; }),
  'section-cross-infinity': mod((s) => { s.ui.section = { mode: 'cross', crossZ: 0, levelY: 0 }; }).replace('"crossZ":0', '"crossZ":1e999'),
  'zoom-garbage': mod((s) => { s.ui.zoom = 'moon'; }), 'step-garbage': mod((s) => { s.ui.stepId = '99-9'; }), 'panel-garbage': mod((s) => { s.ui.panel = 'nope'; }), 'panel-info': mod((s) => { s.ui.panel = 'info'; }),
  'sheet-frac-wild': mod((s) => { s.ui.sheetFrac = 55; }), 'sheet-frac-negative': mod((s) => { s.ui.sheetFrac = -2; }),
  'camera-distance-zero': mod((s) => { s.ui.camera = { target: [0, 0, 0], distance: 0, theta: 0, phi: 0, zoomLevel: 'works' }; }),
  'camera-distance-negative': mod((s) => { s.ui.camera = { target: [0, 0, 0], distance: -50, theta: 1, phi: 1 }; }),
  'camera-far-away': mod((s) => { s.ui.camera = { target: [1e6, 1e6, 1e6], distance: 1e9, theta: 77, phi: -9 }; }),
  'camera-underground': mod((s) => { s.ui.camera = { target: [0, -40, 8], distance: 30, theta: 0.5, phi: 3.0 }; }),
  'camera-strings': mod((s) => { s.ui.camera = { target: ['a', 'b', 'c'], distance: 'far', theta: null, phi: {} }; }),
  'camera-short-target': mod((s) => { s.ui.camera = { target: [1], distance: 50, theta: 0, phi: 1 }; }),
  'camera-infinity': mod((s) => { s.ui.camera = { target: [0, 0, 0], distance: 5, theta: 0, phi: 1 }; }).replace('"distance":5', '"distance":1e999'),
  'visible-garbage': mod((s) => { s.ui.visible = { nope: false, tightLayer: 'no', springBox: false, __proto__x: false }; }),
  'overlays-garbage': mod((s) => { s.ui.overlays = { dimensions: 'yes', water: 1, runoff: null, frost: [] }; }), 'helpers-garbage': mod((s) => { s.ui.helpers = { person: 'x', shovel: 3, grid: null }; }),
  'site-values-out-of-range': mod((s) => { s.sites = [{ id: 'a', name: 'Wild', values: { hillSlope: 9999, boxHeight: -4, cutLength: 0, eyeToWall: 1e9, depthToTightAtEye: 'deep', tightIsRock: 'yes', frostDepth: null }, design: { wingAngle: 500, wallThickness: -1, nope: 3 }, measured: { hillSlope: 'yesterday' } }]; s.activeSite = 'a'; }),
  'site-values-infinity': mod((s) => { s.sites = [{ id: 'a', name: 'Inf', values: { hillSlope: 25 } }]; s.activeSite = 'a'; }).replace('"hillSlope":25', '"hillSlope":1e999,"boxFall":-1e999'),
  'sites-garbage-entries': mod((s) => { s.sites = [null, 5, 'x', [], {}, { id: 'defaults', name: 'Defaults (placeholders)', values: { boxHeight: 4 } }, { id: 'a' }, { id: 'a', name: 'dup' }]; s.activeSite = 'a'; }),
  'active-site-missing': mod((s) => { s.activeSite = 'ghost'; }),
  'site-proto': '{"v":1,"ui":{"__proto__":{"polluted":true}},"sites":[{"id":"p","name":"P","values":{"__proto__":{"boxHeight":4},"constructor":{"prototype":{"x":1}}}}],"activeSite":"p"}',
  'huge-name-and-note': mod((s) => { s.sites = [{ id: 'h', name: 'N'.repeat(100000), note: '<img src=x onerror=window.__xss=1>'.repeat(2000), values: {} }]; s.activeSite = 'h'; }),
  'html-in-names': mod((s) => { s.sites = [{ id: 'x', name: '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>', note: '"><svg onload=window.__xss=3>', values: {}, questions: { '<b onmouseover=window.__xss=4>q</b>': { done: true, answer: '<i>a</i>' } } }]; s.activeSite = 'x'; s.ui.panel = 'site'; }),
  'everything-on': mod((s) => { s.ui.overlays = { dimensions: true, water: true, runoff: true, frost: true }; s.ui.seeThrough = true; s.ui.helpers = { person: true, shovel: true, grid: true }; s.ui.section = { mode: 'corner', crossZ: 3, levelY: 0 }; s.ui.peel = 3; s.ui.explode = 80; s.ui.stepId = '4-9'; s.ui.panel = 'layers'; s.ui.zoom = 'site'; s.theme = 'dark'; }),
};
const rows = []; const logAll = [];
for (const [name, raw] of Object.entries(cases)) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true });
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [KEY, raw]);
  const page = await ctx.newPage(); const log = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text())) log.push('console.' + m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => log.push('pageerror: ' + String(e.stack || e).slice(0, 500)));
  await page.goto(BASE);
  let ready = true; await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 25000 }).catch(() => { ready = false; });
  let s = {};
  if (ready) {
    await settle(page, 500).catch(() => { log.push('never settled'); });
    s = await page.evaluate(() => {
      const a = window.__app; const v = a.viewer; const c = v.getCamera(); v.renderNow(); const gl = v.three.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(4); const cols = new Set();
      for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { gl.readPixels((w * i / 16) | 0, (h * j / 16) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); cols.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3)); }
      const cam = v.three.camera; const st = v.state;
      return { colours: cols.size, camDist: +c.distance.toPrecision(4), camY: +cam.position.y.toFixed(1), camFinite: [cam.position.x, cam.position.y, cam.position.z, c.distance, c.theta, c.phi, ...c.target].every(Number.isFinite), section: st.section, peel: st.peel, explode: st.explode, zoom: st.zoomLevel, step: a.stepId, panel: a.shell.current, site: a.sites.active.name.slice(0, 30), values: JSON.stringify(a.site).slice(0, 200), xss: window.__xss || null, polluted: ({}).polluted || null, sites: a.sites.list.length, errors: a.model.errors, sheet: (() => { const e = document.querySelector('.sheet'); if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.height)]; })() };
    });
  }
  await shot(page, `b13-${name}.png`);
  rows.push({ name, ready, ...s, log }); for (const l of log) logAll.push(name + ': ' + l);
  const flag = !ready || log.length || s.colours < 4 || !s.camFinite || s.xss || s.polluted || s.camY < -1 || s.camDist > 3000 || s.camDist < 3;
  console.log((flag ? '!!! ' : 'ok  ') + name, JSON.stringify({ ready, colours: s.colours, camDist: s.camDist, camY: s.camY, section: s.section, peel: s.peel, explode: s.explode, zoom: s.zoom, step: s.step, panel: s.panel, site: s.site, sheet: s.sheet, xss: s.xss }), log.join(' || ').slice(0, 400));
  await ctx.close();
}
writeFileSync(new URL('./b13-storage.json', import.meta.url), JSON.stringify(rows, null, 1));
await b.close();

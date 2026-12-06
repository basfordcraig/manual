// Reviewer probe: frame time in a section view, during slider drags, and render-on-demand.
import { open, settle, shot, ev } from './lib.mjs';

const DSF = Number(process.env.DSF || 1);
const STOP = process.env.STOP || '';
const { browser, page, errors } = await open({ dsf: DSF });
const out = {};

// helper in page: force a synchronous finished frame and time it
await page.evaluate(() => {
  window.__probe = {
    timed(n) {
      const v = window.__viewer;
      const gl = v.three.renderer.getContext();
      const px = new Uint8Array(4);
      const ts = [];
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        v.renderNow();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits for the GPU
        ts.push(performance.now() - t0);
      }
      ts.sort((a, b) => a - b);
      return { median: +ts[n >> 1].toFixed(1), max: +ts[n - 1].toFixed(1), min: +ts[0].toFixed(1), calls: v.stats.calls, tris: v.stats.triangles, ratio: v.pixelRatio };
    },
    // run fn(i) once per animation frame for n frames; report rAF intervals and frames drawn
    async drive(n, fn) {
      const v = window.__viewer;
      const f0 = v.stats.frames;
      const iv = [];
      const cost = [];
      let last = 0;
      const ratios = new Set();
      await new Promise((res) => {
        let i = 0;
        function tick(now) {
          if (last) iv.push(now - last);
          last = now;
          if (i >= n) return res();
          const t0 = performance.now();
          fn(i++);
          cost.push(performance.now() - t0);
          ratios.add(+(+v.pixelRatio).toFixed(2));
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
      const s = (a) => a.slice().sort((x, y) => x - y);
      const si = s(iv), sc = s(cost);
      return { n, drawn: v.stats.frames - f0, rafMedian: +si[si.length >> 1].toFixed(1), rafP90: +si[Math.floor(si.length * 0.9)].toFixed(1), rafMax: +si[si.length - 1].toFixed(1), callMedian: +sc[sc.length >> 1].toFixed(2), callMax: +sc[sc.length - 1].toFixed(1), lastFrameMs: +v.stats.lastFrameMs.toFixed(1), ratios: [...ratios] };
    },
    idle(ms) {
      const v = window.__viewer;
      const f0 = v.stats.frames;
      return new Promise((res) => setTimeout(() => res(v.stats.frames - f0), ms));
    },
  };
});

out.dpr = await page.evaluate(() => ({ dpr: devicePixelRatio, ratio: window.__viewer.pixelRatio }));
console.error('dpr', JSON.stringify(out.dpr));

// 1. render only on change
out.idle_plain_2s = await page.evaluate(() => window.__probe.idle(2000));
console.error('idle_plain_2s', JSON.stringify(out.idle_plain_2s));
await ev(page, () => window.__app.setSection({ mode: 'length' }));
out.idle_lengthcut_2s = await page.evaluate(() => window.__probe.idle(2000));
console.error('idle_lengthcut_2s', JSON.stringify(out.idle_lengthcut_2s));
await ev(page, () => window.__app.setOverlay('dimensions', true));
out.idle_lengthcut_dims_2s = await page.evaluate(() => window.__probe.idle(2000));
console.error('idle_lengthcut_dims_2s', JSON.stringify(out.idle_lengthcut_dims_2s));
await ev(page, () => window.__app.setOverlay('dimensions', false));
await ev(page, () => window.__app.setOverlay('water', true));
out.flow_water_2s = await page.evaluate(() => window.__probe.idle(2000));
console.error('flow_water_2s', JSON.stringify(out.flow_water_2s));
await ev(page, () => window.__app.setOverlay('water', false));
out.idle_after_water_off_2s = await page.evaluate(() => window.__probe.idle(2000));
console.error('idle_after_water_off_2s', JSON.stringify(out.idle_after_water_off_2s));
await ev(page, () => window.__app.setOverlay('runoff', true));
out.flow_runoff_2s = await page.evaluate(() => window.__probe.idle(2000));
console.error('flow_runoff_2s', JSON.stringify(out.flow_runoff_2s));
await ev(page, () => window.__app.setOverlay('runoff', false));

// 2. frame time: no cut vs each cut (full frame incl. GPU, 2x)
await ev(page, () => window.__app.setSection({ mode: 'none' }));
out.frame_nocut = await page.evaluate(() => window.__probe.timed(7));
console.error('frame_nocut', JSON.stringify(out.frame_nocut));
for (const mode of ['length', 'cross', 'level', 'corner']) {
  await ev(page, (m) => window.__app.setSection({ mode: m }), mode);
  out['frame_' + mode] = await page.evaluate(() => window.__probe.timed(7));
  console.error('frame_' + mode, JSON.stringify(out['frame_' + mode]));
}
await ev(page, () => { window.__app.setSection({ mode: 'length' }); window.__app.setZoom('site'); });
out.frame_length_site = await page.evaluate(() => window.__probe.timed(7));
console.error('frame_length_site', JSON.stringify(out.frame_length_site));
await ev(page, () => { window.__app.setZoom('works'); window.__app.setSeeThrough(true); });
out.frame_length_seethrough = await page.evaluate(() => window.__probe.timed(7));
console.error('frame_length_seethrough', JSON.stringify(out.frame_length_seethrough));
await ev(page, () => { window.__app.setSeeThrough(false); window.__app.setOverlay('water', true); window.__app.setOverlay('dimensions', true); });
out.frame_length_water_dims = await page.evaluate(() => window.__probe.timed(7));
console.error('frame_length_water_dims', JSON.stringify(out.frame_length_water_dims));
await ev(page, () => { window.__app.setOverlay('water', false); window.__app.setOverlay('dimensions', false); });

if (STOP === 'frames') { await browser.close(); process.exit(0); }
// 3. orbit in the lengthwise cut (programmatic camera each frame)
out.orbit_length = await page.evaluate(() => window.__probe.drive(90, (i) => {
  const c = window.__viewer.getCamera();
  window.__viewer.setCamera({ target: c.target, distance: c.distance, theta: c.theta + 0.02, phi: c.phi, moved: true });
}));
await settle(page);
out.ratio_after_orbit = await page.evaluate(() => window.__viewer.pixelRatio);
console.error('ratio_after_orbit', JSON.stringify(out.ratio_after_orbit));

// 3b. real touch drag orbit in lengthwise cut
{
  const client = await page.context().newCDPSession(page);
  await page.evaluate(() => { window.__t = { f0: window.__viewer.stats.frames, iv: [], last: 0, on: true, ratios: [] }; (function tick(now) { const t = window.__t; if (!t.on) return; if (t.last) t.iv.push(now - t.last); t.last = now; t.ratios.push(+(+window.__viewer.pixelRatio).toFixed(2)); requestAnimationFrame(tick); })(performance.now()); });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 500 }] });
  for (let i = 1; i <= 60; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 100 + i * 3, y: 500 + Math.sin(i / 6) * 30 }] });
    await page.waitForTimeout(16);
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  out.touch_orbit_length = await page.evaluate(() => { const t = window.__t; t.on = false; const s = t.iv.slice().sort((a, b) => a - b); return { drawn: window.__viewer.stats.frames - t.f0, rafMedian: +s[s.length >> 1].toFixed(1), rafP90: +s[Math.floor(s.length * 0.9)].toFixed(1), rafMax: +s[s.length - 1].toFixed(1), minRatio: Math.min(...t.ratios), lastFrameMs: +window.__viewer.stats.lastFrameMs.toFixed(1) }; });
  console.error('touch_orbit_length', JSON.stringify(out.touch_orbit_length));
  await settle(page, 600);
  out.ratio_after_touch = await page.evaluate(() => window.__viewer.pixelRatio);
  console.error('ratio_after_touch', JSON.stringify(out.ratio_after_touch));
  out.idle_after_touch_2s = await page.evaluate(() => window.__probe.idle(2000));
  console.error('idle_after_touch_2s', JSON.stringify(out.idle_after_touch_2s));
}

// 4. section slider drags through the real range inputs
await ev(page, () => { window.__app.setView('reset'); window.__app.setSection({ mode: 'cross' }); window.__app.openPanel('sections'); });
out.cross_slider = await page.evaluate(() => {
  const el = document.querySelector('input[aria-label="Crosswise cut position"]');
  const min = +el.min, max = +el.max;
  return window.__probe.drive(80, (i) => { el.value = String(min + ((max - min) * i) / 79); el.dispatchEvent(new Event('input', { bubbles: true })); });
});
await settle(page);
await ev(page, () => window.__app.setSection({ mode: 'level' }));
out.level_slider = await page.evaluate(() => {
  const el = document.querySelector('input[aria-label="Level cut height"]');
  const min = +el.min, max = +el.max;
  return window.__probe.drive(80, (i) => { el.value = String(min + ((max - min) * i) / 79); el.dispatchEvent(new Event('input', { bubbles: true })); });
});
await settle(page);
// peel and pull-apart sliders with a cut on
await ev(page, () => { window.__app.setSection({ mode: 'length' }); window.__app.openPanel('layers'); });
out.explode_slider_lengthcut = await page.evaluate(() => {
  const el = document.querySelector('input[aria-label="Pull the layers apart"]');
  return window.__probe.drive(60, (i) => { el.value = String(Math.round((100 * i) / 59)); el.dispatchEvent(new Event('input', { bubbles: true })); });
});
await settle(page);
await ev(page, () => window.__app.setExplode(0));

// 5. My site slider drag (model rebuild) with the lengthwise cut on
await ev(page, () => window.__app.openPanel('mysite'));
out.mysite_inputs = await page.evaluate(() => [...document.querySelectorAll('.vrow input[type=range]')].map((e) => ({ label: e.getAttribute('aria-label'), min: e.min, max: e.max, value: e.value })).slice(0, 12));
console.error('mysite_inputs', JSON.stringify(out.mysite_inputs));
out.mysite_slider = await page.evaluate(async () => {
  const el = document.querySelector('.vrow input[type=range]');
  const min = +el.min, max = +el.max;
  const v = window.__viewer;
  const builds = [];
  let lastT = null;
  const off = window.__app.on ? window.__app.on('model', () => { builds.push(performance.now()); }) : null;
  const r = await window.__probe.drive(60, (i) => { el.value = String(min + ((max - min) * i) / 59); el.dispatchEvent(new Event('input', { bubbles: true })); });
  el.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((res) => setTimeout(res, 1500));
  return { ...r, label: el.getAttribute('aria-label'), builds: builds.length, timings: window.__app.timings, lastSetModelMs: +v.stats.lastSetModelMs.toFixed(0) };
});
await settle(page);
console.log(JSON.stringify(out, null, 1));
console.log('errors', errors);
await browser.close();

// dsf 3: pixel ratio cap
{
  const { browser: b2, page: p2 } = await open({ dsf: 3 });
  console.log('dsf3', await p2.evaluate(() => ({ dpr: devicePixelRatio, ratio: window.__viewer.pixelRatio, canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height] })));
  await b2.close();
}

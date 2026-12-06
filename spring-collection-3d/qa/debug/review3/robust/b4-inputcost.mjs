import { launch, open, settle, shot, info } from './blib.mjs';
const b = await launch();
for (const rate of [1, 4]) {
  const { page, log, ctx } = await open(b);
  const cdp = await ctx.newCDPSession(page);
  await page.evaluate(() => { const a = window.__app; a.setSection({ mode: 'length' }); a.setOverlay('water', true); a.openPanel('site'); });
  await settle(page, 300);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const r = await page.evaluate(async () => {
    const a = window.__app; const d = a.spec.site.find((x) => x.id === 'depthToTightAtEye');
    const inp = document.querySelector(`.vrow[data-id="${d.id}"] input.range`);
    const sync = []; const frames = [];
    // long-task style measurement: gaps between rAF callbacks while "dragging" at 60 Hz for 2 s
    let run = true; let last = performance.now(); const raf = () => { const n = performance.now(); frames.push(n - last); last = n; if (run) requestAnimationFrame(raf); }; requestAnimationFrame(raf);
    const t0 = performance.now();
    for (let i = 0; i < 40; i++) {
      inp.value = String(d.min + (d.max - d.min) * (0.5 + 0.45 * Math.sin(i / 5)));
      const s = performance.now(); inp.dispatchEvent(new Event('input', { bubbles: true })); sync.push(Math.round(performance.now() - s));
      await new Promise((r) => setTimeout(r, 16));
    }
    const dragMs = Math.round(performance.now() - t0);
    const s = performance.now(); inp.dispatchEvent(new Event('change', { bubbles: true })); const changeSync = Math.round(performance.now() - s);
    await new Promise((r) => setTimeout(r, 2500)); run = false;
    frames.sort((x, y) => y - x);
    // the pieces
    const p0 = performance.now(); a.sites && 0; 
    return { sync, dragMs, changeSync, worstFrameGaps: frames.slice(0, 8).map(Math.round), timings: a.timings };
  });
  // split: how long is the plan (layout + checks) alone
  const parts = await page.evaluate(() => {
    const a = window.__app; const t = [];
    const before = a.plan; let n = 0; const off = a.on('plan', () => n++);
    const d = a.spec.site.find((x) => x.id === 'boxFall');
    const t0 = performance.now(); a.sites.setValue(d, 2.5, { live: true }); const t1 = performance.now();
    off();
    return { liveSetValueMs: Math.round(t1 - t0), planEvents: n };
  });
  console.log('CPU x' + rate, JSON.stringify(r), JSON.stringify(parts), log.filter((l) => !/GPU stall/.test(l)));
  await ctx.close();
}
await b.close();

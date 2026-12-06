import { launch, open, settle, shot, info } from './blib.mjs';
import { writeFileSync } from 'node:fs';
let seed = 20261206; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const b = await launch();
const out = [];
for (const vp of [{ width: 412, height: 915 }, { width: 1280, height: 800 }]) {
  const { page, log, ctx } = await open(b, { viewport: vp });
  const logF = () => log.filter((l) => !/GPU stall/.test(l));
  const i0 = await info(page); const trail = [];
  const t0 = Date.now(); let n = 0;
  while (n < 260 && Date.now() - t0 < 200000) {
    n++;
    const r = rnd();
    try {
      if (r < 0.55) {
        // click a random visible, enabled control
        const pick = await page.evaluate((q) => {
          const els = [...document.querySelectorAll('button, [role=button], [role=tab], input[type=checkbox], summary, select')].filter((e) => { const b = e.getBoundingClientRect(); if (b.width < 4 || b.height < 4) return false; if (e.disabled) return false; const cx = b.left + b.width / 2, cy = b.top + b.height / 2; if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return false; const top = document.elementFromPoint(cx, cy); return top && (top === e || e.contains(top) || top.contains(e)); });
          const keep = els.filter((e) => !/delete|remove|export|import|print|save a copy|download|install/i.test(e.textContent + ' ' + (e.getAttribute('aria-label') || '')));
          if (!keep.length) return null; const e = keep[Math.floor(q * keep.length)]; const b = e.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2, t: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40) };
        }, rnd());
        if (pick) { trail.push('click ' + pick.t); await page.mouse.click(pick.x, pick.y); }
      } else if (r < 0.7) {
        const ok = await page.evaluate((q) => { const els = [...document.querySelectorAll('input[type=range]')].filter((e) => e.offsetParent && !e.disabled); if (!els.length) return null; const e = els[Math.floor(q[0] * els.length)]; const lo = +e.min, hi = +e.max, st = +e.step || 1; const v = lo + Math.round(q[1] * (hi - lo) / st) * st; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); if (q[2] < 0.6) e.dispatchEvent(new Event('change', { bubbles: true })); return (e.closest('[data-id]') || e).getAttribute('data-id') + '=' + v; }, [rnd(), rnd(), rnd()]);
        if (ok) trail.push('range ' + ok);
      } else if (r < 0.85) {
        const c = await page.evaluate(() => { const e = document.querySelector('canvas'); const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
        const x = c[0] + c[2] * (0.2 + 0.6 * rnd()), y = c[1] + c[3] * (0.2 + 0.6 * rnd());
        const k = rnd();
        if (k < 0.4) { trail.push('drag'); await page.mouse.move(x, y); await page.mouse.down({ button: k < 0.2 ? 'left' : 'right' }); await page.mouse.move(x + 80 * (rnd() - 0.5), y + 80 * (rnd() - 0.5), { steps: 4 }); await page.mouse.up({ button: k < 0.2 ? 'left' : 'right' }); }
        else if (k < 0.7) { trail.push('wheel'); await page.mouse.move(x, y); await page.mouse.wheel(0, 600 * (rnd() - 0.5)); }
        else if (k < 0.85) { trail.push('tap canvas'); await page.mouse.click(x, y); }
        else { trail.push('dblclick canvas'); await page.mouse.dblclick(x, y); }
      } else if (r < 0.93) {
        const keys = ['Escape', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Home', 'End', '+', '-']; const k = keys[Math.floor(rnd() * keys.length)]; trail.push('key ' + k); await page.keyboard.press(k);
      } else {
        const w = 320 + Math.floor(rnd() * 900), h = 420 + Math.floor(rnd() * 600); trail.push(`resize ${w}x${h}`); await page.setViewportSize({ width: w, height: h });
      }
    } catch (e) { trail.push('HARNESS ' + String(e).slice(0, 80)); }
    await page.waitForTimeout(rnd() < 0.3 ? 5 : 60);
    if (logF().length) { console.log('LOG after', trail.slice(-6).join(' > '), '\n ', logF().join('\n  ')); await shot(page, `b14-error-${vp.width}-${n}.png`); log.length = 0; out.push({ vp, n, trail: trail.slice(-8) }); }
  }
  await page.setViewportSize(vp);
  await settle(page, 400).catch(() => console.log('never settled'));
  const st = await page.evaluate(() => { const a = window.__app; const v = a.viewer; return { same: v.three.entries().length === a.model.bodies.length, bodies: a.model.bodies.length, errors: a.model.errors, step: a.stepId, checksFail: a.plan.checks.filter((c) => !c.pass).map((c) => c.id), overflow: document.documentElement.scrollWidth > innerWidth + 1, busy: v.state.busy }; });
  const i1 = await info(page);
  console.log(vp.width, 'actions', n, 'secs', Math.round((Date.now() - t0) / 1000), JSON.stringify(st), 'geom', i0.geometries, '->', i1.geometries, 'tex', i0.textures, '->', i1.textures, 'heap', i0.heap, '->', i1.heap, 'dom', i0.dom, '->', i1.dom);
  await shot(page, `b14-monkey-end-${vp.width}.png`);
  out.push({ vp, n, st, i0, i1, last: trail.slice(-25) });
  await ctx.close();
}
writeFileSync(new URL('./b14-monkey.json', import.meta.url), JSON.stringify(out, null, 1));
await b.close();

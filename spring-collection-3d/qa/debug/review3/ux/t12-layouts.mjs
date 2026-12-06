import { open, settle, shot, tap, drag, two, cam } from './lib.mjs';
const log = (...a) => console.log(...a);
const overlap = (page) => page.evaluate(() => {
  const vis = (el) => { let p = el; while (p) { if (p.hidden) return false; p = p.parentElement; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const R = (sel) => { const e = document.querySelector(sel); if (!e || !vis(e)) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
  const out = { win: [innerWidth, innerHeight], topbar: R('#topbar'), tabbar: R('.tabbar'), sheet: R('.sheet'), stepbar: R('.stepbar'), title: R('.title'), stage: R('#stage') };
  const small = [];
  for (const el of document.querySelectorAll('button, input, select, summary, label.tick, label.sw')) { if (!vis(el)) continue; if (el.tagName === 'INPUT' && el.closest('label')) continue; const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; if (r.width < 43.5 || r.height < 43.5) small.push(`${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 28)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
  out.small = small;
  // clipped texts in bars
  out.clipped = [...document.querySelectorAll('.topbar *, .tabbar *, .sheet-head *, .stepbar *')].filter((e) => vis(e) && e.children.length === 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 30));
  const b = document.querySelector('.sheet-body'); out.body = b && vis(b) ? [b.clientHeight, b.scrollHeight] : null;
  return out;
});
// ---------- landscape phone
{
  const { browser, page, cdp, errs } = await open({ w: 915, h: 412 });
  await settle(page, 800);
  await shot(page, 'L0-landscape');
  log('LANDSCAPE main', JSON.stringify(await overlap(page)));
  for (const p of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) {
    await page.evaluate((p) => window.__app.openPanel(p), p);
    await settle(page, 700);
    await shot(page, 'L1-landscape-' + p);
    log('LANDSCAPE', p, JSON.stringify(await overlap(page)));
  }
  await page.evaluate(() => { window.__app.goStep('4-6'); });
  await settle(page, 2500);
  await shot(page, 'L2-landscape-step-panel');
  log('LANDSCAPE step 4-6 with panel', JSON.stringify(await overlap(page)));
  await page.evaluate(() => { window.__app.closePanel(); });
  await settle(page, 1200);
  await shot(page, 'L3-landscape-step-bar');
  log('LANDSCAPE step 4-6 bar', JSON.stringify(await overlap(page)));
  await page.evaluate(() => { window.__app.goStep(null); window.__app.setSection({ mode: 'length' }); window.__app.setOverlay('dimensions', true); });
  await settle(page, 2500);
  await shot(page, 'L4-landscape-length-dims');
  // gestures
  const c0 = await cam(page);
  await drag(cdp, 300, 250, 420, 250);
  await settle(page, 600);
  log('LANDSCAPE rotate', c0.theta.toFixed(2), '->', (await cam(page)).theta.toFixed(2));
  // info card
  await page.evaluate(() => window.__app.showInfo('springBox'));
  await settle(page, 800);
  await shot(page, 'L5-landscape-info');
  log('LANDSCAPE info', JSON.stringify(await overlap(page)));
  // value dialog
  await page.evaluate(() => window.__app.openPanel('site'));
  await settle(page, 400);
  await page.evaluate(() => document.querySelector('.vrow[data-id="boxFall"] .vrow-value').click());
  await page.waitForTimeout(300);
  await shot(page, 'L6-landscape-value-dialog');
  log('LANDSCAPE dialog', await page.evaluate(() => { const d = document.querySelector('dialog[open]'); const r = d.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), d.scrollHeight, d.clientHeight]; }));
  await page.keyboard.press('Escape');
  // rotate the phone back to portrait with the panel open
  await page.setViewportSize({ width: 412, height: 915 });
  await settle(page, 1200);
  await shot(page, 'L7-back-to-portrait');
  log('back to portrait', JSON.stringify(await overlap(page)), JSON.stringify(await cam(page)).slice(0, 150));
  await page.setViewportSize({ width: 915, height: 412 });
  await settle(page, 1200);
  await page.evaluate(() => window.__app.closePanel());
  await settle(page, 800);
  await shot(page, 'L8-landscape-again');
  log('errs', errs.filter((e) => !/GPU stall/.test(e)));
  await browser.close();
}
// ---------- desktop
{
  const { browser, page, errs } = await open({ w: 1280, h: 800, touch: false });
  await settle(page, 800);
  await shot(page, 'D0-desktop');
  log('DESKTOP main', JSON.stringify(await overlap(page)));
  for (const p of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) {
    await page.evaluate((p) => window.__app.openPanel(p), p);
    await settle(page, 700);
    await shot(page, 'D1-desktop-' + p);
    log('DESKTOP', p, JSON.stringify(await overlap(page)));
  }
  // mouse: drag rotate, wheel zoom, right-drag pan, click pick, dblclick
  await page.evaluate(() => window.__app.closePanel());
  await settle(page, 800);
  const c0 = await cam(page);
  await page.mouse.move(500, 450); await page.mouse.down(); await page.mouse.move(650, 450, { steps: 8 }); await page.mouse.up();
  await settle(page, 600);
  const c1 = await cam(page);
  await page.mouse.move(500, 450); await page.mouse.wheel(0, -400);
  await settle(page, 800);
  const c2 = await cam(page);
  await page.mouse.move(500, 450); await page.mouse.down({ button: 'right' }); await page.mouse.move(600, 500, { steps: 8 }); await page.mouse.up({ button: 'right' });
  await settle(page, 600);
  const c3 = await cam(page);
  log('DESKTOP mouse: rotate theta', c0.theta.toFixed(2), '->', c1.theta.toFixed(2), '| wheel dist', Math.round(c1.distance), '->', Math.round(c2.distance), '| right-drag target', c2.target.map((v) => +v.toFixed(1)), '->', c3.target.map((v) => +v.toFixed(1)));
  await page.mouse.click(520, 470);
  await settle(page, 800);
  log('DESKTOP click ->', await page.evaluate(() => [window.__app.shell.current, document.querySelector('.sheet-title').textContent]));
  await shot(page, 'D2-desktop-info');
  log('DESKTOP info', JSON.stringify(await overlap(page)));
  await page.evaluate(() => { window.__app.goStep('4-6'); });
  await settle(page, 2500);
  await shot(page, 'D3-desktop-step');
  log('DESKTOP step', JSON.stringify(await overlap(page)));
  await page.evaluate(() => { window.__app.openPanel('site'); });
  await settle(page, 500);
  await page.evaluate(() => document.querySelector('.panel-site button[aria-label="Compare sites"]').click());
  await settle(page, 500);
  await shot(page, 'D4-desktop-compare');
  await page.keyboard.press('Escape');
  await page.evaluate(() => [...document.querySelectorAll('.panel-site button')].find((b) => b.textContent === 'Site sheet').click());
  await settle(page, 500);
  await shot(page, 'D5-desktop-site-sheet');
  await page.keyboard.press('Escape');
  log('errs', errs.filter((e) => !/GPU stall/.test(e)));
  await browser.close();
}

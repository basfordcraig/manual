import { open, settle, shot } from './lib.mjs';
const theme = process.argv[2] || 'light';
const { browser, page, errs } = await open({ colorScheme: theme });
const audit = (label) => page.evaluate((label) => {
  const out = { label, small: [], tiny: [], contrast: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false; let p = el; while (p) { if (p.hidden) return false; p = p.parentElement; } return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50);
  // interactive
  for (const el of document.querySelectorAll('button, a[href], input, select, textarea, summary, label.tick, label.sw, [role=button]')) {
    if (!vis(el)) continue;
    if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'file') && el.closest('label')) continue;
    let r = el.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) out.small.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${name(el)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // text
  const parseRGB = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const p = m[1].split(/[, /]+/).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (el) => { let p = el; let acc = null; const stack = []; while (p) { const c = parseRGB(getComputedStyle(p).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 0.99) break; } p = p.parentElement; } let base = { r: 232, g: 235, b: 238 }; if (stack.length && stack[stack.length - 1].a >= 0.99) base = stack.pop(); for (let i = stack.length - 1; i >= 0; i--) { const c = stack[i]; base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }; } return base; };
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode; const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || !vis(el)) continue;
    const cs = getComputedStyle(el); const fs = parseFloat(cs.fontSize);
    const key = el.className + '|' + fs + '|' + cs.color;
    const fg = parseRGB(cs.color); const bg = bgOf(el);
    let ratio = null;
    if (fg) { const f = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) }; const l1 = lum(f), l2 = lum(bg); ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
    if (seen.has(key)) continue; seen.add(key);
    if (fs < 12) out.tiny.push(`${fs}px .${String(el.className).split(' ')[0]} "${t.slice(0, 40)}"`);
    if (ratio !== null && ratio < 4.5) out.contrast.push(`${ratio.toFixed(2)} ${fs}px .${String(el.className).split(' ')[0]} "${t.slice(0, 40)}" fg ${cs.color} bg rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`);
  }
  return out;
}, label);
const show = (o) => { console.log('== ' + o.label); for (const k of ['small', 'tiny', 'contrast']) if (o[k].length) console.log('  ' + k + ':\n    ' + o[k].join('\n    ')); };
await settle(page);
show(await audit('main'));
const scrollAudit = async (label) => {
  // audit at several scroll positions of the sheet body
  const n = await page.evaluate(() => { const b = document.querySelector('.sheet-body'); return Math.ceil(b.scrollHeight / Math.max(1, b.clientHeight)); });
  const agg = { label, small: new Set(), tiny: new Set(), contrast: new Set() };
  for (let i = 0; i < Math.min(n, 40); i++) {
    await page.evaluate((i) => { const b = document.querySelector('.sheet-body'); b.scrollTop = i * b.clientHeight * 0.9; }, i);
    await page.waitForTimeout(60);
    const o = await audit(label);
    for (const k of ['small', 'tiny', 'contrast']) o[k].forEach((x) => agg[k].add(x));
  }
  show({ label, small: [...agg.small], tiny: [...agg.tiny], contrast: [...agg.contrast] });
};
for (const p of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) {
  await page.evaluate((p) => window.__app.openPanel(p), p);
  await page.waitForTimeout(400);
  // open all details
  await page.evaluate(() => document.querySelectorAll('.sheet details').forEach((d) => (d.open = true)));
  await page.waitForTimeout(200);
  await scrollAudit('panel ' + p);
}
// info card
await page.evaluate(() => window.__app.showInfo('collectorPipe'));
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelectorAll('.sheet details').forEach((d) => (d.open = true)));
await scrollAudit('info collectorPipe');
// a step
await page.evaluate(() => { window.__app.closePanel(); window.__app.goStep('4-6'); });
await settle(page, 2500);
show(await audit('step 4-6 no panel'));
await page.evaluate(() => window.__app.openPanel('steps'));
await page.waitForTimeout(400);
await scrollAudit('steps panel at 4-6');
await page.evaluate(() => { window.__app.goStep(null); window.__app.closePanel(); window.__app.setOverlay('dimensions', true); window.__app.setSection({ mode: 'length' }); });
await settle(page, 2500);
show(await audit('length section + dimensions'));
await shot(page, `20-${theme}-length-dims`);
await page.evaluate(() => window.__app.openPanel('sections'));
await page.waitForTimeout(400);
await scrollAudit('sections panel (length on)');
await shot(page, `21-${theme}-sections-panel`);
console.log('errs', errs.filter((e) => !/GPU stall/.test(e)));
await browser.close();

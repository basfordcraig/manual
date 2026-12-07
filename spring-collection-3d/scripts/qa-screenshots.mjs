// QA screenshots: drives the REAL user interface of the built app in a hidden
// Chromium at phone size (412 x 915 CSS px, device scale factor 2) and saves a
// picture of every view, section, build step, panel and switch into qa/.
// It also writes qa/index.md: every picture with one line on what it shows.
//
//   npm run qa                       everything
//   node scripts/qa-screenshots.mjs --only=steps,views     some groups only
//   node scripts/qa-screenshots.mjs --build                build first, even if dist/ is there
//   node scripts/qa-screenshots.mjs --scale=1              smaller pictures (for a quick look)
//
// The run FAILS (exit code 1) on any console error, page error, failed request,
// a control that is not there, or a 3D canvas that did not draw.
// Nothing here changes the app: it only taps, types and looks.

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DIST, QA_DIR, PHONE, DEFAULT_PORT, loadPlaywright, launchChromium, ensureBuild, serveDir, watchPage, newSink, waitReady, settle, sleep } from './qa-lib.mjs';
import { NAMES } from '../src/ui/labels.js'; // the words on the app's buttons (the help card is checked against them)

// ------------------------------------------------------------------ arguments
const argv = process.argv.slice(2);
const arg = (name) => {
  const a = argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`));
  if (!a) return null;
  return a.includes('=') ? a.slice(a.indexOf('=') + 1) : true;
};
const ONLY = arg('only') ? String(arg('only')).split(',') : null;
const SCALE = Number(arg('scale')) || 2;
const PORT = Number(arg('port')) || DEFAULT_PORT;

const GROUPS = [
  ['first', '00', 'The first visit, and what Reset goes back to'],
  ['views', '01', 'View buttons at both zoom levels'],
  ['sections', '02', 'The four cross sections'],
  ['firstcard', '03', 'The first card: Stage 1 and the New York approval check'],
  ['steps', '04', 'Every build step, Stages 2 to 7'],
  ['panels', '05', 'Panels: Layers, Checks, My site, a part card'],
  ['overlays', '06', 'Switches: Dimensions, Water, Runoff, Frost, See-through'],
  ['layertools', '07', 'Peel, Pull apart, scale helpers'],
  ['about', '08', 'About card and dark theme'],
  ['wide', '09', 'Landscape phone and desktop'],
  ['extras', '10', 'Site sheet and Print, compare, typed values, keyboard, no-3D fallback'],
  // 11 is the offline test's own pictures (scripts/qa-offline.mjs)
  ['help', '12', 'The "?" Help button and the "How to use" card'],
];
const wanted = (id) => !ONLY || ONLY.includes(id);

// --------------------------------------------------------------------- record
const sink = newSink();
const shots = []; // { file, group, desc, facts }
const notes = []; // things seen on the way that are not failures of the run itself
const problems = []; // things that fail the run (besides console and page errors)
let where = 'start';
const note = (text) => {
  notes.push({ where, text });
  console.log(`   note: ${text}`);
};
const problem = (text) => {
  problems.push({ where, text });
  console.log(`   PROBLEM: ${text}`);
};

const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// ------------------------------------------------------------------- browser
ensureBuild({ force: arg('build') === true });
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/model-spec.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const { chromium } = await loadPlaywright();
const { browser, args: launchArgs } = await launchChromium(chromium);
const server = await serveDir(DIST, PORT);
console.log(`Serving dist/ at ${server.origin}  (Chromium ${browser.version()}${launchArgs.length ? ', software WebGL' : ''})`);
fs.mkdirSync(QA_DIR, { recursive: true });

// What a very first visit shows is its own picture (the "first" group): the "How to use" card, opened by
// itself this once, over the collection works cut open at the corner, with name tags and a hint. Every
// other picture starts from the plain finished system, as a visitor has it who switched the cut and the
// name tags off and put the hint away: this saved state is put in place before the app loads, and the app
// treats it like any state saved on an earlier visit (so the "How to use" card does not open by itself).
const PLAIN_START = { v: 1, ui: { section: { mode: 'none' }, nameTags: false, hint: false } };

/** A fresh browser profile with one page on the app. first: true = nothing remembered at all (a first visit). */
async function openApp({ viewport = PHONE, touch = true, scale = SCALE, dark = false, first = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: touch, hasTouch: touch, colorScheme: dark ? 'dark' : 'light' });
  if (!first) {
    await context.addInitScript((state) => {
      try {
        const KEY = 'spring-collection-3d:v1';
        if (!window.localStorage.getItem(KEY)) window.localStorage.setItem(KEY, JSON.stringify(state));
      } catch (e) {
        /* storage blocked: the app then starts as on a first visit */
      }
    }, PLAIN_START);
  }
  const page = await context.newPage();
  watchPage(page, sink, { tag: () => where });
  await page.goto(`${server.origin}/`);
  await waitReady(page);
  await settle(page);
  const ui = {
    page,
    context,
    touch,
    tap: async (target) => {
      const loc = typeof target === 'string' ? page.locator(target) : target;
      const n = await loc.count();
      if (n !== 1) throw new Error(`Expected one control for ${typeof target === 'string' ? target : loc}, found ${n}`);
      if (touch) await loc.tap();
      else await loc.click();
    },
    close: () => context.close(),
  };
  return ui;
}

// --------------------------------------------------------------- what is on screen
/** Facts about the picture, read from the page: labels shown, overlaps, the step, the section. */
async function facts(page) {
  return page.evaluate(() => {
    const app = window.__app;
    const v = window.__viewer;
    const vis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
    };
    const boxes = [];
    for (const el of document.querySelectorAll('.scv-label')) {
      if (el.style.display === 'none' || el.style.visibility === 'hidden') continue;
      const box = el.querySelector('.scv-box');
      if (!box) continue;
      const r = box.getBoundingClientRect();
      if (!r.width) continue;
      const kind = (/scv-(dim|marker|name|frost)/.exec(el.className) || [])[1] || 'other';
      boxes.push({ kind, text: box.textContent.trim().replace(/\s+/g, ' '), l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
    const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i], boxes[j])) overlaps.push(`"${boxes[i].text}" over "${boxes[j].text}"`);
    // labels under the bars or the sheet, or cut by the screen edge
    const covers = [];
    const rectOf = (sel) => {
      const el = document.querySelector(sel);
      if (!vis(el)) return null;
      const r = el.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    };
    const bars = { 'the tab bar': rectOf('.tabbar'), 'the panel': rectOf('.sheet'), 'the step bar': rectOf('.stepbar') };
    for (const el of document.querySelectorAll('.topbar .tb-row > *, .topbar .banner')) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      bars[`the top bar (${(el.className || '').split(' ')[0]})`] = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    }
    const hidden = [];
    const W = window.innerWidth;
    const H = window.innerHeight;
    for (const b of boxes) {
      for (const [name, r] of Object.entries(bars)) if (r && hit(b, r)) hidden.push(`"${b.text}" under ${name}`);
      if (b.l < -1 || b.t < -1 || b.r > W + 1 || b.b > H + 1) hidden.push(`"${b.text}" cut by the screen edge`);
    }
    const count = (k) => boxes.filter((b) => b.kind === k).length;
    const s = (v && v.state) || {};
    return {
      step: app.stepId || null,
      demo: app.demo,
      panel: app.shell.current,
      section: s.section && s.section.mode,
      zoom: s.zoomLevel,
      preset: s.preset,
      dir: s.dir,
      userMoved: s.userMoved,
      theme: s.theme,
      labels: boxes.length,
      dimsShown: count('dim'),
      dimsInModel: (app.model && app.model.dims && app.model.dims.length) || 0,
      dimsOn: !!(s.overlays && s.overlays.dimensions),
      names: boxes.filter((b) => b.kind === 'name').map((b) => b.text),
      overlaps,
      hidden,
      failing: app.plan ? app.plan.checks.filter((c) => !c.pass).map((c) => c.id) : [],
      triangles: v && v.stats ? v.stats.triangles : 0,
    };
  });
}

let currentGroup = null;
let ordinal = 0;
/** Wait for the picture, then save it. name: short words; desc: one line for qa/index.md. */
async function shot(ui, name, desc, { pause = 180 } = {}) {
  const { page } = ui;
  const file = `${currentGroup[1]}-${String(++ordinal).padStart(2, '0')}-${slug(name)}.png`;
  where = file;
  const state = await settle(page);
  if (!state.webgl) problem('The 3D view did not start (no WebGL): the picture shows the stand-in message.');
  await sleep(pause); // short CSS transitions (the sheet height, a toast fading in)
  await page.screenshot({ path: path.join(QA_DIR, file) });
  const f = await facts(page);
  if (f.overlaps.length) note(`${file}: labels overlap: ${f.overlaps.slice(0, 4).join('; ')}${f.overlaps.length > 4 ? ` (+${f.overlaps.length - 4} more)` : ''}`);
  if (f.hidden.length) note(`${file}: ${f.hidden.slice(0, 4).join('; ')}${f.hidden.length > 4 ? ` (+${f.hidden.length - 4} more)` : ''}`);
  shots.push({ file, group: currentGroup[0], desc, facts: f });
  console.log(`  ${file}`);
  return f;
}

// --------------------------------------------------------------- UI helpers
/** Is the "How to use" card open? */
const helpOpen = (ui) => ui.page.evaluate(() => !!document.querySelector('dialog.dlg-help[open]'));
/** A first visit opens the "How to use" card by itself: check that, and put it away with its "Got it" button. */
async function gotIt(ui, what) {
  if (!(await helpOpen(ui))) {
    problem(`${what}: the "How to use" card did not open by itself.`);
    return;
  }
  await ui.tap('.dlg-help .help-ok');
  await sleep(200);
  if (await helpOpen(ui)) problem(`${what}: the "How to use" card is still open after "Got it".`);
}
const tabSel = (id) => `.tab[data-tab="${id}"]`;
async function openTab(ui, id) {
  const cur = await ui.page.evaluate(() => window.__app.shell.current);
  if (cur !== id) await ui.tap(tabSel(id));
  await ui.page.waitForSelector(`.sheet[data-panel="${id}"]:not([hidden])`, { timeout: 5000 });
}
async function closePanel(ui) {
  const open = await ui.page.evaluate(() => window.__app.shell.current);
  if (open) await ui.tap('.sheet-close');
  // on a wide screen, closing a part card goes back to the tab it came from: close that too
  const still = await ui.page.evaluate(() => window.__app.shell.current);
  if (still) await ui.tap('.sheet-close');
}
const zoomBtn = (ui, label) => ui.page.locator('.seg-zoom .seg-btn', { hasText: label });
const viewBtn = (ui, label) => ui.page.locator('.seg-views .seg-btn', { hasText: new RegExp(`^${label}$`) });
const pill = (ui, id) => ui.page.locator(`.pill-${id}`);
const modeBtn = (ui, label) => ui.page.locator('.mode-btn', { has: ui.page.locator('.mode-label', { hasText: new RegExp(`^${label}$`) }) });

/** Drag the sheet's top edge up as far as it goes (a real pointer drag on the handle). */
async function sheetTall(ui) {
  const { page } = ui;
  const head = await page.locator('.sheet-head').boundingBox();
  const top = await page.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().bottom);
  const x = head.x + head.width / 2;
  const y = head.y + 9;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x, y + ((top - 20 - y) * i) / 8);
  await page.mouse.up();
  await sleep(250);
}
/** Drag the open panel back to its usual height (about 40% of the screen). Slow at the end, so it is not read as a flick to close. */
async function sheetNormal(ui) {
  const { page } = ui;
  const head = await page.locator('.sheet-head').boundingBox();
  const now = await page.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().height);
  const want = Math.round(page.viewportSize().height * 0.4);
  const dy = now - want;
  if (Math.abs(dy) < 8) return;
  const x = head.x + head.width / 2;
  const y = head.y + 9;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x, y + (dy * i) / 8);
    await sleep(40);
  }
  await sleep(80);
  await page.mouse.move(x, y + dy + 1);
  await page.mouse.up();
  await sleep(250);
}
/** Scroll the open panel one screenful. -> false when it was already at the end. */
async function scrollPanel(ui) {
  return ui.page.evaluate(() => {
    const el = document.querySelector('.sheet-body');
    const before = el.scrollTop;
    el.scrollTop = before + Math.round(el.clientHeight * 0.88);
    return el.scrollTop > before + 2;
  });
}
/** Pictures of the whole open panel: as it opens, then dragged tall and scrolled to its end. */
async function panelPages(ui, name, desc, { maxPages = 6 } = {}) {
  await shot(ui, `${name}`, `${desc} As it opens: the model stays visible above it.`);
  await sheetTall(ui);
  await shot(ui, `${name}-tall-1`, `${desc} Panel dragged tall, top of the list.`);
  let n = 1;
  while (n < maxPages && (await scrollPanel(ui))) {
    n += 1;
    await shot(ui, `${name}-tall-${n}`, `${desc} Panel dragged tall, scrolled down (page ${n}).`);
  }
  if (await scrollPanel(ui)) note(`${name}: the panel is longer than ${maxPages} pages; the rest is not pictured.`);
}

/** Find a spot on the model where a tap picks one of the wanted parts (first match wins). */
async function findPart(ui, wantedIds, range = {}) {
  return ui.page.evaluate(({ ids, range }) => {
    const v = window.__viewer;
    const top = document.querySelector('.topbar').getBoundingClientRect().bottom + 6;
    const tab = document.querySelector('.tabbar').getBoundingClientRect();
    const sheet = document.querySelector('.sheet');
    let bottom = tab.top - 6;
    let right = window.innerWidth - 4;
    const yFrom = Math.max(top, range.minY || 0);
    if (sheet && !sheet.hidden) {
      const r = sheet.getBoundingClientRect();
      if (r.left > 40) right = r.left - 6;
      else bottom = r.top - 6;
    }
    const covered = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return !el || !el.closest('.scv-root') || !!el.closest('.scv-box');
    };
    const by = new Map();
    if (range.maxY) bottom = Math.min(bottom, range.maxY);
    for (let y = yFrom; y < bottom; y += 6) {
      for (let x = 4; x < right; x += 6) {
        if (covered(x, y)) continue;
        const h = v.pickAt(x, y);
        if (h && h.partId) {
          if (!by.has(h.partId)) by.set(h.partId, []);
          by.get(h.partId).push([x, y]);
        }
      }
    }
    const seen = Object.fromEntries([...by].map(([k, pts]) => [k, pts.length]));
    for (const id of ids) {
      const pts = by.get(id);
      if (!pts || !pts.length) continue;
      // the sample with the most same-part neighbours: well inside the part, not on its edge
      const key = new Set(pts.map((p) => p.join(',')));
      let best = pts[0];
      let bestN = -1;
      for (const p of pts) {
        let n = 0;
        for (let dx = -12; dx <= 12; dx += 6) for (let dy = -12; dy <= 12; dy += 6) if (key.has(`${p[0] + dx},${p[1] + dy}`)) n += 1;
        if (n > bestN) {
          bestN = n;
          best = p;
        }
      }
      return { id, x: best[0], y: best[1], samples: pts.length, seen };
    }
    return { id: null, seen };
  }, { ids: wantedIds, range });
}
async function tapModel(ui, x, y) {
  if (ui.touch) await ui.page.touchscreen.tap(x, y);
  else await ui.page.mouse.click(x, y);
}
/** Turn the model by hand: a pointer drag across the canvas. */
async function dragModel(ui, dx, dy) {
  const { page } = ui;
  const vp = page.viewportSize();
  const x = vp.width * 0.45;
  const y = vp.height * 0.55;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10);
  await page.mouse.up();
}
/** My site keeps its values in folded groups: open the group a value is in (a tap on its heading), if it is closed. */
async function showValue(ui, id) {
  const row = `.vrow[data-id="${id}"]`;
  if ((await ui.page.locator(row).count()) !== 1) throw new Error(`Expected one My site row for ${id}`);
  const closed = await ui.page.evaluate((sel) => {
    const d = document.querySelector(sel).closest('details');
    return !!d && !d.open;
  }, row);
  if (closed) {
    const sum = ui.page.locator(`details:has(> .vrows ${row}) > summary`);
    await sum.scrollIntoViewIfNeeded();
    await ui.tap(sum);
    await sleep(150);
  }
  await ui.page.locator(row).scrollIntoViewIfNeeded();
}
async function setRange(ui, selector, value) {
  // a range input takes fill(): the browser sets the value and fires input and change, as a drag does
  const loc = ui.page.locator(selector);
  if ((await loc.count()) !== 1) throw new Error(`Expected one slider for ${selector}`);
  await loc.scrollIntoViewIfNeeded();
  await loc.fill(String(value));
}

// ------------------------------------------------------------------- groups
const groupFns = {
  // 00 ------------------------------------------------------- first visit
  async first() {
    let ui = await openApp({ first: true });
    // a true first visit: the "How to use" card opens by itself, this once, over the first view
    if (!(await helpOpen(ui))) problem('First visit: the "How to use" card did not open by itself.');
    else if ((await ui.page.evaluate(() => document.querySelector('dialog.dlg-help').dataset.intro)) !== 'yes') problem('First visit: the "How to use" card is open, but not as the first-visit card.');
    let f = await shot(ui, 'first-visit-how-to-use-card', 'A very first visit, nothing remembered: the "How to use" card opens by itself, once, over the first view. "Moving around" is open; the other headings are folded. "Got it" (or the X, Back, Escape) closes it.');
    if (f.section !== 'corner') problem(`First visit, under the "How to use" card: the section is "${f.section}", not the corner cutaway.`);
    await gotIt(ui, 'First visit');
    f = await shot(ui, 'first-visit', 'The same first visit after "Got it": the collection works, cut open at the corner, close on the bed, with name tags on the main parts and a one-line hint that says where the help is.');
    const want = ['Soil cover', 'Clay cap', 'Membrane', 'Gravel bed', 'Collector pipe', 'Cutoff wall (dam)', 'Tight layer'];
    const tagsNow = () => ui.page.evaluate(() => [...document.querySelectorAll('.scv-label')].filter((el) => el.style.display !== 'none' && el.style.visibility !== 'hidden').map((el) => el.textContent.trim().replace(/\s+/g, ' ')));
    const tags = await tagsNow();
    const missing = want.filter((w) => !tags.some((t) => t.includes(w)));
    if (f.section !== 'corner') problem(`First visit: the section is "${f.section}", not the corner cutaway.`);
    if (missing.length) problem(`First visit: no name tag on screen for ${missing.join(', ')}.`);
    if (!(await ui.page.locator('.hint').isVisible())) problem('First visit: the one-line hint is not shown.');
    else {
      const hintText = (await ui.page.locator('.hint').textContent()).trim().replace(/\s+/g, ' ');
      if (!hintText.includes(spec.help.hint)) problem(`First visit: the hint reads "${hintText}", not "${spec.help.hint}".`);
    }
    // the hint goes away with its X, for good
    await ui.tap('.hint .hint-x');
    await sleep(200);
    if (await ui.page.locator('.hint').isVisible().catch(() => false)) problem('The hint is still shown after its X was tapped.');
    // turned by hand, a part switched to, then Reset
    await dragModel(ui, 140, -50);
    await ui.tap(zoomBtn(ui, 'Whole site'));
    await settle(ui.page);
    await shot(ui, 'first-visit-moved-away', 'The same visit after the hint was put away, the model turned by hand and "Whole site" chosen (before Reset).');
    await ui.tap(viewBtn(ui, 'Reset'));
    f = await shot(ui, 'reset-goes-back-to-the-first-view', 'After the Reset button: back to the first view (collection works, corner cutaway, name tags). The hint stays away.');
    if (f.section !== 'corner' || f.zoom !== 'works') problem(`Reset: section=${f.section}, zoom=${f.zoom}; expected the corner cutaway at the "Collection works" zoom.`);
    if (await helpOpen(ui)) problem('Reset opened the "How to use" card again.');
    // a tap on a name tag opens that part's card
    await openTab(ui, 'steps');
    await shot(ui, 'first-view-with-a-panel-open', 'The first view with a panel open (Steps): the name tags that still fit above the panel.');
    // the second visit: the app is opened again in the same browser, and the card stays away
    await ui.page.reload();
    await waitReady(ui.page);
    await settle(ui.page);
    if (await helpOpen(ui)) problem('Second visit: the "How to use" card opened by itself again.');
    await ui.close();
    // the first visit in the dark theme, on a phone on its side, and on a desktop (each after "Got it")
    ui = await openApp({ first: true, dark: true });
    await gotIt(ui, 'First visit, dark');
    await shot(ui, 'first-visit-dark', 'A first visit with the phone set to dark, after "Got it" on the "How to use" card.');
    await ui.close();
    ui = await openApp({ first: true, viewport: { width: PHONE.height, height: PHONE.width } });
    await gotIt(ui, 'First visit, phone on its side');
    await shot(ui, 'first-visit-landscape', 'A first visit with the phone on its side (915 x 412), after "Got it" on the "How to use" card.');
    await ui.close();
    ui = await openApp({ first: true, viewport: { width: 1280, height: 800 }, touch: false, scale: 1 });
    await gotIt(ui, 'First visit, desktop');
    await shot(ui, 'first-visit-desktop', 'A first visit on a desktop (1280 x 800), after "Got it" on the "How to use" card.');
    await ui.close();
  },

  // 01 ------------------------------------------------------------- views
  async views() {
    const ui = await openApp();
    const VIEWS = [
      ['3D', '3d', '3D view'],
      ['Top', 'top', 'Top view, straight down'],
      ['Side', 'side', 'Side view'],
      ['Front', 'front', 'Front view, looking uphill'],
    ];
    for (const [zoomLabel, zoomId] of [
      ['Collection works', 'works'],
      ['Whole site', 'site'],
    ]) {
      await ui.tap(zoomBtn(ui, zoomLabel));
      await settle(ui.page);
      for (const [label, id, words] of VIEWS) {
        await ui.tap(viewBtn(ui, label));
        const f = await shot(ui, `view-${zoomId}-${id}`, `${words} at the "${zoomLabel}" zoom. Finished system, no cut, nothing switched on.`);
        if (f.dir !== id || f.zoom !== zoomId) problem(`View button "${label}" at "${zoomLabel}": the viewer reports dir=${f.dir}, zoom=${f.zoom}.`);
        if (f.section !== 'none') problem(`View button "${label}" at "${zoomLabel}": a cut is on (${f.section}); these pictures are meant to have none.`);
      }
      // turned by hand, then back to the named view with its own button (Reset has its own pictures in group 00:
      // it goes back to the first view, with the corner cutaway)
      await dragModel(ui, 130, -60);
      await settle(ui.page);
      const moved = await ui.page.evaluate(() => window.__viewer.state.userMoved);
      if (!moved) note(`A pointer drag on the model at "${zoomLabel}" did not register as a hand move.`);
      await shot(ui, `view-${zoomId}-turned-by-hand`, `The model turned by hand (a drag) at the "${zoomLabel}" zoom.`);
      await ui.tap(viewBtn(ui, '3D'));
      const f = await shot(ui, `view-${zoomId}-3d-again`, `After the "3D" button, pressed at the "${zoomLabel}" zoom with the model turned by hand: back on the named view.`);
      if (f.userMoved) problem('The "3D" button did not put the camera back on a named view.');
      if (f.zoom !== zoomId) note(`"3D" pressed at "${zoomLabel}" left the zoom at "${f.zoom}".`);
    }
    await ui.close();
  },

  // 02 ---------------------------------------------------------- sections
  async sections() {
    const ui = await openApp();
    await openTab(ui, 'sections');
    await shot(ui, 'sections-panel', 'The Sections panel as it opens: the five choices, no cut yet.');
    const CUTS = [
      ['Lengthwise', 'length', 'Lengthwise cut down the centre line (uphill to downhill)'],
      ['Crosswise', 'cross', 'Crosswise cut across the bed, at the slider’s starting place'],
      ['Level', 'level', 'Level cut at the height the panel opens with'],
      ['Corner cutaway', 'corner', 'Corner cutaway: one quarter of the model removed'],
    ];
    for (const [label, id, words] of CUTS) {
      await openTab(ui, 'sections');
      await ui.tap(modeBtn(ui, label));
      if (id === 'level') {
        await ui.tap(ui.page.locator('.panel-sections .btn', { hasText: 'Pipe level' }));
      }
      const what = id === 'level' ? 'Level cut at pipe level (the "Pipe level" button): a plan view through the collector pipe' : words;
      const f = await shot(ui, `section-${id}-panel-open`, `${what}. Sections panel open.`);
      if (f.section !== id) problem(`Section button "${label}": the viewer reports section=${f.section}.`);
      await closePanel(ui);
      await shot(ui, `section-${id}`, `${what}. Panel closed, cut faces filled and hatched.`);
    }
    // the key to the cut faces
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await sheetTall(ui);
    await ui.page.evaluate(() => {
      const el = document.querySelector('.sheet-body');
      el.scrollTop = el.scrollHeight;
    });
    await shot(ui, 'section-key', 'The key to the cut faces: each material’s colour and hatch pattern with its name (Sections panel dragged tall, scrolled to the end).');
    await closePanel(ui);
    // the crosswise slider, from the eye to past the wall
    const r = await ui.page.evaluate(() => ({ ranges: window.__viewer.sectionRanges, zW: window.__app.model.layout.zW }));
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Crosswise'));
    for (const [name, z, words] of [
      ['at-the-eye', 0, 'at the eye'],
      ['at-the-wall', Math.round(r.zW * 4) / 4, 'at the point of the wall'],
      ['past-the-wall', r.ranges.crossZ[1], 'at the downhill end of the slider (past the wall)'],
    ]) {
      await openTab(ui, 'sections');
      await setRange(ui, 'input[aria-label="Crosswise cut position"]', z);
      const label = await ui.page.locator('.panel-sections .slider-block').first().locator('.slider-out').textContent();
      await closePanel(ui);
      await shot(ui, `section-cross-${name}`, `Crosswise cut moved with the slider: ${words}. The panel reads "${label}".`);
    }
    // the level slider, one more height
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Level'));
    await setRange(ui, 'input[aria-label="Level cut height"]', 0);
    const lv = await ui.page.locator('.panel-sections .slider-block').nth(1).locator('.slider-out').textContent();
    await closePanel(ui);
    await shot(ui, 'section-level-at-the-flat-spot', `Level cut moved with the slider. The panel reads "${lv}".`);
    // a cut while the model is turned by hand
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await closePanel(ui);
    await dragModel(ui, -150, 40);
    await shot(ui, 'section-length-turned-by-hand', 'Lengthwise cut with the model turned by hand: the cut face seen from another side.');
    await openTab(ui, 'sections');
    await ui.tap(ui.page.locator('.panel-sections .btn', { hasText: 'Face the cut' }));
    await closePanel(ui);
    const ff = await shot(ui, 'section-length-face-the-cut', 'After "Face the cut" in the Sections panel: the camera is back square-on to the cut face.');
    if (ff.userMoved) problem('"Face the cut" did not put the camera back on the framing of the cut.');
    await ui.close();
  },

  // 03 --------------------------------------------------------- first card
  async firstcard() {
    const ui = await openApp();
    await openTab(ui, 'steps');
    await shot(ui, 'steps-panel-start', 'The Steps panel before the build is started: "Finished system", the Start button and the step list.');
    await ui.tap('.panel-steps .btn-block');
    const f = await shot(ui, 'first-card', 'The first card, before any digging: Stage 1 (Prepare) and the New York approval check. Panel as it opens.');
    if (f.step !== spec.steps[0].id) problem(`"Start" opened step ${f.step}, not ${spec.steps[0].id}.`);
    await sheetTall(ui);
    await shot(ui, 'first-card-tall-1', 'The first card with the panel dragged tall: the New York rule check.');
    let n = 1;
    while (n < 5 && (await scrollPanel(ui))) {
      n += 1;
      await shot(ui, `first-card-tall-${n}`, `The first card, scrolled down (page ${n}).`);
    }
    await ui.close();
  },

  // 04 -------------------------------------------------------------- steps
  async steps() {
    const ui = await openApp();
    const steps = spec.steps;
    await openTab(ui, 'steps');
    await ui.tap('.panel-steps .btn-block');
    let lastStage = null;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (i > 0) await ui.tap('.sheet-fixed .step-nav .btn-primary');
      await ui.page.waitForFunction((id) => window.__app.stepId === id, s.id, { timeout: 8000 }).catch(() => {});
      const want = [s.view && s.view.dir, s.view && s.view.section, Object.keys(s.overlays || {}).filter((k) => s.overlays[k])].flat().filter(Boolean).join(', ');
      const f = await shot(ui, `step-${s.id}-${s.name}`, `Step ${s.id}: Stage ${s.stage} (${s.stageName}), "${s.name}". Steps panel open with the step text. The step asks for: ${want || 'nothing extra'}.`);
      if (f.step !== s.id) problem(`"Next" should have reached step ${s.id}; the app is on ${f.step}.`);
      if (f.dimsOn && f.dimsShown === 0) note(`step ${s.id}: Dimensions is on and no dimension label is on screen (${f.dimsInModel} in the model at this step).`);
      if (s.stage !== lastStage && i > 0) {
        // the first step of each stage also with the panel closed: the step bar and the whole model
        await closePanel(ui);
        await shot(ui, `step-${s.id}-${s.name}-panel-closed`, `Step ${s.id} again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen.`);
        await openTab(ui, 'steps');
      }
      lastStage = s.stage;
    }
    // the step list, then past the last step
    await ui.tap(ui.page.locator('.sheet-fixed .step-nav .btn', { hasText: 'Step list' }));
    await shot(ui, 'step-list', 'The step list, opened from the last step (the current step is marked).');
    await ui.tap(ui.page.locator('.sheet-fixed .step-nav .btn', { hasText: 'Step list' }));
    await ui.tap('.sheet-fixed .step-nav .btn-primary');
    const f = await shot(ui, 'after-the-last-step', 'After "Next" on the last step: back to the finished system.');
    if (f.step) problem(`After the last step the app is still on step ${f.step}.`);
    // Back works
    await ui.tap('.panel-steps .btn-block');
    await ui.tap('.sheet-fixed .step-nav .btn-primary');
    await ui.tap('.sheet-fixed .step-nav .btn-primary');
    await settle(ui.page);
    await ui.tap(ui.page.locator('.sheet-fixed .step-nav .btn', { hasText: 'Back' }));
    await settle(ui.page);
    const back = await ui.page.evaluate(() => window.__app.stepId);
    if (back !== steps[1].id) problem(`"Back" from ${steps[2].id} went to ${back}, not ${steps[1].id}.`);
    await ui.close();
  },

  // 05 ------------------------------------------------------------- panels
  async panels() {
    // Layers
    let ui = await openApp();
    await openTab(ui, 'layers');
    await panelPages(ui, 'layers-panel', 'The Layers panel: Peel, Pull apart, see-through soil, scale helpers and a switch for every part.');
    const rows = await ui.page.locator('.layer-row').count();
    if (rows < 25) problem(`The Layers panel lists ${rows} parts; the brief asks for all 25.`);
    await ui.close();

    // Checks, all passing
    ui = await openApp();
    await openTab(ui, 'checks');
    const counts = await ui.page.evaluate(() => ({ pass: document.querySelectorAll('.check.is-pass').length, fail: document.querySelectorAll('.check.is-fail').length, verdict: (document.querySelector('.verdict') || {}).textContent }));
    if (counts.pass !== 15 || counts.fail !== 0) problem(`Checks at the defaults: ${counts.pass} pass, ${counts.fail} fail ("${counts.verdict}"). Expected all 15 to pass.`);
    await panelPages(ui, 'checks-panel-all-pass', `The Checks panel at the default values: "${counts.verdict}".`, { maxPages: 6 });
    await ui.close();

    // My site
    ui = await openApp();
    await openTab(ui, 'site');
    await panelPages(ui, 'my-site-panel', 'The My site panel at the defaults.', { maxPages: 9 });
    await ui.close();

    // A failed check, made with the real slider controls, then tapped
    ui = await openApp();
    await openTab(ui, 'site');
    await showValue(ui, 'boxHeight');
    const minus = ui.page.locator('.vrow[data-id="boxHeight"] .nudge').first();
    const valueText = () => ui.page.locator('.vrow[data-id="boxHeight"] .vrow-value-text').textContent();
    let guard = 0;
    while (!(await minus.isDisabled()) && guard++ < 20) {
      await minus.scrollIntoViewIfNeeded();
      await ui.tap(minus);
      await sleep(120);
    }
    const boxHeight = await valueText();
    await settle(ui.page);
    await ui.page.locator('.vrow[data-id="boxHeight"]').scrollIntoViewIfNeeded();
    const f1 = await shot(ui, 'my-site-box-height-lowered', `My site after the Box height value was stepped down to ${boxHeight} with its minus button (a new saved site is made; the defaults stay).`);
    if (!f1.failing.length) note(`Box height at ${boxHeight} fails no check, so the "failed check" pictures show none failing.`);
    await openTab(ui, 'checks');
    await shot(ui, 'checks-panel-with-a-failure', `The Checks panel with Box height at ${boxHeight}: failing check(s) ${f1.failing.join(', ') || 'none'}.`);
    const failHead = ui.page.locator('.check.is-fail .check-head').first();
    if (await failHead.count()) {
      await failHead.scrollIntoViewIfNeeded();
      await ui.tap(failHead);
      const f2 = await shot(ui, 'checks-failed-check-tapped', 'A failed check tapped: it opens, and the parts involved are highlighted and centred in the model above.');
      const hl = await ui.page.evaluate(() => window.__viewer.state.highlight);
      if (!hl.length) problem('Tapping a failed check highlighted no part.');
      else note(`Failed check tapped: highlighted parts ${hl.join(', ')}; name tags on screen: ${f2.names.join(', ') || 'none'}.`);
      await sheetTall(ui);
      await ui.page.locator('.check.is-fail').first().scrollIntoViewIfNeeded();
      await shot(ui, 'checks-failed-check-tapped-tall', 'The same failed check with the panel dragged tall: its sentence, the manual quote and the part chips.');
      await closePanel(ui);
      await shot(ui, 'checks-failed-check-model', 'The model after the failed check was tapped, panel closed: the highlighted parts.');
    } else problem('No failed check to tap.');
    await ui.close();

    // The two mistakes shown on purpose
    ui = await openApp();
    for (const [label, id, check] of [
      ['A ditch aimed at the spring', 'ditch-aimed-at-the-spring', 14],
      ['A blocked pipe that dams the spring', 'blocked-pipe', 6],
    ]) {
      await openTab(ui, 'checks');
      const sw = ui.page.locator('.panel-checks label.sw', { hasText: label });
      await sw.scrollIntoViewIfNeeded();
      await ui.tap(sw);
      await settle(ui.page);
      const failing = await ui.page.evaluate(() => window.__app.plan.checks.filter((c) => !c.pass).map((c) => c.id));
      if (!failing.includes(check)) problem(`Mistake "${label}" is on and check ${check} still passes (failing: ${failing.join(', ') || 'none'}).`);
      await closePanel(ui);
      await shot(ui, `mistake-${id}`, `"Right and wrong": ${label.toLowerCase()}, switched on in the Checks panel. Failing check(s): ${failing.join(', ')}. Panel closed.`);
      await openTab(ui, 'checks');
      await ui.page.evaluate(() => (document.querySelector('.sheet-body').scrollTop = 0));
      await shot(ui, `mistake-${id}-checks`, `The Checks panel while that mistake is shown.`);
      await ui.tap(ui.page.locator('.banner-demo .btn', { hasText: 'Show it right' }));
      await settle(ui.page);
    }
    await closePanel(ui);
    const fAfter = await shot(ui, 'mistakes-off-again', 'After "Show it right": back to the finished system.');
    if (fAfter.demo !== 'none' || fAfter.failing.length) problem(`After "Show it right": demo=${fAfter.demo}, failing=${fAfter.failing.join(',')}.`);
    await ui.close();

    // A part card, opened by tapping the part in the model
    ui = await openApp();
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await closePanel(ui);
    await settle(ui.page);
    let spot = await findPart(ui, ['cutoffWall', 'gravelBed', 'clayCap', 'springBox', 'soilCover']);
    if (!spot.id) problem(`No part of the model answers a tap in the lengthwise cut (pick test saw: ${JSON.stringify(spot.seen)}).`);
    else {
      if (spot.id !== 'cutoffWall') note(`The cutoff wall could not be picked in the lengthwise cut at the opening view (pick test saw ${JSON.stringify(spot.seen)}); tapped ${spot.id} instead.`);
      await tapModel(ui, spot.x, spot.y);
      const opened = await ui.page
        .waitForSelector('.sheet[data-panel="info"]:not([hidden])', { timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      if (!opened) problem(`A tap on ${spot.id} at (${spot.x}, ${spot.y}) did not open its card.`);
      else {
        const title = await ui.page.locator('.sheet-title').textContent();
        const partName = spec.parts.find((p) => p.id === spot.id).name;
        if (title !== partName) problem(`Tapped ${spot.id} ("${partName}"); the card that opened is "${title}".`);
        await shot(ui, `part-card-${spot.id}`, `A part card, opened by tapping the part on the cut face: "${title}". The part is highlighted in the model.`);
        await sheetTall(ui);
        await shot(ui, `part-card-${spot.id}-tall-1`, `The "${title}" card with the panel dragged tall: what it does, size, sizes in the model now, status.`);
        let n = 1;
        while (n < 4 && (await scrollPanel(ui))) {
          n += 1;
          await shot(ui, `part-card-${spot.id}-tall-${n}`, `The "${title}" card scrolled down (page ${n}): material note and where it is in the manual.`);
        }
        await closePanel(ui);
      }
    }
    // Double tap centres on a part. The first tap of the two opens the part's card, and on a phone the card
    // covers the lower half of the screen. So two cases: a spot the card leaves clear, and a spot under it.
    // A fresh page, so the panel opens at its usual height (the one above was dragged tall).
    await ui.close();
    ui = await openApp();
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    const cardTop = await ui.page.evaluate(() => Math.round(document.querySelector('.sheet').getBoundingClientRect().top));
    await closePanel(ui);
    await settle(ui.page);
    const anyPart = ['springBox', 'lid', 'gravelBed', 'cutoffWall', 'clayCap', 'backfill', 'soilCover', 'ditch', 'nativeSoil', 'tightLayer'];
    const camTarget = () => ui.page.evaluate(() => JSON.stringify(window.__viewer.getCamera().target.map((n) => Math.round(n * 100) / 100)));
    const doubleTap = async (spot) => {
      const before = await camTarget();
      await tapModel(ui, spot.x, spot.y);
      await sleep(120);
      await tapModel(ui, spot.x, spot.y);
      await settle(ui.page, { min: 900 });
      return before !== (await camTarget());
    };
    const nameOf = (id) => spec.parts.find((p) => p.id === id).name;
    const high = await findPart(ui, anyPart, { maxY: cardTop - 16 });
    if (!high.id) note(`Double tap: no part could be picked above the line where a card opens (y < ${cardTop - 16}).`);
    else {
      const moved = await doubleTap(high);
      if (!moved) problem(`A double tap on "${nameOf(high.id)}" at (${high.x}, ${high.y}), clear of the card, did not move the camera.`);
      await shot(ui, `double-tap-${high.id}`, `After a double tap on "${nameOf(high.id)}" in the upper half of the screen: the camera centres on the spot${moved ? '' : ' (the camera did NOT move)'}, and the part's card is open.`);
      await closePanel(ui);
      // back to the framing of the cut (Reset would go to the first view, with the corner cutaway)
      await openTab(ui, 'sections');
      await ui.tap(ui.page.locator('.panel-sections .btn', { hasText: 'Face the cut' }));
      await closePanel(ui);
      await settle(ui.page);
    }
    const low = await findPart(ui, ['gravelBed', 'cutoffWall', 'clayCap', 'backfill', 'tightLayer', 'nativeSoil'], { minY: cardTop + 20 });
    if (low.id) {
      const moved = await doubleTap(low);
      const onTop = await ui.page.evaluate(([x, y]) => !!(document.elementFromPoint(x, y) || document.body).closest('.sheet'), [low.x, low.y]);
      note(`Double tap on "${nameOf(low.id)}" low on the phone screen at (${low.x}, ${low.y}), 120 ms between the taps: the camera ${moved ? 'moved' : 'did NOT move'}. The card opened by the first tap ${onTop ? 'covers that spot, so the second tap lands on the card' : 'does not cover that spot'}.`);
      await shot(ui, `double-tap-low-${low.id}`, `After a double tap on "${nameOf(low.id)}" in the lower half of the screen: the first tap opened the card${moved ? ', and the camera moved' : '; the camera did NOT centre on the part'}.`);
    }
    // a card opened from the Layers list, for a part that is hard to tap
    await closePanel(ui);
    await openTab(ui, 'layers');
    const row = ui.page.locator('.layer-name', { hasText: 'Collector pipe' });
    await row.scrollIntoViewIfNeeded();
    await ui.tap(row);
    await ui.page.waitForSelector('.sheet[data-panel="info"]:not([hidden])', { timeout: 4000 });
    await sheetTall(ui);
    await shot(ui, 'part-card-collector-pipe-tall', 'The "Collector pipe" card, opened from the Layers list, panel dragged tall.');
    await ui.close();
  },

  // 06 ----------------------------------------------------------- overlays
  async overlays() {
    const ui = await openApp();
    const lengthwise = async (on) => {
      await openTab(ui, 'sections');
      await ui.tap(modeBtn(ui, on ? 'Lengthwise' : 'None'));
      await closePanel(ui);
    };
    // Dimensions
    await ui.tap(pill(ui, 'dimensions'));
    let f = await shot(ui, 'dimensions-works-3d', 'Dimensions on, "Collection works" zoom, 3D view, no cut.');
    note(`Dimensions on at the works zoom, 3D, no cut: ${f.dimsShown} of ${f.dimsInModel} dimension labels on screen.`);
    await lengthwise(true);
    f = await shot(ui, 'dimensions-lengthwise-cut', 'Dimensions on with the lengthwise cut (the app comes in close on the bed).');
    note(`Dimensions on with the lengthwise cut: ${f.dimsShown} of ${f.dimsInModel} dimension labels on screen.`);
    await ui.tap(viewBtn(ui, 'Side'));
    f = await shot(ui, 'dimensions-lengthwise-cut-side', 'Dimensions on, lengthwise cut, Side view.');
    note(`Dimensions on, lengthwise cut, Side view: ${f.dimsShown} of ${f.dimsInModel} dimension labels on screen.`);
    await openTab(ui, 'layers');
    f = await shot(ui, 'dimensions-with-a-panel-open', 'Dimensions on, lengthwise cut, Side view, with the Layers panel open: how many labels still fit.');
    note(`Dimensions on with a panel open: ${f.dimsShown} of ${f.dimsInModel} dimension labels on screen.`);
    await closePanel(ui);
    await ui.tap(viewBtn(ui, '3D'));
    await lengthwise(false);
    await ui.tap(zoomBtn(ui, 'Whole site'));
    f = await shot(ui, 'dimensions-whole-site', 'Dimensions on at the "Whole site" zoom, 3D view.');
    note(`Dimensions on at the whole-site zoom: ${f.dimsShown} of ${f.dimsInModel} dimension labels on screen.`);
    await ui.tap(viewBtn(ui, 'Top'));
    await shot(ui, 'dimensions-whole-site-top', 'Dimensions on at the "Whole site" zoom, Top view (ditch distance, keep-clear zone).');
    await ui.tap(viewBtn(ui, '3D'));
    await ui.tap(pill(ui, 'dimensions'));
    await ui.tap(zoomBtn(ui, 'Collection works'));

    // Water
    await ui.tap(pill(ui, 'water'));
    await shot(ui, 'water-works-3d', 'Water on, "Collection works" zoom, 3D view, no cut: only what is above ground can show.');
    await lengthwise(true);
    await shot(ui, 'water-lengthwise-cut', 'Water on with the lengthwise cut: blue flow along the tight layer, into the gravel and the pipe, through the wall.');
    await ui.tap(viewBtn(ui, 'Side'));
    await shot(ui, 'water-lengthwise-cut-side', 'Water on, lengthwise cut, Side view.');
    await ui.tap(viewBtn(ui, '3D'));
    await lengthwise(false);
    await ui.tap(pill(ui, 'see'));
    await shot(ui, 'water-see-through', 'Water on with See-through soil, 3D view, no cut: the flow to the box and out by the overflow.');
    await ui.tap(pill(ui, 'see'));
    await ui.tap(pill(ui, 'water'));

    // Runoff, with and without the ditch
    await ui.tap(zoomBtn(ui, 'Whole site'));
    await ui.tap(pill(ui, 'runoff'));
    await shot(ui, 'runoff-with-the-ditch', 'Runoff on at the "Whole site" zoom, 3D view, WITH the ditch: green flow caught and led around both sides.');
    await ui.tap(viewBtn(ui, 'Top'));
    await shot(ui, 'runoff-with-the-ditch-top', 'Runoff on, WITH the ditch, Top view.');
    // On a phone "No ditch" is the switch "Runoff with no ditch" in the Layers panel (six pills do not fit one row);
    // on a wide screen it is a pill next to Runoff. Use whichever this screen shows.
    const noDitchPill = pill(ui, 'noditch');
    const setNoDitch = async (on) => {
      if (await noDitchPill.isVisible()) {
        if (((await noDitchPill.getAttribute('aria-pressed')) === 'true') !== on) await ui.tap(noDitchPill);
        return 'pill';
      }
      await openTab(ui, 'layers');
      const sw = ui.page.locator('.panel-layers label.sw', { hasText: 'Runoff with no ditch' });
      if ((await sw.count()) !== 1) {
        await closePanel(ui);
        return null;
      }
      await sw.scrollIntoViewIfNeeded();
      if ((await sw.locator('input').isChecked()) !== on) await ui.tap(sw);
      await settle(ui.page);
      return 'layers';
    };
    const how = await setNoDitch(true);
    if (!how) problem('No "No ditch" control found: neither the pill next to Runoff nor the "Runoff with no ditch" switch in Layers.');
    else {
      if (how === 'layers') {
        await shot(ui, 'runoff-no-ditch-switch-in-layers', 'Where "No ditch" lives on a phone: the switch "Runoff with no ditch" in the Layers panel, switched on (Top view behind).');
        await closePanel(ui);
      }
      const st = await ui.page.evaluate(() => ({ ditch: window.__app.ui.runoffDitch, runoff: window.__viewer.state.overlays.runoff }));
      if (st.ditch !== false || !st.runoff) problem(`"Runoff with no ditch" switched on, but the app reports runoffDitch=${st.ditch}, runoff=${st.runoff}.`);
      await shot(ui, 'runoff-without-the-ditch-top', 'Runoff on with "No ditch", Top view: where the rain would run with no ditch (down the swale to the spring).');
      await ui.tap(viewBtn(ui, '3D'));
      await shot(ui, 'runoff-without-the-ditch', 'Runoff on with "No ditch", 3D view.');
      await ui.tap(zoomBtn(ui, 'Collection works'));
      await shot(ui, 'runoff-without-the-ditch-works', 'Runoff on with "No ditch", "Collection works" zoom: the runoff arriving at the spring.');
      await setNoDitch(false);
      if (how === 'layers') await closePanel(ui);
      await shot(ui, 'runoff-with-the-ditch-works', 'Runoff on WITH the ditch again, "Collection works" zoom.');
    }
    await ui.tap(viewBtn(ui, '3D'));
    await ui.tap(pill(ui, 'runoff'));
    await ui.tap(zoomBtn(ui, 'Collection works'));

    // Frost
    await ui.tap(pill(ui, 'frost'));
    await shot(ui, 'frost-works-3d', 'Frost on, "Collection works" zoom, 3D view, no cut.');
    await lengthwise(true);
    await ui.tap(viewBtn(ui, 'Side'));
    await shot(ui, 'frost-lengthwise-cut-side', 'Frost on with the lengthwise cut, Side view: the surface at frost depth, so anything above it is obvious.');
    await ui.tap(viewBtn(ui, '3D'));
    await shot(ui, 'frost-lengthwise-cut-3d', 'Frost on with the lengthwise cut, 3D view.');
    await lengthwise(false);
    await ui.tap(pill(ui, 'frost'));

    // See-through
    await ui.tap(pill(ui, 'see'));
    await shot(ui, 'see-through-works-3d', 'See-through soil on, "Collection works" zoom, 3D view: the buried parts showing through.');
    await ui.tap(viewBtn(ui, 'Top'));
    await shot(ui, 'see-through-works-top', 'See-through soil on, Top view.');
    await ui.tap(viewBtn(ui, 'Side'));
    await shot(ui, 'see-through-works-side', 'See-through soil on, Side view.');
    await ui.tap(viewBtn(ui, '3D'));
    await ui.tap(zoomBtn(ui, 'Whole site'));
    await shot(ui, 'see-through-whole-site', 'See-through soil on at the "Whole site" zoom.');
    await ui.close();
  },

  // 07 --------------------------------------------------------- layer tools
  async layertools() {
    let ui = await openApp();
    const peelSteps = await ui.page.evaluate(() => window.__viewer.peelSteps.map((s) => s.label));
    const half = Math.round(peelSteps.length / 2);
    await openTab(ui, 'layers');
    await setRange(ui, 'input[aria-label="Peel layers"]', half);
    const lab = async () => (await ui.page.locator('.panel-layers .slider-block').first().locator('.slider-out').textContent()).trim();
    await ui.page.evaluate(() => (document.querySelector('.sheet-body').scrollTop = 0));
    await shot(ui, 'peel-half-way-panel-open', `Peel half way (${half} of ${peelSteps.length}). The slider reads "${await lab()}". Layers panel open.`);
    await closePanel(ui);
    await shot(ui, 'peel-half-way', `Peel half way (${half} of ${peelSteps.length}), panel closed.`);
    for (const n of [1, peelSteps.length - 1, peelSteps.length]) {
      if (n === half) continue;
      await openTab(ui, 'layers');
      await setRange(ui, 'input[aria-label="Peel layers"]', n);
      const text = await lab();
      await closePanel(ui);
      await shot(ui, `peel-${n}-of-${peelSteps.length}`, `Peel at ${n} of ${peelSteps.length}: "${text}".`);
    }
    note(`Peel order (slider 1 to ${peelSteps.length}): ${peelSteps.join(' > ')}.`);
    await ui.close();

    ui = await openApp();
    await openTab(ui, 'layers');
    await setRange(ui, 'input[aria-label="Pull the layers apart"]', 50);
    await ui.page.evaluate(() => (document.querySelector('.sheet-body').scrollTop = 0));
    await shot(ui, 'pull-apart-half-panel-open', 'Pull apart at 50%, Layers panel open.');
    await closePanel(ui);
    await shot(ui, 'pull-apart-half', 'Pull apart at 50%, panel closed: the layers lifted apart, with guide lines.');
    await openTab(ui, 'layers');
    await setRange(ui, 'input[aria-label="Pull the layers apart"]', 100);
    await closePanel(ui);
    await shot(ui, 'pull-apart-full', 'Pull apart at 100%, 3D view.');
    await ui.tap(viewBtn(ui, 'Side'));
    await shot(ui, 'pull-apart-full-side', 'Pull apart at 100%, Side view.');
    await ui.tap(viewBtn(ui, '3D'));
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await closePanel(ui);
    await shot(ui, 'pull-apart-full-lengthwise-cut', 'Pull apart at 100% with the lengthwise cut.');
    await ui.close();

    // scale helpers and a part switched off
    ui = await openApp();
    await openTab(ui, 'layers');
    for (const label of ['6 ft person', 'Shovel', '1 ft grid']) {
      const sw = ui.page.locator('.helper-row label.sw', { hasText: label });
      await sw.scrollIntoViewIfNeeded();
      await ui.tap(sw);
    }
    await closePanel(ui);
    await shot(ui, 'scale-helpers', 'Scale helpers on: the 6 ft person, the shovel and the 1 ft grid. "Collection works" zoom, 3D view.');
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await closePanel(ui);
    await shot(ui, 'scale-helpers-lengthwise-cut', 'Scale helpers on with the lengthwise cut (close in on the bed).');
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'None'));
    await openTab(ui, 'layers');
    for (const label of ['6 ft person', 'Shovel', '1 ft grid']) {
      const sw = ui.page.locator('.helper-row label.sw', { hasText: label });
      await sw.scrollIntoViewIfNeeded();
      await ui.tap(sw);
    }
    for (const name of ['Soil cover', 'Second membrane', 'Clay cap']) {
      const row = ui.page.locator('.layer-row', { has: ui.page.locator('.layer-text', { hasText: new RegExp(`^${name}(?:Nothing drawn for it in this picture)?$`) }) }).locator('label.sw');
      await row.scrollIntoViewIfNeeded();
      await ui.tap(row);
    }
    await shot(ui, 'layer-switches-off-panel-open', 'Three parts switched off with their own switches (Soil cover, Second membrane, Clay cap). Layers panel open.');
    await closePanel(ui);
    await shot(ui, 'layer-switches-off', 'The same, panel closed: the membrane over the gravel shows where the cover was.');
    await ui.close();
  },

  // 08 -------------------------------------------------------- about, dark
  async about() {
    const ui = await openApp();
    await openTab(ui, 'about');
    await panelPages(ui, 'about-card', 'The About card: a learning aid, not an engineered design, and the manual’s opening warnings.', { maxPages: 7 });
    const dark = ui.page.locator('.panel-about .seg-btn', { hasText: /^Dark$/ });
    await dark.scrollIntoViewIfNeeded();
    await ui.tap(dark);
    const f = await shot(ui, 'dark-theme-about', 'Dark theme, just switched on in the About card ("Light or dark").');
    if (f.theme !== 'dark') problem(`The Dark button left the viewer theme at "${f.theme}".`);
    await closePanel(ui);
    await shot(ui, 'dark-theme-3d', 'Dark theme: finished system, 3D view, "Collection works" zoom.');
    await ui.tap(pill(ui, 'dimensions'));
    await openTab(ui, 'sections');
    // the About card above was dragged tall and the app remembers that; a section chosen under a tall panel
    // is framed for the sliver left above it (pictured on purpose in group 10), so put the panel back first
    await sheetNormal(ui);
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await shot(ui, 'dark-theme-sections-panel', 'Dark theme: lengthwise cut with Dimensions on, Sections panel open.');
    await closePanel(ui);
    await shot(ui, 'dark-theme-lengthwise-cut', 'Dark theme: lengthwise cut with Dimensions on, panel closed.');
    await ui.tap(pill(ui, 'dimensions'));
    await ui.tap(pill(ui, 'water'));
    await ui.tap(viewBtn(ui, 'Side'));
    await shot(ui, 'dark-theme-water-side', 'Dark theme: lengthwise cut, Water on, Side view.');
    await openTab(ui, 'checks');
    await shot(ui, 'dark-theme-checks', 'Dark theme: the Checks panel.');
    await openTab(ui, 'steps');
    await ui.tap('.panel-steps .btn-block');
    await ui.tap('.sheet-fixed .step-nav .btn-primary');
    await shot(ui, 'dark-theme-step', 'Dark theme: a build step (2-1) with the Steps panel open.');
    await ui.close();
  },

  // 09 ------------------------------------------------- landscape, desktop
  async wide() {
    // phone on its side
    let ui = await openApp({ viewport: { width: PHONE.height, height: PHONE.width } });
    await shot(ui, 'landscape-3d', 'Phone on its side (915 x 412): finished system, 3D view.');
    await openTab(ui, 'steps');
    await ui.tap('.panel-steps .btn-block');
    for (let i = 0; i < 16; i++) {
      await ui.tap('.sheet-fixed .step-nav .btn-primary');
      await sleep(60);
    }
    const f = await shot(ui, 'landscape-step', 'Phone on its side: a build step with the Steps panel open beside the model.');
    note(`Landscape step picture is step ${f.step}.`);
    await openTab(ui, 'checks');
    await shot(ui, 'landscape-checks', 'Phone on its side: the Checks panel.');
    await ui.close();

    // desktop
    ui = await openApp({ viewport: { width: 1280, height: 800 }, touch: false, scale: 1 });
    await shot(ui, 'desktop-3d', 'Desktop (1280 x 800): finished system, 3D view.');
    await ui.tap(pill(ui, 'dimensions'));
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    const fd = await shot(ui, 'desktop-lengthwise-cut-dimensions', 'Desktop: lengthwise cut with Dimensions on and the Sections panel at the side.');
    note(`Desktop, lengthwise cut, Dimensions on: ${fd.dimsShown} of ${fd.dimsInModel} dimension labels on screen.`);
    await ui.tap(pill(ui, 'dimensions'));
    await openTab(ui, 'steps');
    await ui.tap('.panel-steps .btn-block');
    for (let i = 0; i < 20; i++) {
      await ui.tap('.sheet-fixed .step-nav .btn-primary');
      await sleep(60);
    }
    const fs2 = await shot(ui, 'desktop-step', 'Desktop: a build step with the Steps panel at the side.');
    note(`Desktop step picture is step ${fs2.step}.`);
    // a part card by a mouse click on the model
    const spot = await findPart(ui, ['gravelBed', 'cutoffWall', 'clayCap', 'soilCover', 'nativeSoil']);
    if (spot.id) {
      await tapModel(ui, spot.x, spot.y);
      const opened = await ui.page
        .waitForSelector('.sheet[data-panel="info"]:not([hidden])', { timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      if (!opened) problem(`Desktop: a click on ${spot.id} did not open its card.`);
      else await shot(ui, 'desktop-part-card', `Desktop: a part card opened by a mouse click on the model ("${await ui.page.locator('.sheet-title').textContent()}").`);
    }
    await ui.close();
  },

  // 10 ------------------------------------------------------------- extras
  async extras() {
    // My site: the folded groups, a typed value, the compare page, the site sheet and its Print button
    let ui = await openApp();
    await openTab(ui, 'site');
    await sheetTall(ui);
    for (const title of ['Sizes the model picks', 'Share and back up']) {
      const sum = ui.page.locator('.panel-site details.group > summary', { hasText: title });
      await sum.scrollIntoViewIfNeeded();
      await ui.tap(sum);
      await ui.page.evaluate((t) => {
        const el = [...document.querySelectorAll('.panel-site details.group > summary')].find((x) => x.textContent.includes(t));
        const body = document.querySelector('.sheet-body');
        body.scrollTop += el.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
      }, title);
      await shot(ui, `my-site-${title}`, `My site, the folded group "${title}" opened (panel dragged tall).`);
    }
    // a typed value: first one outside the range (refused), then a good one
    await showValue(ui, 'boxDistance');
    const valueBtn = ui.page.locator('.vrow[data-id="boxDistance"] .vrow-value');
    await valueBtn.scrollIntoViewIfNeeded();
    await ui.tap(valueBtn);
    await ui.page.waitForSelector('dialog.dlg[open]', { timeout: 4000 });
    await ui.page.locator('dialog.dlg input[aria-label="Feet"]').fill('99');
    await ui.tap(ui.page.locator('dialog.dlg .btn-primary'));
    const refused = (await ui.page.locator('dialog.dlg .dlg-error').textContent()).trim();
    if (!refused) problem('Typing 99 ft for the box distance (outside the range) was not refused with a message.');
    await shot(ui, 'typed-value-refused', `The "type an exact value" box for the box distance, with 99 ft typed: refused with "${refused}".`, { pause: 300 });
    await ui.page.locator('dialog.dlg input[aria-label="Feet"]').fill('22');
    await ui.page.locator('dialog.dlg input[aria-label="Inches"]').fill('6');
    await ui.tap(ui.page.locator('dialog.dlg .btn-primary'));
    await settle(ui.page);
    const typed = (await ui.page.locator('.vrow[data-id="boxDistance"] .vrow-value-text').textContent()).trim();
    const drawn = await ui.page.evaluate(() => window.__app.site.boxDistance);
    if (Math.abs(drawn - 22.5) > 1e-6) problem(`Typed 22 ft 6 in for the box distance; the model draws ${drawn} ft (the row reads "${typed}").`);
    await shot(ui, 'typed-value-set', `After typing 22 ft 6 in: the row reads "${typed}", a saved site was made, and the model is redrawn.`);
    // tick "Measured"
    const tick = ui.page.locator('.vrow[data-id="boxDistance"] label.tick');
    await tick.scrollIntoViewIfNeeded();
    await ui.tap(tick);
    await settle(ui.page);
    await ui.page.locator('.vrow[data-id="boxDistance"]').scrollIntoViewIfNeeded();
    await shot(ui, 'value-ticked-measured', 'The box distance ticked "Measured": shown as measured on site, with the date, and locked.');
    // compare
    await ui.page.evaluate(() => (document.querySelector('.sheet-body').scrollTop = 0));
    await ui.tap(ui.page.locator('.panel-site .site-tools .btn', { hasText: 'Compare' }));
    await ui.page.waitForSelector('.page-compare', { timeout: 4000 });
    await shot(ui, 'compare-sites', 'The Compare page: the defaults and the saved site side by side.', { pause: 250 });
    await ui.tap(ui.page.locator('.page .page-actions .btn-icon'));
    // site sheet and Print
    await ui.tap(ui.page.locator('.panel-site .site-tools .btn', { hasText: 'Site sheet' }));
    await ui.page.waitForSelector('.page-sheet', { timeout: 4000 });
    await shot(ui, 'site-sheet', 'The Site sheet page as it opens on the phone, with its Print button.', { pause: 250 });
    await ui.page.evaluate(() => {
      window.__printCalls = 0;
      window.print = () => {
        window.__printCalls += 1;
      };
    });
    await ui.tap(ui.page.locator('.page-sheet .page-actions .btn', { hasText: 'Print' }));
    const printed = await ui.page.evaluate(() => window.__printCalls);
    if (printed !== 1) problem(`The Print button on the site sheet called the browser's print ${printed} times (expected once).`);
    else note('Site sheet: the Print button asks the browser to print (window.print called once). The print dialog itself cannot be shown by a hidden browser.');
    // what the printer would get: the page under print rules, as one long picture
    await ui.page.emulateMedia({ media: 'print' });
    await sleep(300);
    const file = `${currentGroup[1]}-${String(++ordinal).padStart(2, '0')}-site-sheet-as-printed.png`;
    await ui.page.screenshot({ path: path.join(QA_DIR, file), fullPage: true });
    const printFacts = await ui.page.evaluate(() => {
      const vis = (sel) => [...document.querySelectorAll(sel)].some((el) => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0);
      const doc = document.querySelector('.sheet-doc');
      return { topbar: vis('.topbar'), tabbar: vis('.tabbar'), canvas: vis('.scv-canvas'), printBtn: vis('.page-actions .btn'), docHeight: doc ? Math.round(doc.getBoundingClientRect().height) : 0, scrollH: document.documentElement.scrollHeight, pageScroll: getComputedStyle(document.querySelector('.page-body')).overflowY };
    });
    shots.push({ file, group: currentGroup[0], desc: `The Site sheet under the browser's print rules (print media), whole page in one picture. On paper: top bar ${printFacts.topbar ? 'SHOWN' : 'hidden'}, tab bar ${printFacts.tabbar ? 'SHOWN' : 'hidden'}, 3D canvas ${printFacts.canvas ? 'SHOWN' : 'hidden'}, Print button ${printFacts.printBtn ? 'SHOWN' : 'hidden'}.`, facts: {} });
    console.log(`  ${file}`);
    note(`Site sheet under print rules: the sheet's text is ${printFacts.docHeight} px tall; the printed page is ${printFacts.scrollH} px tall (page body overflow: ${printFacts.pageScroll}). If the second number is much smaller, the printout is cut off after the first screenful.`);
    if (printFacts.topbar || printFacts.tabbar || printFacts.printBtn) note(`Site sheet under print rules still shows app chrome: ${JSON.stringify(printFacts)}.`);
    await ui.page.emulateMedia({ media: 'screen' });
    await ui.close();

    // keyboard only (desktop): Tab reaches the controls, focus can be seen, Enter and Escape work
    ui = await openApp({ viewport: { width: 1280, height: 800 }, touch: false, scale: 1 });
    const order = [];
    let ringless = 0;
    for (let i = 0; i < 40; i++) {
      await ui.page.keyboard.press('Tab');
      const f = await ui.page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
        return { name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 30), tag: el.tagName.toLowerCase(), ring: !!ring, canvas: el.tagName === 'CANVAS' };
      });
      if (!f) continue;
      order.push(f.name || f.tag);
      if (!f.ring) ringless += 1;
    }
    note(`Keyboard: 40 presses of Tab from a fresh page reach, in order: ${order.slice(0, 22).join(' > ')}${order.length > 22 ? ' > …' : ''}. Controls with no visible focus ring: ${ringless} of ${order.length}.`);
    if (order.length < 10) problem(`Keyboard: Tab reached only ${order.length} controls.`);
    // Tab to "Top", press Enter
    await ui.page.locator('.seg-views .seg-btn', { hasText: /^Top$/ }).focus();
    await ui.page.keyboard.press('Enter');
    await settle(ui.page);
    const dirK = await ui.page.evaluate(() => window.__viewer.state.dir);
    if (dirK !== 'top') problem(`Keyboard: Enter on the focused "Top" button left the view at "${dirK}".`);
    await ui.page.locator('.tab[data-tab="checks"]').focus();
    await ui.page.keyboard.press('Enter');
    await ui.page.waitForSelector('.sheet[data-panel="checks"]:not([hidden])', { timeout: 4000 });
    await ui.page.keyboard.press('Tab');
    await shot(ui, 'keyboard-focus', 'Keyboard only, desktop: Top view chosen with Enter, Checks opened with Enter, then Tab once: where the focus ring is.');
    await ui.page.keyboard.press('Escape');
    await sleep(150);
    const openAfterEsc = await ui.page.evaluate(() => window.__app.shell.current);
    if (openAfterEsc) problem(`Keyboard: Escape did not close the panel (still "${openAfterEsc}").`);
    // can the model itself be turned from the keyboard?
    const canvasKeys = await ui.page.evaluate(() => {
      const c = document.querySelector('.scv-canvas');
      return { tabindex: c ? c.getAttribute('tabindex') : null, role: c ? c.getAttribute('role') : null, label: c ? c.getAttribute('aria-label') : null };
    });
    let turned = false;
    if (canvasKeys.tabindex !== null) {
      await ui.page.locator('.scv-canvas').focus();
      const before = await ui.page.evaluate(() => JSON.stringify(window.__viewer.getCamera()));
      for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowUp', '+']) await ui.page.keyboard.press(k);
      await settle(ui.page);
      turned = before !== (await ui.page.evaluate(() => JSON.stringify(window.__viewer.getCamera())));
    }
    note(`Keyboard: the 3D canvas has tabindex=${canvasKeys.tabindex}, role=${canvasKeys.role}, aria-label=${JSON.stringify(canvasKeys.label)}. Arrow keys on it ${turned ? 'turn the model' : 'do NOT turn the model'}${turned ? '' : ' (the view buttons are the keyboard way to change the view)'}.`);
    // names for a screen reader
    const a11y = await ui.page.evaluate(() => {
      const nameless = [];
      for (const el of document.querySelectorAll('button, [role="button"], a[href], input, select, textarea')) {
        if (el.closest('[hidden]')) continue;
        const label = el.getAttribute('aria-label') || el.getAttribute('title') || (el.labels && el.labels.length ? el.labels[0].textContent : '') || el.textContent || el.getAttribute('placeholder') || '';
        if (!label.trim()) nameless.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
      }
      return { nameless, lang: document.documentElement.lang, h1: document.querySelectorAll('h1').length, landmarks: [...document.querySelectorAll('header, nav, main, [role="main"], section[aria-label]')].map((e) => e.tagName.toLowerCase()), live: document.querySelectorAll('[role="status"], [aria-live]').length };
    });
    note(`Screen reader basics (read from the page, not heard): page language "${a11y.lang}", ${a11y.h1} main heading, landmarks: ${[...new Set(a11y.landmarks)].join(', ') || 'none'}; ${a11y.live} live regions; controls with no name: ${a11y.nameless.length ? [...new Set(a11y.nameless)].join(', ') : 'none'}. The 3D picture itself has no text alternative beyond the panels.`);
    await ui.close();

    // a section chosen while the panel is dragged tall: how is the model framed once the panel is closed?
    ui = await openApp();
    const camDist = () => ui.page.evaluate(() => window.__viewer.getCamera().distance);
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await settle(ui.page);
    const dNormal = await camDist();
    await ui.tap(modeBtn(ui, 'None'));
    await settle(ui.page);
    await sheetTall(ui);
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await settle(ui.page);
    await closePanel(ui);
    await settle(ui.page, { min: 1200 });
    const dTall = await camDist();
    await shot(ui, 'section-chosen-under-a-tall-panel', `The lengthwise cut chosen while the Sections panel was dragged tall, then the panel closed. The camera stands ${(dTall / dNormal).toFixed(1)} times as far away as when the same cut is chosen with the panel at its usual height.`);
    if (dTall > dNormal * 1.3) note(`A section chosen while the panel is dragged tall is framed for the strip left above the panel, and stays that way after the panel is closed: camera distance ${Math.round(dTall)} against ${Math.round(dNormal)} with the panel at its usual height (${(dTall / dNormal).toFixed(1)} times as far). The "Collection works" button still shows as pressed. Picture: section-chosen-under-a-tall-panel.`);
    await ui.close();

    // a device with no 3D graphics
    const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    watchPage(page, sink, { tag: () => where });
    await page.goto(`${server.origin}/?noWebGL=1`);
    await waitReady(page);
    ui = { page, context, touch: true, tap: async (t) => (typeof t === 'string' ? page.locator(t) : t).tap(), close: () => context.close() };
    await settle(page, { needPicture: false });
    await sleep(200);
    let file2 = `${currentGroup[1]}-${String(++ordinal).padStart(2, '0')}-no-3d-graphics.png`;
    await page.screenshot({ path: path.join(QA_DIR, file2) });
    shots.push({ file: file2, group: currentGroup[0], desc: 'What a device with no 3D graphics gets (the app opened with ?noWebGL=1): a plain message in place of the model.', facts: {} });
    console.log(`  ${file2}`);
    await ui.tap(tabSel('checks'));
    await sleep(300);
    file2 = `${currentGroup[1]}-${String(++ordinal).padStart(2, '0')}-no-3d-graphics-checks.png`;
    await page.screenshot({ path: path.join(QA_DIR, file2) });
    shots.push({ file: file2, group: currentGroup[0], desc: 'No 3D graphics: the Checks panel still opens and works.', facts: {} });
    console.log(`  ${file2}`);
    await ui.close();
  },

  // 12 -------------------------------------------------- the Help button and card
  async help() {
    const help = spec.help;
    const WANT_LABEL = 'Help: how to use this app';
    const places = []; // where the "?" sits in each layout (for the notes)
    const fonts = []; // the smallest words in the card at each text size (for the notes)

    /** The "?" button: on the screen, named, at least 44 px, and nothing lying over it. */
    const checkButton = async (ui, what) => {
      const b = await ui.page.evaluate(() => {
        const el = document.querySelector('.helpbtn');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const row = el.closest('.tb-row');
        return {
          x: Math.round(r.left),
          y: Math.round(r.top),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          label: el.getAttribute('aria-label'),
          shown: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0,
          onTop: !!at && (at === el || el.contains(at)),
          inView: r.left >= -0.5 && r.top >= -0.5 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
          // the top bar's first row must not be wider than the screen because of it
          rowCut: row ? row.scrollWidth > row.clientWidth + 1 : false,
          titleCut: (() => {
            const t = document.querySelector('.topbar .title');
            return !!t && getComputedStyle(t).display !== 'none' && t.scrollWidth > t.clientWidth + 1;
          })(),
        };
      });
      if (!b) {
        problem(`${what}: there is no "?" Help button.`);
        return;
      }
      if (!b.shown || !b.inView) problem(`${what}: the "?" Help button is not on the screen.`);
      if (!b.onTop) problem(`${what}: something lies over the "?" Help button.`);
      if (b.label !== WANT_LABEL) problem(`${what}: the Help button is named "${b.label}", not "${WANT_LABEL}".`);
      if (Math.min(b.w, b.h) < 43.5) problem(`${what}: the "?" Help button is ${b.w} x ${b.h} px, under 44.`);
      if (b.rowCut) problem(`${what}: the top bar's first row is wider than the screen.`);
      if (b.titleCut) problem(`${what}: the app's name is cut off in the top bar.`);
      places.push(`${what}: ${b.w} x ${b.h} px at x ${b.x}, y ${b.y}`);
    };

    /** The open card, measured: on the screen, readable, its buttons big enough. */
    const checkCard = async (ui, what, { size = 'normal' } = {}) => {
      const c = await ui.page.evaluate(() => {
        const dlg = document.querySelector('dialog.dlg-help[open]');
        if (!dlg) return null;
        const r = dlg.getBoundingClientRect();
        const body = dlg.querySelector('.help-body');
        const zoomOf = (el) => {
          let z = 1;
          for (let e = el; e && e !== document.documentElement; e = e.parentElement) z *= parseFloat(getComputedStyle(e).zoom) || 1;
          return z;
        };
        // the smallest words in the card, folded sections included
        let minFont = 99;
        let minText = '';
        const walker = document.createTreeWalker(dlg, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.nodeValue.trim();
          if (!text) continue;
          const size = parseFloat(getComputedStyle(n.parentElement).fontSize) * zoomOf(n.parentElement);
          if (size < minFont) {
            minFont = size;
            minText = text.slice(0, 40);
          }
        }
        const small = [];
        for (const el of dlg.querySelectorAll('button, summary')) {
          const b = el.getBoundingClientRect();
          if (b.width && Math.min(b.width, b.height) < 43.5) small.push(`${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)} ${Math.round(b.width)} x ${Math.round(b.height)}`);
        }
        const title = dlg.querySelector('.help-title');
        const ok = dlg.querySelector('.help-ok');
        const okR = ok.getBoundingClientRect();
        const closeR = dlg.querySelector('.help-close').getBoundingClientRect();
        const inside = (b) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5;
        return {
          modal: dlg.matches(':modal'),
          inView: r.left >= -0.5 && r.top >= -0.5 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
          w: Math.round(r.width),
          h: Math.round(r.height),
          minFont: Math.round(minFont * 10) / 10,
          minText,
          small,
          title: title.textContent.trim(),
          titleCut: title.scrollWidth > title.clientWidth + 1,
          buttonsIn: inside(okR) && inside(closeR),
          okText: ok.textContent.trim(),
          focus: document.activeElement === ok ? 'ok' : dlg.contains(document.activeElement) ? 'card' : 'outside',
          sideways: body.scrollWidth > body.clientWidth + 1,
          canScroll: getComputedStyle(body).overflowY === 'auto' || getComputedStyle(body).overflowY === 'scroll',
          sections: [...dlg.querySelectorAll('details.help-sec')].map((d) => ({ id: d.dataset.section, title: d.querySelector('summary').textContent.trim(), open: d.open })),
          closing: dlg.querySelector('.help-closing').textContent.trim().replace(/\s+/g, ' '),
        };
      });
      if (!c) {
        problem(`${what}: the "How to use" card is not open.`);
        return null;
      }
      if (!c.modal) problem(`${what}: the card is not a modal dialog (the page behind it can still be tapped).`);
      if (!c.inView) problem(`${what}: the card (${c.w} x ${c.h} px) does not fit on the screen.`);
      if (!c.buttonsIn) problem(`${what}: the card's X or "Got it" button is outside the card.`);
      if (c.minFont < 12) problem(`${what}: the card has words at ${c.minFont} px ("${c.minText}"), under 12 px.`);
      if (c.small.length) problem(`${what}: tap targets under 44 px in the card: ${c.small.join('; ')}.`);
      if (c.title !== help.title) problem(`${what}: the card's heading is "${c.title}", not "${help.title}".`);
      if (c.titleCut) problem(`${what}: the card's heading is cut off.`);
      if (c.okText !== help.gotIt) problem(`${what}: the card's main button reads "${c.okText}", not "${help.gotIt}".`);
      if (c.sideways) problem(`${what}: the card's text is wider than the card (it scrolls sideways).`);
      if (!c.canScroll) problem(`${what}: the card's text cannot be scrolled.`);
      const wantTitles = help.sections.map((s) => s.title).join(' / ');
      if (c.sections.map((s) => s.title).join(' / ') !== wantTitles) problem(`${what}: the card's headings are "${c.sections.map((s) => s.title).join(' / ')}", not "${wantTitles}".`);
      if (!c.closing.startsWith(spec.about.learningAid)) problem(`${what}: the card does not end with the learning-aid line.`);
      fonts.push(`${what} (text size ${size}): smallest words ${c.minFont} px`);
      return c;
    };

    const openCard = async (ui, selector = '.helpbtn') => {
      await ui.tap(selector);
      await ui.page.waitForSelector('dialog.dlg-help[open]', { timeout: 4000 });
      await sleep(150);
    };
    /** Fold every section of the open card but one, and bring that one to the top of the card. */
    const onlySection = async (ui, id) => {
      const ids = await ui.page.evaluate(() => [...document.querySelectorAll('.dlg-help details.help-sec')].map((d) => [d.dataset.section, d.open]));
      for (const [sid, open] of ids) {
        if (open !== (sid === id)) {
          await ui.tap(`.dlg-help details[data-section="${sid}"] > summary`); // a real tap on the heading
          await sleep(90);
        }
      }
      return ui.page.evaluate((id) => {
        const body = document.querySelector('.dlg-help .help-body');
        const d = document.querySelector(`.dlg-help details[data-section="${id}"]`);
        body.scrollTop = 0;
        body.scrollTop = Math.max(0, d.getBoundingClientRect().top - body.getBoundingClientRect().top - 6);
        const fits = d.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom + 1;
        const lines = [...d.querySelectorAll('li')].map((li) => li.textContent.trim().replace(/\s+/g, ' '));
        return { open: d.open, fits, lines, words: lines.join(' ').split(/\s+/).length };
      }, id);
    };
    /** Where the reader is: what closing the card must give back, exactly. */
    const snap = (ui) =>
      ui.page.evaluate(() => {
        const app = window.__app;
        const v = window.__viewer;
        const s = (v && v.state) || {};
        const sheet = document.querySelector('.sheet');
        const body = document.querySelector('.sheet-body');
        return {
          panel: app.shell.current || null,
          step: app.stepId || null,
          section: JSON.stringify(s.section || null),
          zoom: s.zoomLevel || null,
          view: s.dir || null,
          turnedByHand: !!s.userMoved,
          camera: v && v.getCamera ? JSON.stringify(v.getCamera()) : null,
          switches: JSON.stringify(s.overlays || null),
          panelHeight: sheet && !sheet.hidden ? Math.round(sheet.getBoundingClientRect().height) : 0,
          panelScroll: body ? Math.round(body.scrollTop) : 0,
          textSize: document.documentElement.dataset.text || 'normal',
        };
      });
    const same = (before, after, what) => {
      const diff = Object.keys(before).filter((k) => before[k] !== after[k]);
      if (diff.length) problem(`${what}: closing the card did not give back the same place. Changed: ${diff.map((k) => `${k} (${String(before[k]).slice(0, 60)} -> ${String(after[k]).slice(0, 60)})`).join('; ')}.`);
    };
    /** A picture of a page with no 3D canvas (shot() would call the missing canvas a failure). */
    const plainShot = async (ui, name, desc) => {
      const file = `${currentGroup[1]}-${String(++ordinal).padStart(2, '0')}-${slug(name)}.png`;
      where = file;
      await sleep(300);
      await ui.page.screenshot({ path: path.join(QA_DIR, file) });
      shots.push({ file, group: currentGroup[0], desc, facts: {} });
      console.log(`  ${file}`);
    };

    // ---- phone upright: the button, then the card opened from somewhere particular
    let ui = await openApp();
    if (await helpOpen(ui)) problem('A later visit (something was saved before the help existed): the "How to use" card opened by itself.');
    await checkButton(ui, 'Phone upright (412 x 915), main screen');
    await shot(ui, 'help-button-main-screen', 'The main screen on a phone: the "?" Help button sits at the top left, joined to the app\'s name. This is a later visit, so no card opens by itself.');
    // somewhere particular: a build step, a cut, the model turned by hand, a panel open and scrolled
    await openTab(ui, 'steps');
    await ui.tap('.panel-steps .btn-block');
    for (let i = 0; i < 2; i++) await ui.tap('.sheet-fixed .step-nav .btn-primary');
    await settle(ui.page);
    await openTab(ui, 'sections');
    await ui.tap(modeBtn(ui, 'Lengthwise'));
    await settle(ui.page);
    await ui.page.mouse.move(180, 250);
    await ui.page.mouse.down();
    for (let i = 1; i <= 8; i++) await ui.page.mouse.move(180 + 11 * i, 250 - 4 * i);
    await ui.page.mouse.up();
    await openTab(ui, 'layers');
    await ui.page.evaluate(() => (document.querySelector('.sheet-body').scrollTop = 260));
    await settle(ui.page);
    await checkButton(ui, 'Phone upright, a panel open');
    const before = await snap(ui);
    if (!before.step || before.panel !== 'layers' || !/length/.test(before.section) || !before.turnedByHand || before.panelScroll < 100) problem(`Help: the place to come back to was not set up as meant (${JSON.stringify(before).slice(0, 200)}).`);
    await shot(ui, 'help-button-with-a-panel-open', 'The "?" stays on screen with a panel open. Here: build step 3, the lengthwise cut, the model turned by hand, the Layers panel scrolled down. The card is opened from here next.');
    await openCard(ui);
    let c = await checkCard(ui, 'Phone upright');
    if (c && c.focus !== 'ok') problem(`Phone: when the card opens the keyboard focus is ${c.focus === 'card' ? 'in the card but not on "Got it"' : 'outside the card'}.`);
    if (c && c.sections.filter((s) => s.open).map((s) => s.id).join() !== help.sections[0].id) problem(`Phone: the card opens with "${c.sections.filter((s) => s.open).map((s) => s.title).join(', ')}" open, not only "${help.sections[0].title}".`);
    await shot(ui, 'help-card-open', 'The "How to use" card, opened with the "?" over the place in the picture before. The first heading is open, the rest are folded. The page behind is dimmed and cannot be tapped.');
    // every way of closing it gives back exactly the same place
    const ways = [
      ['its X', () => ui.tap('.dlg-help .help-close')],
      ['"Got it"', () => ui.tap('.dlg-help .help-ok')],
      ["the phone's Back button", () => ui.page.evaluate(() => window.history.back())],
      ['the Escape key', () => ui.page.keyboard.press('Escape')],
      ['a tap beside the card', () => ui.page.touchscreen.tap(206, 14)],
    ];
    for (const [name, close] of ways) {
      if (!(await helpOpen(ui))) await openCard(ui);
      await close();
      await sleep(350);
      if (await helpOpen(ui)) {
        problem(`The card did not close with ${name}.`);
        await ui.page.evaluate(() => window.__app.closeHelp());
        continue;
      }
      await settle(ui.page);
      same(before, await snap(ui), `Closed with ${name}`);
    }
    await shot(ui, 'help-card-closed-same-place', 'After the card was opened and closed five ways (X, "Got it", Back, Escape, a tap beside it): the same step, cut, camera, panel and scroll position as before.');

    // each heading opened once
    await openCard(ui);
    const texts = {};
    for (const sec of help.sections) {
      const s = await onlySection(ui, sec.id);
      texts[sec.id] = s.lines;
      if (!s.open) problem(`Help: a tap on the heading "${sec.title}" did not open it.`);
      // the sentences are the data file's: every fixed line of the section is on the card, word for word
      for (const line of sec.lines) {
        if (typeof line !== 'string') continue;
        const wantLine = line.replace(/\{checks\}/g, String(spec.checks.length)).replace(/"/g, '');
        if (!s.lines.includes(wantLine)) problem(`Help, "${sec.title}": the card does not show the line "${wantLine}".`);
      }
      if (s.words > (sec.id === 'labels' ? 110 : 80)) problem(`Help, "${sec.title}": ${s.words} words, more than about twenty seconds of reading.`);
      await shot(ui, `help-section-${sec.id}`, `The card with "${sec.title}" open (${s.lines.length} lines, ${s.words} words) and the other headings folded.`);
      if (!s.fits) {
        await ui.page.evaluate((id) => document.querySelector(`.dlg-help details[data-section="${id}"]`).scrollIntoView({ block: 'end' }), sec.id);
        await shot(ui, `help-section-${sec.id}-scrolled`, `"${sec.title}" is taller than the card: the same section scrolled to its end.`);
      }
    }
    // every heading open at once: the card scrolls to its last line
    const all = await ui.page.evaluate(() => {
      for (const d of document.querySelectorAll('.dlg-help details.help-sec')) d.open = true;
      const body = document.querySelector('.dlg-help .help-body');
      body.scrollTop = body.scrollHeight;
      const last = document.querySelector('.dlg-help .help-closing').getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return { longer: body.scrollHeight > body.clientHeight + 1, lastSeen: last.bottom <= b.bottom + 1 && last.top >= b.top - 1, names: [...new Set([...document.querySelectorAll('.dlg-help .help-name')].map((e) => e.textContent.trim()))] };
    });
    if (!all.longer || !all.lastSeen) problem(`Help: with every heading open the card ${all.longer ? 'does not scroll to its last line' : 'is not longer than its window (nothing to scroll)'}.`);
    await shot(ui, 'help-card-all-open-end', 'Every heading open at once, scrolled to the end of the card: the closing line (a learning aid, not an engineered design) and "Got it".');
    await ui.tap('.dlg-help .help-ok');
    await sleep(250);
    // every name the card shows as a button name is the text of a real button, tab or heading
    const seen = new Set();
    const collect = async () => {
      const list = await ui.page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('button, summary, label, h2, h3, .group-title, .mode-label')) {
          if (el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue;
          const t = (el.textContent || '').trim().replace(/\s+/g, ' ');
          if (t) out.push(t);
        }
        return out;
      });
      for (const t of list) seen.add(t);
    };
    await collect();
    for (const id of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) {
      await openTab(ui, id);
      await sleep(150);
      await collect();
    }
    // names of things outside the app (the phone browser's own menu), and the install button the browser may not offer
    const outside = new Set([...(help.otherNames || []), NAMES.install]);
    const unknown = all.names.filter((n) => !seen.has(n) && !outside.has(n));
    if (unknown.length) problem(`Help names buttons that are not on any screen of the app: ${unknown.map((n) => `"${n}"`).join(', ')}.`);
    if (all.names.length < 30) problem(`Help: only ${all.names.length} button names were found in the card.`);
    note(`Help: the card names ${all.names.length} buttons, tabs and headings in bold; ${all.names.filter((n) => seen.has(n)).length} of them were found, letter for letter, on the main screen or in the six panels. Not looked for: ${all.names.filter((n) => outside.has(n) && !seen.has(n)).map((n) => `"${n}"`).join(', ') || 'none'} (the phone browser's own menu, and the install button a browser shows only when it offers to install).`);
    await ui.close();

    // ---- from About, and the three text sizes
    ui = await openApp();
    await openTab(ui, 'about');
    const ab = await ui.page.evaluate(() => {
      const el = document.querySelector('.about-help');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const body = document.querySelector('.sheet-body').getBoundingClientRect();
      const first = el.closest('.panel').querySelector('button, a[href], summary, input');
      return { text: el.textContent.trim(), h: Math.round(r.height), seen: r.top >= body.top - 1 && r.bottom <= body.bottom + 1, first: first === el };
    });
    if (!ab) problem('About: there is no "How to use this app" button.');
    else {
      if (ab.text !== help.title) problem(`About: the help button reads "${ab.text}", not "${help.title}".`);
      if (!ab.first || !ab.seen) problem('About: the "How to use this app" button is not the first thing in the panel as it opens.');
      if (ab.h < 43.5) problem(`About: the "How to use this app" button is ${ab.h} px high, under 44.`);
    }
    await shot(ui, 'help-button-in-about', 'The About panel as it opens: "How to use this app" is its first button.');
    const beforeAbout = await snap(ui);
    await openCard(ui, '.about-help');
    await checkCard(ui, 'Opened from About');
    await shot(ui, 'help-opened-from-about', 'The card opened with the button in About.');
    await ui.page.evaluate(() => window.history.back());
    await sleep(350);
    if (await helpOpen(ui)) problem('Opened from About: the card did not close with the Back button.');
    same(beforeAbout, await snap(ui), 'Opened from About, closed with Back');
    for (const [size, label] of [['large', 'Large'], ['larger', 'Larger']]) {
      await ui.tap(ui.page.locator('[aria-label="Text size"] .seg-btn', { hasText: new RegExp(`^${label}$`) }));
      await sleep(200);
      await checkButton(ui, `Phone upright, text size ${label}`);
      await openCard(ui);
      await checkCard(ui, 'Phone upright', { size: label });
      await shot(ui, `help-card-text-${size}`, `The card with the Text size setting at "${label}" (set in About).`);
      await onlySection(ui, 'labels');
      await shot(ui, `help-card-text-${size}-labels`, `Text size "${label}": the list of status labels, the longest section.`);
      await ui.tap('.dlg-help .help-close');
      await sleep(250);
    }
    await ui.close();

    // ---- dark
    ui = await openApp({ dark: true });
    await checkButton(ui, 'Phone upright, dark');
    await shot(ui, 'help-button-dark', 'The main screen with the phone set to dark: the "?" at the top left.');
    await openCard(ui);
    await checkCard(ui, 'Dark');
    await shot(ui, 'help-card-dark', 'The card with the phone set to dark.');
    await onlySection(ui, 'labels');
    await shot(ui, 'help-card-dark-labels', 'Dark: the status labels, each as the same coloured tag the app puts on a number.');
    await ui.tap('.dlg-help .help-ok');
    await ui.close();

    // ---- a small phone
    ui = await openApp({ viewport: { width: 360, height: 640 } });
    await checkButton(ui, 'Small phone (360 x 640)');
    await shot(ui, 'help-button-small-phone', 'A small phone (360 x 640): the app\'s name goes on two lines to leave room for the "?".');
    await openCard(ui);
    await checkCard(ui, 'Small phone (360 x 640)');
    await shot(ui, 'help-card-small-phone', 'The card on a small phone (360 x 640).');
    await ui.tap('.dlg-help .help-ok');
    await ui.close();

    // ---- phone on its side
    ui = await openApp({ viewport: { width: PHONE.height, height: PHONE.width } });
    await checkButton(ui, 'Phone on its side (915 x 412)');
    await shot(ui, 'help-button-landscape', 'Phone on its side (915 x 412): the app\'s name is left out of the top bar here, and the "?" is its first button.');
    await openTab(ui, 'checks');
    await settle(ui.page); // the model moves over to the space beside the panel
    await checkButton(ui, 'Phone on its side, a panel open');
    const beforeSide = await snap(ui);
    await openCard(ui);
    await checkCard(ui, 'Phone on its side');
    await shot(ui, 'help-card-landscape', 'The card with the phone on its side, opened over the Checks panel. It scrolls; the X and "Got it" stay in view.');
    await onlySection(ui, 'offline');
    await shot(ui, 'help-card-landscape-no-signal', 'Phone on its side: "Using it with no signal" open.');
    await ui.tap('.dlg-help .help-ok');
    await settle(ui.page);
    same(beforeSide, await snap(ui), 'Phone on its side, closed with "Got it"');
    await ui.close();

    // ---- desktop, keyboard only
    ui = await openApp({ viewport: { width: 1280, height: 800 }, touch: false, scale: 1 });
    await checkButton(ui, 'Desktop (1280 x 800)');
    await shot(ui, 'help-button-desktop', 'Desktop (1280 x 800): the "?" right after the app\'s name, top left.');
    await ui.page.locator('.helpbtn').focus();
    await ui.page.keyboard.press('Enter');
    await ui.page.waitForSelector('dialog.dlg-help[open]', { timeout: 4000 });
    await sleep(150);
    c = await checkCard(ui, 'Desktop');
    if (c && c.focus !== 'ok') problem('Desktop: the card opened from the keyboard does not put the focus on "Got it".');
    await shot(ui, 'help-card-desktop', 'Desktop: the card opened from the keyboard (Enter on the "?"). The focus is on "Got it".');
    // Tab stays inside the card
    let escaped = false;
    for (let i = 0; i < 14; i++) {
      await ui.page.keyboard.press('Tab');
      if (!(await ui.page.evaluate(() => !!document.activeElement && !!document.activeElement.closest('dialog.dlg-help')))) escaped = true;
    }
    if (escaped) note('Desktop: Tab leaves the card for the browser\'s own bars and comes back (it never reaches the page behind).');
    await ui.page.keyboard.press('Escape');
    await sleep(300);
    if (await helpOpen(ui)) problem('Desktop: Escape did not close the card.');
    else if (!(await ui.page.evaluate(() => document.activeElement === document.querySelector('.helpbtn')))) problem('Desktop: after Escape the focus is not back on the "?" button.');
    await ui.close();

    // ---- a device with no 3D graphics (a first visit there: the card waits to be asked for)
    const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    watchPage(page, sink, { tag: () => where });
    await page.goto(`${server.origin}/?noWebGL=1`);
    await waitReady(page);
    ui = { page, context, touch: true, tap: async (t) => (typeof t === 'string' ? page.locator(t) : t).tap(), close: () => context.close() };
    await settle(page, { needPicture: false });
    if (await helpOpen(ui)) problem('No 3D graphics: the card opened by itself over the message that says there is no 3D picture.');
    await checkButton(ui, 'No 3D graphics (412 x 915)');
    await plainShot(ui, 'help-button-no-3d-graphics', 'A device with no 3D graphics (the app opened with ?noWebGL=1), first visit: the plain message, and the "?" in its usual place. The card does not open by itself here, so the message is not covered.');
    await openCard(ui);
    await checkCard(ui, 'No 3D graphics');
    await plainShot(ui, 'help-card-no-3d-graphics', 'No 3D graphics: the "?" opens the same card.');
    await ui.tap('.dlg-help .help-close');
    await sleep(250);
    if (await helpOpen(ui)) problem('No 3D graphics: the card did not close with its X.');
    await ui.close();

    note(`Help: where the "?" button sits. ${places.join('. ')}.`);
    note(`Help: ${fonts.join('. ')}.`);
  },
};

// ------------------------------------------------------------------ tap targets
/** Every control on the main screen and in each panel, measured: which are under 44 px. */
async function tapTargets() {
  where = 'tap targets';
  const ui = await openApp({ scale: 1 });
  const small = new Map();
  const measure = async (place) => {
    const list = await ui.page.evaluate(() => {
      const out = [];
      const seen = new Set();
      for (const el of document.querySelectorAll('button, a[href], input, select, textarea, summary, label.sw, label.tick')) {
        if (el.closest('[hidden]') || el.disabled) continue;
        // a switch or tick is tapped by its whole label
        const target = el.matches('input.sw-input, input.tick-input') ? el.closest('label') || el : el;
        if (seen.has(target)) continue;
        seen.add(target);
        const cs = getComputedStyle(target);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = target.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        if (target.matches('textarea, input[type="text"], input[type="number"]')) continue; // text fields are not tap buttons
        if (Math.min(r.width, r.height) < 43.5) {
          const text = (target.getAttribute('aria-label') || target.textContent || target.className || target.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
          out.push({ text, cls: String(target.className || target.tagName.toLowerCase()).split(' ').slice(0, 2).join('.'), w: Math.round(r.width), h: Math.round(r.height) });
        }
      }
      return out;
    });
    for (const t of list) {
      const key = `${t.cls} ${t.w}x${t.h}`;
      if (!small.has(key)) small.set(key, { ...t, place, n: 0 });
      small.get(key).n += 1;
    }
  };
  await measure('main screen');
  for (const id of ['steps', 'layers', 'sections', 'site', 'checks', 'about']) {
    await openTab(ui, id);
    await sleep(120);
    await measure(`${id} panel`);
  }
  await openTab(ui, 'steps');
  await ui.tap('.panel-steps .btn-block');
  await settle(ui.page);
  await measure('steps panel, a step open');
  await ui.close();
  return [...small.values()];
}

// ----------------------------------------------------------------------- run
const t0 = Date.now();
let small = [];
let crashed = null;
try {
  for (const g of GROUPS) {
    if (!wanted(g[0])) continue;
    // pictures from an earlier run of this group go first, so no stale picture is left behind
    for (const f of fs.readdirSync(QA_DIR)) if (new RegExp(`^${g[1]}-\\d\\d-.*\\.png$`).test(f)) fs.unlinkSync(path.join(QA_DIR, f));
    currentGroup = g;
    ordinal = 0;
    where = g[0];
    console.log(`\n${g[1]} ${g[2]}`);
    try {
      await groupFns[g[0]]();
    } catch (e) {
      problem(`The "${g[0]}" group stopped early: ${String((e && e.message) || e).split('\n')[0]}`);
      for (const c of browser.contexts()) await c.close().catch(() => {});
    }
  }
  if (!ONLY || ONLY.includes('targets')) {
    console.log('\nTap targets');
    small = await tapTargets();
  }
} catch (e) {
  crashed = e;
}
await browser.close().catch(() => {});
await server.close();

// ------------------------------------------------------------------- index
// Chromium's own remark about this script reading the canvas back is not the app's doing.
const ownNoise = (w) => /GPU stall due to ReadPixels/.test(w.text);
const warnings = sink.warnings.filter((w) => !ownNoise(w));
const bad404 = server.log.filter((r) => r.status >= 400);
for (const r of bad404) problems.push({ where: 'server', text: `${r.status} for ${r.url}` });

if (!ONLY) {
  const L = [];
  L.push('# QA screenshots');
  L.push('');
  L.push(`Made by \`npm run qa\` (scripts/qa-screenshots.mjs) on ${new Date().toISOString().slice(0, 10)}, from the built app in \`dist/\` (version ${pkg.version}).`);
  L.push(`A hidden Chromium ${browser.version()} taps the real buttons, switches and sliders. Phone pictures are ${PHONE.width} x ${PHONE.height} CSS px at device scale factor ${SCALE} (${PHONE.width * SCALE} x ${PHONE.height * SCALE} px files); each landscape and desktop picture says its own size.`);
  L.push('Before each picture the script waits until no model is being built and no camera move is under way, draws one more frame, and checks that the 3D canvas holds a picture.');
  L.push('');
  L.push(`**This run:** ${shots.length} pictures, ${sink.errors.length} console or page errors, ${problems.length} other failures, ${warnings.length} console warnings, ${notes.length} notes. Took ${Math.round((Date.now() - t0) / 1000)} s.`);
  L.push('');
  L.push('The pictures are what the app drew. Whether the drawing is right is for a person to judge: the notes at the end list what the script measured (labels on top of each other, labels under a bar, small tap targets), not what looks wrong.');
  const groupTable = (g) => {
    const mine = shots.filter((s) => s.group === g[0]);
    if (!mine.length) return;
    L.push('');
    L.push(`## ${g[1]}. ${g[2]}`);
    L.push('');
    L.push('| Picture | What it shows |');
    L.push('| --- | --- |');
    for (const s of mine) L.push(`| [${s.file}](${s.file}) | ${s.desc.replace(/\|/g, '/')} |`);
  };
  for (const g of GROUPS) if (g[1] < '11') groupTable(g);
  // the offline test (scripts/qa-offline.mjs) keeps its own pictures and report in this folder
  const offlinePics = fs.readdirSync(QA_DIR).filter((f) => /^11-\d\d-offline-.*\.png$/.test(f)).sort();
  L.push('');
  L.push('## 11. Offline test pictures');
  L.push('');
  if (!offlinePics.length) L.push('None yet. `node scripts/qa-offline.mjs` makes them, with the report [offline-report.md](offline-report.md).');
  else {
    L.push('Made by `node scripts/qa-offline.mjs`, not by this run. The results are in [offline-report.md](offline-report.md).');
    L.push('');
    L.push('| Picture | What it shows |');
    L.push('| --- | --- |');
    const what = { '0-after-reload': 'the app after the reload with the network cut', '1-top-view': 'after the "Top" view button', '2-lengthwise-cut': 'after the "Lengthwise" section', '3-build-step': 'after Start and three times Next in Steps', '4-help-card': 'the "How to use" card opened with the "?", at "Using it with no signal"' };
    for (const f of offlinePics) {
      const m = /^11-\d\d-offline-(pwa|single-file)-(.*)\.png$/.exec(f);
      const kind = m ? (m[1] === 'pwa' ? 'Installed app, offline' : 'Single file opened from disk, offline') : 'Offline';
      L.push(`| [${f}](${f}) | ${kind}: ${(m && what[m[2]]) || 'see the report'}. |`);
    }
  }
  for (const g of GROUPS) if (g[1] > '11') groupTable(g);
  L.push('');
  L.push('## Errors and failures');
  L.push('');
  if (!sink.errors.length && !problems.length) L.push('None. No console error, no page error, no failed request, every control was there, every canvas drew.');
  for (const e of sink.errors) L.push(`- **${e.kind}** (at ${e.where}): ${e.text.split('\n')[0]}`);
  for (const p of problems) L.push(`- **failure** (at ${p.where}): ${p.text}`);
  L.push('');
  L.push('## Console warnings');
  L.push('');
  if (!warnings.length) L.push('None.');
  const wseen = new Map();
  for (const w of warnings) wseen.set(w.text, (wseen.get(w.text) || 0) + 1);
  for (const [text, n] of wseen) L.push(`- ${n} x: ${text.split('\n')[0].slice(0, 300)}`);
  L.push('');
  L.push('## Notes measured on the way');
  L.push('');
  if (!notes.length) L.push('None.');
  for (const n of notes) L.push(`- ${n.text}`);
  L.push('');
  L.push('## Tap targets under 44 px');
  L.push('');
  if (!small.length) L.push('None found on the main screen or in the six panels (measured at 412 x 915).');
  else {
    L.push('Measured at 412 x 915, main screen and each panel as it opens. The brief asks for at least 44 px.');
    L.push('');
    L.push('| Control | Size (CSS px) | Where first seen | How many |');
    L.push('| --- | --- | --- | --- |');
    for (const t of small) L.push(`| ${t.text.replace(/\|/g, '/')} (\`${t.cls}\`) | ${t.w} x ${t.h} | ${t.place} | ${t.n} |`);
  }
  L.push('');
  fs.writeFileSync(path.join(QA_DIR, 'index.md'), L.join('\n'));
  console.log(`\nWrote qa/index.md (${shots.length} pictures).`);
} else {
  console.log(`\n--only was given: qa/index.md was not rewritten (${shots.length} pictures made).`);
}

// --------------------------------------------------------------------- verdict
console.log(`\n${shots.length} pictures in ${Math.round((Date.now() - t0) / 1000)} s. Console/page errors: ${sink.errors.length}. Other failures: ${problems.length}. Warnings: ${warnings.length}. Notes: ${notes.length}.`);
for (const e of sink.errors) console.error(`ERROR ${e.kind} at ${e.where}: ${e.text.split('\n')[0]}`);
for (const p of problems) console.error(`FAILURE at ${p.where}: ${p.text}`);
if (crashed) {
  console.error(crashed);
  process.exit(1);
}
if (sink.errors.length || problems.length) process.exit(1);

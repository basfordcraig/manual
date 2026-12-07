// QA for the offline promise. Tests the two things that are handed over:
//   (a) the installable app in dist/ (service worker), and
//   (b) the single file spring-collection-3d-offline.html, opened from disk.
// For both it records every request, cuts the network, opens the app again,
// drives three features with the real controls (a view button, a section, a
// build step) and checks that the model is drawn each time. It also checks that
// the last view, the switches and the site values survive a reload, and it
// measures sizes and the time from navigation to the first drawn model.
//
//   node scripts/qa-offline.mjs            (builds first if dist/ or the single file is missing)
//   node scripts/qa-offline.mjs --build    (always build first)
//   node scripts/qa-offline.mjs --scale=1  (pictures as 412 x 915 px files; the default is device scale factor 2)
//
// Writes qa/offline-report.md (plain words, real numbers, pass or fail per line)
// and a few pictures qa/11-*.png. Exit code 1 if any line fails.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, DIST, QA_DIR, SINGLE_FILE, PHONE, DEFAULT_PORT, loadPlaywright, launchChromium, ensureBuild, serveDir, watchPage, newSink, waitReady, settle, sleep, walkFiles, gzipSize, kB, MB } from './qa-lib.mjs';

const argv = process.argv.slice(2);
const PORT = Number((argv.find((a) => a.startsWith('--port=')) || '').slice(7)) || DEFAULT_PORT;
// --scale=1 makes the pictures 412 x 915 px files (the same switch as scripts/qa-screenshots.mjs); the default is 2
const SCALE = Number((argv.find((a) => a.startsWith('--scale=')) || '').slice(8)) || 2;
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1'; // so requests made by the service worker are recorded too

const built = ensureBuild({ force: argv.includes('--build') });
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/model-spec.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const steps = spec.steps;

// --------------------------------------------------------------------- report
const lines = []; // { section, ok: true|false|null, what, detail }
let section = '';
const line = (ok, what, detail = '') => {
  lines.push({ section, ok, what, detail });
  console.log(`  ${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}  ${what}${detail ? `: ${detail}` : ''}`);
};
const info = (what, detail) => line(null, what, detail);
const sink = newSink();
let phase = 'start';
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const ms = (n) => `${Math.round(n)} ms`;
const spread = (a) => `${ms(median(a))} (runs: ${a.map((n) => Math.round(n)).join(', ')})`;

// ---------------------------------------------------------------------- sizes
section = 'Sizes';
console.log('\nSizes');
const distFiles = walkFiles(DIST).sort((a, b) => b.bytes - a.bytes);
const distTotal = distFiles.reduce((s, f) => s + f.bytes, 0);
const mainJs = distFiles.find((f) => /^assets\/.*\.js$/.test(f.rel));
const mainCss = distFiles.find((f) => /^assets\/.*\.css$/.test(f.rel));
const jsFiles = distFiles.filter((f) => f.rel.endsWith('.js') && f.rel !== 'sw.js');
const singleBytes = fs.statSync(SINGLE_FILE).size;
const BUDGET = 3e6; // the brief: "Total download under about 3 MB"
const mainJsGz = gzipSize(path.join(DIST, mainJs.rel));
const cssGz = mainCss ? gzipSize(path.join(DIST, mainCss.rel)) : 0;
const distGz = distFiles.reduce((s, f) => s + (/\.(js|css|html|svg|webmanifest|json)$/.test(f.rel) ? gzipSize(path.join(DIST, f.rel)) : f.bytes), 0);
const singleGz = gzipSize(SINGLE_FILE);
line(distTotal < BUDGET, 'dist/ total is under about 3 MB (the brief’s limit)', `${MB(distTotal)} in ${distFiles.length} files, as stored. Sent with gzip (text files squeezed, pictures as they are): ${kB(distGz)}`);
info('Biggest files in dist/', distFiles.slice(0, 5).map((f) => `${f.rel} ${kB(f.bytes)}`).join('; '));
info('Main script', `${mainJs.rel}: ${kB(mainJs.bytes)} as stored, ${kB(mainJsGz)} with gzip. It is ${jsFiles.length === 1 ? 'the only script file' : `one of ${jsFiles.length} script files`}`);
if (mainCss) info('Styles', `${mainCss.rel}: ${kB(mainCss.bytes)} as stored, ${kB(cssGz)} with gzip`);
line(singleBytes < BUDGET, 'The single file is under about 3 MB', `${path.basename(SINGLE_FILE)}: ${MB(singleBytes)} as stored, ${kB(singleGz)} with gzip`);
const buildAge = Math.round((Date.now() - fs.statSync(path.join(DIST, 'index.html')).mtimeMs) / 60000);
info('Build tested', `${built ? 'built by this run' : `the dist/ already there, made ${buildAge} min before this run`}; app version ${pkg.version}`);
// is the build older than the code it was made from?
{
  const built0 = fs.statSync(path.join(DIST, 'index.html')).mtimeMs;
  const newer = [];
  for (const dir of ['src', 'spec', 'public']) for (const f of walkFiles(path.join(ROOT, dir))) if (fs.statSync(path.join(ROOT, dir, f.rel)).mtimeMs > built0 + 1000 && !/\.test\.js$/.test(f.rel)) newer.push(`${dir}/${f.rel}`);
  for (const f of ['index.html', 'vite.config.js']) if (fs.statSync(path.join(ROOT, f)).mtimeMs > built0 + 1000) newer.push(f);
  line(newer.length === 0, 'The build is not older than the code', newer.length ? `${newer.length} file(s) changed after the build (${newer.slice(0, 5).join(', ')}): run with --build` : 'no source file is newer than dist/index.html');
}

// service worker list against the files really in dist/
{
  const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
  const m = /const FILES = (\[[\s\S]*?\]);/.exec(sw);
  const listed = m ? JSON.parse(m[1]).map((u) => decodeURIComponent(u.replace(/^\.\//, ''))) : [];
  const need = distFiles.map((f) => f.rel).filter((f) => f !== 'sw.js');
  const missing = need.filter((f) => !listed.includes(f));
  const extra = listed.filter((f) => f !== '' && !need.includes(f));
  line(!!m && missing.length === 0 && extra.length === 0, 'The service worker’s list names every built file', m ? `${listed.length} addresses listed ("./" and ${listed.length - 1} files); ${need.length} files in dist/ besides sw.js; missing: ${missing.join(', ') || 'none'}; listed but not there: ${extra.join(', ') || 'none'}` : 'could not read the list in dist/sw.js');
}

// ------------------------------------------------------------------- browser
const { chromium } = await loadPlaywright();
const { browser, args: launchArgs } = await launchChromium(chromium);
const machine = `hidden Chromium ${browser.version()} on this build machine${launchArgs.length ? ' (software WebGL)' : ''}, ${PHONE.width} x ${PHONE.height} at device scale factor ${SCALE}`;
const PHONE_CTX = { viewport: PHONE, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true };

/** Remember when the first model was drawn, measured in the page from the start of navigation. */
const READY_PROBE = () => {
  window.addEventListener('spring-app-ready', () => {
    window.__qaReadyAt = performance.now();
  });
};
async function loadTiming(page) {
  return page.evaluate(() => {
    const fcp = performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint');
    return { ready: window.__qaReadyAt, fcp: fcp ? fcp.startTime : null, firstModelMs: window.__app.firstModelMs };
  });
}

/** Record every request a browser profile makes. */
function recordRequests(context, list) {
  context.on('request', (req) => {
    let worker = false;
    try {
      worker = !!req.serviceWorker();
    } catch (e) {
      worker = false;
    }
    list.push({ req, url: req.url(), method: req.method(), type: req.resourceType(), byWorker: worker, phase, failed: '' });
  });
  context.on('requestfailed', (req) => {
    const rec = list.find((r) => r.req === req);
    if (rec) rec.failed = (req.failure() || {}).errorText || 'failed';
  });
}
const isLocalData = (u) => /^(data|blob|about|chrome-extension|devtools):/i.test(u);

const tapOne = async (page, sel) => {
  const loc = typeof sel === 'string' ? page.locator(sel) : sel;
  const n = await loc.count();
  if (n !== 1) throw new Error(`Expected one control for ${sel}, found ${n}`);
  await loc.tap();
};

/** A first visit opens the "How to use" card by itself. Check that, and put it away with "Got it" (it is a modal card: nothing behind it can be tapped). */
async function firstVisitCard(page, tag) {
  const open = await page.evaluate(() => {
    const d = document.querySelector('dialog.dlg-help[open]');
    return d ? { intro: d.dataset.intro, title: d.querySelector('.help-title').textContent.trim() } : null;
  });
  if (open) {
    await tapOne(page, '.dlg-help .help-ok');
    await sleep(250);
  }
  const still = await page.evaluate(() => !!document.querySelector('dialog.dlg-help[open]'));
  line(!!open && open.intro === 'yes' && !still, `${tag}: on the first visit the "How to use" card opens by itself, and "Got it" closes it`, open ? `card "${open.title}" was open over the first view; after "Got it" it is ${still ? 'STILL open' : 'closed'}` : 'the card was not open');
}

/** The help card, opened with the "?" while the network is cut. */
async function helpOffline(page, tag, shotName) {
  try {
    await tapOne(page, '.helpbtn');
    await page.waitForSelector('dialog.dlg-help[open]', { timeout: 4000 });
    await sleep(150);
    await tapOne(page, '.dlg-help details[data-section="offline"] > summary');
    await sleep(150);
    const card = await page.evaluate(() => {
      const d = document.querySelector('dialog.dlg-help[open]');
      const sec = d.querySelector('details[data-section="offline"]');
      sec.scrollIntoView({ block: 'start' });
      return {
        title: d.querySelector('.help-title').textContent.trim(),
        headings: [...d.querySelectorAll('details.help-sec > summary')].map((x) => x.textContent.trim()),
        lines: [...d.querySelectorAll('details.help-sec li')].length,
        noSignal: [...sec.querySelectorAll('li')].map((li) => li.textContent.trim().replace(/\s+/g, ' ')),
      };
    });
    await sleep(150);
    await page.screenshot({ path: path.join(QA_DIR, shotName) });
    await tapOne(page, '.dlg-help .help-ok');
    await sleep(250);
    const closed = await page.evaluate(() => !document.querySelector('dialog.dlg-help[open]'));
    const want = spec.help.sections.map((x) => x.title);
    const ok = card.title === spec.help.title && JSON.stringify(card.headings) === JSON.stringify(want) && card.lines >= 30 && card.noSignal.length > 0 && closed;
    line(ok, `${tag}: the "?" opens the "How to use" card with the network off, and "Got it" closes it`, `card "${card.title}", ${card.headings.length} headings, ${card.lines} lines of text; under "${want[want.length - 1]}" it says: ${card.noSignal.join(' / ')}; ${closed ? 'closed again' : 'did NOT close'}`);
  } catch (e) {
    line(false, `${tag}: the "?" opens the "How to use" card with the network off, and "Got it" closes it`, String((e && e.message) || e).split('\n')[0]);
  }
}

/** The three features, driven with the real controls. Each must leave a drawn model. */
async function driveThree(page, tag, shotPrefix) {
  const out = [];
  const attempt = async (name, fn) => {
    try {
      const detail = await fn();
      out.push({ name, ok: true, detail });
    } catch (e) {
      out.push({ name, ok: false, detail: String((e && e.message) || e).split('\n')[0] });
    }
  };
  await attempt('a view button ("Top")', async () => {
    await tapOne(page, page.locator('.seg-views .seg-btn', { hasText: /^Top$/ }));
    const s = await settle(page);
    const dir = await page.evaluate(() => window.__viewer.state.dir);
    if (dir !== 'top') throw new Error(`the viewer reports view "${dir}" after "Top"`);
    await page.screenshot({ path: path.join(QA_DIR, `${shotPrefix}-1-top-view.png`) });
    return `view is "top", canvas drawn (${s.colours} colours in the sample)`;
  });
  await attempt('a section ("Lengthwise")', async () => {
    await tapOne(page, '.tab[data-tab="sections"]');
    await tapOne(page, page.locator('.mode-btn', { has: page.locator('.mode-label', { hasText: /^Lengthwise$/ }) }));
    await settle(page);
    await tapOne(page, '.sheet-close');
    await tapOne(page, page.locator('.seg-views .seg-btn', { hasText: /^3D$/ }));
    const s = await settle(page);
    const mode = await page.evaluate(() => window.__viewer.state.section.mode);
    if (mode !== 'length') throw new Error(`the viewer reports section "${mode}" after "Lengthwise"`);
    await page.screenshot({ path: path.join(QA_DIR, `${shotPrefix}-2-lengthwise-cut.png`) });
    return `section is "length", canvas drawn (${s.colours} colours)`;
  });
  await attempt('a build step (Start, then Next three times)', async () => {
    await tapOne(page, '.tab[data-tab="steps"]');
    // a step may already be on screen (remembered from before the reload): go to the list's start
    if (await page.evaluate(() => !!window.__app.stepId)) {
      await tapOne(page, page.locator('.sheet-fixed .step-nav .btn', { hasText: 'Step list' }));
      await tapOne(page, page.locator('.step-item', { hasText: steps[0].name }).first());
    } else await tapOne(page, '.panel-steps .btn-block');
    for (let i = 0; i < 3; i++) {
      await tapOne(page, '.sheet-fixed .step-nav .btn-primary');
      await settle(page, { min: 200 });
    }
    const s = await settle(page);
    const id = await page.evaluate(() => window.__app.stepId);
    if (id !== steps[3].id) throw new Error(`the app is on step ${id}, expected ${steps[3].id}`);
    await page.screenshot({ path: path.join(QA_DIR, `${shotPrefix}-3-build-step.png`) });
    return `step ${id} ("${steps[3].name}") on screen, canvas drawn (${s.colours} colours)`;
  });
  for (const r of out) line(r.ok, `${tag}: ${r.name} works and the model is drawn`, r.detail);
  return out.every((r) => r.ok);
}

/** Set a view, switches and a site value with the real controls. */
async function setThings(page) {
  await tapOne(page, page.locator('.seg-zoom .seg-btn', { hasText: 'Whole site' }));
  await settle(page);
  await tapOne(page, page.locator('.seg-views .seg-btn', { hasText: /^Side$/ }));
  await settle(page);
  // turn the model by hand, so the remembered view is not just a named one
  const vp = page.viewportSize();
  await page.mouse.move(vp.width * 0.5, vp.height * 0.55);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(vp.width * 0.5 + i * 9, vp.height * 0.55 - i * 4);
  await page.mouse.up();
  await settle(page);
  await tapOne(page, '.pill-dimensions');
  await tapOne(page, '.pill-frost');
  await tapOne(page, '.pill-see');
  await tapOne(page, '.tab[data-tab="sections"]');
  await tapOne(page, page.locator('.mode-btn', { has: page.locator('.mode-label', { hasText: /^Level$/ }) }));
  await tapOne(page, '.tab[data-tab="layers"]');
  const helper = page.locator('.helper-row label.sw', { hasText: '6 ft person' });
  await helper.scrollIntoViewIfNeeded();
  await tapOne(page, helper);
  await tapOne(page, '.tab[data-tab="site"]');
  // My site keeps its values in folded groups: open the two that hold the values changed here
  for (const id of ['boxDistance', 'coverDepth']) {
    const closed = await page.evaluate((sel) => {
      const d = document.querySelector(sel).closest('details');
      return !!d && !d.open;
    }, `.vrow[data-id="${id}"]`);
    if (closed) {
      const sum = page.locator(`details:has(> .vrows .vrow[data-id="${id}"]) > summary`);
      await sum.scrollIntoViewIfNeeded();
      await tapOne(page, sum);
      await sleep(150);
    }
  }
  const plus = page.locator('.vrow[data-id="boxDistance"] .nudge').nth(1);
  await plus.scrollIntoViewIfNeeded();
  await tapOne(page, plus);
  await sleep(150);
  await tapOne(page, plus);
  const minus = page.locator('.vrow[data-id="coverDepth"] .nudge').first();
  await minus.scrollIntoViewIfNeeded();
  await tapOne(page, minus);
  await settle(page);
  await tapOne(page, '.sheet-close');
  await settle(page);
  await sleep(1300); // the app saves a moment after the last change (camera 300 ms, then storage 400 ms)
}

/** What the app shows and holds right now, read from the controls and from the app. */
async function readThings(page) {
  return page.evaluate(() => {
    const app = window.__app;
    const pressed = (sel) => {
      const el = document.querySelector(sel);
      return el ? el.getAttribute('aria-pressed') === 'true' : null;
    };
    const zoomBtn = [...document.querySelectorAll('.seg-zoom .seg-btn')].find((b) => b.getAttribute('aria-pressed') === 'true');
    const text = (sel) => {
      const el = document.querySelector(sel);
      return el ? el.textContent.trim() : null;
    };
    const cam = app.viewer.getCamera();
    const nums = [];
    const walk = (v) => {
      if (typeof v === 'number') nums.push(Math.round(v * 1000) / 1000);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.keys(v).sort().forEach((k) => walk(v[k]));
    };
    walk(cam);
    const sel = document.querySelector('select[aria-label="Site"]');
    return {
      'zoom button pressed': zoomBtn ? zoomBtn.textContent.trim() : null,
      'camera (position, target, turned by hand)': JSON.stringify(nums) + (cam.moved ? ' by hand' : ' named view'),
      'Dimensions switch': pressed('.pill-dimensions'),
      'Frost switch': pressed('.pill-frost'),
      'See-through switch': pressed('.pill-see'),
      'Water switch': pressed('.pill-water'),
      'section in the viewer': app.viewer.state.section.mode,
      '6 ft person helper': !!app.viewer.state.overlays.person,
      'site selected': sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.trim() : null,
      'box distance shown in My site': text('.vrow[data-id="boxDistance"] .vrow-value-text'),
      'box distance the model draws (ft)': app.site.boxDistance,
      'cover depth shown in My site': text('.vrow[data-id="coverDepth"] .vrow-value-text'),
      'cover depth the model draws (ft)': app.site.coverDepth,
      'storage usable': app.storageOk,
    };
  });
}
function compareThings(tag, before, after, defaults) {
  const diff = Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  const moved = Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(defaults[k]));
  line(
    diff.length === 0 && moved.length >= 9,
    `${tag}: the last view, the switches and the site values are the same after the reload`,
    diff.length
      ? `changed by the reload: ${diff.map((k) => `${k}: ${JSON.stringify(before[k])} became ${JSON.stringify(after[k])}`).join('; ')}`
      : `${moved.length} things were set away from their defaults and all came back: ${moved.map((k) => `${k} = ${typeof before[k] === 'string' && before[k].length > 40 ? 'same numbers' : JSON.stringify(before[k])}`).join('; ')}`,
  );
}

// ================================================================== (a) PWA
section = 'Installable app (dist/, service worker)';
console.log('\nInstallable app (PWA)');
let server = await serveDir(DIST, PORT);
const origin = server.origin;
const pwaRequests = [];
try {
  // -- time to the first drawn model, first visit (nothing saved yet), three fresh profiles
  phase = 'pwa first visits (timing)';
  const cold = [];
  const coldFcp = [];
  for (let i = 0; i < 3; i++) {
    const c = await browser.newContext(PHONE_CTX);
    await c.addInitScript(READY_PROBE);
    const p = await c.newPage();
    watchPage(p, sink, { tag: () => phase });
    await p.goto(`${origin}/`);
    await waitReady(p);
    await settle(p);
    const t = await loadTiming(p);
    cold.push(t.ready);
    if (t.fcp !== null) coldFcp.push(t.fcp);
    await c.close();
  }
  line(median(cold) < 3000, 'First visit: from navigation to the first drawn model in under about 3 s (the brief’s aim for a phone)', `${spread(cold)} on ${machine}. This is NOT a phone: see the slowed-down line below and try it on the Pixel`);
  if (coldFcp.length) info('First visit: the shell (title bar, "Loading the model…") is painted after', spread(coldFcp));

  // -- the profile used for everything else
  phase = 'pwa first visit';
  const context = await browser.newContext(PHONE_CTX);
  await context.addInitScript(READY_PROBE);
  recordRequests(context, pwaRequests);
  let page = await context.newPage();
  watchPage(page, sink, { tag: () => phase, ignoreFailed: () => phase.includes('offline') });
  await page.goto(`${origin}/`);
  await waitReady(page);
  await settle(page);
  await firstVisitCard(page, 'Installable app');
  const defaults = await readThings(page);

  // service worker in control
  const tSw = Date.now();
  const controlled = await page
    .waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  const swInfo = controlled ? await page.evaluate(async () => ({ script: navigator.serviceWorker.controller.scriptURL, state: navigator.serviceWorker.controller.state, scope: (await navigator.serviceWorker.ready).scope })) : null;
  line(controlled, 'The service worker takes control of the page on the first visit (no second visit needed)', controlled ? `${swInfo.script.replace(origin, '')}, scope ${swInfo.scope.replace(origin, '') || '/'}, in control ${Date.now() - tSw} ms after the model was drawn` : 'no controller after 20 s');
  // what is saved on the device
  const saved = await page.evaluate(async () => {
    const out = [];
    for (const name of await caches.keys()) {
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        const res = await c.match(req);
        const buf = res ? await res.clone().arrayBuffer() : new ArrayBuffer(0);
        out.push({ cache: name, url: req.url, bytes: buf.byteLength, status: res ? res.status : 0 });
      }
    }
    return out;
  });
  const need = distFiles.map((f) => f.rel).filter((f) => f !== 'sw.js');
  const savedRel = saved.map((s) => s.url.replace(`${origin}/`, ''));
  const notSaved = need.filter((f) => !savedRel.includes(f));
  const wrongSize = saved.filter((s) => {
    const rel = s.url.replace(`${origin}/`, '') || 'index.html';
    const f = distFiles.find((d) => d.rel === rel);
    return s.status !== 200 || (f && f.bytes !== s.bytes);
  });
  line(saved.length > 0 && notSaved.length === 0 && wrongSize.length === 0, 'Every built file is saved on the device after the first visit', `${saved.length} entries in the cache "${saved[0] ? saved[0].cache : ''}", ${kB(saved.reduce((s, x) => s + x.bytes, 0))}; not saved: ${notSaved.join(', ') || 'none'}; wrong size or answer: ${wrongSize.map((s) => s.url).join(', ') || 'none'}`);

  // installability, as far as Chromium can tell without a phone
  try {
    const cdp = await context.newCDPSession(page);
    const man = await cdp.send('Page.getAppManifest');
    const inst = await cdp.send('Page.getInstallabilityErrors');
    const errs = (inst.installabilityErrors || []).map((e) => e.errorId);
    const manErrs = (man.errors || []).map((e) => e.message);
    const data = man.data ? JSON.parse(man.data) : null;
    line(!!data && manErrs.length === 0, 'Chromium reads the web app manifest with no errors', data ? `name "${data.name}", short name "${data.short_name}", display "${data.display}", start "${data.start_url}", ${data.icons.length} icons; manifest errors: ${manErrs.join('; ') || 'none'}` : 'no manifest found');
    // headless Chromium has no install prompt of its own: some error ids only say that
    const real = errs.filter((e) => !/^(in-incognito|not-from-secure-origin|pipeline-restarted)$/.test(e));
    line(real.length === 0, 'Chromium reports nothing that would block "Install app"', `installability errors: ${errs.join(', ') || 'none'}. This is the desktop engine’s own check; the install on the Android phone itself is NOT tested here`);
    await cdp.detach();
  } catch (e) {
    info('Installability check', `could not be run: ${String(e.message).split('\n')[0]}`);
  }
  // the icons the manifest names are real pictures of the stated size
  {
    const man = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
    const bad = [];
    for (const ic of man.icons || []) {
      const f = path.join(DIST, ic.src);
      if (!fs.existsSync(f)) {
        bad.push(`${ic.src} missing`);
        continue;
      }
      if (ic.type === 'image/png') {
        const b = fs.readFileSync(f);
        const w = b.readUInt32BE(16);
        const h2 = b.readUInt32BE(20);
        if (`${w}x${h2}` !== ic.sizes) bad.push(`${ic.src} is ${w}x${h2}, manifest says ${ic.sizes}`);
      }
    }
    const has192 = (man.icons || []).some((i) => i.sizes === '192x192');
    const has512 = (man.icons || []).some((i) => i.sizes === '512x512');
    const mask = (man.icons || []).some((i) => /maskable/.test(i.purpose || ''));
    line(bad.length === 0 && has192 && has512, 'The manifest’s icons exist and are the stated size (192 and 512 px needed by Android)', `${(man.icons || []).map((i) => `${i.src} ${i.sizes} ${i.purpose || ''}`).join('; ')}${mask ? '' : '; no maskable icon'}${bad.length ? `; wrong: ${bad.join('; ')}` : ''}`);
  }

  // -- (d) set things, reload with the network still there
  phase = 'pwa set things';
  await setThings(page);
  const before = await readThings(page);
  phase = 'pwa reload online';
  const nBefore = pwaRequests.length;
  await page.reload();
  await waitReady(page);
  await settle(page);
  const afterOnline = await readThings(page);
  compareThings('Online reload', before, afterOnline, defaults);
  const warm = [(await loadTiming(page)).ready];
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await waitReady(page);
    await settle(page);
    warm.push((await loadTiming(page)).ready);
  }
  info('Later visits (files answered by the service worker): navigation to the first drawn model', `${spread(warm)} on the same machine`);
  const reloadReqs = pwaRequests.slice(nBefore).filter((r) => !isLocalData(r.url));
  const serverHitsBefore = server.log.length;

  // -- (a) cut the network: the browser is set offline AND the server is stopped
  phase = 'pwa offline';
  await context.setOffline(true);
  await server.close();
  server = null;
  const nOffline = pwaRequests.length;
  let offlineOk = true;
  try {
    await page.reload({ timeout: 30000 });
    await waitReady(page, 30000);
    const s = await settle(page);
    const t = await loadTiming(page);
    line(true, 'Offline (browser set offline and the server stopped): the page reloads and the model is drawn', `first drawn model ${ms(t.ready)} after navigation; canvas drawn (${s.colours} colours in the sample)`);
  } catch (e) {
    offlineOk = false;
    line(false, 'Offline (browser set offline and the server stopped): the page reloads and the model is drawn', String(e.message).split('\n')[0]);
  }
  if (offlineOk) {
    const afterOffline = await readThings(page);
    compareThings('Offline reload', before, afterOffline, defaults);
    await page.screenshot({ path: path.join(QA_DIR, '11-01-offline-pwa-0-after-reload.png') });
    // opened fresh, as from the home screen icon: a new tab in the same profile, still offline
    phase = 'pwa offline, opened fresh';
    await page.close();
    page = await context.newPage();
    watchPage(page, sink, { tag: () => phase, ignoreFailed: () => true });
    try {
      await page.goto(`${origin}/`, { timeout: 30000 });
      await waitReady(page, 30000);
      await settle(page);
      const t = await loadTiming(page);
      line(true, 'Offline: the app opens fresh from its address (a new tab, as from the home screen icon)', `first drawn model ${ms(t.ready)} after navigation`);
    } catch (e) {
      offlineOk = false;
      line(false, 'Offline: the app opens fresh from its address (a new tab, as from the home screen icon)', String(e.message).split('\n')[0]);
    }
  }
  if (offlineOk) {
    phase = 'pwa offline, three features';
    await driveThree(page, 'Offline', '11-01-offline-pwa');
    await helpOffline(page, 'Offline', '11-01-offline-pwa-4-help-card.png');
  }

  // -- (c) where did the requests go
  const all = pwaRequests.filter((r) => !isLocalData(r.url));
  const foreign = all.filter((r) => new URL(r.url).origin !== origin);
  line(foreign.length === 0, 'No request left the app’s own address, online or offline', `${all.length} requests recorded over the whole session (first visit, reloads, offline), ${all.filter((r) => r.byWorker).length} of them made by the service worker to save the files; to other addresses: ${foreign.length ? [...new Set(foreign.map((r) => r.url))].slice(0, 6).join(', ') : '0'}`);
  const offReqs = pwaRequests.slice(nOffline).filter((r) => !isLocalData(r.url));
  const rel = (u) => u.replace(origin, '') || '/';
  const offFailed = offReqs.filter((r) => r.failed);
  // the browser itself looks for a newer sw.js when the app is opened; offline that look fails, and the saved worker carries on
  const offBroken = offFailed.filter((r) => !/\/sw\.js$/.test(r.url));
  line(offReqs.length > 0 && offBroken.length === 0, 'Offline, every file the app asked for was answered from the copy saved on the device', `${offReqs.length} requests while offline, to ${[...new Set(offReqs.map((r) => rel(r.url)))].join(', ')}; failed: ${offFailed.length ? offFailed.map((r) => `${rel(r.url)} (${r.failed})`).join(', ') : 'none'}${offFailed.length && !offBroken.length ? ' (only the browser’s own look for a newer sw.js, which cannot succeed offline and does no harm)' : ''}. The server was stopped, so nothing else could have answered`);
  info('What the local test server answered before it was stopped', `${serverHitsBefore} requests in all. Addresses the app asked for over the whole session: ${[...new Set(pwaRequests.filter((r) => !isLocalData(r.url)).map((r) => r.url.replace(origin, '') || '/'))].join(', ')}. On a reload with the service worker in control the page asked for ${[...new Set(reloadReqs.map((r) => r.url.replace(origin, '') || '/'))].length} addresses`);
  await context.close();
} catch (e) {
  line(false, 'The installable-app test ran to its end', String((e && e.stack) || e).split('\n').slice(0, 2).join(' '));
}
if (server) await server.close();

// A rough stand-in for a slower device: the same first visit with the processor slowed 4 times.
section = 'Installable app (dist/, service worker)';
try {
  phase = 'pwa slowed';
  const s2 = await serveDir(DIST, PORT);
  const c = await browser.newContext(PHONE_CTX);
  await c.addInitScript(READY_PROBE);
  const p = await c.newPage();
  watchPage(p, sink, { tag: () => phase });
  const cdp = await c.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.goto(`${s2.origin}/`);
  await waitReady(p, 120000);
  const t = await loadTiming(p);
  info('First visit with the processor slowed 4 times (a rough stand-in for a slower device, not a measurement of the Pixel)', `first drawn model ${ms(t.ready)} after navigation; building the first model took ${t.firstModelMs} ms of that`);
  await c.close();
  await s2.close();
} catch (e) {
  info('Slowed-down first visit', `could not be run: ${String(e.message).split('\n')[0]}`);
}

// ========================================================== (b) single file
section = 'Single file (spring-collection-3d-offline.html, opened from disk)';
console.log('\nSingle file');
const fileUrl = pathToFileURL(SINGLE_FILE).href;
const fileRequests = [];
try {
  phase = 'single file';
  // a fresh profile that is offline from the first moment; no server is running at all
  const context = await browser.newContext({ ...PHONE_CTX, offline: true });
  await context.addInitScript(READY_PROBE);
  recordRequests(context, fileRequests);
  const page = await context.newPage();
  watchPage(page, sink, { tag: () => phase });
  // a second, lower-level record of what the page asks the network for
  const cdp = await context.newCDPSession(page);
  const cdpUrls = [];
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', (e) => cdpUrls.push(e.request.url));

  const times = [];
  await page.goto(fileUrl);
  await waitReady(page);
  const s = await settle(page);
  times.push((await loadTiming(page)).ready);
  const flags = await page.evaluate(async () => ({
    single: window.__SINGLE_FILE__ === true,
    protocol: location.protocol,
    storageOk: window.__app.storageOk,
    workers: 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations().then((r) => r.length).catch(() => 0) : 0,
    scripts: [...document.querySelectorAll('script[src], link[rel="stylesheet"], link[rel="manifest"], img[src]')].map((el) => el.src || el.href).filter((u) => !/^data:/.test(u)),
  }));
  line(flags.single && flags.protocol === 'file:', 'Opened by its file:// address in a browser profile that is offline from the start, with no server running: the model is drawn', `canvas drawn (${s.colours} colours in the sample); the page refers to ${flags.scripts.length} other files; service workers registered: ${flags.workers}`);
  line(flags.storageOk === true, 'The single file can save on the device (browser storage works for a file:// page in Chromium)', flags.storageOk ? 'storage usable' : 'storage NOT usable: settings would be lost when the file is closed');
  await firstVisitCard(page, 'Single file');
  const defaults = await readThings(page);
  await setThings(page);
  const before = await readThings(page);
  await page.reload();
  await waitReady(page);
  await settle(page);
  times.push((await loadTiming(page)).ready);
  const after = await readThings(page);
  compareThings('Single file, reload', before, after, defaults);
  await page.screenshot({ path: path.join(QA_DIR, '11-02-offline-single-file-0-after-reload.png') });
  await driveThree(page, 'Single file', '11-02-offline-single-file');
  await helpOffline(page, 'Single file', '11-02-offline-single-file-4-help-card.png');
  await page.reload();
  await waitReady(page);
  await settle(page);
  times.push((await loadTiming(page)).ready);
  line(median(times) < 3000, 'Single file: from navigation to the first drawn model in under about 3 s', `${spread(times)} on ${machine}. Not a phone`);

  const reqs = fileRequests.filter((r) => !isLocalData(r.url));
  const http = [...reqs.map((r) => r.url), ...cdpUrls].filter((u) => /^(https?|wss?|ftp):/i.test(u));
  const others = [...new Set([...reqs.map((r) => r.url), ...cdpUrls].filter((u) => !isLocalData(u) && u !== fileUrl))];
  line(http.length === 0, 'The single file makes zero http requests', `${reqs.length} requests recorded by the browser driver and ${cdpUrls.filter((u) => !isLocalData(u)).length} by the lower-level network record, over three loads and all the tapping; http or https: ${http.length ? [...new Set(http)].slice(0, 6).join(', ') : '0'}`);
  line(others.length === 0, 'The single file asks for nothing but itself', others.length ? `also asked for: ${others.slice(0, 6).join(', ')}` : `the only address requested was the file itself (${reqs.length} times: once per load)`);
  await context.close();
} catch (e) {
  line(false, 'The single-file test ran to its end', String((e && e.stack) || e).split('\n').slice(0, 2).join(' '));
}
// the text of the file itself: nothing in it may point at another address to load
{
  const html = fs.readFileSync(SINGLE_FILE, 'utf8');
  const loads = [...html.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*["'](?!data:|#)([^"']+)["']/gi)].map((m) => m[1]);
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/i.exec(html);
  line(loads.length === 0 && !!csp && /default-src 'none'/.test(csp[1]), 'The single file’s own text loads no other file, and its page rule forbids it', `tags that load another address: ${loads.length}; page rule (Content-Security-Policy): ${csp ? csp[1].slice(0, 80) + '…' : 'none'}`);
}

await browser.close();

// ---------------------------------------------------------------- not tested
section = 'Not tested here';
info('Install on the Android phone', 'Not tested. No phone here. The manifest, the icons, the service worker and Chromium’s own install check are tested above; "Add to Home screen" on the Pixel itself still has to be tried by hand');
info('The single file opened from the phone’s Files app', 'Not tested. Android Chrome opens such a file by a content:// address, not file://. Whether it draws there, and whether saving works there, has to be tried on the phone');
info('Speed on the Pixel and on the 2017 MacBook Pro', 'Not measured. The times above are from a hidden browser on the build machine');

// --------------------------------------------------------------------- errors
section = 'Console and page errors during these tests';
const ownNoise = (w) => /GPU stall due to ReadPixels/.test(w.text);
const warnings = sink.warnings.filter((w) => !ownNoise(w));
line(sink.errors.length === 0, 'No console error, page error, failed request or bad answer', sink.errors.length ? sink.errors.slice(0, 8).map((e) => `${e.kind} (${e.where}): ${e.text.split('\n')[0].slice(0, 200)}`).join(' / ') : `0 errors; ${warnings.length} console warnings${warnings.length ? `: ${[...new Set(warnings.map((w) => w.text.split('\n')[0].slice(0, 160)))].slice(0, 5).join(' / ')}` : ''}`);

// ---------------------------------------------------------------------- write
const fails = lines.filter((l) => l.ok === false);
const passes = lines.filter((l) => l.ok === true);
const L = [];
L.push('# Offline report');
L.push('');
L.push(`Made by \`node scripts/qa-offline.mjs\` on ${new Date().toISOString().slice(0, 10)}. Browser: ${machine}.`);
L.push('');
L.push(`**Result: ${fails.length === 0 ? `all ${passes.length} checks pass` : `${fails.length} of ${passes.length + fails.length} checks FAIL`}.** Lines marked "info" are measurements with no pass mark.`);
L.push('');
L.push('How the network was cut: for the installable app the browser was set offline and the test’s own web server was stopped, so nothing but the copy saved on the device could answer. The single file was opened by its file:// address in a browser profile that was offline from the start, with no server running.');
let cur = null;
for (const l of lines) {
  if (l.section !== cur) {
    cur = l.section;
    L.push('');
    L.push(`## ${cur}`);
    L.push('');
    L.push('| Result | What was checked | What was found |');
    L.push('| --- | --- | --- |');
  }
  L.push(`| ${l.ok === null ? 'info' : l.ok ? 'PASS' : '**FAIL**'} | ${l.what.replace(/\|/g, '/')} | ${String(l.detail).replace(/\|/g, '/')} |`);
}
L.push('');
L.push('## Pictures taken offline');
L.push('');
const pics = fs.readdirSync(QA_DIR).filter((f) => /^11-\d\d-offline-.*\.png$/.test(f)).sort();
for (const f of pics) L.push(`- [${f}](${f})`);
L.push('');
fs.writeFileSync(path.join(QA_DIR, 'offline-report.md'), L.join('\n'));
console.log(`\nWrote qa/offline-report.md: ${passes.length} pass, ${fails.length} fail, ${lines.length - passes.length - fails.length} info.`);
if (fails.length) process.exit(1);

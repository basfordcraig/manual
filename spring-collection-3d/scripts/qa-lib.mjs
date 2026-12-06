// Shared helpers for the QA scripts (qa-screenshots.mjs, qa-offline.mjs).
// No dependencies beyond Node itself and the Playwright that is installed on
// the build machine (not in this project).

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = path.join(ROOT, 'dist');
export const QA_DIR = path.join(ROOT, 'qa');
export const SINGLE_FILE = path.join(ROOT, 'spring-collection-3d-offline.html');
export const PHONE = { width: 412, height: 915 };
export const DEFAULT_PORT = 4301;

// ------------------------------------------------------------------ playwright
/** Playwright is installed once on the machine, not in this project. Find it wherever it is. */
export async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch (e) {
    /* not next to this project: look in the machine-wide folders */
  }
  const dirs = [];
  for (const d of String(process.env.NODE_PATH || '').split(path.delimiter)) if (d) dirs.push(d);
  try {
    dirs.push(execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  } catch (e) {
    /* npm not on the path */
  }
  for (const dir of dirs) {
    try {
      const require = createRequire(path.join(dir, 'x.js'));
      return require('playwright');
    } catch (e) {
      /* try the next folder */
    }
  }
  try {
    return createRequire(import.meta.url)('playwright'); // honours NODE_PATH
  } catch (e) {
    throw new Error('Playwright was not found on this machine. The QA scripts need it (it is not a dependency of the app).');
  }
}

/** Launch Chromium. Plain launch first; if WebGL does not come up, the software renderer. */
export async function launchChromium(chromium) {
  const SOFT = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  for (const args of [[], SOFT]) {
    const browser = await chromium.launch({ args });
    const page = await browser.newPage();
    const ok = await page.evaluate(() => {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    });
    await page.close();
    if (ok) return { browser, args };
    await browser.close();
  }
  throw new Error('Chromium started, but WebGL did not come up, even with the software renderer.');
}

// ---------------------------------------------------------------------- build
export function ensureBuild({ force = false } = {}) {
  const have = fs.existsSync(path.join(DIST, 'index.html')) && fs.existsSync(SINGLE_FILE);
  if (have && !force) return false;
  console.log(force ? 'Building (asked for with --build)…' : 'dist/ or the single file is missing: running "npm run build"…');
  execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  return true;
}

// --------------------------------------------------------------- static server
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

/**
 * A tiny static file server for one folder, on 127.0.0.1.
 * Tries `port` first and takes any free port if that one is in use.
 * -> { origin, port, log: [{ method, url, status }], close() }
 */
export async function serveDir(dir, port = DEFAULT_PORT) {
  const base = path.resolve(dir);
  const log = [];
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    const done = (status, headers, body) => {
      log.push({ method: req.method, url: req.url, status });
      res.writeHead(status, { 'Cache-Control': 'no-cache', ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch (e) {
      return done(400, { 'Content-Type': 'text/plain' }, 'Bad request');
    }
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(base, rel);
    if (file !== base && !file.startsWith(base + path.sep)) return done(403, { 'Content-Type': 'text/plain' }, 'Forbidden');
    fs.readFile(file, (err, buf) => {
      if (err) return done(404, { 'Content-Type': 'text/plain' }, 'Not found');
      done(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': buf.length }, buf);
    });
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  const listen = (p) =>
    new Promise((resolve, reject) => {
      const onErr = (e) => reject(e);
      server.once('error', onErr);
      server.listen(p, '127.0.0.1', () => {
        server.off('error', onErr);
        resolve();
      });
    });
  try {
    await listen(port);
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    await listen(0); // any free port
  }
  const actual = server.address().port;
  return {
    origin: `http://127.0.0.1:${actual}`,
    port: actual,
    log,
    /** Stop answering: the listening socket is closed and every open connection is cut. */
    close: () =>
      new Promise((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
}

// ------------------------------------------------------------- page watching
/**
 * Collects everything that should make a QA run fail: console errors, page
 * errors, requests that failed and answers of 400 or more.
 * `ignoreFailed(url)` lets the offline script skip failures it causes on purpose.
 */
export function watchPage(page, sink, { tag = '', ignoreFailed = () => false } = {}) {
  const where = () => (typeof tag === 'function' ? tag() : tag);
  page.on('console', (msg) => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error') sink.errors.push({ kind: 'console error', where: where(), text });
    else if (type === 'warning') sink.warnings.push({ kind: 'console warning', where: where(), text });
  });
  page.on('pageerror', (err) => sink.errors.push({ kind: 'page error', where: where(), text: String((err && err.stack) || err) }));
  page.on('crash', () => sink.errors.push({ kind: 'page crash', where: where(), text: 'The page crashed.' }));
  page.on('requestfailed', (req) => {
    if (ignoreFailed(req.url())) return;
    sink.errors.push({ kind: 'request failed', where: where(), text: `${req.url()} (${(req.failure() || {}).errorText || 'failed'})` });
  });
  page.on('response', (res) => {
    if (res.status() >= 400) sink.errors.push({ kind: 'bad answer', where: where(), text: `${res.status()} ${res.url()}` });
  });
}
export const newSink = () => ({ errors: [], warnings: [] });

// ---------------------------------------------------------- waiting for the app
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { sleep };

/** Wait for the app's first model (the 'spring-app-ready' moment). */
export async function waitReady(page, timeout = 60000) {
  await page.waitForFunction(() => window.__app && window.__app.ready === true && window.__viewer, null, { timeout });
}

/**
 * Wait until the picture is finished: no model being built, no camera move
 * under way, no pending debounce; then draw one more frame and check, in the
 * page, that the 3D canvas really holds a picture (not one flat colour).
 * -> { colours, busy, building, contextLost, webgl }
 */
export async function settle(page, { min = 320, timeout = 30000, needPicture = true } = {}) {
  await sleep(min); // the app debounces a slider change (170 ms) and a model build (16 ms)
  const t0 = Date.now();
  let calm = 0;
  let last = null;
  while (Date.now() - t0 < timeout) {
    last = await page.evaluate(() => {
      const app = window.__app;
      const v = window.__viewer;
      const root = document.getElementById('app');
      const s = (v && v.state) || {};
      return {
        ready: !!(app && app.ready),
        building: !!(root && root.classList.contains('is-building')),
        busy: !!s.busy,
        contextLost: !!s.contextLost,
        webgl: !!(v && v.three),
      };
    });
    if (last.ready && !last.building && !last.busy) calm += 1;
    else calm = 0;
    if (calm >= 3) break;
    await sleep(90);
  }
  if (calm < 3) throw new Error(`The model did not come to rest within ${timeout} ms: ${JSON.stringify(last)}`);
  // one forced frame, read back at once (the drawing buffer is only valid until the browser shows it)
  const pic = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const v = window.__viewer;
        if (!v || !v.three) return resolve({ webgl: false, colours: 0 });
        v.renderNow();
        const gl = v.three.renderer.getContext();
        const w = gl.drawingBufferWidth;
        const h = gl.drawingBufferHeight;
        // one read of the whole frame (a read per sample would stall the graphics card each time)
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const seen = new Set();
        const N = 24;
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < N; j++) {
            const o = 4 * (Math.floor(((j + 0.5) / N) * h) * w + Math.floor(((i + 0.5) / N) * w));
            seen.add((px[o] >> 3) + ',' + (px[o + 1] >> 3) + ',' + (px[o + 2] >> 3));
          }
        }
        // two more frames so the browser has shown what was just drawn (and the labels are placed)
        requestAnimationFrame(() => requestAnimationFrame(() => resolve({ webgl: true, colours: seen.size, w, h })));
      }),
  );
  const out = { ...last, ...pic };
  if (needPicture && out.webgl && out.colours < 3) throw new Error(`The 3D canvas looks empty (only ${out.colours} colour(s) in ${24 * 24} samples).`);
  if (out.contextLost) throw new Error('The WebGL context was lost.');
  return out;
}

// ----------------------------------------------------------------------- sizes
export function walkFiles(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walkFiles(path.join(dir, entry.name), rel));
    else if (entry.isFile()) out.push({ rel, bytes: fs.statSync(path.join(dir, entry.name)).size });
  }
  return out;
}
export const gzipSize = (file) => zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
export const kB = (n) => `${(n / 1000).toFixed(n < 100000 ? 1 : 0)} kB`;
export const MB = (n) => `${(n / 1e6).toFixed(2)} MB`;

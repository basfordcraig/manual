import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
import zlib from 'node:zlib';
import fs from 'node:fs';
export const URL = 'http://127.0.0.1:4315/';
export const OUT = '/home/user/manual/spring-collection-3d/qa/debug/review3/complete/';
export async function open({ width = 412, height = 915, dsf = 1, url = URL, context: ctxOpts = {}, onRequest } = {}) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, hasTouch: true, isMobile: width < 600, ...ctxOpts });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => { requests.push(r.url()); if (onRequest) onRequest(r); });
  await page.goto(url);
  await ready(page);
  return { browser, context, page, errors, requests };
}
export async function ready(page) {
  await page.waitForFunction(() => window.__app && window.__app.ready, null, { timeout: 60000 });
  await settle(page);
}
export async function settle(page, ms = 900) {
  await page.waitForFunction(() => !document.querySelector('#app, body .is-building') || !document.querySelector('.is-building'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(ms);
  await page.evaluate(() => window.__viewer && window.__viewer.renderNow && window.__viewer.renderNow());
  await page.waitForTimeout(80);
}
// decode PNG (8-bit RGBA/RGB, non-interlaced) to raw pixels
export function decodePng(buf) {
  let p = 8; let w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p); const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; }
    if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 0 ? 1 : 4;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp; const out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)); const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0; let v = line[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      cur[x] = v & 255;
    }
    prev = cur;
  }
  return { w, h, bpp, data: out };
}
export function diffCount(a, b, thr = 12) {
  const A = decodePng(a), B = decodePng(b);
  if (A.w !== B.w || A.h !== B.h) return -1;
  let n = 0;
  for (let i = 0; i < A.data.length; i += A.bpp) {
    if (Math.abs(A.data[i] - B.data[i]) > thr || Math.abs(A.data[i + 1] - B.data[i + 1]) > thr || Math.abs(A.data[i + 2] - B.data[i + 2]) > thr) n++;
  }
  return n;
}
export const save = (name, buf) => fs.writeFileSync(OUT + name, buf);

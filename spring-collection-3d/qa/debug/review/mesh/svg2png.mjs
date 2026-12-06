// Render SVG files to PNG with headless chromium. Usage: node svg2png.mjs a.svg b.svg ...
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { const root = execSync('npm root -g').toString().trim(); ({ chromium } = createRequire(path.join(root, 'x.js'))('playwright')); }
const browser = await chromium.launch();
for (const f of process.argv.slice(2)) {
  const svg = fs.readFileSync(f, 'utf8');
  const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svg);
  const w = Math.ceil(Number(m[1])), h = Math.ceil(Number(m[2]));
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:#fff">${svg}</body></html>`);
  const out = f.replace(/\.svg$/, '.png');
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
  console.log('png', path.resolve(out), w, 'x', h);
}
await browser.close();

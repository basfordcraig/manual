// Draws the app icons from one inline SVG and saves them under public/icons/:
//   icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png
// Run by hand when the icon changes (node scripts/make-icons.mjs); the PNG files
// are committed, so a normal build needs no browser. Uses the Playwright that is
// already installed on the build machine; nothing is downloaded.
//
// The picture: a cut through the hillside, in the manual's colours.
// Blue = spring water and water pipes, orange = membrane, dark = cutoff wall,
// green = grass.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'icons');

/** scale < 1 shrinks the picture toward the centre (the safe zone of a maskable icon). */
function iconSvg({ scale = 1, radius = 96 } = {}) {
  const t = scale === 1 ? '' : ` transform="translate(${256 * (1 - scale)} ${256 * (1 - scale)}) scale(${scale})"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${radius}" fill="#e8ebee"/>
  <g${t}>
    <!-- soil cover, mounded -->
    <path d="M40 300 C120 250 190 170 262 168 C330 166 380 250 472 300 L472 420 L40 420 Z" fill="#c8b594"/>
    <!-- grass -->
    <path d="M40 300 C120 250 190 170 262 168 C330 166 380 250 472 300" fill="none" stroke="#6f9f6c" stroke-width="22" stroke-linecap="round"/>
    <!-- second membrane -->
    <path d="M150 262 C200 226 300 226 372 262" fill="none" stroke="#e98a2e" stroke-width="9" stroke-linecap="round" stroke-dasharray="26 12"/>
    <!-- gravel bed -->
    <path d="M150 318 L318 318 L318 392 L122 392 Z" fill="#d3ccbe"/>
    <g fill="none" stroke="#8d877d" stroke-width="5">
      <circle cx="168" cy="344" r="11"/><circle cx="206" cy="368" r="11"/><circle cx="246" cy="342" r="11"/><circle cx="286" cy="370" r="11"/><circle cx="150" cy="374" r="9"/>
    </g>
    <!-- membrane over the gravel and the wall top -->
    <path d="M132 316 L346 316" stroke="#e98a2e" stroke-width="12" stroke-linecap="round"/>
    <!-- cutoff wall, keyed into the tight layer -->
    <rect x="318" y="318" width="26" height="106" fill="#3d434a"/>
    <!-- tight layer -->
    <path d="M40 392 L472 404 L472 452 L40 452 Z" fill="#77726a"/>
    <rect x="318" y="392" width="26" height="34" fill="#3d434a"/>
    <!-- pipe through the wall, open, falling to the box -->
    <path d="M168 372 L318 380 L436 398" fill="none" stroke="#2f7fbe" stroke-width="18" stroke-linecap="round"/>
    <path d="M168 372 L318 380" fill="none" stroke="#e8f3fb" stroke-width="5" stroke-dasharray="6 14" stroke-linecap="round"/>
    <!-- spring box with its lid above ground -->
    <rect x="404" y="286" width="56" height="130" rx="6" fill="#d5d9dd" stroke="#56606b" stroke-width="7"/>
    <rect x="394" y="270" width="76" height="20" rx="6" fill="#8e969e"/>
    <rect x="411" y="362" width="42" height="47" fill="#3aa3ee"/>
  </g>
</svg>
`;
}

/** Playwright is installed once for the whole machine, not in this project. */
async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const places = [...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
    try {
      places.push(execSync('npm root -g', { encoding: 'utf8' }).trim());
    } catch {
      /* npm not on the path: only NODE_PATH is tried */
    }
    for (const dir of places) {
      try {
        const entry = createRequire(path.join(dir, 'x.js')).resolve('playwright');
        const mod = await import(pathToFileURL(entry).href);
        return mod.chromium ? mod : mod.default;
      } catch {
        /* try the next place */
      }
    }
    throw new Error('Playwright was not found. Install it (npm i -g playwright) to redraw the icons; the committed PNG files still work without it.');
  }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'icon.svg'), iconSvg());
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch();
  try {
    const shots = [
      ['icon-192.png', 192, iconSvg()],
      ['icon-512.png', 512, iconSvg()],
      // maskable: full-bleed background, picture inside the middle 80%
      ['icon-maskable-512.png', 512, iconSvg({ scale: 0.72, radius: 0 })],
    ];
    for (const [name, size, svg] of shots) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
      await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
      await page.screenshot({ path: path.join(outDir, name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
      await page.close();
      console.log('wrote', path.relative(root, path.join(outDir, name)));
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

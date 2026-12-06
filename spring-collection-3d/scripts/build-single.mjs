// Writes spring-collection-3d-offline.html: the whole app in ONE file that can be
// copied to a phone and opened with no connection. Run after `vite build`
// (npm run build does this).
//
// It takes dist/index.html and puts the built script and styles inside it.
// The single file makes no requests at all: no service worker, no manifest,
// no icon files (the tab icon is written into the page).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const OUT = path.join(root, 'spring-collection-3d-offline.html');

function fail(msg) {
  console.error(`build-single: ${msg}`);
  process.exit(1);
}

const indexPath = path.join(dist, 'index.html');
if (!fs.existsSync(indexPath)) fail('dist/index.html not found. Run "vite build" first.');
let html = fs.readFileSync(indexPath, 'utf8');

const readDist = (ref) => {
  const clean = ref.replace(/^\.?\//, '').split(/[?#]/)[0];
  const file = path.join(dist, clean);
  if (!fs.existsSync(file)) fail(`the page refers to ${ref}, which is not in dist/`);
  return fs.readFileSync(file, 'utf8');
};
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? (m[2] ?? m[3]) : null;
};

// 1. Styles: every stylesheet link becomes a <style> block.
let cssCount = 0;
html = html.replace(/<link\b[^>]*>/gi, (tag) => {
  const rel = (attr(tag, 'rel') || '').toLowerCase();
  if (rel === 'stylesheet') {
    const css = readDist(attr(tag, 'href'));
    if (/url\(\s*['"]?(?!data:|#)/i.test(css)) fail('the stylesheet refers to another file with url(...); the single file cannot carry it');
    cssCount += 1;
    return `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`;
  }
  // Manifest, icons, preloads: all are separate files, so they go.
  if (rel === 'manifest' || rel.includes('icon') || rel === 'modulepreload' || rel === 'preload') return '';
  return tag;
});

// 2. Script: every script with a src becomes an inline module.
let jsCount = 0;
let jsBytes = 0;
html = html.replace(/<script\b([^>]*)\bsrc\s*=\s*("[^"]*"|'[^']*')([^>]*)>\s*<\/script>/gi, (tag) => {
  const src = attr(tag, 'src');
  let js = readDist(src);
  if (/\bimport\s*\(\s*["'`]\.{0,2}\//.test(js) || /from\s*["']\.{1,2}\/[^"']+\.js["']/.test(js)) fail(`${src} loads another script file; the build must produce one script (see vite.config.js)`);
  // "</script" inside the code would end the block early; "<!--" can confuse old parsers.
  js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  jsCount += 1;
  jsBytes += Buffer.byteLength(js);
  return `<script type="module">\nwindow.__SINGLE_FILE__ = true;\n${js}\n</script>`;
});
if (jsCount !== 1) fail(`expected one script file in dist/index.html, found ${jsCount}`);
if (cssCount < 1) fail('no stylesheet found in dist/index.html');

// 3. The tab icon, written into the page (no file to fetch).
const iconPath = path.join(root, 'public', 'icons', 'icon.svg');
if (fs.existsSync(iconPath)) {
  const svg = fs.readFileSync(iconPath, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim();
  const data = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  html = html.replace('</title>', `</title>\n    <link rel="icon" type="image/svg+xml" href="${data}" />`);
}

// 4. The single file may load nothing but itself.
html = html.replace(
  /<meta http-equiv="Content-Security-Policy"[^>]*>/i,
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'" />`,
);
html = html.replace('<head>', '<head>\n    <!-- Spring Collection 3D, single offline file. Made by scripts/build-single.mjs from the same build as the installable app. A learning aid, not an engineered design. -->');

// 5. Nothing may still point at another file or another site.
const leftovers = [];
for (const m of html.matchAll(/<(?:link|script|img|iframe|source)\b[^>]*\b(?:src|href)\s*=\s*["'](?!data:|#)([^"']+)["'][^>]*>/gi)) leftovers.push(m[0].slice(0, 120));
if (leftovers.length) fail(`the single file would still load other files:\n  ${leftovers.join('\n  ')}`);

fs.writeFileSync(OUT, html);
const size = fs.statSync(OUT).size;
console.log(`build-single: ${path.relative(root, OUT)} written, ${(size / 1024).toFixed(0)} kB (script ${(jsBytes / 1024).toFixed(0)} kB, ${cssCount} stylesheet)`);
if (size > 3 * 1024 * 1024) console.warn('build-single: warning, the single file is over 3 MB');

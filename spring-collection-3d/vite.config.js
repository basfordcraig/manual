// Build setup for Spring Collection 3D.
//
// - base './' so the built app works from any folder or sub-path.
// - One script file and one style file (no code splitting), so the service
//   worker list stays short and scripts/build-single.mjs can inline everything.
// - 'virtual:manual-extract' hands the app the manual's ten "Site questions
//   that would change the plan", read word for word from spec/manual.md at
//   build time, so the app never carries its own copy of the manual's words.

import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

/** The tick list under "Site questions that would change the plan" in the manual. */
export function readSiteQuestions(manualText) {
  const lines = manualText.split(/\r?\n/);
  const start = lines.findIndex((l) => /^\*\*Site questions that would change the plan\*\*\s*$/.test(l.trim()));
  if (start < 0) return { heading: '', questions: [] };
  const questions = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i].trim();
    const m = /^- \[[ xX]\]\s+(.*)$/.exec(l);
    if (m) questions.push(m[1].trim());
    else if (l && questions.length) break; // the list has ended
  }
  return { heading: 'Site questions that would change the plan', questions };
}

function manualExtract() {
  const id = 'virtual:manual-extract';
  const resolved = '\0' + id;
  const manualFile = path.join(root, 'spec', 'manual.md');
  return {
    name: 'manual-extract',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    load(thisId) {
      if (thisId !== resolved) return null;
      this.addWatchFile(manualFile);
      const out = readSiteQuestions(fs.readFileSync(manualFile, 'utf8'));
      if (!out.questions.length) throw new Error('manual-extract: no "Site questions that would change the plan" found in spec/manual.md');
      return `export const siteQuestionsHeading = ${JSON.stringify(out.heading)};\nexport const siteQuestions = ${JSON.stringify(out.questions)};\n`;
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [manualExtract()],
  build: {
    target: 'es2020',
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    reportCompressedSize: true,
  },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
});

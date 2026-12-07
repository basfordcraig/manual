// Tests for the "help" section of spec/model-spec.json: the words of the app's own "How to use"
// card. They describe the app only. Run: npx vitest run tests/spec-help.test.js
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uiNames, quotedNames, TABS } from '../src/ui/labels.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/model-spec.json'), 'utf8'));
const help = spec.help;

const WHEN = ['savingWorks', 'savingBlocked', 'installOffered', 'installNotOffered'];
const FROM = ['install', 'offlineReady', 'statuses'];
const INSTALL_CASES = ['single', 'installed', 'canInstall', 'fromFile', 'browserMenu', 'ready', 'saving'];

/** Every sentence the card can show, with where it is in the file. */
function allTexts() {
  const out = [];
  for (const k of ['title', 'buttonLabel', 'hint', 'intro', 'gotIt', 'closing']) out.push([`help.${k}`, help[k]]);
  for (const sec of help.sections) {
    out.push([`help.sections.${sec.id}.title`, sec.title]);
    sec.lines.forEach((line, i) => {
      if (typeof line === 'string') out.push([`help.sections.${sec.id}.lines[${i}]`, line]);
      else if (line.text !== undefined) out.push([`help.sections.${sec.id}.lines[${i}].text`, line.text]);
    });
  }
  for (const s of help.addedStatuses) {
    out.push([`help.addedStatuses.${s.key}.label`, s.label]);
    out.push([`help.addedStatuses.${s.key}.description`, s.description]);
  }
  for (const [k, v] of Object.entries(help.install)) out.push([`help.install.${k}`, v]);
  return out;
}

describe('help card', () => {
  it('has a title, the words of its button, the hint line, a first line, a "Got it" and a closing line', () => {
    expect(help.title).toBe('How to use this app');
    expect(help.buttonLabel).toBe('Help: how to use this app');
    expect(help.gotIt).toBe('Got it');
    expect(help.hint).toMatch(/^Tap a part for its card\. .*\?.*help\.$/);
    expect(help.intro).toMatch(/\?/); // says where to find the card again
    expect(help.closing).toContain('"About"');
    // the learning-aid sentence shown with the closing line is the About card's own, not a second copy
    expect(spec.about.learningAid).toBe('This is a learning aid, not an engineered design.');
    expect(JSON.stringify(help)).not.toContain(spec.about.learningAid);
  });

  it('has the seven sections in the agreed order, none of them empty', () => {
    expect(help.sections.map((s) => s.id)).toEqual(['moving', 'inside', 'build', 'site', 'checks', 'labels', 'offline']);
    expect(help.sections.map((s) => s.title)).toEqual([
      'Moving around',
      'Looking inside',
      'Learning how it is built',
      'Setting it up for your spring',
      'Checks',
      'What the labels on numbers mean',
      'Using it with no signal',
    ]);
    for (const sec of help.sections) {
      expect(Array.isArray(sec.lines), sec.id).toBe(true);
      expect(sec.lines.length, sec.id).toBeGreaterThan(0);
      for (const line of sec.lines) {
        if (typeof line === 'string') continue;
        expect(Object.keys(line).every((k) => ['when', 'text', 'from', 'keys'].includes(k)), JSON.stringify(line)).toBe(true);
        if (line.from !== undefined) expect(FROM, JSON.stringify(line)).toContain(line.from);
        else {
          expect(WHEN, JSON.stringify(line)).toContain(line.when);
          expect(typeof line.text).toBe('string');
        }
      }
    }
  });

  it('every sentence is plain: it is there, it ends as a sentence, and it is short', () => {
    for (const [where, text] of allTexts()) {
      expect(typeof text, where).toBe('string');
      expect(text.trim(), where).toBe(text);
      expect(text.length, where).toBeGreaterThan(0);
      const isName = /\.(title|buttonLabel|gotIt|label)$/.test(where);
      if (!isName) expect(text, where).toMatch(/^["A-Z].*[.…]$/);
      // a line of the card is one or two short sentences; the sentences shared with About are a little longer
      const limit = where.startsWith('help.install.') || where.startsWith('help.addedStatuses.') ? 170 : 135;
      expect(text.length, `${where} is too long`).toBeLessThanOrEqual(limit);
    }
    // the card stays short: a handful of lines to a section
    for (const sec of help.sections) expect(sec.lines.length, sec.id).toBeLessThanOrEqual(8);
  });

  it('shows no code names', () => {
    // the ids of the data file that are not also plain words: written in camelCase
    const ids = [...spec.parts, ...spec.site, ...spec.dims, ...spec.drawn].map((e) => e.id).concat(Object.keys(spec.statuses), WHEN, FROM).filter((id) => /[a-z][A-Z]/.test(id));
    expect(ids.length).toBeGreaterThan(50);
    for (const [where, text] of allTexts()) {
      expect(text, where).not.toMatch(/[a-z][A-Z]/); // camelCase
      expect(text, where).not.toMatch(/[_<>=`]|\bnull\b|\bundefined\b|\bNaN\b/);
      expect(text.replace(/\{checks\}/g, ''), where).not.toMatch(/[{}]/); // only the one name the app fills
      for (const id of ids) expect(text.includes(id), `${where}: "${id}"`).toBe(false);
    }
  });

  it('adds no size and no number of its own: it describes the app, not the spring', () => {
    for (const [where, text] of allTexts()) {
      const bare = text.replace(/"3D"/g, '').replace(/\{checks\}/g, '');
      expect(bare, where).not.toMatch(/\d/);
      expect(bare, where).not.toMatch(/\b(ft|feet|inch|inches|gallons?|percent)\b/i);
    }
    // the count of checks is filled in from the list of checks, so it cannot go out of date
    const checks = help.sections.find((s) => s.id === 'checks');
    expect(checks.lines.filter((l) => typeof l === 'string' && l.includes('{checks}')).length).toBe(1);
    expect(spec.checks.length).toBe(15);
  });

  it('names a button, tab or heading only as the app shows it (every name in double quotes is a real label)', () => {
    const known = new Set(uiNames());
    const other = new Set(help.otherNames);
    expect(help.otherNames.length).toBeGreaterThan(0);
    for (const name of other) expect(known.has(name), `"${name}" is a name of the app, not of the browser`).toBe(false);
    let seen = 0;
    const usedOther = new Set();
    for (const [where, text] of allTexts()) {
      for (const name of quotedNames(text)) {
        seen += 1;
        if (other.has(name)) usedOther.add(name);
        expect(known.has(name) || other.has(name), `${where}: "${name}" is not a label of the app`).toBe(true);
      }
      expect((text.match(/"/g) || []).length % 2, `${where}: a quote mark is not closed`).toBe(0);
    }
    expect(seen).toBeGreaterThan(30);
    expect([...usedOther].sort()).toEqual([...other].sort()); // no name listed that is not used
    // and the card points to every one of the six panels
    const all = allTexts().map(([, t]) => t).join(' ');
    for (const [, name] of TABS) expect(all, name).toContain(`"${name}"`);
  });

  it('lists the status labels the data file really puts on numbers, then the three the app adds', () => {
    const line = help.sections.find((s) => s.id === 'labels').lines.find((l) => l && l.from === 'statuses');
    expect(line).toBeTruthy();
    for (const k of line.keys) expect(spec.statuses[k], k).toBeTruthy();
    // "really shows": every status carried by a site value, a build size or a part, and no other
    const used = new Set([...spec.site, ...spec.dims, ...spec.parts].map((e) => e.status).filter(Boolean));
    expect([...line.keys].sort()).toEqual([...used].sort());
    // in the order the data file lists its statuses
    const order = Object.keys(spec.statuses);
    expect(line.keys).toEqual(order.filter((k) => line.keys.includes(k)));
    expect(help.addedStatuses.map((s) => s.key)).toEqual(['measured', 'changed', 'drawn']);
    expect(help.addedStatuses.map((s) => s.label)).toEqual(['Measured on site', 'Your setting', 'Worked out']);
    // each description starts with a whole sentence of its own (the card shows that sentence)
    for (const s of [...line.keys.map((k) => spec.statuses[k]), ...help.addedStatuses]) expect(s.description, s.label).toMatch(/^[A-Z][^.]{10,90}\./);
  });

  it('has a sentence for every way the app can be opened: single file, installed, in the browser', () => {
    expect(Object.keys(help.install).sort()).toEqual([...INSTALL_CASES].sort());
    expect(help.install.browserMenu).toContain('"Add to Home screen"');
    expect(help.install.browserMenu).toContain('"Install app"');
    const offline = help.sections.find((s) => s.id === 'offline');
    expect(offline.lines.filter((l) => l.from === 'install').length).toBe(1);
    // the card does not send the reader after a single-file copy: the app has no button or link that gives it
    expect(offline.lines.some((l) => /single-file copy/.test(l.text || ''))).toBe(false);
    expect(help.install.single).toMatch(/single-file copy/); // said only inside that copy itself
    // My site: where the sites are kept is said one way when saving works and another when it does not
    const site = help.sections.find((s) => s.id === 'site');
    expect(site.lines.filter((l) => l.when === 'savingWorks').length).toBe(1);
    expect(site.lines.filter((l) => l.when === 'savingBlocked').length).toBe(1);
    expect(site.lines.some((l) => typeof l === 'string' && l.includes('"Save file"') && /backup/.test(l))).toBe(true);
  });
});

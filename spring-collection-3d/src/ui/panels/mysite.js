// My site: how the model is set to one spring. One slider per site value, with
// exact feet-and-inches entry, a "Measured" tick per value, named sites saved on
// the device, the manual's site questions, sharing with no server, and the
// sizes the model picks (inside the manual's range, or where the manual gives no number). A placeholder is never shown as a fact:
// every value carries its status until the owner ticks it as measured.

import { h, icon, ICONS, setKids, statusChip, toggle, debounce, guardRange } from '../dom.js';
import { fmtShort, fmtValue, fmtRange, sliderOf, snapToStep, nudge } from '../units.js';
import { DEFAULTS_ID, designDefs, measuredCount, isChanged, exportSite, parseImport, fileNameFor, siteAsText } from '../sites.js';
import { planAsLines, planFor } from '../derived.js';
import { confirmDialog, promptDialog, pasteDialog, valueDialog, infoDialog, toast } from '../dialogs.js';
import { siteQuestionsHeading } from '../manual-extract.js';
import { openComparePage, openSiteSheet } from '../pages.js';
import { NAMES } from '../labels.js';

// The site values in the order they are measured on the ground, a handful at a time. The titles
// are the app's own headings; a value the list does not name goes under "Other values".
const SITE_GROUPS = [
  { title: 'The cut and the wall', ids: ['cutWidthEye', 'cutWidthDownhill', 'cutLength', 'eyeToWall'] },
  { title: 'The tight layer and the cover', ids: ['depthToTightAtEye', 'tightIsRock', 'tightSlope', 'coverDepth'] },
  { title: 'The ground around it', ids: ['hillSlope', 'slopeBelowBench', 'benchLength', 'benchWidth', 'swaleDepth', 'swaleWidth'] },
  { title: 'The spring box and frost', ids: ['boxDistance', 'boxFall', 'boxHeight', 'frostDepth'] },
];
const NOT_SAVING = 'This browser is not letting the app save on this device';

export function createSitePanel(app) {
  const spec = app.spec;
  const siteDefs = spec.site || [];
  const dimDefs = new Map((spec.dims || []).map((d) => [d.id, d]));
  const design = designDefs(spec);
  const sites = app.sites;
  const questions = app.siteQuestions || [];

  // ------------------------------------------------------------- site picker
  const picker = h('select', { class: 'field select', 'aria-label': 'Site' });
  picker.addEventListener('change', () => sites.select(picker.value));
  const btnNew = h('button', { class: 'btn', type: 'button', onclick: () => newSite() }, icon(ICONS.plus, 18), NAMES.newSite);
  const btnRename = h('button', { class: 'btn btn-small', type: 'button', onclick: () => renameSite(sites.active.id) }, 'Rename');
  const btnDup = h('button', { class: 'btn btn-small', type: 'button', onclick: () => duplicateSite() }, 'Duplicate');
  const btnDelete = h('button', { class: 'btn btn-small', type: 'button', onclick: () => deleteSite() }, 'Delete');
  const btnCompare = h('button', { class: 'btn btn-small', type: 'button', 'aria-label': 'Compare sites', onclick: () => openComparePage(app) }, NAMES.compare);
  const btnSheet = h('button', { class: 'btn btn-small', type: 'button', onclick: () => openSiteSheet(app) }, NAMES.siteSheet);
  const progressText = h('span', { class: 'progress-text' });
  const progressBar = h('span', { class: 'progress-bar', 'aria-hidden': 'true' }, h('span', { class: 'progress-fill' }));
  const defaultsNote = h('p', { class: 'fine' });
  const flip = h('div', { class: 'flip', hidden: true, role: 'status' });
  const note = h('textarea', { class: 'field area', rows: 2, maxlength: 2000, placeholder: 'For example: north slope, by the old stone wall', 'aria-label': 'Note for this site' });
  note.addEventListener('input', () => {
    noteDirty = true;
  });
  note.addEventListener('change', () => commitNote());
  note.addEventListener('blur', () => commitNote());
  let noteDirty = false;
  function commitNote() {
    if (!noteDirty) return;
    noteDirty = false;
    if (sites.isDefaults && !note.value.trim()) return;
    sites.setNote(note.value);
  }

  async function newSite() {
    const name = await promptDialog({ title: 'New site', label: 'Name, for example: Upper spring', value: '', ok: 'Create', placeholder: 'Upper spring' });
    if (!name) return;
    const rec = sites.create(name, null);
    toast(`"${rec.name}" starts from the placeholder defaults.`);
  }
  async function renameSite(id) {
    const rec = sites.find(id);
    if (!rec || rec.builtIn) return;
    const name = await promptDialog({ title: 'Rename site', label: 'Name', value: rec.name });
    if (name) sites.rename(id, name);
  }
  async function duplicateSite() {
    const from = sites.active;
    const name = await promptDialog({ title: 'Duplicate site', label: 'Name for the copy', value: from.builtIn ? '' : `${from.name} copy`, ok: 'Duplicate', placeholder: 'Lower spring' });
    if (!name) return;
    sites.create(name, from);
  }
  async function deleteSite() {
    const rec = sites.active;
    if (rec.builtIn) return;
    const ok = await confirmDialog({ title: `Delete "${rec.name}"?`, text: 'Its values, measured ticks, note and answers are removed from this device. This cannot be undone.', ok: 'Delete', danger: true });
    if (ok) {
      sites.remove(rec.id);
      toast(`"${rec.name}" deleted.`);
    }
  }
  app.on('renameRequest', (id) => renameSite(id));

  // ----------------------------------------------------------- live feedback
  let base = null; // which checks failed when the owner started changing a value
  let madeSite = null; // the site a change on the defaults has just made, for the message after it
  function beginEdit(id) {
    const now = Date.now();
    if (!base || base.control !== id || now - base.t > 8000) {
      base = { control: id, failing: new Set((app.plan ? app.plan.checks : []).filter((c) => !c.pass).map((c) => c.id)) };
    }
    base.t = now;
  }
  function renderFlip() {
    if (!base || !app.plan) {
      flip.hidden = true;
      return;
    }
    const now = new Set(app.plan.checks.filter((c) => !c.pass).map((c) => c.id));
    const newFail = [...now].filter((id) => !base.failing.has(id));
    const newPass = [...base.failing].filter((id) => !now.has(id));
    if (!newFail.length && !newPass.length) {
      flip.hidden = true;
      return;
    }
    const kids = [];
    const word = (n) => (n === 1 ? 'check' : 'checks');
    if (newFail.length) kids.push(h('button', { class: 'flip-chip is-fail', type: 'button', onclick: () => app.openPanel('checks', { check: newFail[0] }) }, icon(ICONS.fail, 16), `${newFail.length} ${word(newFail.length)} now ${newFail.length === 1 ? 'fails' : 'fail'}: ${newFail.join(', ')}`));
    if (newPass.length) kids.push(h('button', { class: 'flip-chip is-pass', type: 'button', onclick: () => app.openPanel('checks', { check: newPass[0] }) }, icon(ICONS.pass, 16), `${newPass.length} ${word(newPass.length)} now ${newPass.length === 1 ? 'passes' : 'pass'}: ${newPass.join(', ')}`));
    setKids(flip, kids);
    flip.hidden = false;
  }

  // ------------------------------------------------------------- value rows
  const rows = [];
  function valueRow(def) {
    const isDesign = !!def.slider;
    const isToggle = def.type === 'toggle' || typeof def.value === 'boolean';
    const s = sliderOf(def);
    const canMeasure = !isDesign && sites.measurable.includes(def.id);
    const chipBox = h('span', { class: 'vrow-chip' });
    const statusLine = h('p', { class: 'fine vrow-status' });
    const hint = h('p', { class: 'fine vrow-hint', hidden: true });
    const extra = [];
    const set = (v, live) => {
      beginEdit(def.id);
      sites.setValue(def, v, { live });
    };
    let control;
    let input;
    let valueBtn;
    let minus;
    let plus;
    if (isToggle) {
      const t = toggle({ label: def.label, onchange: (on) => set(on, false), cls: 'sw-row' });
      input = t.input;
      control = t;
    } else {
      input = h('input', { type: 'range', class: 'range', min: s.min, max: s.max, step: 'any', 'aria-label': def.label });
      // The arrow keys move one step of the data file (the browser's own step is a hundredth of
      // the range, which the snap to a step would swallow).
      input.addEventListener('keydown', (e) => {
        const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (!dir || input.disabled) return;
        e.preventDefault();
        set(nudge(app.valueOf(def), s, dir), false);
      });
      // A thumb scrolling the list must not move a value: see guardRange.
      guardRange(input, {
        onStart: () => {
          beginEdit(def.id);
          madeSite = null;
        },
        onLive: (raw) => set(snapToStep(raw, s), true),
        onCommit: (raw, { from, cancelled, via }) => {
          const v = snapToStep(raw, s);
          set(v, false);
          app.settleSite(); // the plan and the model, now that it rests
          sync();
          const was = snapToStep(from, s);
          const made = madeSite;
          madeSite = null;
          if (cancelled || via === 'key' || Math.abs(v - was) < 1e-9) return;
          // said back, with a way out: a slider is easy to move further than meant
          const lead = made ? (app.storageOk ? `Saved on this device as "${made.name}". ` : `"${made.name}" is not saved on this device. `) : '';
          toast(`${lead}${def.shortLabel || def.label} changed from ${fmtShort(def, was)} to ${fmtShort(def, v)}.`, {
            ms: 7000,
            action: 'Undo',
            onAction: () => {
              beginEdit(def.id);
              sites.setValue(def, was, {});
            },
          });
        },
        onTap: () => toast('Drag the slider sideways to change it, or use the minus and plus buttons.', { ms: 3500 }),
      });
      minus = h('button', { class: 'btn btn-icon nudge', type: 'button', 'aria-label': `${def.shortLabel || def.label}: one step less`, onclick: () => set(nudge(app.valueOf(def), s, -1), false) }, icon(ICONS.minus, 18));
      plus = h('button', { class: 'btn btn-icon nudge', type: 'button', 'aria-label': `${def.shortLabel || def.label}: one step more`, onclick: () => set(nudge(app.valueOf(def), s, 1), false) }, icon(ICONS.plus, 18));
      valueBtn = h(
        'button',
        {
          class: 'vrow-value',
          type: 'button',
          title: 'Type an exact value',
          onclick: async () => {
            const v = await valueDialog({ def, value: app.valueOf(def), statusLabel: app.statusOf(def).label });
            if (v !== null && v !== undefined) set(v, false);
          },
        },
        h('span', { class: 'vrow-value-text' }),
        icon(ICONS.edit, 15),
      );
      control = h('div', { class: 'vrow-ctl' }, minus, input, plus);
    }
    let tick = null;
    if (canMeasure) {
      tick = h('input', { type: 'checkbox', class: 'tick-input', id: `measured-${def.id}` });
      tick.addEventListener('change', () => sites.setMeasured(def, tick.checked));
    }
    // what the manual says about this value
    const minDim = def.manualMinDim ? dimDefs.get(def.manualMinDim) : null;
    const facts = [];
    if (s) facts.push(`This model draws ${fmtRange(def)}.`);
    if (minDim) facts.push(`Manual minimum: ${fmtValue(minDim, minDim.value)}.`);
    if (isDesign && def.slider.from === 'manual' && typeof def.rangeMin === 'number') facts.push(`Manual: ${fmtShort(def, def.rangeMin)} to ${fmtShort(def, def.rangeMax)}.`);
    if (def.manualValue !== undefined && !minDim) facts.push(`Manual: ${fmtValue(def, def.manualValue)}.`);
    if (def.caution) extra.push(h('p', { class: 'fine caution' }, def.caution));
    if (def.note) extra.push(h('p', { class: 'fine' }, def.note));
    const m = def.manual;
    if (m && m.quote) {
      extra.push(h('details', { class: 'more more-small' }, h('summary', null, 'From the manual'), h('p', { class: 'quote' }, `“${m.quote}”`, h('span', { class: 'fine' }, ` ${m.ref || ''}`)), m.note ? h('p', { class: 'fine' }, m.note) : null));
    }
    const el = h(
      'div',
      { class: `vrow ${isToggle ? 'vrow-toggle' : ''}`, dataset: { id: def.id } },
      isToggle ? control : [h('div', { class: 'vrow-head' }, h('span', { class: 'vrow-label' }, def.label), valueBtn), control],
      h('div', { class: 'vrow-meta' }, chipBox, tick ? h('label', { class: 'tick', for: tick.id }, tick, h('span', { class: 'tick-box', 'aria-hidden': 'true' }, icon(ICONS.pass, 14)), h('span', null, isToggle ? 'Checked on site' : NAMES.measured)) : null),
      statusLine,
      facts.length ? h('p', { class: 'fine' }, facts.join(' ')) : null,
      hint,
      extra,
    );
    const sync = () => {
      const rec = sites.active;
      const v = app.valueOf(def);
      const st = app.statusOf(def);
      const locked = !!(rec.measured && rec.measured[def.id]);
      if (isToggle) {
        input.checked = !!v;
        input.disabled = locked;
      } else {
        if (document.activeElement !== input || Math.abs(snapToStep(Number(input.value), s) - v) > 1e-9) input.value = String(v);
        valueBtn.firstChild.textContent = fmtShort(def, v);
        input.disabled = locked;
        minus.disabled = locked || v <= s.min + 1e-9;
        plus.disabled = locked || v >= s.max - 1e-9;
        valueBtn.disabled = locked;
      }
      el.classList.toggle('is-measured', locked);
      setKids(chipBox, statusChip(st.key, st.short || st.label, st.label));
      // the full status words: the date of a measurement, or the "changed" sentence of the data file
      const full = st.key === 'measured' ? `${st.label}. Untick to change it.` : st.key === 'changed' ? st.label : '';
      statusLine.textContent = full;
      statusLine.hidden = !full;
      if (tick) tick.checked = locked;
      // what the model actually draws, where the kernel adjusts it
      let hintText = '';
      if (!isToggle) {
        const drawn = app.drawnValue(def);
        if (typeof drawn === 'number' && Math.abs(drawn - v) > 1e-9) hintText = `The model draws ${fmtShort(def, drawn)}.`;
      }
      if (def.id === 'collectorFall' && app.plan && app.plan.layout.asDrawn && app.plan.layout.asDrawn.collectorFall) hintText = app.plan.layout.asDrawn.collectorFall.note || hintText;
      hint.textContent = hintText;
      hint.hidden = !hintText;
    };
    rows.push({ def, sync, el });
    return el;
  }

  // The site values, a handful to a group. Every group starts closed, so the whole panel is
  // about one screen long; its heading says how many of its values are measured.
  const byId = new Map(siteDefs.map((d) => [d.id, d]));
  const grouped = new Set();
  const groups = SITE_GROUPS.map((g) => ({ title: g.title, defs: g.ids.map((id) => byId.get(id)).filter(Boolean) })).filter((g) => g.defs.length);
  for (const g of groups) for (const d of g.defs) grouped.add(d.id);
  const leftover = siteDefs.filter((d) => !grouped.has(d.id));
  if (leftover.length) groups.push({ title: 'Other values', defs: leftover });
  for (const g of groups) {
    g.count = h('span', { class: 'fine' });
    g.el = h('details', { class: 'group vgroup' }, h('summary', null, h('span', { class: 'group-title' }, g.title), g.count), h('div', { class: 'vrows' }, g.defs.map(valueRow)));
  }
  // Two kinds of size, kept apart: a pick inside a range the manual gives is not a size the manual is silent on.
  const fromManual = (d) => !!(d.slider && d.slider.from === 'manual');
  const picks = design.filter(fromManual);
  const noNumber = design.filter((d) => !fromManual(d));
  const designRows = h(
    'div',
    { class: 'vrows' },
    picks.length ? [h('h4', { class: 'vsub' }, 'The manual gives a range. The model picks a size inside it'), picks.map(valueRow)] : null,
    noNumber.length ? [h('h4', { class: 'vsub' }, 'The manual gives a rule but no number'), h('p', { class: 'fine' }, 'The size here is the model’s default, not a build size.'), noNumber.map(valueRow)] : null,
  );
  const resetBtn = h(
    'button',
    {
      class: 'btn btn-small',
      type: 'button',
      onclick: async () => {
        const rec = sites.active;
        if (rec.builtIn) return;
        const m = measuredCount(spec, rec);
        const ok = await confirmDialog({
          title: `Reset "${rec.name}" to the defaults?`,
          text: `Every site value and every size goes back to its default.${m.done ? ` The ${m.done} measured ${m.done === 1 ? 'tick is' : 'ticks are'} cleared.` : ''} The note and the answers stay.`,
          ok: 'Reset',
          danger: true,
        });
        if (!ok) return;
        base = null;
        sites.reset();
        toast('Back to the placeholder defaults.');
      },
    },
    'Reset',
  );

  // ---------------------------------------------------------- site questions
  const qSummary = h('span', { class: 'fine' });
  const qRows = questions.map((text, i) => {
    const cb = h('input', { type: 'checkbox', class: 'tick-input', id: `q-${i}` });
    const answer = h('input', { type: 'text', class: 'field', maxlength: 500, placeholder: 'Short answer', 'aria-label': `Answer: ${text}`, autocomplete: 'off' });
    cb.addEventListener('change', () => sites.setQuestion(text, { done: cb.checked }));
    const saveAnswer = () => sites.setQuestion(text, { answer: answer.value.trim() });
    const saveSoon = debounce(saveAnswer, 500);
    answer.addEventListener('input', saveSoon); // saved while typing, so closing the app loses nothing
    answer.addEventListener('change', () => {
      saveSoon.flush();
      saveAnswer();
    });
    const el = h('div', { class: 'qrow' }, h('label', { class: 'tick tick-q', for: cb.id }, cb, h('span', { class: 'tick-box', 'aria-hidden': 'true' }, icon(ICONS.pass, 14)), h('span', null, text)), answer);
    return {
      el,
      sync: () => {
        const a = (sites.active.questions || {})[text] || {};
        cb.checked = !!a.done;
        if (document.activeElement !== answer) answer.value = a.answer || '';
      },
    };
  });

  // ------------------------------------------------------ share and back up
  const fileInput = h('input', { type: 'file', accept: '.json,application/json,text/plain,.txt', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    if (f.size > 400000) {
      toast('This is too large to be a site file. Nothing was changed.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => loadText(String(reader.result || ''));
    reader.onerror = () => toast('The file could not be read. Nothing was changed.');
    reader.readAsText(f);
  });
  function loadText(text) {
    let r;
    try {
      r = parseImport(text);
    } catch (e) {
      r = { ok: false, message: 'This could not be read as a site. Nothing was changed.' };
    }
    if (!r.ok) {
      toast(r.message, { ms: 7000 });
      return;
    }
    let out;
    try {
      out = sites.importRaw(r.raw);
    } catch (e) {
      toast('This could not be read as a site. Nothing was changed.', { ms: 7000 });
      return;
    }
    base = null;
    const n = out.notes.length;
    if (!n) {
      toast(`Loaded as "${out.site.name}".`, { ms: 4500 });
      return;
    }
    // Which values were moved is said by name, and stays on screen until it is read.
    infoDialog({
      title: `Loaded as "${out.site.name}"`,
      text: `${n === 1 ? 'One value was' : `${n} values were`} outside the range this model draws. ${n === 1 ? 'It was' : 'Each was'} moved to the nearest end of its range, and ${n === 1 ? 'its Measured tick was' : 'their Measured ticks were'} cleared: check ${n === 1 ? 'it' : 'them'} against your notes.`,
      lines: out.notes,
    });
  }
  function siteText() {
    const rec = sites.active;
    let lines = [];
    try {
      lines = planAsLines(spec, rec, app.plan && app.demo === 'none' ? app.plan : planFor(spec, rec));
    } catch (e) {
      lines = [];
    }
    return siteAsText(spec, rec, questions, lines);
  }
  async function copyText() {
    const text = siteText();
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = h('textarea', { style: 'position:fixed;left:-999px;top:0', 'aria-hidden': 'true' });
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (e) {
        ok = false;
      }
    }
    toast(ok ? 'Site copied as text.' : 'Copying is blocked here. Use "Save file" instead.');
  }
  function saveFile() {
    try {
      const rec = sites.active;
      const blob = new Blob([`${JSON.stringify(exportSite(spec, rec), null, 2)}\n`], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: fileNameFor(rec), style: 'display:none' });
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1500);
      toast(`Saved as ${fileNameFor(rec)}.`);
    } catch (e) {
      toast('The file could not be saved here. Use "Copy as text" instead.');
    }
  }

  app.on('saveFileRequest', () => saveFile());
  async function pasteSite() {
    const text = await pasteDialog({ title: 'Paste a site', text: 'Paste text made with "Copy as text", or the contents of a site file. It is added as a new site; nothing is replaced.' });
    if (text) loadText(text);
  }
  const small = (label, onclick, aria) => h('button', { class: 'btn btn-small', type: 'button', onclick, 'aria-label': aria || null }, label);

  const designSummary = h('span', { class: 'fine' });
  const storedNote = h('p', { class: 'fine' });
  const designGroup = h('details', { class: 'group' }, h('summary', null, h('span', { class: 'group-title' }, 'Sizes the model picks'), designSummary), h('p', { class: 'fine' }, 'The model needs a size to draw these parts. None of them is a measurement of your site.'), designRows);
  const el = h(
    'div',
    { class: 'panel panel-site' },
    h(
      'div',
      { class: 'site-top' },
      h('div', { class: 'site-pick' }, picker, btnNew),
      // everything that acts on the whole site, in reach without scrolling
      h('div', { class: 'btn-row site-tools', role: 'group', 'aria-label': 'This site' }, btnRename, btnDup, btnDelete, resetBtn),
      h('div', { class: 'btn-row site-tools', role: 'group', 'aria-label': 'Share and back up' }, small(NAMES.copyAsText, copyText, 'Copy site as text'), small(NAMES.saveFile, saveFile, 'Save site file'), small(NAMES.loadFile, () => fileInput.click(), 'Load site file'), btnSheet, btnCompare),
      h('div', { class: 'progress' }, progressText, progressBar),
      defaultsNote,
    ),
    h('h3', { class: 'group-head' }, NAMES.siteValues),
    groups.map((g) => g.el),
    h('h3', { class: 'group-head' }, 'Note for this site'),
    note,
    designGroup,
    questions.length ? h('details', { class: 'group' }, h('summary', null, h('span', { class: 'group-title' }, siteQuestionsHeading || 'Site questions that would change the plan'), qSummary), h('p', { class: 'fine' }, 'From the manual. Tick each one when you have the answer for this site.'), qRows.map((q) => q.el)) : null,
    h(
      'details',
      { class: 'group' },
      h('summary', null, h('span', { class: 'group-title' }, 'Share and back up'), h('span', { class: 'fine' }, 'No server: phone to laptop by file or text')),
      storedNote,
      h('p', { class: 'fine' }, '"Save file" puts this site in a small file. "Load file" on another device, or here later, adds it as a new site; nothing is replaced. "Copy as text" does the same through a message or a note. Values outside the range this model draws are moved to the nearest end, and you are told which.'),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', type: 'button', onclick: pasteSite }, 'Paste a site')),
      fileInput,
    ),
  );

  // ------------------------------------------------------------------- sync
  function syncPicker() {
    setKids(
      picker,
      // the name only: the measured count is on the progress line just below
      sites.list.map((s) => h('option', { value: s.id }, s.name)),
    );
    picker.value = sites.active.id;
  }
  function syncTop() {
    const rec = sites.active;
    const m = measuredCount(spec, rec);
    progressText.textContent = `${m.done} of ${m.total} measured`;
    progressBar.firstChild.style.width = `${m.total ? Math.round((m.done / m.total) * 100) : 0}%`;
    const builtIn = sites.active.id === DEFAULTS_ID;
    btnRename.disabled = builtIn;
    btnDelete.disabled = builtIn;
    resetBtn.disabled = builtIn || (!isChanged(spec, rec) && !m.done);
    // never "saved" unless the last write to this device worked
    const ok = app.storageOk;
    defaultsNote.textContent = builtIn
      ? ok
        ? 'Placeholder defaults, not measurements. Change a value and it is saved as a new site; the defaults stay as they are.'
        : `Placeholder defaults, not measurements. ${NOT_SAVING}: a value you change is kept only until the app is closed. Use Save file to keep it.`
      : ok
        ? 'Saved on this device as you go.'
        : `Not saved: ${NOT_SAVING.charAt(0).toLowerCase()}${NOT_SAVING.slice(1)}. This site is kept only until the app is closed. Use Save file to keep it.`;
    defaultsNote.classList.toggle('caution', !ok);
    storedNote.textContent = ok ? 'Sites are stored only on this device.' : `${NOT_SAVING}, so sites are kept only until the app is closed.`;
    for (const g of groups) {
      const can = g.defs.filter((d) => sites.measurable.includes(d.id));
      const done = can.filter((d) => rec.measured && rec.measured[d.id]).length;
      g.count.textContent = can.length ? `${done} of ${can.length} measured` : `${g.defs.length} ${g.defs.length === 1 ? 'value' : 'values'}`;
    }
    if (document.activeElement !== note) note.value = rec.note || '';
    const changed = design.filter((d) => Math.abs(app.valueOf(d) - d.value) > 1e-9).length;
    designSummary.textContent = changed ? `${changed} changed` : `${design.length} sizes, all at the default`;
    const answered = questions.filter((q) => rec.questions && rec.questions[q] && (rec.questions[q].done || rec.questions[q].answer)).length;
    qSummary.textContent = `${answered} of ${questions.length} answered`;
  }
  function syncAll() {
    for (const r of rows) r.sync();
    for (const q of qRows) q.sync();
    syncTop();
  }
  app.on('sites', (e) => {
    if (e && e.created) madeSite = e.created;
    else {
      // another site, or this one reset: the "checks now fail" line belonged to the old values
      base = null;
      flip.hidden = true;
    }
    syncPicker();
    syncAll();
  });
  app.on('storage', () => syncTop());
  app.on('site', (e) => {
    if (e && e.live && e.valueId) {
      const r = rows.find((x) => x.def.id === e.valueId);
      if (r) r.sync();
      const dep = rows.find((x) => x.def.id === 'eyeToWall');
      if (dep && e.valueId === 'cutLength') dep.sync();
      syncTop();
    } else syncAll();
  });
  app.on('plan', () => {
    renderFlip();
    const cf = rows.find((x) => x.def.id === 'collectorFall');
    if (cf) cf.sync();
  });
  syncPicker();
  return {
    el,
    fixed: h('div', { class: 'panel-fixed' }, flip),
    title: 'My site',
    onShow: () => {
      syncPicker();
      syncAll();
      renderFlip();
    },
    /**
     * opts.values: ids of site values (or of sizes the model draws) to bring into view, from
     * "Change these in My site" on a part's card. Their groups are opened and the rows marked.
     */
    afterShow: (opts) => {
      const ids = opts && Array.isArray(opts.values) ? opts.values : [];
      const hit = rows.filter((r) => ids.includes(r.def.id));
      if (!hit.length) return;
      for (const r of hit) {
        const box = r.el.closest('details');
        if (box) box.open = true;
        r.el.classList.add('is-marked');
        setTimeout(() => r.el.classList.remove('is-marked'), 6000);
      }
      const sc = el.parentElement;
      const first = hit[0].el;
      if (sc) sc.scrollTop += first.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
    },
    // The "checks now fail" line is kept while the owner goes to Checks and back (it goes when
    // another value is touched, or the site changes).
    onHide: () => commitNote(),
  };
}

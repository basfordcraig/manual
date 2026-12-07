// The "How to use" card: a short guide to the app itself, opened with the "?"
// in the title chip (and once by itself on a very first visit). It is a modal
// <dialog> like the app's other dialogs, so focus stays inside it, Escape and the
// phone's Back button close it, and nothing under it changes: closing it leaves
// the panel, the build step, the cut and the camera exactly as they were.
//
// Every sentence is in the data file (spec.help). The words describe the app
// only; they add no fact about springs.

import { h, icon, ICONS } from './dom.js';
import { layerOpened, layerClosed } from './back.js';
import { TABS, NAMES } from './labels.js';
import { installCase, installText, offlineReadyText, onInstallChange, startInstall } from './install.js';

/** "A size used only so the part can be seen. Not a build size." -> its first sentence. */
export function firstSentence(text) {
  const t = String(text || '').trim();
  const m = /^.*?[.!?](?=\s|$)/.exec(t);
  return m ? m[0] : t;
}

/**
 * Every status tag the app shows, in the order About lists them: the statuses of the data file,
 * then the three the app adds (a value measured on site, a value moved, a size worked out).
 * -> [{ key, label, description }]   (key is the chip's look, see .st-<key> in the styles)
 */
export function statusRows(spec) {
  const rows = Object.entries(spec.statuses || {}).map(([key, s]) => ({ key, label: s.label, description: s.description }));
  for (const s of (spec.help && spec.help.addedStatuses) || []) rows.push({ key: s.key, label: s.label, description: s.description });
  return rows;
}

/** Fill the {names} a help text may carry. */
export function fillHelp(text, spec) {
  return String(text).replace(/\{checks\}/g, String((spec.checks || []).length));
}

/**
 * The card's content for the case the app is in, as plain data (no page needed: the tests read it).
 * ctx: { savingWorks, installCase, installText, offlineReadyText }
 * -> [{ id, title, items: [{ text } | { status: { key, label }, text }] }]
 */
export function helpContent(spec, ctx = {}) {
  const help = spec.help || {};
  const when = {
    savingWorks: ctx.savingWorks !== false,
    savingBlocked: ctx.savingWorks === false,
    installOffered: ctx.installCase === 'canInstall',
    installNotOffered: ctx.installCase === 'browserMenu',
  };
  const from = {
    install: () => (ctx.installText ? [{ text: ctx.installText }] : []),
    offlineReady: () => (ctx.offlineReadyText ? [{ text: ctx.offlineReadyText }] : []),
    // the statuses the data file puts on numbers (line.keys), then the three the app adds
    statuses: (line) => {
      const keys = Array.isArray(line.keys) ? line.keys : Object.keys(spec.statuses || {});
      const rows = [...keys.filter((k) => (spec.statuses || {})[k]).map((k) => ({ key: k, ...spec.statuses[k] })), ...(help.addedStatuses || [])];
      return rows.map((s) => ({ status: { key: s.key, label: s.label }, text: firstSentence(s.description) }));
    },
  };
  return (help.sections || []).map((sec) => {
    const items = [];
    for (const line of sec.lines || []) {
      if (typeof line === 'string') items.push({ text: fillHelp(line, spec) });
      else if (line && line.from) items.push(...(from[line.from] ? from[line.from](line) : []));
      else if (line && line.text && (!line.when || when[line.when])) items.push({ text: fillHelp(line.text, spec) });
    }
    return { id: sec.id, title: sec.title, items };
  });
}

// A name in double quotes is a button, tab or heading of the app: it is shown as a small tag,
// with the button's own icon where it has one.
const NAME_ICONS = new Map([...TABS.map(([id, name]) => [name, ICONS[id]]), [NAMES.back, ICONS.back], [NAMES.next, ICONS.next], [NAMES.stepList, ICONS.list], [NAMES.newSite, ICONS.plus]]);
function richText(text) {
  const out = [];
  const parts = String(text).split(/"([^"]+)"/);
  parts.forEach((part, i) => {
    if (i % 2 === 0) {
      if (part) out.push(part);
    } else out.push(h('b', { class: 'help-name' }, NAME_ICONS.has(part) ? icon(NAME_ICONS.get(part), 15) : null, part));
  });
  return out;
}

let openCard = null; // { dlg, close }

export const helpIsOpen = () => !!openCard;
export function closeHelp() {
  if (openCard) openCard.close();
}

/**
 * Open the card. opts.intro: it is opening by itself on a first visit (nothing else differs:
 * the same card, the same ways to close it).
 */
export function openHelp(app, opts = {}) {
  if (openCard) return openCard.dlg;
  const spec = app.spec;
  const help = spec.help || {};
  startInstall();

  const body = h('div', { class: 'help-body' });
  const openIds = new Set(); // sections the reader has open, kept when the card is drawn again
  let firstDraw = true;
  function draw() {
    const top = body.scrollTop;
    if (!firstDraw) {
      openIds.clear();
      for (const d of body.querySelectorAll('details[open]')) openIds.add(d.dataset.section);
    }
    const sections = helpContent(spec, { savingWorks: !!app.storageOk, installCase: installCase(), installText: installText(spec), offlineReadyText: offlineReadyText(spec) });
    const kids = [];
    if (help.intro) kids.push(h('p', { class: 'help-intro' }, richText(help.intro)));
    sections.forEach((sec, i) => {
      if (!sec.items.length) return;
      const isOpen = firstDraw ? i === 0 : openIds.has(sec.id);
      kids.push(
        h(
          'details',
          { class: 'group help-sec', open: isOpen, dataset: { section: sec.id } },
          h('summary', null, h('span', { class: 'group-title' }, sec.title)),
          h(
            'ul',
            { class: 'help-lines' },
            sec.items.map((it) => (it.status ? h('li', { class: 'help-status' }, h('span', { class: `chip st-${it.status.key}` }, it.status.label), h('span', { class: 'help-status-text' }, it.text)) : h('li', null, richText(it.text)))),
          ),
        ),
      );
    });
    const about = spec.about || {};
    kids.push(h('p', { class: 'callout callout-strong help-closing' }, h('b', null, about.learningAid || ''), ' ', richText(help.closing || '')));
    body.replaceChildren(...kids);
    body.scrollTop = top;
    firstDraw = false;
  }

  const title = h('h2', { class: 'help-title', id: 'help-title' }, help.title || 'How to use this app');
  const closeBtn = h('button', { class: 'btn btn-icon help-close', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon(ICONS.close));
  const okBtn = h('button', { class: 'btn btn-primary help-ok', type: 'button', onclick: () => close() }, help.gotIt || 'Got it');
  const dlg = h('dialog', { class: 'dlg dlg-help', 'aria-labelledby': 'help-title', dataset: { intro: opts.intro ? 'yes' : 'no' } }, h('div', { class: 'help-head' }, title, closeBtn), body, h('div', { class: 'help-foot' }, okBtn));

  let done = false;
  let layer = null;
  // what the card says about saving and installing follows the app while it is open
  const stopInstall = onInstallChange(draw);
  const stopStorage = app.on('storage', draw);
  function close() {
    if (done) return;
    done = true;
    stopInstall();
    stopStorage();
    try {
      dlg.close(); // focus goes back to where it was (the "?" or the button in About)
    } catch (e) {
      /* already closed */
    }
    dlg.remove();
    openCard = null;
    // When the card opened by itself (a first visit) nothing had focus before it, so closing it
    // would leave the keyboard on the bare page: put it on the "?" that opens the card again.
    const at = document.activeElement;
    if (!at || at === document.body || at === document.documentElement || !at.isConnected) {
      const again = document.querySelector('.helpbtn');
      if (again && typeof again.focus === 'function') again.focus({ preventScroll: true });
    }
    layerClosed(layer);
    app.emit('help', { open: false });
  }
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault(); // Escape
    close();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) close(); // a tap beside the card
  });
  draw();
  document.body.appendChild(dlg);
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  // the reader starts at the top of the card, with the primary button ready for the keyboard
  body.scrollTop = 0;
  okBtn.focus({ preventScroll: true });
  layer = layerOpened(close); // the phone's Back button closes the card
  openCard = { dlg, close };
  app.emit('help', { open: true });
  return dlg;
}

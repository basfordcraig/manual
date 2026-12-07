// Full-screen pages opened from My site: "Compare sites" and the printable
// "Site sheet". Every number is read from the kernel through derived.js; the
// only words about the system are the data file's.

import { h, icon, ICONS, setKids, statusChip } from './dom.js';
import { fmtValue, fmtDate } from './units.js';
import { measuredCount, statusOfValue, valueOf, designDefs } from './sites.js';
import { planFor, keyNumbers, derivedRows, checkLines, noteText } from './derived.js';
import { layerOpened, layerClosed } from './back.js';

let pageEl = null;
function openPage({ title, cls, build, actions }) {
  closePage();
  const body = h('div', { class: 'page-body' });
  const close = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'Close', onclick: closePage }, icon(ICONS.close));
  pageEl = h('div', { class: `page ${cls || ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'page-head' }, h('h2', { class: 'page-title' }, title), h('div', { class: 'page-actions' }, actions || null, close)), body);
  document.body.appendChild(pageEl);
  document.documentElement.classList.add('has-page');
  build(body);
  close.focus();
  pageEl._onKey = (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) closePage();
  };
  window.addEventListener('keydown', pageEl._onKey);
  pageEl._layer = layerOpened(closePage); // the phone's Back button closes the page
  return pageEl;
}
export function closePage() {
  if (!pageEl) return;
  window.removeEventListener('keydown', pageEl._onKey);
  const layer = pageEl._layer;
  pageEl.remove();
  pageEl = null;
  document.documentElement.classList.remove('has-page');
  layerClosed(layer);
}

const LEARNING = 'Learning aid, not an engineered design. Placeholders are not measurements.';

// ------------------------------------------------------------ compare sites
export function openComparePage(app) {
  const spec = app.spec;
  openPage({
    title: 'Compare sites',
    cls: 'page-compare',
    build(body) {
      const cards = app.sites.list.map((rec) => {
        let plan = null;
        try {
          plan = planFor(spec, rec);
        } catch (e) {
          plan = null;
        }
        const m = measuredCount(spec, rec);
        const active = rec.id === app.sites.active.id;
        if (!plan) return h('div', { class: 'cmp-card' }, h('h3', null, rec.name), h('p', { class: 'fine' }, 'This site could not be worked out.'));
        const k = keyNumbers(plan);
        const rows = derivedRows(spec, rec, plan);
        const st = (id) => (rows.find((r) => r.id === id) || { status: { key: 'drawn', label: '' } }).status;
        const fallDef = (spec.site || []).find((d) => d.id === 'boxFall');
        const fallSt = fallDef ? statusOfValue(spec, fallDef, rec) : { key: 'placeholder', label: '', short: '' };
        const num = (label, value, status) => h('div', { class: 'cmp-num' }, h('span', { class: 'cmp-k' }, label), h('span', { class: 'cmp-v' }, value), statusChip(status.key, status.short || (status.key === 'measured' ? 'Measured' : 'Worked out'), status.label));
        return h(
          'div',
          { class: `cmp-card ${active ? 'is-active' : ''}` },
          h('div', { class: 'cmp-head' }, h('h3', { class: 'cmp-name' }, rec.name), active ? h('span', { class: 'chip st-published' }, 'Open now') : h('button', { class: 'btn btn-small', type: 'button', onclick: () => { app.sites.select(rec.id); closePage(); } }, 'Open')),
          rec.note ? h('p', { class: 'fine cmp-note' }, rec.note) : null,
          h(
            'div',
            { class: 'cmp-counts' },
            h('span', { class: 'cmp-count' }, h('b', null, `${m.done} of ${m.total}`), ' values measured'),
            h('span', { class: `cmp-count ${k.failed.length ? 'is-fail' : 'is-pass'}` }, icon(k.failed.length ? ICONS.fail : ICONS.pass, 16), h('b', null, `${k.passed} of ${k.total}`), ' checks pass', k.failed.length ? h('span', { class: 'fine' }, ` (failing: ${k.failed.join(', ')})`) : null),
          ),
          h(
            'div',
            { class: 'cmp-nums' },
            num('Cover over the gravel', `${k.cover} (manual minimum ${k.coverMin})`, st('cover')),
            num('Mound above the old ground', k.mound, st('moundHeight')),
            num('Fall to the box', k.fall, fallSt),
            num('Overflow reaches daylight', k.overflowDaylight ? 'Yes' : 'No', st('overflowRun')),
          ),
        );
      });
      setKids(
        body,
        h('p', { class: 'callout callout-strong' }, LEARNING),
        h('p', { class: 'fine' }, `One card per saved site, in the order you saved them: the numbers the model works out and the ${app.spec.checks.length} checks. Nothing here ranks the sites.`),
        h('div', { class: 'cmp-grid' }, cards),
        app.sites.list.length < 2 ? h('p', { class: 'fine' }, 'Only the defaults so far. Use "New site" in My site to add a spring.') : null,
      );
    },
  });
}

// --------------------------------------------------------------- site sheet
export function openSiteSheet(app) {
  const spec = app.spec;
  const rec = app.sites.active;
  let plan;
  try {
    plan = planFor(spec, rec);
  } catch (e) {
    plan = null;
  }
  const printBtn = h('button', { class: 'btn', type: 'button', onclick: () => window.print() }, icon(ICONS.print, 18), 'Print');
  openPage({
    title: 'Site sheet',
    cls: 'page-sheet',
    actions: printBtn,
    build(body) {
      const m = measuredCount(spec, rec);
      const about = spec.about || {};
      const meta = spec.meta || {};
      const today = fmtDate(new Date().toISOString());
      const statuses = spec.statuses || {};
      const inputRow = (def) => {
        const st = statusOfValue(spec, def, rec);
        const minDim = def.manualMinDim ? (spec.dims || []).find((d) => d.id === def.manualMinDim) : null;
        return h('tr', null, h('td', null, def.label), h('td', { class: 'num' }, fmtValue(def, valueOf(def, rec))), h('td', null, statusChip(st.key, st.short || st.label), st.key === 'measured' || st.key === 'changed' ? h('span', { class: 'fine block' }, st.label) : null, minDim ? h('span', { class: 'fine block' }, `Manual minimum ${fmtValue(minDim, minDim.value)}`) : null));
      };
      const kids = [];
      kids.push(h('h1', { class: 'sheet-h1' }, `Site sheet: ${rec.name}`));
      kids.push(h('p', { class: 'callout callout-strong' }, h('b', null, LEARNING), ' ', about.checkNumbers || ''));
      kids.push(h('p', { class: 'fine' }, `${m.done} of ${m.total} values measured. Made ${today} with Spring Collection 3D ${app.version || ''}, from the manual of ${meta.manualDate || ''}.`));
      if (rec.note) kids.push(h('p', null, h('b', null, 'Note: '), rec.note));
      kids.push(h('h2', null, 'Site values'));
      kids.push(h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'Value'), h('th', null, 'Now'), h('th', null, 'Status'))), h('tbody', null, (spec.site || []).map(inputRow))));
      // a pick inside a range the manual gives is kept apart from a size the manual is silent on
      const fromManual = (d) => !!(d.slider && d.slider.from === 'manual');
      const picks = designDefs(spec).filter(fromManual);
      const noNumber = designDefs(spec).filter((d) => !fromManual(d));
      const sizeTable = (defs, row) => h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'Size'), h('th', null, 'Now'), h('th', null, 'Status'))), h('tbody', null, defs.map(row)));
      if (picks.length) {
        const pickRow = (def) => {
          const st = statusOfValue(spec, def, rec);
          const range = typeof def.rangeMin === 'number' && typeof def.rangeMax === 'number' ? `The manual says ${fmtValue(def, def.rangeMin)} to ${fmtValue(def, def.rangeMax)}` : '';
          return h('tr', null, h('td', null, def.label), h('td', { class: 'num' }, fmtValue(def, valueOf(def, rec))), h('td', null, statusChip(st.key, st.short || st.label), h('span', { class: 'fine block' }, st.key === 'changed' ? st.label : `The model’s pick inside the manual’s range. ${range}.`)));
        };
        kids.push(h('h2', null, 'Sizes the model picks inside the manual’s range'));
        kids.push(sizeTable(picks, pickRow));
      }
      kids.push(h('h2', null, 'Sizes the manual gives no number for'));
      kids.push(h('p', { class: 'fine' }, statuses.noNumber ? statuses.noNumber.description : ''));
      kids.push(sizeTable(noNumber, inputRow));
      if (plan) {
        kids.push(h('h2', null, 'Sizes the model works out from these values'));
        kids.push(
          h(
            'table',
            { class: 'tbl' },
            h('thead', null, h('tr', null, h('th', null, 'Size'), h('th', null, 'Worked out'), h('th', null, 'Status and rule'))),
            h(
              'tbody',
              null,
              derivedRows(spec, rec, plan).map((r) =>
                h('tr', null, h('td', null, r.label, r.detail ? h('span', { class: 'fine block' }, r.detail) : null), h('td', { class: 'num' }, r.value), h('td', null, statusChip(r.status.key, 'Worked out'), h('span', { class: 'fine block' }, r.status.label), r.rule ? h('span', { class: 'fine block' }, r.rule.quote ? `“${r.rule.quote}” ` : '', r.rule.ref) : null)),
              ),
            ),
          ),
        );
        const failed = plan.checks.filter((c) => !c.pass);
        kids.push(h('h2', null, `Checks: ${plan.checks.length - failed.length} of ${plan.checks.length} pass`));
        kids.push(
          h(
            'ol',
            { class: 'sheet-checks' },
            plan.checks.map((c) => {
              const def = (spec.checks || []).find((x) => x.id === c.id) || {};
              return h('li', { class: c.pass ? 'is-pass' : 'is-fail' }, h('b', null, `${c.pass ? 'Pass' : 'FAIL'}: ${def.title || ''}. `), checkLines(spec, c).join(' '), def.manualRef ? h('span', { class: 'fine' }, ` (${def.manualRef})`) : null);
            }),
          ),
        );
        const notes = plan.notes.filter((n) => n.active && n.text);
        if (notes.length) {
          kids.push(h('h2', null, 'Heads-up'));
          kids.push(h('ul', { class: 'sheet-notes' }, notes.map((n) => h('li', null, noteText(n), n.question ? h('span', { class: 'fine block' }, `Open question: ${n.question}`) : null))));
        }
      } else kids.push(h('p', null, 'The model could not be worked out for these values.'));
      const qs = (app.siteQuestions || []).filter((q) => rec.questions && rec.questions[q]);
      kids.push(h('h2', null, 'Site questions that would change the plan'));
      kids.push(
        h(
          'ul',
          { class: 'sheet-questions' },
          (app.siteQuestions || []).map((q) => {
            const a = (rec.questions || {})[q] || {};
            return h('li', null, h('span', { class: 'qbox', 'aria-hidden': 'true' }, a.done ? '☑' : '☐'), ` ${q}`, a.answer ? h('b', null, `: ${a.answer}`) : null);
          }),
        ),
      );
      if (!qs.length) kids.push(h('p', { class: 'fine' }, 'None answered yet.'));
      kids.push(h('h2', null, 'Read this first'));
      kids.push(h('ul', null, (about.warnings || []).map((w) => h('li', null, w))));
      setKids(body, h('article', { class: 'sheet-doc' }, kids));
    },
  });
}

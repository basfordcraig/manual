// The info card for one part: its name, what it does, its size, its material
// note, its status with the status note, and the manual stage and step it
// comes from; plus the sizes the model has for it right now. All words come
// from spec.parts; all numbers from the model.

import { h, icon, ICONS, setKids, statusChip, toggle } from '../dom.js';
import { fmtValue, fmtShort } from '../units.js';
import { derivedRows } from '../derived.js';

export function createInfoPanel(app) {
  const spec = app.spec;
  const el = h('div', { class: 'panel panel-info' });
  const siteDefs = new Map((spec.site || []).map((d) => [d.id, d]));
  const dimDefs = new Map((spec.dims || []).map((d) => [d.id, d]));
  const sources = spec.sources || {};
  let partId = null;

  // Which worked-out sizes (derived.js) matter for which part.
  const LIVE = {
    tightLayer: ['entryDepth'],
    eye: ['entryDepth'],
    cut: ['entryDepth'],
    keyTrench: ['wallHeight'],
    cutoffWall: ['wallHeight'],
    solidPipe: ['solidFall'],
    collectorPipe: ['collectorFall'],
    gravelBed: ['gravelTop', 'cover'],
    soilCover: ['cover', 'moundHeight'],
    diversionDitch: ['ditchDistance', 'ditchEndBelow'],
    springBox: ['waterDepth', 'gallons', 'boxTop', 'boxFloor', 'inletBelow'],
    boxFrostHeight: ['boxFloor', 'outletDepth'],
    lid: ['boxTop'],
    inlet: ['inletBelow', 'solidFall'],
    overflow: ['waterDepth', 'overflowRun'],
    supplyOutlet: ['outletDepth'],
    drain: ['drainRun'],
    supplyLine: ['outletDepth', 'lineDepth'],
  };
  /** A size of the data file in words, with the manual's bound: "at least 10 in", "6 in (4 in to 6 in)". */
  function boundText(def, v) {
    const t = fmtValue(def, v);
    switch (def.bound) {
      case 'min':
        return `at least ${t}`;
      case 'max':
        return `no more than ${t}`;
      case 'about':
        return `about ${t}`;
      case 'range':
        return typeof def.rangeMin === 'number' && typeof def.rangeMax === 'number' ? `${t} (${fmtShort(def, def.rangeMin)} to ${fmtShort(def, def.rangeMax)})` : t;
      default:
        return t;
    }
  }
  let rowsFor = null; // { plan, rows }
  /** Live numbers that matter for a part, read from the plan (the finished system). */
  function liveRows(id) {
    const plan = app.plan;
    if (!plan || !LIVE[id]) return [];
    if (!rowsFor || rowsFor.plan !== plan) rowsFor = { plan, rows: derivedRows(spec, app.sites.active, plan) };
    return LIVE[id].map((rid) => rowsFor.rows.find((r) => r.id === rid)).filter(Boolean);
  }

  function render() {
    const part = app.partById.get(partId);
    if (!part) return;
    const statuses = spec.statuses || {};
    const st = statuses[part.status] || { label: part.status };
    const anchor = app.model && app.model.anchors && app.model.anchors[partId];
    const absent = !!(anchor && anchor.absent);
    const visible = app.ui.visible[partId] !== false;
    const kids = [];
    kids.push(h('p', { class: 'kicker' }, part.num ? `Part ${part.num} of 25` : 'Helper layer', part.group === 'works' ? ' · collection works' : ' · rest of the system'));
    kids.push(h('p', { class: 'info-does' }, part.does));
    if (absent) kids.push(h('p', { class: 'model-note' }, 'Not built yet at this build step.'));
    kids.push(
      h(
        'div',
        { class: 'info-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => app.focusParts([partId]) }, icon(ICONS.target, 18), 'Centre on it'),
        (() => {
          const t = toggle({ label: 'Shown', checked: visible, onchange: (on) => app.setVisible(partId, on), cls: 'sw-inline' });
          return t;
        })(),
      ),
    );
    kids.push(h('h3', { class: 'group-head' }, 'Size'));
    kids.push(h('p', null, part.size));
    // sizes the model has for this part right now
    const dims = ((app.model && app.model.dims) || []).filter((d) => d.partId === partId);
    const seen = new Set();
    const workedIds = new Set(); // sizes shown above as worked out: not listed a second time below
    const sizeRows = [];
    for (const d of dims) {
      const def = siteDefs.get(d.specId) || dimDefs.get(d.specId);
      const key = `${d.specId}|${d.text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // A size the model works out (the thinnest cover, a fall that follows the tight layer) carries the
      // status of its least certain input, as its label in the picture does: only the bracketed minimum is
      // the manual's number. Any other size carries the status of its own entry in the data file.
      const plain = (k) => (statuses[k] || {}).label || k;
      const worked = d.derived ? { key: d.status, short: 'Worked out', label: `Worked out. Least certain input: ${plain(d.status)}` } : null;
      const s = worked || (def ? app.statusOf(def) : { key: d.status, short: plain(d.status), label: plain(d.status) });
      if (worked) workedIds.add(d.specId);
      sizeRows.push(
        h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, (def && (def.shortLabel || def.label)) || d.id), h('span', { class: 'kv-v' }, d.text), statusChip(s.key, s.short || s.label, s.label), worked ? h('span', { class: 'fine kv-note' }, worked.label) : null, d.caution || (def && def.caution) ? h('span', { class: 'fine kv-note' }, d.caution || def.caution) : null, d.note ? h('span', { class: 'fine kv-note' }, d.note) : null),
      );
    }
    for (const id of part.siteValues || []) {
      const def = siteDefs.get(id);
      if (!def || dims.some((d) => d.specId === id)) continue;
      const s = app.statusOf(def);
      sizeRows.push(h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, def.shortLabel || def.label), h('span', { class: 'kv-v' }, fmtValue(def, app.drawnValue(def))), statusChip(s.key, s.short || s.label, s.label)));
    }
    // Every other size of the data file that shapes this part, also where the model draws no
    // dimension line for it (an angle, a pipe size, a default the manual gives no number for):
    // the card owns up to each number the picture carries.
    const adjustable = [...(part.siteValues || [])];
    for (const id of part.dims || []) {
      const def = dimDefs.get(id);
      if (!def) continue;
      if (def.slider) adjustable.push(id);
      if (dims.some((d) => d.specId === id)) continue;
      const v = def.slider ? app.drawnValue(def) : def.value;
      const s = app.statusOf(def);
      sizeRows.push(h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, def.shortLabel || def.label), h('span', { class: 'kv-v' }, boundText(def, v)), statusChip(s.key, s.short || s.label, s.label), def.caution ? h('span', { class: 'fine kv-note' }, def.caution) : null));
    }
    // the same size is not shown twice: a worked-out row above stands for its twin in the list below
    const TWIN = { coverDepth: 'cover', collectorFall: 'collectorFall' };
    const twins = new Set([...workedIds].map((id) => TWIN[id]).filter(Boolean));
    const live = liveRows(partId).filter((r) => !twins.has(r.id));
    if (sizeRows.length || live.length) {
      kids.push(h('h3', { class: 'group-head' }, 'In the model now'));
      kids.push(h('div', { class: 'kv-list' }, sizeRows, live.map((r) => h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, r.label), h('span', { class: 'kv-v' }, r.value), statusChip(r.status.key, 'Worked out', r.status.label), h('span', { class: 'fine kv-note' }, r.status.label, r.detail ? `. ${r.detail}` : '')))));
      // opens My site at these values, not at its top
      if (adjustable.length) kids.push(h('button', { class: 'btn btn-small', type: 'button', onclick: () => app.openPanel('site', { values: adjustable }) }, 'Change these in My site'));
    }
    kids.push(h('h3', { class: 'group-head' }, 'Status'));
    kids.push(h('p', null, statusChip(part.status, st.label, st.description), ' ', h('span', { class: 'fine' }, st.description || '')));
    if (part.statusNote) kids.push(h('p', null, part.statusNote));
    if (part.statusMore) kids.push(h('p', { class: 'fine' }, part.statusMore));
    if (part.materialNote || (part.materialRows && part.materialRows.length)) {
      kids.push(h('h3', { class: 'group-head' }, 'Material'));
      const rows = part.materialRows && part.materialRows.length ? part.materialRows : null;
      if (rows) {
        for (const r of rows) {
          kids.push(
            h('div', { class: 'usebox' }, rows.length > 1 || r.judgment ? h('p', { class: 'usebox-row' }, h('b', null, r.row), r.judgment ? [' ', statusChip('judgment', statuses.judgment.label)] : null) : null, h('p', { class: 'use' }, h('b', null, 'Use: '), r.use), h('p', { class: 'avoid' }, h('b', null, 'Avoid: '), r.avoid)),
          );
        }
      } else kids.push(h('p', null, part.materialNote));
      if (part.materialMore && part.materialMore.length) {
        kids.push(h('details', { class: 'more' }, h('summary', null, 'More on the material'), h('ul', { class: 'plain-list' }, part.materialMore.map((m) => h('li', null, h('b', null, `${m.label}: `), m.text, m.judgment ? [' ', statusChip('judgment', statuses.judgment.label)] : null)))));
      }
    }
    kids.push(h('h3', { class: 'group-head' }, 'In the manual'));
    kids.push(h('ul', { class: 'ref-list' }, (part.manualRefs || []).map((r) => h('li', null, r))));
    const names = [...new Set((part.sources || []).map((id) => sources[id] && sources[id].name).filter(Boolean))];
    if (names.length) kids.push(h('p', { class: 'fine' }, `Sources named: ${names.join(', ')}.`));
    setKids(el, kids);
  }

  const refresh = () => {
    if (partId && app.shell && app.shell.current === 'info') render();
  };
  app.on('model', refresh);
  app.on('plan', refresh);
  app.on('site', (e) => {
    if (e && e.measured) refresh();
  });
  return {
    el,
    title: () => {
      const p = app.partById.get(partId);
      return p ? p.name : 'Part';
    },
    show(id) {
      partId = id;
      render();
    },
    onShow: render,
    // leaving the card (the X, another tab, a swipe down) takes the part's highlight off again;
    // a build step's own highlight comes back
    onHide() {
      app.restoreHighlight();
    },
  };
}

// Layers: every part with its own switch and its colour-and-pattern chip, the
// Peel and Pull apart sliders, see-through soil and the scale helpers.

import { h, setKids, toggle, guardRange } from '../dom.js';
import { formatFeetInches } from '../../model/index.js';
import { NAMES } from '../labels.js';

export function createLayersPanel(app) {
  const spec = app.spec;
  const parts = spec.parts || [];
  const rows = new Map();
  const swatches = new Map();
  const rowEls = new Map();

  // ------------------------------------------------------------- sliders
  const peelOut = h('output', { class: 'slider-out' });
  const peel = h('input', { type: 'range', class: 'range', min: 0, max: 8, step: 1, value: 0, 'aria-label': 'Peel layers' });
  // a slider answers only to a sideways drag: a thumb scrolling this panel changes nothing
  guardRange(peel, { onLive: (v) => app.setPeel(Math.round(v)), onCommit: (v, { cancelled }) => (cancelled ? sync() : app.setPeel(Math.round(v))) });
  const explodeOut = h('output', { class: 'slider-out' });
  const explode = h('input', { type: 'range', class: 'range', min: 0, max: 100, step: 1, value: 0, 'aria-label': 'Pull the layers apart' });
  guardRange(explode, { onLive: (v) => app.setExplode(v / 100), onCommit: (v, { cancelled }) => (cancelled ? sync() : app.setExplode(v / 100)) });

  const seeThrough = toggle({ label: 'See-through soil', sub: 'Buried parts show through', onchange: (on) => app.setSeeThrough(on) });
  const nameTags = toggle({ label: 'Name tags on the cut faces', sub: 'The main parts, named where a section cuts them', onchange: (on) => app.setNameTags(on) });
  // The runoff lines as they would run with no ditch, to compare. Turning it on also turns Runoff on.
  const noDitch = toggle({
    label: 'Runoff with no ditch',
    sub: 'Where the rain would run if there were no ditch',
    onchange: (on) => {
      if (on && !app.overlaysNow().runoff) app.setOverlay('runoff', true);
      app.setRunoffDitch(!on);
    },
  });
  const helpers = {
    person: toggle({ label: `${formatFeetInches(((spec.drawn || []).find((d) => d.id === 'personHeight') || { value: 6 }).value)} person`, onchange: (on) => app.setHelper('person', on) }),
    shovel: toggle({ label: 'Shovel', onchange: (on) => app.setHelper('shovel', on) }),
    grid: toggle({ label: '1 ft grid', onchange: (on) => app.setHelper('grid', on) }),
  };

  const list = h('div', { class: 'layer-list' });
  const group = (title, items) => [
    h('h3', { class: 'group-head' }, title),
    items.map((p) => {
      const sw = h('span', { class: 'swatch', 'aria-hidden': 'true' });
      swatches.set(p.id, { el: sw, material: p.material });
      const t = toggle({ label: '', onchange: (on) => app.setVisible(p.id, on), cls: 'sw-bare' });
      t.input.setAttribute('aria-label', `Show ${p.name}`);
      const info = h(
        'button',
        { class: 'layer-name', type: 'button', title: 'Open its card', onclick: () => app.showInfo(p.id) },
        h('span', { class: 'layer-num' }, p.num ? String(p.num) : '·'),
        sw,
        h('span', { class: 'layer-text' }, p.name, p.helper ? h('span', { class: 'fine' }, ' (helper layer)') : null),
      );
      rows.set(p.id, t);
      const none = h('span', { class: 'layer-none', hidden: true }, 'Nothing drawn for it in this picture');
      info.querySelector('.layer-text').appendChild(none);
      const row = h('div', { class: 'layer-row' }, info, t);
      rowEls.set(p.id, { row, none, input: t.input });
      return row;
    }),
  ];
  setKids(
    list,
    group(
      'Collection works at the source',
      parts.filter((p) => p.group === 'works' && !p.helper),
    ),
    group(
      'Rest of the system',
      parts.filter((p) => p.group !== 'works' && !p.helper),
    ),
    group(
      'Helper layers',
      parts.filter((p) => p.helper),
    ),
  );

  const el = h(
    'div',
    { class: 'panel panel-layers' },
    h('div', { class: 'slider-block' }, h('div', { class: 'slider-head' }, h('label', { class: 'slider-label' }, NAMES.peel), peelOut), peel, h('p', { class: 'fine' }, 'Removes layers one at a time, from the grass down to the tight layer.')),
    h('div', { class: 'slider-block' }, h('div', { class: 'slider-head' }, h('label', { class: 'slider-label' }, NAMES.pullApart), explodeOut), explode),
    seeThrough,
    nameTags,
    noDitch,
    h('h3', { class: 'group-head' }, NAMES.scaleHelpers),
    h('div', { class: 'helper-row' }, helpers.person, helpers.shovel, helpers.grid),
    h('div', { class: 'row-between' }, h('h3', { class: 'group-head' }, 'Parts'), h('button', { class: 'btn btn-small', type: 'button', onclick: () => app.showAll() }, 'Show all')),
    list,
  );

  function peelLabel(n) {
    const stepsList = (app.viewer && app.viewer.peelSteps) || [];
    if (!n) return 'Nothing removed';
    const s = stepsList[n - 1];
    return s ? `Removed down to: ${s.label}` : `${n} layers removed`;
  }
  function sync() {
    const ui = app.ui;
    const stepsList = (app.viewer && app.viewer.peelSteps) || [];
    peel.max = String(stepsList.length || 8);
    peel.value = String(ui.peel || 0);
    peelOut.textContent = peelLabel(ui.peel || 0);
    explode.value = String(Math.round((ui.explode || 0) * 100));
    explodeOut.textContent = ui.explode > 0.005 ? `${Math.round(ui.explode * 100)}%` : 'Together';
    seeThrough.input.checked = !!ui.seeThrough;
    nameTags.input.checked = !!ui.nameTags;
    noDitch.input.checked = ui.runoffDitch === false && !!app.overlaysNow().runoff;
    for (const [k, t] of Object.entries(helpers)) t.input.checked = !!ui.helpers[k];
    for (const [id, t] of rows) t.input.checked = ui.visible[id] !== false;
  }
  /** A part with nothing drawn in the model as it stands (a build-step part in the finished system): its switch has nothing to hide, and says so. */
  function markEmpty() {
    const v = app.viewer;
    if (!v || typeof v.hasDrawable !== 'function' || !app.model) return;
    for (const [id, r] of rowEls) {
      let has = true;
      try {
        has = !!v.hasDrawable(id);
      } catch (e) {
        has = true;
      }
      r.row.classList.toggle('is-empty', !has);
      r.none.hidden = has;
      r.input.disabled = !has;
    }
  }
  function paintSwatches() {
    if (!app.viewer || !app.viewer.hatchSwatch) return;
    for (const { el: sw, material } of swatches.values()) {
      let url = '';
      try {
        url = app.viewer.hatchSwatch(material) || '';
      } catch (e) {
        url = '';
      }
      sw.style.backgroundImage = url ? `url("${url}")` : '';
    }
  }
  app.on('ui', sync);
  app.on('model', markEmpty);
  app.on('themeApplied', () => setTimeout(paintSwatches, 0));
  let painted = false;
  app.on('model', () => {
    if (!painted) {
      painted = true;
      paintSwatches();
    }
  });
  return {
    el,
    title: 'Layers',
    onShow: () => {
      sync();
      markEmpty();
      paintSwatches();
    },
  };
}

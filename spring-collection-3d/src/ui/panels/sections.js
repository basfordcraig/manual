// Sections: the four 3D cuts, the two position sliders and the key
// (each material's colour and hatch pattern with its name).

import { h, setKids, guardRange } from '../dom.js';
import { formatFeetInches } from '../../model/index.js';

const MODES = [
  ['none', 'None', 'The whole model'],
  ['length', 'Lengthwise', 'Down the centre line, uphill to downhill'],
  ['cross', 'Crosswise', 'Across the bed'],
  ['level', 'Level', 'A plan view at a chosen height'],
  ['corner', 'Corner cutaway', 'One quarter removed'],
];

export function createSectionsPanel(app) {
  const spec = app.spec;
  const modeBtns = {};
  const modes = h(
    'div',
    { class: 'mode-grid', role: 'group', 'aria-label': 'Section' },
    MODES.map(([id, label, sub]) => (modeBtns[id] = h('button', { class: 'mode-btn', type: 'button', 'aria-pressed': 'false', onclick: () => app.setSection({ mode: id }) }, h('span', { class: 'mode-label' }, label), h('span', { class: 'mode-sub' }, sub)))),
  );

  // After the model has been turned by hand: back to looking at the cut face squarely.
  const faceBtn = h('button', { class: 'btn btn-block btn-face', type: 'button', onclick: () => app.faceCut() }, 'Face the cut');
  const crossOut = h('output', { class: 'slider-out' });
  const cross = h('input', { type: 'range', class: 'range', step: 0.25, 'aria-label': 'Crosswise cut position' });
  // A slider answers only to a sideways drag (a thumb scrolling the panel changes nothing), and
  // the crosswise one moves the corner of a corner cutaway without leaving it.
  const moveCross = (z) => {
    const mode = app.sectionNow().mode;
    if (mode === 'cross' || mode === 'corner') app.setSection({ crossZ: z });
    else app.setSection({ mode: 'cross', crossZ: z });
  };
  guardRange(cross, { onLive: moveCross, onCommit: (z, { cancelled }) => (cancelled ? sync() : moveCross(z)) });
  const levelOut = h('output', { class: 'slider-out' });
  const level = h('input', { type: 'range', class: 'range', step: 0.125, 'aria-label': 'Level cut height' });
  const moveLevel = (y) => {
    if (app.sectionNow().mode !== 'level') app.setSection({ mode: 'level', levelY: y });
    else app.setSection({ levelY: y });
  };
  guardRange(level, { onLive: moveLevel, onCommit: (y, { cancelled }) => (cancelled ? sync() : moveLevel(y)) });
  const pipeBtn = h(
    'button',
    {
      class: 'btn btn-small',
      type: 'button',
      onclick: () => {
        const r = ranges();
        app.setSection({ mode: 'level', levelY: r.levelY[2] });
      },
    },
    'Pipe level',
  );
  const crossBlock = h('div', { class: 'slider-block' }, h('div', { class: 'slider-head' }, h('label', { class: 'slider-label' }, 'Crosswise cut: where'), crossOut), cross, h('p', { class: 'fine' }, 'From uphill of the eye to past the wall. Drag sideways. In a corner cutaway it moves the corner.'));
  const levelBlock = h('div', { class: 'slider-block' }, h('div', { class: 'slider-head' }, h('label', { class: 'slider-label' }, 'Level cut: height'), levelOut), h('div', { class: 'range-row' }, level, pipeBtn), h('p', { class: 'fine' }, 'Dragging this one switches to the level cut.'));

  const key = h('div', { class: 'key-grid' });
  const el = h('div', { class: 'panel panel-sections' }, modes, faceBtn, crossBlock, levelBlock, h('h3', { class: 'group-head' }, 'Key to the cut faces'), key, h('p', { class: 'fine' }, 'Each material has its own colour and its own pattern.'));

  function ranges() {
    const r = (app.viewer && app.viewer.sectionRanges) || { crossZ: [-5, 30, 4], levelY: [-6, 7, -0.4] };
    return r;
  }
  function crossText(z) {
    const L = app.model && app.model.layout;
    if (!L) return '';
    if (Math.abs(z) < 0.06) return 'At the eye';
    if (L.zW !== undefined && Math.abs(z - L.zW) < 0.13) return 'At the point of the wall';
    return z < 0 ? `${formatFeetInches(-z)} uphill of the eye` : `${formatFeetInches(z)} downhill of the eye`;
  }
  function levelText(y) {
    const r = ranges();
    if (Math.abs(y - r.levelY[2]) < 0.07) return 'Pipe level';
    if (Math.abs(y) < 0.06) return 'Level with the flat spot';
    return y < 0 ? `${formatFeetInches(-y)} below the flat spot` : `${formatFeetInches(y)} above the flat spot`;
  }
  function sync() {
    const sec = app.sectionNow();
    const r = ranges();
    for (const [id, b] of Object.entries(modeBtns)) b.setAttribute('aria-pressed', String(sec.mode === id));
    faceBtn.disabled = sec.mode === 'none';
    const vs = (app.viewer && app.viewer.state && app.viewer.state.section) || {};
    cross.min = String(r.crossZ[0]);
    cross.max = String(r.crossZ[1]);
    const cz = typeof app.ui.section.crossZ === 'number' ? app.ui.section.crossZ : typeof vs.crossZ === 'number' ? vs.crossZ : r.crossZ[2];
    cross.value = String(cz);
    crossOut.textContent = crossText(Number(cross.value));
    level.min = String(r.levelY[0]);
    level.max = String(r.levelY[1]);
    const ly = typeof app.ui.section.levelY === 'number' ? app.ui.section.levelY : typeof vs.levelY === 'number' ? vs.levelY : r.levelY[2];
    level.value = String(ly);
    levelOut.textContent = levelText(ly);
    crossBlock.classList.toggle('is-active', sec.mode === 'cross' || sec.mode === 'corner');
    levelBlock.classList.toggle('is-active', sec.mode === 'level');
  }
  function paintKey() {
    const look = spec.materialsLook || [];
    setKids(
      key,
      look.map((m) => {
        let url = '';
        try {
          url = (app.viewer && app.viewer.hatchSwatch && app.viewer.hatchSwatch(m.id)) || '';
        } catch (e) {
          url = '';
        }
        return h('div', { class: 'key-item', title: m.patternNote || null }, h('span', { class: 'swatch swatch-lg', 'aria-hidden': 'true', style: url ? { backgroundImage: `url("${url}")` } : null }), h('span', { class: 'key-name' }, m.name));
      }),
    );
  }
  app.on('ui', sync);
  app.on('model', sync);
  app.on('themeApplied', () => setTimeout(paintKey, 0));
  let painted = false;
  app.on('model', () => {
    if (!painted) {
      painted = true;
      paintKey();
    }
  });
  return {
    el,
    title: 'Sections',
    onShow: () => {
      sync();
      paintKey();
    },
  };
}

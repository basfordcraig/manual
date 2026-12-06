// The app shell: top bar (title, zoom, views, quick switches), the tab bar and
// the bottom sheet that holds the panels. On a wide screen the sheet is a side
// panel. The model stays visible behind and beside it.

import { h, icon, ICONS, setKids } from './dom.js';

const TABS = [
  ['steps', 'Steps'],
  ['layers', 'Layers'],
  ['sections', 'Sections'],
  ['site', 'My site'],
  ['checks', 'Checks'],
  ['about', 'About'],
];
const VIEWS = [
  ['3d', '3D'],
  ['top', 'Top'],
  ['side', 'Side'],
  ['front', 'Front'],
  ['reset', 'Reset'],
];
const SWITCHES = [
  ['dimensions', 'Dimensions'],
  ['water', 'Water'],
  ['runoff', 'Runoff'],
  ['frost', 'Frost'],
];
const DEMO_TEXT = {
  ditchWrong: 'Wrong on purpose: a ditch aimed at the spring',
  pipeBlocked: 'Wrong on purpose: a blocked pipe that dams the spring',
};

/** "Stage 3 · step 4 of 7": the same words as the step card. */
function stageLine(app, step) {
  const inStage = app.steps.filter((s) => s.stage === step.stage);
  return inStage.length > 1 ? `Stage ${step.stage} · step ${inStage.indexOf(step) + 1} of ${inStage.length}` : `Stage ${step.stage} · ${step.stageName}`;
}

export function createShell(app, root) {
  const stage = root.querySelector('#stage') || root.appendChild(h('div', { id: 'stage', class: 'stage' }));
  const wide = window.matchMedia('(min-width: 900px), (orientation: landscape) and (min-width: 640px)');

  // ----------------------------------------------------------------- top bar
  const topbar = root.querySelector('#topbar') || root.appendChild(h('header', { id: 'topbar', class: 'topbar' }));
  const zoomBtns = {};
  const zoomSeg = h(
    'div',
    { class: 'seg seg-zoom', role: 'group', 'aria-label': 'Zoom level' },
    ...[
      ['works', 'Collection works'],
      ['site', 'Whole site'],
    ].map(([id, label]) => (zoomBtns[id] = h('button', { class: 'seg-btn', type: 'button', 'aria-pressed': 'false', onclick: () => app.setZoom(id) }, label))),
  );
  const viewBtns = {};
  const viewSeg = h(
    'div',
    { class: 'seg seg-views', role: 'group', 'aria-label': 'View' },
    ...VIEWS.map(([id, label]) => (viewBtns[id] = h('button', { class: 'seg-btn', type: 'button', 'aria-label': id === 'front' ? 'Front, looking uphill' : id === 'reset' ? 'Reset the view' : `${label} view`, onclick: () => app.setView(id) }, label))),
  );
  const stepChip = h('button', { class: 'stepchip', type: 'button', onclick: () => shell.open('steps') });
  const switchBtns = {};
  const switches = h(
    'div',
    { class: 'switches', role: 'group', 'aria-label': 'Quick switches' },
    ...SWITCHES.map(([id, label]) => (switchBtns[id] = h('button', { class: `pill pill-${id}`, type: 'button', 'aria-pressed': 'false', onclick: () => app.setOverlay(id, !app.overlaysNow()[id]) }, h('span', { class: 'pill-dot', 'aria-hidden': 'true' }), label))),
  );
  switchBtns.noDitch = h('button', { class: 'pill pill-noditch', type: 'button', 'aria-pressed': 'false', hidden: true, title: 'Show where the runoff goes with no ditch', onclick: () => app.setRunoffDitch(app.ui.runoffDitch === false) }, 'No ditch');
  switchBtns.runoff.after(switchBtns.noDitch);
  switchBtns.seeThrough = h('button', { class: 'pill pill-see', type: 'button', 'aria-pressed': 'false', onclick: () => app.setSeeThrough(!app.ui.seeThrough) }, h('span', { class: 'pill-dot', 'aria-hidden': 'true' }), 'See-through');
  switches.appendChild(switchBtns.seeThrough);
  setKids(
    topbar,
    h('div', { class: 'tb-row tb-title' }, h('h1', { class: 'title' }, (app.spec.meta && app.spec.meta.title) || 'Spring Collection 3D'), zoomSeg),
    h('div', { class: 'tb-row tb-views' }, viewSeg, stepChip),
    h('div', { class: 'tb-row tb-switches' }, switches),
  );

  // ------------------------------------------------------- banners over the model
  const demoBanner = h('div', { class: 'banner banner-demo', hidden: true, role: 'status' });
  const building = h('div', { class: 'building', 'aria-hidden': 'true' }, 'Building…');
  const stepBar = h('div', { class: 'stepbar', hidden: true });
  const stepBarName = h('button', { class: 'stepbar-name', type: 'button', onclick: () => shell.open('steps') });
  const stepBarBack = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'Back one step', onclick: () => app.prevStep() }, icon(ICONS.back));
  const stepBarNext = h('button', { class: 'btn btn-primary stepbar-next', type: 'button', onclick: () => app.nextStep() }, 'Next', icon(ICONS.next, 18));
  setKids(stepBar, stepBarBack, stepBarName, stepBarNext);

  // --------------------------------------------------------------- the sheet
  const sheetTitle = h('h2', { class: 'sheet-title' });
  const sheetClose = h('button', { class: 'btn btn-icon sheet-close', type: 'button', 'aria-label': 'Close the panel', onclick: () => shell.close() }, icon(ICONS.close));
  const sheetHead = h('div', { class: 'sheet-head' }, h('span', { class: 'grab', 'aria-hidden': 'true' }), sheetTitle, sheetClose);
  const sheetBody = h('div', { class: 'sheet-body' });
  // A strip that stays put above the scrolling part (Back / Next in Steps, the live chip in My site).
  // It is a plain block, not position: sticky.
  const sheetFixed = h('div', { class: 'sheet-fixed' });
  const sheet = h('section', { class: 'sheet', hidden: true, 'aria-label': 'Panel' }, sheetHead, sheetFixed, sheetBody);

  // ----------------------------------------------------------------- tab bar
  const tabBtns = {};
  const badge = h('span', { class: 'badge', hidden: true });
  const tabbar = h(
    'nav',
    { class: 'tabbar', 'aria-label': 'Panels' },
    ...TABS.map(([id, label]) => {
      const b = h('button', { class: 'tab', type: 'button', 'aria-pressed': 'false', dataset: { tab: id }, onclick: () => (shell.current === id ? shell.close() : shell.open(id)) }, h('span', { class: 'tab-ico' }, icon(ICONS[id]), id === 'checks' ? badge : null), h('span', { class: 'tab-label' }, label));
      tabBtns[id] = b;
      return b;
    }),
  );
  topbar.appendChild(demoBanner);
  root.append(building, stepBar, sheet, tabbar);

  let panels = {};
  let lastTab = null;
  const shell = {
    stage,
    current: null,
    setPanels(p) {
      panels = p;
      for (const [id, panel] of Object.entries(p)) {
        panel.el.hidden = true;
        panel.el.dataset.panel = id;
        sheetBody.appendChild(panel.el);
        if (panel.fixed) {
          panel.fixed.hidden = true;
          sheetFixed.appendChild(panel.fixed);
        }
      }
    },
    open(id, { silent = false } = {}) {
      const panel = panels[id];
      if (!panel) return;
      if (shell.current && shell.current !== id && panels[shell.current].onHide) panels[shell.current].onHide();
      for (const [pid, p] of Object.entries(panels)) {
        p.el.hidden = pid !== id;
        if (p.fixed) p.fixed.hidden = pid !== id;
      }
      if (id !== 'info') lastTab = id;
      shell.current = id;
      sheet.hidden = false;
      sheetTitle.textContent = typeof panel.title === 'function' ? panel.title() : panel.title;
      sheet.dataset.panel = id;
      for (const [tid, b] of Object.entries(tabBtns)) b.setAttribute('aria-pressed', String(tid === id));
      if (panel.onShow) panel.onShow();
      sheetBody.scrollTop = 0;
      if (id !== 'info') {
        app.ui.panel = id;
        app.save();
      }
      applyHeight();
      updateStepBar();
      shell.syncInsets();
      if (!silent) app.emit('panel', { id });
    },
    close() {
      if (!shell.current) return;
      const was = shell.current;
      if (panels[was].onHide) panels[was].onHide();
      if (was === 'info' && lastTab && wide.matches) {
        // on a wide screen the side panel goes back to the tab it came from
        shell.current = null;
        shell.open(lastTab);
        return;
      }
      shell.current = null;
      sheet.hidden = true;
      for (const b of Object.values(tabBtns)) b.setAttribute('aria-pressed', 'false');
      app.ui.panel = null;
      app.save();
      updateStepBar();
      shell.syncInsets();
      app.emit('panel', { id: null });
    },
    setTitle(text) {
      sheetTitle.textContent = text;
    },
    setBadge(n) {
      badge.hidden = !(n > 0);
      badge.textContent = n > 0 ? String(n) : '';
      tabBtns.checks.setAttribute('aria-label', n > 0 ? `Checks, ${n} failing` : 'Checks');
    },
    /** Tell the viewer which part of the screen the bars and the sheet cover. */
    syncInsets() {
      if (!app.viewer || !app.viewer.setInsets) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const top = Math.round(topbar.getBoundingClientRect().bottom);
      let right = 0;
      let bottom = 0;
      const tb = tabbar.getBoundingClientRect();
      if (!sheet.hidden) {
        const r = sheet.getBoundingClientRect();
        if (r.left > 40) right = Math.round(W - r.left);
        else bottom = Math.round(H - r.top);
      } else {
        // Also on a wide screen, where the tab bar sits in the bottom right corner: without this
        // the name tags slide under it.
        bottom = Math.round(H - tb.top);
      }
      if (!stepBar.hidden && (sheet.hidden || right)) bottom = Math.max(bottom, Math.round(H - stepBar.getBoundingClientRect().top));
      const key = `${top},${right},${bottom}`;
      if (key === shell._insets) return;
      shell._insets = key;
      app.viewer.setInsets({ top, right, bottom, left: 0 });
    },
    isWide: () => wide.matches,
  };

  // sheet height: about 40% of the screen, draggable taller or shorter, swipe down to close
  function maxHeight() {
    return Math.max(160, window.innerHeight - topbar.getBoundingClientRect().bottom - tabbar.getBoundingClientRect().height - 6);
  }
  function applyHeight() {
    if (wide.matches) {
      sheet.style.height = '';
      return;
    }
    const frac = Math.min(0.9, Math.max(0.2, Number(app.ui.sheetFrac) || 0.4));
    sheet.style.height = `${Math.round(Math.min(maxHeight(), Math.max(150, window.innerHeight * frac)))}px`;
  }
  let drag = null;
  sheetHead.addEventListener('pointerdown', (e) => {
    if (wide.matches || e.target.closest('button')) return;
    drag = { y: e.clientY, h: sheet.getBoundingClientRect().height, t: performance.now(), lastY: e.clientY, lastT: performance.now(), v: 0, moved: false };
    sheetHead.setPointerCapture(e.pointerId);
    sheet.classList.add('dragging');
  });
  sheetHead.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (Math.abs(dy) > 4) drag.moved = true;
    const now = performance.now();
    if (now > drag.lastT) drag.v = (e.clientY - drag.lastY) / (now - drag.lastT);
    drag.lastY = e.clientY;
    drag.lastT = now;
    const hgt = Math.min(maxHeight(), Math.max(90, drag.h - dy));
    sheet.style.height = `${Math.round(hgt)}px`;
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    sheet.classList.remove('dragging');
    try {
      sheetHead.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* not captured */
    }
    const hgt = sheet.getBoundingClientRect().height;
    const dy = e.clientY - d.y;
    if (d.moved && (hgt < 130 || (d.v > 0.7 && dy > 50))) {
      applyHeight();
      shell.close();
      return;
    }
    if (d.moved) {
      app.ui.sheetFrac = Math.round((hgt / window.innerHeight) * 100) / 100;
      app.save();
    }
    shell.syncInsets();
  };
  sheetHead.addEventListener('pointerup', endDrag);
  sheetHead.addEventListener('pointercancel', endDrag);
  // keyboard: the grab handle area also answers to arrow keys when the title has focus
  sheetHead.addEventListener('keydown', (e) => {
    if (wide.matches) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      app.ui.sheetFrac = Math.min(0.9, Math.max(0.2, (Number(app.ui.sheetFrac) || 0.4) + (e.key === 'ArrowUp' ? 0.1 : -0.1)));
      applyHeight();
      shell.syncInsets();
      app.save();
    }
  });

  const onResize = () => {
    applyHeight();
    shell._insets = '';
    shell.syncInsets();
    if (app.viewer && app.viewer.resize) app.viewer.resize();
  };
  window.addEventListener('resize', onResize);
  if (wide.addEventListener) wide.addEventListener('change', onResize);

  // --------------------------------------------------------- keeping in step
  function updateStepBar() {
    const step = app.step ? app.step() : null;
    const show = !!step && !shell.current; // with a panel open, Back and Next are in the Steps panel
    stepBar.hidden = !show;
    if (step) {
      const i = app.steps.indexOf(step);
      stepBarName.textContent = '';
      stepBarName.append(h('span', { class: 'stepbar-kicker' }, stageLine(app, step)), h('span', { class: 'stepbar-title' }, step.name));
      stepBarBack.disabled = i <= 0;
      stepBarNext.firstChild.textContent = i + 1 < app.steps.length ? 'Next' : 'Finish';
    }
  }
  function updateStepChip() {
    const step = app.step ? app.step() : null;
    stepChip.textContent = '';
    if (app.demo && app.demo !== 'none') stepChip.append(h('span', { class: 'stepchip-k' }, 'Showing'), 'A mistake');
    else if (step) stepChip.append(h('span', { class: 'stepchip-k' }, `Stage ${step.stage}`), step.name);
    else stepChip.append(h('span', { class: 'stepchip-k' }, 'Showing'), 'Finished system');
  }
  function updateSwitches() {
    const o = app.overlaysNow();
    for (const [id] of SWITCHES) switchBtns[id].setAttribute('aria-pressed', String(!!o[id]));
    switchBtns.seeThrough.setAttribute('aria-pressed', String(!!app.ui.seeThrough));
    switchBtns.noDitch.hidden = !o.runoff;
    switchBtns.noDitch.setAttribute('aria-pressed', String(app.ui.runoffDitch === false));
    for (const [id, b] of Object.entries(zoomBtns)) b.setAttribute('aria-pressed', String(app.ui.zoom === id));
  }
  function updateDemo() {
    const d = app.demo;
    demoBanner.hidden = !d || d === 'none';
    if (!demoBanner.hidden) {
      setKids(demoBanner, h('span', { class: 'banner-text' }, DEMO_TEXT[d] || ''), h('button', { class: 'btn btn-small', type: 'button', onclick: () => app.setDemo('none') }, 'Show it right'));
    }
    updateStepChip();
  }
  app.on('ui', () => {
    updateSwitches();
    shell.syncInsets();
  });
  app.on('step', () => {
    updateStepBar();
    updateStepChip();
    shell.syncInsets();
  });
  app.on('demo', updateDemo);
  app.on('plan', ({ plan }) => shell.setBadge(plan.checks.filter((c) => !c.pass).length));

  // Escape closes the panel
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shell.current && !document.querySelector('dialog[open]') && !document.querySelector('.page:not([hidden])')) shell.close();
  });
  updateStepChip();
  return shell;
}

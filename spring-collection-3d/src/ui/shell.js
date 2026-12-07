// The app shell: top bar (title, zoom, views, quick switches), the tab bar and
// the bottom sheet that holds the panels. On a wide screen the sheet is a side
// panel. The model stays visible behind and beside it.

import { h, icon, ICONS, setKids } from './dom.js';
import { layerOpened, layerClosed } from './back.js';
import { TABS, VIEWS, ZOOMS, SWITCHES, NAMES } from './labels.js';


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
    ...ZOOMS.map(([id, label]) => (zoomBtns[id] = h('button', { class: 'seg-btn', type: 'button', 'aria-pressed': 'false', onclick: () => app.setZoom(id) }, label))),
  );
  const viewBtns = {};
  const viewSeg = h(
    'div',
    { class: 'seg seg-views', role: 'group', 'aria-label': 'View' },
    ...VIEWS.map(([id, label]) => (viewBtns[id] = h('button', { class: 'seg-btn', type: 'button', 'aria-label': id === 'front' ? 'Front, looking uphill' : id === 'reset' ? 'Reset the view' : `${label} view`, onclick: () => app.setView(id) }, label))),
  );
  // The "?" that opens the "How to use" card. It sits in the title chip, so it is on screen
  // whatever else is open; where the title is hidden (a phone on its side) the chip is the "?" alone.
  const help = app.spec.help || {};
  const helpBtn = h('button', { class: 'helpbtn', type: 'button', 'aria-label': help.buttonLabel || 'Help: how to use this app', title: help.title || null, 'aria-haspopup': 'dialog', onclick: () => app.openHelp() }, icon(ICONS.help, 24));
  const stepChip = h('button', { class: 'stepchip', type: 'button', onclick: () => shell.open('steps') });
  // leaves the build steps (or a mistake shown on purpose) and shows the finished system again
  const stepChipX = h('button', { class: 'stepchip-x', type: 'button', hidden: true, 'aria-label': 'Show the finished system', title: 'Show the finished system', onclick: () => app.showFinished() }, icon(ICONS.close, 18));
  const stepChipBox = h('div', { class: 'stepchip-box' }, stepChip, stepChipX);
  const switchBtns = {};
  const switches = h(
    'div',
    { class: 'switches', role: 'group', 'aria-label': 'Quick switches' },
    ...SWITCHES.map(([id, label]) => (switchBtns[id] = h('button', { class: `pill pill-${id}`, type: 'button', 'aria-pressed': 'false', onclick: () => app.setOverlay(id, !app.overlaysNow()[id]) }, h('span', { class: 'pill-dot', 'aria-hidden': 'true' }), label))),
  );
  switchBtns.noDitch = h('button', { class: 'pill pill-noditch', type: 'button', 'aria-pressed': 'false', hidden: true, title: 'Show where the runoff goes with no ditch', onclick: () => app.setRunoffDitch(app.ui.runoffDitch === false) }, 'No ditch');
  switchBtns.runoff.after(switchBtns.noDitch);
  switchBtns.seeThrough = h('button', { class: 'pill pill-see', type: 'button', 'aria-pressed': 'false', onclick: () => app.setSeeThrough(!app.ui.seeThrough) }, h('span', { class: 'pill-dot', 'aria-hidden': 'true' }), NAMES.seeThrough);
  switches.appendChild(switchBtns.seeThrough);
  setKids(
    topbar,
    h('div', { class: 'tb-row tb-title' }, h('div', { class: 'titlebox' }, h('h1', { class: 'title' }, (app.spec.meta && app.spec.meta.title) || 'Spring Collection 3D'), helpBtn), zoomSeg),
    h('div', { class: 'tb-row tb-views' }, viewSeg, stepChipBox),
    h('div', { class: 'tb-row tb-switches' }, switches),
  );

  // ------------------------------------------------------- banners over the model
  const demoBanner = h('div', { class: 'banner banner-demo', hidden: true, role: 'status' });
  // One line for a first visit. It goes away for good when it is closed.
  const hint = h(
    'div',
    { class: 'hint', hidden: true, role: 'note' },
    h('span', { class: 'hint-text' }, help.hint || 'Tap a part for its card.'),
    h('button', { class: 'btn btn-icon hint-x', type: 'button', 'aria-label': 'Close this hint', onclick: () => app.dismissHint() }, icon(ICONS.close, 18)),
  );
  const building = h('div', { class: 'building', 'aria-hidden': 'true' }, 'Building…');
  const stepBar = h('div', { class: 'stepbar', hidden: true });
  const stepBarName = h('button', { class: 'stepbar-name', type: 'button', onclick: () => shell.open('steps') });
  const stepBarBack = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'Back one step', onclick: () => app.prevStep() }, icon(ICONS.back));
  const stepBarNext = h('button', { class: 'btn btn-primary stepbar-next', type: 'button', onclick: () => app.nextStep() }, NAMES.next, icon(ICONS.next, 18));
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
  root.append(building, hint, stepBar, sheet, tabbar);

  let panels = {};
  let lastTab = null;
  let infoFrom = null; // the panel a part card was opened from: closing the card goes back to it
  let backLayer = null; // the sheet, as one layer for the phone's Back button
  const scrollOf = {}; // where each panel was scrolled to, for this visit
  const heightNow = {}; // a height dragged for a panel that always opens short (see fracFor)
  // The card and the build steps are read next to the model, so they always open at the short
  // height; the owner can drag them taller, and that lasts until the sheet is closed.
  const OPENS_SHORT = new Set(['info', 'steps']);
  const DEFAULT_FRAC = 0.4;
  const fracFor = (id) => {
    const f = OPENS_SHORT.has(id) ? heightNow[id] : app.ui.sheetFracs && app.ui.sheetFracs[id];
    return Math.min(0.9, Math.max(0.2, Number(f) || DEFAULT_FRAC));
  };
  const setFrac = (id, f) => {
    if (OPENS_SHORT.has(id)) heightNow[id] = f;
    else {
      app.ui.sheetFracs = { ...(app.ui.sheetFracs || {}), [id]: f };
      app.save();
    }
  };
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
    /**
     * opts.silent: no 'panel' event. opts.scroll: 'keep' (default: back to where this panel was
     * left) or 'top'. Anything else in opts is handed to the panel's onShow.
     */
    open(id, opts = {}) {
      const panel = panels[id];
      if (!panel) return;
      const { silent = false } = opts;
      const was = shell.current;
      if (was) scrollOf[was] = sheetBody.scrollTop;
      if (was && was !== id && panels[was].onHide) panels[was].onHide();
      for (const [pid, p] of Object.entries(panels)) {
        p.el.hidden = pid !== id;
        if (p.fixed) p.fixed.hidden = pid !== id;
      }
      if (id === 'info') {
        if (was && was !== 'info') infoFrom = was;
        else if (!was) infoFrom = null;
      } else lastTab = id;
      if (was !== id && OPENS_SHORT.has(id) && !opts.returning) delete heightNow[id];
      shell.current = id;
      sheet.hidden = false;
      sheetTitle.textContent = typeof panel.title === 'function' ? panel.title() : panel.title;
      sheet.dataset.panel = id;
      const tabOn = id === 'info' ? infoFrom : id;
      for (const [tid, b] of Object.entries(tabBtns)) b.setAttribute('aria-pressed', String(tid === tabOn));
      if (panel.onShow) panel.onShow(opts);
      if (id !== 'info') {
        app.ui.panel = id;
        app.save();
      }
      applyHeight();
      // a card always starts at its top; a panel comes back where it was left
      sheetBody.scrollTop = id === 'info' || opts.scroll === 'top' ? 0 : scrollOf[id] || 0;
      if (panel.afterShow) panel.afterShow(opts); // may scroll to a row (needs the height to be set)
      updateStepBar();
      shell.syncInsets();
      if (!backLayer) backLayer = layerOpened(() => shell.close());
      if (!silent) app.emit('panel', { id });
    },
    close() {
      if (!shell.current) return;
      const was = shell.current;
      scrollOf[was] = sheetBody.scrollTop;
      if (panels[was].onHide) panels[was].onHide();
      const back = was === 'info' ? infoFrom || (wide.matches ? lastTab : null) : null;
      if (back && panels[back]) {
        // a card opened from a panel (a chip in Checks or Steps, a row in Layers) goes back to that
        // panel, where it was; on a wide screen the side panel goes back to the last tab
        shell.current = null;
        infoFrom = null;
        shell.open(back, { returning: true });
        return;
      }
      infoFrom = null;
      shell.current = null;
      sheet.hidden = true;
      for (const b of Object.values(tabBtns)) b.setAttribute('aria-pressed', 'false');
      app.ui.panel = null;
      app.save();
      updateStepBar();
      shell.syncInsets();
      const layer = backLayer;
      backLayer = null;
      layerClosed(layer);
      app.emit('panel', { id: null });
    },
    /** Close the sheet whatever is in it (a card does not go back to its panel). */
    closeAll() {
      infoFrom = null;
      if (shell.current === 'info' && wide.matches) lastTab = null;
      shell.close();
    },
    get body() {
      return sheetBody;
    },
    get sheet() {
      return sheet;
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
        else {
          // The sheet eases to a new height over a moment (see .sheet in the styles). Measured
          // now it may still be at the height of the panel shown before: the picture would be
          // fitted to that, and nothing fits it again. So use the height it is going to.
          const going = wide.matches || sheet.classList.contains('dragging') ? NaN : parseFloat(sheet.style.height);
          bottom = Math.round(H - (Number.isFinite(going) && going > 0 ? r.bottom - going : r.top));
        }
      } else {
        // Also on a wide screen, where the tab bar sits in the bottom right corner: without this
        // the name tags slide under it.
        bottom = Math.round(H - tb.top);
      }
      if (!stepBar.hidden && (sheet.hidden || right)) bottom = Math.max(bottom, Math.round(H - stepBar.getBoundingClientRect().top));
      if (!hint.hidden) bottom = Math.max(bottom, Math.round(H - hint.getBoundingClientRect().top));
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
    const frac = fracFor(shell.current);
    sheet.style.height = `${Math.round(Math.min(maxHeight(), Math.max(150, window.innerHeight * frac)))}px`;
  }
  // and once the sheet has stopped moving, what it covers is measured again as it stands
  sheet.addEventListener('transitionend', (e) => {
    if (e.target === sheet && e.propertyName === 'height' && !drag) shell.syncInsets();
  });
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
    if (d.moved && shell.current) setFrac(shell.current, Math.round((hgt / window.innerHeight) * 100) / 100);
    shell.syncInsets();
  };
  sheetHead.addEventListener('pointerup', endDrag);
  sheetHead.addEventListener('pointercancel', endDrag);
  // keyboard: the grab handle area also answers to arrow keys when the title has focus
  sheetHead.addEventListener('keydown', (e) => {
    if (wide.matches) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!shell.current) return;
      setFrac(shell.current, Math.min(0.9, Math.max(0.2, fracFor(shell.current) + (e.key === 'ArrowUp' ? 0.1 : -0.1))));
      applyHeight();
      shell.syncInsets();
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
      stepBarNext.firstChild.textContent = i + 1 < app.steps.length ? NAMES.next : 'Finish';
    }
  }
  function updateStepChip() {
    const step = app.step ? app.step() : null;
    const demo = app.demo && app.demo !== 'none';
    stepChip.textContent = '';
    if (demo) stepChip.append(h('span', { class: 'stepchip-k' }, 'Showing'), h('span', { class: 'stepchip-t' }, 'A mistake'));
    else if (step) stepChip.append(h('span', { class: 'stepchip-k' }, `Stage ${step.stage}`), h('span', { class: 'stepchip-t' }, step.name));
    else stepChip.append(h('span', { class: 'stepchip-k' }, 'Showing'), h('span', { class: 'stepchip-t' }, NAMES.finishedSystem));
    stepChipX.hidden = !(step || demo);
    stepChipBox.classList.toggle('has-x', !!(step || demo));
  }
  function updateHint() {
    // not over a build step or a mistake, and not once a panel is open: it is for the first look
    // with no 3D picture there is no part to tap: the hint would point at nothing
    const noPicture = !!(app.viewer && app.viewer.unavailable);
    hint.hidden = !(app.ui.hint && !noPicture && !shell.current && !(app.step && app.step()) && (!app.demo || app.demo === 'none'));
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
    updateHint();
    shell.syncInsets();
  });
  app.on('step', () => {
    updateStepBar();
    updateStepChip();
    updateHint();
    shell.syncInsets();
  });
  app.on('demo', () => {
    updateDemo();
    updateHint();
  });
  app.on('panel', updateHint);
  app.on('plan', ({ plan }) => shell.setBadge(plan.checks.filter((c) => !c.pass).length));

  // Escape closes the panel
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shell.current && !document.querySelector('dialog[open]') && !document.querySelector('.page:not([hidden])')) shell.close();
  });
  updateStepChip();
  updateHint();
  return shell;
}

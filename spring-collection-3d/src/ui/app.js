// The app: holds what is on screen (site values, build step, switches), builds
// the model with the kernel, hands it to the viewer and keeps the panels in step.
// Every number shown comes from the kernel; every word about the system comes
// from spec/model-spec.json.

import { resolveSite, buildModel, FINAL_STATE } from '../model/index.js';
import { h, throttle, debounce } from './dom.js';
import { loadState, saveState } from './store.js';
import { DEFAULTS_ID, DEFAULTS_NAME, defaultsSite, sanitizeSite, overridesOf, statusOfValue, copySite, nextSiteName, uniqueName, valueOf, measurableIds, MEASURED_LABEL } from './sites.js';
import { planFor } from './derived.js';
import { todayIso } from './units.js';
import { toast } from './dialogs.js';
import { siteQuestions } from './manual-extract.js';
import { createShell } from './shell.js';
import { createStepsPanel } from './panels/steps.js';
import { createLayersPanel } from './panels/layers.js';
import { createSectionsPanel } from './panels/sections.js';
import { createSitePanel } from './panels/mysite.js';
import { createChecksPanel } from './panels/checks.js';
import { createAboutPanel } from './panels/about.js';
import { createInfoPanel } from './panels/info.js';

const OVERLAY_KEYS = ['dimensions', 'water', 'runoff', 'frost'];
const MODEL_CACHE_MAX = 6;

/** The spec the viewer labels with: the data file plus the two statuses the app adds to a moved or measured value. */
function viewerSpec(spec) {
  return {
    ...spec,
    statuses: {
      ...spec.statuses,
      measured: { label: MEASURED_LABEL, description: 'A site value the owner has measured and ticked.' },
      changed: { label: 'Your setting', description: 'Moved away from the manual’s number.' },
    },
  };
}

export function startApp({ spec, createViewer, root, noWebGL, version }) {
  const loaded = loadState();
  const st = loaded.state;
  const listeners = new Map();
  const app = {
    spec,
    version,
    st,
    storageOk: loaded.available,
    viewer: null,
    model: null,
    plan: null,
    stepId: null,
    demo: 'none',
    siteQuestions,
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name).delete(fn);
    },
    emit(name, data) {
      for (const fn of listeners.get(name) || []) {
        try {
          fn(data);
        } catch (e) {
          console.error(e);
        }
      }
    },
    toast,
  };

  // ------------------------------------------------------------- persistence
  const persist = debounce(() => {
    const ok = saveState(st);
    if (!ok && app.storageOk) {
      app.storageOk = false;
      app.emit('storage');
    }
  }, 400);
  app.save = persist;
  window.addEventListener('pagehide', () => persist.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist.flush();
  });

  // ------------------------------------------------------------------- sites
  // Whatever is in storage is cleaned before use: entries that are not sites are dropped,
  // values are clamped, and no two sites share an id or a name.
  {
    const stored = (Array.isArray(st.sites) ? st.sites : []).filter((raw) => raw && typeof raw === 'object' && !Array.isArray(raw));
    const seen = new Set([DEFAULTS_ID]);
    const clean = [];
    for (const raw of stored) {
      const site = sanitizeSite(spec, raw, siteQuestions).site;
      if (seen.has(site.id)) continue;
      seen.add(site.id);
      site.name = uniqueName(clean, site.name);
      clean.push(site);
    }
    st.sites = clean;
  }
  const defaults = defaultsSite();
  const findSite = (id) => (id === DEFAULTS_ID ? defaults : st.sites.find((s) => s.id === id) || null);
  if (!findSite(st.activeSite)) st.activeSite = DEFAULTS_ID;
  let resolved = null;
  let siteVersion = 0;

  const sites = {
    get list() {
      return [defaults, ...st.sites];
    },
    get active() {
      return findSite(st.activeSite) || defaults;
    },
    get isDefaults() {
      return st.activeSite === DEFAULTS_ID;
    },
    find: findSite,
    select(id) {
      if (!findSite(id) || id === st.activeSite) return;
      st.activeSite = id;
      siteChanged({ list: true });
    },
    /** The record to write to: a change made on the defaults goes into a new saved site. */
    editable() {
      if (st.activeSite !== DEFAULTS_ID) return sites.active;
      const rec = copySite(defaults, nextSiteName(st.sites));
      st.sites.push(rec);
      st.activeSite = rec.id;
      app.emit('sites', { created: rec });
      toast(`Saved on this device as "${rec.name}". The defaults stay as they are.`, { action: 'Rename', onAction: () => app.emit('renameRequest', rec.id) });
      return rec;
    },
    touch(rec) {
      rec.modified = new Date().toISOString();
      persist();
    },
    create(name, from) {
      const rec = copySite(from || defaults, uniqueName(st.sites, name));
      st.sites.push(rec);
      st.activeSite = rec.id;
      siteChanged({ list: true });
      return rec;
    },
    rename(id, name) {
      const rec = st.sites.find((s) => s.id === id);
      if (!rec) return;
      rec.name = uniqueName(
        st.sites.filter((s) => s.id !== id),
        name,
      );
      sites.touch(rec);
      app.emit('sites', {});
    },
    remove(id) {
      const i = st.sites.findIndex((s) => s.id === id);
      if (i < 0) return;
      st.sites.splice(i, 1);
      if (st.activeSite === id) st.activeSite = DEFAULTS_ID;
      siteChanged({ list: true });
    },
    /** def: an entry of spec.site, or of spec.dims with a slider (stored under design). */
    setValue(def, value, opts = {}) {
      const cur = valueOf(def, sites.active);
      if (cur === value || (typeof cur === 'number' && typeof value === 'number' && Math.abs(cur - value) < 1e-9)) return;
      const rec = sites.editable();
      const target = def.slider ? rec.design : rec.values;
      if (typeof value === 'number' && Math.abs(value - def.value) < 1e-9) delete target[def.id];
      else if (typeof value === 'boolean' && value === !!def.value) delete target[def.id];
      else target[def.id] = value;
      sites.touch(rec);
      siteChanged({ live: !!opts.live, valueId: def.id });
    },
    setMeasured(def, on) {
      const rec = sites.editable();
      if (on) rec.measured[def.id] = todayIso();
      else delete rec.measured[def.id];
      sites.touch(rec);
      app.emit('site', { measured: def.id });
      relabel();
    },
    setNote(text) {
      const rec = sites.editable();
      rec.note = String(text).slice(0, 2000);
      sites.touch(rec);
    },
    setQuestion(text, patch) {
      const rec = sites.editable();
      const cur = rec.questions[text] || { done: false, answer: '' };
      const next = { ...cur, ...patch };
      if (!next.done && !next.answer) delete rec.questions[text];
      else rec.questions[text] = next;
      sites.touch(rec);
      app.emit('site', { question: text });
    },
    /** Back to the data file's defaults: values, design sizes and measured ticks. */
    reset() {
      if (sites.isDefaults) return;
      const rec = sites.active;
      rec.values = {};
      rec.design = {};
      rec.measured = {};
      sites.touch(rec);
      siteChanged({ list: true });
    },
    /** Add a site that came from a file or the clipboard. -> { site, notes } */
    importRaw(raw) {
      const { site, notes } = sanitizeSite(spec, { ...raw, id: undefined }, siteQuestions);
      // a copy of the built-in defaults is a site of its own: it gets an ordinary name
      site.name = site.name === DEFAULTS_NAME ? nextSiteName(st.sites) : uniqueName(st.sites, site.name);
      st.sites.push(site);
      st.activeSite = site.id;
      persist();
      siteChanged({ list: true });
      return { site, notes };
    },
    measurable: measurableIds(spec),
  };
  app.sites = sites;
  app.statusOf = (def) => statusOfValue(spec, def, sites.active);
  app.valueOf = (def) => valueOf(def, sites.active);
  /** The value the model draws with (after the kernel's own clamping). */
  app.drawnValue = (def) => (def.slider ? (resolved.design && resolved.design[def.id] !== undefined ? resolved.design[def.id] : def.value) : resolved[def.id]);

  // ------------------------------------------------------------------- model
  const cache = new Map(); // state key -> model, for the current site values
  const steps = spec.steps || [];
  const stepById = new Map(steps.map((s) => [s.id, s]));
  app.steps = steps;

  const currentState = () => {
    if (app.demo !== 'none') return { ...FINAL_STATE, demo: app.demo };
    const step = app.stepId ? stepById.get(app.stepId) : null;
    return step ? step.state : FINAL_STATE;
  };
  const keyOf = (state) => JSON.stringify(state);
  function modelFor(state) {
    const key = keyOf(state);
    let m = cache.get(key);
    if (m) {
      cache.delete(key);
      cache.set(key, m); // most recently used last
      return m;
    }
    m = buildModel(spec, resolved, state);
    if (m.errors && m.errors.length) console.warn('buildModel:', m.errors);
    cache.set(key, m);
    while (cache.size > MODEL_CACHE_MAX) cache.delete(cache.keys().next().value);
    return m;
  }
  /** Dimension lines of a moved or measured site value carry that status, as the cards do. */
  function decorate(model) {
    if (!model || !model.dims) return model;
    const defs = new Map((spec.site || []).map((d) => [d.id, d]));
    const rec = sites.active;
    let changed = false;
    const dims = model.dims.map((d) => {
      const def = defs.get(d.specId);
      if (!def) return d;
      const s = statusOfValue(spec, def, rec);
      if (s.key !== 'measured' && s.key !== 'changed') return d;
      changed = true;
      return { ...d, status: s.key };
    });
    return changed ? { ...model, dims } : model;
  }
  let buildTimer = 0;
  let buildSeq = 0;
  function showModel({ keepCamera = true, after } = {}) {
    const seq = ++buildSeq;
    clearTimeout(buildTimer);
    root.classList.add('is-building');
    // let the panel repaint first: building the model takes a moment on a phone
    buildTimer = setTimeout(() => {
      if (seq !== buildSeq) return;
      const t0 = performance.now();
      const model = modelFor(currentState());
      const t1 = performance.now();
      app.model = model;
      try {
        app.viewer.setModel(decorate(model), { keepCamera });
      } catch (e) {
        console.error(e);
      }
      const t2 = performance.now();
      root.classList.remove('is-building');
      app.emit('model', { model });
      if (after) after();
      // how long the last change took on this device, for the QA scripts (milliseconds)
      app.timings = { build: Math.round(t1 - t0), viewer: Math.round(t2 - t1), panels: Math.round(performance.now() - t2) };
      prebuildNext();
    }, 16);
  }
  const relabel = debounce(() => {
    if (app.model && app.viewer) app.viewer.setModel(decorate(app.model), { keepCamera: true });
  }, 250);
  let idleHandle = 0;
  function prebuildNext() {
    // the next build step, built while the phone is idle, so "Next" is quick
    if (!app.stepId || app.demo !== 'none') return;
    const i = steps.findIndex((s) => s.id === app.stepId);
    const next = steps[i + 1];
    if (!next || cache.has(keyOf(next.state))) return;
    const run = () => {
      if (app.stepId === steps[i].id && siteVersion === startVersion) modelFor(next.state);
    };
    const startVersion = siteVersion;
    if (idleHandle && window.cancelIdleCallback) window.cancelIdleCallback(idleHandle);
    if (window.requestIdleCallback) idleHandle = window.requestIdleCallback(run, { timeout: 2500 });
    else setTimeout(run, 900);
  }

  const computePlan = () => {
    app.plan = planFor(spec, sites.active, app.demo);
    app.emit('plan', { plan: app.plan });
  };
  const planThrottled = throttle(computePlan, 90);
  const modelDebounced = debounce(() => showModel({ keepCamera: true }), 170);

  function siteChanged({ live = false, list = false, valueId = null } = {}) {
    resolved = resolveSite(spec, overridesOf(sites.active));
    app.site = resolved;
    siteVersion += 1;
    cache.clear();
    persist();
    if (list) app.emit('sites', {});
    app.emit('site', { live, valueId });
    if (live) {
      planThrottled();
      modelDebounced();
    } else {
      planThrottled.cancel();
      computePlan();
      modelDebounced();
      modelDebounced.flush();
    }
  }

  // ---------------------------------------------------------------- switches
  const ui = st.ui;
  app.ui = ui;
  let stepOverlays = null; // the overlays of the build step on screen (the owner's own stay in ui.overlays)
  let stepSection = null;
  app.overlaysNow = () => ({ ...(stepOverlays || ui.overlays) });
  app.sectionNow = () => ({ ...ui.section, mode: stepSection !== null ? stepSection : ui.section.mode });

  function pushOverlays() {
    const o = app.overlaysNow();
    app.viewer.setOverlays({ dimensions: !!o.dimensions, water: !!o.water, runoff: !!o.runoff, frost: !!o.frost, runoffDitch: ui.runoffDitch !== false, person: !!ui.helpers.person, shovel: !!ui.helpers.shovel, grid: !!ui.helpers.grid, labels: true });
  }
  app.setOverlay = (name, on) => {
    if (!OVERLAY_KEYS.includes(name)) return;
    if (stepOverlays) stepOverlays[name] = !!on;
    else ui.overlays[name] = !!on;
    pushOverlays();
    persist();
    app.emit('ui', { overlays: true });
  };
  app.setRunoffDitch = (on) => {
    ui.runoffDitch = !!on;
    pushOverlays();
    persist();
    app.emit('ui', { overlays: true });
  };
  app.setSeeThrough = (on) => {
    ui.seeThrough = !!on;
    app.viewer.setSeeThrough(ui.seeThrough);
    persist();
    app.emit('ui', { seeThrough: true });
  };
  app.setHelper = (name, on) => {
    if (!(name in ui.helpers)) return;
    ui.helpers[name] = !!on;
    pushOverlays();
    persist();
    app.emit('ui', { helpers: true });
  };
  app.setSection = (sec) => {
    const before = app.sectionNow().mode;
    const own = stepSection === null; // the owner's own cut, not a build step's or a mistake's
    if (sec.mode) {
      if (stepSection !== null) stepSection = sec.mode;
      else ui.section.mode = sec.mode;
    }
    if (typeof sec.crossZ === 'number') ui.section.crossZ = sec.crossZ;
    if (typeof sec.levelY === 'number') ui.section.levelY = sec.levelY;
    // A cut is about the layers of the bed, and from the zoom level's distance they are a few
    // millimetres tall on a phone. So when a cut is switched on while the picture is still a
    // named view nobody has turned by hand, come in close on the bed; with the cut off again,
    // go back out to the zoom level. The viewer then faces the new cut itself.
    if (sec.mode && sec.mode !== before && own && app.demo === 'none') {
      const vs = app.viewer.state;
      const want = sec.mode === 'none' ? ui.zoom : 'bed';
      if (vs && vs.userMoved === false && vs.preset !== want) app.viewer.frame(want, { animate: true });
    }
    app.viewer.setSection(sec);
    persist();
    app.emit('ui', { section: true });
  };
  app.setView = (dir) => {
    app.viewer.setView(dir, { animate: true });
    if (dir === 'reset') app.emit('ui', { zoom: true });
  };
  app.setZoom = (level) => {
    ui.zoom = level === 'site' ? 'site' : 'works';
    app.viewer.setZoomLevel(ui.zoom, { animate: true });
    persist();
    app.emit('ui', { zoom: true });
  };
  app.setVisible = (partId, on) => {
    if (on) delete ui.visible[partId];
    else ui.visible[partId] = false;
    app.viewer.setVisible({ [partId]: !!on });
    persist();
    app.emit('ui', { visible: true });
  };
  app.setPeel = (n) => {
    ui.peel = n;
    app.viewer.setPeel(n);
    persist();
    app.emit('ui', { peel: true });
  };
  app.setExplode = (t) => {
    ui.explode = t;
    app.viewer.setExplode(t);
    persist();
    app.emit('ui', { explode: true });
  };
  app.showAll = () => {
    const all = {};
    for (const p of spec.parts || []) all[p.id] = true;
    ui.visible = {};
    ui.peel = 0;
    ui.explode = 0;
    app.viewer.setVisible(all);
    app.viewer.setPeel(0);
    app.viewer.setExplode(0);
    persist();
    app.emit('ui', { visible: true, peel: true, explode: true });
  };
  app.setTheme = (pref) => {
    st.theme = ['light', 'dark'].includes(pref) ? pref : 'system';
    applyTheme();
    persist();
    app.emit('theme');
  };
  const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  app.themeNow = () => (st.theme === 'system' ? (darkQuery && darkQuery.matches ? 'dark' : 'light') : st.theme);
  function applyTheme() {
    const t = app.themeNow();
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#15181c' : '#e8ebee');
    if (app.viewer) app.viewer.setTheme(t);
    app.emit('themeApplied', t);
  }
  if (darkQuery) {
    const onScheme = () => st.theme === 'system' && applyTheme();
    if (darkQuery.addEventListener) darkQuery.addEventListener('change', onScheme);
    else if (darkQuery.addListener) darkQuery.addListener(onScheme);
  }

  // ------------------------------------------------------------- build steps
  app.step = () => (app.stepId ? stepById.get(app.stepId) : null);
  function applyStepView(step, animate) {
    const v = step.view || {};
    app.viewer.setSection({ mode: v.section || 'none' });
    if (v.preset) app.viewer.frame(v.preset, { animate });
    if (v.dir) app.viewer.setView(v.dir, { animate });
    app.viewer.highlight(step.focus && step.focus.length ? step.focus : null);
  }
  /** id of a step, or null for the finished system. */
  app.goStep = (id, { view = true, animate = true } = {}) => {
    const step = id ? stepById.get(id) : null;
    if (app.demo !== 'none') {
      app.demo = 'none';
      computePlan();
      app.emit('demo');
    }
    app.stepId = step ? step.id : null;
    ui.stepId = app.stepId;
    if (step) {
      stepOverlays = { dimensions: false, water: false, runoff: false, frost: false, ...(step.overlays || {}) };
      stepSection = (step.view && step.view.section) || 'none';
    } else {
      stepOverlays = null;
      stepSection = null;
    }
    pushOverlays();
    persist();
    app.emit('step', { step });
    app.emit('ui', { overlays: true, section: true });
    showModel({
      keepCamera: true,
      after: () => {
        if (step) {
          if (view) applyStepView(step, animate);
          else {
            app.viewer.setSection({ mode: stepSection });
            app.viewer.highlight(step.focus && step.focus.length ? step.focus : null);
          }
        } else {
          app.viewer.highlight(null);
          app.viewer.setSection({ mode: ui.section.mode });
          if (view) {
            app.viewer.setZoomLevel(ui.zoom, { animate });
            if (ui.section.mode !== 'none') app.viewer.frame('bed', { animate }); // see setSection
          }
        }
      },
    });
  };
  app.nextStep = () => {
    const i = steps.findIndex((s) => s.id === app.stepId);
    if (i < 0) app.goStep(steps[0] && steps[0].id);
    else if (i + 1 < steps.length) app.goStep(steps[i + 1].id);
    else app.goStep(null);
  };
  app.prevStep = () => {
    const i = steps.findIndex((s) => s.id === app.stepId);
    if (i > 0) app.goStep(steps[i - 1].id);
  };

  // --------------------------------------------- right and wrong (the demos)
  let demoCameraBefore = null;
  app.setDemo = (demo) => {
    const next = demo === 'ditchWrong' || demo === 'pipeBlocked' ? demo : 'none';
    if (next === app.demo) return;
    // Remember where the owner was looking, so "Show it right" puts the picture back there
    // and does not leave them close up on the spot the mistake was shown at.
    if (app.demo === 'none' && next !== 'none') {
      try {
        demoCameraBefore = app.viewer.getCamera();
      } catch (e) {
        demoCameraBefore = null;
      }
    }
    app.demo = next;
    if (next !== 'none' && app.stepId) {
      // the two mistakes are shown on the finished system
      app.stepId = null;
      ui.stepId = null;
      stepOverlays = null;
      stepSection = null;
      app.emit('step', { step: null });
    }
    computePlan();
    app.emit('demo');
    // A mistake is shown with the overlay and the cut that make it plain. Like a build step,
    // these are for the time it is on screen only: the owner's own switches come back after.
    if (next === 'ditchWrong') {
      stepOverlays = { ...ui.overlays, runoff: true };
      stepSection = 'none';
      ui.runoffDitch = true; // the lines must follow this (wrong) ditch, not the no-ditch comparison
    } else if (next === 'pipeBlocked') {
      stepOverlays = { ...ui.overlays, water: true };
      stepSection = 'length';
    } else {
      stepOverlays = null;
      stepSection = null;
    }
    pushOverlays();
    app.emit('ui', { overlays: true, section: true });
    showModel({
      keepCamera: true,
      after: () => {
        if (next === 'ditchWrong') {
          app.viewer.setSection({ mode: 'none' });
          app.viewer.frame('ditch', { animate: true });
          app.viewer.setView('top', { animate: true });
          app.viewer.highlight(['diversionDitch']);
        } else if (next === 'pipeBlocked') {
          app.viewer.setSection({ mode: 'length' });
          app.viewer.frame('bed', { animate: true });
          app.viewer.setView('3d', { animate: true });
          app.viewer.highlight(['solidPipe', 'cutoffWall']);
        } else {
          app.viewer.highlight(null);
          app.viewer.setSection({ mode: ui.section.mode });
          if (demoCameraBefore && Array.isArray(demoCameraBefore.target)) app.viewer.setCamera(demoCameraBefore, { animate: true });
          else app.viewer.setZoomLevel(ui.zoom, { animate: true });
          demoCameraBefore = null;
        }
        app.emit('ui', { section: true });
      },
    });
  };

  // ------------------------------------------------------- focus and picking
  app.focusParts = (ids) => {
    const list = (ids || []).filter(Boolean);
    app.viewer.highlight(list.length ? list : null);
    const anchors = (app.model && app.model.anchors) || {};
    const first = list.find((id) => anchors[id] && !anchors[id].absent) || list.find((id) => anchors[id]);
    if (first) app.viewer.focusPart(first);
  };
  app.partById = new Map((spec.parts || []).map((p) => [p.id, p]));

  // ------------------------------------------------------------ shell, panels
  const shell = createShell(app, root);
  app.shell = shell;
  const panels = {
    steps: createStepsPanel(app),
    layers: createLayersPanel(app),
    sections: createSectionsPanel(app),
    site: createSitePanel(app),
    checks: createChecksPanel(app),
    about: createAboutPanel(app),
    info: createInfoPanel(app),
  };
  shell.setPanels(panels);
  app.openPanel = (name) => shell.open(name);
  app.closePanel = () => shell.close();
  app.showInfo = (partId) => {
    if (!partId || !app.partById.has(partId)) return;
    panels.info.show(partId);
    shell.open('info');
    app.viewer.highlight([partId]);
  };

  // ------------------------------------------------------------- the viewer
  applyTheme();
  resolved = resolveSite(spec, overridesOf(sites.active));
  app.site = resolved;
  const vSpec = viewerSpec(spec);
  let viewer = null;
  let viewerNote = '';
  try {
    viewer = createViewer(shell.stage, { spec: vSpec, theme: app.themeNow(), forceNoWebGL: !!noWebGL });
  } catch (e) {
    console.error(e);
    viewerNote = 'The 3D view could not start on this device. The panels still work.';
    // the viewer's own stand-in: a plain message in place of the picture, and calls that do nothing
    viewer = createViewer(shell.stage, { spec: vSpec, theme: app.themeNow(), forceNoWebGL: true });
  }
  app.viewer = viewer;
  if (viewerNote) toast(viewerNote, { ms: 9000 });

  viewer.on('pick', (hit) => {
    const id = hit && hit.partId;
    if (id) app.showInfo(id);
    else if (shell.current === 'info') {
      shell.close();
      const step = app.step();
      viewer.highlight(step && step.focus && step.focus.length ? step.focus : null);
    }
  });
  const saveCamera = debounce(() => {
    try {
      ui.camera = viewer.getCamera();
      const z = ui.camera && ui.camera.zoomLevel;
      if (z && z !== ui.zoom) {
        ui.zoom = z;
        app.emit('ui', { zoom: true });
      }
      persist();
    } catch (e) {
      /* the camera is a nicety */
    }
  }, 300);
  viewer.on('change', saveCamera);

  // first model: right after the shell is on screen
  const startStep = ui.stepId && stepById.has(ui.stepId) ? ui.stepId : null;
  app.stepId = startStep;
  if (startStep) {
    const step = stepById.get(startStep);
    stepOverlays = { dimensions: false, water: false, runoff: false, frost: false, ...(step.overlays || {}) };
    stepSection = (step.view && step.view.section) || 'none';
  }
  shell.syncInsets();
  app.emit('sites', {});
  app.emit('site', {});
  app.emit('step', { step: app.step() });
  app.emit('ui', { all: true });
  if (ui.panel && panels[ui.panel] && ui.panel !== 'info') shell.open(ui.panel, { silent: true });

  const first = () => {
    const t0 = performance.now();
    const model = modelFor(currentState());
    app.model = model;
    viewer.setVisible({ ...ui.visible });
    viewer.setPeel(ui.peel || 0);
    viewer.setExplode(ui.explode || 0);
    viewer.setSeeThrough(!!ui.seeThrough);
    pushOverlays();
    shell.syncInsets();
    viewer.setModel(decorate(model), { keepCamera: false });
    const sec = { mode: app.sectionNow().mode };
    if (typeof ui.section.crossZ === 'number') sec.crossZ = ui.section.crossZ;
    if (typeof ui.section.levelY === 'number') sec.levelY = ui.section.levelY;
    viewer.setSection(sec);
    const step = app.step();
    if (ui.camera && Array.isArray(ui.camera.target)) {
      viewer.setZoomLevel(ui.zoom, { animate: false });
      viewer.setCamera(ui.camera, { animate: false });
      if (step) viewer.highlight(step.focus && step.focus.length ? step.focus : null);
    } else if (step) applyStepView(step, false);
    else viewer.setZoomLevel(ui.zoom, { animate: false });
    viewer.renderNow();
    computePlan();
    root.classList.remove('is-booting');
    const boot = document.getElementById('boot');
    if (boot) boot.remove();
    app.emit('model', { model });
    app.emit('ui', { all: true });
    app.ready = true;
    app.firstModelMs = Math.round(performance.now() - t0);
    window.dispatchEvent(new CustomEvent('spring-app-ready'));
    prebuildNext();
  };
  requestAnimationFrame(() => setTimeout(first, 0));

  if (!app.storageOk) toast('This browser is not letting the app save on this device. It still works; settings are kept until you close it.', { ms: 8000 });
  return app;
}

export { h };

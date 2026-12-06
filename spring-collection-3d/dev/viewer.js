// Bare harness for the viewer: builds a model with the kernel, mounts the viewer
// full-window and drives every feature from the URL, for screenshots and QA.
//
//   /dev/viewer.html?view=top&section=length&overlays=water,dimensions&peel=3&explode=0.5
//                   &seeThrough=1&theme=dark&zoom=site&step=4-6
//
//   step=<id>            build state of that step (spec.steps[].id); stepview=1 also applies the step's own view
//   demo=ditchWrong|pipeBlocked
//   site.<id>=<number>   site value override (spec units), e.g. site.cutLength=14
//   view=3d|top|side|front   zoom=works|site   frame=works|site|box|ditch|bed|supply
//   section=length|cross|level|corner   crossZ=<ft>   levelY=<ft>
//   overlays=dimensions,water,runoff,frost,person,shovel,grid,nolabels,noditch
//   peel=<n>  explode=<0..1>  seeThrough=1  theme=dark
//   highlight=a,b   focus=<partId>   hide=a,b   insets=top,right,bottom,left
//   ui=1 (buttons for trying things by hand)   nowebgl=1 (show the no-WebGL message)

import spec from '../spec/model-spec.json';
import * as kernel from '../src/model/index.js';
import { createViewer } from '../src/viewer/index.js';

const q = new URLSearchParams(location.search);
const num = (k) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : undefined);
const list = (k) => (q.get(k) || '').split(',').map((s) => s.trim()).filter(Boolean);

const overrides = {};
for (const [k, v] of q) if (k.startsWith('site.')) overrides[k.slice(5)] = v === 'true' ? true : v === 'false' ? false : Number(v);
const site = kernel.resolveSite(spec, overrides);

function stateFor() {
  if (q.get('step')) {
    const id = q.get('step') === 'last' ? spec.steps[spec.steps.length - 1].id : q.get('step');
    const st = spec.steps.find((s) => s.id === id);
    if (st) return { state: st.state, step: st };
  }
  if (q.get('demo')) return { state: { ...kernel.FINAL_STATE, demo: q.get('demo') }, step: null };
  return { state: kernel.FINAL_STATE, step: null };
}

const theme = q.get('theme') === 'dark' ? 'dark' : 'light';
document.body.style.background = theme === 'dark' ? '#15181c' : '#e8ebee';
const stage = document.getElementById('stage');
const viewer = createViewer(stage, { spec, theme, forceNoWebGL: q.get('nowebgl') === '1' });

let current = stateFor();
const t0 = performance.now();
let model = kernel.buildModel(spec, site, current.state);
const buildMs = performance.now() - t0;
viewer.setModel(model, { keepCamera: false });

window.__viewer = viewer;
window.__model = model;
window.__spec = spec;
window.__kernel = kernel;
window.__site = site;
window.__buildMs = buildMs;
window.__picks = [];
if (viewer.on) viewer.on('pick', (p) => window.__picks.push(p));

/** Rebuild for another step (id) or state object, the way the app does. */
window.__setState = (stateOrStepId, keepCamera = true) => {
  const st = typeof stateOrStepId === 'string' ? (spec.steps.find((s) => s.id === stateOrStepId) || {}).state : stateOrStepId;
  model = kernel.buildModel(spec, site, st || kernel.FINAL_STATE);
  window.__model = model;
  viewer.setModel(model, { keepCamera });
  return model;
};

function apply() {
  const a = { animate: false };
  if (q.get('insets')) {
    const [top = 0, right = 0, bottom = 0, left = 0] = list('insets').map(Number);
    viewer.setInsets({ top, right, bottom, left });
  }
  const ov = {};
  for (const name of list('overlays')) {
    if (name === 'nolabels') ov.labels = false;
    else if (name === 'noditch') ov.runoffDitch = false;
    else ov[name] = true;
  }
  if (Object.keys(ov).length) viewer.setOverlays(ov);
  if (q.get('hide')) viewer.setVisible(Object.fromEntries(list('hide').map((id) => [id, false])));
  if (num('peel') !== undefined) viewer.setPeel(num('peel'));
  if (num('explode') !== undefined) viewer.setExplode(num('explode'));
  if (q.get('seeThrough') === '1') viewer.setSeeThrough(true);
  let section = q.get('section');
  let view = q.get('view');
  let frame = q.get('frame');
  const step = current.step;
  if (step && q.get('stepview') === '1') {
    section = section || step.view.section;
    view = view || step.view.dir;
    frame = frame || step.view.preset;
    if (!q.get('highlight') && step.focus && step.focus.length) viewer.highlight(step.focus);
    if (step.overlays) viewer.setOverlays(step.overlays);
  }
  if (section) viewer.setSection({ mode: section, crossZ: num('crossZ'), levelY: num('levelY'), animate: false });
  if (q.get('zoom')) viewer.setZoomLevel(q.get('zoom'), a);
  if (frame) viewer.frame(frame, a);
  if (view) viewer.setView(view, a);
  if (q.get('highlight')) viewer.highlight(list('highlight'));
  if (q.get('focus')) {
    viewer.focusPart(q.get('focus'));
    const c = viewer.getCamera();
    viewer.setCamera(c);
  }
  viewer.renderNow();
}
apply();

if (q.get('ui') === '1' && !viewer.unavailable) {
  const ui = document.getElementById('ui');
  ui.style.display = 'flex';
  const btn = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = fn;
    ui.appendChild(b);
  };
  const slider = (label, min, max, step, value, fn) => {
    const l = document.createElement('label');
    l.textContent = `${label} `;
    const i = document.createElement('input');
    i.type = 'range';
    Object.assign(i, { min, max, step, value });
    i.oninput = () => fn(Number(i.value));
    l.appendChild(i);
    ui.appendChild(l);
  };
  for (const v of ['3d', 'top', 'side', 'front', 'reset']) btn(v, () => viewer.setView(v));
  for (const z of ['works', 'site', 'bed', 'box', 'ditch', 'supply']) btn(z, () => (z === 'works' || z === 'site' ? viewer.setZoomLevel(z) : viewer.frame(z)));
  for (const s of ['none', 'length', 'cross', 'level', 'corner']) btn(`cut:${s}`, () => viewer.setSection({ mode: s }));
  const r = viewer.sectionRanges;
  slider('crossZ', r.crossZ[0], r.crossZ[1], 0.1, r.crossZ[2], (v) => viewer.setSection({ crossZ: v }));
  slider('levelY', r.levelY[0], r.levelY[1], 0.05, r.levelY[2], (v) => viewer.setSection({ levelY: v }));
  slider('peel', 0, viewer.peelSteps.length, 1, 0, (v) => viewer.setPeel(v));
  slider('apart', 0, 1, 0.01, 0, (v) => viewer.setExplode(v));
  const flags = { ...viewer.state.overlays };
  for (const k of ['dimensions', 'water', 'runoff', 'runoffDitch', 'frost', 'person', 'shovel', 'grid', 'labels']) btn(k, () => viewer.setOverlays({ [k]: (flags[k] = !flags[k]) }));
  let see = false;
  btn('see-through', () => viewer.setSeeThrough((see = !see)));
  let dark = theme === 'dark';
  btn('theme', () => viewer.setTheme((dark = !dark) ? 'dark' : 'light'));
  const note = document.getElementById('note');
  note.style.display = 'block';
  viewer.on('pick', (p) => (note.textContent = `pick: ${p.partId || 'nothing'}${p.cut ? ' (cut face)' : ''}`));
}

requestAnimationFrame(() => requestAnimationFrame(() => (window.__ready = true)));

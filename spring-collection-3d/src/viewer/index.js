// Spring Collection 3D: the three.js viewer.
//
//   const viewer = createViewer(container, { spec, theme: 'light' });
//   viewer.setModel(buildModel(spec, site, state));
//
// It draws what the kernel hands it: one mesh per model body, the look of each
// material from spec.materialsLook, dimension lines, flows, markers and anchors
// from the model. It holds no sizes of its own for any part of the system.
// The frame is drawn only when something changes (or while a flow is running).

import * as THREE from 'three';
import { readSpec, entryOf, formatFeetInches, EXPLODE_RANK } from '../model/index.js';
import { paintTile, swatchDataUrl, tileFeet, hexToRgb, mixRgb, rgbToHex } from './patterns.js';
import { buildSurfaceGeometry, buildEdgeSegments, lineGeometry } from './geometry.js';
import { CameraRig } from './rig.js';
import { LabelLayer, injectStyle } from './labels.js';
import { createOverlays } from './overlays.js';

const rad = (d) => (d * Math.PI) / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const THEMES = {
  light: { name: 'light', dark: false, bg: '#e8ebee', ink: '#1d2228', accent: '#c2185b', sky: '#ffffff', bounce: '#cfcac2', hemi: 0.46, sun: 0.6, edge: 0.4, shadow: 0.55 },
  dark: { name: 'dark', dark: true, bg: '#15181c', ink: '#e9edf1', accent: '#ff7ab8', sky: '#f2f6fa', bounce: '#8a8e96', hemi: 0.42, sun: 0.56, edge: 0.6, shadow: 0.6 },
};

// Materials that count as soil for "see-through soil": [opacity]
const SEE_THROUGH = { native: 0.2, fill: 0.2, topsoil: 0.2, berm: 0.34, grass: 0.3 };
// the layers of layout.stackAt, by body id: [lower, upper]
const STACK_KEYS = {
  tight: ['base', 'tTop'],
  native: ['nLo', 'nHi'],
  gravel: ['gLo', 'gHi'],
  membrane1: ['m1Lo', 'm1Hi'],
  clayCap: ['cLo', 'cHi'],
  fillLower: ['flLo', 'flHi'],
  membrane2: ['m2Lo', 'm2Hi'],
  fillTop: ['ftLo', 'ftHi'],
  boxPad: ['pLo', 'pHi'],
  berm: ['bLo', 'bHi'],
};
const MAX_RANK = Math.max(...Object.values(EXPLODE_RANK));
const EXPLODE_GAP = 2.3; // feet between neighbouring layers when fully pulled apart (a view setting, not a size of any part)
const LENGTH_X = 0.02; // the lengthwise cut sits a hair off the centre line, so nothing lies exactly in the cut
const DEFAULT_OVERLAYS = { dimensions: false, water: false, runoff: false, runoffDitch: true, frost: false, person: false, shovel: false, grid: false, labels: true };

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch (e) {
    return false;
  }
}

/** Peel steps, grass first: fixed by the kernel's layer ranks and named from the data file. */
function peelStepsOf(spec) {
  const part = (id) => (spec.parts || []).find((p) => p.id === id) || { name: id };
  const mat = (id) => (spec.materialsLook || []).find((m) => m.id === id) || { name: id };
  const R = EXPLODE_RANK;
  return [
    { rank: R.fillTop, label: mat('topsoil').name, parts: ['soilCover'] },
    { rank: R.membrane2, label: part('secondMembrane').name, parts: ['secondMembrane'] },
    { rank: R.fillLower, label: mat('fill').name, parts: ['soilCover'] },
    { rank: R.clay, label: part('clayCap').name, parts: ['clayCap'] },
    { rank: R.membrane1, label: part('membrane').name, parts: ['membrane'] },
    { rank: R.gravel, label: part('gravelBed').name, parts: ['gravelBed'] },
    { rank: R.wall, label: [part('cutoffWall').name, part('collectorPipe').name, part('solidPipe').name].join(', '), parts: ['cutoffWall', 'collectorPipe', 'solidPipe'] },
    { rank: R.native, label: [part('nativeSoil').name, part('springBox').name, part('diversionDitch').name].join(', '), parts: ['nativeSoil', 'springBox', 'diversionDitch'] },
  ];
}

/** What the page shows when 3D graphics cannot start: a plain message, and an API that does nothing. */
function fallbackViewer(container, spec, themeName, why) {
  injectStyle();
  const root = document.createElement('div');
  root.className = `scv-root${themeName === 'dark' ? ' scv-dark' : ''}`;
  const msg = document.createElement('div');
  msg.className = 'scv-message';
  msg.setAttribute('role', 'alert');
  msg.innerHTML = '<div><strong>The 3D model cannot be shown here.</strong><br>This browser or device did not start 3D graphics (WebGL). Try Chrome on your phone or computer, or turn on hardware acceleration in the browser settings. The lists, checks and build steps still work.</div>';
  root.appendChild(msg);
  root.style.setProperty('--scv-bg', THEMES[themeName === 'dark' ? 'dark' : 'light'].bg);
  container.appendChild(root);
  const look = new Map((spec.materialsLook || []).map((m) => [m.id, m]));
  let theme = themeName === 'dark' ? 'dark' : 'light';
  const noop = () => {};
  const api = {
    unavailable: true,
    reason: String(why || 'WebGL is not available'),
    peelSteps: peelStepsOf(spec),
    sectionRanges: { crossZ: [0, 1, 0], levelY: [0, 1, 0] },
    stats: { frames: 0 },
    on: () => noop,
    hatchSwatch: (id) => {
      const m = look.get(id);
      return m ? swatchDataUrl(m.hatch || m.pattern, theme === 'dark' && m.colourDark ? m.colourDark : m.colour) : '';
    },
    setTheme: (t) => {
      theme = t === 'dark' ? 'dark' : 'light';
      root.classList.toggle('scv-dark', theme === 'dark');
      root.style.setProperty('--scv-bg', THEMES[theme].bg);
    },
    getCamera: () => null,
    dispose: () => root.remove(),
  };
  for (const k of ['setModel', 'setVisible', 'setPeel', 'setExplode', 'setSeeThrough', 'setSection', 'setOverlays', 'setView', 'setZoomLevel', 'frame', 'focusPart', 'highlight', 'setCamera', 'resize', 'renderNow']) api[k] = noop;
  // keep the message in the part of the screen the bars and the open panel leave free
  api.setInsets = (i) => {
    const px = (v) => `${Math.max(0, Math.round(Number(v) || 0)) + 24}px`;
    msg.style.padding = i ? `${px(i.top)} ${px(i.right)} ${px(i.bottom)} ${px(i.left)}` : '';
  };
  return api;
}

/**
 * @param {HTMLElement} container a positioned element; the viewer fills it
 * @param {object} opts { spec, theme: 'light'|'dark', forceNoWebGL }
 */
export function createViewer(container, opts = {}) {
  const spec = opts.spec;
  if (!spec) throw new Error('createViewer: opts.spec is required');
  const themeName0 = opts.theme === 'dark' ? 'dark' : 'light';
  if (opts.forceNoWebGL || !webglAvailable()) return fallbackViewer(container, spec, themeName0, 'WebGL is not available');

  injectStyle();
  const rootEl = document.createElement('div');
  rootEl.className = 'scv-root';
  container.appendChild(rootEl);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    rootEl.remove();
    return fallbackViewer(container, spec, themeName0, e && e.message);
  }
  const canvas = renderer.domElement;
  canvas.className = 'scv-canvas';
  canvas.setAttribute('aria-label', 'Interactive 3D model');
  rootEl.appendChild(canvas);
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft-edged in this three.js release
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);

  const labels = new LabelLayer(rootEl);
  const lostEl = document.createElement('div');
  lostEl.className = 'scv-message';
  lostEl.style.display = 'none';
  lostEl.innerHTML = '<div>The 3D view was paused by the device. It comes back by itself in a moment.</div>';
  rootEl.appendChild(lostEl);

  const A = readSpec(spec);
  const look = new Map((spec.materialsLook || []).map((m) => [m.id, m]));
  const partById = new Map((spec.parts || []).map((p) => [p.id, p]));
  const peelSteps = peelStepsOf(spec);

  // ------------------------------------------------------------------ state
  const S = {
    model: null,
    theme: THEMES[themeName0],
    visible: {},
    peel: 0,
    explode: 0,
    seeThrough: false,
    section: { mode: 'none', crossZ: null, levelY: null },
    overlays: { ...DEFAULT_OVERLAYS },
    highlight: new Set(),
    zoomLevel: 'works',
    preset: 'works',
    dir: '3d',
  };
  const listeners = { pick: new Set(), change: new Set(), focus: new Set() };
  const emit = (name, payload) => {
    for (const fn of listeners[name] || []) {
      try {
        fn(payload);
      } catch (e) {
        console.error(e);
      }
    }
  };
  const stats = { frames: 0, lastFrameMs: 0, lastSetModelMs: 0, calls: 0, triangles: 0 };
  let sectionRanges = { crossZ: [-5, 30, 4], levelY: [-6, 7, -0.4] };

  // ------------------------------------------------------------------ scene
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(S.theme.bg);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x999999, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  const SUN_DIR = new THREE.Vector3(-0.5, 0.82, -0.36).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 3;
  scene.add(hemi, sun, sun.target);
  const bodiesRoot = new THREE.Group();
  const overlayRoot = new THREE.Group();
  scene.add(bodiesRoot, overlayRoot);

  let entries = [];
  const entryById = new Map();
  let shadowDirty = true;
  let shadowFit = null;
  let needsRender = true;
  let rafId = 0;
  let lastTime = 0;
  let lastDraw = 0;
  let lost = false;
  let disposed = false;
  const tmpStack = {};

  // --------------------------------------------------------------- textures
  const textures = new Map(); // "mat|variant" -> { tex, canvas, matId, variant }
  const colourOf = (m) => (S.theme.dark && m.colourDark ? m.colourDark : m.colour);
  const lookColour = (id) => {
    const m = look.get(id);
    return m ? colourOf(m) : '#888888';
  };
  function texFor(matId, variant) {
    const key = `${matId}|${variant}`;
    let t = textures.get(key);
    if (t) return t.tex;
    const m = look.get(matId) || { colour: '#888888', pattern: 'plain', hatch: 'plain' };
    const pattern = variant === 'hatch' ? m.hatch || m.pattern : m.pattern;
    const cv = paintTile(document.createElement('canvas'), pattern, colourOf(m), variant);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    const ft = tileFeet(pattern, variant);
    tex.repeat.set(1 / ft, 1 / ft);
    t = { tex, canvas: cv, matId, variant, pattern };
    textures.set(key, t);
    return tex;
  }
  function repaintTextures() {
    for (const t of textures.values()) {
      const m = look.get(t.matId) || { colour: '#888888' };
      paintTile(t.canvas, t.pattern, colourOf(m), t.variant);
      t.tex.needsUpdate = true;
    }
  }
  const swatches = new Map();
  function hatchSwatch(materialId) {
    const key = `${S.theme.name}|${materialId}`;
    if (swatches.has(key)) return swatches.get(key);
    const m = look.get(materialId);
    const url = m ? swatchDataUrl(m.hatch || m.pattern, colourOf(m)) : '';
    swatches.set(key, url);
    return url;
  }

  // ----------------------------------------------------------------- bodies
  const offsetOfRank = (r) => S.explode * EXPLODE_GAP * Math.max(0, r - 1);
  const pickMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

  /** Thin lines lie exactly on their surface: pull them a hair toward the eye so they do not flicker. */
  function liftLines(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tgl_Position.z -= 6.0e-6 * gl_Position.w;');
    };
    mat.customProgramCacheKey = () => 'scv-lift';
    return mat;
  }

  function surfaceMaterial(body) {
    if (body.ghost) {
      return new THREE.MeshBasicMaterial({ color: S.theme.accent, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide });
    }
    if (body.dark) return new THREE.MeshLambertMaterial({ color: S.theme.dark ? 0x1b2630 : 0x1f3346 });
    const m = new THREE.MeshLambertMaterial({ map: texFor(body.material, 'surface'), polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 12 });
    m.clipShadows = true;
    if (body.overlay) {
      m.transparent = true;
      m.opacity = 0.5;
      m.depthWrite = false;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -1;
    } else if (body.material === 'water') {
      m.transparent = true;
      m.opacity = 0.85;
    }
    return m;
  }

  function makeEntry(body, capOrder) {
    const isPipe = /^pipe/.test(body.material);
    const slab = body.kind === 'slab';
    const geo = buildSurfaceGeometry(body.positions, body.index, { crease: slab ? 36 : 40, uvMode: isPipe ? 'pipe' : 'box' });
    const group = new THREE.Group();
    group.name = body.id;
    const mat = surfaceMaterial(body);
    const mesh = new THREE.Mesh(geo, mat);
    const solidLook = !body.ghost && !body.overlay && body.material !== 'water';
    mesh.castShadow = solidLook;
    mesh.receiveShadow = solidLook;
    if (body.overlay) mesh.renderOrder = 20;
    if (body.ghost) mesh.renderOrder = 21;
    group.add(mesh);
    const e = {
      body,
      id: body.id,
      partId: body.partId,
      matId: body.material,
      rank: body.explodeRank || 0,
      slab,
      group,
      mesh,
      mat,
      geo,
      edges: null,
      edgeMat: null,
      skins: [],
      planes: [],
      pl: [new THREE.Plane(), new THREE.Plane()],
      capable: !body.ghost && !body.dark,
      capOrder,
      st: null,
      caps: null,
      xray: null,
      offset: 0,
      soil: SEE_THROUGH[body.material],
      pickMesh: null,
    };
    // subtle edge lines
    const wantEdges = !body.dark && !body.overlay && body.detail !== 'apron' && body.material !== 'water';
    if (wantEdges) {
      const seg = buildEdgeSegments(body.positions, body.index, slab ? 52 : 34, body.material === 'native' || body.material === 'tight');
      if (seg.length) {
        e.edgeMat = liftLines(new THREE.LineBasicMaterial({ color: body.ghost ? S.theme.accent : S.theme.ink, transparent: true, opacity: body.ghost ? 0.8 : slab ? S.theme.edge * 0.6 : S.theme.edge, depthWrite: false }));
        e.edges = new THREE.LineSegments(lineGeometry(seg), e.edgeMat);
        e.edges.renderOrder = 2;
        group.add(e.edges);
      }
    }
    if (!body.dark && !body.ghost) {
      e.pickMesh = new THREE.Mesh(geo, pickMaterial);
      e.pickMesh.matrixAutoUpdate = true;
    }
    return e;
  }

  function buildSkin(model) {
    const sk = model.groundSkin;
    if (!sk || !sk.index || !sk.index.length) return;
    const L = model.layout;
    const names = sk.bodies || [];
    const nT = sk.index.length / 3;
    const sets = { native: [], fillTop: [], boxPad: [], ditch: [] };
    const ditchOn = L.state.ditch;
    const pos = sk.positions;
    for (let t = 0; t < nT; t++) {
      const name = names[sk.top[t]];
      if (sk.undisturbed[t]) sets.native.push(t);
      else if (name === 'fillTop' || name === 'boxPad') {
        const en = entryById.get(name);
        if (en && en.body.grass) sets[name].push(t);
      } else if (ditchOn && (name === 'native' || name === 'tight')) {
        const a = sk.index[3 * t] * 3;
        const b = sk.index[3 * t + 1] * 3;
        const c = sk.index[3 * t + 2] * 3;
        const x = (pos[a] + pos[b] + pos[c]) / 3;
        const z = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3;
        if (L.ditch.at(x, z).groove < L.ground.O(x, z) - 1e-4) sets.ditch.push(t);
      }
    }
    const add = (tris, hostId, matId, partId) => {
      const host = entryById.get(hostId) || entryById.get('tight');
      if (!tris.length || !host) return;
      const geo = buildSurfaceGeometry(sk.positions, sk.index, { crease: 36, triangles: Uint32Array.from(tris) });
      // the skin is the surface itself: it is drawn where it is, the bodies under it are pushed back,
      // and lines are pulled forward (see liftLines), so nothing fights over the same depth
      const mat = new THREE.MeshLambertMaterial({ map: texFor(matId, 'surface') });
      mat.clipShadows = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = -1;
      host.group.add(mesh);
      host.skins.push({ mesh, mat, matId, partId, soil: SEE_THROUGH[matId] });
    };
    add(sets.native, 'native', 'grass', 'nativeSoil');
    add(sets.fillTop, 'fillTop', 'grass', 'soilCover');
    add(sets.boxPad, 'boxPad', 'grass', 'springBox');
    add(sets.ditch, 'native', 'berm', 'diversionDitch');
  }

  function disposeEntries() {
    for (const e of entries) {
      e.geo.dispose();
      e.mat.dispose();
      if (e.edges) {
        e.edges.geometry.dispose();
        e.edgeMat.dispose();
      }
      for (const s of e.skins) {
        s.mesh.geometry.dispose();
        s.mat.dispose();
      }
      if (e.st) {
        e.st.back.material.dispose();
        e.st.front.material.dispose();
      }
      if (e.caps) for (const c of e.caps) c.material.dispose();
      if (e.capGeo) for (const k of Object.keys(e.capGeo)) e.capGeo[k].dispose();
      if (e.xray) {
        e.xray.mesh.material.dispose();
        if (e.xray.lines) e.xray.lines.material.dispose();
      }
      bodiesRoot.remove(e.group);
    }
    entries = [];
    entryById.clear();
  }

  // ------------------------------------------------------- section planes
  /**
   * The quad a body's cut face is drawn on: the cut plane, no bigger than the body itself
   * (so small parts cost almost nothing). Pattern coordinates are in feet:
   * (z, y) on the lengthwise face, (x, y) on the crosswise face, (x, z) on a level face.
   */
  function capGeometry(e, type) {
    if (!e.capGeo) e.capGeo = {};
    if (e.capGeo[type]) return e.capGeo[type];
    const bb = e.body.bbox;
    const pad = 0.5;
    const x0 = bb.min[0] - pad;
    const x1 = bb.max[0] + pad;
    const y0 = bb.min[1] - pad;
    const y1 = bb.max[1] + pad;
    const z0 = bb.min[2] - pad;
    const z1 = bb.max[2] + pad;
    let pts;
    let uvs;
    if (type === 'length') {
      pts = [0, y0, z0, 0, y0, z1, 0, y1, z1, 0, y1, z0];
      uvs = [z0, y0, z1, y0, z1, y1, z0, y1];
    } else if (type === 'cross') {
      pts = [x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0];
      uvs = [x0, y0, x1, y0, x1, y1, x0, y1];
    } else {
      pts = [x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1];
      uvs = [x0, z0, x1, z0, x1, z1, x0, z1];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeBoundingSphere();
    e.capGeo[type] = g;
    return g;
  }

  /** The cut in force: which planes, and what they remove. */
  function sectionNow() {
    const mode = S.section.mode;
    const zc = S.section.crossZ ?? sectionRanges.crossZ[2];
    const ly = S.section.levelY ?? sectionRanges.levelY[2];
    return { mode, zc, ly };
  }
  /** Is this point in the part of the model the section removes? */
  function removed(x, y, z, tol = 0) {
    const s = sectionNow();
    switch (s.mode) {
      case 'length':
        return x < LENGTH_X - tol;
      case 'cross':
        return z > s.zc + tol;
      case 'level':
        return y > s.ly + tol;
      case 'corner':
        return x < LENGTH_X - tol && z > s.zc + tol;
      default:
        return false;
    }
  }
  /** Is this point on (or just behind) a cut face, so that the cut shows it? */
  function nearCut(x, y, z) {
    const s = sectionNow();
    const onLength = x >= LENGTH_X - 0.06 && x - LENGTH_X <= 2;
    const onCross = z <= s.zc + 0.06 && s.zc - z <= 0.8;
    switch (s.mode) {
      case 'length':
        return onLength;
      case 'cross':
        return onCross;
      case 'level':
        return y - s.ly <= 2.5 && s.ly - y <= 1.6;
      case 'corner':
        return (onLength && z > s.zc - 0.06) || (onCross && x < LENGTH_X + 0.06);
      default:
        return false;
    }
  }

  const overlayPlanes = [new THREE.Plane(), new THREE.Plane()];
  const capLimit = [new THREE.Plane(), new THREE.Plane()];

  function ensureCaps(e) {
    if (e.st || !e.capable) return;
    const mk = (side, op) => {
      const m = new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false });
      m.stencilWrite = true;
      m.stencilFunc = THREE.AlwaysStencilFunc;
      m.stencilFail = op;
      m.stencilZFail = op;
      m.stencilZPass = op;
      const mesh = new THREE.Mesh(e.geo, m);
      mesh.renderOrder = 100 + 4 * e.capOrder + (side === THREE.BackSide ? 0 : 1);
      mesh.visible = false;
      e.group.add(mesh);
      return mesh;
    };
    e.st = { back: mk(THREE.BackSide, THREE.IncrementWrapStencilOp), front: mk(THREE.FrontSide, THREE.DecrementWrapStencilOp) };
    e.caps = [0, 1].map((slot) => {
      const m = new THREE.MeshBasicMaterial({ map: texFor(e.matId, 'hatch'), side: THREE.DoubleSide });
      m.stencilWrite = true;
      m.stencilRef = 0;
      // drawn only where this body's count is not zero, and it puts the count back to zero as it goes,
      // whether it shows or is hidden behind something: the next body starts clean without clearing the screen
      m.stencilFunc = THREE.NotEqualStencilFunc;
      m.stencilFail = THREE.KeepStencilOp;
      m.stencilZFail = THREE.ZeroStencilOp;
      m.stencilZPass = THREE.ZeroStencilOp;
      m.depthFunc = THREE.LessEqualDepth;
      if (e.body.overlay) {
        // water standing in the gravel: laid over the gravel's cut face, not instead of it
        m.blending = THREE.CustomBlending;
        m.blendSrc = THREE.SrcAlphaFactor;
        m.blendDst = THREE.OneMinusSrcAlphaFactor;
        m.opacity = 0.55;
        m.depthWrite = false;
      }
      const mesh = new THREE.Mesh(capGeometry(e, 'length'), m);
      mesh.renderOrder = 100 + 4 * e.capOrder + 2 + slot;
      mesh.visible = false;
      e.group.add(mesh);
      return mesh;
    });
  }

  function applySection() {
    const model = S.model;
    if (!model || !model.layout) return;
    const s = sectionNow();
    const corner = s.mode === 'corner';
    // planes for the overlays: a little into the removed side, so lines that lie in the cut stay
    const loose = 0.15;
    const ov = [];
    if (s.mode === 'length' || corner) ov.push(overlayPlanes[0].set(new THREE.Vector3(1, 0, 0), -(LENGTH_X - loose)));
    if (s.mode === 'cross' || corner) ov.push(overlayPlanes[1].set(new THREE.Vector3(0, 0, -1), s.zc + loose));
    if (s.mode === 'level') ov.push(overlayPlanes[0].set(new THREE.Vector3(0, -1, 0), s.ly + loose));
    overlays.setClip(ov, corner);
    // in the corner cutaway each cut face is only drawn on its own side of the notch
    capLimit[0].set(new THREE.Vector3(0, 0, 1), -s.zc); // lengthwise face: downhill of the crosswise cut
    capLimit[1].set(new THREE.Vector3(-1, 0, 0), LENGTH_X); // crosswise face: on the removed side of the centre line
    for (const e of entries) {
      const planes = e.planes;
      planes.length = 0;
      const types = [];
      if (s.mode === 'length' || corner) {
        planes.push(e.pl[0].set(new THREE.Vector3(1, 0, 0), -LENGTH_X));
        types.push('length');
      }
      if (s.mode === 'cross' || corner) {
        planes.push(e.pl[1].set(new THREE.Vector3(0, 0, -1), s.zc));
        types.push('cross');
      }
      if (s.mode === 'level') {
        planes.push(e.pl[0].set(new THREE.Vector3(0, -1, 0), s.ly + e.offset));
        types.push('level');
      }
      const mats = [e.mat];
      if (e.edgeMat) mats.push(e.edgeMat);
      for (const sk of e.skins) mats.push(sk.mat);
      if (e.xray) {
        mats.push(e.xray.mesh.material);
        if (e.xray.lines) mats.push(e.xray.lines.material);
      }
      for (const m of mats) {
        m.clippingPlanes = planes;
        m.clipIntersection = corner;
      }
      // cut faces
      const bb = e.body.bbox;
      const hitsLength = bb.min[0] < LENGTH_X && bb.max[0] > LENGTH_X;
      const hitsCross = bb.min[2] < s.zc && bb.max[2] > s.zc;
      const hitsLevel = bb.min[1] < s.ly && bb.max[1] > s.ly;
      const active = [];
      for (const t of types) {
        if (t === 'length') active.push(hitsLength && (!corner || bb.max[2] > s.zc));
        else if (t === 'cross') active.push(hitsCross && (!corner || bb.min[0] < LENGTH_X));
        else active.push(hitsLevel);
      }
      const any = e.capable && active.some(Boolean);
      if (any) ensureCaps(e);
      if (!e.st) continue;
      e.st.back.visible = e.st.front.visible = any;
      for (const m of [e.st.back.material, e.st.front.material]) {
        m.clippingPlanes = planes;
        m.clipIntersection = corner;
      }
      e.caps.forEach((cap, slot) => {
        const on = any && !!active[slot];
        cap.visible = on;
        if (!on) return;
        const t = types[slot];
        cap.geometry = capGeometry(e, t);
        cap.position.set(t === 'length' ? LENGTH_X : 0, t === 'level' ? s.ly : 0, t === 'cross' ? s.zc : 0);
        cap.material.clippingPlanes = corner ? [capLimit[slot]] : [];
        cap.material.clipIntersection = false;
      });
    }
    shadowDirty = true;
  }

  // -------------------------------------------------- layers, peel, explode
  function entryVisible(e) {
    if (S.visible[e.partId] === false) return false;
    if (e.rank > MAX_RANK - S.peel) return false;
    return true;
  }
  function partVisible(partId) {
    if (S.visible[partId] === false) return false;
    let has = false;
    for (const e of entries) {
      if (e.partId !== partId) continue;
      has = true;
      if (e.group.visible) return true;
    }
    return !has;
  }
  function offsetOfPart(partId) {
    let off = 0;
    for (const e of entries) if (e.partId === partId && e.offset > off) off = e.offset;
    return off;
  }
  function applyVisibility() {
    for (const e of entries) {
      e.group.visible = entryVisible(e);
      for (const sk of e.skins) sk.mesh.visible = S.visible[sk.partId] !== false;
    }
    shadowDirty = true;
  }
  function applyExplode() {
    for (const e of entries) {
      e.offset = offsetOfRank(e.rank);
      e.group.position.y = e.offset;
    }
    if (S.section.mode === 'level') applySection();
    shadowDirty = true;
  }
  function applyLook() {
    // see-through soil, highlight tint, and dimming of the rest
    const t = S.theme;
    const any = S.highlight.size > 0;
    const bg = new THREE.Color(t.bg);
    const accent = new THREE.Color(t.accent);
    for (const e of entries) {
      const hl = S.highlight.has(e.partId);
      const dim = any && !hl;
      const b = e.body;
      const setLit = (m, soil, isHl, isDim) => {
        if (!m.isMeshLambertMaterial) return;
        const k = isDim ? 0.6 : 1;
        m.color.setScalar(k);
        if (isHl) m.emissive.copy(accent).multiplyScalar(e.slab ? 0.14 : 0.2);
        else if (isDim) m.emissive.copy(bg).multiplyScalar(t.dark ? 0.2 : 0.22);
        else m.emissive.setScalar(0);
        if (b.overlay || b.material === 'water') return;
        const see = S.seeThrough && soil !== undefined;
        if (m.transparent !== see) {
          m.transparent = see;
          m.needsUpdate = true;
        }
        m.opacity = see ? soil : 1;
        m.depthWrite = !see;
      };
      setLit(e.mat, e.soil, hl, dim);
      const see = S.seeThrough && e.soil !== undefined;
      e.mesh.castShadow = !see && !b.ghost && !b.overlay && b.material !== 'water';
      // solid things are drawn top layer first, so what lies under them is thrown away before it is shaded
      e.mesh.renderOrder = b.overlay ? 20 : b.ghost ? 21 : see ? 30 + e.rank : -0.01 * e.rank;
      for (const sk of e.skins) {
        const shl = S.highlight.has(sk.partId);
        setLit(sk.mat, sk.soil, shl, any && !shl);
        sk.mesh.renderOrder = S.seeThrough ? 40 + e.rank : -1;
      }
      if (e.edgeMat && !b.ghost) {
        e.edgeMat.color.set(t.ink);
        e.edgeMat.opacity = (e.slab ? t.edge * 0.6 : t.edge) * (dim ? 0.5 : 1) * (see ? 0.6 : 1);
      }
      if (e.caps) {
        for (const c of e.caps) {
          if (dim) c.material.color.copy(bg).lerp(new THREE.Color(0xffffff), 0.55);
          else c.material.color.setScalar(1);
        }
      }
      // highlighted parts also show through whatever covers them
      if (hl && !e.xray && !b.ghost && !b.dark) {
        // pipes and fittings are slight: they need a stronger tint to be found
        const thin = Math.min(b.bbox.max[0] - b.bbox.min[0], b.bbox.max[1] - b.bbox.min[1], b.bbox.max[2] - b.bbox.min[2]) < 0.6;
        const xm = new THREE.MeshBasicMaterial({ color: t.accent, transparent: true, opacity: e.slab ? 0.06 : thin ? 0.34 : 0.15, depthTest: false, depthWrite: false });
        xm.clippingPlanes = e.planes;
        xm.clipIntersection = S.section.mode === 'corner';
        const xmesh = new THREE.Mesh(e.geo, xm);
        xmesh.renderOrder = 900;
        e.group.add(xmesh);
        let xl = null;
        if (e.edges) {
          const lm = new THREE.LineBasicMaterial({ color: t.accent, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
          lm.clippingPlanes = e.planes;
          lm.clipIntersection = xm.clipIntersection;
          xl = new THREE.LineSegments(e.edges.geometry, lm);
          xl.renderOrder = 901;
          e.group.add(xl);
        }
        e.xray = { mesh: xmesh, lines: xl };
      }
      if (e.xray) {
        e.xray.mesh.visible = hl;
        e.xray.mesh.material.color.set(t.accent);
        if (e.xray.lines) {
          e.xray.lines.visible = hl;
          e.xray.lines.material.color.set(t.accent);
        }
      }
    }
    shadowDirty = true;
  }

  // ------------------------------------------------- helpers for overlays
  function stackTop(x, z) {
    const L = S.model.layout;
    return L.stackAt(x, z, tmpStack).top;
  }
  /** Top of what is drawn at (x, z) with the layers that are switched on. */
  function visibleTop(x, z) {
    const L = S.model.layout;
    const st = L.stackAt(x, z, tmpStack);
    let top = -Infinity;
    for (const id of Object.keys(STACK_KEYS)) {
      const e = entryById.get(id);
      if (!e || !e.group.visible) continue;
      const k = STACK_KEYS[id];
      if (st[k[1]] - st[k[0]] > 0.004 && st[k[1]] > top) top = st[k[1]];
    }
    if (L.state.box && L.box.inOuter(x, z)) {
      const shell = entryById.get('boxShell');
      const lid = entryById.get('lid');
      if (shell && shell.group.visible) top = Math.max(top, lid && lid.group.visible ? L.box.rim + 0.25 : L.box.floor);
    }
    return top;
  }
  /** Can this point be seen (not buried, not cut away)? Used to keep labels off parts that are out of sight. */
  function exposed(p) {
    if (!S.model || !S.model.layout) return false;
    if (S.section.mode !== 'none') {
      if (nearCut(p[0], p[1], p[2])) return true;
      if (removed(p[0], p[1], p[2], 0.06)) return false;
    }
    if (S.seeThrough || S.explode > 0.02) return true;
    return p[1] >= visibleTop(p[0], p[2]) - 0.2;
  }

  // A few points spread over a part's own bodies: where its name tag may sit when the part's
  // anchor is out of the picture (a long pipe seen close in at one end).
  let partPointsOf = { model: null, map: new Map() };
  function partPoints(partId) {
    const model = S.model;
    if (!model) return [];
    if (partPointsOf.model !== model) partPointsOf = { model, map: new Map() };
    let pts = partPointsOf.map.get(partId);
    if (!pts) {
      pts = [];
      for (const body of model.bodies || []) {
        if (body.partId !== partId || body.overlay || !body.positions) continue;
        const n = Math.floor(body.positions.length / 3);
        const take = Math.min(n, 14);
        for (let k = 0; k < take; k++) {
          const i = Math.floor(((k + 0.5) * n) / take) * 3;
          pts.push([body.positions[i], body.positions[i + 1], body.positions[i + 2]]);
        }
        if (pts.length >= 42) break;
      }
      partPointsOf.map.set(partId, pts);
    }
    return pts;
  }

  const overlays = createOverlays({
    root: overlayRoot,
    spec,
    look: lookColour,
    theme: () => S.theme,
    drawn: A.drawn,
    statusLabel: (st) => {
      const s = spec.statuses && spec.statuses[st];
      return s ? String(s.label).split(',')[0] : '';
    },
    entry: (id) => entryOf(spec, id),
    part: (id) => partById.get(id),
    fmt: formatFeetInches,
    state: () => S,
    model: () => S.model,
    partVisible,
    offsetOfPart,
    maxOffset: () => offsetOfRank(MAX_RANK),
    exposed,
    surfaceTop: stackTop,
    partPoints,
  });

  // ----------------------------------------------------------------- camera
  function groundAt(x, z) {
    const m = S.model;
    if (!m || !m.layout) return -Infinity;
    const R = m.layout.siteRect;
    if (x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1) return -Infinity;
    const s = sectionNow();
    if (s.mode === 'length' && x < LENGTH_X) return -Infinity;
    if (s.mode === 'cross' && z > s.zc) return -Infinity;
    if (s.mode === 'corner' && x < LENGTH_X && z > s.zc) return -Infinity;
    const top = stackTop(x, z);
    return s.mode === 'level' ? Math.min(top, s.ly) : top;
  }
  const rig = new CameraRig(camera, rootEl, {
    groundAt,
    onChange: () => invalidate(),
    onSettle: () => {
      sharpen();
      emit('change', { camera: getCamera() });
    },
    onTap: (info) => onTap(info, false),
    onDoubleTap: (info) => onTap(info, true),
  });

  function dirOf(name) {
    const portrait = rig.width / rig.height < 0.85;
    const sec = S.section.mode;
    switch (name) {
      case 'top':
        return { theta: 0, phi: 0.0008 };
      case 'side':
        return { theta: -Math.PI / 2, phi: rad(sec === 'length' || sec === 'corner' ? 87 : 76) };
      case 'front':
        return { theta: 0, phi: rad(sec === 'cross' ? 86 : 72) };
      default:
        // a cut face is looked at squarely enough to read it; with no cut, a tall screen looks more along the works
        if (sec === 'length') return { theta: rad(-58), phi: rad(66) };
        if (sec === 'corner') return { theta: rad(-42), phi: rad(62) };
        if (sec === 'cross') return { theta: rad(-18), phi: rad(64) };
        return { theta: rad(portrait ? -24 : -50), phi: rad(60) };
    }
  }
  function presetBox(name) {
    const L = S.model.layout;
    const b = L.box;
    switch (name) {
      case 'site': {
        const R = L.siteRect;
        const O = L.ground.O;
        const lo = Math.min(O(0, R.z1), O(R.x1, R.z1)) - 2;
        const hi = Math.max(O(0, R.z0), O(R.x1, R.z0)) + 2;
        return { min: [R.x0, lo, R.z0], max: [R.x1, hi, R.z1] };
      }
      case 'box':
        return { min: [b.x0 - 3, Math.min(b.bottom, L.drain.end[1]) - 0.5, b.z0 - 3.5], max: [b.x1 + 3, b.rim + 2, b.z1 + 5] };
      case 'ditch': {
        const a = S.model.anchors.diversionDitch;
        const hp = L.ditch.arms[0].points[0];
        const zLo = hp[2] - 8;
        const zHi = L.zBox1 + 6;
        const half = a ? Math.max(Math.abs(a.bbox.min[0]), Math.abs(a.bbox.max[0])) : 40;
        return { min: [-half, L.ground.O(0, zHi) - 3, zLo], max: [half, L.ground.O(half, zLo) + 2, zHi] };
      }
      case 'bed': {
        const ol = L.bed.membraneOutline;
        let x0 = -6;
        let x1 = 6;
        let z0 = -3;
        let z1 = L.zWd + 1;
        if (ol && ol.length) {
          x0 = Math.min(...ol.map((p) => p[0]));
          x1 = Math.max(...ol.map((p) => p[0]));
          z0 = Math.min(...ol.map((p) => p[1]));
          z1 = Math.max(...ol.map((p) => p[1]));
        }
        const top = Math.max(L.gT + 1.2, stackTop(0, (L.zCap + L.zW) / 2));
        return { min: [x0 - 1.2, L.wall.bottomAt(L.zWd) - 0.4, z0 - 1.5], max: [x1 + 1.2, top + 0.4, z1 + 2] };
      }
      case 'supply': {
        const e = L.supplyLine.end;
        return { min: [-7, e[1] - 1.5, b.z0 - 4], max: [7, b.rim + 2.5, e[2] + 2] };
      }
      default:
        return { min: L.extents.works.min.slice(), max: L.extents.works.max.slice() };
    }
  }
  /** What a preset has to keep in view: a centre to look at and the points that must stay on screen. */
  function presetFit(name) {
    const box = presetBox(name);
    const L = S.model.layout;
    const lift = offsetOfRank(MAX_RANK);
    // what a section has cut away does not need to be in the picture
    const sec = sectionNow();
    if (sec.mode === 'length' && box.max[0] > LENGTH_X + 2) box.min[0] = Math.max(box.min[0], LENGTH_X);
    if (sec.mode === 'cross' && box.min[2] < sec.zc - 2) box.max[2] = Math.min(box.max[2], sec.zc);
    if (sec.mode === 'level' && box.min[1] < sec.ly - 0.5) box.max[1] = Math.min(box.max[1], sec.ly);
    const cx = (box.min[0] + box.max[0]) / 2;
    const cz = (box.min[2] + box.max[2]) / 2;
    const pts = [];
    if (name === 'works' || name === 'site') {
      // long and on a slope: follow the ground instead of a box full of air and of earth nobody sees
      const deep = S.section.mode !== 'none' || S.peel > 0 || S.seeThrough;
      const O = L.ground.O;
      const head = name === 'site' ? 2 : 1.5;
      for (const fx of [0, 0.5, 1]) {
        for (const fz of [0, 0.5, 1]) {
          const x = box.min[0] + (box.max[0] - box.min[0]) * fx;
          const z = box.min[2] + (box.max[2] - box.min[2]) * fz;
          const o = O(x, z);
          const top = sec.mode === 'level' ? Math.min(o + head, sec.ly) : o + head;
          pts.push([x, top + lift, z], [x, deep && name === 'works' ? Math.min(o - 1, box.min[1]) : Math.min(o, top) - 1, z]);
        }
      }
      return { centre: [cx, O(cx, cz) + lift / 2, cz], points: pts };
    }
    for (let i = 0; i < 8; i++) pts.push([i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] + lift : box.min[1], i & 4 ? box.max[2] : box.min[2]]);
    return { centre: [cx, (box.min[1] + box.max[1] + lift) / 2, cz], points: pts };
  }
  function goFrame(preset, dirName, animate = true) {
    if (!S.model || !S.model.layout) return;
    const f = presetFit(preset);
    const g = rig.goal();
    const d = dirName ? dirOf(dirName) : { theta: g.theta, phi: g.phi };
    if (dirName) rig.userMoved = false;
    rig.goTo({ target: f.centre, distance: rig.fitPoints(f.points, f.centre, d.theta, d.phi, preset === 'site' ? 1.02 : 1.1), theta: d.theta, phi: d.phi }, { animate });
  }
  function updateBounds() {
    const L = S.model && S.model.layout;
    if (!L) return;
    const e = L.extents.site;
    rig.bounds = { min: [e.min[0], e.min[1], e.min[2]], max: [e.max[0], e.max[1] + EXPLODE_GAP * MAX_RANK, e.max[2]] };
    const box = presetBox('site');
    rig.maxDistance = rig.fitDistance(box, rad(-40), rad(60), 1) * 1.5;
  }
  function getCamera() {
    // moved: false while the picture is still one of the named views, as framed (nobody has turned it by hand)
    return { ...rig.getState(), zoomLevel: S.zoomLevel, preset: S.preset, dir: S.dir, moved: !!rig.userMoved };
  }

  function fitShadow() {
    const g = rig.goal();
    const size = clamp(g.distance * 0.7, 28, 260);
    const f = shadowFit;
    if (f && Math.abs(Math.log(size / f.size)) < 0.3 && f.centre.distanceTo(g.target) < f.size * 0.3) return;
    shadowFit = { size, centre: g.target.clone() };
    sun.position.copy(g.target).addScaledVector(SUN_DIR, 500);
    sun.target.position.copy(g.target);
    sun.target.updateMatrixWorld();
    const c = sun.shadow.camera;
    c.left = -size;
    c.right = size;
    c.top = size;
    c.bottom = -size;
    c.near = 100;
    c.far = 1100;
    c.updateProjectionMatrix();
    sun.shadow.normalBias = 0.02 + size * 0.0016;
    shadowDirty = true;
  }

  // ---------------------------------------------------------------- picking
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function refinePart(e, p) {
    if (e.id !== 'native' && e.id !== 'tight') return e.partId;
    const L = S.model.layout;
    const st = L.state;
    const x = p.x;
    const z = p.z;
    if (Math.hypot(x - L.eye[0], z - L.eye[2]) < 0.7 && Math.abs(p.y - L.eye[1]) < 0.7 && st.cutProgress > 0) return 'eye';
    if (st.keyTrench && !st.wall && L.wall.inWall(x, z)) return 'keyTrench';
    const o = L.ground.O(x, z);
    if (L.channel && L.channel.surf(x, z) < o - 0.02 && Math.abs(p.y - L.channel.surf(x, z)) < 0.25) return 'tempChannel';
    if (L.cut.surf && L.cut.surf(x, z) < o - 0.02 && Math.abs(p.y - L.cut.surf(x, z)) < 0.25) return 'cut';
    if (st.ditch && L.ditch.at(x, z).groove < o - 1e-3 && S.visible.diversionDitch !== false) return 'diversionDitch';
    return e.partId;
  }
  function pickAt(px, py) {
    if (!S.model || !S.model.layout) return null;
    const u = rig;
    ndc.set((px / u.width) * 2 - 1, -(py / u.height) * 2 + 1);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    const ray = raycaster.ray;
    const s = sectionNow();
    let surf = null;
    let surfSoil = null;
    let cap = null;
    const tmp = new THREE.Vector3();
    for (const e of entries) {
      if (!e.pickMesh || !e.group.visible) continue;
      e.pickMesh.position.y = e.offset;
      e.pickMesh.updateMatrixWorld(true);
      const hits = raycaster.intersectObject(e.pickMesh, false);
      if (!hits.length) continue;
      // nearest face that is turned to the eye and not cut away
      for (const h of hits) {
        const q = h.point;
        if (removed(q.x, q.y - e.offset, q.z)) continue;
        if (h.face && h.face.normal.dot(ray.direction) > 0) continue;
        const see = S.seeThrough && e.soil !== undefined;
        if (see) {
          if (!surfSoil || h.distance < surfSoil.distance) surfSoil = { distance: h.distance, e, point: q.clone() };
        } else if (!surf || h.distance < surf.distance) surf = { distance: h.distance, e, point: q.clone() };
        break;
      }
      // cut faces: the ray is inside the body where it meets the plane if it still has an odd number of faces to cross
      if (!e.capable || !e.planes.length) continue;
      e.planes.forEach((pl, slot) => {
        const denom = pl.normal.dot(ray.direction);
        if (Math.abs(denom) < 1e-9) return;
        const t = -(ray.origin.dot(pl.normal) + pl.constant) / denom;
        if (!(t > 0)) return;
        ray.at(t, tmp);
        if (s.mode === 'corner') {
          if (slot === 0 && !(tmp.z > s.zc)) return;
          if (slot === 1 && !(tmp.x < LENGTH_X)) return;
        }
        let beyond = 0;
        for (const h of hits) if (h.distance > t + 1e-6) beyond++;
        if (beyond % 2 === 1) {
          if (!cap || t < cap.distance - 1e-4 || (Math.abs(t - cap.distance) <= 1e-4 && e.capOrder > cap.e.capOrder)) cap = { distance: t, e, point: tmp.clone(), cut: true };
        }
      });
    }
    let best = surf;
    if (cap && (!best || cap.distance <= best.distance + 1e-3)) best = cap;
    if (!best) best = surfSoil;
    if (!best) return null;
    const p = best.point;
    const partId = best.cut ? best.e.partId : refinePart(best.e, new THREE.Vector3(p.x, p.y - best.e.offset, p.z));
    return { partId, bodyId: best.e.id, point: [p.x, p.y, p.z], cut: !!best.cut };
  }
  let lastTapHit = null; // what the first tap of a double tap picked
  function onTap(info, double) {
    const lab = labels.partOf(info.target);
    let hit = null;
    if (double && lastTapHit && performance.now() - lastTapHit.t < 700) {
      // The first tap may have opened a panel, which moves the picture under the finger:
      // the second tap means the same part, not whatever is under it now.
      hit = lastTapHit.hit;
    } else if (lab && lab.partId) hit = { partId: lab.partId, label: lab.id };
    else hit = pickAt(info.x, info.y);
    if (double) {
      lastTapHit = null;
      if (hit && hit.partId) {
        focusPart(hit.partId, { point: hit.point });
        emit('focus', hit);
      }
      return;
    }
    lastTapHit = hit && hit.partId ? { hit, t: performance.now() } : null;
    emit('pick', hit || { partId: null });
  }

  // ---------------------------------------------------------------- render
  const projV = new THREE.Vector3();
  function project(world, out) {
    projV.set(world[0], world[1], world[2]).project(camera);
    out.x = (projV.x * 0.5 + 0.5) * rig.width;
    out.y = (-projV.y * 0.5 + 0.5) * rig.height;
    out.z = projV.z;
    return projV.z > -1 && projV.z < 1;
  }
  function refreshLabels() {
    labels.setItems(overlays.labelItems());
  }
  function render() {
    if (lost || disposed) return;
    const t0 = performance.now();
    needsRender = false;
    fitShadow();
    if (shadowDirty) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
    }
    overlays.showLines(labels.update(project, rig.width, rig.height, rig.insets));
    renderer.render(scene, camera);
    stats.frames++;
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    stats.lastFrameMs = performance.now() - t0;
    lastDraw = t0;
  }
  // ------------------------------------------------- sharpness on slow devices
  // A still picture is always drawn at full sharpness (device pixels, at most 2x). If a device cannot
  // keep up while the model is being turned, the moving frames are drawn a step coarser, and the
  // picture is sharpened again the moment it comes to rest.
  const fullRatio = () => Math.min(window.devicePixelRatio || 1, 2);
  let ratioNow = fullRatio();
  let moveRatio = ratioNow; // what this device manages while moving; learned, forgotten when the load changes
  let slowRun = 0;
  let prevMoveFrame = 0;
  function setRatio(r) {
    if (Math.abs(r - ratioNow) < 0.01) return;
    ratioNow = r;
    renderer.setPixelRatio(r);
    renderer.setSize(rig.width, rig.height, false);
    needsRender = true;
  }
  function relearnPace() {
    moveRatio = fullRatio();
    slowRun = 0;
  }
  function sharpen() {
    prevMoveFrame = 0;
    slowRun = 0;
    if (ratioNow < fullRatio() - 0.01) {
      setRatio(fullRatio());
      schedule();
    }
  }
  function pace(now) {
    if (opts.adaptive === false) return;
    if (ratioNow > moveRatio + 0.01) setRatio(moveRatio);
    if (prevMoveFrame) {
      // four frames in a row slower than about 24 a second: one step coarser (never below 1x)
      if (now - prevMoveFrame > 42) slowRun++;
      else slowRun = 0;
      if (slowRun >= 4 && moveRatio > 1) {
        moveRatio = Math.max(1, moveRatio * 0.75);
        setRatio(moveRatio);
        slowRun = 0;
      }
    }
    prevMoveFrame = now;
  }

  function frame(now) {
    rafId = 0;
    if (lost || disposed) return;
    const dt = lastTime ? Math.min(100, now - lastTime) : 16;
    lastTime = now;
    const camMoving = rig.update(dt);
    const flowing = overlays.animating();
    // a flow on its own is drawn at about 30 frames a second: easy on the battery
    const due = needsRender || camMoving || (flowing && now - lastDraw > 30);
    if (due) {
      if (rig.busy) pace(now);
      else prevMoveFrame = 0;
      overlays.animate(flowing ? Math.min(100, now - (lastFlow || now)) : 0, rig.state.distance);
      lastFlow = now;
      render();
    }
    if (camMoving || flowing || needsRender) schedule();
    else lastTime = 0;
  }
  let lastFlow = 0;
  function schedule() {
    if (!rafId && !lost && !disposed) rafId = requestAnimationFrame(frame);
  }
  function invalidate() {
    needsRender = true;
    schedule();
  }
  function renderNow() {
    if (lost || disposed) return;
    rig.update(0);
    overlays.animate(0, rig.state.distance);
    render();
  }

  function resize() {
    const w = Math.max(1, rootEl.clientWidth);
    const h = Math.max(1, rootEl.clientHeight);
    relearnPace();
    ratioNow = fullRatio();
    renderer.setPixelRatio(ratioNow);
    renderer.setSize(w, h, false);
    const turned = rig.width !== w || rig.height !== h;
    rig.setViewport(w, h);
    if (S.model && S.model.layout) {
      updateBounds();
      // still on a named view: fit it to the new shape of the window (a phone turned on its side)
      if (turned && !rig.userMoved) goFrame(S.preset, S.dir, false);
    }
    invalidate();
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(rootEl);
  const onWinResize = () => resize();
  window.addEventListener('resize', onWinResize);
  window.addEventListener('orientationchange', onWinResize);

  // ------------------------------------------------------------ theme
  function applyTheme() {
    const t = S.theme;
    rootEl.classList.toggle('scv-dark', t.dark);
    rootEl.style.setProperty('--scv-bg', t.bg);
    scene.background.set(t.bg);
    hemi.color.set(t.sky);
    hemi.groundColor.set(t.bounce);
    hemi.intensity = t.hemi * Math.PI;
    sun.intensity = t.sun * Math.PI;
    if ('intensity' in sun.shadow) sun.shadow.intensity = t.shadow;
    repaintTextures();
    swatches.clear();
  }

  // -------------------------------------------------------------- model
  function computeRanges(L) {
    const zm = (L.zCap + L.zW) / 2;
    const zMin = Math.min(L.mound.uphillEndZ, 0) - 2;
    return {
      crossZ: [Math.round(zMin * 2) / 2, Math.round((L.zBox1 + 2) * 2) / 2, zm],
      levelY: [Math.round((L.extents.works.min[1] + 0.5) * 4) / 4, Math.round((L.Ecrest + 0.5) * 4) / 4, L.collector.invertAt(zm) + L.collector.radius],
    };
  }
  function setModel(model, o = {}) {
    const t0 = performance.now();
    const first = !S.model || !S.model.layout;
    S.model = model;
    disposeEntries();
    if (!model || !model.layout) {
      overlays.rebuild();
      refreshLabels();
      invalidate();
      return;
    }
    const L = model.layout;
    relearnPace();
    sectionRanges = computeRanges(L);
    // cut faces are drawn in this order: a body later in the list wins where two overlap
    const order = model.bodies.map((b, i) => ({ b, i })).sort((p, q) => p.b.capPriority - q.b.capPriority || p.i - q.i);
    const capOrder = new Map(order.map((o2, k) => [o2.b, k]));
    for (const body of model.bodies) {
      const e = makeEntry(body, capOrder.get(body));
      entries.push(e);
      entryById.set(e.id, e);
      bodiesRoot.add(e.group);
    }
    buildSkin(model);
    updateBounds();
    applyVisibility();
    applyExplode();
    applyLook();
    applySection();
    overlays.dropBuilt();
    overlays.rebuild();
    refreshLabels();
    shadowFit = null;
    if (first || o.keepCamera === false) {
      S.preset = S.zoomLevel;
      goFrame(S.zoomLevel, S.dir, false);
    } else rig.apply();
    stats.lastSetModelMs = performance.now() - t0;
    invalidate();
  }

  /** Re-apply everything that depends on layers, peel, pull-apart, see-through, section or highlight. */
  function resync() {
    overlays.sync();
    refreshLabels();
    invalidate();
  }

  function focusPart(partId, o = {}) {
    const m = S.model;
    if (!m || !m.anchors) return false;
    const a = m.anchors[partId];
    if (!a) return false;
    const dy = offsetOfPart(partId);
    const g0 = rig.goal();
    // The ground itself (undisturbed soil, the tight layer) is the whole site: a double tap on it
    // centres on the spot that was tapped and comes no closer or further than a works-size look.
    if (o.point && (partId === 'nativeSoil' || partId === 'tightLayer')) {
      const q = o.point;
      const near = { min: [q[0] - 6, q[1] - 3, q[2] - 6], max: [q[0] + 6, q[1] + 3, q[2] + 6] };
      const dq = Math.max(7, Math.min(g0.distance, rig.fitDistance(near, g0.theta, g0.phi, 1.15) * 2.2));
      rig.userMoved = true;
      rig.goTo({ target: [q[0], q[1], q[2]], distance: dq });
      return true;
    }
    if (partId === 'nativeSoil' || partId === 'tightLayer') {
      // asked for by name (a check, a card): the works, where these two matter
      S.preset = 'works';
      goFrame('works', null, true);
      return true;
    }
    const p = a.point;
    const half = [0, 1, 2].map((i) => Math.max(Math.abs(a.bbox.min[i] - p[i]), Math.abs(a.bbox.max[i] - p[i]), 1.2));
    const box = { min: [p[0] - half[0], p[1] - half[1], p[2] - half[2]], max: [p[0] + half[0], p[1] + half[1], p[2] + half[2]] };
    const g = rig.goal();
    const d = Math.max(7, rig.fitDistance(box, g.theta, g.phi, 1.15));
    rig.userMoved = true; // no longer one of the named views
    rig.goTo({ target: [p[0], p[1] + dy, p[2]], distance: d });
    return true;
  }

  // ------------------------------------------------------ context loss
  const onLost = (e) => {
    e.preventDefault();
    lost = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lostEl.style.display = '';
  };
  const onRestored = () => {
    lost = false;
    lostEl.style.display = 'none';
    // everything on the graphics card is gone: build it again from the model
    for (const t of textures.values()) t.tex.needsUpdate = true;
    const m = S.model;
    if (m) setModel(m, { keepCamera: true });
    shadowFit = null;
    shadowDirty = true;
    invalidate();
  };
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);

  applyTheme();
  resize();

  // ------------------------------------------------------------------ API
  const api = {
    setModel,
    setVisible(map) {
      Object.assign(S.visible, map || {});
      applyVisibility();
      resync();
    },
    setPeel(n) {
      S.peel = clamp(Math.round(Number(n) || 0), 0, peelSteps.length);
      applyVisibility();
      resync();
    },
    peelSteps,
    setExplode(t) {
      S.explode = clamp(Number(t) || 0, 0, 1);
      applyExplode();
      resync();
    },
    setSeeThrough(on) {
      S.seeThrough = !!on;
      applyLook();
      resync();
    },
    setSection(sec = {}) {
      const r = sectionRanges;
      const before = S.section.mode;
      if (sec.mode) S.section.mode = ['length', 'cross', 'level', 'corner'].includes(sec.mode) ? sec.mode : 'none';
      if (typeof sec.crossZ === 'number' && Number.isFinite(sec.crossZ)) S.section.crossZ = clamp(sec.crossZ, r.crossZ[0], r.crossZ[1]);
      if (typeof sec.levelY === 'number' && Number.isFinite(sec.levelY)) S.section.levelY = clamp(sec.levelY, r.levelY[0], r.levelY[1]);
      applySection();
      if (S.section.mode !== before) relearnPace();
      // still on a named view nobody has turned by hand: face the new cut
      if (S.section.mode !== before && !rig.userMoved && S.model && S.model.layout) goFrame(S.preset, S.dir, sec.animate !== false);
      rig.apply();
      resync();
    },
    get sectionRanges() {
      return sectionRanges;
    },
    setOverlays(o) {
      Object.assign(S.overlays, o || {});
      resync();
    },
    setView(dir, o = {}) {
      const name = dir === 'reset' ? '3d' : ['3d', 'top', 'side', 'front'].includes(dir) ? dir : '3d';
      S.dir = name;
      if (dir === 'reset') S.preset = S.zoomLevel;
      goFrame(S.preset, name, o.animate !== false);
    },
    setZoomLevel(level, o = {}) {
      S.zoomLevel = level === 'site' ? 'site' : 'works';
      S.preset = S.zoomLevel;
      goFrame(S.preset, null, o.animate !== false);
    },
    frame(preset, o = {}) {
      S.preset = ['works', 'site', 'box', 'ditch', 'bed', 'supply'].includes(preset) ? preset : 'works';
      goFrame(S.preset, null, o.animate !== false);
    },
    focusPart,
    highlight(ids) {
      S.highlight = new Set(Array.isArray(ids) ? ids : ids ? [ids] : []);
      applyLook();
      if (S.section.mode !== 'none') applySection();
      resync();
    },
    on(name, fn) {
      if (!listeners[name]) listeners[name] = new Set();
      listeners[name].add(fn);
      return () => listeners[name].delete(fn);
    },
    getCamera,
    setCamera(c, o = {}) {
      if (!c) return;
      if (c.zoomLevel) S.zoomLevel = c.zoomLevel === 'site' ? 'site' : 'works';
      if (c.preset) S.preset = c.preset;
      if (c.dir) S.dir = c.dir;
      const ok = Array.isArray(c.target) && c.target.length === 3 && c.target.every(Number.isFinite) && [c.distance, c.theta, c.phi].every(Number.isFinite);
      if (ok) {
        rig.userMoved = c.moved !== false;
        rig.goTo({ target: c.target, distance: c.distance, theta: c.theta, phi: c.phi }, { animate: !!o.animate });
      }
    },
    setTheme(name) {
      S.theme = THEMES[name === 'dark' ? 'dark' : 'light'];
      applyTheme();
      for (const e of entries) {
        if (e.body.dark) e.mat.color.set(S.theme.dark ? 0x1b2630 : 0x1f3346);
        if (e.body.ghost) {
          e.mat.color.set(S.theme.accent);
          if (e.edgeMat) e.edgeMat.color.set(S.theme.accent);
        }
      }
      applyLook();
      overlays.dropBuilt();
      overlays.rebuild();
      resync();
    },
    /** Part of the view covered by panels (CSS px): the model is framed in what is left. */
    setInsets(insets) {
      rig.setViewport(rig.width, rig.height, insets || { top: 0, right: 0, bottom: 0, left: 0 });
      invalidate();
    },
    resize,
    hatchSwatch,
    renderNow,
    /** What a tap at (x, y) CSS px would pick. For tests. */
    pickAt,
    stats,
    /** The pixel ratio in use right now (lower than the device's only while a slow device is being turned). */
    get pixelRatio() {
      return ratioNow;
    },
    get state() {
      return { peel: S.peel, explode: S.explode, seeThrough: S.seeThrough, section: (() => { const n = sectionNow(); return { mode: n.mode, crossZ: n.zc, levelY: n.ly }; })(), overlays: { ...S.overlays }, visible: { ...S.visible }, highlight: [...S.highlight], theme: S.theme.name, zoomLevel: S.zoomLevel, preset: S.preset, dir: S.dir, userMoved: !!rig.userMoved, busy: rig.busy, contextLost: lost };
    },
    three: { renderer, scene, camera, rig, entries: () => entries, overlays },
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('orientationchange', onWinResize);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      rig.dispose();
      overlays.dispose();
      disposeEntries();
      for (const t of textures.values()) t.tex.dispose();
      pickMaterial.dispose();
      labels.dispose();
      renderer.dispose();
      rootEl.remove();
    },
  };
  return api;
}

export { THEMES, hexToRgb, mixRgb, rgbToHex };

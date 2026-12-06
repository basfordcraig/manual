// What the app remembers on this device: one versioned localStorage entry.
// Every read and write is wrapped, so the app also works when storage is
// blocked (private mode, a file opened from the phone's storage, a full disk).

export const STORE_KEY = 'spring-collection-3d:v1';
export const STORE_VERSION = 1;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function defaultState() {
  return {
    v: STORE_VERSION,
    theme: 'system', // 'system' | 'light' | 'dark'
    ui: {
      overlays: { dimensions: false, water: false, runoff: false, frost: false },
      runoffDitch: true,
      seeThrough: false,
      helpers: { person: false, shovel: false, grid: false },
      section: { mode: 'none', crossZ: null, levelY: null },
      zoom: 'works',
      visible: {},
      peel: 0,
      explode: 0,
      stepId: null,
      camera: null,
      panel: null,
      sheetFrac: 0.4,
    },
    sites: [],
    activeSite: 'defaults',
  };
}

function mergeKnown(base, from) {
  // copy only keys the base already has, and only when the type matches
  if (!isObj(from)) return base;
  for (const k of Object.keys(base)) {
    const b = base[k];
    const f = from[k];
    if (f === undefined) continue;
    if (isObj(b) && Object.keys(b).length) base[k] = mergeKnown(b, f);
    else if (b === null || typeof b === typeof f || f === null) base[k] = f;
  }
  return base;
}

/** -> { state, stored: boolean (was anything read), available: boolean (can storage be used) } */
export function loadState() {
  const state = defaultState();
  let stored = false;
  let available = true;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (isObj(data) && data.v === STORE_VERSION) {
        mergeKnown(state, { theme: data.theme, ui: data.ui, activeSite: data.activeSite });
        if (isObj(data.ui) && isObj(data.ui.visible)) state.ui.visible = Object.fromEntries(Object.entries(data.ui.visible).filter(([, v]) => typeof v === 'boolean'));
        if (isObj(data.ui) && isObj(data.ui.camera)) state.ui.camera = data.ui.camera;
        if (Array.isArray(data.sites)) state.sites = data.sites; // cleaned by the app with sanitizeSite
        stored = true;
      }
    }
  } catch (e) {
    available = false;
  }
  if (!['system', 'light', 'dark'].includes(state.theme)) state.theme = 'system';
  return { state, stored, available };
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    return false;
  }
}

/** The theme to use before the app has loaded (also done inline in index.html). */
export function storedTheme() {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const t = raw ? JSON.parse(raw).theme : null;
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch (e) {
    return 'system';
  }
}

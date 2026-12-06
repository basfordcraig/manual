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
      // A first visit opens on the collection works, cut open at the corner, with the parts named
      // (see app.js, homeView). A saved state from an earlier visit is used as it was saved.
      section: { mode: 'corner', crossZ: null, levelY: null },
      nameTags: true,
      hint: true, // the one-line "tap a part" hint, until it is dismissed
      zoom: 'works',
      visible: {},
      peel: 0,
      explode: 0,
      stepId: null,
      camera: null,
      panel: null,
      sheetFracs: {}, // sheet height the owner dragged, per panel (share of the screen height)
      textSize: 'normal', // 'normal' | 'large' | 'larger'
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
        // Saved before these existed: that visit had no cut, no name tags and no hint, and it wins.
        if (isObj(data.ui)) {
          if (!isObj(data.ui.section) || typeof data.ui.section.mode !== 'string') state.ui.section.mode = 'none';
          if (typeof data.ui.nameTags !== 'boolean') state.ui.nameTags = false;
          if (typeof data.ui.hint !== 'boolean') state.ui.hint = false;
          const fr = {};
          if (isObj(data.ui.sheetFracs)) for (const [k, v] of Object.entries(data.ui.sheetFracs)) if (typeof v === 'number' && v >= 0.2 && v <= 0.9) fr[k] = v;
          state.ui.sheetFracs = fr;
        }
        if (Array.isArray(data.sites)) state.sites = data.sites; // cleaned by the app with sanitizeSite
        stored = true;
      }
    }
  } catch (e) {
    available = false;
  }
  // Reading can work where writing does not (storage that is full, or switched to read-only).
  if (available && !canWrite()) available = false;
  if (!['system', 'light', 'dark'].includes(state.theme)) state.theme = 'system';
  if (!['normal', 'large', 'larger'].includes(state.ui.textSize)) state.ui.textSize = 'normal';
  return { state, stored, available };
}

/** Can anything be written at all? (A small test entry, removed again.) */
export function canWrite() {
  try {
    const k = `${STORE_KEY}:probe`;
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch (e) {
    return false;
  }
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

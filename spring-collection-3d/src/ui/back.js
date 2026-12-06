// The phone's Back button (or Back gesture) closes what is open on top: a
// dialog, then a full-screen page, then the bottom sheet. Only when nothing is
// open does Back leave the app.
//
// How: while anything is open, the app keeps exactly one extra entry in the
// browser history. Back removes that entry, the app hears it ("popstate") and
// closes the top layer; if something is still open it puts the entry back.
// When the last layer is closed by hand, the app takes the entry away itself.

const layers = []; // open layers, the top one last: { close }
let guard = false; // is our extra history entry in place?
let ignore = 0; // popstates we caused ourselves
let ready = false;
const MARK = 'spring-collection-3d-layer';

function canUse() {
  return typeof window !== 'undefined' && window.history && typeof window.history.pushState === 'function';
}

function sync() {
  if (!ready || !canUse()) return;
  try {
    if (layers.length && !guard) {
      window.history.pushState({ [MARK]: true }, '');
      guard = true;
    } else if (!layers.length && guard) {
      guard = false;
      ignore += 1;
      window.history.back();
    }
  } catch (e) {
    /* history is a nicety: the close buttons still work */
  }
}

/** Tell the app a layer has opened. `close` closes it. -> a handle for layerClosed. */
export function layerOpened(close) {
  const layer = { close };
  layers.push(layer);
  sync();
  return layer;
}

/** Tell the app a layer was closed (by its own button, Escape, or by Back). */
export function layerClosed(layer) {
  const i = layers.indexOf(layer);
  if (i < 0) return;
  layers.splice(i, 1);
  sync();
}

export function startBackHandling() {
  if (ready || !canUse()) return;
  ready = true;
  // after a reload the entry we are on may be our own extra one from before
  guard = !!(window.history.state && window.history.state[MARK]);
  window.addEventListener('popstate', () => {
    if (ignore > 0) {
      ignore -= 1;
      sync();
      return;
    }
    guard = false; // Back has taken our entry
    const top = layers[layers.length - 1];
    if (top) {
      try {
        top.close(); // calls layerClosed, or keeps the layer (a card that goes back to its panel)
      } catch (e) {
        console.error(e);
      }
    }
    sync();
  });
  sync();
}

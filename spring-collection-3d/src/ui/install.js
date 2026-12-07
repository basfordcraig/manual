// Installing the app and using it with no connection: what this copy of the
// app is (the single file, an installed app, a page in the browser) and the
// words for it. About and the "How to use" card both read them here, so the two
// never disagree. The sentences are the data file's (help.install).

const listeners = new Set();
let installEvent = null; // the browser's own offer to install, when it makes one
let swReady = false; // the service worker has saved every file on this device
let swAsked = false;
let started = false;

const changed = () => {
  for (const fn of listeners) {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  }
};

/** Start listening for the browser's offer to install. Safe to call more than once. */
export function startInstall() {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    changed();
  });
}

/** Call fn whenever the answers below may have changed. -> a function that stops it. */
export function onInstallChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const standalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
const onTheWeb = () => /^https?:$/.test(window.location.protocol);

/** Which case this copy of the app is in: 'single' | 'installed' | 'canInstall' | 'fromFile' | 'browserMenu'. */
export function installCase() {
  if (window.__SINGLE_FILE__) return 'single';
  if (standalone()) return 'installed';
  if (installEvent) return 'canInstall';
  if (!onTheWeb()) return 'fromFile';
  return 'browserMenu';
}

/** Is the browser offering to install the app right now? (Then About shows its install button.) */
export const canInstall = () => !!installEvent;

/** The sentence for the case this copy is in. */
export function installText(spec) {
  const words = (spec.help && spec.help.install) || {};
  return words[installCase()] || '';
}

/** Show the browser's install prompt. */
export async function promptInstall() {
  if (!installEvent) return;
  try {
    installEvent.prompt();
    await installEvent.userChoice;
  } catch (e) {
    /* the browser decides */
  }
  installEvent = null;
  changed();
}

/**
 * Whether the files are saved on this device yet, in words; '' where that does not apply (the
 * single file, a page opened from a file, a browser with no service worker).
 */
export function offlineReadyText(spec) {
  const words = (spec.help && spec.help.install) || {};
  if (window.__SINGLE_FILE__ || !('serviceWorker' in navigator) || !onTheWeb()) return '';
  if (!swAsked) {
    swAsked = true;
    navigator.serviceWorker.ready
      .then(() => {
        swReady = true;
        changed();
      })
      .catch(() => {});
  }
  return swReady || navigator.serviceWorker.controller ? words.ready || '' : words.saving || '';
}

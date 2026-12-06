// Spring Collection 3D: entry point.
// Shows the shell at once, then builds the model. Nothing is fetched at run
// time: the data file, the kernel, the viewer and the styles are all in the
// bundle, and the service worker (hosted copy only) serves them from the device.

import './styles/app.css';
import spec from '../spec/model-spec.json';
import { createViewer } from './viewer/index.js';
import { startApp } from './ui/app.js';

const params = new URLSearchParams(window.location.search);
const root = document.getElementById('app');

function showFailure(err) {
  console.error(err);
  const boot = document.getElementById('boot') || root.appendChild(document.createElement('div'));
  boot.id = 'boot';
  boot.className = 'boot';
  boot.textContent = 'The app could not start on this device. Try reloading the page.';
}

try {
  const app = startApp({
    spec,
    createViewer,
    root,
    // QA only: ?noWebGL=1 shows what a device without 3D graphics gets (a message; the panels still work)
    noWebGL: params.get('noWebGL') === '1',
    // eslint-disable-next-line no-undef
    version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
  });
  // for QA scripts
  window.__app = app;
  Object.defineProperty(window, '__viewer', { get: () => app.viewer, configurable: true });
} catch (err) {
  showFailure(err);
}

// The installable copy: a service worker saves every file on the device, so the
// app works in airplane mode after the first visit. Not for the single-file copy,
// not for files opened from storage, and not while developing.
if (import.meta.env.PROD && !window.__SINGLE_FILE__ && 'serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('Service worker not registered:', e));
  });
}

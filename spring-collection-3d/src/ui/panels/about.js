// About: says plainly what this is (a learning aid, not an engineered design),
// carries the manual's opening warnings and contacts from the data file, and
// holds the install button, the theme switch and the version.

import { h, setKids } from '../dom.js';

export function createAboutPanel(app) {
  const spec = app.spec;
  const about = spec.about || {};
  const meta = spec.meta || {};
  const statuses = spec.statuses || {};

  // ---------------------------------------------------------------- install
  let installEvent = null;
  const installBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', hidden: true }, 'Install on this phone');
  const installNote = h('p', { class: 'fine' });
  const standalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  function installText() {
    if (window.__SINGLE_FILE__) return 'This is the single-file copy. It works with no connection as it is: keep the file on the phone and open it from there.';
    if (standalone()) return 'Installed. It works with no connection.';
    if (installEvent) return 'Adds the app to the home screen. After the first visit it works with no connection.';
    if (!/^https?:$/.test(location.protocol)) return 'Opened from a file. To install it as an app, open it from its web address.';
    return 'If no install button shows: open the browser menu and choose "Add to Home screen" or "Install app". After the first visit the app works with no connection.';
  }
  const syncInstall = () => {
    installBtn.hidden = !installEvent;
    installNote.textContent = installText();
  };
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    syncInstall();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    syncInstall();
  });
  installBtn.addEventListener('click', async () => {
    if (!installEvent) return;
    try {
      installEvent.prompt();
      await installEvent.userChoice;
    } catch (e) {
      /* the browser decides */
    }
    installEvent = null;
    syncInstall();
  });

  // ------------------------------------------------------------------ theme
  const themeBtns = {};
  const themeSeg = h(
    'div',
    { class: 'seg seg-block', role: 'group', 'aria-label': 'Theme' },
    [
      ['system', 'Follow the phone'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ].map(([id, label]) => (themeBtns[id] = h('button', { class: 'seg-btn', type: 'button', 'aria-pressed': 'false', onclick: () => app.setTheme(id) }, label))),
  );
  const syncTheme = () => {
    for (const [id, b] of Object.entries(themeBtns)) b.setAttribute('aria-pressed', String(app.st.theme === id));
  };
  app.on('theme', syncTheme);

  // -------------------------------------------------------------- text size
  // The bars and panels do not pinch-zoom (a pinch there used to zoom the whole page and leave
  // it stuck), so larger words are a setting instead. The 3D picture still zooms with two fingers.
  const sizeBtns = {};
  const sizeSeg = h(
    'div',
    { class: 'seg seg-block', role: 'group', 'aria-label': 'Text size' },
    [
      ['normal', 'Normal'],
      ['large', 'Large'],
      ['larger', 'Larger'],
    ].map(([id, label]) => (sizeBtns[id] = h('button', { class: 'seg-btn', type: 'button', 'aria-pressed': 'false', onclick: () => app.setTextSize(id) }, label))),
  );
  const syncSize = () => {
    for (const [id, b] of Object.entries(sizeBtns)) b.setAttribute('aria-pressed', String((app.ui.textSize || 'normal') === id));
  };
  app.on('ui', (e) => {
    if (e && (e.textSize || e.all)) syncSize();
  });

  const contacts = about.contacts || {};
  const sources = spec.sources || {};
  const offline = h('p', { class: 'fine' });
  const storageNote = h('p', { class: 'fine caution' });
  const storedLine = h('p', { class: 'fine' });
  const el = h(
    'div',
    { class: 'panel panel-about' },
    h('div', { class: 'callout callout-strong' }, h('p', { class: 'callout-title' }, about.learningAid || 'This is a learning aid, not an engineered design.'), h('p', null, 'Placeholders are not measurements. Every number shown says which status it has.')),
    about.manualLine ? h('p', null, about.manualLine) : null,
    h('h3', { class: 'group-head' }, 'Read this first'),
    h('ul', { class: 'warn-list' }, (about.warnings || []).map((w) => h('li', null, w))),
    about.goodBuild ? h('p', null, about.goodBuild) : null,
    about.checkNumbers ? h('p', null, about.checkNumbers) : null,
    contacts.lines ? [h('h3', { class: 'group-head' }, contacts.title || 'Who to ask'), h('address', { class: 'contacts' }, contacts.lines.map((l) => h('span', null, l))), contacts.source && sources[contacts.source] ? h('p', { class: 'fine' }, `Source: ${sources[contacts.source].name}`) : null] : null,
    h('h3', { class: 'group-head' }, 'What the status tags mean'),
    h(
      'dl',
      { class: 'status-key' },
      Object.entries(statuses).map(([key, s]) => [h('dt', null, h('span', { class: `chip st-${key}` }, s.label)), h('dd', null, s.description)]),
      h('dt', null, h('span', { class: 'chip st-measured' }, 'Measured on site')),
      h('dd', null, 'A site value you have measured and ticked in My site.'),
      h('dt', null, h('span', { class: 'chip st-changed' }, 'Your setting')),
      h('dd', null, 'A size the manual gives a number for, moved away from that number in My site.'),
      h('dt', null, h('span', { class: 'chip st-drawn' }, 'Worked out')),
      h('dd', null, 'A size the model works out from the other values. It is only as sure as the least sure value that went into it, and says which that is.'),
    ),
    spec.glossary && spec.glossary.length ? [h('h3', { class: 'group-head' }, 'Words used'), h('dl', { class: 'glossary' }, spec.glossary.map((g) => [h('dt', null, g.term), h('dd', null, g.text)]))] : null,
    h('h3', { class: 'group-head' }, 'Use it with no connection'),
    installBtn,
    installNote,
    offline,
    h('h3', { class: 'group-head' }, 'Light or dark'),
    themeSeg,
    h('h3', { class: 'group-head' }, 'Text size'),
    sizeSeg,
    h('p', { class: 'fine' }, 'For the words in the panels, cards and pages. The 3D picture zooms with two fingers.'),
    h('h3', { class: 'group-head' }, 'Version'),
    h('p', { class: 'fine' }, `Spring Collection 3D ${app.version || ''}. Data file version ${meta.specVersion || ''}, from the manual of ${meta.manualDate || ''}.`),
    meta.units ? h('p', { class: 'fine' }, meta.units) : null,
    storageNote,
    storedLine,
    h(
      'details',
      { class: 'more' },
      h('summary', null, 'Sources named in the manual'),
      h(
        'ul',
        { class: 'plain-list' },
        Object.values(sources).map((s) => h('li', null, s.title && s.title.startsWith(s.name) ? [h('b', null, s.name), s.title.slice(s.name.length)] : [h('b', null, s.name), s.title && s.title !== s.name ? `: ${s.title}` : ''], s.detail ? h('span', { class: 'fine block' }, s.detail) : null)),
      ),
    ),
  );

  let swReady = false;
  let swAsked = false;
  function sync() {
    syncInstall();
    syncTheme();
    syncSize();
    storageNote.textContent = app.storageOk ? '' : 'This browser is not letting the app save on this device. Settings and sites are kept only until it is closed. Use "Save file" in My site to keep a site.';
    storageNote.hidden = !!app.storageOk;
    storedLine.textContent = `This app makes no network requests while it runs. ${app.storageOk ? 'Your sites are stored only on this device.' : 'Your sites are not sent anywhere.'}`;
    let text = '';
    if (!window.__SINGLE_FILE__ && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      text = swReady || navigator.serviceWorker.controller ? 'Ready to use with no connection: every file is saved on this device.' : 'Saving the files on this device for use with no connection\u2026';
      if (!swAsked) {
        swAsked = true;
        navigator.serviceWorker.ready
          .then(() => {
            swReady = true;
            sync();
          })
          .catch(() => {});
      }
    }
    offline.textContent = text;
  }
  app.on('storage', sync);
  return { el, title: about.title || 'About this model', onShow: sync };
}

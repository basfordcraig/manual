// Small modal dialogs (confirm, name entry, exact value entry, paste) and the
// toast line. Built on <dialog>, so focus stays inside and Escape closes.

import { h, add } from './dom.js';
import { fmtRange, fmtValue, parseWholeLength, readEntry, sliderOf, splitFtIn } from './units.js';
import { layerOpened, layerClosed } from './back.js';

function openDialog(build) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dlg' });
    let done = false;
    let layer = null;
    const close = (value) => {
      if (done) return;
      done = true;
      try {
        dlg.close();
      } catch (e) {
        /* already closed */
      }
      dlg.remove();
      layerClosed(layer);
      resolve(value);
    };
    add(dlg, [build(close)]);
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) close(null); // tap on the backdrop
    });
    document.body.appendChild(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    layer = layerOpened(() => close(null)); // the phone's Back closes the dialog
  });
}

/** A short list to read, with one button. For news that must not slip by in a toast. */
export function infoDialog({ title, text, lines = [], ok = 'OK' }) {
  return openDialog((close) =>
    h(
      'form',
      {
        class: 'dlg-body',
        onsubmit: (e) => {
          e.preventDefault();
          close(true);
        },
      },
      h('h3', { class: 'dlg-title' }, title),
      text ? h('p', { class: 'dlg-text' }, text) : null,
      lines.length ? h('ul', { class: 'dlg-list' }, lines.map((l) => h('li', null, l))) : null,
      h('div', { class: 'dlg-actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, ok)),
    ),
  );
}

/** -> true when confirmed. */
export function confirmDialog({ title, text, ok = 'OK', cancel = 'Cancel', danger = false }) {
  return openDialog((close) =>
    h(
      'form',
      {
        class: 'dlg-body',
        method: 'dialog',
        onsubmit: (e) => {
          e.preventDefault();
          close(true);
        },
      },
      h('h3', { class: 'dlg-title' }, title),
      text ? h('p', { class: 'dlg-text' }, text) : null,
      h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, cancel), h('button', { type: 'submit', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}` }, ok)),
    ),
  ).then((v) => v === true);
}

/** -> the text typed, or null. */
export function promptDialog({ title, label, value = '', ok = 'Save', placeholder = '', maxLength = 60 }) {
  return openDialog((close) => {
    const input = h('input', { type: 'text', class: 'field', value, placeholder, maxlength: maxLength, 'aria-label': label || title, autocomplete: 'off' });
    const err = h('p', { class: 'dlg-error', role: 'alert' });
    setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
    return h(
      'form',
      {
        class: 'dlg-body',
        onsubmit: (e) => {
          e.preventDefault();
          const v = input.value.trim();
          if (!v) {
            err.textContent = 'Type a name.';
            input.focus(); // so the next key goes into the box, not onto the button
            return;
          }
          close(v);
        },
      },
      h('h3', { class: 'dlg-title' }, title),
      label ? h('label', { class: 'dlg-label' }, label) : null,
      input,
      err,
      h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancel'), h('button', { type: 'submit', class: 'btn btn-primary' }, ok)),
    );
  });
}

/** Paste box for loading a site from text. -> the text, or null. */
export function pasteDialog({ title, text }) {
  return openDialog((close) => {
    const area = h('textarea', { class: 'field area', rows: 7, 'aria-label': title, placeholder: 'Paste the copied site text here' });
    setTimeout(() => area.focus(), 30);
    return h(
      'form',
      {
        class: 'dlg-body',
        onsubmit: (e) => {
          e.preventDefault();
          close(area.value);
        },
      },
      h('h3', { class: 'dlg-title' }, title),
      text ? h('p', { class: 'dlg-text' }, text) : null,
      area,
      h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancel'), h('button', { type: 'submit', class: 'btn btn-primary' }, 'Load')),
    );
  });
}

/**
 * Exact entry for one value: feet and inches (or percent, degrees, a number).
 * A value outside the slider's range is refused in plain words.
 * -> the value in the entry's own unit, or null.
 */
export function valueDialog({ def, value, statusLabel }) {
  return openDialog((close) => {
    const s = sliderOf(def);
    const ftIn = def.unit === 'ft' || def.unit === 'in';
    const err = h('p', { class: 'dlg-error', role: 'alert' });
    const fields = {};
    let inputs;
    if (ftIn) {
      const parts = splitFtIn(def.unit === 'ft' ? value : value / 12);
      fields.feet = h('input', { type: 'text', inputmode: 'numeric', class: 'field num', value: String(parts.feet), 'aria-label': 'Feet', autocomplete: 'off' });
      fields.inches = h('input', { type: 'text', inputmode: 'decimal', class: 'field num', value: String(parts.inches), 'aria-label': 'Inches', autocomplete: 'off' });
      inputs = h('div', { class: 'ftin' }, h('label', { class: 'ftin-f' }, fields.feet, h('span', null, 'ft')), h('label', { class: 'ftin-f' }, fields.inches, h('span', null, 'in')));
    } else {
      const unitWord = def.unit === 'pct' ? '%' : def.unit === 'deg' ? 'degrees' : def.unit === 'ratio' ? 'ft out for each 1 ft' : '';
      fields.number = h('input', { type: 'text', inputmode: 'decimal', class: 'field num', value: String(value), 'aria-label': def.shortLabel || def.label, autocomplete: 'off' });
      inputs = h('div', { class: 'ftin' }, h('label', { class: 'ftin-f wide' }, fields.number, h('span', null, unitWord)));
    }
    const first = fields.feet || fields.number;
    setTimeout(() => {
      first.focus();
      first.select();
    }, 30);
    // The inches box opens holding the inches of the value as it stands. While nobody has typed in it, a
    // whole length typed into the first box (16' 6") is what was meant, so the old inches do not count.
    let inchesTyped = false;
    if (fields.inches) fields.inches.addEventListener('input', () => (inchesTyped = true));
    const read = () => {
      const whole = ftIn && !inchesTyped && parseWholeLength(fields.feet.value);
      return readEntry(def, { feet: fields.feet && fields.feet.value, inches: whole ? '' : fields.inches && fields.inches.value, number: fields.number && fields.number.value });
    };
    return h(
      'form',
      {
        class: 'dlg-body',
        onsubmit: (e) => {
          e.preventDefault();
          const r = read();
          if (!r.ok) {
            err.textContent = r.message;
            // back into the box that needs fixing, so the next key goes there and not onto the button
            const box = fields[r.field] || first;
            box.focus();
            box.select();
            return;
          }
          close(r.value);
        },
      },
      h('h3', { class: 'dlg-title' }, def.label),
      statusLabel ? h('p', { class: 'dlg-text small' }, statusLabel) : null,
      inputs,
      ftIn ? h('p', { class: 'dlg-text small' }, 'Inches can be typed as 7.5, or as 7 1/2 where the keyboard has a slash.') : null,
      s ? h('p', { class: 'dlg-text small' }, `This model draws ${fmtRange(def)}. Now ${fmtValue(def, value)}.`) : null,
      err,
      h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancel'), h('button', { type: 'submit', class: 'btn btn-primary' }, 'Set')),
    );
  });
}

let toastTimer = 0;
/** One line at the bottom of the screen that goes away by itself. */
export function toast(message, { action, onAction, ms = 4200 } = {}) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(el);
  }
  el.textContent = '';
  el.appendChild(h('span', null, message));
  if (action) {
    el.appendChild(
      h(
        'button',
        {
          class: 'toast-btn',
          type: 'button',
          onclick: () => {
            el.classList.remove('show');
            if (onAction) onAction();
          },
        },
        action,
      ),
    );
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

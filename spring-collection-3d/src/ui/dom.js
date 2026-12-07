// Small DOM helpers. No framework: the panels build plain elements.

/**
 * h('button', { class: 'btn', onclick: fn, 'aria-label': 'Close' }, 'Close')
 * Attributes: class, text, dataset, style (object or string), on<event>, anything else via setAttribute.
 * A false / null / undefined attribute is skipped. Children: nodes, strings, arrays, nulls.
 */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style') {
        if (typeof v === 'string') el.style.cssText = v;
        else Object.assign(el.style, v);
      } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (k === 'disabled') el.disabled = !!v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  add(el, kids);
  return el;
}

export function add(el, kids) {
  for (const kid of kids) {
    if (kid === null || kid === undefined || kid === false) continue;
    if (Array.isArray(kid)) add(el, kid);
    else el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function setKids(el, ...kids) {
  clear(el);
  return add(el, kids);
}

/** Inline SVG icon from a path string (24 x 24 grid, stroked). */
export function icon(d, size = 22) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  for (const part of String(d).split('|')) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', part);
    svg.appendChild(p);
  }
  return svg;
}

export const ICONS = {
  steps: 'M4 18h4v-4h4v-4h4V6h4',
  layers: 'M12 3l9 5-9 5-9-5 9-5z|M3 13l9 5 9-5|M3 17.5l9 5 9-5',
  sections: 'M4 4h16v16H4z|M4 20L20 4|M9 20l11-11|M14 20l6-6',
  site: 'M4 20l5-9 4 5 3-4 4 8z|M17 5.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3z',
  checks: 'M4 6l2 2 3-3|M4 13l2 2 3-3|M12 7h8|M12 14h8|M4 19.5h.01|M12 20h8',
  about: 'M12 3a9 9 0 100 18 9 9 0 000-18z|M12 11v6|M12 7.5h.01',
  close: 'M6 6l12 12|M18 6L6 18',
  back: 'M14 6l-6 6 6 6',
  next: 'M10 6l6 6-6 6',
  list: 'M8 6h12|M8 12h12|M8 18h12|M4 6h.01|M4 12h.01|M4 18h.01',
  pass: 'M5 12.5l4.5 4.5L19 7.5',
  fail: 'M6 6l12 12|M18 6L6 18',
  note: 'M12 4l9 16H3z|M12 10v4|M12 17h.01',
  edit: 'M4 20h4l10-10-4-4L4 16z|M13 7l4 4',
  target: 'M12 5a7 7 0 100 14 7 7 0 000-14z|M12 2v4|M12 18v4|M2 12h4|M18 12h4',
  minus: 'M6 12h12',
  plus: 'M6 12h12|M12 6v12',
  more: 'M6 9l6 6 6-6',
  print: 'M7 8V4h10v4|M6 17H4v-7h16v7h-2|M7 14h10v6H7z',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18z|M9.4 9.4a2.7 2.7 0 115 1.4c-.5.9-2.4 1.4-2.4 3|M12 17h.01',
};

let idCounter = 0;
export function uid(prefix = 'id') {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

/** A labelled on/off switch (a real checkbox, drawn as a switch). */
export function toggle({ label, checked, onchange, sub, id, cls }) {
  const input = h('input', { type: 'checkbox', class: 'sw-input', id: id || uid('sw'), role: 'switch' });
  input.checked = !!checked;
  input.addEventListener('change', () => onchange && onchange(input.checked));
  const el = h('label', { class: `sw ${cls || ''}`, for: input.id }, h('span', { class: 'sw-text' }, h('span', { class: 'sw-label' }, label), sub ? h('span', { class: 'sw-sub' }, sub) : null), input, h('span', { class: 'sw-track', 'aria-hidden': 'true' }, h('span', { class: 'sw-knob' })));
  el.input = input;
  return el;
}

/** A status chip. Told apart by border style and words, not by colour alone. */
export function statusChip(key, label, title) {
  return h('span', { class: `chip st-${key}`, title: title || null }, label);
}

/** Run fn at most once per `ms`, with a trailing call. */
export function throttle(fn, ms) {
  let last = 0;
  let timer = 0;
  let pending = null;
  const run = () => {
    timer = 0;
    last = Date.now();
    const a = pending;
    pending = null;
    fn(...a);
  };
  const wrapped = (...args) => {
    pending = args;
    const wait = ms - (Date.now() - last);
    if (wait <= 0 && !timer) run();
    else if (!timer) timer = setTimeout(run, Math.max(0, wait));
  };
  wrapped.flush = () => {
    if (timer) {
      clearTimeout(timer);
      run();
    }
  };
  wrapped.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    pending = null;
  };
  return wrapped;
}

/** Wait until `ms` have passed with no new call. `ms` may be a function, asked at each call. */
export function debounce(fn, ms) {
  let timer = 0;
  let pending = null;
  const wrapped = (...args) => {
    pending = args;
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        timer = 0;
        fn(...pending);
      },
      typeof ms === 'function' ? ms() : ms,
    );
  };
  wrapped.flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
      fn(...(pending || []));
    }
  };
  wrapped.cancel = () => {
    clearTimeout(timer);
    timer = 0;
  };
  return wrapped;
}

/**
 * Run fn once, `ms()` after the first call of a burst (never at once), with the newest arguments.
 * Unlike debounce it does not wait for the calls to stop, so a long drag still gets its updates;
 * unlike throttle it never runs on the leading edge, so the first touch of a slider costs nothing.
 */
export function trailing(fn, ms) {
  let timer = 0;
  let pending = null;
  const run = () => {
    timer = 0;
    const a = pending;
    pending = null;
    fn(...a);
  };
  const wrapped = (...args) => {
    pending = args;
    if (!timer) timer = setTimeout(run, typeof ms === 'function' ? ms() : ms);
  };
  wrapped.flush = () => {
    if (timer) {
      clearTimeout(timer);
      run();
    }
  };
  wrapped.cancel = () => {
    clearTimeout(timer);
    timer = 0;
    pending = null;
  };
  return wrapped;
}

/**
 * A range slider that a scrolling thumb cannot change by accident.
 *
 * A phone browser sets a slider's value the moment a finger touches it, before anyone knows
 * whether the finger is about to drag the slider or scroll the list it sits in. So for a touch:
 *  - nothing is taken until the finger has clearly moved sideways (a drag);
 *  - a finger that moves up or down (a scroll), a plain tap, or a gesture the browser takes
 *    over, leaves the slider where it was.
 * A mouse and the keyboard work as on any slider.
 *
 * onStart()       when a change begins (it may be called more than once for one change)
 * onLive(value)   while a drag is going on, and for each mouse or keyboard move
 * onCommit(value, { from, cancelled, via }) when it ends; `from` is the value before it began,
 *                 `via` is 'touch', 'mouse' or 'key'
 * onTap()         a finger tapped the slider without dragging it (nothing was changed)
 */
export function guardRange(input, { onLive, onCommit, onStart, onTap }) {
  const SIDEWAYS = 8; // px before a touch counts as a drag
  // The touch gesture: { id, x, y, start, state }.
  //   wait = finger down, not yet known what it is     drag = sideways: it is ours
  //   off  = a scroll or a tap: not ours                done = a drag that has been committed
  // off and done linger for a moment, because the browser may still send its own events for the touch.
  let g = null;
  let before = null; // value before a mouse or keyboard change
  let keyed = false; // that change is being made with the keyboard
  let started = false; // onStart has been called for it
  const stale = () => g && g.until && performance.now() > g.until;
  input.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      g = null;
      keyed = false;
      before = Number(input.value);
      return;
    }
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, start: input.value, state: 'wait' };
  });
  input.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id || g.state !== 'wait') return;
    const dx = Math.abs(e.clientX - g.x);
    const dy = Math.abs(e.clientY - g.y);
    if (dx >= SIDEWAYS && dx > dy) {
      g.state = 'drag';
      if (onStart) onStart();
    } else if (dy >= SIDEWAYS) {
      g.state = 'off';
      input.value = g.start;
    }
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const was = g;
    const until = performance.now() + 500;
    if (was.state === 'drag' && e.type === 'pointerup') {
      g = { state: 'done', from: Number(was.start), until };
      onCommit(Number(input.value), { from: Number(was.start), via: 'touch' });
      return;
    }
    // a tap, a scroll, or a drag the browser took over: back to where it was
    input.value = was.start;
    g = { state: 'off', start: was.start, until };
    if (was.state === 'drag') onCommit(Number(was.start), { from: Number(was.start), cancelled: true, via: 'touch' });
    else if (was.state === 'wait' && e.type === 'pointerup' && onTap) onTap();
  };
  input.addEventListener('pointerup', end);
  input.addEventListener('pointercancel', end);
  input.addEventListener('keydown', () => {
    before = Number(input.value); // each key press is a change of its own
    keyed = true;
  });
  input.addEventListener('input', () => {
    if (stale()) g = null;
    if (g) {
      if (g.state === 'drag') onLive(Number(input.value));
      else if (g.state === 'done') onCommit(Number(input.value), { from: g.from, via: 'touch' }); // a last move after the finger lifted
      else input.value = g.start; // wait, off: the browser's own move, not the owner's
      return;
    }
    if (before === null) before = Number(input.value);
    if (!started) {
      started = true;
      if (onStart) onStart();
    }
    onLive(Number(input.value));
  });
  input.addEventListener('change', () => {
    if (stale()) g = null;
    if (g) {
      if (g.state === 'wait' || g.state === 'off') input.value = g.start;
      return; // a drag is committed when the finger lifts
    }
    const from = before === null ? Number(input.value) : before;
    before = null;
    started = false;
    onCommit(Number(input.value), { from, via: keyed ? 'key' : 'mouse' });
    keyed = false;
  });
}

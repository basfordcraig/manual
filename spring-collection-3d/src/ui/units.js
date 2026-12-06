// Feet-and-inches text and entry for the sliders. Pure (no DOM): see units.test.js.
// The model's own labels come from the kernel (formatFeetInches, nearest 1/2 in);
// these helpers add what an entry field needs: reading "4 ft 7 1/4 in" back in,
// and showing a typed tape-measure number to the nearest 1/8 in.

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

/** 4.6042 -> "4 ft 7 1/4 in". Rounds to the nearest 1/denom inch. */
export function fmtFt(ft, denom = 8) {
  if (typeof ft !== 'number' || !Number.isFinite(ft)) return '';
  const neg = ft < 0;
  const parts = Math.round(Math.abs(ft) * 12 * denom);
  if (parts === 0) return '0 in';
  const feet = Math.floor(parts / (12 * denom));
  const rem = parts - feet * 12 * denom;
  const whole = Math.floor(rem / denom);
  const frac = rem % denom;
  const out = [];
  if (feet > 0) out.push(`${feet} ft`);
  if (whole > 0 || frac > 0) {
    let inch = whole > 0 ? String(whole) : '';
    if (frac > 0) {
      const g = gcd(frac, denom);
      inch += `${inch ? ' ' : ''}${frac / g}/${denom / g}`;
    }
    out.push(`${inch} in`);
  }
  return (neg ? 'minus ' : '') + out.join(' ');
}

function trimNum(v, places = 2) {
  const s = v.toFixed(places);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

/** Text for a value of a spec entry (site or dims), in its own unit. */
export function fmtValue(def, v) {
  if (!def) return '';
  if (def.type === 'toggle' || typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v !== 'number' || !Number.isFinite(v)) return '';
  switch (def.unit) {
    case 'ft':
      return fmtFt(v);
    case 'in':
      return fmtFt(v / 12);
    case 'pct':
      return `${trimNum(v, 1)}%`;
    case 'deg':
      return `${trimNum(v, 1)}°`;
    case 'ratio': {
      const run = fmtFt(v);
      return typeof def.dimText === 'string' && def.dimText.includes('{run}') ? def.dimText.replace('{run}', run) : trimNum(v, 2);
    }
    default:
      return trimNum(v, 2);
  }
}

/** Short text for a value on a narrow slider row (a ratio is shown as feet only). */
export function fmtShort(def, v) {
  if (def && def.unit === 'ratio' && typeof v === 'number') return fmtFt(v);
  return fmtValue(def, v);
}

/** { min, max, step } of a slider: a site entry carries them itself, a dims entry under "slider". */
export function sliderOf(def) {
  if (!def) return null;
  const s = def.slider && typeof def.slider === 'object' ? def.slider : def;
  if (typeof s.min !== 'number' || typeof s.max !== 'number') return null;
  return { min: s.min, max: s.max, step: typeof s.step === 'number' && s.step > 0 ? s.step : (s.max - s.min) / 100, from: s.from || null };
}

/** "4 ft to 5 ft" */
export function fmtRange(def) {
  const s = sliderOf(def);
  if (!s) return '';
  return `${fmtShort(def, s.min)} to ${fmtShort(def, s.max)}`;
}

/** "7", "7.25", "7 1/4", "1/2" -> number, or null when it is not a number. Empty -> 0. */
export function parseNumber(text) {
  const s = String(text === null || text === undefined ? '' : text)
    .trim()
    .replace(/,/g, '.');
  if (s === '') return 0;
  let m = /^(-?\d+(?:\.\d+)?)$/.exec(s);
  if (m) return Number(m[1]);
  m = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m && Number(m[3]) !== 0) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m && Number(m[2]) !== 0) return Number(m[1]) / Number(m[2]);
  return null;
}

/** Feet and inches fields -> feet (null when either is not a number or is negative). */
export function parseFtIn(feetText, inchText) {
  const f = parseNumber(feetText);
  const i = parseNumber(inchText);
  if (f === null || i === null || f < 0 || i < 0) return null;
  return f + i / 12;
}

/** Split a value in feet into whole feet and inches (to 1/16 in) for the entry fields. */
export function splitFtIn(ft) {
  const total = Math.round(Math.abs(ft) * 12 * 16) / 16;
  const feet = Math.floor(total / 12 + 1e-9);
  const inches = Math.round((total - feet * 12) * 16) / 16;
  return { feet, inches };
}

/** Snap to the slider's step, counted from its minimum, and keep it inside the range. */
export function snapToStep(v, s) {
  if (!s) return v;
  const n = Math.round((v - s.min) / s.step);
  const snapped = s.min + n * s.step;
  const clean = Math.round(snapped * 1e6) / 1e6;
  return Math.min(s.max, Math.max(s.min, clean));
}

/** One step down or up from v (a value between steps moves to the next step line). */
export function nudge(v, s, dir) {
  if (!s) return v;
  const pos = (v - s.min) / s.step;
  const near = Math.round(pos);
  const onStep = Math.abs(pos - near) < 1e-6;
  const n = onStep ? near + dir : dir > 0 ? Math.ceil(pos) : Math.floor(pos);
  const out = Math.round((s.min + n * s.step) * 1e6) / 1e6;
  return Math.min(s.max, Math.max(s.min, out));
}

/**
 * Read an exact entry for a spec entry.
 * fields: { feet, inches } for ft / in units, { number } for the others.
 * -> { ok: true, value } in the entry's own unit, or { ok: false, message }.
 * A value outside the slider's range is refused in plain words (never clamped silently).
 */
export function readEntry(def, fields) {
  const s = sliderOf(def);
  let v;
  if (def.unit === 'ft' || def.unit === 'in') {
    const ft = parseFtIn(fields.feet, fields.inches);
    if (ft === null) return { ok: false, message: 'Type numbers only, for example 4 ft 7 1/2 in.' };
    const ftExact = Math.round(ft * 12 * 16) / (12 * 16); // nearest 1/16 in
    v = def.unit === 'ft' ? ftExact : ftExact * 12;
  } else {
    const n = parseNumber(fields.number);
    if (n === null || String(fields.number).trim() === '') return { ok: false, message: 'Type a number.' };
    v = Math.round(n * 100) / 100;
  }
  if (s && (v < s.min - 1e-9 || v > s.max + 1e-9)) {
    return { ok: false, outOfRange: true, message: `Outside the range this model draws: ${fmtRange(def)}` };
  }
  return { ok: true, value: Math.round(v * 1e6) / 1e6 };
}

/** "Dec 6, 2026" from an ISO date (YYYY-MM-DD). */
export function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mo = months[Number(m[2]) - 1];
  return mo ? `${mo} ${Number(m[3])}, ${m[1]}` : '';
}

export function todayIso(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// Feet-and-inches text. Pure.

/**
 * 4.5 -> "4 ft 6 in". Rounds to the nearest 1/2 in.
 * @param {number} ft
 */
export function formatFeetInches(ft) {
  if (typeof ft === 'string') return ft; // already text
  if (typeof ft !== 'number' || !Number.isFinite(ft)) return '';
  const neg = ft < 0;
  const halfInches = Math.round(Math.abs(ft) * 24); // number of half inches
  if (halfInches === 0) return '0 in';
  const feet = Math.floor(halfInches / 24);
  const rem = halfInches - feet * 24;
  const whole = Math.floor(rem / 2);
  const half = rem % 2 === 1;
  const parts = [];
  if (feet > 0) parts.push(`${feet} ft`);
  if (whole > 0 || half) {
    const inch = whole > 0 ? (half ? `${whole} 1/2` : `${whole}`) : '1/2';
    parts.push(`${inch} in`);
  }
  return (neg ? '-' : '') + parts.join(' ');
}

/** 0.08 -> "8%" (one decimal when needed). */
export function formatPercent(ratio) {
  if (!Number.isFinite(ratio)) return '';
  const p = Math.round(ratio * 1000) / 10;
  return `${Number.isInteger(p) ? p : p.toFixed(1)}%`;
}

/**
 * Text for a dimension line: the measured size, with wording that matches the
 * manual's bound for that number.
 * @param {number} measured feet
 * @param {object|null} def spec entry ({bound, value, unit, rangeMin, rangeMax})
 * @param {number|null} ruleFt the manual's number in feet (for min / about)
 */
export function dimText(measured, def, ruleFt = null) {
  const m = formatFeetInches(measured);
  const bound = def && def.bound;
  const rule = ruleFt === null ? null : formatFeetInches(ruleFt);
  const same = ruleFt !== null && Math.abs(measured - ruleFt) < 1 / 48;
  switch (bound) {
    case 'min':
      if (rule === null) return m;
      return same ? `at least ${rule}` : `${m} (at least ${rule})`;
    case 'about':
      if (rule === null) return `about ${m}`;
      return same ? `about ${rule}` : `${m} (about ${rule})`;
    case 'max':
      if (rule === null) return m;
      return same ? `no more than ${rule}` : `${m} (no more than ${rule})`;
    case 'range': {
      if (def && typeof def.rangeMin === 'number' && typeof def.rangeMax === 'number') {
        const u = def.unit === 'in' ? 1 / 12 : 1;
        const lo = formatFeetInches(def.rangeMin * u).replace(/ in$/, '');
        const hi = formatFeetInches(def.rangeMax * u);
        const loTxt = def.unit === 'in' && def.rangeMax * u < 1 ? lo : formatFeetInches(def.rangeMin * u);
        return `${m} (${loTxt} to ${hi})`;
      }
      return m;
    }
    default:
      return m;
  }
}

/**
 * Fill a text template of the data file: every {name} becomes values[name].
 * A name with no value is left as it is, so a missing value can be seen.
 */
export function fillText(template, values) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{(\w+)\}/g, (all, k) => (values && typeof values[k] === 'string' ? values[k] : all));
}

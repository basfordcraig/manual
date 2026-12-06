// Patterns drawn in code (2D canvas). Every material gets two tiles:
//  - "surface": the material's colour with a faint pattern, for the lit outside faces;
//  - "hatch":   the material's colour with a bold engineering-style hatch, for cut faces
//               and for the key / layer chips.
// The patterns are symbols that tell materials apart. They are not drawn to scale.
// No three.js here, so the swatches also work where WebGL does not.

export const TILE = 256;

/** Small deterministic random number generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex) {
  let h = String(hex || '#888888').replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(c) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
}
export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** Relative luminance, 0..1. */
export function luminance(c) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

/** Draw `fn` at (x, y) and at every wrapped copy that touches the tile, so the tile repeats cleanly. */
function wrap(ctx, S, x, y, r, fn) {
  for (let dx = -S; dx <= S; dx += S) {
    for (let dy = -S; dy <= S; dy += S) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
      ctx.save();
      ctx.translate(cx, cy);
      fn();
      ctx.restore();
    }
  }
}

function blob(ctx, rand, rx, ry, n = 7, rough = 0.28) {
  const pts = [];
  const a0 = rand() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    const k = 1 - rough / 2 + rand() * rough;
    pts.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]);
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    const r = pts[(i + 2) % n];
    ctx.quadraticCurveTo(q[0], q[1], (q[0] + r[0]) / 2, (q[1] + r[1]) / 2);
  }
  ctx.closePath();
}

function jitterGrid(S, n, rand, amount, fn) {
  const c = S / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = (i + 0.5 + (rand() - 0.5) * amount) * c;
      const y = (j + 0.5 + (rand() - 0.5) * amount) * c;
      fn(x, y, c, i, j);
    }
  }
}

/** Pattern painters. Each draws with the current stroke / fill style. `w` = stroke weight in px. */
const PAINT = {
  // long broken level lines, like bedded hard ground
  strata(ctx, S, rand, w) {
    const rows = 6;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) * S) / rows + (rand() - 0.5) * 6;
      let x = rand() * 40;
      while (x < S) {
        const len = 46 + rand() * 80;
        wrap(ctx, S, x, y, len + 4, () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();
        });
        x += len + 16 + rand() * 26;
      }
    }
  },
  // groups of three short diagonal strokes: the usual earth symbol
  earth(ctx, S, rand, w) {
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    jitterGrid(S, 3, rand, 0.55, (x, y) => {
      const len = 20 + rand() * 6;
      wrap(ctx, S, x, y, 40, () => {
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(k * 11 - len / 2, len / 2);
          ctx.lineTo(k * 11 + len / 2, -len / 2);
          ctx.stroke();
        }
      });
    });
  },
  // small rounded stone outlines
  pebbles(ctx, S, rand, w, fillLight) {
    ctx.lineWidth = w;
    jitterGrid(S, 5, rand, 0.42, (x, y, c) => {
      const rx = c * (0.3 + rand() * 0.14);
      const ry = c * (0.24 + rand() * 0.12);
      const rot = rand() * Math.PI;
      wrap(ctx, S, x, y, c, () => {
        ctx.rotate(rot);
        blob(ctx, rand, rx, ry, 7, 0.22);
        if (fillLight) {
          ctx.save();
          ctx.fillStyle = fillLight;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
      });
    });
  },
  // close, fine diagonal lines
  fineDiagonal(ctx, S, rand, w) {
    ctx.lineWidth = w;
    const step = S / 8;
    ctx.beginPath();
    for (let k = -S; k <= 2 * S; k += step) {
      ctx.moveTo(k, S + 4);
      ctx.lineTo(k + S + 8, -4);
    }
    ctx.stroke();
  },
  // scattered fine dots
  speckle(ctx, S, rand, w) {
    jitterGrid(S, 7, rand, 0.95, (x, y) => {
      const r = w * (0.55 + rand() * 0.6);
      wrap(ctx, S, x, y, r + 1, () => {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  },
  // short level dashes in staggered rows
  dashes(ctx, S, rand, w) {
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    const rows = 6;
    const per = 4;
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) * S) / rows;
      for (let k = 0; k < per; k++) {
        const x = ((k + (i % 2 ? 0.5 : 0)) * S) / per + 8;
        wrap(ctx, S, x, y, 30, () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(S / per / 2.4, 0);
          ctx.stroke();
        });
      }
    }
  },
  // single short upright ticks of uneven length in staggered rows, like fine roots: the top of the soil cover
  roots(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.9;
    ctx.lineCap = 'round';
    const rows = 4;
    const per = 6;
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) * S) / rows;
      for (let k = 0; k < per; k++) {
        const x = ((k + (i % 2 ? 0.5 : 0) + 0.25) * S) / per;
        const len = 12 + rand() * 16;
        const lean = (rand() - 0.5) * 6;
        wrap(ctx, S, x, y, 30, () => {
          ctx.beginPath();
          ctx.moveTo(0, -len / 2);
          ctx.lineTo(lean, len / 2);
          ctx.stroke();
        });
      }
    }
  },
  // small upright grass ticks
  tufts(ctx, S, rand, w) {
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    jitterGrid(S, 5, rand, 0.7, (x, y) => {
      const h = 13 + rand() * 7;
      wrap(ctx, S, x, y, 24, () => {
        for (const dx of [-7, 0, 7]) {
          ctx.beginPath();
          ctx.moveTo(dx * 0.35, h / 2);
          ctx.lineTo(dx, -h / 2 + Math.abs(dx) * 0.5);
          ctx.stroke();
        }
      });
    });
  },
  // small uneven lumps of dug soil
  clods(ctx, S, rand, w) {
    ctx.lineWidth = w;
    jitterGrid(S, 4, rand, 0.7, (x, y, c) => {
      const rx = c * (0.16 + rand() * 0.14);
      const ry = c * (0.12 + rand() * 0.1);
      const rot = rand() * Math.PI;
      wrap(ctx, S, x, y, c, () => {
        ctx.rotate(rot);
        blob(ctx, rand, rx, ry, 6, 0.5);
        ctx.stroke();
      });
    });
  },
  // dots and small triangles: the usual concrete symbol
  aggregate(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.8;
    ctx.lineJoin = 'round';
    jitterGrid(S, 4, rand, 0.7, (x, y, c, i, j) => {
      const tri = (i + j) % 2 === 0;
      const r = tri ? 9 + rand() * 5 : w * 0.9;
      const rot = rand() * Math.PI;
      wrap(ctx, S, x, y, 20, () => {
        if (tri) {
          ctx.rotate(rot);
          ctx.beginPath();
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * Math.PI * 2;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    });
    jitterGrid(S, 5, rand, 0.9, (x, y) => {
      wrap(ctx, S, x, y, 4, () => {
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  },
  // a solid band with a fine dashed line along it
  sheet(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.8;
    ctx.setLineDash([S / 8, S / 8]);
    for (const y of [S / 4, (3 * S) / 4]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  },
  // smooth, with thin rings
  pipeSolid(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.7;
    ctx.beginPath();
    ctx.moveTo(0, S / 2);
    ctx.lineTo(S, S / 2);
    ctx.stroke();
  },
  // rows of short slots across the pipe
  pipeSlots(ctx, S, rand, w) {
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const y = ((i + 0.5) * S) / 4;
      for (let k = 0; k < 2; k++) {
        const x = ((k + (i % 2 ? 0.5 : 0)) * S) / 2 + 20;
        wrap(ctx, S, x, y, 60, () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(S / 5, 0);
          ctx.stroke();
        });
      }
    }
  },
  // fine cross-hatch
  crossHatch(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.75;
    const step = S / 6;
    ctx.beginPath();
    for (let k = -S; k <= 2 * S; k += step) {
      ctx.moveTo(k, S + 4);
      ctx.lineTo(k + S + 8, -4);
      ctx.moveTo(k, -4);
      ctx.lineTo(k + S + 8, S + 4);
    }
    ctx.stroke();
  },
  // wide parallel bands
  bands(ctx, S) {
    for (let i = 0; i < 2; i++) ctx.fillRect(0, (i * S) / 2, S, S / 4);
  },
  // level wavy lines
  ripples(ctx, S, rand, w) {
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    const rows = 5;
    for (let i = 0; i < rows; i++) {
      const y0 = ((i + 0.5) * S) / rows;
      ctx.beginPath();
      for (let x = -4; x <= S + 4; x += 4) {
        const y = y0 + Math.sin((x / S) * Math.PI * 4 + i * 1.3) * (S / 44);
        if (x === -4) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },
  // chevrons pointing the way the runoff flows
  chevrons(ctx, S, rand, w) {
    ctx.lineWidth = w * 1.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const n = 3;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = ((i + 0.5) * S) / n;
        const y = ((j + 0.5 + (i % 2 ? 0.5 : 0)) * S) / n;
        wrap(ctx, S, x, y, 30, () => {
          ctx.beginPath();
          ctx.moveTo(-16, -10);
          ctx.lineTo(0, 10);
          ctx.lineTo(16, -10);
          ctx.stroke();
        });
      }
    }
  },
  // large stone outlines
  cobbles(ctx, S, rand, w, fillLight) {
    ctx.lineWidth = w;
    jitterGrid(S, 3, rand, 0.35, (x, y, c) => {
      const rx = c * (0.36 + rand() * 0.1);
      const ry = c * (0.3 + rand() * 0.1);
      const rot = rand() * Math.PI;
      wrap(ctx, S, x, y, c, () => {
        ctx.rotate(rot);
        blob(ctx, rand, rx, ry, 8, 0.3);
        if (fillLight) {
          ctx.save();
          ctx.fillStyle = fillLight;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
      });
    });
  },
  // fine square mesh
  mesh(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.7;
    const step = S / 8;
    ctx.beginPath();
    for (let k = step / 2; k < S; k += step) {
      ctx.moveTo(k, 0);
      ctx.lineTo(k, S);
      ctx.moveTo(0, k);
      ctx.lineTo(S, k);
    }
    ctx.stroke();
  },
  // small crosses (the frost surface; not a material)
  frost(ctx, S, rand, w) {
    ctx.lineWidth = w * 0.8;
    ctx.lineCap = 'round';
    jitterGrid(S, 4, rand, 0.2, (x, y) => {
      wrap(ctx, S, x, y, 16, () => {
        for (let k = 0; k < 3; k++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.lineTo(10, 0);
          ctx.stroke();
        }
      });
    });
  },
  plain() {},
};

/** Size of one pattern tile in feet: [surface, hatch]. Symbols, not to scale. */
const TILE_FT = {
  strata: [7, 3.4],
  earth: [5, 2.8],
  roots: [3, 1.6],
  pebbles: [1.8, 1.7],
  fineDiagonal: [2.4, 1.5],
  speckle: [3, 2.2],
  dashes: [3, 2],
  tufts: [3.2, 2],
  clods: [3, 2],
  aggregate: [2.2, 1.5],
  sheet: [1.5, 1],
  pipeSolid: [1, 1],
  pipeSlots: [1, 1],
  crossHatch: [1.2, 0.8],
  bands: [0.5, 0.5],
  ripples: [2, 1.4],
  chevrons: [2, 2],
  cobbles: [1.6, 1.4],
  mesh: [0.4, 0.35],
  frost: [2.5, 2.5],
  plain: [1, 1],
};

export function tileFeet(pattern, variant) {
  const t = TILE_FT[pattern] || TILE_FT.plain;
  return variant === 'hatch' ? t[1] : t[0];
}

/**
 * How strongly a hatch is drawn: [ink strength 0..1, stroke weight]. The ground itself (the tight
 * layer and the undisturbed soil) fills most of any cut, so its hatch is kept quiet: it must tell
 * the two apart without shouting over the thin layers of the works that lie in it.
 */
const HATCH_INK = {
  strata: [0.3, 3.2],
  earth: [0.36, 3.4],
  default: [0.8, 5],
};
/** Pipe walls are cut faces a fraction of an inch thick: a darker shade keeps them apart from the water inside. */
const HATCH_SHADE = { pipeSolid: 0.42, pipeSlots: 0.34 };

/** Ink that reads on a colour: dark on light colours, light on dark ones. */
export function inkFor(rgb) {
  return luminance(rgb) > 0.2 ? [26, 31, 38] : [240, 243, 246];
}

/**
 * Paint one tile.
 * @param {HTMLCanvasElement} canvas
 * @param {string} pattern  name of the pattern (materialsLook[].pattern / .hatch)
 * @param {string} colour   hex colour of the material
 * @param {'surface'|'hatch'} variant
 */
export function paintTile(canvas, pattern, colour, variant, seed = 7, scale = 1) {
  // painted in a 256-unit square whatever the size in pixels: `scale` 2 gives a 512 px tile
  // of the same pattern, twice as sharp when it is seen close up
  const S = TILE;
  const k = Math.max(1, Math.round(scale));
  canvas.width = S * k;
  canvas.height = S * k;
  const ctx = canvas.getContext('2d');
  let base = hexToRgb(colour);
  if (variant === 'hatch' && HATCH_SHADE[pattern]) base = mixRgb(base, [0, 0, 0], HATCH_SHADE[pattern]);
  const ink = inkFor(base);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = css(base);
  ctx.fillRect(0, 0, S, S);
  const paint = PAINT[pattern] || PAINT.plain;
  const rand = rng(seed * 7919 + pattern.length * 131);
  if (variant === 'hatch') {
    const how = HATCH_INK[pattern] || HATCH_INK.default;
    const col = css(ink, how[0] * (luminance(base) > 0.2 ? 1 : 1.08));
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    const fillLight = css(mixRgb(base, [255, 255, 255], 0.28), 1);
    if (pattern === 'bands') ctx.fillStyle = css(ink, 0.3);
    paint(ctx, S, rand, how[1], fillLight);
  } else {
    // faint: a darker (or, on dark colours, lighter) shade of the same colour
    const dark = luminance(base) > 0.2;
    const shade = mixRgb(base, dark ? [0, 0, 0] : [255, 255, 255], dark ? 0.3 : 0.26);
    const col = css(shade, 0.62);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    if (pattern === 'bands') ctx.fillStyle = css(shade, 0.3);
    const fillLight = css(mixRgb(base, [255, 255, 255], 0.16), 1);
    paint(ctx, S, rand, 4, fillLight);
    // a little even grain so large faces are not dead flat
    const g = rng(seed + 99);
    for (let i = 0; i < 260; i++) {
      const x = g() * S;
      const y = g() * S;
      ctx.fillStyle = css(g() > 0.5 ? [0, 0, 0] : [255, 255, 255], 0.035);
      ctx.fillRect(x, y, 3, 3);
    }
  }
  return canvas;
}

/** A small swatch of a material's cut-face look, as a data URL (for the key and layer chips). */
export function swatchDataUrl(pattern, colour, size = 56) {
  if (typeof document === 'undefined') return '';
  const tile = paintTile(document.createElement('canvas'), pattern, colour, 'hatch');
  const out = document.createElement('canvas');
  const px = Math.max(16, Math.round(size)) * 2;
  out.width = px;
  out.height = px;
  const ctx = out.getContext('2d');
  // show a little more than a third of the tile, so the symbol reads at chip size
  const src = TILE * 0.5;
  ctx.drawImage(tile, 0, 0, src, src, 0, 0, px, px);
  return out.toDataURL('image/png');
}

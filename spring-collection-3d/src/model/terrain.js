// Original ground O(x, z): hillside, flat spot (bench) and shallow V swale. Pure.
// Coordinates: +Y up, +Z downhill, origin at the eye, y = 0 on the flat spot.

import { clamp, smoothstep } from './geom2d.js';

/**
 * @param {object} p all lengths in feet, slopes as ratios
 * @returns {{h:(z:number)=>number, O:(x:number,z:number)=>number, D:(z:number)=>number, b:(z:number)=>number}}
 */
export function makeTerrain(p) {
  const { zOut, zBenchEnd, hillSlope, slopeBelow } = p;
  const r = Math.max(0.05, Math.min(p.rounding, (zBenchEnd - zOut) / 2));
  // q(t): 0 well before a break, t well after it, rounded over +-r.
  const q = (t) => (t <= -r ? 0 : t >= r ? t : ((t + r) * (t + r)) / (4 * r));
  /** Centre-line profile. Exact far from the two breaks. */
  const h = (z) => -hillSlope * (z - zOut) + hillSlope * q(z - zOut) - slopeBelow * q(z - zBenchEnd);

  const halfW = Math.max(1, p.swaleWidth / 2);
  const bMax = Math.max(0, Math.min(p.benchWidth / 2, halfW - 1));
  const ease = Math.max(0.1, p.benchEase);
  /** Half-width of the flat floor of the swale (the flat spot). */
  const b = (z) => {
    if (z < zOut) return bMax * (1 - smoothstep((zOut - z) / ease));
    if (z > zBenchEnd) return bMax * (1 - smoothstep((z - zBenchEnd) / ease));
    return bMax;
  };
  const fadeUp = Math.max(1, p.fadeUp);
  const fadeDown = Math.max(1, p.fadeDown);
  /** Swale depth along the hill. */
  const D = (z) => {
    if (z < zOut) return p.swaleDepth * clamp(1 - (zOut - z) / fadeUp, 0, 1);
    if (z > zBenchEnd) return p.swaleDepth * clamp(1 - (z - zBenchEnd) / fadeDown, 0, 1);
    return p.swaleDepth;
  };
  const O = (x, z) => {
    const d = D(z);
    const hz = h(z);
    if (d <= 0) return hz;
    const bb = b(z);
    const ax = x < 0 ? -x : x;
    const u = clamp((ax - bb) / (halfW - bb), 0, 1);
    return hz + d * u;
  };
  return { h, O, D, b, halfW, bMax, rounding: r };
}

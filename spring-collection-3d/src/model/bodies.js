// Crisp solid bodies (wall, pipes, spring box, lid, vent, valve, rock apron,
// screens, pipe cap, slot marks, water, ghost of the 4 ft minimum box).
// Each body is a closed, outward-wound manifold. Pure.

import { arcPoints, arcSlot, boxSolid, hollowBox, loft, mergeMeshes, rock, tube } from './solids.js';

// cut-face priority (higher wins where bodies overlap)
export const CAP = { tight: 1, native: 2, fill: 3, clay: 4, gravel: 5, membrane: 6, wall: 7, pipe: 8, box: 9, water: 10 };
// order for "pull apart" and "peel": 0 = tight layer ... highest = top soil
export const RANK = {
  tight: 0,
  native: 1,
  site: 1, // box, its pipes, ditch berm: they stay with the ground
  wall: 2,
  bedPipes: 2,
  gravel: 3,
  membrane1: 4,
  clay: 5,
  fillLower: 6,
  membrane2: 7,
  fillTop: 8,
};

const norm3 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * @param {object} L layout
 * @returns {Array<object>} body descriptors with `mesh` ({positions, index})
 */
export function buildSolidBodies(L) {
  const { state, W } = L;
  const out = [];
  const add = (id, partId, material, mesh, capPriority, stateFlag, explodeRank, extra = {}) => {
    if (!mesh || !mesh.index || !mesh.index.length) return;
    out.push({ id, partId, material, kind: 'solid', mesh, capPriority, stateFlag, explodeRank, ...extra });
  };
  const pw = W.pipeWallDrawn;
  // Water in the pipes is drawn as one rod per unbroken run of pipe (no end
  // discs inside a run): collector + pipe to the box + inlet; supply outlet +
  // supply line; overflow.
  const waterRods = [];
  // The water fills the inside of the pipe: the same number of sides as the pipe
  // and a hair inside its inner face, so that a cut shows water right up to the
  // pipe wall (no ring of the ground around it between the two).
  const waterR = (r) => r - 0.001;
  // The hollow inside of a pipe, as its own body. It is never drawn; on a cut
  // face it is what keeps the ground the pipe lies in out of the pipe (the
  // viewer paints its cut plain). Water in the pipe paints over it.
  const bore = (id, partId, material, points, r, sides, stateFlag, rank) => {
    add(`${id}Bore`, partId, material, tube(points, r - 0.0005, 0, sides), CAP.pipe, stateFlag, rank, { bore: true, detail: 'bore' });
  };
  const runIn = []; // from the collector to the inside of the box
  const runSupply = [];
  const blocked = state.demo === 'pipeBlocked' || state.pipeOpen === false;
  // Water runs to the house only when it stands above the bottom of the supply
  // outlet (it stands at the overflow level, or at the rim with no overflow).
  const waterToSupply = state.inlet && state.solidPipe && !blocked && Math.min(L.box.waterLevel, L.box.rim) > L.box.supplyInvert + 1e-6;

  // ----------------------------------------------------------- cutoff wall
  if (state.wall) {
    const fp = L.wall.footprint;
    const bottom = fp.map((p) => [p[0], L.wall.bottomAt(p[1]), p[1]]);
    const top = fp.map((p) => [p[0], L.wall.top, p[1]]);
    add('wall', 'cutoffWall', 'concrete', loft([bottom, top]), CAP.wall, 'wall', RANK.wall);
  }

  // ------------------------------------------------- collector (slotted)
  if (state.collector) {
    const c = L.collector;
    const p0 = c.points[0];
    const p1 = c.points[1];
    const rO = c.radius + pw;
    add('collector', 'collectorPipe', 'pipeSlotted', tube([p0, p1], rO, c.radius, 16), CAP.pipe, 'collector', RANK.bedPipes);
    bore('collector', 'collectorPipe', 'pipeSlotted', [p0, p1], c.radius, 16, 'collector', RANK.bedPipes);
    const t = norm3([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    // capped uphill end
    const capLen = W.pipeCapDrawn;
    add(
      'collectorCap',
      'collectorPipe',
      'pipeSlotted',
      tube([[p0[0] - t[0] * capLen, p0[1] - t[1] * capLen, p0[2] - t[2] * capLen], [p0[0] + t[0] * 0.03, p0[1] + t[1] * 0.03, p0[2] + t[2] * 0.03]], rO + pw, 0, 16),
      CAP.pipe,
      'collector',
      RANK.bedPipes,
      { detail: 'cap' },
    );
    // slot marks
    const up = [0, 1, 0];
    const d = up[0] * t[0] + up[1] * t[1] + up[2] * t[2];
    const u = norm3([up[0] - d * t[0], up[1] - d * t[1], up[2] - d * t[2]]);
    const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const sp = Math.max(0.08, W.slotSpacingDrawn);
    const rows = [50, 130, 230, 310].map((a) => (a * Math.PI) / 180);
    const slots = [];
    let k = 0;
    for (let s = 0.2; s < len - 0.25; s += sp / 2, k++) {
      const pt = [p0[0] + t[0] * s, p0[1] + t[1] * s, p0[2] + t[2] * s];
      for (let r = k % 2; r < rows.length; r += 2) {
        slots.push(arcSlot(pt, t, u, v, rows[r], 0.5, rO - 0.004, rO + 0.006, W.slotWidthDrawn / 2, 3));
      }
    }
    add('collectorSlots', 'collectorPipe', 'pipeSlotted', mergeMeshes(slots), CAP.pipe, 'collector', RANK.bedPipes, { detail: 'slots', dark: true });
    runIn.push(p0, p1);
  }

  // ------------------------------------------- solid pipe through the wall
  if (state.solidPipe) {
    const s = L.solidPipe;
    add('solidPipe', 'solidPipe', 'pipeWater', tube(s.points, s.radius + pw, s.radius, 16), CAP.pipe, 'solidPipe', RANK.bedPipes);
    bore('solidPipe', 'solidPipe', 'pipeWater', s.points, s.radius, 16, 'solidPipe', RANK.bedPipes);
    if (!blocked) runIn.push(...s.points);
  }

  // ------------------------------------------------------------ spring box
  const b = L.box;
  if (state.box) {
    add(
      'boxShell',
      'springBox',
      'boxShell',
      hollowBox({ x0: b.x0, x1: b.x1, y0: b.bottom, y1: b.rim, z0: b.z0, z1: b.z1 }, { x0: b.inside.x0, x1: b.inside.x1, z0: b.inside.z0, z1: b.inside.z1, y: b.floor }),
      CAP.box,
      'box',
      RANK.site,
    );
    // ghost of the published 4 ft minimum box (for the part "Box height for frost")
    if (b.height > b.minHeight + 0.05) {
      const e = W.ghostSkinDrawn;
      const yF = b.rim - b.minHeight;
      const yTop = b.rim - Math.max(b.lidOverlap, 0) - 0.03;
      if (yTop > yF + 0.1) {
        add(
          'boxGhostMin',
          'boxFrostHeight',
          'boxShell',
          hollowBox(
            { x0: b.x0 - 2 * e, x1: b.x1 + 2 * e, y0: yF - e, y1: yTop, z0: b.z0 - 2 * e, z1: b.z1 + 2 * e },
            { x0: b.x0 - e, x1: b.x1 + e, z0: b.z0 - e, z1: b.z1 + e, y: yF },
          ),
          CAP.native,
          'box',
          RANK.site,
          { ghost: true },
        );
      }
    }
    // water standing at the overflow level
    const connected = state.inlet && state.solidPipe && !blocked;
    const wl = Math.min(b.waterLevel, b.rim - 0.02);
    if (connected && wl > b.floor + 0.02) {
      const e = 0.004;
      add('waterBox', 'groundwater', 'water', boxSolid(b.inside.x0 + e, b.inside.x1 - e, b.floor + e, wl, b.inside.z0 + e, b.inside.z1 - e), CAP.water, 'inlet', RANK.site);
    }
  }
  const boxUp = state.box;

  // lid: overlaps the box edge like a shoebox lid
  if (state.lid && boxUp) {
    const g = W.lidGapDrawn;
    const lt = W.lidDrawnThickness;
    const sk = lt / 2;
    const yTop = b.rim + g + lt;
    const lid = hollowBox(
      { x0: b.x0 - g - sk, x1: b.x1 + g + sk, y0: b.rim - Math.max(0.01, b.lidOverlap), y1: yTop, z0: b.z0 - g - sk, z1: b.z1 + g + sk },
      { x0: b.x0 - g, x1: b.x1 + g, z0: b.z0 - g, z1: b.z1 + g, y: b.rim + g },
      true,
    );
    add('lid', 'lid', 'lid', lid, CAP.box, 'lid', RANK.site);
    // lock on the downhill face
    const lk = W.lockDrawn;
    const zf = b.z1 + g + sk;
    const hasp = boxSolid(-lk / 2, lk / 2, b.rim - Math.max(0.01, b.lidOverlap) - lk * 0.9, b.rim + g + lt * 0.5, zf, zf + lk * 0.12);
    const pad = boxSolid(-lk * 0.3, lk * 0.3, b.rim - Math.max(0.01, b.lidOverlap) - lk * 1.1, b.rim - Math.max(0.01, b.lidOverlap) - lk * 0.35, zf + lk * 0.12, zf + lk * 0.4);
    add('lidLock', 'lid', 'steel', mergeMeshes([hasp, pad]), CAP.box, 'lid', RANK.site, { detail: 'lock' });
  }

  // vent: screened, turned downward
  if (state.vent && boxUp) {
    const g = W.lidGapDrawn;
    const lt = W.lidDrawnThickness;
    const lidTop = state.lid ? b.rim + g + lt : b.rim;
    const rV = W.ventPipeDrawn / 2;
    const br = Math.max(W.ventBendDrawn, rV + pw + 0.02);
    const vx = b.inside.width / 4;
    const vz = (b.z0 + b.z1) / 2 - b.inside.length / 4;
    const yStraight = lidTop + Math.max(0.05, W.ventRiseDrawn - br);
    const path = [[vx, lidTop - 0.02, vz], ...arcPoints([vx + br, yStraight, vz], [-1, 0, 0], [0, 1, 0], br, Math.PI, 8)];
    const endX = vx + 2 * br;
    path.push([endX, yStraight - br * 0.8, vz]);
    add('vent', 'vent', 'lid', tube(path, rV + pw, rV, 12), CAP.pipe, 'vent', RANK.site);
    const sT = W.screenDrawn;
    add('ventScreen', 'vent', 'steel', tube([[endX, yStraight - br * 0.8 + 0.002, vz], [endX, yStraight - br * 0.8 - sT, vz]], rV + pw + 0.004, 0, 12), CAP.pipe, 'vent', RANK.site, { detail: 'screen' });
  }

  // inlet: sealed where it enters the box
  if (state.inlet && boxUp) {
    const ip = L.inletPipe;
    const p0 = ip.points[0];
    const p1 = ip.points[1];
    const t = norm3([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    const col = W.sealCollarDrawn;
    const rO = ip.radius + pw;
    const stub = tube([p0, p1], rO, ip.radius, 16);
    const collar = tube([[p0[0] - t[0] * col, p0[1] - t[1] * col, p0[2] - t[2] * col], [p0[0] + t[0] * 0.002, p0[1] + t[1] * 0.002, p0[2] + t[2] * 0.002]], rO + col / 2, rO + 0.003, 16);
    add('inlet', 'inlet', 'pipeWater', mergeMeshes([stub, collar]), CAP.pipe, 'inlet', RANK.site);
    bore('inlet', 'inlet', 'pipeWater', [p0, p1], ip.radius, 16, 'inlet', RANK.site);
    if (state.solidPipe && !blocked) runIn.push(p0, p1);
  }

  // overflow: screened end onto a rock apron
  if (state.overflow && boxUp) {
    const ov = L.overflow;
    add('overflow', 'overflow', 'pipeWater', tube(ov.points, ov.radius + pw, ov.radius, 14), CAP.pipe, 'overflow', RANK.site);
    bore('overflow', 'overflow', 'pipeWater', ov.points, ov.radius, 14, 'overflow', RANK.site);
    const a = ov.points[1];
    const e = ov.points[2];
    const t = norm3([e[0] - a[0], e[1] - a[1], e[2] - a[2]]);
    const sT = W.screenDrawn;
    add('overflowScreen', 'overflow', 'steel', tube([[e[0] - t[0] * 0.002, e[1] - t[1] * 0.002, e[2] - t[2] * 0.002], [e[0] + t[0] * sT, e[1] + t[1] * sT, e[2] + t[2] * sT]], ov.radius + pw + 0.004, 0, 14), CAP.pipe, 'overflow', RANK.site, { detail: 'screen' });
    // rock apron
    const size = W.rockApronSize;
    const rs = W.rockStoneDrawn / 2;
    const stones = [];
    const cx = ov.apron[0];
    const cz = ov.apron[2];
    let seed = 7;
    const cols = Math.max(2, Math.round(size / (rs * 2.2)));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < cols; j++) {
        seed += 13;
        const jx = (((seed * 37) % 17) / 17 - 0.5) * rs * 0.8;
        const jz = (((seed * 53) % 19) / 19 - 0.5) * rs * 0.8;
        const lx = (i + 0.5) / cols - 0.5;
        const lz = (j + 0.5) / cols - 0.5;
        // apron laid out downhill of the pipe end, along the pipe direction
        const x = cx + (lx * size + jx) * t[2] + (lz * size + size * 0.35 + jz) * t[0];
        const z = cz - (lx * size + jx) * t[0] + (lz * size + size * 0.35 + jz) * t[2];
        const y = L.ground.Ffinal(x, z);
        stones.push(rock(x, y + rs * 0.25, z, rs * 1.05, rs * 0.6, rs * 1.05, seed));
      }
    }
    add('rockApron', 'overflow', 'rock', mergeMeshes(stones), CAP.fill, 'overflow', RANK.site, { detail: 'apron' });
    if (state.inlet && state.solidPipe && !blocked) waterRods.push(tube(ov.points, waterR(ov.radius), 0, 14));
  }

  // supply outlet: screened, to the house
  if (state.supply && boxUp) {
    const so = L.supplyOutlet;
    add('supplyOutlet', 'supplyOutlet', 'pipeWater', tube(so.points, so.radius + pw, so.radius, 10), CAP.pipe, 'supply', RANK.site);
    bore('supplyOutlet', 'supplyOutlet', 'pipeWater', so.points, so.radius, 10, 'supply', RANK.site);
    const p = so.points[0];
    const sT = W.screenDrawn;
    add('supplyScreen', 'supplyOutlet', 'steel', tube([[p[0], p[1], p[2] + 0.002], [p[0], p[1], p[2] - sT]], so.radius + pw + 0.012, 0, 10), CAP.pipe, 'supply', RANK.site, { detail: 'screen' });
    if (waterToSupply) runSupply.push(...so.points);
  }
  if (state.supplyLine) {
    const sl = L.supplyLine;
    // the layout's own points: the frost cover is worked out for exactly this line
    add('supplyLine', 'supplyLine', 'pipeWater', tube(sl.points, sl.radius + pw, sl.radius, 10), CAP.pipe, 'supplyLine', RANK.site);
    bore('supplyLine', 'supplyLine', 'pipeWater', sl.points, sl.radius, 10, 'supplyLine', RANK.site);
    if (state.supply && boxUp && waterToSupply) runSupply.push(...sl.points);
  }

  // drain: at the floor, valve outside the box, screened outfall
  if (state.drain && boxUp) {
    const dr = L.drain;
    add('drain', 'drain', 'pipeWater', tube(dr.points, dr.radius + pw, dr.radius, 12), CAP.pipe, 'drain', RANK.site);
    bore('drain', 'drain', 'pipeWater', dr.points, dr.radius, 12, 'drain', RANK.site);
    const vd = W.drainValveDrawn;
    const va = dr.valveAt;
    const rB = dr.radius + pw + vd * 0.22;
    const body = tube([[va[0], va[1], va[2] - vd / 2], [va[0], va[1], va[2] + vd / 2]], rB, 0, 12);
    const stem = tube([[va[0], va[1] + rB * 0.6, va[2]], [va[0], va[1] + rB + vd * 0.8, va[2]]], vd * 0.1, 0, 8);
    const handle = boxSolid(va[0] - vd * 0.6, va[0] + vd * 0.6, va[1] + rB + vd * 0.8, va[1] + rB + vd * 0.95, va[2] - vd * 0.12, va[2] + vd * 0.12);
    add('drainValve', 'drain', 'steel', mergeMeshes([body, stem, handle]), CAP.pipe, 'drain', RANK.site, { detail: 'valve' });
    const a = dr.points[1];
    const e = dr.points[2];
    const t = norm3([e[0] - a[0], e[1] - a[1], e[2] - a[2]]);
    const sT = W.screenDrawn;
    add('drainScreen', 'drain', 'steel', tube([[e[0] - t[0] * 0.002, e[1] - t[1] * 0.002, e[2] - t[2] * 0.002], [e[0] + t[0] * sT, e[1] + t[1] * sT, e[2] + t[2] * sT]], dr.radius + pw + 0.004, 0, 12), CAP.pipe, 'drain', RANK.site, { detail: 'screen' });
  }

  if (runIn.length >= 2) waterRods.push(tube(runIn, waterR(L.solidPipe.radius), 0, 16));
  if (runSupply.length >= 2) waterRods.push(tube(runSupply, waterR(L.supplyOutlet.radius), 0, 10));
  if (waterRods.length) {
    add('waterInPipes', 'groundwater', 'water', mergeMeshes(waterRods), CAP.water, 'solidPipe', RANK.bedPipes, { detail: 'pipeWater' });
  }
  return out;
}

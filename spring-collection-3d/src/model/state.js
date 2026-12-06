// Build state: what has been built so far. Pure.

/** Everything built. */
export const FINAL_STATE = Object.freeze({
  ditchMarked: true,
  ditch: true,
  channel: 'none',
  cutProgress: 1,
  keyTrench: true,
  wall: true,
  solidPipe: true,
  collector: true,
  gravel: true,
  membrane1: true,
  clayCap: true,
  fillLower: true,
  membrane2: true,
  fillTop: true,
  box: true,
  inlet: true,
  overflow: true,
  supply: true,
  drain: true,
  vent: true,
  lid: true,
  pad: true,
  supplyLine: true,
  keepClear: true,
  pipeOpen: true,
  demo: 'none',
});

/** Nothing built yet (the untouched site). */
export const EMPTY_STATE = Object.freeze({
  ditchMarked: false,
  ditch: false,
  channel: 'none',
  cutProgress: 0,
  keyTrench: false,
  wall: false,
  solidPipe: false,
  collector: false,
  gravel: false,
  membrane1: false,
  clayCap: false,
  fillLower: false,
  membrane2: false,
  fillTop: false,
  box: false,
  inlet: false,
  overflow: false,
  supply: false,
  drain: false,
  vent: false,
  lid: false,
  pad: false,
  supplyLine: false,
  keepClear: false,
  pipeOpen: true,
  demo: 'none',
});

const BOOL_KEYS = Object.keys(EMPTY_STATE).filter((k) => typeof EMPTY_STATE[k] === 'boolean');

/** Fill in and sanitise a state object. No state -> FINAL_STATE. */
export function normalizeState(state) {
  if (!state) return { ...FINAL_STATE };
  const s = { ...EMPTY_STATE };
  for (const k of BOOL_KEYS) if (typeof state[k] === 'boolean') s[k] = state[k];
  if (state.channel === 'A' || state.channel === 'B' || state.channel === 'none') s.channel = state.channel;
  const p = Number(state.cutProgress);
  s.cutProgress = Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0;
  if (state.demo === 'ditchWrong' || state.demo === 'pipeBlocked') s.demo = state.demo;
  if (s.demo === 'pipeBlocked') s.pipeOpen = false;
  // A wall needs its key trench. Channel 'B' needs the solid pipe.
  if (s.wall) s.keyTrench = true;
  if (s.channel === 'B' && !s.solidPipe) s.channel = 'A';
  return s;
}

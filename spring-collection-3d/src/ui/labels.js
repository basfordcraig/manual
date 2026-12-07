// The names on the app's own buttons, tabs and headings that the "How to use"
// card talks about. The bars and panels draw their controls from this list, and
// a test checks that every name the help text puts in double quotes is in it:
// so the help can never name a button the app does not have.

/** The six panels of the tab bar: [id, name]. */
export const TABS = [
  ['steps', 'Steps'],
  ['layers', 'Layers'],
  ['sections', 'Sections'],
  ['site', 'My site'],
  ['checks', 'Checks'],
  ['about', 'About'],
];
/** The view buttons: [id, name]. */
export const VIEWS = [
  ['3d', '3D'],
  ['top', 'Top'],
  ['side', 'Side'],
  ['front', 'Front'],
  ['reset', 'Reset'],
];
/** The two zoom levels: [id, name]. */
export const ZOOMS = [
  ['works', 'Collection works'],
  ['site', 'Whole site'],
];
/** The quick switches of the top bar: [id, name]. */
export const SWITCHES = [
  ['dimensions', 'Dimensions'],
  ['water', 'Water'],
  ['runoff', 'Runoff'],
  ['frost', 'Frost'],
];
/** The cuts in Sections: [id, name, one line on what it is]. */
export const SECTION_MODES = [
  ['none', 'None', 'The whole model'],
  ['length', 'Lengthwise', 'Down the centre line, uphill to downhill'],
  ['cross', 'Crosswise', 'Across the bed'],
  ['level', 'Level', 'A plan view at a chosen height'],
  ['corner', 'Corner cutaway', 'One quarter removed'],
];
/** Single buttons, switches and headings. */
export const NAMES = {
  seeThrough: 'See-through',
  faceCut: 'Face the cut',
  peel: 'Peel',
  pullApart: 'Pull apart',
  scaleHelpers: 'Scale helpers',
  back: 'Back',
  next: 'Next',
  stepList: 'Step list',
  finishedSystem: 'Finished system',
  newSite: 'New site',
  siteValues: 'Site values',
  measured: 'Measured',
  copyAsText: 'Copy as text',
  saveFile: 'Save file',
  loadFile: 'Load file',
  siteSheet: 'Site sheet',
  compare: 'Compare',
  rightAndWrong: 'Right and wrong',
  install: 'Install on this phone',
};

/** Every name above, as one flat list. */
export function uiNames() {
  return [...TABS, ...VIEWS, ...ZOOMS, ...SWITCHES, ...SECTION_MODES].map((e) => e[1]).concat(Object.values(NAMES));
}

/** The names a text puts in double quotes: 'Open "Steps".' -> ['Steps'] */
export function quotedNames(text) {
  return [...String(text).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

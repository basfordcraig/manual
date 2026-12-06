import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open({ dsf: 2 });
const cam = (c) => ev(page, (c) => window.__viewer.setCamera({ ...c, moved: true }), c);
await ev(page, () => window.__app.setSection({ mode: 'length' }));
// close on the bed, square to the cut
await cam({ target: [0, 0.2, 4.5], distance: 22, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c01-length-close-bed');
await cam({ target: [0, -0.3, 8.2], distance: 8, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c02-length-close-wall');
await cam({ target: [0, -0.3, 1], distance: 8, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c03-length-close-eye');
await cam({ target: [0, 4, 3], distance: 14, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c04-length-close-cover');
// the box in the lengthwise cut
await cam({ target: [0, -3, 25], distance: 22, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c05-length-box');
await cam({ target: [0, -2.5, 23.5], distance: 9, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c06-length-box-inlet');
await cam({ target: [0, -5, 27], distance: 9, theta: -Math.PI / 2, phi: 1.5 });
await shot(page, 'c07-length-box-outlets');
// oblique
await cam({ target: [0, -0.3, 6], distance: 14, theta: -0.9, phi: 1.1 });
await shot(page, 'c08-length-oblique');
// cross close
await ev(page, () => window.__app.setSection({ mode: 'cross', crossZ: 4.4 }));
await cam({ target: [0, 0, 4.4], distance: 12, theta: 0, phi: 1.5 });
await shot(page, 'c09-cross-close');
await cam({ target: [0, -0.5, 4.4], distance: 5, theta: 0, phi: 1.5 });
await shot(page, 'c10-cross-pipe');
await ev(page, () => window.__app.setSection({ mode: 'cross', crossZ: 7.5 }));
await cam({ target: [0, 0, 7.5], distance: 12, theta: 0, phi: 1.5 });
await shot(page, 'c11-cross-wings');
await ev(page, () => window.__app.setSection({ mode: 'cross', crossZ: 25 }));
await cam({ target: [0, -3, 25], distance: 16, theta: 0, phi: 1.5 });
await shot(page, 'c12-cross-box');
// level close
await ev(page, () => window.__app.setSection({ mode: 'level', levelY: -0.3533 }));
await cam({ target: [0, -0.35, 5], distance: 16, theta: 0, phi: 0.01 });
await shot(page, 'c13-level-top-close');
await cam({ target: [0, -0.35, 8], distance: 6, theta: 0, phi: 0.3 });
await shot(page, 'c14-level-wall-point');
await ev(page, () => window.__app.setSection({ mode: 'level', levelY: 0 }));
await cam({ target: [0, 0, 14], distance: 30, theta: -0.4, phi: 0.9 });
await shot(page, 'c15-level-y0-bench');
await ev(page, () => window.__app.setSection({ mode: 'level', levelY: -4 }));
await cam({ target: [0, -4, 25], distance: 12, theta: 0, phi: 0.3 });
await shot(page, 'c16-level-box');
console.log(errors);
await browser.close();

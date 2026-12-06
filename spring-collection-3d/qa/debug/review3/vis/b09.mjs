import { open, settle, shot, ev } from './lib.mjs';
const { browser, page, errors } = await open({ dsf: 2 });
const cam = (c) => ev(page, (c) => window.__viewer.setCamera({ ...c, moved: true }), c);
await ev(page, () => window.__app.goStep('5-7'));
await cam({ target: [0.5, 0.8, 24.5], distance: 11, theta: -0.7, phi: 1.1 });
await shot(page, 'i01-step-5-7-vent-close');
await ev(page, () => window.__app.goStep(null));
await ev(page, () => window.__viewer.highlight(null));
// finished box, outside
await cam({ target: [0, 0.6, 24.7], distance: 12, theta: -0.7, phi: 1.1 });
await shot(page, 'i02-box-outside');
await cam({ target: [0, 0.8, 26.5], distance: 5, theta: 0.5, phi: 1.2 });
await shot(page, 'i03-box-lock');
await cam({ target: [1, 1.6, 24], distance: 4, theta: -1.2, phi: 1.3 });
await shot(page, 'i04-box-vent');
// overflow end, rock apron
await cam({ target: [-4.3, -4.6, 41.5], distance: 9, theta: 0.6, phi: 1.1 });
await shot(page, 'i05-apron');
// drain outfall
await cam({ target: [5, -5.2, 45], distance: 6, theta: 0.6, phi: 1.2 });
await shot(page, 'i06-drain-outfall');
// ditch close
await cam({ target: [0, 15, -50], distance: 30, theta: 0.5, phi: 1.1 });
await shot(page, 'i07-ditch-high-point');
await cam({ target: [-32, 5, -10], distance: 30, theta: 0.2, phi: 1.2 });
await shot(page, 'i07-ditch-arm');
await ev(page, () => window.__app.setSection({ mode: 'cross', crossZ: -5 }));
// cross through the ditch arm is not reachable (min -5); use length through the high point
await ev(page, () => window.__app.setSection({ mode: 'length' }));
await cam({ target: [0, 14.5, -50], distance: 14, theta: -Math.PI / 2, phi: 1.45 });
await shot(page, 'i08-ditch-length-cut');
await ev(page, () => window.__app.setSection({ mode: 'none' }));
// mound uphill-left patches
await cam({ target: [-5, 4.5, -6], distance: 22, theta: -0.4, phi: 1.0 });
await shot(page, 'i09-mound-patches');
await cam({ target: [-6, 4, -3], distance: 9, theta: -0.4, phi: 0.9 });
await shot(page, 'i09-mound-patches-close');
// see-through box
await ev(page, () => window.__app.setSeeThrough(true));
await cam({ target: [0, -2, 26], distance: 22, theta: -0.9, phi: 1.2 });
await shot(page, 'i10-see-box');
await cam({ target: [0, 0, 4], distance: 26, theta: -0.9, phi: 1.2 });
await shot(page, 'i10-see-bed');
await ev(page, () => window.__app.setSeeThrough(false));
// maximum zoom-in on grass (texture crispness), and max zoom out
await cam({ target: [3, 5.5, 3], distance: 2.5, theta: -0.4, phi: 1.0 });
await shot(page, 'i11-max-zoom-in');
console.log('cam', await page.evaluate(() => JSON.stringify(window.__viewer.getCamera())));
await cam({ target: [0, 0, 10], distance: 5000, theta: -0.4, phi: 1.0 });
await shot(page, 'i12-max-zoom-out');
console.log('cam', await page.evaluate(() => JSON.stringify(window.__viewer.getCamera())));
console.log(errors);
await browser.close();

import { launch, open, settle, shot, info } from './blib.mjs';
const b = await launch();
const { page, log } = await open(b);
console.log(await info(page));
console.log(await page.evaluate(() => ({ state: window.__viewer.state, keys: Object.keys(window.__app), ua: navigator.userAgent, gl: (() => { const g = window.__viewer.three.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })() })));
await shot(page, 'b0-default.png');
console.log('log', log);
await b.close();

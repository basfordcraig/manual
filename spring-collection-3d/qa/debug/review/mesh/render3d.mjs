// Throwaway 3D renderer for review pictures: builds the model in Node, renders the bodies with the
// project's own three.js in headless chromium (flat shading + wire overlay), saves PNGs.
// Usage: node render3d.mjs <shots.json>   (see SHOTS below for the format)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { K, spec, build, stateOf, HERE, ROOT } from './meshlib.mjs';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { const root = execSync('npm root -g').toString().trim(); ({ chromium } = createRequire(path.join(root, 'x.js'))('playwright')); }

const COL = {
  tight: '#6d6f7a', native: '#b98d5f', gravel: '#d0d0d0', clay: '#a8693b', fill: '#8a7a4a', topsoil: '#5d8a3a', berm: '#7c6a3a',
  membrane: '#ff7f0e', concrete: '#333333', pipeWater: '#1f77b4', pipeSlotted: '#4aa3df', boxShell: '#9aa5ad', lid: '#59636b', water: '#7fd0ff', rock: '#8c8c8c', steel: '#444444',
};
const shots = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html><body style="margin:0;background:#fff"><canvas id="c"></canvas>
<script type="module">
import * as THREE from '/three.module.js';
window.THREE = THREE;
window.renderShot = (data, shot) => {
  const W = shot.w || 1200, H = shot.h || 900;
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.setClearColor(0xeef3f7);
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.6));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(-30, 60, 40); scene.add(dl);
  const planes = (shot.clip || []).map((p) => new THREE.Plane(new THREE.Vector3(p[0], p[1], p[2]), p[3]));
  for (const b of data) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.positions), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.index), 1));
    const ng = g.toNonIndexed(); ng.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ color: b.colour, flatShading: true, side: shot.doubleSide ? THREE.DoubleSide : THREE.FrontSide, clippingPlanes: planes, transparent: !!b.opacity, opacity: b.opacity || 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    scene.add(new THREE.Mesh(ng, m));
    if (shot.wire && (shot.wire === true || shot.wire.includes(b.id))) {
      const w = new THREE.LineSegments(new THREE.WireframeGeometry(g), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, clippingPlanes: planes }));
      scene.add(w);
    } else if (shot.edges !== false) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, shot.edgeAngle || 25), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, clippingPlanes: planes }));
      scene.add(e);
    }
  }
  let cam;
  if (shot.ortho) { const s = shot.ortho; cam = new THREE.OrthographicCamera(-s * W / H, s * W / H, s, -s, 0.1, 2000); }
  else cam = new THREE.PerspectiveCamera(shot.fov || 35, W / H, shot.near || 0.3, shot.far || 2000);
  cam.position.set(...shot.eye); if (shot.up) cam.up.set(...shot.up); cam.lookAt(...shot.target);
  renderer.render(scene, cam);
  return true;
};
window.ready = true;
</script></body></html>`);
    return;
  }
  if (u === '/three.module.js' || u === '/three.core.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    res.end(fs.readFileSync(path.join(ROOT, 'node_modules/three/build', u.slice(1))));
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch();
const cache = new Map();
for (const shot of shots) {
  const key = JSON.stringify([shot.state || 'final', shot.site || null]);
  if (!cache.has(key)) cache.set(key, build(stateOf(shot.state), shot.site ? K.resolveSite(spec, shot.site) : undefined, { flows: false }));
  const model = cache.get(key);
  const data = [];
  for (const b of model.bodies) {
    if (b.ghost) continue;
    if (shot.only && !shot.only.includes(b.id)) continue;
    if (shot.hide && shot.hide.includes(b.id)) continue;
    data.push({ id: b.id, colour: (shot.colours && shot.colours[b.id]) || COL[b.material] || '#ff00ff', positions: Array.from(b.positions), index: Array.from(b.index), opacity: shot.opacity && shot.opacity[b.id] });
  }
  const page = await browser.newPage({ viewport: { width: shot.w || 1200, height: shot.h || 900 } });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:${port}/page.html`);
  await page.waitForFunction('window.ready === true');
  await page.evaluate(([d, s]) => window.renderShot(d, s), [data, shot]);
  const out = path.join(HERE, `r3d-${shot.name}.png`);
  await page.locator('#c').screenshot({ path: out });
  await page.close();
  console.log('png', out);
}
await browser.close();
server.close();

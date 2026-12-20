// SPDX-License-Identifier: MIT
// Still frames of the planted-shore jetty under an AllWeatherJS sky, written
// as before-<view>.png / after-<view>.png for the review's --frames input.
//
// AllWeatherJS (MIT, github.com/maxliebscher/AllWeatherJS) draws its sky with
// shaders that need a live renderer, so it cannot ride along in the static
// studio. Instead this script loads both jetty models into a small page with
// the sky, holds the weather clock, and captures each named view in Chrome.
// Install three, esbuild, WeedsJS, AllWeatherJS and Playwright in --root.
// muriel ships none of their code.
//
//   node jetty-weather.mjs --root DEPS --out NEW_DIR [--preset fair] [--hour 17.5] [--seed 2885]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import shore from './jetty-shore.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const usage = 'node jetty-weather.mjs --root DEPS --out NEW_DIR [--preset fair] [--hour 17.5] [--seed 2885] [--browser chrome]';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Fixed simulation: the clock only advances by these steps, never by wall time.
const STEP = 1 / 30, SETTLE_STEPS = 90, WARM_FRAMES = 8;

// The page. Every value it uses arrives in window.RECIPE.
const PAGE = `
import * as T from 'three';
import { createWeather, createWeatherSky, prepareSky } from 'allweatherjs';
const R = window.RECIPE;
const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(R.width, R.height, false);
renderer.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(42, R.width / R.height, 0.1, 20000);
const loader = new T.ObjectLoader();
const models = R.models.map(json => loader.parse(json));
const water = new T.Mesh(new T.PlaneGeometry(4000, 4000),
  new T.MeshStandardMaterial({ color: R.water, roughness: .35 }));
water.rotation.x = -Math.PI / 2;
scene.add(water);
const sun = new T.DirectionalLight();
const fill = new T.HemisphereLight();
scene.add(sun, sun.target, fill);
const weather = createWeather({ preset: R.preset, hour: R.hour, seed: R.seed,
  timeScale: 0, transition: 0, flashes: false });
const fields = await prepareSky({ worker: false });
const sky = await createWeatherSky({ renderer, scene, camera, fields, quality: 'high' });
const eye = new T.Vector3();
let state = weather.state;
for (let i = 0; i < R.settleSteps; i++) state = weather.update(R.step, eye);
function light(s) {
  sun.position.set(s.sun.x, s.sun.y, s.sun.z).multiplyScalar(50);
  sun.color.setRGB(s.tint.r, s.tint.g, s.tint.b, T.LinearSRGBColorSpace);
  sun.intensity = 3 * s.sunlight;
  fill.color.setRGB(s.horizon.r, s.horizon.g, s.horizon.b, T.LinearSRGBColorSpace);
  fill.groundColor.setHex(R.water);
  fill.intensity = 1.5 * s.ambient + .05;
}
window.capture = (side, view) => {
  models.forEach((m, i) => { m.parent?.remove(m); if (i === side) scene.add(m); });
  camera.fov = view.fov;
  camera.position.fromArray(view.eye);
  camera.lookAt(...view.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  sky.invalidateHistory();
  // update(0) holds the weather; repeated sky updates let its history settle.
  for (let i = 0; i < R.warmFrames; i++) {
    state = weather.update(0, camera.getWorldPosition(eye));
    light(state);
    sky.update(state);
    renderer.render(scene, camera);
  }
  return canvas.toDataURL('image/png');
};
const gl = renderer.getContext();
const info = gl.getExtension('WEBGL_debug_renderer_info');
window.ready = { gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown',
  sun: [state.sun.x, state.sun.y, state.sun.z], clouds: state.clouds, fog: state.fog };
`;

async function main() {
  const { values: a } = parseArgs({ options: {
    root: { type: 'string' }, out: { type: 'string' }, preset: { type: 'string', default: 'fair' },
    hour: { type: 'string', default: '17.5' }, seed: { type: 'string', default: '2885' },
    browser: { type: 'string', default: 'chrome' }, help: { type: 'boolean', short: 'h' },
  } });
  if (a.help) return console.log(usage);
  if (!a.root || !a.out) throw Error(usage);
  const root = resolve(a.root), out = resolve(a.out);
  if (existsSync(out)) throw Error('Select a fresh --out directory');
  const hour = Number(a.hour), seed = Number(a.seed);
  if (!Number.isFinite(hour) || !Number.isInteger(seed)) throw Error('--hour is a number, --seed an integer');

  const req = createRequire(join(root, 'package.json'));
  const need = name => { try { return req.resolve(name); }
    catch { throw Error('Missing ' + name + ' in --root. See examples/blender/README.md'); } };
  const THREE = await import(pathToFileURL(join(dirname(need('three')), 'three.module.js')).href);
  const esbuild = req(need('esbuild'));
  need('allweatherjs');
  const { chromium } = req(need('playwright'));

  const spec = await shore({ root, THREE });
  const { width, height } = spec.flight;
  const recipe = {
    preset: a.preset, hour, seed, step: STEP, settleSteps: SETTLE_STEPS, warmFrames: WARM_FRAMES,
    width, height, water: spec.studio.floor.color,
    // toJSON writes each object's local matrix, which is stale until updated.
    models: [spec.before.model, spec.after.model].map(m => (m.updateMatrixWorld(true), m.toJSON())),
  };
  const { outputFiles } = await esbuild.build({
    stdin: { contents: PAGE, resolveDir: root, loader: 'js' },
    bundle: true, write: false, format: 'esm', target: 'es2022', minify: true,
  });
  const html = '<!doctype html><meta charset="utf-8"><style>body{margin:0}</style>'
    + '<canvas width="' + width + '" height="' + height + '"></canvas>'
    + '<script>window.RECIPE=' + JSON.stringify(recipe).replaceAll('<', '\\u003c') + '</script>'
    + '<script type="module" src="page.js"></script>';
  const files = { '/': ['text/html', html], '/page.js': ['text/javascript', outputFiles[0].text] };
  // Served over loopback so module URLs resolve; nothing is fetched from the network.
  const server = createServer((q, r) => {
    const f = files[q.url];
    if (!f) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-type': f[0] }).end(f[1]);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch({ channel: a.browser, headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', q => { if (!q.url().startsWith('http://127.0.0.1:')) errors.push('request ' + q.url()); });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.waitForFunction(() => window.ready || null, null, { timeout: 60000 })
      .catch(() => { throw Error('Weather page failed: ' + errors.join('; ')); });
    const ready = await page.evaluate(() => window.ready);
    if (/swiftshader/i.test(ready.gpu)) console.warn('Rendering on SwiftShader, not the GPU');
    mkdirSync(out);
    const hashes = {};
    for (const view of spec.views)
      for (const [i, side] of ['before', 'after'].entries()) {
        const data = await page.evaluate(([s, v]) => window.capture(s, v), [i, view]);
        const bytes = Buffer.from(data.slice(22), 'base64');
        const name = side + '-' + view.id + '.png';
        writeFileSync(join(out, name), bytes);
        hashes[name] = digest(bytes);
      }
    if (errors.length) throw Error(errors.join('; '));
    const pkg = n => JSON.parse(require_(req, n));
    const receipt = {
      preset: a.preset, hour, seed, step: STEP, settleSteps: SETTLE_STEPS, warmFrames: WARM_FRAMES,
      size: [width, height], gpu: ready.gpu, sun: ready.sun, clouds: ready.clouds, fog: ready.fog,
      versions: { three: THREE.REVISION, allweatherjs: pkg('allweatherjs').version,
        weedsjs: pkg('weedsjs').version, chrome: browser.version() },
      sha256: hashes,
    };
    writeFileSync(join(out, 'weather.json'), JSON.stringify(receipt, null, 2) + '\n');
    console.log(out, ready.gpu);
  } finally {
    await browser.close();
    server.close();
  }
}

// A package's own package.json may sit outside its exports map: find it on disk.
function require_(req, name) {
  const file = req.resolve.paths(name).map(p => join(p, name, 'package.json')).find(existsSync);
  if (!file) throw Error('Cannot find ' + name);
  return readFileSync(file, 'utf8');
}

main().catch(e => { console.error('Jetty weather:', e.message); process.exitCode = 1; });

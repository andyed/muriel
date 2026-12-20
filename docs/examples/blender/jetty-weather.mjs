// SPDX-License-Identifier: MIT
// The planted-shore jetty under an AllWeatherJS sky, with wavy water that
// reflects it. Writes stills (before-<view>.png / after-<view>.png, for the
// review's --frames input) and, with --video, a flyby of the planted revision.
//
// AllWeatherJS (MIT, github.com/maxliebscher/AllWeatherJS) draws its sky with
// shaders that need a live renderer, so it cannot ride along in the static
// studio. This script loads both jetty models into a small page with the sky,
// advances the weather only in fixed steps, and captures in Chrome on the GPU.
// Install three, esbuild, WeedsJS, AllWeatherJS and Playwright in --root.
// muriel ships none of their code.
//
//   node jetty-weather.mjs --root DEPS --out NEW_DIR [--preset fair] [--hour 17.5] [--seed 2885] [--video]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import shore, { seabedGLSL } from './jetty-shore.mjs';
import { flightFrames } from '../../scripts/blender/flight.mjs';
import { movie } from '../../scripts/blender/movie.mjs';

const usage = 'node jetty-weather.mjs --root DEPS --out NEW_DIR [--preset fair] [--hour 17.5] [--seed 2885] [--video] [--browser chrome] [--ffmpeg PATH]';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Fixed simulation: the clock only advances by these steps, never by wall time.
const STEP = 1 / 30, SETTLE_STEPS = 90, WARM_FRAMES = 8, WAVE_TIME = 12;

// Water: a flat plane whose normals come from directional waves with analytic
// slopes, evaluated at an explicit time. It reflects the AllWeatherJS sky,
// adds a sun glint, shows sand through the shallows using the beach's seabed
// depth, and draws a thin swash line at the waterline. The shading follows the
// structure of the AllWeatherJS demo water (reflection lookup, Schlick Fresnel,
// sun lobes). The page splices in skyReflection and the seabed function.
const WATER_VERT = `
varying vec3 site;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  site = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FRAG = `
precision highp float;
varying vec3 site;
uniform mat3 toView;
uniform vec3 sunDir, sunColor, horizon;
uniform float waveTime;
/*SKY*/
/*SEABED*/
// (amplitude m, wavelength m, heading rad, speed factor)
const vec4 W[5] = vec4[5](vec4(.06, 7., .3, 1.), vec4(.035, 3.1, -.5, 1.3),
  vec4(.02, 1.7, 1.1, 1.7), vec4(.011, .83, -1.2, 2.2), vec4(.006, .41, .7, 2.9));
// Each wave fades out with distance in proportion to its wavelength, before
// it shrinks below a pixel and aliases into glitter.
vec2 slope(vec2 p, float dist) {
  vec2 g = vec2(0.);
  for (int i = 0; i < 5; i++) {
    vec2 dir = vec2(cos(W[i].z), sin(W[i].z));
    float k = 6.2831853 / W[i].y;
    float fade = 1. - smoothstep(W[i].y * 6., W[i].y * 30., dist);
    g += fade * W[i].x * k * dir * cos(k * dot(dir, p) - W[i].w * k * waveTime * .3);
  }
  return g;
}
void main() {
  vec3 ray = normalize(site - cameraPosition);
  float dist = length(site - cameraPosition);
  vec2 g = slope(site.xz, dist);
  vec3 N = normalize(vec3(-g.x, 1., -g.y));
  vec3 R = reflect(ray, N);
  R.y = abs(R.y);
  vec3 sky = min(weatherReflection(toView * R), vec3(3.));
  float fresnel = .02 + .98 * pow(1. - clamp(-dot(ray, N), 0., 1.), 5.);
  float depth = seabedDepth(site.xz);
  vec3 deep = horizon * vec3(.05, .09, .11);
  vec3 sand = vec3(.36, .29, .18) * (.35 + .65 * max(sunDir.y, 0.)) + horizon * .05;
  vec3 body = mix(sand, deep, 1. - exp(-depth * 2.2));
  vec3 col = mix(body, sky, fresnel);
  float h = max(0., dot(R, sunDir));
  col += sunColor * (pow(h, 120.) * .6 + pow(h, 900.) * 5.);
  float swash = 1. - smoothstep(0., .05, depth);
  col = mix(col, vec3(.85, .88, .9) * (.4 + .6 * max(sunDir.y, 0.)), swash * .6);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The page. Every value it uses arrives in window.RECIPE.
const PAGE = `
import * as T from 'three';
import { createWeather, createWeatherSky, prepareSky, skyReflection } from 'allweatherjs';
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
const sun = new T.DirectionalLight();
const fill = new T.HemisphereLight();
scene.add(sun, sun.target, fill);
const weather = createWeather({ preset: R.preset, hour: R.hour, seed: R.seed,
  timeScale: 0, transition: 0, flashes: false });
const fields = await prepareSky({ worker: false });
const sky = await createWeatherSky({ renderer, scene, camera, fields, quality: 'high' });
// sky.reflection is spread by reference so the alternating sky textures follow.
const waterUniforms = { ...sky.reflection, toView: { value: new T.Matrix3() },
  sunDir: { value: new T.Vector3() }, sunColor: { value: new T.Color() },
  horizon: { value: new T.Color() }, waveTime: { value: R.waveTime } };
const water = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.ShaderMaterial({
  uniforms: waterUniforms, vertexShader: R.waterVert,
  fragmentShader: R.waterFrag.replace('/*SKY*/', skyReflection).replace('/*SEABED*/', R.seabed),
}));
water.rotation.x = -Math.PI / 2;
scene.add(water);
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
  waterUniforms.sunDir.value.set(s.sun.x, s.sun.y, s.sun.z);
  waterUniforms.sunColor.value.setRGB(s.tint.r, s.tint.g, s.tint.b, T.LinearSRGBColorSpace)
    .multiplyScalar(s.sunlight);
  waterUniforms.horizon.value.setRGB(s.horizon.r, s.horizon.g, s.horizon.b, T.LinearSRGBColorSpace);
}
function show(side) { models.forEach((m, i) => { m.parent?.remove(m); if (i === side) scene.add(m); }); }
function aim(view) {
  camera.fov = view.fov;
  camera.position.fromArray(view.eye);
  camera.lookAt(...view.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  waterUniforms.toView.value.setFromMatrix4(camera.matrixWorldInverse);
}
function draw(dt) {
  state = weather.update(dt, camera.getWorldPosition(eye));
  light(state);
  sky.update(state);
  renderer.render(scene, camera);
}
// A still: weather held (update(0)), sky history settled for this view.
window.capture = (side, view) => {
  show(side);
  aim(view);
  waterUniforms.waveTime.value = R.waveTime;
  sky.invalidateHistory();
  for (let i = 0; i < R.warmFrames; i++) draw(0);
  return canvas.toDataURL('image/png');
};
// A film frame: frame i is always i fixed steps after the settled start.
window.film = (side, pose, i, fps) => {
  show(side);
  aim(pose);
  if (i === 0) { sky.invalidateHistory(); for (let k = 0; k < R.warmFrames; k++) draw(0); }
  waterUniforms.waveTime.value = R.waveTime + i / fps;
  draw(i === 0 ? 0 : 1 / fps);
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
    video: { type: 'boolean', default: false }, ffmpeg: { type: 'string', default: 'ffmpeg' },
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
    waveTime: WAVE_TIME, width, height, water: spec.studio.floor.color,
    waterVert: WATER_VERT, waterFrag: WATER_FRAG, seabed: seabedGLSL,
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
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ channel: a.browser, headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const errors = [];
  async function open(page) {
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', q => { if (!q.url().startsWith(url)) errors.push('request ' + q.url()); });
    await page.goto(url);
    await page.waitForFunction(() => window.ready || null, null, { timeout: 60000 })
      .catch(() => { throw Error('Weather page failed: ' + errors.join('; ')); });
    const ready = await page.evaluate(() => window.ready);
    if (/swiftshader/i.test(ready.gpu)) console.warn('Rendering on SwiftShader, not the GPU');
    return ready;
  }
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const ready = await open(page);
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
    await page.close();

    let video;
    if (a.video) {
      // The planted revision along the adapter's flight. Hash every decoded
      // frame: the MP4 bytes can differ between encoder builds, the frames should not.
      const { fps } = spec.flight;
      const frames = flightFrames(THREE, spec.flight);
      const all = createHash('sha256');
      const host = async filmPage => {
        await open(filmPage);
        return { frame: async (pose, i) => {
          const data = await filmPage.evaluate(([p, n, f]) => window.film(1, p, n, f), [pose, i, fps]);
          all.update(Buffer.from(data.slice(22), 'base64'));
          return data;
        } };
      };
      const dest = join(out, 'flyby.mp4');
      await movie({ browser, ffmpeg: a.ffmpeg, out: dest, flight: spec.flight, frames, host });
      video = { file: 'flyby.mp4', revision: 'after', frames: frames.length, fps,
        framesSha256: all.digest('hex'), mp4Sha256: digest(readFileSync(dest)) };
    }
    if (errors.length) throw Error(errors.join('; '));
    const pkg = n => JSON.parse(packageJson(req, n));
    const receipt = {
      preset: a.preset, hour, seed, step: STEP, settleSteps: SETTLE_STEPS, warmFrames: WARM_FRAMES,
      waveTime: WAVE_TIME, size: [width, height], gpu: ready.gpu, sun: ready.sun,
      clouds: ready.clouds, fog: ready.fog,
      versions: { three: THREE.REVISION, allweatherjs: pkg('allweatherjs').version,
        weedsjs: pkg('weedsjs').version, chrome: browser.version() },
      sha256: hashes, video,
    };
    writeFileSync(join(out, 'weather.json'), JSON.stringify(receipt, null, 2) + '\n');
    console.log(out, ready.gpu);
  } finally {
    await browser.close();
    server.close();
  }
}

// A package's own package.json may sit outside its exports map: find it on disk.
function packageJson(req, name) {
  const file = req.resolve.paths(name).map(p => join(p, name, 'package.json')).find(existsSync);
  if (!file) throw Error('Cannot find ' + name);
  return readFileSync(file, 'utf8');
}

main().catch(e => { console.error('Jetty weather:', e.message); process.exitCode = 1; });

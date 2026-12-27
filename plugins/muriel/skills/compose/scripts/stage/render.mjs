// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { flightFrames } from '../blender/flight.mjs';
import { digest } from '../blender/measure.mjs';
import { movie } from '../blender/movie.mjs';
import { cueSheet, sampler, stillsFor } from './timeline.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const usage = 'node render.mjs SCENE.mjs --root DEPS --out NEW_DIR [--seed N] [--frame N ...] [--video] [--browser chrome] [--ffmpeg PATH]';

export async function renderStage(adapter, args) {
  if (!args.root || !args.out) throw Error(usage);
  const root = resolve(args.root), out = resolve(args.out), seed = Number(args.seed ?? 2885);
  if (!Number.isSafeInteger(seed)) throw Error('Supply an integer seed');
  if (existsSync(out)) throw Error('Select a fresh --out directory');
  const req = createRequire(join(root, 'package.json'));
  function need(name) {
    try { return req.resolve(name); }
    catch { throw Error('Missing ' + name + ' in --root. See examples/stage/README.md'); }
  }
  const THREE = await import(pathToFileURL(join(dirname(need('three')), 'three.module.js')));
  const { chromium } = req(need('playwright'));
  const esbuild = req(need('esbuild'));
  const spec = await (await import(adapter)).default({ root, THREE, seed, args });
  const { flight, client, data, title } = spec;
  const { width, height, fps } = flight;
  const frames = flightFrames(THREE, flight);
  const cues = cueSheet(frames.length, fps, spec.cues);
  const stills = stillsFor(frames.length, args.frame?.map((n,i) =>
    ({ id: 'frame-' + Number(n) + '-' + i, frame: Number(n) })) ?? spec.stills);
  const alias = { ...spec.alias, 'stage-scene': fileURLToPath(client) };
  const { outputFiles } = await esbuild.build({
    entryPoints: [join(here, 'player.mjs')], alias,
    nodePaths: [join(root, 'node_modules')], bundle: true, write: false,
    format: 'esm', target: 'es2022', minify: true, legalComments: 'inline',
  });
  const bundle = outputFiles[0].text;
  const recipe = JSON.stringify({ width, height, fps, seed, data, cues }).replaceAll('<', '\\u003c');
  const html = '<!doctype html><body><script>window.recipe=' + recipe
    + '</script>';
  // Playwright fulfils both URLs in memory. No server or remote assets.
  const url = 'http://127.0.0.1/';
  const browser = await chromium.launch({ channel: args.browser ?? 'chrome', headless: true,
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio',
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
  const errors = [];
  const check = () => { if (errors.length) throw Error(errors.join('; ')); };
  let ready;
  async function session(page) {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', route => {
      const path = route.request().url();
      if (path === url) return route.fulfill({ contentType: 'text/html', body: html });
      if (path === url + 'scene.js') return route.fulfill({ contentType: 'text/javascript', body: bundle });
      errors.push('Unexpected request ' + path);
      return route.abort();
    });
    async function reset() {
      await page.goto(url, { timeout: 60000 }).catch(e => { check(); throw e; });
      const state = await page.evaluate(async () => { await import('/scene.js'); return window.ready; });
      check();
      if (!state) throw Error('Stage failed to initialise');
      if (/swiftshader|llvmpipe|software|unknown/i.test(state.gpu)
          || (process.platform === 'darwin' && !/metal/i.test(state.gpu)))
        throw Error('Expected hardware WebGL, got ' + state.gpu);
      ready = state;
    }
    async function draw(sample, capture) {
      const png = await page.evaluate(input => window.draw(input), { sample, capture });
      check();
      return png;
    }
    const seek = sampler(frames, fps, reset, draw);
    return { seek, async view({ pose, variant }) {
      await reset();
      return draw({ pose, variant, index: 0, time: 0, dt: 0, still: true }, true);
    } };
  }
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const player = await session(page);
    const hashes = {}, sampled = new Map();
    mkdirSync(out);
    // Independent views start fresh. Keep the film sampler on its own history.
    for (const shot of [...stills.filter(s => s.pose), ...stills.filter(s => !s.pose)]) {
      const png = shot.pose ? await player.view(shot) : await player.seek(shot.frame);
      const bytes = Buffer.from(png.slice(22), 'base64');
      if (!png.startsWith('data:image/png;base64,') || bytes.readUInt32BE(16) !== width
          || bytes.readUInt32BE(20) !== height) throw Error('Invalid still: ' + shot.id);
      const name = shot.id + '.png', hash = digest(bytes);
      if (!shot.pose) {
        if (sampled.has(shot.frame) && sampled.get(shot.frame) !== hash)
          throw Error('Seek mismatch at frame ' + shot.frame);
        sampled.set(shot.frame, hash);
      }
      writeFileSync(join(out, name), bytes);
      hashes[name] = hash;
    }
    await page.close();
    let video;
    if (args.video) {
      const all = createHash('sha256'), dest = join(out, 'flyby.mp4');
      const host = async filmPage => {
        const film = await session(filmPage);
        return { frame: async (_, i) => {
          const png = await film.seek(i);
          const bytes = Buffer.from(png.slice(22), 'base64');
          if (sampled.has(i) && sampled.get(i) !== digest(bytes)) throw Error('Still differs from film at frame ' + i);
          all.update(bytes);
          return png;
        } };
      };
      await movie({ browser, ffmpeg: args.ffmpeg, out: dest, flight, frames, host });
      video = { file: 'flyby.mp4', frames: frames.length, fps,
        framesSha256: all.digest('hex'), mp4Sha256: digest(readFileSync(dest)) };
    }
    check();
    const receipt = { title, seed, flight, stills, cues, settings: spec.settings, size: [width, height], gpu: ready.gpu,
      versions: { ...spec.versions, three: THREE.REVISION, chrome: browser.version() },
      adapterSha256: digest(readFileSync(adapter)), bundleSha256: digest(bundle),
      info: ready.info, sha256: hashes, video };
    writeFileSync(join(out, 'stage.json'), JSON.stringify(receipt, null, 2) + '\n');
    console.log(out, ready.gpu);
    return receipt;
  } finally { await browser.close(); }
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    ...Object.fromEntries(['root','out','browser','ffmpeg','seed'].map(k => [k, { type: 'string' }])),
    frame: { type: 'string', multiple: true }, video: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) console.log(usage);
  else if (positionals.length !== 1) { console.error(usage); process.exitCode = 1; }
  else renderStage(pathToFileURL(resolve(positionals[0])), values)
    .catch(e => { console.error('Stage:', e.message); process.exitCode = 1; });
}

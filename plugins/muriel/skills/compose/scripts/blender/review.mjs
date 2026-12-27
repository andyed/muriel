// SPDX-License-Identifier: MIT
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { compare, digest, measure, register } from './measure.mjs';
import { flightFrames, validateCamera } from './flight.mjs';
import { alignment } from './alignment.mjs';
import { movie } from './movie.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const usage = 'node review.mjs trusted-adapter.mjs --root PROJECT --out NEW_FOLDER [--aerial IMAGE] [--frames DIR] [--video studio|host] [--browser chrome] [--ffmpeg PATH]';

function snapshot(THREE, root) {
  const model = root.clone();
  // toJSON serialises matrices, even for objects that have never been drawn.
  model.updateMatrixWorld(true);
  const converted = new Map();
  model.traverse(o => {
    o.userData = {};
    if (o.isGroup || o.type === 'Object3D') return;
    if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || o.morphTargetInfluences?.length
        || o.geometry.isInstancedBufferGeometry || o.layers.mask !== 1)
      throw Error('Use a group of static meshes on the default layer');
    for (const mat of [o.material].flat()) {
      if (mat.isShaderMaterial || Object.values(mat).some(v => v?.isTexture))
        throw Error('The studio accepts untextured built-in materials. Capture custom shaders in the host');
    }
    // Preserve edited vertices/attributes on parametric primitives, which
    // Three otherwise reconstructs from the original constructor arguments.
    const src = o.geometry;
    if (!converted.has(src)) {
      const geo = new THREE.BufferGeometry().copy(src);
      const { start, count } = src.drawRange;
      geo.userData = { range: [start, Math.min(count, src.index?.count ?? src.attributes.position.count)] };
      converted.set(src, geo);
    }
    o.geometry = converted.get(src);
  });
  return model;
}

// Read encoded pixel sizes without fetching, resampling or writing the inputs.
function dimensions(bytes, mime) {
  if (mime === 'png' && bytes.length >= 33 && bytes.toString('ascii', 12, 16) === 'IHDR')
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (mime === 'jpeg') {
    // Skip metadata and quantization tables to a start-of-frame segment.
    let i = 2;
    while (i + 4 <= bytes.length && bytes[i] === 0xff) {
      while (bytes[i] === 0xff) i++;
      const marker = bytes[i++];
      if (marker === 0xda || marker === 0xd9 || i + 2 > bytes.length) break;
      const length = bytes.readUInt16BE(i);
      if (length < 2 || i + length > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 8)
        return [bytes.readUInt16BE(i+5), bytes.readUInt16BE(i+3)];
      i += length;
    }
  }
  throw Error('Could not read image dimensions');
}

function raster(file, expected) {
  const bytes = readFileSync(file);
  const mime = bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'png'
    : bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpeg' : null;
  if (!mime) throw Error('Use local PNG or JPEG inputs');
  const size = dimensions(bytes, mime);
  if (size.includes(0) || (expected && size.some((n,i) => n !== expected[i])))
    throw Error('Image dimensions differ from the calibration or matching frame for ' + file);
  return { size, src: 'data:image/' + mime + ';base64,' + bytes.toString('base64'), hash: digest(bytes) };
}

function dependency(req, name) {
  try { return req.resolve(name); }
  catch { throw Error('Missing optional ' + name + ' in --root. Prepare the review project dependencies first'); }
}

async function main() {
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      ...Object.fromEntries(['root', 'out', 'aerial', 'frames', 'video', 'browser', 'ffmpeg']
        .map(key => [key, { type: 'string' }])),
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (args.help) return console.log(usage);
  if (positionals.length !== 1 || !args.root || !args.out ||
      ![undefined, 'studio', 'host'].includes(args.video)) throw Error(usage);
  const root = resolve(args.root), out = resolve(args.out);
  if (existsSync(out)) throw Error('Select a fresh --out directory to keep prior reviews intact');
  const req = createRequire(join(root, 'package.json'));
  const entry = dependency(req, 'three');
  const THREE = await import(pathToFileURL(join(dirname(entry), 'three.module.js')).href);
  const esbuild = req(dependency(req, 'esbuild'));
  const adapter = resolve(positionals[0]);
  const spec = await (await import(pathToFileURL(adapter).href)).default({ root, THREE, esbuild });
  const { title, views, flight, map, before, after, studio = {} } = spec;
  if (!title || !views?.length) throw Error('Name the review and supply camera views');
  for (const view of views) {
    validateCamera(view);
    if (!view.name || !view.id || !/^[a-z0-9-]+$/.test(view.id)) throw Error('Each view needs a name and a safe id');
  }
  if (new Set(views.map(v => v.id)).size !== views.length) throw Error('Duplicate view ID');
  const frames = flightFrames(THREE, flight);
  const revisions = [before, after].map(({ label, model, files }) => ({ label, ...measure(model, files) }));
  const report = {
    title, adapterSha256: digest(readFileSync(adapter)), three: THREE.REVISION,
    revisions, delta: compare(...revisions), views, studio, flight, frameCount: frames.length,
    scope: 'Visible static meshes, uncropped colour pass. Gzip level 9 per named input. No frame-time estimate.',
  };
  const models = [before, after].map(r => snapshot(THREE, r.model));
  if (spec.alignment !== undefined) {
    if (revisions.some(r => typeof r.label !== 'string' || !r.label.trim()))
      throw Error('Label both revisions for alignment');
    report.alignment = alignment(THREE, models, spec.alignment);
  }
  const payload = { report, frames, models: models.map(model => model.toJSON()) };
  if (args.aerial && !map) throw Error('This adapter does not provide map coordinates');
  if (map) {
    report.map = register(map);
    if (args.aerial) {
      const image = raster(args.aerial, map.size);
      if (map.expectedHash && map.expectedHash !== image.hash)
        throw Error('Aerial differs from the calibrated raster. Recheck its extent and controls');
      report.map.imageSha256 = image.hash;
      payload.image = image.src;
    }
  }
  if (args.frames) {
    report.captureSha256 = {};
    payload.shots = views.map(({ id }) => {
      let size;
      return ['before', 'after'].map(side => {
        const stem = join(args.frames, side + '-' + id);
        const image = raster(existsSync(stem + '.png') ? stem + '.png' : stem + '.jpg', size);
        size = image.size;
        report.captureSha256[side + '-' + id] = image.hash;
        return image.src;
      });
    });
  }
  if (args.video === 'host' && !spec.host) throw Error('Adapter has no host renderer');
  const { outputFiles } = esbuild.buildSync({
    stdin: { contents: readFileSync(join(here, 'viewer.mjs'), 'utf8'), resolveDir: root },
    bundle: true, write: false, minify: true, target: 'es2022', legalComments: 'inline',
  });
  const license = readFileSync(join(dirname(entry), '..', 'LICENSE'), 'utf8');
  const template = readFileSync(join(here, 'viewer.html'), 'utf8');
  const html = template.replace('/* DATA */', () => JSON.stringify(payload).replaceAll('<', '\\u003c'))
    .replace('/* BUNDLE */', () => outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
    .replace('/* THREE LICENSE */', () => license.replaceAll('<', '&lt;'));
  mkdirSync(out);
  const file = join(out, 'review.html');
  writeFileSync(file, html);
  const save = () => writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  save();
  if (report.alignment && !report.alignment.pass) {
    const { checks, tolerance, unit } = report.alignment;
    const failed = checks.filter(c => !c.pass).map(c => c.name + ' ' + c.gap + ' ' + unit);
    throw Error(`Alignment exceeds ${tolerance} ${unit}: ${failed.join(', ')}. Inspect ${file}`);
  }
  if (args.video) {
    const { chromium } = req(dependency(req, 'playwright'));
    const browser = await chromium.launch({ channel: args.browser, headless: true,
      args: ['--disable-background-networking', '--mute-audio'] });
    try {
      const dest = join(out, 'flyby.mp4');
      await movie({ browser, ffmpeg: args.ffmpeg, html: file, out: dest, flight, frames,
        host: args.video === 'host' ? spec.host : null });
      report.video = { renderer: args.video, sha256: digest(readFileSync(dest)) };
      save();
    } finally { await browser.close(); }
  }
  console.log(file, report.delta);
}

main().catch(e => { console.error('Blender review:', e.message); process.exitCode = 1; });

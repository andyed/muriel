// SPDX-License-Identifier: MIT
// Preserve the original review CLI, filenames and weather receipt.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { renderStage } from '../../scripts/stage/render.mjs';
import { shoreStage } from '../stage/shore.mjs';

export default async function jetty({ args, ...context }) {
  const hour = Number(args.hour ?? 17.5);
  if (!Number.isFinite(hour)) throw Error('Supply a numeric hour');
  // Keep the original fixed planting across weather seeds.
  const spec = await shoreStage({ ...context, seed: 2885 }, args.preset ?? 'fair', hour, false);
  const req = createRequire(join(context.root, 'package.json'));
  const version = name => {
    const file = req.resolve.paths(name).map(p => join(p, name, 'package.json')).find(existsSync);
    return JSON.parse(readFileSync(file, 'utf8')).version;
  };
  const { step, settleSteps, warmFrames, waveTime, preset } = spec.data;
  spec.settings = { step, settleSteps, warmFrames, waveTime, preset, hour };
  spec.versions = { weedsjs: version('weedsjs'), allweatherjs: spec.alias.allweatherjs ? '0.3.0' : version('allweatherjs') };
  return spec;
}

async function main() {
  const { values } = parseArgs({ options: {
    ...Object.fromEntries(['root','out','preset','hour','seed','ffmpeg','browser'].map(k => [k, { type: 'string' }])),
    video: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log('node jetty-weather.mjs --root DEPS --out NEW_DIR [--preset fair] [--hour 17.5] [--seed 2885] [--video] [--browser chrome] [--ffmpeg PATH]');
  const { settings, info, video, ...rest } = await renderStage(new URL(import.meta.url), values);
  const receipt = { ...rest, ...settings, ...info, video: video && { ...video, revision: 'after' } };
  writeFileSync(join(values.out, 'weather.json'), JSON.stringify(receipt, null, 2) + '\n');
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url)
  main().catch(e => { console.error('Jetty weather:', e.message); process.exitCode = 1; });

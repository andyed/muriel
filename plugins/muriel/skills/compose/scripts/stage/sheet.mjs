// SPDX-License-Identifier: MIT
// Inspect actual encoded frames, including both sides of every cue boundary.
import { execFileSync } from 'node:child_process';
import { createReadStream, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cueSheet } from './timeline.mjs';

const folder = process.argv[2];
if (!folder) throw Error('node sheet.mjs STAGE_OUTPUT');
const { video, cues, sha256 } = JSON.parse(readFileSync(join(folder, 'stage.json')));
if (!video) throw Error('Render with --video first');
const input = join(folder, video.mp4Sha256 ? 'flyby.mp4' : 'review.mp4');
const hash = createHash('sha256');
for await (const chunk of createReadStream(input)) hash.update(chunk);
if (hash.digest('hex') !== (video.mp4Sha256 ?? sha256.output))
  throw Error('MP4 no longer matches stage.json');

const frames = new Set();
for (const { id, frame, end, events = [] } of cueSheet(video.frames, video.fps, cues)) {
  const samples = new Set([frame, Math.floor((frame+end)/2), end-1]);
  for (const e of events) {
    if (!Number.isSafeInteger(e.frame) || e.frame < frame || e.frame >= end)
      throw Error('Event outside cue ' + id);
    samples.add(e.frame);
  }
  const sorted = [...samples].sort((a,b) => a-b);
  console.log(id, sorted.join(', '));
  sorted.forEach(n => frames.add(n));
}
const select = [...frames].map(n => 'eq(n,' + n + ')').join('+');
const grid = Math.min(3, frames.size) + 'x' + Math.ceil(frames.size/3);
execFileSync('ffmpeg', ['-v','error','-n','-i',input,'-vf',
  "select='" + select + "',scale=400:-2,tile=" + grid,'-frames:v','1','-q:v','2',join(folder,'cues.jpg')]);

// SPDX-License-Identifier: MIT
// Read a completed ENS reel. Never execute the cue source embedded in a receipt.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cueSheet } from '../../scripts/stage/timeline.mjs';

export function direct(reel, plan) {
  const { video: { fps, frames }, segments, marks, audio, frameHashes } = reel;
  if (fps !== 30 || audio?.out?.rate !== 48000 || audio.out.channels !== 2 ||
      !Array.isArray(frameHashes) || frameHashes.length !== frames ||
      frameHashes.some(hash => typeof hash !== 'string' || !hash) || reel.pageErrors?.length)
    throw Error('Expected an ENS capture with no page errors, frame hashes, 30 fps and stereo 48 kHz output');
  if (!Array.isArray(plan) || segments.length !== plan.length)
    throw Error('Expect one direction per recorded segment');
  const samples = 48000 / fps;
  const cues = plan.map(({ id, beat, phase, camera, target, sound, requireMark }, i) => {
    const s = segments[i];
    if (typeof id !== 'string' || !/^[A-Za-z0-9 -]+$/.test(id) || beat !== s.beat || phase !== s.phase || !s.shot)
      throw Error('Unexpected beat, phase or shot at segment ' + i);
    const frame = Math.round(s.reelIn * fps), end = Math.round(s.reelOut * fps);
    const n = s.frameOut - s.frameIn + 1;
    // The reel rounds video times to milliseconds and audio times to 100 µs.
    if (s.speed !== 1 || n !== end-frame || end > frames ||
        Math.abs(s.reelIn - frame/fps) > .00051 || Math.abs(s.reelOut - end/fps) > .00051 ||
        (i ? segments[i-1].frameOut + 1 !== s.frameIn || segments[i-1].reelOut !== s.reelIn : frame !== 0) ||
        (i === plan.length-1 && end !== frames) || !Number.isSafeInteger(s.frameIn) || s.frameIn < 0 ||
        !Number.isSafeInteger(s.frameOut) || n <= 0 || !Number.isFinite(s.reelIn) || !Number.isFinite(s.reelOut))
      throw Error('Need a continuous real-time edit at ' + beat);
    if (s.audio?.tempo !== 1 || !Number.isFinite(s.audio.in) || !Number.isFinite(s.audio.out) ||
        Math.abs(s.audio.in - s.frameIn/fps) > .000051 ||
        Math.abs(s.audio.out - (s.frameOut+1)/fps) > .000051 ||
        (i && Math.abs(segments[i-1].audio.out - s.audio.in) > .00011))
      throw Error('Missing or discontinuous audio at ' + beat);
    const events = marks.filter(m => m.beat === beat && Number.isInteger(m.frame) &&
      m.frame >= s.frameIn && m.frame <= s.frameOut).map(m => {
        const at = frame + m.frame - s.frameIn;
        return { name: m.name, frame: at, sample: at * samples, sourceFrame: m.frame };
      });
    if (requireMark && !events.some(e => e.name === requireMark))
      throw Error('Missing event ' + requireMark + ' in ' + beat);
    return { id, beat, phase, directorLabel: s.shot, cameraIntent: camera, target, sound, frame, sample: frame*samples,
      sourceFrame: s.frameIn, events, frameHash: frameHashes[frame] };
  });
  return cueSheet(frames, fps, cues);
}

async function hash(file) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}

function verify(file, { frames, fps, width, height }, cues) {
  const { streams, chapters } = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_chapters','-show_streams','-of','json',file]));
  if (cues && (chapters.length !== cues.length || chapters.some((ch,i) =>
    ch.tags?.title !== cues[i].id || Math.abs(+ch.start_time*fps - cues[i].frame) > .04 ||
    Math.abs(+ch.end_time*fps - cues[i].end) > .04))) throw Error('Chapter times differ from the cue sheet');
  const v = streams.find(s => s.codec_type === 'video'), a = streams.find(s => s.codec_type === 'audio');
  if (v?.width !== width || v.height !== height || +v.nb_frames !== frames || v.avg_frame_rate !== fps + '/1'
      || +a?.sample_rate !== 48000 || a.channels !== 2 ||
      ![a,v].every(s => +s.start_time === 0 && Math.abs(+s.duration - frames/fps) < .001))
    throw Error('Media differs from reel timing, dimensions or audio format');
}

async function main([source, direction, folder]) {
  if (!folder) throw Error('node ens-reel.mjs REEL.json PLAN.json NEW_FOLDER');
  const reel = JSON.parse(readFileSync(source));
  const cues = direct(reel, JSON.parse(readFileSync(direction)));
  if (basename(reel.file) !== reel.file || !reel.file.endsWith('.mp4')) throw Error('Expected sibling MP4');
  const input = resolve(dirname(source), reel.file);
  verify(input, reel.video);
  const out = resolve(folder);
  mkdirSync(out);
  const file = join(out, 'review.mp4');
  const metadata = [';FFMETADATA1', ...cues.map(c =>
    `[CHAPTER]\nTIMEBASE=1/30\nSTART=${c.frame}\nEND=${c.end}\ntitle=${c.id}`)].join('\n');
  execFileSync('ffmpeg', ['-v','error','-n','-i',input,'-f','ffmetadata','-i','pipe:0',
    '-map','0:v:0','-map','0:a:0','-map_chapters','1','-c','copy','-movflags','+faststart',file],
    { input: metadata });
  verify(file, reel.video, cues);
  const streams = path => execFileSync('ffmpeg', ['-v','error','-i',path,'-map','0:v:0','-map','0:a:0',
    '-c','copy','-f','streamhash','-hash','sha256','-'], { encoding: 'utf8' });
  const streamHashes = streams(input);
  if (streams(file) !== streamHashes) throw Error('Audio or video packets changed');
  const receipt = { commit: reel.commit, dirty: reel.dirty, buildHash: reel.buildHash,
    streamHashes, cueHash: reel.cue.sha1, query: reel.cue.meta.query, seed: reel.cue.meta.seed, video: reel.video, audio: reel.audio.out, cues,
    sha256: { plan: await hash(direction), sidecar: await hash(source), input: await hash(input), output: await hash(file) } };
  writeFileSync(join(out, 'stage.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(file);
}
if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url)
  main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });

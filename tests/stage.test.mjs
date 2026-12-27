import test from 'node:test';
import assert from 'node:assert/strict';
import { cueSheet, sampler, stillsFor } from '../plugins/muriel/skills/compose/scripts/stage/timeline.mjs';
import { direct } from '../plugins/muriel/skills/compose/examples/stage/ens-reel.mjs';

test('sparse seeks replay history, repeat the last capture and rebuild on rewind', async () => {
  let history;
  const resets = [], captures = [];
  const seek = sampler(['a','b','c','d'], 24, () => {
    history = [];
    resets.push(history);
  }, ({ pose, index, time, dt }, capture) => {
    assert.equal(time, index / 24);
    assert.equal(dt, index === 0 ? 0 : 1/24);
    history.push(pose);
    if (capture) {
      captures.push(index);
      return history.join('');
    }
  });
  assert.equal(await seek(2), 'abc');
  assert.equal(await seek(2), 'abc');
  assert.equal(await seek(3), 'abcd');
  assert.equal(await seek(0), 'a');
  assert.equal(await seek(2), 'abc');
  assert.deepEqual(resets, [['a','b','c','d'], ['a','b','c']]);
  assert.deepEqual(captures, [2,3,0,2]);
  for (const i of [-1, .5, 4]) await assert.rejects(seek(i), /outside/);
});

test('independent views are distinct from frame stills and cannot overwrite them', () => {
  const pose = { eye: [0,1,3], target: [0,1,0], fov: 48 };
  const frame = { id: 'strike', frame: 48 };
  const view = { id: 'before', pose, variant: 0 };
  assert.deepEqual(stillsFor(96, [view, frame]), [view, frame]);
  for (const bad of [[], [frame, frame], [{ ...frame, pose }], [{ ...frame, frame: 96 }],
    [{ ...view, id: '../outside' }], [{ ...view, pose: { ...pose, fov: 0 } }]])
    assert.throws(() => stillsFor(96, bad));
});

test('cue ranges cover exactly the film, with explicit start and exclusive end', () => {
  const a = { id: 'hold', frame: 0 }, b = { id: 'strike', frame: 48, target: 'sea' };
  assert.deepEqual(cueSheet(96, 24, [a,b]), [
    { ...a, seconds: 0, end: 48 }, { ...b, seconds: 2, end: 96 },
  ]);
  for (const bad of [[], [b], [a,b,a], [a,{...b, id:a.id}], [a,{...b, frame:96}],
    [a,{...b, frame:.5}], [a,{...b, frame:0}]]) assert.throws(() => cueSheet(96, 24, bad));
});

const plan = [
  { id: 'Tow', beat: 'tow', phase: 'tow', requireMark: 'release' },
  { id: 'Drop', beat: 'drop', phase: 'riding', camera: 'SWELL' },
];
function fixture() {
  return {
    video: { fps: 30, frames: 6 }, audio: { out: { rate: 48000, channels: 2 } },
    frameHashes: ['a','b','c','d','e','f'],
    marks: [{ beat: 'tow', name: 'release', frame: 402 }],
    segments: plan.map(({ beat, phase }, i) => ({
      beat, phase, shot: 'CHASE', frameIn: 400 + 3*i, frameOut: 402 + 3*i,
      speed: 1, reelIn: i/10, reelOut: (i+1)/10,
      audio: { in: 400/30+i/10, out: 400/30+(i+1)/10, tempo: 1 },
    })),
  };
}

test('ENS source frameOut is inclusive and its last event leads the following cue by one frame', () => {
  const [tow, drop] = direct(fixture(), plan);
  assert.deepEqual(tow.events, [{ name: 'release', sourceFrame: 402, frame: 2, sample: 3200 }]);
  assert.equal(drop.frame, 3);
  assert.equal(drop.frameHash, 'd');
  assert.equal(drop.sample, 4800);
  assert.equal(drop.directorLabel, 'CHASE');
  assert.equal(drop.cameraIntent, 'SWELL');
});

test('reject incomplete, retimed, mismatched and discontinuous reel evidence', () => {
  for (const alter of [
    r => r.marks[0].frame++, r => r.frameHashes.pop(), r => r.frameHashes[1] = null,
    r => r.audio.out.rate = 44100, r => r.segments[0].speed = .5,
    r => r.segments[1].frameIn++, r => r.segments[0].phase = 'riding',
    r => r.segments[1].audio = { in: 11, out: 11.1, tempo: 1 },
    r => r.segments.forEach(s => { s.audio.in += .01; s.audio.out += .01; }),
    r => r.segments[1].reelOut += .01,
    r => r.segments[0].audio.tempo = 2, r => r.pageErrors = ['renderer'],
  ]) {
    const reel = fixture();
    alter(reel);
    assert.throws(() => direct(reel, plan), String(alter));
  }
});

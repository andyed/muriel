// SPDX-License-Identifier: MIT
import { validateCamera } from '../blender/flight.mjs';

export function stillsFor(count, stills = [{ id: 'opening', frame: 0 }]) {
  if (!Array.isArray(stills) || !stills.length) throw Error('Supply at least one still');
  const ids = new Set();
  for (const { id, frame, pose } of stills) {
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || ids.has(id))
      throw Error('Still IDs must be unique lowercase slugs');
    ids.add(id);
    if (pose !== undefined) {
      if (frame !== undefined) throw Error('Choose a pose or a film frame');
      validateCamera(pose);
    } else if (!Number.isInteger(frame) || frame < 0 || frame >= count) {
      throw Error('Still frame outside flight: ' + frame);
    }
  }
  return stills;
}

// History belongs to a single run. Recreate on rewind and draw through
// skipped frames, including offscreen passes such as cloud reprojection.
export function sampler(frames, fps, reset, draw) {
  let current = -1, last;
  return async index => {
    if (!Number.isInteger(index) || index < 0 || index >= frames.length)
      throw Error('Frame outside flight: ' + index);
    if (index < current) current = -1;
    if (current < 0) await reset();
    while (current < index) {
      const i = current + 1;
      last = await draw({ pose: frames[i], index: i, time: i / fps, dt: i ? 1 / fps : 0 }, i === index);
      current = i;
    }
    return last;
  };
}

// A cue starts on an output frame and lasts up to the next cue.
// The same boundaries can label an existing host edit without retiming it.
export function cueSheet(count, fps, cues = [{ id: 'take', frame: 0 }]) {
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(fps) || fps < 1 ||
      !Array.isArray(cues) || cues[0]?.frame !== 0) throw Error('Cues must start on frame zero');
  const ids = new Set();
  return cues.map(({ id, frame, ...intent }, i) => {
    const end = i + 1 === cues.length ? count : cues[i+1].frame;
    if (typeof id !== 'string' || !id.trim() || ids.has(id) ||
        !Number.isSafeInteger(frame) || frame >= end || frame >= count)
      throw Error('Expected unique cue IDs and increasing frames inside the film');
    ids.add(id);
    return { ...intent, id, frame, end, seconds: frame / fps };
  });
}

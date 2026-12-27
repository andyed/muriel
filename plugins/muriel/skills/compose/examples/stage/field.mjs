// SPDX-License-Identifier: MIT
export default function field() {
  return {
    title: 'The last light · field',
    client: new URL('./field-scene.mjs', import.meta.url),
    flight: { width: 960, height: 540, fps: 24, seconds: 4, keys: [
      { eye: [-.62, .98, 6], target: [.2, 1, 0], fov: 49 },
      { eye: [.1, 1.42, 3.6], target: [-.15, 1, -3], fov: 46 },
      { eye: [.55, 2.8, .7], target: [-.6, 1.95, -8], fov: 44 },
    ] },
    cues: [
      { id: 'margin', frame: 0, target: 'Skim the flowers' },
      { id: 'rise', frame: 48, target: 'Reveal the line of cypresses' },
    ],
    stills: [{ id: 'golden-hour', frame: 50 }],
  };
}

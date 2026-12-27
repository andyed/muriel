// SPDX-License-Identifier: MIT
import { shoreStage } from './shore.mjs';

export default async function storm(context) {
  const spec = await shoreStage(context, 'storm', 17, true);
  const frame = 48;
  spec.settings = { preset: spec.data.preset, hour: spec.data.hour };
  spec.cues = [
    { id: 'approach', frame: 0, target: 'Lamps through rain' },
    { id: 'strike', frame, target: 'Fork above the open water' },
    { id: 'afterglow', frame: 60, target: 'Hold the horizon beyond the posts' },
  ];
  spec.flight.keys = [
    { eye: [-2.6, 3.9, 11], target: [0, 2.55, 0], fov: 49 },
    { eye: [-.18, 3.55, 7.3], target: [0, 3.4, -2], fov: 48 },
    { eye: [.15, 3.4, 1.9], target: [.65, 3.65, -6], fov: 47 },
  ];
  spec.stills = [{ id: 'strike', frame }];
  return spec;
}

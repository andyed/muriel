// SPDX-License-Identifier: MIT
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import shore, { seabedGLSL } from '../blender/jetty-shore.mjs';

export async function shoreStage({ root, THREE, seed }, preset, hour, storm) {
  const spec = await shore({ root, THREE, seed });
  const weather = fileURLToPath(new URL('../../../../../../muriel/weather/index.mjs', import.meta.url));
  return {
    alias: existsSync(weather) ? { allweatherjs: weather } : {},
    title: 'Jetty · ' + preset, client: new URL('./shore-scene.mjs', import.meta.url),
    data: {
      preset, hour, storm, step: 1/30, settleSteps: 90, warmFrames: 8, waveTime: 12,
      water: spec.studio.floor.color, seabed: seabedGLSL,
      models: [spec.before.model, spec.after.model].map(model => {
        model.updateMatrixWorld(true);
        return model.toJSON();
      }),
    },
    flight: spec.flight,
    stills: spec.views.flatMap(pose => ['before','after'].map((side, variant) =>
      ({ id: side + '-' + pose.id, pose, variant }))),
  };
}

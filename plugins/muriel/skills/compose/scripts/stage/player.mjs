// SPDX-License-Identifier: MIT
import * as THREE from 'three';
import build from 'stage-scene';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const { width, height, fps, seed, data, cues } = window.recipe;
renderer.setSize(width, height);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, width / height, .1, 20000);
const { update, info } = await build({ THREE, renderer, scene, camera, width, height, fps, seed, data, cues });
if (typeof update !== 'function') throw Error('Scene must return an update function');
const gl = renderer.getContext();
const debug = gl.getExtension('WEBGL_debug_renderer_info');
window.ready = { gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown', info };

window.draw = async ({ sample, capture }) => {
  const { eye, target, fov } = sample.pose;
  camera.fov = fov;
  camera.position.fromArray(eye);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const cue = sample.still ? null : cues.find(c => sample.index < c.end);
  await update({ ...sample, cue, cueTime: cue ? (sample.index - cue.frame)/fps : 0 });
  renderer.render(scene, camera);
  if (gl.isContextLost()) throw Error('WebGL context lost');
  if (capture) return renderer.domElement.toDataURL('image/png');
};

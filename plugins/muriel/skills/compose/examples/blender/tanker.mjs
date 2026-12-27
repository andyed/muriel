// SPDX-License-Identifier: MIT
// Use trusted local IceMelt exports and the game's own Three.js reconstruction.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function tanker({ root }) {
  const req = createRequire(join(root, 'package.json'));
  const { GLTFLoader } = await import(pathToFileURL(req.resolve('three/addons/loaders/GLTFLoader.js')));
  const glb = readFileSync(join(root, 'out/tanker/derelict-tanker.glb'));
  const { scene } = await new GLTFLoader().parseAsync(
    glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  const src = join(root, 'src/model');
  const json = readFileSync(join(src, 'derelict-tanker-mesh.json'));
  const { derelictTanker } = await import(pathToFileURL(join(src, 'derelict-tanker.js')));
  const views = [
    { id: 'stern', name: 'Stern', eye: [-105,25,-81], target: [-10,5,0], fov: 24 },
    { id: 'beam', name: 'Beam', eye: [0,14,-144], target: [0,5,0], fov: 27 },
    { id: 'bow', name: 'Bow', eye: [96,28,-84], target: [9,4,0], fov: 24 },
  ];
  return {
    title: 'Tanker handoff',
    before: { label: 'Blender GLB', model: scene, files: { 'derelict-tanker.glb': glb } },
    after: { label: 'Game mesh', model: derelictTanker(), files: { 'derelict-tanker-mesh.json': json } },
    alignment: {
      unit: 'm', tolerance: 0.0001, anchors: ['tanker-tow'],
      bounds: scene.children.filter(c => c.isMesh).map(c => c.name),
    },
    views, flight: { keys: views, width: 960, height: 540, fps: 24, seconds: 4 },
  };
}

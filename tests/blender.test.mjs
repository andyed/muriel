// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { measure, compare, register } from '../plugins/muriel/skills/compose/scripts/blender/measure.mjs';
import { validateCamera, flightFrames } from '../plugins/muriel/skills/compose/scripts/blender/flight.mjs';

const root = (...objects) => ({ isObject3D: true, traverseVisible: fn => objects.forEach(fn) });
const mesh = (material = { visible: true }) => ({
  isMesh: true, material, geometry: {
    attributes: { position: { count: 12 } }, drawRange: { start: 0, count: Infinity },
  },
});
const files = { input: Buffer.from('abc') };

test('separate instances, triangle submissions, material groups and byte costs', () => {
  const before = measure(root(mesh(), mesh(), mesh({ visible: false })), files);
  assert.equal(before.draws, 2);
  assert.equal(before.triangles, 8);
  assert.equal(before.files[0].sha256, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const rows = { ...mesh([{ visible: true }, { visible: true }, { visible: false }]),
    isInstancedMesh: true, count: 5 };
  rows.geometry.index = { count: 30 };
  rows.geometry.groups = [0,1,2].map(i => ({ materialIndex: i, start: 12*i, count: 12 }));
  rows.geometry.drawRange = { start: 12, count: 18 };
  const facade = Buffer.from('abc'.repeat(100));
  const after = measure(root(rows), { ...files, facade });
  assert.deepEqual(compare(before, after), {
    draws: -1, triangles: 12, rawBytes: 300, gzipBytes: gzipSync(facade, { level: 9 }).length,
  });
});

test('transparent double-sided geometry and zero instances', () => {
  const frontBack = mesh({ visible: true, transparent: true, side: 2 });
  const empty = { ...mesh(), isInstancedMesh: true, count: 0 };
  assert.equal(measure(root(frontBack, empty), files).triangles, 8);
  frontBack.material.forceSinglePass = true;
  assert.equal(measure(root(frontBack), files).draws, 1);
  assert.throws(() => measure(root(empty), files), /No visible/);
  assert.throws(() => measure(root({ ...empty, count: -1 }), files), /instance count/);
  assert.throws(() => measure(root(mesh()), { input: 'abc' }), /Expected bytes/);
  assert.throws(() => measure(root(mesh({ visible: true, wireframe: true })), files), /solid/);
});

const map = {
  credit: 'Synthetic north-up rectangle', extent: [-10,-5,10,5], size: [200,100],
  outline: [[-10,5],[10,5],[10,-5],[-10,-5]],
  checks: [
    { name: 'Near', model: [-5,0], observed: [47,54] },
    { name: 'Far', model: [5,4], observed: [150,10] },
  ],
};

test('registration projects the outline and measures independent pixel offsets without fitting', () => {
  const { outline, checks, rmsPx } = register(map);
  assert.deepEqual(outline, [[0,0],[200,0],[200,100],[0,100]]);
  assert.deepEqual(checks.map(c => [c.dx, c.dy, c.errorPx]), [[3,-4,5],[0,0,0]]);
  assert.equal(rmsPx, Math.sqrt(25/2));
});

test('refuse missing calibration, flipped extents and out-of-crop observations or models', () => {
  for (const input of [
    { size: [0,1] }, { credit: '' }, { checks: [] }, { extent: [10,-5,-10,5] },
    { outline: [[11,0],[0,1],[1,1]] }, { checks: [{ model: [0,0], observed: [30,-1] }] },
    { checks: [{ model: [0,NaN], observed: [30,30] }] },
  ]) assert.throws(() => register({ ...map, ...input }));
});

const start = { eye: [4,2,1], target: [0,1,0], fov: 40 };
const end = { eye: [2,1,3], target: [1,2,1], fov: 60 };
const recipe = { keys: [start,end], fps: 25, seconds: 2, width: 960, height: 540 };

test('flight rejects invalid poses, degenerate views, timing and encoder dimensions', () => {
  for (const override of [{ eye: [0,9,0] }, { target: [0,NaN,1] }, { fov: 0 }, { fov: 180 }])
    assert.throws(() => validateCamera({ ...start, ...override }), /Y-up/);
  for (const override of [{ keys: [start] }, { fps: 0 }, { seconds: -1 }, { height: 541 }])
    assert.throws(() => flightFrames({}, { ...recipe, ...override }), /Flight needs/);
});

test('studio and host share deterministic fixed-time samples including both endpoints', () => {
  // Stub only the vector and curve interface. The browser exercise uses real Three.js.
  const lerp = (a,b,t) => a + (b-a)*t;
  const stub = {
    MathUtils: { lerp },
    Vector3: class { constructor(...xyz) { this.xyz = xyz; } },
    CatmullRomCurve3: class {
      constructor([a,b]) { this.a = a.xyz; this.b = b.xyz; }
      getPoint(u) { return { toArray: () => this.a.map((a,i) => lerp(a, this.b[i], u)) }; }
    },
  };
  const frames = flightFrames(stub, recipe);
  assert.equal(frames.length, 50);
  assert.deepEqual(frames, flightFrames(stub, recipe));
  assert.deepEqual(frames[0], start);
  assert.deepEqual(frames.at(-1), end);
  assert.ok(frames[25].fov > 50 && frames[25].fov < 51);
});

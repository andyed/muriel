// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alignment } from '../plugins/muriel/skills/compose/scripts/blender/alignment.mjs';

// Minimal Three interface. The optional browser exercise uses real snapshots.
class Vector3 {
  setFromMatrixPosition(m) { this.xyz = m; return this; }
  fromBufferAttribute(p, i) { this.xyz = p.vertices[i]; return this; }
  applyMatrix4(m) { this.xyz = this.xyz.map((n,i) => n + m[i]); return this; }
  toArray() { return this.xyz; }
}
class Box3 {
  min = new Vector3().setFromMatrixPosition([Infinity,Infinity,Infinity]);
  max = new Vector3().setFromMatrixPosition([-Infinity,-Infinity,-Infinity]);
  expandByPoint(p) {
    p.xyz.forEach((v,i) => {
      this.min.xyz[i] = Math.min(v, this.min.xyz[i]);
      this.max.xyz[i] = Math.max(v, this.max.xyz[i]);
    });
  }
}
const T = { Vector3, Box3 };
const root = (...nodes) => ({ traverseVisible: fn => nodes.forEach(fn) });
const anchor = (...matrixWorld) => ({ name: 'tow', matrixWorld });
const mesh = (vertices, matrixWorld = [0,0,0]) => ({
  name: 'hull', isMesh: true, matrixWorld,
  geometry: { attributes: { position: { vertices, count: vertices.length, itemSize: 3 } } },
});
const ref = root(anchor(2,3,4), mesh([[0,0,0], [4,2,1]], [1,0,0]));
const recipe = { unit: 'm', tolerance: 0, anchors: ['tow'], bounds: ['hull'] };

test('world bounds survive vertex splits, order changes and baked transforms', () => {
  const other = root(anchor(2,3,4), mesh([[5,2,1], [1,0,0], [1,0,0]]));
  const result = alignment(T, [ref,other], recipe);
  assert.ok(result.pass);
  assert.deepEqual(result.checks[1].before, { min: [1,0,0], max: [5,2,1] });
});

test('inclusive Euclidean tolerance and worse corner, even when only the minimum changes', () => {
  const other = root(anchor(5,7,4), mesh([[1,-6,0], [5,2,1]]));
  const result = alignment(T, [ref,other], { ...recipe, tolerance: 5 });
  assert.deepEqual(result.checks.map(c => [c.gap,c.pass]), [[5,true],[6,false]]);
  assert.equal(result.pass, false);
});

test('reject invalid recipes, ambiguous names, invalid bounds and nonfinite transforms', () => {
  for (const override of [{ anchor:['typo'] }, { unit:'' }, { tolerance: NaN }, { tolerance: -1 }, { anchors: 'tow' },
    { bounds: [], anchors: [] }, { anchors:['tow','tow'] }, { bounds:[''] }])
    assert.throws(() => alignment(T, [ref,ref], { ...recipe, ...override }));
  const check = (...nodes) => alignment(T, [ref,root(...nodes)], recipe);
  assert.throws(() => check(), /Missing anchor in after: tow/);
  assert.throws(() => check(anchor(),anchor()), /Ambiguous/);
  assert.throws(() => check(anchor(1,2,NaN)), /Non-finite/);
  assert.throws(() => check(anchor(1,2,3), mesh([])), /non-instanced/);
  assert.throws(() => check(anchor(1,2,3), { ...mesh([[0,0,0]]), isInstancedMesh:true }), /non-instanced/);
  assert.throws(() => check(anchor(1,2,3), mesh([[0,0,NaN]])), /Non-finite/);
});

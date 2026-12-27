// SPDX-License-Identifier: MIT
// Both snapshots are already in the studio's common, detached Y-up frame.
// Compare raw positions, independent of indexing, normal splits and vertex order.
function sample(T, node, kind) {
  if (kind === 'anchor') return { origin: new T.Vector3().setFromMatrixPosition(node.matrixWorld).toArray() };
  const position = node.geometry?.attributes.position;
  if (!node.isMesh || node.isInstancedMesh || !position?.count || position.itemSize !== 3)
    throw Error('Bounds need a non-instanced mesh with XYZ positions: ' + node.name);
  const box = new T.Box3(), point = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
    box.expandByPoint(point);
  }
  return { min: box.min.toArray(), max: box.max.toArray() };
}

export function alignment(T, models, recipe) {
  const { unit, tolerance, anchors = [], bounds = [], ...unknown } = recipe ?? {};
  if (Object.keys(unknown).length) throw Error('Unknown alignment option: ' + Object.keys(unknown)[0]);
  if (typeof unit !== 'string' || !unit.trim() || !Number.isFinite(tolerance) || tolerance < 0
      || !Array.isArray(anchors) || !Array.isArray(bounds) || !(anchors.length + bounds.length))
    throw Error('Alignment needs a unit, nonnegative tolerance and named anchors or bounds');
  const indexes = models.map(model => {
    const nodes = new Map();
    model.traverseVisible(node => {
      if (node.name) nodes.set(node.name, nodes.has(node.name) ? null : node);
    });
    return nodes;
  });
  const checks = [];
  for (const [kind, names] of [['anchor', anchors], ['bounds', bounds]]) {
    if (new Set(names).size !== names.length) throw Error('Duplicate alignment check for ' + kind);
    for (const name of names) {
      if (typeof name !== 'string' || !name.trim()) throw Error('Expected a nonempty alignment name');
      const [before, after] = indexes.map((nodes, i) => {
        const node = nodes.get(name);
        if (!node) throw Error(`${node === null ? 'Ambiguous' : 'Missing'} ${kind} in ${i ? 'after' : 'before'}: ${name}`);
        return sample(T, node, kind);
      });
      // A bounds check reports the worse of the two opposite corner offsets.
      const gap = Math.max(...Object.keys(before).map(key =>
        Math.hypot(...after[key].map((v, axis) => v - before[key][axis]))));
      if (!Number.isFinite(gap)) throw Error('Non-finite alignment measurement for ' + name);
      checks.push({ name, kind, before, after, gap, pass: gap <= tolerance });
    }
  }
  return { unit, tolerance, checks, pass: checks.every(check => check.pass) };
}

// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Count submitted primitives for one uncropped colour pass. An instance
// multiplies triangles, whereas a material group can add another draw.
export function measure(root, files) {
  if (!root?.isObject3D || !files || !Object.keys(files).length)
    throw Error('Each revision needs an Object3D and named byte inputs');
  const result = { triangles: 0, draws: 0, rawBytes: 0, gzipBytes: 0 };
  root.traverseVisible(obj => {
    if (!obj.isMesh) return;
    const g = obj.geometry;
    const count = g.index?.count ?? g.attributes.position.count;
    const copies = obj.isInstancedMesh ? obj.count : 1;
    const range = g.drawRange;
    if (!Number.isSafeInteger(copies) || copies < 0) throw Error('Invalid instance count');
    if (copies === 0) return;
    const multi = Array.isArray(obj.material);
    const groups = multi ? g.groups : [{ start: 0, count }];
    for (const group of groups) {
      const mat = multi ? obj.material[group.materialIndex] : obj.material;
      if (!mat) throw Error('Missing material on ' + obj.name);
      if (!mat.visible) continue;
      if (mat.wireframe) throw Error('Use solid triangle meshes for the comparison');
      const start = Math.max(group.start, range.start);
      const end = Math.min(group.start + group.count, range.start + range.count, count);
      const n = Math.floor((end - start) / 3);
      if (!Number.isFinite(n)) throw Error('Invalid draw range');
      if (n <= 0) continue;
      const passes = mat.transparent && mat.side === 2 && !mat.forceSinglePass ? 2 : 1;
      result.triangles += n * copies * passes;
      result.draws += passes;
    }
  });
  if (!result.draws) throw Error('No visible triangle meshes');
  result.files = Object.entries(files).map(([name, data]) => {
    if (!(data instanceof Uint8Array)) throw Error('Expected bytes for ' + name);
    const gzipBytes = gzipSync(data, { level: 9 }).length;
    result.rawBytes += data.length;
    result.gzipBytes += gzipBytes;
    return { name, rawBytes: data.length, gzipBytes, sha256: digest(data) };
  });
  return result;
}

export function compare(before, after) {
  return Object.fromEntries(['triangles', 'draws', 'rawBytes', 'gzipBytes']
    .map(k => [k, after[k] - before[k]]));
}

export function vector(v, length) {
  return Array.isArray(v) && v.length === length && v.every(Number.isFinite);
}

// North-up, rectangular image. Bounds refer to pixel edges, not sample centres.
// Use one CRS for the bounds, independent checks and transformed footprint.
export function register({ extent, size, outline, checks, credit }) {
  if (!vector(extent, 4) || !vector(size, 2) || !size.every(n => Number.isInteger(n) && n > 0)
      || !credit || !Array.isArray(outline) || outline.length < 3
      || !Array.isArray(checks) || !checks.length) throw Error('Incomplete map registration');
  const [west, south, east, north] = extent;
  if (west >= east || south >= north) throw Error('Invalid west/south/east/north bounds');
  const [width, height] = size;
  function onImage(point) {
    if (!vector(point, 2) || point[0] < 0 || point[0] > width || point[1] < 0 || point[1] > height)
      throw Error('Point outside image bounds. Check CRS, crop and axes');
    return point;
  }
  function project(point) {
    if (!vector(point, 2)) throw Error('Expected a finite XY pair');
    return onImage([(point[0] - west) * width / (east - west), (north - point[1]) * height / (north - south)]);
  }
  const points = checks.map(({ name, model, observed }) => {
    const [x, y] = project(model);
    const [a, b] = onImage(observed);
    const dx = x - a, dy = y - b;
    return { name, observed, projected: [x, y], dx, dy, errorPx: Math.hypot(dx, dy) };
  });
  return {
    extent, size, credit, outline: outline.map(project), checks: points,
    rmsPx: Math.sqrt(points.reduce((sum, p) => sum + p.errorPx ** 2, 0) / points.length),
  };
}

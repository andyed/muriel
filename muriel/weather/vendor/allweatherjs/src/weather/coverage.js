import {fillColumns} from './column.js';

const noiseHash = (x, y) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const noise = (x, y, period) => {
  // Keep the central noise cells, then repeat their lattice exactly. This
  // makes both texture edges agree, including when wind crosses the seam.
  const wrap = n => n - period * Math.floor((n + period * .5) / period);
  const lattice = (a, b) => noiseHash(wrap(a), wrap(b));
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let u = x - ix,
    v = y - iy;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return (
    (lattice(ix, iy) * (1 - u) + lattice(ix + 1, iy) * u) * (1 - v) +
    (lattice(ix, iy + 1) * (1 - u) + lattice(ix + 1, iy + 1) * u) * v
  );
};
let map;
export function coverageMap(){
  if(map)return map;
  const fieldData = new Uint8Array(512 * 512 * 4);
  for (let z = 0; z < 512; z++)
    for (let x = 0; x < 512; x++) {
      const px = (x + 0.5) * 32 - 8192,
        pz = (z + 0.5) * 32 - 8192,
        i = (z * 512 + x) * 4;
      fieldData[i] = Math.round(
        255 *
          (noise(px * 77 / 16384, pz * 77 / 16384, 77) * 0.7 +
            noise(px * 158 / 16384 + 21, pz * 158 / 16384 + 21, 158) * 0.3),
      );
    }
  fillColumns(fieldData,512);
  // Encode the footprint slope beside density so each cloud interval can shade
  // its rounded bank with the same filtered texture fetch used for its shadow.
  for (let z = 0; z < 512; z++) {
    for (let x = 0; x < 512; x++) {
      const i = (z * 512 + x) * 4;
      const dx = fieldData[(z * 512 + ((x + 1) & 511)) * 4] - fieldData[(z * 512 + ((x + 511) & 511)) * 4];
      const dz = fieldData[(((z + 1) & 511) * 512 + x) * 4] - fieldData[(((z + 511) & 511) * 512 + x) * 4];
      fieldData[i + 1] = Math.min(255, Math.max(0, 128 + dx));
      fieldData[i + 2] = Math.min(255, Math.max(0, 128 + dz));
    }
  }
  map={width:512,height:512,data:fieldData};
  return map;
}

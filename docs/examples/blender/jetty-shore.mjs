// SPDX-License-Identifier: MIT
// The test jetty with and without a planted shore. The plants come from
// WeedsJS (MIT, github.com/maxliebscher/WeedsJS), installed beside Three.js
// in --root; muriel ships none of its code. Its renderer-free geometry entry
// returns static meshes with vertex colours, which the studio accepts.
// One InstancedMesh per species keeps the extra draws to one per plant type.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Fixed placements: the same seed must give the same field on every run.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Species, clump count, and where along the shore they grow (z from the deck end).
const PLANTING = [
  { species: 'reeds', count: 14, z: [5.2, 8.6], y: 0.4 },
  { species: 'cattail', count: 9, z: [4.2, 5.6], y: 0 },   // in the shallows
  { species: 'rush', count: 12, z: [5.4, 8.8], y: 0.4 },
  { species: 'sedge', count: 16, z: [5.6, 8.8], y: 0.4 },
  { species: 'yellowIris', count: 6, z: [5.0, 6.2], y: 0.4 },
];
const SEED = 2885;

export default async function jettyShore({ root, THREE: T }) {
  let weeds;
  try {
    const req = createRequire(join(root, 'package.json'));
    weeds = await import(pathToFileURL(req.resolve('weedsjs/geometry')).href);
  } catch {
    throw Error('Install WeedsJS in --root beside three: npm install github:maxliebscher/WeedsJS');
  }

  function jetty() {
    const model = new T.Group();
    const deck = new T.Mesh(new T.BoxGeometry(2, .35, 10),
      new T.MeshStandardMaterial({ color: 0xf5e0ba }));
    deck.position.y = 2;
    model.add(deck);
    const pile = new T.BoxGeometry(.28, 2.3, .28);
    const row = new T.InstancedMesh(pile, new T.MeshStandardMaterial({ color: 0x405261 }), 10);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 2; j++)
        row.setMatrixAt(2*i+j, new T.Matrix4().makeTranslation((j-.5)*1.5, .8, (i-2)*2));
    model.add(row);
    return model;
  }

  function shore(model) {
    const bank = new T.Mesh(new T.BoxGeometry(9, .4, 5),
      new T.MeshStandardMaterial({ color: 0xd8c49a }));
    bank.position.set(0, .2, 7);
    model.add(bank);
    const rand = mulberry32(SEED);
    for (const { species, count, z, y } of PLANTING) {
      const geometry = weeds.createPlantGeometry(species, { variant: 0, lod: 'mid', maturity: 1, growth: 1 });
      const { roughness, metalness } = geometry.userData.material;
      const material = new T.MeshStandardMaterial({
        vertexColors: true, side: T.DoubleSide, roughness, metalness,
      });
      const clump = new T.InstancedMesh(geometry, material, count);
      const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3();
      for (let i = 0; i < count; i++) {
        // Keep clear of the deck footprint so nothing grows through the piles.
        let x;
        do x = (rand() - .5) * 8.4; while (Math.abs(x) < 1.3 && y === 0);
        const at = new T.Vector3(x, y, z[0] + rand() * (z[1] - z[0]));
        q.setFromAxisAngle(new T.Vector3(0, 1, 0), rand() * Math.PI * 2);
        const k = .8 + rand() * .4;
        clump.setMatrixAt(i, m.compose(at, q, s.set(k, k, k)));
      }
      clump.name = species;
      model.add(clump);
    }
    return model;
  }

  const layout = { posts: 5, pitch: 2, batch: true };
  const planted = { ...layout, seed: SEED, lod: 'mid', planting: PLANTING };
  const keys = [[11,4,12],[9,2,3],[2,3,14],[-6,5,-8]].map(eye => ({ eye, target:[0,1,3], fov:42 }));
  return {
    title: 'Test jetty · planted shore',
    before: { label: 'Before · bare jetty', model: jetty(),
      files: { 'layout.json': Buffer.from(JSON.stringify(layout)) } },
    after: { label: 'After · WeedsJS shore', model: shore(jetty()),
      files: { 'layout.json': Buffer.from(JSON.stringify(planted)) } },
    studio: { floor: { y: 0, size: 500, color: 0x31778b } },
    views: [
      { id: 'shore', name: 'Shore', ...keys[0] },
      { id: 'low', name: 'Low', ...keys[1] },
      { id: 'landward', name: 'From land', ...keys[2] },
    ],
    flight: { keys, width: 960, height: 540, fps: 24, seconds: 4 },
  };
}

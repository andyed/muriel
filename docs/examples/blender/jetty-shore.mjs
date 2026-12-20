// SPDX-License-Identifier: MIT
// The test jetty on a sloped beach, with and without a planted shore. The plants come from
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

// Species, clump count, and the band they grow in, as metres landward of the
// waterline (negative is in the water). Heights come from the beach itself.
const PLANTING = [
  { species: 'cattail', count: 9, d: [-1.2, 0.3] },     // in the shallows
  { species: 'yellowIris', count: 6, d: [0.4, 2.0] },
  { species: 'reeds', count: 14, d: [1.0, 6.0] },
  { species: 'rush', count: 12, d: [2.0, 8.0] },
  { species: 'sedge', count: 16, d: [3.0, 9.0] },
];

// One beach for both revisions: a shallow seabed, a beach face, a berm and
// low dunes. The shoreline wanders a little so it does not read as a ruler.
const shoreline = x => 3 + .8*Math.sin(x*.21) + .4*Math.sin(x*.53 + 1);
// The same seabed in GLSL, for water that tints its shallows (jetty-weather.mjs).
export const seabedGLSL = `
float seabedDepth(vec2 p) {
  float d = p.y - (3. + .8*sin(p.x*.21) + .4*sin(p.x*.53 + 1.));
  return d < 0. ? min(3., -.12*d) : 0.;
}`;
function beachHeight(x, z) {
  const d = z - shoreline(x);
  if (d < 0) return Math.max(-3, .12*d);
  if (d < 8) return .09*d + .03*Math.sin(x*.9)*Math.sin(z*1.3);
  return .72 + .6*(1 - Math.exp(-(d - 8)/6)) + .08*Math.sin(x*.4)*Math.sin(z*.3);
}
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

  // Sand colours by height: under water, wet, dry, and the greyer dune tops.
  const SAND = [[-.05, 0x6f5f43], [.22, 0x8f7955], [.42, 0xd9c59a], [1.1, 0xe3d2a8], [1.4, 0xbfb88c]];
  function sand(h, c) {
    let i = 0;
    while (i < SAND.length - 1 && h > SAND[i+1][0]) i++;
    const [h0, a] = SAND[i], [h1, b] = SAND[Math.min(i+1, SAND.length-1)];
    const t = h1 === h0 ? 0 : Math.min(1, Math.max(0, (h - h0)/(h1 - h0)));
    return c.setHex(a).lerp(new T.Color(b), t);
  }

  function beach() {
    const geo = new T.PlaneGeometry(80, 70, 80, 70);
    geo.rotateX(-Math.PI/2);
    geo.translate(0, 0, 25);                      // z from -10 (sea) to 60 (dunes)
    const pos = geo.attributes.position, colors = [], c = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = beachHeight(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      sand(h, c);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }));
    mesh.name = 'beach';
    return mesh;
  }

  function scene(planted) {
    const model = jetty();
    model.add(beach());
    if (!planted) return model;
    const rand = mulberry32(SEED);
    for (const { species, count, d } of PLANTING) {
      const geometry = weeds.createPlantGeometry(species, { variant: 0, lod: 'mid', maturity: 1, growth: 1 });
      const { roughness, metalness } = geometry.userData.material;
      const material = new T.MeshStandardMaterial({
        vertexColors: true, side: T.DoubleSide, roughness, metalness,
      });
      const clump = new T.InstancedMesh(geometry, material, count);
      const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3();
      for (let i = 0; i < count; i++) {
        // Keep clear of the piles so nothing grows through the jetty.
        let x, z;
        do {
          x = (rand() - .5) * 16;
          z = shoreline(x) + d[0] + rand() * (d[1] - d[0]);
        } while (Math.abs(x) < 1.3 && z < 5);
        const at = new T.Vector3(x, beachHeight(x, z), z);
        q.setFromAxisAngle(new T.Vector3(0, 1, 0), rand() * Math.PI * 2);
        const k = .8 + rand() * .4;
        clump.setMatrixAt(i, m.compose(at, q, s.set(k, k, k)));
      }
      clump.name = species;
      model.add(clump);
    }
    return model;
  }

  const layout = { posts: 5, pitch: 2, batch: true, beach: { size: [80, 70], segments: [80, 70] } };
  const planted = { ...layout, seed: SEED, lod: 'mid', planting: PLANTING };
  const keys = [[11,4,12],[9,2,3],[2,3,14],[-6,5,-8]].map(eye => ({ eye, target:[0,1,3], fov:42 }));
  return {
    title: 'Test jetty · planted shore',
    before: { label: 'Before · bare beach', model: scene(false),
      files: { 'layout.json': Buffer.from(JSON.stringify(layout)) } },
    after: { label: 'After · WeedsJS planting', model: scene(true),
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

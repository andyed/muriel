// SPDX-License-Identifier: MIT
// Local adapter for the El Niño Surfer experiment. No game asset is bundled here.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const builder = 'src/sets/huntington.js';
const facade = 'src/sets/huntington-facades.json';
const camera = (id, name, eye, target, fov) => ({ id, name, eye, target, fov });
const views = [
  camera('high', 'Restaurant', [-76,36,-51], [-115,14,-80], 37),
  camera('rail', 'Tower Zero', [-89,5,246], [-110,11.5,190], 29),
  camera('peak', 'Southside', [0,5,0], [-115,10,-25], 40),
  camera('walk', 'Promenade', [-114,14,-51], [-115,17,-86], 36),
  camera('span', 'Under the deck', [-96,1,34], [-116,9,71], 35),
  camera('terrace', 'Terrace', [-76,27,-139], [-115,12,-79], 29),
];
const rail = [
  [[-82,5.2,247], [-113,10.5,192]], [[-71,6.6,220], [-112,12.5,189]],
  [[-65,10,167], [-115,10,108]], [[-62,15,100], [-115,10,38]],
  [[-69,17,30], [-115,11,-34]], [[-68,12,-31], [-115,11,-74]],
  [[-57,8.8,-80], [-115,11,-85]], [[-76,21,-133], [-115,12,-84]],
  [[-116,41,-158], [-115,11,-75]],
];

async function calibration(root, pier, THREE) {
  const load = file => import(pathToFileURL(join(root,'src',file)).href);
  const { HUNTINGTON_ORIGIN: origin, HUNTINGTON_TRAVEL } = await load('huntington.js');
  const { toDem } = await load('seabed.js');
  function lonLat(x,z) {
    const w = pier.localToWorld(new THREE.Vector3(x,0,z));
    const { e,n } = toDem(w.x, w.z, HUNTINGTON_TRAVEL);
    return [origin.lon + e / (111320 * Math.cos(origin.lat * Math.PI / 180)), origin.lat + n / 111132];
  }
  // Extract actual top-surface edges at each station, including the approach.
  const { position, normal } = pier.getObjectByName('huntington-deck').geometry.attributes;
  const stations = new Map();
  for (let i = 0; i < position.count; i++) {
    if (normal.getY(i) < .99) continue;
    const z = position.getZ(i);
    stations.set(z, Math.max(stations.get(z) ?? 0, Math.abs(position.getX(i))));
  }
  const edge = [...stations].sort(([a],[b]) => a-b);
  // Find the centres of the four widened platforms from the measured
  // half-widths. A shifted platform must move its check as well as its outline.
  const bays = [];
  let previousWide = false;
  for (const [z, halfWidth] of edge) {
    if (halfWidth > 9) {
      if (previousWide) bays.at(-1).end = z;
      else bays.push({ start: z, end: z });
    }
    previousWide = halfWidth > 9;
  }
  if (bays.length !== 4) throw Error('Recheck the deck stations and the four aerial controls');
  // NAIPPlus preserved the request centre and expanded the latitude span
  // to match the image aspect ratio. Check the returned image, not the request.
  const half = .0047 * 1340 / 1200 / 2;
  return {
    extent: [-118.00665, 33.655-half, -118.00195, 33.655+half], size: [1200,1340],
    expectedHash: 'b01f11dc514267edb8b0c9c81f6eb9a2bd84010c57b046e3ab225f5b988e3798',
    credit: 'USGS NAIPPlus · North up · WGS84 · Approximate platform centres',
    outline: [...edge.map(([z,w]) => lonLat(-w,z)), ...edge.reverse().map(([z,w]) => lonLat(w,z))],
    checks: [
      ['Shops',[876,412]], ['Tower bay',[649,642]],
      ['Fishing bay',[374,910]], ['Restaurant',[135,1147]],
    ].map(([name, observed], i) => ({
      name, model: lonLat(0, (bays[i].start + bays[i].end) / 2), observed,
    })),
  };
}

async function host(root, page, { fps }) {
  const { preview } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
  const server = await preview({ root, base: './', preview: { host: '127.0.0.1', port: 5452, open: false }, logLevel: 'error' });
  try {
    const url = new URL(server.resolvedUrls.local[0]);
    url.search = new URLSearchParams({hb:'southside', safe:0, shores:'ortho', splash:0, hold:1, step:1/fps, seed:7});
    await page.goto(url.href);
    await page.waitForFunction(() => !!window.__mavericks);
    await page.evaluate(async () => {
      const m = window.__mavericks;
      await Promise.all([m.scene.shoreReady, m.scene.landmarksReady]);
      m.stepFrames(4);
      if (m.spot().id !== 'huntington-beach-pier' || !m.scene.scene.getObjectByName('huntington-lookout'))
        throw Error('Rebuild the local Huntington preview with --base ./');
    });
    return {
      frame: pose => page.evaluate(({ eye, target, fov }) => {
        const m = window.__mavericks, s = m.scene, c = s.camera;
        m.stepFrames(1);
        c.position.set(...eye);
        c.lookAt(...target);
        c.fov = fov;
        c.updateProjectionMatrix();
        s.render(m.G.t, 0);
        return s.renderer.domElement.toDataURL('image/png');
      }, pose),
      close: () => server.close(),
    };
  } catch (error) {
    await server.close();
    throw error;
  }
}

export default async function huntington({ root, THREE, esbuild }) {
  const git = (...args) => execFileSync('git', args, { cwd: root });
  const revision = git('rev-parse','--short=8','HEAD').toString().trim();
  const old = git('show','4f4d3585:' + builder);
  // Hold shared dependencies fixed and change just the baseline builder.
  const bundle = esbuild.buildSync({
    stdin: { contents: old.toString(), resolveDir: dirname(join(root,builder)) },
    bundle: true, platform: 'node', format: 'esm', write: false, minify: true,
  }).outputFiles[0].contents;
  const original = await import('data:text/javascript;base64,' + Buffer.from(bundle).toString('base64'));
  const current = await import(pathToFileURL(join(root,builder)).href);
  const model = current.buildPier();
  if (!model.getObjectByName('huntington-deck')) throw Error('Use the updated pier checkout at 5d1a5cac');
  const file = name => readFileSync(join(root,name));
  return {
    title: 'Huntington Beach Pier',
    before: { label: 'Before · 4f4d3585', model: original.buildPier(), files: { [builder]: old } },
    after: { label: 'After · working files at ' + revision, model, files: {
      [builder]: file(builder), [facade]: file(facade),
    } },
    studio: { floor: { y: 0, size: 4600, color: 0x31778b }, fog: .00185 },
    views,
    flight: {
      seconds: 22, fps: 30, width: 1600, height: 900,
      keys: rail.map(([eye,target],i) => ({ eye, target, fov: 33 + i/8 + 8*Math.sin(Math.PI*i/8) })),
    },
    map: await calibration(root, model, THREE),
    host: (page, flight) => host(root,page,flight),
  };
}

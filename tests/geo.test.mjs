// muriel/geo.mjs against the shared contract in tests/fixtures/geo-parity.json
// (tests/test_geo.py reads the same file). Run: node --test tests/geo.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as geo from '../muriel/geo.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/geo-parity.json', import.meta.url), 'utf8'));
const nanOf = (arr) => arr.map((v) => (v === null ? NaN : v));
const close = (a, b, tol, msg) => {
  if (b === null) return assert.ok(Number.isNaN(a), `${msg}: expected NaN, got ${a}`);
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${b}, got ${a} (tol ${tol})`);
};
const gridOf = (spec) => geo.makeGrid({ ...spec, data: nanOf(spec.data) });

test('metresPerDegree matches pyproj Geod references', () => {
  const tol = fx.metresPerDegree.tolerance_m;
  for (const model of ['wgs84', 'sphere']) {
    for (const r of fx.metresPerDegree[model]) {
      const k = geo.metresPerDegree(r.lat, model);
      close(k.lat, r.lat_m, tol, `${model} lat m/deg at ${r.lat}`);
      close(k.lon, r.lon_m, tol, `${model} lon m/deg at ${r.lat}`);
    }
  }
  assert.throws(() => geo.metresPerDegree(NaN), RangeError);
  assert.throws(() => geo.metresPerDegree(0, 'clarke1866'), RangeError);
});

test('lonDelta takes the short way across the antimeridian', () => {
  for (const r of fx.lonDelta) assert.equal(geo.lonDelta(r.a, r.b), r.d, `${r.a} -> ${r.b}`);
});

test('frame rotations match the fixture and round-trip', () => {
  const tol = fx.frames.tolerance_m;
  for (const c of fx.frames.cases) {
    const f = geo.makeFrame(c.frame);
    const got = f.localToFrame(c.local);
    close(got[0], c.expect[0], tol, `${JSON.stringify(c.frame)} across`);
    close(got[1], c.expect[1], tol, `${JSON.stringify(c.frame)} forward`);
    const back = f.frameToLocal(got);
    close(back[0], c.local[0], tol, 'round-trip east');
    close(back[1], c.local[1], tol, 'round-trip north');
  }
});

test('frame equals mavericks toGame and flint3d reach frames', () => {
  const rad = Math.PI / 180;
  for (const travel of [0, 37, 215, 301.5]) {
    const t = travel * rad;
    const f = geo.makeFrame({ origin: [-122, 37], heading: travel });
    const left = geo.makeFrame({ origin: [-122, 37], heading: travel, xAxis: 'left' });
    for (const [e, n] of [[120, -40], [-3, 900]]) {
      // mavericks src/seabed.js toGame
      const x = e * Math.sin(t + Math.PI / 2) + n * Math.cos(t + Math.PI / 2);
      const z = e * Math.sin(t) + n * Math.cos(t);
      const [a, fwd] = f.localToFrame([e, n]);
      close(a, x, 1e-9, `toGame x at ${travel}`);
      close(fwd, z, 1e-9, `toGame z at ${travel}`);
      // flint3d src/frames.js: x = n·ux − e·uy with u = (sin h, cos h)
      close(left.localToFrame([e, n])[0], n * Math.sin(t) - e * Math.cos(t), 1e-9, `flint3d x at ${travel}`);
    }
  }
});

test('frame lon/lat round trip, JSON round trip, antimeridian', () => {
  const f = geo.makeFrame({ origin: [-122.0258, 36.9517], heading: 215, anchor: [12, -7] });
  const p = [-122.0101, 36.9602];
  const back = f.fromFrame(f.toFrame(p));
  close(back[0], p[0], 1e-12, 'lon');
  close(back[1], p[1], 1e-12, 'lat');
  const g = geo.frameFromJSON(JSON.parse(JSON.stringify(f.toJSON())));
  assert.deepEqual(g.toFrame(p), f.toFrame(p));
  const dateline = geo.makeFrame({ origin: [179.999, 0] });
  assert.ok(dateline.toLocal([-179.999, 0])[0] > 0 && dateline.toLocal([-179.999, 0])[0] < 300, 'east across the antimeridian is near');
  assert.throws(() => geo.makeFrame({ origin: [NaN, 0] }), RangeError);
});

test('frame distance error stays within the documented tan(lat)·Δlat bound', () => {
  const rad = Math.PI / 180;
  const f = geo.makeFrame({ origin: [-122, 37], model: 'sphere' });
  for (const p of [[-121.95, 37], [-122, 37.05], [-121.95, 37.03], [-122.4, 37.3]]) {
    const [e, n] = f.toLocal(p);
    const d = geo.haversine([-122, 37], p);
    const bound = Math.tan(37 * rad) * Math.abs(p[1] - 37) * rad + 1e-6;
    assert.ok(Math.abs(Math.hypot(e, n) - d) / d <= bound, `${p}: ${Math.hypot(e, n)} vs ${d}, bound ${bound}`);
  }
});

test('grid sample honours edge and nodata rules', () => {
  const g = gridOf(fx.grid.spec);
  for (const s of fx.grid.samples) close(geo.sample(g, ...s.xy, s.opts), s.expect, fx.grid.tolerance, s.why);
  const pr = fx.grid.point_registration;
  const p = gridOf(pr.spec);
  for (const s of pr.samples) close(geo.sample(p, ...s.xy), s.expect, fx.grid.tolerance, `point ${s.xy}`);
  assert.deepEqual(geo.gridCoord(g, ...geo.gridIndex(g, 12, 17)), [12, 17]);
  assert.throws(() => geo.sample(g, 5, 5, { edge: 'wrap' }), RangeError);
  assert.throws(() => geo.makeGrid({ ...fx.grid.spec, data: [1, 2] }), RangeError);
  assert.throws(() => geo.makeGrid({ ...fx.grid.spec, provenance: 'guessed' }), RangeError);
});

test('hillshade lights a known plane and leaves holes as holes', () => {
  const h = fx.hillshade;
  const plane = gridOf(h.plane);
  for (const c of h.cases) {
    const out = geo.hillshade(plane, c);
    for (const v of out) close(v, c.expect, h.tolerance, `az ${c.azimuth}`);
  }
  const flat = geo.makeGrid({ ...h.plane, data: new Array(9).fill(5) });
  for (const v of geo.hillshade(flat, { azimuth: 123 })) close(v, h.flat_expect, h.tolerance, 'flat');
  // a hole in the middle: the hole is NaN, its neighbours still shade as the plane
  const holed = gridOf({ ...h.plane, data: [0, 1, 2, 0, null, 2, 0, 1, 2] });
  const out = geo.hillshade(holed, { azimuth: 270, altitude: 45 });
  assert.ok(Number.isNaN(out[4]), 'hole stays NaN');
  // corners keep a valid neighbour on both axes; the edge-middle cells have only the
  // hole and the outside on one axis, so they are NaN rather than guessed flat
  for (const i of [0, 2, 6, 8]) close(out[i], 1, h.tolerance, `corner ${i}`);
  for (const i of [1, 3, 5, 7]) assert.ok(Number.isNaN(out[i]), `edge ${i} has no gradient`);
});

test('heightfield bytes match the fixture and round-trip', () => {
  const h = fx.heightfield;
  const g = gridOf(h.spec);
  const { header, bytes } = geo.encodeHeightfield(g, { scale: h.scale, offset: h.offset });
  assert.equal(Buffer.from(bytes).toString('hex'), h.hex);
  assert.equal(header.format, geo.HEIGHTFIELD_FORMAT);
  const back = geo.decodeHeightfield(JSON.parse(JSON.stringify(header)), bytes);
  assert.equal(back.datum, 'NAVD88');
  for (let i = 0; i < 4; i++) close(back.data[i], h.spec.data[i], 1e-6, `value ${i}`);
  assert.throws(() => geo.encodeHeightfield(geo.makeGrid({ ...h.spec, data: [1e6, 0, 0, 0] }), { scale: 0.01, offset: 0 }), RangeError);
  // default offset centres the range so a 600 m span still fits at cm steps
  const tall = geo.makeGrid({ ...h.spec, data: [-100, 500, 200, null] });
  close(geo.decodeHeightfield(...Object.values(geo.encodeHeightfield(tall))).data[1], 500, 0.006, 'tall');
});

test('polyline measure helpers', () => {
  const line = [[-122, 37], [-121.99, 37], [-121.99, 37.01]];
  const cum = geo.cumulativeDistance(line);
  const mid = geo.pointAt(line, cum, cum[1] / 2);
  close(mid[0], -121.995, 1e-9, 'halfway lon');
  // river miles: the same function over a different measure, extra coords carried
  const miles = [[0, 0, 10], [1, 0, 11]];
  assert.deepEqual(geo.pointAt(miles, [10, 11], 10.5), [0.5, 0, 10.5]);
  assert.deepEqual(geo.pointAt(miles, [10, 11], 99), [1, 0, 11]);
  // antimeridian interpolation goes the short way
  close(geo.pointAt([[179, 0], [-179, 0]], [0, 1], 0.5)[0], 180, 1e-9, 'dateline midpoint');
  const snap = geo.snapToLine(line, cum, [-121.995, 37.0001]);
  assert.equal(snap.index, 0);
  close(snap.offset, 0.0001 * geo.metresPerDegree(37).lat, 0.05, 'snap offset');
  assert.equal(geo.simplify([[0, 0], [0.5, 1e-7], [1, 0]], 1).length, 2);
  assert.equal(geo.sliceLine(line, cum, 10, cum[2] - 10).length, 3);
  assert.equal(geo.niceScaleLength(740), 500);
  assert.equal(geo.niceScaleLength(0), 0);
});

test('fitProjection keeps the box inside the viewport and inverts', () => {
  const p = geo.fitProjection([-118.6, 35.4, -118.3, 35.9], 800, 600);
  for (const corner of [[-118.6, 35.9], [-118.3, 35.4]]) {
    const [x, y] = p.project(corner);
    assert.ok(x >= 23.999 && x <= 776.001 && y >= 23.999 && y <= 576.001, `${corner} -> ${x}, ${y}`);
    const back = p.unproject([x, y]);
    close(back[0], corner[0], 1e-9, 'lon');
    close(back[1], corner[1], 1e-9, 'lat');
  }
  assert.throws(() => geo.fitProjection([0, 1, 1, 0], 100, 100), RangeError);
});

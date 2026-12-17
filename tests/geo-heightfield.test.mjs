// muriel/geo_heightfield.mjs against the "heightfield" cases in
// tests/fixtures/geo-parity.json (tests/test_geo_heightfield.py reads them too).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { makeGrid } from '../muriel/geo.mjs';
import * as hf from '../muriel/geo_heightfield.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/geo-parity.json', import.meta.url), 'utf8')).heightfield;
const gridOf = (spec, data = spec.data) => makeGrid({ ...spec, data: data.map((v) => (v === null ? NaN : v)) });
const hex = (b) => Buffer.from(b).toString('hex');
const near = (a, b, tol, msg) => (b === null ? assert.ok(Number.isNaN(a), msg) : assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`));

test('every fixture case encodes to its bytes and decodes back', () => {
  for (const c of fx.cases) {
    const { header, bytes } = hf.encodeHeightfield(gridOf(c.spec), c.opts);
    assert.equal(hex(bytes), c.hex, c.name);
    assert.equal(header.format, hf.HEIGHTFIELD_FORMAT);
    const back = hf.decodeHeightfield(JSON.parse(JSON.stringify(header)), bytes);
    const want = c.decoded ?? c.spec.data;
    want.forEach((v, i) => near(back.data[i], v, 1e-4, `${c.name}[${i}]`));
    assert.equal(back.provenance, c.spec.provenance ?? 'measured');
  }
});

test('a muriel.heightfield/1 header still decodes', () => {
  const c = fx.cases[0];
  const v1 = { format: hf.HEIGHTFIELD_FORMAT_V1, nx: 2, ny: 2, scale: 0.01, offset: 0, nodata: -32768, transform: c.spec.transform };
  const back = hf.decodeHeightfield(v1, Buffer.from(c.hex, 'hex'));
  c.spec.data.forEach((v, i) => near(back.data[i], v, 1e-4, `v1[${i}]`));
});

test('decodeTable matches glacier-futures ice.u8 decoding exactly', () => {
  const iceMaxM = 430.29;
  const header = { format: hf.HEIGHTFIELD_FORMAT, dtype: 'uint8', transfer: 'square', scale: iceMaxM, offset: 0, nx: 1, ny: 1, transform: { x0: 0, y0: 1, dx: 1, dy: 1 } };
  const table = hf.decodeTable(header);
  // glacier-futures web/viewer.js: decode[v] = (v / 255) ** 2 * meta.iceMaxM into a Float32Array
  const theirs = new Float32Array(256);
  for (let v = 0; v < 256; v++) theirs[v] = (v / 255) ** 2 * iceMaxM;
  assert.deepEqual(table, theirs);
});

test('bands and axes', () => {
  const spec = fx.cases[2].spec;
  const a = gridOf(spec);
  const b = gridOf(spec, spec.data.map((v) => Math.min(v + 1, 6561.5)));
  const axes = [{ name: 'scenario', values: ['low', 'high'] }];
  const { header, bytes } = hf.encodeHeightfield([a, b], { dtype: 'uint16le', scale: 0.1, offset: 8, axes });
  assert.equal(header.bands, 2);
  assert.equal(bytes.byteLength, 2 * 4 * 2);
  const [da, db] = hf.decodeBands(header, bytes);
  near(db.data[2] - da.data[2], 1, 1e-4, 'band offset');
  assert.equal(hf.rawView(header, bytes).length, 8);
  assert.throws(() => hf.readHeader({ ...header, axes: [{ name: 'x', values: [1, 2, 3] }] }), RangeError);
  assert.throws(() => hf.decodeHeightfield(header, bytes, { band: 2 }), RangeError);
});

test('writers refuse what they cannot store', () => {
  const spec = fx.cases[2].spec;
  assert.throws(() => hf.encodeHeightfield(gridOf(spec, [null, 1, 2, 3]), { dtype: 'uint16le' }), /no nodata code/);
  assert.throws(() => hf.encodeHeightfield(gridOf(spec, [0, 1, 2, 1e6]), { dtype: 'uint16le', scale: 0.1, offset: 0 }), RangeError);
  assert.throws(() => hf.encodeHeightfield(gridOf(spec), { dtype: 'int16le', transfer: 'square' }), /unsigned/);
  assert.throws(() => hf.encodeHeightfield(gridOf(spec, [-1, 0, 1, 2]), { dtype: 'uint8', transfer: 'square', scale: 2 }), /below/);
  // a value whose code is the sentinel is refused, not silently turned into nodata
  assert.throws(() => hf.encodeHeightfield(gridOf(spec, [0, 1, 2, 3]), { dtype: 'uint8', scale: 1, offset: 0, nodata: 3 }), /nodata code/);
  // with a sentinel, NaN round-trips as nodata
  const { header, bytes } = hf.encodeHeightfield(gridOf(spec, [null, 1, 2, 3]), { dtype: 'uint8', scale: 1, offset: 0, nodata: 255 });
  assert.ok(Number.isNaN(hf.decodeHeightfield(header, bytes).data[0]));
});

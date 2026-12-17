// muriel.geo_heightfield — one on-disk form for raster grids: raw little-endian
// samples plus a JSON header that says everything a reader needs. Zero
// dependencies. The JavaScript half of muriel/geo_heightfield.py; both are
// held to tests/fixtures/geo-parity.json ("heightfield").
//
// Why a header instead of a hardcoded decoder: the five games and
// glacier-futures between them wrote Int16 metres, Int16 decimetres,
// Uint16 decimetres above an offset, Uint16 metres with 0 as nodata, and
// square-root-coded Uint8 thickness, and each reader hardcoded its divisor.
//
// muriel.heightfield/2
//   dtype     'int16le' | 'uint16le' | 'uint8'
//   transfer  'linear': value = raw · scale + offset
//             'square': value = (raw / rawMax)² · scale + offset — spends the
//             codes on small values (thin ice), as glacier-futures' ice.u8
//             does. Unsigned dtypes only; rawMax is 255 or 65535.
//   nodata    the raw sentinel for a missing value, or null when the file
//             has none (a writer then refuses NaN rather than inventing a value)
//   bands     how many nx × ny planes follow each other; `axes` optionally
//             names them, row-major, e.g. [{ name: 'scenario', values: [...] },
//             { name: 'year', values: [...] }] with the product of lengths = bands
//   plus the Grid fields (transform, registration, crs, unit, datum,
//   provenance, source) and range [min, max] of the encoded values.
// Rows run north to south. Gzip is the caller's business; the bytes are the
// contract. muriel.heightfield/1 headers (Int16, linear, −32768) still decode.

import { makeGrid } from './geo.mjs';

export const HEIGHTFIELD_FORMAT = 'muriel.heightfield/2';
export const HEIGHTFIELD_FORMAT_V1 = 'muriel.heightfield/1';
export const INT16_NODATA = -32768;

const DTYPES = {
  int16le: { bytes: 2, min: -32768, max: 32767, read: (v, o) => v.getInt16(o, true), write: (v, o, x) => v.setInt16(o, x, true) },
  uint16le: { bytes: 2, min: 0, max: 65535, read: (v, o) => v.getUint16(o, true), write: (v, o, x) => v.setUint16(o, x, true) },
  uint8: { bytes: 1, min: 0, max: 255, read: (v, o) => v.getUint8(o), write: (v, o, x) => v.setUint8(o, x) },
};

/** A /1 or /2 header, normalised to /2 fields. Throws on anything else. */
export function readHeader(header) {
  if (header?.format === HEIGHTFIELD_FORMAT_V1) {
    return { ...header, format: HEIGHTFIELD_FORMAT, dtype: 'int16le', transfer: 'linear', nodata: header.nodata ?? INT16_NODATA, bands: 1 };
  }
  if (header?.format !== HEIGHTFIELD_FORMAT) throw new RangeError(`not a muriel.heightfield header (format ${header?.format})`);
  const h = { transfer: 'linear', nodata: null, bands: 1, offset: 0, ...header };
  const dt = DTYPES[h.dtype];
  if (!dt) throw new RangeError(`unknown dtype "${h.dtype}" (${Object.keys(DTYPES).join(', ')})`);
  if (h.transfer !== 'linear' && h.transfer !== 'square') throw new RangeError(`unknown transfer "${h.transfer}" (linear, square)`);
  if (h.transfer === 'square' && dt.min < 0) throw new RangeError('the square transfer needs an unsigned dtype');
  if (!(h.scale > 0) || !Number.isFinite(h.offset)) throw new RangeError('header needs a positive scale and a finite offset');
  if (h.nodata !== null && !(Number.isInteger(h.nodata) && h.nodata >= dt.min && h.nodata <= dt.max)) {
    throw new RangeError(`nodata ${h.nodata} is not a ${h.dtype} value`);
  }
  if (!(Number.isInteger(h.bands) && h.bands >= 1)) throw new RangeError('bands must be a positive integer');
  if (h.axes) {
    const n = h.axes.reduce((p, a) => p * a.values.length, 1);
    if (n !== h.bands) throw new RangeError(`axes describe ${n} bands, header says ${h.bands}`);
  }
  return h;
}

/**
 * raw → value for a header, NaN at the nodata sentinel. Use it for one-off
 * reads; decodeTable() is faster for whole files of unsigned samples.
 */
export function valueOfRaw(header) {
  const h = readHeader(header);
  const { scale, offset, nodata } = h;
  if (h.transfer === 'square') {
    const m = DTYPES[h.dtype].max;
    return (raw) => (raw === nodata ? NaN : (raw / m) ** 2 * scale + offset);
  }
  return (raw) => (raw === nodata ? NaN : raw * scale + offset);
}

/**
 * A lookup table from raw code to value (Float32Array of 256 or 65536
 * entries; NaN at the sentinel) for unsigned dtypes, indexed by the raw
 * sample. This is what a viewer keeps beside the raw bytes instead of
 * decoding every frame up front.
 */
export function decodeTable(header) {
  const h = readHeader(header);
  const dt = DTYPES[h.dtype];
  if (dt.min < 0) throw new RangeError('decodeTable is for unsigned dtypes; use valueOfRaw for int16le');
  const f = valueOfRaw(h);
  const table = new Float32Array(dt.max + 1);
  for (let raw = 0; raw <= dt.max; raw++) table[raw] = f(raw);
  return table;
}

/**
 * The raw samples as a typed array (Int16Array, Uint16Array or Uint8Array)
 * over all bands, without copying when the host is little-endian and the
 * buffer is aligned. Checks the byte count against the header.
 */
export function rawView(header, bytes) {
  const h = readHeader(header);
  const dt = DTYPES[h.dtype];
  const buf = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  const n = h.nx * h.ny * h.bands;
  if (buf.byteLength !== n * dt.bytes) throw new RangeError(`expected ${n * dt.bytes} bytes for ${h.bands} band(s), got ${buf.byteLength}`);
  const Ctor = { int16le: Int16Array, uint16le: Uint16Array, uint8: Uint8Array }[h.dtype];
  const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
  if (dt.bytes === 1 || (littleEndian && buf.byteOffset % dt.bytes === 0)) return new Ctor(buf.buffer, buf.byteOffset, n);
  const out = new Ctor(n);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let i = 0; i < n; i++) out[i] = dt.read(view, i * dt.bytes);
  return out;
}

const gridFields = (h) => ({
  nx: h.nx, ny: h.ny, transform: h.transform, registration: h.registration ?? 'area', crs: h.crs ?? null,
  unit: h.unit ?? 'm', datum: h.datum ?? null, provenance: h.provenance ?? 'measured', source: h.source ?? null,
});

/** Decode one band (default 0) to a Grid. */
export function decodeHeightfield(header, bytes, { band = 0 } = {}) {
  const h = readHeader(header);
  if (!(Number.isInteger(band) && band >= 0 && band < h.bands)) throw new RangeError(`band ${band} outside 0..${h.bands - 1}`);
  const raws = rawView(h, bytes);
  const f = valueOfRaw(h);
  const n = h.nx * h.ny;
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = f(raws[band * n + i]);
  return makeGrid({ ...gridFields(h), data });
}

/** Decode every band to an array of Grids. */
export function decodeBands(header, bytes) {
  const h = readHeader(header);
  return Array.from({ length: h.bands }, (_, band) => decodeHeightfield(h, bytes, { band }));
}

// Round half away from zero, the same in JS and Python, so a writer in
// either language produces the same bytes from the same values.
const roundHalfAway = (x) => Math.sign(x) * Math.floor(Math.abs(x) + 0.5);

/**
 * Encode one Grid, or an array of Grids of the same shape as bands, to
 * { header, bytes }.
 *   dtype     'int16le' (default) | 'uint16le' | 'uint8'
 *   transfer  'linear' (default) | 'square' (unsigned only)
 *   scale     linear: the step per code (default 0.01). square: the value
 *             at rawMax above offset (default: the data's max − offset).
 *   offset    linear int16: default centres the range; linear unsigned:
 *             default floors the minimum to a whole step; square: default 0.
 *   nodata    raw sentinel, default −32768 for int16le and null (no
 *             sentinel) for unsigned. With null, a NaN value throws.
 *   axes      optional band names, see the module header.
 * Throws when a value does not fit rather than clamping it. Rounds half away
 * from zero (NumPy's np.round rounds half to even; the two differ only on
 * exact ties).
 */
export function encodeHeightfield(grids, { dtype = 'int16le', transfer = 'linear', scale = null, offset = null, nodata, axes = null } = {}) {
  const list = Array.isArray(grids) ? grids : [grids];
  if (!list.length) throw new RangeError('nothing to encode');
  const g0 = list[0];
  for (const g of list) {
    if (g.nx !== g0.nx || g.ny !== g0.ny) throw new RangeError('every band must have the same nx and ny');
  }
  const dt = DTYPES[dtype];
  if (!dt) throw new RangeError(`unknown dtype "${dtype}"`);
  const sentinel = nodata === undefined ? (dt.min < 0 ? INT16_NODATA : null) : nodata;
  let lo = Infinity;
  let hi = -Infinity;
  for (const g of list) for (const v of g.data) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const any = Number.isFinite(lo);
  let sc = scale;
  let off = offset;
  if (transfer === 'square') {
    off = off ?? 0;
    sc = sc ?? (any && hi > off ? hi - off : 1);
  } else {
    sc = sc ?? 0.01;
    if (off === null) {
      if (!any) off = 0;
      else if (dt.min < 0) off = roundHalfAway((lo + hi) / 2 / sc) * sc;
      else off = Math.floor(lo / sc) * sc;
    }
  }
  const header = readHeader({
    format: HEIGHTFIELD_FORMAT, dtype, transfer, scale: sc, offset: off, nodata: sentinel,
    nx: g0.nx, ny: g0.ny, bands: list.length, ...(axes ? { axes } : {}),
    transform: g0.transform, registration: g0.registration, crs: g0.crs, unit: g0.unit, datum: g0.datum,
    provenance: g0.provenance, source: g0.source, range: any ? [lo, hi] : null,
  });
  const n = g0.nx * g0.ny;
  const bytes = new Uint8Array(n * list.length * dt.bytes);
  const view = new DataView(bytes.buffer);
  const toRaw = transfer === 'square'
    ? (v) => roundHalfAway(Math.sqrt(Math.max(0, (v - off) / sc)) * dt.max)
    : (v) => roundHalfAway((v - off) / sc);
  list.forEach((g, b) => {
    for (let i = 0; i < n; i++) {
      const v = g.data[i];
      let raw;
      if (Number.isFinite(v)) {
        if (transfer === 'square' && v < off) throw new RangeError(`value ${v} at band ${b} index ${i} is below the square transfer's offset ${off}`);
        raw = toRaw(v);
        if (raw < dt.min || raw > dt.max || raw === sentinel) {
          throw new RangeError(`value ${v} at band ${b} index ${i} does not fit ${dtype} with scale ${sc}, offset ${off}${raw === sentinel ? ' (it lands on the nodata code)' : ''}`);
        }
      } else if (sentinel === null) {
        throw new RangeError(`band ${b} index ${i} is NaN and this encoding has no nodata code; pass nodata`);
      } else {
        raw = sentinel;
      }
      dt.write(view, (b * n + i) * dt.bytes, raw);
    }
  });
  return { header, bytes };
}

// muriel.geo — frames and grids for maps and terrain. Zero dependencies.
//
// The JavaScript half of muriel/geo.py. The two files implement the same
// contract and are held to it by tests/fixtures/geo-parity.json, which both
// test suites read. Change one, change the other, and regenerate nothing:
// the fixture's expected values are reference numbers, not output of either.
//
// Seeded from snowmelt's scripts/atlas/geo.mjs and src/map/map-geo.js
// (andyed/snowmelt @ 0042cbc). What changed, and why:
//   - One metres-per-degree convention. A survey of five games found
//     110574, 110950, 111132, 111195 and 111320 m/deg in use, two of them
//     inside one shipped frame. Frames here default to the WGS84 ellipsoid
//     evaluated at the origin latitude, and record the model they used, so an
//     exporter and a runtime that both read the frame cannot disagree.
//   - A Frame carries a heading and an anchor, which covers the games'
//     rotated stage frames (mavericks toGame/toDem, flint3d reach frames)
//     as plain data that serializes to JSON.
//   - A Grid states its nodata, edge and registration rules instead of each
//     sampler picking one. The survey found about 18 bilinear samplers with
//     three edge rules and several that read nodata as 0 m.
//   - hillshade() no longer treats nodata as sea level, which drew cliffs
//     at every hole and coastline.
//   - pointAt and pointAtMile were the same function; there is one now,
//     over any monotone measure.

const RAD = Math.PI / 180;

// ── Constants ──────────────────────────────────────────────────────────────
export const WGS84_A = 6378137.0; // semi-major axis, m
export const WGS84_F = 1 / 298.257223563; // flattening
export const WGS84_E2 = WGS84_F * (2 - WGS84_F); // first eccentricity squared
export const EARTH_R = 6371008.8; // IUGG mean radius, m (sphere model)
export const M_PER_MILE = 1609.344;
export const M_PER_FOOT = 0.3048;
export const M_PER_NMI = 1852;

/**
 * Metres per degree of latitude and of longitude at `latDeg`.
 * model 'wgs84': meridional and prime-vertical radii of curvature.
 * model 'sphere': EARTH_R for both (cos-scaled for longitude).
 * Returns { lat, lon } in m/deg.
 */
export function metresPerDegree(latDeg, model = 'wgs84') {
  if (!Number.isFinite(latDeg)) throw new RangeError(`latitude must be finite, got ${latDeg}`);
  const phi = latDeg * RAD;
  if (model === 'sphere') return { lat: EARTH_R * RAD, lon: EARTH_R * RAD * Math.cos(phi) };
  if (model !== 'wgs84') throw new RangeError(`unknown earth model "${model}" (wgs84 | sphere)`);
  const s2 = Math.sin(phi) ** 2;
  const w = 1 - WGS84_E2 * s2;
  const meridional = (WGS84_A * (1 - WGS84_E2)) / w ** 1.5;
  const primeVertical = WGS84_A / Math.sqrt(w);
  return { lat: meridional * RAD, lon: primeVertical * Math.cos(phi) * RAD };
}

/** Great-circle distance in metres between [lon, lat] pairs (sphere, EARTH_R). */
export function haversine(a, b) {
  const dLat = (b[1] - a[1]) * RAD;
  const dLon = (b[0] - a[0]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Shortest signed longitude difference b - a in degrees, in (-180, 180].
 * Interpolating raw longitudes across the antimeridian goes the long way
 * round; this is the step to interpolate along instead.
 */
export function lonDelta(a, b) {
  let d = (b - a) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

// ── Frame ──────────────────────────────────────────────────────────────────
/**
 * A local tangent frame: equirectangular about `origin`, then rotated so the
 * frame's forward axis points along compass bearing `heading` (degrees
 * clockwise from north), then shifted so `anchor` (east, north metres) is
 * the frame's zero.
 *
 *   toLocal([lon, lat])   -> [east, north]        metres from origin
 *   toFrame([lon, lat])   -> [across, forward]    metres in the rotated frame
 *   localToFrame / frameToLocal convert between the two.
 *
 * `across` is positive to the right of forward unless xAxis is 'left'
 * (flint3d's reach frames put +x on river left). heading 0 with the default
 * axis gives across = east, forward = north.
 *
 * The east scale is exact only on the origin's parallel. Away from it,
 * relative distance error is up to about tan(lat)·Δlat (Δlat in radians):
 * at 37° N, 2e-4 at 1.5 km north or south of the origin (0.3 m), 2e-3 at
 * 15 km. For wider areas use a real projection (pyproj / proj4) and keep the
 * Frame for the rotation and anchor.
 */
export function makeFrame({ origin, heading = 0, anchor = [0, 0], xAxis = 'right', model = 'wgs84' } = {}) {
  if (!Array.isArray(origin) || !Number.isFinite(origin[0]) || !Number.isFinite(origin[1])) {
    throw new RangeError('frame origin must be [lon, lat] with finite numbers');
  }
  if (xAxis !== 'right' && xAxis !== 'left') throw new RangeError(`xAxis must be "right" or "left", got "${xAxis}"`);
  const k = metresPerDegree(origin[1], model);
  const t = heading * RAD;
  const fx = Math.sin(t); // forward unit vector in (east, north)
  const fy = Math.cos(t);
  const sx = xAxis === 'right' ? 1 : -1;
  const [ae, an] = anchor;

  const toLocal = (p) => [lonDelta(origin[0], p[0]) * k.lon, (p[1] - origin[1]) * k.lat];
  const toLonLat = (q) => [origin[0] + q[0] / k.lon, origin[1] + q[1] / k.lat];
  const localToFrame = (q) => {
    const e = q[0] - ae;
    const n = q[1] - an;
    // right of forward is (fy, -fx) in (east, north)
    return [sx * (e * fy - n * fx), e * fx + n * fy];
  };
  const frameToLocal = (f) => {
    const a = sx * f[0];
    return [ae + a * fy + f[1] * fx, an - a * fx + f[1] * fy];
  };
  return {
    origin: [origin[0], origin[1]],
    heading,
    anchor: [ae, an],
    xAxis,
    model,
    metresPerDegree: k,
    toLocal,
    toLonLat,
    localToFrame,
    frameToLocal,
    toFrame: (p) => localToFrame(toLocal(p)),
    fromFrame: (f) => toLonLat(frameToLocal(f)),
    toJSON: () => ({ origin: [origin[0], origin[1]], heading, anchor: [ae, an], xAxis, model }),
  };
}

/** Rebuild a frame from its toJSON() form. */
export const frameFromJSON = (j) => makeFrame(j);

/**
 * Fit an equirectangular projection of a [west, south, east, north] box into
 * a width × height viewport (px) with `pad` px margins. North is up.
 * metresPerPx is exact at the box's middle latitude.
 */
export function fitProjection(bbox, width, height, { pad = 24, model = 'wgs84' } = {}) {
  const [w, s, e, n] = bbox;
  if (![w, s, e, n, width, height].every(Number.isFinite) || !(n > s) || width <= 2 * pad || height <= 2 * pad) {
    throw new RangeError('fitProjection needs a finite bbox with north > south and a viewport larger than 2 × pad');
  }
  const k = metresPerDegree((s + n) / 2, model);
  const kx = k.lon / k.lat; // lon degrees drawn shorter by this factor
  const spanX = lonDelta(w, e) * kx || 360 * kx;
  const spanY = n - s;
  const scale = Math.min((width - 2 * pad) / spanX, (height - 2 * pad) / spanY); // px per degree of latitude
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  return {
    scale,
    metresPerPx: k.lat / scale,
    project: ([lon, lat]) => [offX + lonDelta(w, lon) * kx * scale, offY + (n - lat) * scale],
    unproject: ([x, y]) => [w + (x - offX) / (kx * scale), n - (y - offY) / scale],
  };
}

/** A "nice" scale-bar length (1, 2, 5 × 10^n) not longer than maxMetres. */
export function niceScaleLength(maxMetres) {
  if (!(maxMetres > 0) || !Number.isFinite(maxMetres)) return 0;
  const p = 10 ** Math.floor(Math.log10(maxMetres));
  for (const m of [5, 2, 1]) if (m * p <= maxMetres) return m * p;
  return p;
}

// ── Polylines ──────────────────────────────────────────────────────────────
/** Cumulative along-line distance (m) for a [lon, lat] polyline. */
export function cumulativeDistance(line) {
  const out = new Float64Array(line.length);
  for (let i = 1; i < line.length; i++) out[i] = out[i - 1] + haversine(line[i - 1], line[i]);
  return out;
}

/**
 * Point at measure `s` along a polyline, linearly interpolated. `measure` is
 * any non-decreasing array aligned with `line`: cumulative metres, river
 * miles, time. Clamps to the ends; extra coordinates (z, mile) interpolate too.
 */
export function pointAt(line, measure, s) {
  if (!line.length) return null;
  const last = line.length - 1;
  if (!(s > measure[0])) return line[0].slice();
  if (s >= measure[last]) return line[last].slice();
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (measure[mid] <= s) lo = mid; else hi = mid;
  }
  const t = (s - measure[lo]) / Math.max(1e-12, measure[hi] - measure[lo]);
  const a = line[lo];
  const b = line[hi];
  return a.map((v, i) => (i === 0 ? v + t * lonDelta(v, b[0]) : v + t * (b[i] - v)));
}

/** Slice a polyline between measures s0 < s1, endpoints interpolated. */
export function sliceLine(line, measure, s0, s1) {
  const out = [pointAt(line, measure, s0)];
  for (let i = 0; i < line.length; i++) if (measure[i] > s0 && measure[i] < s1) out.push(line[i]);
  out.push(pointAt(line, measure, s1));
  return out;
}

/**
 * Nearest point on a [lon, lat] polyline to `p`: { along, offset, index },
 * along in the units of `measure`, offset in metres. Projects about `p`.
 */
export function snapToLine(line, measure, p) {
  const f = makeFrame({ origin: p });
  let best = { along: measure[0] ?? 0, offset: Infinity, index: 0 };
  for (let i = 1; i < line.length; i++) {
    const a = f.toLocal(line[i - 1]);
    const b = f.toLocal(line[i]);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len2)) : 0;
    const d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    if (d < best.offset) best = { along: measure[i - 1] + t * (measure[i] - measure[i - 1]), offset: d, index: i - 1 };
  }
  return best;
}

/** Douglas–Peucker simplification in metres about the first vertex. Keeps endpoints. */
export function simplify(line, toleranceM) {
  if (line.length < 3) return line.slice();
  const f = makeFrame({ origin: line[0] });
  const pts = line.map(f.toLocal);
  const keep = new Uint8Array(line.length);
  keep[0] = 1;
  keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    const [ax, ay] = pts[i0];
    const dx = pts[i1][0] - ax;
    const dy = pts[i1][1] - ay;
    const len = Math.hypot(dx, dy) || 1e-12;
    let maxD = -1;
    let maxI = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > maxD) { maxD = d; maxI = i; }
    }
    if (maxD > toleranceM && maxI > 0) {
      keep[maxI] = 1;
      stack.push([i0, maxI], [maxI, i1]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

// ── Grid ───────────────────────────────────────────────────────────────────
export const PROVENANCE = Object.freeze(['measured', 'inferred', 'generated']);
const EDGES = ['nan', 'clamp'];
const NODATA = ['propagate', 'renormalize'];

/**
 * A regular grid of values. Rows run north to south (row 0 is the top).
 *
 *   transform: { x0, y0, dx, dy } in the grid's coordinate system (frame
 *     metres, or degrees when crs is 'lonlat'); dx, dy are positive spacings.
 *   registration: 'area' — values describe cells (GDAL PixelIsArea); x0, y0
 *     is the top-left corner of cell (0, 0), whose centre is at
 *     (x0 + ½dx, y0 − ½dy). 'point' — values sit on a lattice (PixelIsPoint);
 *     x0, y0 is sample (0, 0) itself, and nx points span (nx − 1)·dx.
 *   Missing values are NaN in memory. Encoded forms carry their own sentinel.
 *   provenance: 'measured' | 'inferred' | 'generated' — what a value is, not
 *     where the file came from (that is `source`).
 */
export function makeGrid({
  nx, ny, data, transform, registration = 'area', crs = null, unit = 'm', datum = null,
  provenance = 'measured', source = null,
}) {
  if (!(Number.isInteger(nx) && nx > 0 && Number.isInteger(ny) && ny > 0)) throw new RangeError('nx and ny must be positive integers');
  // Float32 by default (memory, GPU upload). A Float64Array stays Float64: derived
  // layers such as an eps-sloped fill need steps finer than Float32 keeps at
  // mountain elevations (about 2e-4 m at 4,000 m).
  const values = data instanceof Float64Array ? Float64Array.from(data)
    : data ? Float32Array.from(data) : new Float32Array(nx * ny).fill(NaN);
  if (values.length !== nx * ny) throw new RangeError(`data has ${values.length} values, expected nx × ny = ${nx * ny}`);
  const { x0, y0, dx, dy } = transform || {};
  if (![x0, y0, dx, dy].every(Number.isFinite) || !(dx > 0) || !(dy > 0)) throw new RangeError('transform needs finite x0, y0 and positive dx, dy');
  if (registration !== 'area' && registration !== 'point') throw new RangeError(`registration must be "area" or "point", got "${registration}"`);
  if (!PROVENANCE.includes(provenance)) throw new RangeError(`provenance must be one of ${PROVENANCE.join(', ')}`);
  return { nx, ny, data: values, transform: { x0, y0, dx, dy }, registration, crs, unit, datum, provenance, source };
}

/** Fractional (column, row) of coordinate (x, y), in sample-lattice units. */
export function gridIndex(grid, x, y) {
  const { x0, y0, dx, dy } = grid.transform;
  const half = grid.registration === 'area' ? 0.5 : 0;
  return [(x - x0) / dx - half, (y0 - y) / dy - half];
}

/** Coordinate (x, y) of lattice position (c, r). Inverse of gridIndex. */
export function gridCoord(grid, c, r) {
  const { x0, y0, dx, dy } = grid.transform;
  const half = grid.registration === 'area' ? 0.5 : 0;
  return [x0 + (c + half) * dx, y0 - (r + half) * dy];
}

/** Value at integer lattice (c, r), NaN outside. */
export function cellAt(grid, c, r) {
  if (c < 0 || r < 0 || c >= grid.nx || r >= grid.ny) return NaN;
  return grid.data[r * grid.nx + c];
}

/**
 * Bilinear sample at coordinate (x, y).
 *   edge: 'nan' (default) — NaN beyond the outermost sample centres.
 *         'clamp' — hold the edge value out to infinity.
 *   nodata: 'propagate' (default) — NaN if any of the four neighbours is NaN.
 *           'renormalize' — weight only the valid neighbours; NaN if none.
 * Neither default invents a value. Pick 'clamp' or 'renormalize' on purpose.
 */
export function sample(grid, x, y, { edge = 'nan', nodata = 'propagate' } = {}) {
  if (!EDGES.includes(edge)) throw new RangeError(`edge must be one of ${EDGES.join(', ')}`);
  if (!NODATA.includes(nodata)) throw new RangeError(`nodata must be one of ${NODATA.join(', ')}`);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return NaN;
  let [c, r] = gridIndex(grid, x, y);
  const maxC = grid.nx - 1;
  const maxR = grid.ny - 1;
  const eps = 1e-9;
  if (edge === 'clamp') {
    c = Math.max(0, Math.min(maxC, c));
    r = Math.max(0, Math.min(maxR, r));
  } else if (c < -eps || r < -eps || c > maxC + eps || r > maxR + eps) {
    return NaN;
  } else {
    c = Math.max(0, Math.min(maxC, c));
    r = Math.max(0, Math.min(maxR, r));
  }
  const c0 = Math.min(Math.floor(c), Math.max(0, maxC - 1));
  const r0 = Math.min(Math.floor(r), Math.max(0, maxR - 1));
  const c1 = Math.min(c0 + 1, maxC);
  const r1 = Math.min(r0 + 1, maxR);
  const tx = c - c0;
  const ty = r - r0;
  const v = [cellAt(grid, c0, r0), cellAt(grid, c1, r0), cellAt(grid, c0, r1), cellAt(grid, c1, r1)];
  const w = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
  let sum = 0;
  let wsum = 0;
  for (let i = 0; i < 4; i++) {
    if (w[i] === 0) continue;
    if (!Number.isFinite(v[i])) {
      if (nodata === 'propagate') return NaN;
      continue;
    }
    sum += w[i] * v[i];
    wsum += w[i];
  }
  return wsum > 0 ? sum / wsum : NaN;
}

/**
 * Surface gradient per cell: { gx, gy } in grid units per metre (rise per
 * metre east and north), from a grid whose dx, dy are metres. Central
 * differences, one-sided at the edges and beside nodata. A nodata cell, or
 * one with no valid neighbour on an axis, is NaN in both arrays: there is no
 * honest gradient to report there.
 */
export function gradient(grid, { exaggeration = 1 } = {}) {
  const { nx, ny, data } = grid;
  const { dx, dy } = grid.transform;
  const gx = new Float64Array(nx * ny);
  const gy = new Float64Array(nx * ny);
  const at = (c, r) => (c < 0 || r < 0 || c >= nx || r >= ny ? NaN : data[r * nx + c]);
  const diff = (lo, mid, hi, step) => {
    if (Number.isFinite(lo) && Number.isFinite(hi)) return (hi - lo) / (2 * step);
    if (Number.isFinite(hi)) return (hi - mid) / step;
    if (Number.isFinite(lo)) return (mid - lo) / step;
    return NaN;
  };
  for (let r = 0; r < ny; r++) {
    for (let c = 0; c < nx; c++) {
      const i = r * nx + c;
      const z = data[i];
      let ex = NaN;
      let ey = NaN;
      if (Number.isFinite(z)) {
        ex = exaggeration * diff(at(c - 1, r), z, at(c + 1, r), dx); // east
        ey = exaggeration * diff(at(c, r + 1), z, at(c, r - 1), dy); // north (rows run south)
        if (!Number.isFinite(ex) || !Number.isFinite(ey)) ex = ey = NaN;
      }
      gx[i] = ex;
      gy[i] = ey;
    }
  }
  return { gx, gy };
}

/**
 * Hillshade, 0..1 per cell, from a grid whose dx, dy are metres. Sun at
 * compass `azimuth` (315 = north-west) and `altitude` degrees; `exaggeration`
 * multiplies relief. NaN wherever gradient() is NaN: the caller paints holes
 * as holes, not as cliffs to sea level.
 */
export function hillshade(grid, { azimuth = 315, altitude = 45, exaggeration = 1 } = {}) {
  const { gx, gy } = gradient(grid, { exaggeration });
  const az = azimuth * RAD;
  const zen = (90 - altitude) * RAD;
  // light direction in (east, north, up)
  const lx = Math.sin(zen) * Math.sin(az);
  const ly = Math.sin(zen) * Math.cos(az);
  const lz = Math.cos(zen);
  const out = new Float32Array(gx.length);
  for (let i = 0; i < gx.length; i++) {
    if (!Number.isFinite(gx[i])) { out[i] = NaN; continue; }
    // surface normal (-gx, -gy, 1), normalised, dotted with the light
    const v = (-gx[i] * lx - gy[i] * ly + lz) / Math.hypot(gx[i], gy[i], 1);
    out[i] = Math.max(0, Math.min(1, v));
  }
  return out;
}

// ── Heightfield encoding ───────────────────────────────────────────────────
// One on-disk form: little-endian Int16, row 0 north, value = raw·scale +
// offset, raw −32768 is nodata. The JSON header carries everything a reader
// needs, so no reader hardcodes a divisor. Gzip is the caller's business
// (node:zlib, DecompressionStream, Python gzip): the bytes are the contract.
export const HEIGHTFIELD_FORMAT = 'muriel.heightfield/1';
export const INT16_NODATA = -32768;

/**
 * Encode a grid as { header, bytes }. `scale` is the vertical step in the
 * grid's unit (0.01 = cm); `offset` defaults to the midpoint of the data
 * range so the span uses the Int16 range evenly. Throws when a value does
 * not fit, rather than clamping it silently.
 */
export function encodeHeightfield(grid, { scale = 0.01, offset = null } = {}) {
  if (!(scale > 0)) throw new RangeError('scale must be positive');
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of grid.data) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const off = offset ?? (Number.isFinite(lo) ? Math.round((lo + hi) / 2 / scale) * scale : 0);
  const bytes = new Uint8Array(grid.data.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < grid.data.length; i++) {
    const v = grid.data[i];
    let raw = INT16_NODATA;
    if (Number.isFinite(v)) {
      raw = Math.round((v - off) / scale);
      if (raw <= INT16_NODATA || raw > 32767) {
        throw new RangeError(`value ${v} at index ${i} does not fit Int16 with scale ${scale}, offset ${off}; use a coarser scale`);
      }
    }
    view.setInt16(i * 2, raw, true);
  }
  const { nx, ny, transform, registration, crs, unit, datum, provenance, source } = grid;
  const header = {
    format: HEIGHTFIELD_FORMAT, dtype: 'int16le', nx, ny, scale, offset: off, nodata: INT16_NODATA,
    transform, registration, crs, unit, datum, provenance, source,
    range: Number.isFinite(lo) ? [lo, hi] : null,
  };
  return { header, bytes };
}

/** Decode { header, bytes } (bytes: Uint8Array or ArrayBuffer) back to a grid. */
export function decodeHeightfield(header, bytes) {
  if (header?.format !== HEIGHTFIELD_FORMAT) throw new RangeError(`not a ${HEIGHTFIELD_FORMAT} header`);
  const buf = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  const n = header.nx * header.ny;
  if (buf.byteLength !== n * 2) throw new RangeError(`expected ${n * 2} bytes, got ${buf.byteLength}`);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const raw = view.getInt16(i * 2, true);
    data[i] = raw === header.nodata ? NaN : raw * header.scale + header.offset;
  }
  const { nx, ny, transform, registration, crs, unit, datum, provenance, source } = header;
  return makeGrid({ nx, ny, data, transform, registration, crs, unit, datum, provenance, source });
}

// muriel.geo_layers — layers derived from a geo Grid: slope, aspect,
// contour lines, depression fill and flow accumulation. Zero dependencies.
//
// The JavaScript half of muriel/geo_layers.py; both are held to
// tests/fixtures/geo-layers-parity.json. Every function takes a Grid from
// muriel/geo.mjs and honours its NaN-is-nodata rule: nothing here reads a
// hole as 0 m.
//
// Sources and what changed:
//   - contours() replaces snowmelt src/map/map-geo.js contourSegments(),
//     which returned loose segments and broke saddles on a fixed diagonal.
//     Here the segments are stitched into polylines in the grid's own
//     coordinates, and saddles are decided by the cell's centre value.
//   - fillDepressions() and flowAccumulation() are ported from icemelt
//     src/proto/drip-melt.js (poolLevels, flowAccumulation,
//     flowAccumulationMFD). Changes: 8-connected priority-flood (Barnes et
//     al. 2014) so a D8 route cannot leak through a diagonal the fill never
//     saw; drops divided by true neighbour distance from dx, dy instead of
//     1 and 1.414, which assumed square cells; nodata cells are outlets, not
//     NaN entries in a sort comparator; ties broken by cell index so the JS
//     and Python orders agree.

import { gradient, makeGrid, gridCoord } from './geo.mjs';

const DEG = 180 / Math.PI;

const derive = (grid, data, extra = {}) => makeGrid({
  nx: grid.nx, ny: grid.ny, data, transform: grid.transform, registration: grid.registration,
  crs: grid.crs, datum: grid.datum, source: grid.source, unit: grid.unit, provenance: grid.provenance, ...extra,
});

/** Slope in degrees (0 flat, 90 vertical). NaN where gradient() is NaN. */
export function slope(grid, { exaggeration = 1 } = {}) {
  const { gx, gy } = gradient(grid, { exaggeration });
  const out = new Float64Array(gx.length);
  for (let i = 0; i < gx.length; i++) out[i] = Number.isFinite(gx[i]) ? Math.atan(Math.hypot(gx[i], gy[i])) * DEG : NaN;
  return derive(grid, out, { unit: 'deg' });
}

/**
 * Aspect: the compass bearing a slope faces (the downhill direction), in
 * degrees clockwise from north, [0, 360). NaN on exact flats, where no
 * direction exists, and wherever gradient() is NaN.
 */
export function aspect(grid) {
  const { gx, gy } = gradient(grid);
  const out = new Float64Array(gx.length);
  for (let i = 0; i < gx.length; i++) {
    if (!Number.isFinite(gx[i]) || (gx[i] === 0 && gy[i] === 0)) { out[i] = NaN; continue; }
    const b = Math.atan2(-gx[i], -gy[i]) * DEG;
    out[i] = b < 0 ? b + 360 : b;
  }
  return derive(grid, out, { unit: 'deg' });
}

// ── Contours ───────────────────────────────────────────────────────────────
/**
 * Contour lines at each of `levels`, stitched into polylines.
 *
 * Returns [{ level, lines: [{ points: [[x, y], ...], closed }] }] with points
 * in the grid's coordinate system (the same x, y that sample() takes). A
 * lattice cell with a nodata corner is skipped, so a line ends at a hole or
 * at the grid edge (closed: false) instead of running along a false 0 m.
 * A corner exactly at the level counts as above it. Saddles take the
 * reading their centre (mean of the four corners) supports. Lines are not
 * oriented; ordering is deterministic and identical in geo_layers.py.
 */
export function contours(grid, levels) {
  const list = Array.isArray(levels) ? levels : [levels];
  return list.map((level) => {
    if (!Number.isFinite(level)) throw new RangeError(`contour level must be finite, got ${level}`);
    return { level, lines: contourLevel(grid, level) };
  });
}

/** Evenly spaced levels: every `interval` from the first multiple at or above the minimum. */
export function contourLevels(grid, interval, { base = 0 } = {}) {
  if (!(interval > 0)) throw new RangeError('interval must be positive');
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of grid.data) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) return [];
  const out = [];
  for (let k = Math.ceil((lo - base) / interval); base + k * interval <= hi; k++) out.push(base + k * interval);
  return out;
}

function contourLevel(grid, level) {
  const { nx, ny, data } = grid;
  const at = (c, r) => data[r * nx + c];
  // edge keys: horizontal edge (c,r)-(c+1,r) = 2(r·nx + c); vertical (c,r)-(c,r+1) = 2(r·nx + c) + 1
  const H = (c, r) => 2 * (r * nx + c);
  const V = (c, r) => 2 * (r * nx + c) + 1;
  const points = new Map(); // edge key -> [col, row] fractional lattice position
  const adj = new Map(); // edge key -> [edge keys]
  const cross = (key, c0, r0, c1, r1) => {
    if (!points.has(key)) {
      const a = at(c0, r0);
      const b = at(c1, r1);
      const t = a === b ? 0.5 : (level - a) / (b - a);
      points.set(key, [c0 + t * (c1 - c0), r0 + t * (r1 - r0)]);
    }
    return key;
  };
  const link = (p, q) => {
    if (!adj.has(p)) adj.set(p, []);
    if (!adj.has(q)) adj.set(q, []);
    adj.get(p).push(q);
    adj.get(q).push(p);
  };
  for (let r = 0; r < ny - 1; r++) {
    for (let c = 0; c < nx - 1; c++) {
      const a = at(c, r); // top-left
      const b = at(c + 1, r); // top-right
      const e = at(c + 1, r + 1); // bottom-right
      const d = at(c, r + 1); // bottom-left
      if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(d) && Number.isFinite(e))) continue;
      const A = a >= level;
      const B = b >= level;
      const E = e >= level;
      const D = d >= level;
      const top = A !== B ? cross(H(c, r), c, r, c + 1, r) : -1;
      const right = B !== E ? cross(V(c + 1, r), c + 1, r, c + 1, r + 1) : -1;
      const bottom = D !== E ? cross(H(c, r + 1), c, r + 1, c + 1, r + 1) : -1;
      const left = A !== D ? cross(V(c, r), c, r, c, r + 1) : -1;
      const hit = [top, right, bottom, left].filter((k) => k >= 0);
      if (hit.length === 2) {
        link(hit[0], hit[1]);
      } else if (hit.length === 4) {
        // Saddle: cut off the corners whose state differs from the centre's.
        const centre = (a + b + d + e) / 4 >= level;
        if (A !== centre) link(top, left); // cut off top-left
        if (B !== centre) link(top, right);
        if (E !== centre) link(right, bottom);
        if (D !== centre) link(bottom, left);
      }
    }
  }
  return stitch(grid, points, adj);
}

function stitch(grid, points, adj) {
  const lines = [];
  const keys = [...adj.keys()].sort((p, q) => p - q);
  const take = (from, to) => {
    const list = adj.get(from);
    list.splice(list.indexOf(to), 1);
    const back = adj.get(to);
    back.splice(back.indexOf(from), 1);
  };
  const walk = (start) => {
    const path = [start];
    let cur = start;
    while (adj.get(cur).length) {
      const next = adj.get(cur)[0];
      take(cur, next);
      path.push(next);
      cur = next;
      if (cur === start) break;
    }
    const closed = path.length > 2 && path[path.length - 1] === start;
    const pts = [];
    for (const k of path) {
      const [c, r] = points.get(k);
      const p = gridCoord(grid, c, r);
      const last = pts[pts.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
    }
    if (pts.length >= 2) lines.push({ points: pts, closed });
  };
  for (const k of keys) if (adj.get(k).length === 1) walk(k); // open lines first, from their lower key
  for (const k of keys) if (adj.get(k).length) walk(k); // then rings
  return lines;
}

// ── Hydrology ──────────────────────────────────────────────────────────────
// A binary min-heap on (value, index), so equal heights pop in index order
// and the JS and Python fills visit cells in the same sequence.
function makeHeap(capacity) {
  const hv = new Float64Array(capacity);
  const hi = new Int32Array(capacity);
  let size = 0;
  const less = (i, j) => hv[i] < hv[j] || (hv[i] === hv[j] && hi[i] < hi[j]);
  const swap = (i, j) => {
    const v = hv[i]; hv[i] = hv[j]; hv[j] = v;
    const k = hi[i]; hi[i] = hi[j]; hi[j] = k;
  };
  return {
    get size() { return size; },
    push(v, k) {
      let c = size++;
      hv[c] = v; hi[c] = k;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (!less(c, p)) break;
        swap(c, p);
        c = p;
      }
    },
    pop() {
      const out = [hv[0], hi[0]];
      size--;
      hv[0] = hv[size]; hi[0] = hi[size];
      let c = 0;
      for (;;) {
        const l = 2 * c + 1;
        const r = l + 1;
        let m = c;
        if (l < size && less(l, m)) m = l;
        if (r < size && less(r, m)) m = r;
        if (m === c) break;
        swap(m, c);
        c = m;
      }
      return out;
    },
  };
}

const NEIGHBOURS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]; // [dc, dr]

/**
 * Fill depressions by priority-flood (Barnes, Lehman & Mulla 2014), 8-connected.
 * Water leaves the grid at its outer edge and into any nodata cell, so a sea
 * or a hole drains what borders it. Returns { grid, raised }: the filled
 * surface, Float64 (provenance 'inferred' when any value changed, since the
 * water level is a model, not a survey), and the count of cells that sat
 * below their spill level (eps nudges on flats are not counted).
 * `eps` > 0 gives filled flats a slope of eps per step toward their outlet,
 * so flowAccumulation can route across them.
 */
export function fillDepressions(grid, { eps = 0 } = {}) {
  if (!(eps >= 0)) throw new RangeError('eps must be >= 0');
  const { nx, ny } = grid;
  const N = nx * ny;
  const z = Float64Array.from(grid.data);
  const done = new Uint8Array(N);
  const heap = makeHeap(N);
  const valid = (c, r) => c >= 0 && r >= 0 && c < nx && r < ny && Number.isFinite(z[r * nx + c]);
  for (let r = 0; r < ny; r++) {
    for (let c = 0; c < nx; c++) {
      const k = r * nx + c;
      if (!Number.isFinite(z[k])) { done[k] = 1; continue; }
      let outlet = c === 0 || r === 0 || c === nx - 1 || r === ny - 1;
      for (const [dc, dr] of NEIGHBOURS) if (!outlet && !valid(c + dc, r + dr)) outlet = true;
      if (outlet) { done[k] = 1; heap.push(z[k], k); }
    }
  }
  let raised = 0;
  let changed = false;
  while (heap.size) {
    const [v, k] = heap.pop();
    const c = k % nx;
    const r = (k - c) / nx;
    for (const [dc, dr] of NEIGHBOURS) {
      const qc = c + dc;
      const qr = r + dr;
      if (qc < 0 || qr < 0 || qc >= nx || qr >= ny) continue;
      const q = qr * nx + qc;
      if (done[q]) continue;
      done[q] = 1;
      if (z[q] < v + eps) {
        if (z[q] < v) raised++;
        z[q] = v + eps;
        changed = true;
      }
      heap.push(z[q], q);
    }
  }
  return { grid: derive(grid, z, changed ? { provenance: 'inferred' } : {}), raised };
}

/**
 * Flow accumulation: how many cells' worth of water reach each cell.
 *   method 'd8' — all of a cell's water goes to its steepest-descent
 *     neighbour (O'Callaghan & Mark 1984).
 *   method 'mfd' — water splits among all lower neighbours in proportion to
 *     (drop / distance)^p (Freeman 1991, who used p = 1.1; icemelt's drip
 *     trail used p = 4 for tight channels). Streams can split around an island.
 * Route on a fillDepressions(…, { eps > 0 }) surface or water stops in pits
 * and on flats. `source` (array, one value per cell) sets what each cell
 * contributes; default 1. Neighbour distances use dx, dy. Nodata cells
 * neither give nor take. Returns a grid in 'cells' (or the source's unit
 * per cell), provenance 'inferred'.
 */
export function flowAccumulation(grid, { method = 'd8', p = 1.1, source = null } = {}) {
  if (method !== 'd8' && method !== 'mfd') throw new RangeError(`method must be "d8" or "mfd", got "${method}"`);
  const { nx, ny, data } = grid;
  const { dx, dy } = grid.transform;
  const N = nx * ny;
  if (source && source.length !== N) throw new RangeError(`source has ${source.length} values, expected ${N}`);
  const order = [];
  for (let k = 0; k < N; k++) if (Number.isFinite(data[k])) order.push(k);
  order.sort((a, b) => data[b] - data[a] || a - b); // high to low, ties by index
  const acc = new Float64Array(N).fill(NaN);
  for (const k of order) acc[k] = source ? source[k] : 1;
  const dist = NEIGHBOURS.map(([dc, dr]) => Math.hypot(dc * dx, dr * dy));
  const w = new Float64Array(8);
  const to = new Int32Array(8);
  for (const k of order) {
    const c = k % nx;
    const r = (k - c) / nx;
    let m = 0;
    let best = -1;
    let bestDrop = 0;
    let total = 0;
    for (let j = 0; j < 8; j++) {
      const qc = c + NEIGHBOURS[j][0];
      const qr = r + NEIGHBOURS[j][1];
      if (qc < 0 || qr < 0 || qc >= nx || qr >= ny) continue;
      const q = qr * nx + qc;
      const zq = data[q];
      if (!Number.isFinite(zq)) continue;
      const drop = (data[k] - zq) / dist[j];
      if (!(drop > 0)) continue;
      if (method === 'd8') {
        if (drop > bestDrop) { bestDrop = drop; best = q; }
      } else {
        const wt = drop ** p;
        w[m] = wt; to[m] = q; m++; total += wt;
      }
    }
    if (method === 'd8') {
      if (best >= 0) acc[best] += acc[k];
    } else if (total > 0) {
      for (let j = 0; j < m; j++) acc[to[j]] += acc[k] * (w[j] / total);
    }
  }
  return derive(grid, acc, { unit: source ? `${grid.unit}·cells` : 'cells', provenance: 'inferred' });
}

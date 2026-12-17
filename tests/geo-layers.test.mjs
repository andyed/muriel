// muriel/geo_layers.mjs against tests/fixtures/geo-layers-parity.json
// (tests/test_geo_layers.py reads the same file and also cross-checks this
// module through tests/geo_layers_dump.mjs). Run: node --test tests/geo-layers.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { makeGrid } from '../muriel/geo.mjs';
import { slope, aspect, contours, contourLevels, fillDepressions, flowAccumulation } from '../muriel/geo_layers.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/geo-layers-parity.json', import.meta.url), 'utf8'));
const tol = fx.tolerance;
const gridOf = (spec) => makeGrid({ ...spec, data: spec.data.map((v) => (v === null ? NaN : v)) });
const close = (a, b, msg) => {
  if (b === null) return assert.ok(Number.isNaN(a), `${msg}: expected NaN, got ${a}`);
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${b}, got ${a}`);
};

test('slope and aspect of known planes', () => {
  for (const c of fx.slope_aspect) {
    const g = gridOf(c.grid);
    close(slope(g).data[4], c.slope, `${c.why} slope`);
    close(aspect(g).data[4], c.aspect, `${c.why} aspect`);
    assert.equal(slope(g).unit, 'deg');
  }
  const holed = gridOf({ ...fx.slope_aspect[0].grid, data: [0, 1, 2, 0, null, 2, 0, 1, 2] });
  assert.ok(Number.isNaN(slope(holed).data[4]) && Number.isNaN(aspect(holed).data[4]));
});

test('contours are stitched, saddle-aware and stop at holes', () => {
  for (const c of fx.contours) {
    const [{ level, lines }] = contours(gridOf(c.grid), c.level);
    assert.equal(level, c.level);
    assert.equal(lines.length, c.lines.length, c.why);
    lines.forEach((line, i) => {
      assert.equal(line.closed, c.lines[i].closed, `${c.why} closed`);
      assert.equal(line.points.length, c.lines[i].points.length, `${c.why} point count`);
      line.points.forEach((p, j) => {
        close(p[0], c.lines[i].points[j][0], `${c.why} line ${i} pt ${j} x`);
        close(p[1], c.lines[i].points[j][1], `${c.why} line ${i} pt ${j} y`);
      });
    });
  }
  assert.throws(() => contours(gridOf(fx.contours[0].grid), NaN), RangeError);
});

test('contourLevels steps through the data range', () => {
  const g = gridOf(fx.fill.grid); // 2..10
  assert.deepEqual(contourLevels(g, 4), [4, 8]);
  assert.deepEqual(contourLevels(g, 4, { base: 2 }), [2, 6, 10]);
  assert.deepEqual(contourLevels(gridOf({ ...fx.fill.grid, data: new Array(25).fill(null) }), 1), []);
});

test('fillDepressions fills the bowl to its notch and marks the result inferred', () => {
  const g = gridOf(fx.fill.grid);
  const { grid, raised } = fillDepressions(g);
  assert.equal(raised, fx.fill.raised);
  fx.fill.expect.forEach((v, i) => close(grid.data[i], v, `cell ${i}`));
  assert.equal(grid.provenance, 'inferred');
  assert.equal(g.provenance, 'measured', 'input untouched');
  // eps slopes the flat toward the notch: every floor cell above the spill, none equal
  const sloped = fillDepressions(g, { eps: 1e-3 }).grid;
  const floor = [6, 7, 8, 11, 12, 13, 16, 17, 18].map((i) => sloped.data[i]);
  assert.ok(floor.every((v) => v > 8), 'floor above the notch');
  assert.ok(sloped.data[7] < sloped.data[17], 'cells nearer the notch sit lower');
  // a nodata cell is an outlet: the pit next to it drains instead of filling
  const holed = gridOf({ ...fx.fill.grid, data: fx.fill.grid.data.map((v, i) => (i === 13 ? null : v)) });
  close(fillDepressions(holed).grid.data[12], 2, 'pit beside a hole stays at 2');
  // high terrain keeps eps: Float64 output
  const alpine = makeGrid({ ...fx.fill.grid, data: fx.fill.grid.data.map((v) => v + 4000) });
  const a = fillDepressions(alpine, { eps: 1e-4 }).grid.data;
  assert.ok(a[7] > 4008 && a[7] < a[17], 'eps survives at 4,000 m');
});

test('flowAccumulation routes D8 west down a plane and conserves water in MFD', () => {
  const g = gridOf(fx.flow.grid);
  const d8 = flowAccumulation(g).data;
  fx.flow.d8.forEach((v, i) => close(d8[i], v, `d8 cell ${i}`));
  for (const p of [1.1, 4]) {
    const mfd = flowAccumulation(g, { method: 'mfd', p }).data;
    close(mfd[0] + mfd[3] + mfd[6], fx.flow.total, `mfd p=${p} reaches the west column`);
    close(mfd[0], mfd[6], 'north-south symmetry');
  }
  const src = flowAccumulation(g, { source: new Array(9).fill(2) });
  assert.equal(src.data[0], 6);
  assert.equal(src.unit, 'm·cells');
  // anisotropic cells: with dy 10x dx, D8 still goes west (drop/dist favours the short axis)
  const wide = makeGrid({ ...fx.flow.grid, transform: { x0: 0, y0: 30, dx: 1, dy: 10 } });
  fx.flow.d8.forEach((v, i) => close(flowAccumulation(wide).data[i], v, `wide d8 ${i}`));
  assert.throws(() => flowAccumulation(g, { method: 'dinf' }), RangeError);
});

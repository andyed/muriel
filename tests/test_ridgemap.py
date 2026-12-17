"""muriel.spatial.ridgemap with nodata and with a muriel.geo Grid."""

import math
import re

import pytest

from muriel.geo import Grid
from muriel.layout import BBox
from muriel.spatial import SpatialError, ridgemap

NAN = math.nan
CV = BBox(0, 0, 400, 300)


def polylines(svg):
    return re.findall(r'<polyline points="([^"]+)"[^>]*data-row="(\d+)"', svg)


def test_holes_break_the_ridge_instead_of_crashing():
    f = [[0, 1, 2, 3, 4], [1, NAN, 3, 4, 5], [2, 3, 4, 5, 100]]
    rm = ridgemap(f, CV)
    r = rm.ridges[1]
    assert [len(s) for s in r.segments] == [1, 3]
    assert len(r.points) == 4
    svg = rm.svg()
    assert "nan" not in svg.lower()
    rows = [row for _, row in polylines(svg)]
    # row 1's lone first sample has no extent; its three-sample run draws once
    assert rows.count("0") == 1 and rows.count("1") == 1 and rows.count("2") == 1


def test_value_range_ignores_nodata():
    rm = ridgemap([[NAN, 1, 2], [3, math.inf, 5]], CV)
    assert rm.value_range == (1.0, 5.0)


def test_no_finite_sample_is_an_error_unless_range_given():
    with pytest.raises(SpatialError, match="no finite"):
        ridgemap([[NAN, NAN], [NAN, NAN]], CV)
    rm = ridgemap([[NAN, NAN], [NAN, NAN]], CV, vmin=0, vmax=1)
    assert all(r.segments == () for r in rm.ridges)


def test_hole_free_rows_keep_one_segment_equal_to_points():
    rm = ridgemap([[0, 1, 2], [2, 1, 0]], CV)
    for r in rm.ridges:
        assert r.segments == (r.points,)


def test_occlusion_fill_only_under_data():
    rm = ridgemap([[0, 1, NAN, 3, 4]], CV)
    svg = rm.svg()
    assert svg.count("<polygon") == 2
    assert rm.svg(fill=None).count("<polygon") == 0


def test_grid_input_reads_rows_north_first():
    data = [0, 1, 2, 10, 11, NAN]   # 3 wide, 2 high; south row has a hole
    g = Grid(nx=3, ny=2, transform={"x0": 0, "y0": 2, "dx": 1, "dy": 1}, data=data)
    from_grid = ridgemap(g, CV)
    from_rows = ridgemap([[0, 1, 2], [10, 11, NAN]], CV)
    assert from_grid.ridges == from_rows.ridges
    assert from_grid.field_shape == (2, 3)
    assert [len(s) for s in from_grid.ridges[1].segments] == [2]

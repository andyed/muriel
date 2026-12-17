"""
muriel.geo_layers — layers derived from a ``muriel.geo.Grid``: slope, aspect,
contour lines, depression fill and flow accumulation. Pure stdlib.

The Python half of ``muriel/geo_layers.mjs``; both are held to
``tests/fixtures/geo-layers-parity.json``. Every function honours the Grid's
NaN-is-nodata rule: nothing here reads a hole as 0 m. The JS module's header
lists sources (snowmelt's ``contourSegments``, icemelt's drip-melt hydrology)
and what changed.

Usage::

    from muriel.geo import Grid
    from muriel.geo_layers import contours, contour_levels, fill_depressions, flow_accumulation

    for c in contours(dem, contour_levels(dem, 50)):
        for line in c["lines"]:
            draw(line["points"], closed=line["closed"])

    filled, raised = fill_depressions(dem, eps=1e-3)
    streams = flow_accumulation(filled, method="mfd", p=4)

Pure Python costs about a second per million cells per pass; fine for bake
scripts, not for per-frame work.
"""

from __future__ import annotations

import heapq
import math
from typing import Iterable, List, Optional, Sequence, Tuple, Union

from .geo import Grid, gradient

__all__ = ["slope", "aspect", "contours", "contour_levels", "fill_depressions", "flow_accumulation"]

DEG = 180 / math.pi
NEIGHBOURS = ((-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1))  # (dc, dr)


def _derive(grid: Grid, data: List[float], **over) -> Grid:
    kw = dict(nx=grid.nx, ny=grid.ny, transform=grid.transform, registration=grid.registration,
              crs=grid.crs, unit=grid.unit, datum=grid.datum, provenance=grid.provenance, source=grid.source)
    kw.update(over)
    return Grid(data=data, **kw)


def slope(grid: Grid, exaggeration: float = 1.0) -> Grid:
    """Slope in degrees (0 flat, 90 vertical). NaN where ``gradient`` is NaN."""
    gx, gy = gradient(grid, exaggeration)
    out = [math.atan(math.hypot(a, b)) * DEG if math.isfinite(a) else math.nan for a, b in zip(gx, gy)]
    return _derive(grid, out, unit="deg")


def aspect(grid: Grid) -> Grid:
    """Compass bearing a slope faces (downhill), degrees clockwise from north,
    in [0, 360). NaN on exact flats and wherever ``gradient`` is NaN."""
    gx, gy = gradient(grid)
    out = []
    for a, b in zip(gx, gy):
        if not math.isfinite(a) or (a == 0 and b == 0):
            out.append(math.nan)
            continue
        bearing = math.atan2(-a, -b) * DEG
        out.append(bearing + 360 if bearing < 0 else bearing)
    return _derive(grid, out, unit="deg")


# ── Contours ─────────────────────────────────────────────────────────────
def contours(grid: Grid, levels: Union[float, Iterable[float]]) -> List[dict]:
    """Contour lines at each level, stitched into polylines.

    Returns ``[{'level': v, 'lines': [{'points': [(x, y), ...], 'closed': bool}]}]``
    in the grid's coordinates. Cells with a nodata corner are skipped, so lines
    end at holes and edges. A corner exactly at the level counts as above it;
    saddles follow their centre value. Ordering matches ``geo_layers.mjs``.
    """
    level_list = [levels] if isinstance(levels, (int, float)) else list(levels)
    out = []
    for level in level_list:
        if not math.isfinite(level):
            raise ValueError(f"contour level must be finite, got {level!r}")
        out.append({"level": level, "lines": _contour_level(grid, level)})
    return out


def contour_levels(grid: Grid, interval: float, base: float = 0.0) -> List[float]:
    """Every ``interval`` from the first multiple (offset by ``base``) at or above the minimum."""
    if not interval > 0:
        raise ValueError("interval must be positive")
    finite = [v for v in grid.data if math.isfinite(v)]
    if not finite:
        return []
    lo, hi = min(finite), max(finite)
    out = []
    k = math.ceil((lo - base) / interval)
    while base + k * interval <= hi:
        out.append(base + k * interval)
        k += 1
    return out


def _contour_level(grid: Grid, level: float) -> list:
    nx, ny, data = grid.nx, grid.ny, grid.data
    isf = math.isfinite
    points: dict = {}
    adj: dict = {}

    def at(c: int, r: int) -> float:
        return data[r * nx + c]

    def cross(key: int, c0: int, r0: int, c1: int, r1: int) -> int:
        if key not in points:
            a, b = at(c0, r0), at(c1, r1)
            t = 0.5 if a == b else (level - a) / (b - a)
            points[key] = (c0 + t * (c1 - c0), r0 + t * (r1 - r0))
        return key

    def link(p: int, q: int) -> None:
        adj.setdefault(p, []).append(q)
        adj.setdefault(q, []).append(p)

    for r in range(ny - 1):
        for c in range(nx - 1):
            a, b, e, d = at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)
            if not (isf(a) and isf(b) and isf(d) and isf(e)):
                continue
            A, B, E, D = a >= level, b >= level, e >= level, d >= level
            top = cross(2 * (r * nx + c), c, r, c + 1, r) if A != B else -1
            right = cross(2 * (r * nx + c + 1) + 1, c + 1, r, c + 1, r + 1) if B != E else -1
            bottom = cross(2 * ((r + 1) * nx + c), c, r + 1, c + 1, r + 1) if D != E else -1
            left = cross(2 * (r * nx + c) + 1, c, r, c, r + 1) if A != D else -1
            hit = [k for k in (top, right, bottom, left) if k >= 0]
            if len(hit) == 2:
                link(hit[0], hit[1])
            elif len(hit) == 4:
                centre = (a + b + d + e) / 4 >= level
                if A != centre:
                    link(top, left)
                if B != centre:
                    link(top, right)
                if E != centre:
                    link(right, bottom)
                if D != centre:
                    link(bottom, left)

    lines = []

    def walk(start: int) -> None:
        path = [start]
        cur = start
        while adj[cur]:
            nxt = adj[cur][0]
            adj[cur].remove(nxt)
            adj[nxt].remove(cur)
            path.append(nxt)
            cur = nxt
            if cur == start:
                break
        closed = len(path) > 2 and path[-1] == start
        pts: List[Tuple[float, float]] = []
        for k in path:
            p = grid.coord(*points[k])
            if not pts or pts[-1] != p:
                pts.append(p)
        if len(pts) >= 2:
            lines.append({"points": pts, "closed": closed})

    keys = sorted(adj)
    for k in keys:
        if len(adj[k]) == 1:
            walk(k)
    for k in keys:
        if adj[k]:
            walk(k)
    return lines


# ── Hydrology ────────────────────────────────────────────────────────────
def fill_depressions(grid: Grid, eps: float = 0.0) -> Tuple[Grid, int]:
    """Priority-flood fill (Barnes, Lehman & Mulla 2014), 8-connected. Water
    leaves at the outer edge and into nodata cells. Returns ``(filled, raised)``:
    provenance becomes 'inferred' when any value changed; ``raised`` counts
    cells that sat below their spill level. ``eps`` > 0 slopes filled flats
    toward their outlet so ``flow_accumulation`` can route across them."""
    if not eps >= 0:
        raise ValueError("eps must be >= 0")
    nx, ny = grid.nx, grid.ny
    z = list(grid.data)
    done = bytearray(nx * ny)
    heap: list = []

    def valid(c: int, r: int) -> bool:
        return 0 <= c < nx and 0 <= r < ny and math.isfinite(z[r * nx + c])

    for r in range(ny):
        for c in range(nx):
            k = r * nx + c
            if not math.isfinite(z[k]):
                done[k] = 1
                continue
            outlet = c == 0 or r == 0 or c == nx - 1 or r == ny - 1
            if not outlet:
                outlet = any(not valid(c + dc, r + dr) for dc, dr in NEIGHBOURS)
            if outlet:
                done[k] = 1
                heapq.heappush(heap, (z[k], k))
    raised, changed = 0, False
    while heap:
        v, k = heapq.heappop(heap)
        c, r = k % nx, k // nx
        for dc, dr in NEIGHBOURS:
            qc, qr = c + dc, r + dr
            if not (0 <= qc < nx and 0 <= qr < ny):
                continue
            q = qr * nx + qc
            if done[q]:
                continue
            done[q] = 1
            if z[q] < v + eps:
                if z[q] < v:
                    raised += 1
                z[q] = v + eps
                changed = True
            heapq.heappush(heap, (z[q], q))
    over = {"provenance": "inferred"} if changed else {}
    return _derive(grid, z, **over), raised


def flow_accumulation(grid: Grid, method: str = "d8", p: float = 1.1,
                      source: Optional[Sequence[float]] = None) -> Grid:
    """How many cells' worth of water reach each cell.

    ``method='d8'``: all water to the steepest-descent neighbour (O'Callaghan
    & Mark 1984). ``'mfd'``: split among lower neighbours by (drop/distance)^p
    (Freeman 1991 used p = 1.1; icemelt's drip trail used 4). Route on a
    ``fill_depressions(..., eps > 0)`` surface. Distances use dx, dy; nodata
    neither gives nor takes. Provenance 'inferred'.
    """
    if method not in ("d8", "mfd"):
        raise ValueError(f'method must be "d8" or "mfd", got "{method}"')
    nx, ny, data = grid.nx, grid.ny, grid.data
    dx, dy = grid.transform["dx"], grid.transform["dy"]
    n = nx * ny
    if source is not None and len(source) != n:
        raise ValueError(f"source has {len(source)} values, expected {n}")
    order = sorted((k for k in range(n) if math.isfinite(data[k])), key=lambda k: (-data[k], k))
    acc = [math.nan] * n
    for k in order:
        acc[k] = float(source[k]) if source is not None else 1.0
    dist = [math.hypot(dc * dx, dr * dy) for dc, dr in NEIGHBOURS]
    for k in order:
        c, r = k % nx, k // nx
        best, best_drop, total = -1, 0.0, 0.0
        shares = []
        for j, (dc, dr) in enumerate(NEIGHBOURS):
            qc, qr = c + dc, r + dr
            if not (0 <= qc < nx and 0 <= qr < ny):
                continue
            q = qr * nx + qc
            zq = data[q]
            if not math.isfinite(zq):
                continue
            drop = (data[k] - zq) / dist[j]
            if not drop > 0:
                continue
            if method == "d8":
                if drop > best_drop:
                    best_drop, best = drop, q
            else:
                wt = drop ** p
                shares.append((q, wt))
                total += wt
        if method == "d8":
            if best >= 0:
                acc[best] += acc[k]
        elif total > 0:
            for q, wt in shares:
                acc[q] += acc[k] * (wt / total)
    unit = f"{grid.unit}·cells" if source is not None else "cells"
    return _derive(grid, acc, unit=unit, provenance="inferred")

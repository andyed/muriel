"""muriel.geo_heightfield against the "heightfield" cases in tests/fixtures/geo-parity.json."""

import json
import math
from pathlib import Path

import pytest

from muriel import geo_heightfield as hf
from muriel.geo import Grid

FX = json.loads((Path(__file__).parent / "fixtures" / "geo-parity.json").read_text())["heightfield"]


def grid_of(spec, data=None):
    s = dict(spec)
    s["data"] = [math.nan if v is None else v for v in (spec["data"] if data is None else data)]
    return Grid(**s)


def test_cases_encode_to_fixture_bytes_and_back():
    for c in FX["cases"]:
        header, data = hf.encode_heightfield(grid_of(c["spec"]), **c["opts"])
        assert data.hex() == c["hex"], c["name"]
        back = hf.decode_heightfield(json.loads(json.dumps(header)), data)
        for got, want in zip(back.data, c.get("decoded", c["spec"]["data"])):
            assert (want is None and math.isnan(got)) or abs(got - want) <= 1e-9, c["name"]


def test_v1_header_decodes():
    c = FX["cases"][0]
    v1 = {"format": hf.HEIGHTFIELD_FORMAT_V1, "nx": 2, "ny": 2, "scale": 0.01, "offset": 0, "nodata": -32768,
          "transform": c["spec"]["transform"]}
    back = hf.decode_heightfield(v1, bytes.fromhex(c["hex"]))
    for got, want in zip(back.data, c["spec"]["data"]):
        assert (math.isnan(got) and want is None) or abs(got - want) <= 1e-9


def test_decode_table_matches_glacier_futures():
    header = {"format": hf.HEIGHTFIELD_FORMAT, "dtype": "uint8", "transfer": "square", "scale": 430.29,
              "offset": 0, "nx": 1, "ny": 1, "transform": {"x0": 0, "y0": 1, "dx": 1, "dy": 1}}
    assert hf.decode_table(header) == [(v / 255) ** 2 * 430.29 for v in range(256)]


def test_bands_and_refusals():
    spec = FX["cases"][2]["spec"]
    a, b = grid_of(spec), grid_of(spec, [min(v + 1, 6561.5) for v in spec["data"]])
    header, data = hf.encode_heightfield([a, b], dtype="uint16le", scale=0.1, offset=8,
                                         axes=[{"name": "scenario", "values": ["low", "high"]}])
    assert header["bands"] == 2 and len(data) == 16
    da, db = hf.decode_bands(header, data)
    assert abs((db.data[2] - da.data[2]) - 1) < 1e-9
    with pytest.raises(ValueError, match="no nodata code"):
        hf.encode_heightfield(grid_of(spec, [None, 1, 2, 3]), dtype="uint16le")
    with pytest.raises(ValueError, match="unsigned"):
        hf.encode_heightfield(grid_of(spec), dtype="int16le", transfer="square")
    with pytest.raises(ValueError, match="nodata code"):
        hf.encode_heightfield(grid_of(spec, [0, 1, 2, 3]), dtype="uint8", scale=1, offset=0, nodata=3)
    header, data = hf.encode_heightfield(grid_of(spec, [None, 1, 2, 3]), dtype="uint8", scale=1, offset=0, nodata=255)
    assert math.isnan(hf.decode_heightfield(header, data).data[0])

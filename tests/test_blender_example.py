"""Offline checks for the optional rider example. No game or Blender required."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

EXAMPLE = (Path(__file__).resolve().parents[1] / "plugins/muriel/skills/compose"
           / "examples/blender/check_rider.py")
spec = importlib.util.spec_from_file_location("check_rider", EXAMPLE)
rider = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rider)


def fixture():
    # A strip of triangles with one active joint per vertex.
    return {
        "position": [v for i in range(19) for v in (i, i % 2, 0)],
        "skinIndex": [v for i in range(19) for v in (i, 0, 0, 0)],
        "skinWeight": [1, 0, 0, 0] * 19,
        "triangles": [[i, i+1, i+2] for i in range(0, 17, 2)] + [[1, 2, 3], [3, 4, 5]],
    }


class RiderTest(unittest.TestCase):
    def test_report(self):
        self.assertEqual(rider.inspect_mesh(fixture()), {
            "vertices": 19, "triangles": 11, "slots": 11, "joints": 19,
            "extent_m": [18, 1, 0],
        })

    def test_broken_buffers(self):
        for key, value, error in [
            ("position", float("nan"), "positions"),
            ("skinIndex", -1, "joint index"),
            ("skinIndex", 19, "joint index"),
            ("skinIndex", 1, "unused joints"),
            ("skinWeight", 0.75, "weight sum"),
            ("skinWeight", -0.25, "invalid skin weight"),
            ("triangles", [0, 1], "incomplete"),
            ("triangles", [0, 1, 19], "vertex index"),
            ("triangles", [0, 0, 1], "repeated"),
            ("triangles", [0, 1, 2] * 8000, "exceed"),
        ]:
            with self.subTest(key=key, value=str(value)[:20]):
                mesh = fixture()
                mesh[key][0] = value
                with self.assertRaisesRegex(ValueError, error):
                    rider.inspect_mesh(mesh)
        for key in fixture():
            mesh = fixture()
            mesh[key].pop()
            with self.subTest(key=key), self.assertRaises(ValueError):
                rider.inspect_mesh(mesh)

    def test_bake_needs_fresh_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            driver, body = root / rider.DRIVER, root / rider.BODY
            driver.parent.mkdir()
            body.parent.mkdir()
            driver.write_text("# fixture", encoding="utf8")
            body.write_text(json.dumps(fixture()), encoding="utf8")
            with patch.object(subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, "did not produce"):
                    rider.rebuild(root, "blender")
                args, options = run.call_args
                self.assertTrue(options["check"])
                self.assertNotEqual(options["cwd"], root)
                self.assertEqual(Path(args[0][-1]), options["cwd"] / rider.DRIVER)
                self.assertFalse(options["cwd"].exists())
            self.assertEqual(json.loads(body.read_bytes()), fixture())

    def test_cli_rejects_a_different_valid_bake(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            body = root / rider.BODY
            body.parent.mkdir()
            body.write_text(json.dumps(fixture()), encoding="utf8")
            other = root / "other.json"
            other.write_text(json.dumps(fixture(), indent=2), encoding="utf8")
            error = io.StringIO()
            argv = ["check_rider", tmp, "--blender", sys.executable]
            with patch.object(sys, "argv", argv), contextlib.redirect_stderr(error), \
                    patch.object(subprocess, "check_output", return_value="Blender 5.3.1"), \
                    patch.object(rider, "rebuild", return_value=rider.inspect_file(other)), \
                    self.assertRaises(SystemExit) as failure:
                rider.main()
            self.assertEqual(failure.exception.code, 1)
            self.assertIn("bake differs", error.getvalue())


if __name__ == "__main__":
    unittest.main()

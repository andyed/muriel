"""Inspect El Niño's delivered rider. Only --blender runs the project's trusted bake."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

BODY = Path("src/surfer-body.json")
DRIVER = Path("scripts/build-surfer.py")
JOINTS, SLOTS, BUDGET = 19, 11, 8000


def require(condition, message):
    if not condition:
        raise ValueError(message)


def numbers(values):
    return all(type(x) in (int, float) and math.isfinite(x) for x in values)


def indices(values, limit):
    return all(type(x) is int and 0 <= x < limit for x in values)


def inspect_mesh(data):
    """Check the flat, Y-up metre buffers before the host constructs a mesh."""
    require(isinstance(data, dict), "expected a JSON object")
    for key in ("position", "skinIndex", "skinWeight", "triangles"):
        require(isinstance(data.get(key), list), f"missing or invalid array: {key}")
    pos, joints, weights = data["position"], data["skinIndex"], data["skinWeight"]
    groups = data["triangles"]
    count, remainder = divmod(len(pos), 3)
    require(count and not remainder and numbers(pos), "expected finite XYZ positions")
    require(len(joints) == len(weights) == count * 4, "need four influences per vertex")
    require(indices(joints, JOINTS), "invalid joint index")
    require(numbers(weights) and all(0 <= w <= 1 for w in weights), "invalid skin weight")
    for i in range(0, len(weights), 4):
        require(abs(sum(weights[i:i+4]) - 1) < 1e-5, f"weight sum at vertex {i//4}")
    require(len(groups) == SLOTS, f"expected {SLOTS} material slots")
    used = set()
    faces = 0
    for slot, group in enumerate(groups):
        require(isinstance(group, list) and group and len(group) % 3 == 0,
                f"empty or incomplete triangles in slot {slot}")
        require(indices(group, count), f"invalid vertex index in slot {slot}")
        for i in range(0, len(group), 3):
            tri = group[i:i+3]
            require(len(set(tri)) == 3, f"repeated index in slot {slot}, triangle {i//3}")
            used.update(tri)
        faces += len(group) // 3
    require(faces <= BUDGET, f"{faces} triangles exceed {BUDGET}")
    active = {joint for i, joint in enumerate(joints) if weights[i] > 0 and i//4 in used}
    require(len(active) == JOINTS, f"unused joints: {sorted(set(range(JOINTS)) - active)}")
    return dict(vertices=count, triangles=faces, slots=len(groups), joints=len(active),
                extent_m=[round(max(pos[i::3]) - min(pos[i::3]), 6) for i in range(3)])


def inspect_file(path):
    payload = path.read_bytes()
    mesh = inspect_mesh(json.loads(payload))
    return dict(mesh, bytes=len(payload), sha256=hashlib.sha256(payload).hexdigest())


def rebuild(root, blender):
    # The self-contained driver writes relative to its own path. Never stage the
    # existing mesh, so a zero exit with no export cannot pass on stale bytes.
    with tempfile.TemporaryDirectory(prefix="rider-") as tmp:
        stage = Path(tmp)
        (stage / DRIVER).parent.mkdir()
        (stage / BODY).parent.mkdir()
        shutil.copyfile(root / DRIVER, stage / DRIVER)
        subprocess.run([blender, "--background", "--factory-startup", "--disable-autoexec",
                        "--python-exit-code", "1", "--python", str(stage / DRIVER)],
                       check=True, cwd=stage, stdout=sys.stderr)
        require((stage / BODY).is_file(), f"Blender did not produce {BODY}")
        return inspect_file(stage / BODY)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="local El Niño checkout")
    parser.add_argument("--blender", help="Blender executable for a trusted rebuild and byte comparison")
    args = parser.parse_args()
    try:
        report = inspect_file(args.project / BODY)
        if args.blender:
            executable = shutil.which(args.blender)
            require(executable, f"Blender executable not found: {args.blender}")
            executable = str(Path(executable).resolve())
            version = subprocess.check_output([executable, "--version"], text=True)
            require(version.startswith("Blender "), "expected Blender version information")
            report["blender"] = version.splitlines()[0]
            fresh = rebuild(args.project, executable)
            require(report["sha256"] == fresh["sha256"],
                    f"bake differs: {fresh['sha256']} vs project file {report['sha256']}")
            report["identical_rebuild"] = True
        print(json.dumps(report, sort_keys=True))
    except (OSError, ValueError, OverflowError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"rider check failed: {error}\n")


if __name__ == "__main__":
    main()

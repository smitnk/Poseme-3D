"""Rebuild the offline PoseMe KayKit motion library. See README.md."""

import argparse
import csv
import hashlib
import json
import struct
import zipfile
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.spatial.transform import Slerp


def glb(b):
    ln = struct.unpack_from("<I", b, 12)[0]
    js = json.loads(b[20 : 20 + ln])
    blob = b[28 + ln :]

    def read(n):
        a = js["accessors"][n]
        assert a["componentType"] == 5126
        v = js["bufferViews"][a["bufferView"]]
        offset = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        w = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
        return np.ndarray(
            (a["count"], w),
            np.float32,
            blob,
            offset=offset,
            strides=(v.get("byteStride", 4 * w), 4),
        ).astype(float)

    return js, read


def all_animations(f):
    for path in f.namelist():
        if not ("/Rig_Medium/" in path and path.endswith(".glb")):
            continue
        js, read = glb(f.read(path))
        nodes = js["nodes"]
        for a in js["animations"]:
            tracks = {}
            for item in a["channels"]:
                sam = a["samplers"][item["sampler"]]
                assert sam["interpolation"] == "LINEAR"
                t = item["target"]
                tracks[(nodes[t["node"]]["name"], t["path"])] = (
                    read(sam["input"]).ravel(),
                    read(sam["output"]),
                )
            yield a["name"], path, nodes, tracks, max(t[-1] for t, s in tracks.values())


def rest_of(nodes):
    parent = {i: k for k, n in enumerate(nodes) for i in n.get("children", [])}
    ind = {n.get("name"): i for i, n in enumerate(nodes)}
    local = [R.from_quat(n.get("rotation", [0, 0, 0, 1])) for n in nodes]
    pos = np.array([n.get("translation", [0, 0, 0]) for n in nodes])

    def rest(i):
        return (rest(parent[i]) * local[i]) if i in parent else local[i]

    def relative(i):
        return (relative(parent[i]) + rest(parent[i]).apply(pos[i])) if i in parent else pos[i]

    return {
        s: (rest(parent[i]) if i in parent else R.identity(), local[i], rest(i), relative(i))
        for s, i in ind.items()
    }


HERE = Path(__file__).resolve().parent
SHA = "65882f31f905ad2e953819648a59287cdeab8f623908d5ef701971d3758be20f"
LINKS = [
    ("Hips", "hips", None),
    ("Spine", "spine", "Hips"),
    ("Chest", "chest", "Spine"),
    ("Head", "head", "Chest"),
]
for side in "LR":
    tag = "." + side.lower()
    LINKS.extend(
        [
            ("UpperArm" + side, "upperarm" + tag, "Chest"),
            ("Forearm" + side, "lowerarm" + tag, "UpperArm" + side),
            ("Hand" + side, "hand" + tag, "Forearm" + side),
            ("Thigh" + side, "upperleg" + tag, "Hips"),
            ("Shin" + side, "lowerleg" + tag, "Thigh" + side),
            ("Foot" + side, "foot" + tag, "Shin" + side),
            ("Toes" + side, "toes" + tag, "Foot" + side),
        ]
    )


def convert(nodes, tracks, duration, air):
    # Keep every source frame at 30 Hz for short moves, uniformly resample longer ones.
    samples = np.linspace(0, duration, min(60, max(3, round(duration * 30) + 1)))
    rest = rest_of(nodes)
    pos, rot = {}, {}

    def compute(i, p=None):
        node = nodes[i]
        name = node["name"]
        t, v = tracks.get(
            (name, "translation"), ([0], np.array([node.get("translation", [0, 0, 0])]))
        )
        x = np.column_stack([np.interp(samples, t, r) for r in v.T])
        t, v = tracks.get(
            (name, "rotation"), ([0], np.array([node.get("rotation", [0, 0, 0, 1])]))
        )
        q = (
            Slerp(t, R.from_quat(v))(np.clip(samples, t[0], t[-1]))
            if len(v) > 1
            else R.from_quat(np.repeat(v, len(samples), axis=0))
        )
        if p is None:
            pos[name], rot[name] = x, q
        else:
            pos[name] = pos[p] + rot[p].apply(x)
            rot[name] = rot[p] * q
        for c in node.get("children", []):
            compute(c, name)

    compute(next(i for i, n in enumerate(nodes) if n.get("name") == "root"))
    # Express each world rotation relative to source bind. Align arm/leg rest axes
    # to a canonical straight T pose; preserve the original wrist and foot rest.
    axes = {}
    for side, sign in ((".l", 1), (".r", -1)):
        for bone, child, x in [
            ("upperarm", "lowerarm", [sign, 0, 0]),
            ("lowerarm", "wrist", [sign, 0, 0]),
            ("upperleg", "lowerleg", [0, -1, 0]),
            ("lowerleg", "foot", [0, -1, 0]),
        ]:
            y = rest[child + side][3] - rest[bone + side][3]
            axes[bone + side] = R.align_vectors(y / np.linalg.norm(y), x)[0]
    world = {}
    local = {}
    for key, name, parent in LINKS:
        world[key] = rot[name] * rest[name][2].inv() * axes.get(name, R.identity())
        delta = world[parent].inv() * world[key] if parent else world[key]
        q = delta.as_quat()
        if q[0, 3] < 0:
            q[0] *= -1
        for i in range(1, len(q)):
            if np.dot(q[i - 1], q[i]) < 0:
                q[i] *= -1
        local[key] = q
    # Remove all root travel. For aerial moves only, preserve source minimum
    # foot/toe clearance, scaled to the studio's normalized 1.9-unit stature.
    h = np.zeros(len(samples))
    if air:
        clearance = np.min(
            [pos[n][:, 1] - rest[n][3][1] for n in ("foot.l", "foot.r", "toes.l", "toes.r")],
            axis=0,
        )
        h = np.maximum(0.0, clearance) * 1.9 / 1.67
    return local, world, h


def rows():
    for l in (HERE / "selection.txt").read_text().splitlines():
        if not l or l.startswith("#"):
            continue
        if l.startswith("["):
            category = l[1:-1]
            continue
        i, action, pose = l.split("|")
        yield int(i), category, action, pose


def compact(v):
    a = np.round(v, 5)
    a[a == 0] = 0
    return a.tolist()


def freeze(key, world, h, previous):
    # Measure full-body and upper-body posture differences in rotation matrices
    # to avoid quaternion sign ambiguity. Favor visible gestures over wrist twists.
    feats = []
    for n, weight in [
        ("Hips", 0.6),
        ("Chest", 0.8),
        ("Head", 0.7),
        ("UpperArmL", 1.0),
        ("UpperArmR", 1.0),
        ("ForearmL", 0.85),
        ("ForearmR", 0.85),
        ("HandL", 0.4),
        ("HandR", 0.4),
        ("ThighL", 0.75),
        ("ThighR", 0.75),
        ("ShinL", 0.65),
        ("ShinR", 0.65),
    ]:
        feats.append(world[n].as_matrix().reshape(len(h), -1) * weight)
    v = np.column_stack(feats)
    t = np.linspace(0, 1, len(v))
    motion = np.linalg.norm(v - v.mean(axis=0), axis=1)
    salience = motion / max(1.0e-9, motion.max())
    if previous:
        distances = np.linalg.norm(v[:, None, :] - np.array(previous)[None, :, :], axis=2).min(
            axis=1
        )
        novelty = np.minimum(1.0, distances / 3.3)
    else:
        novelty = np.ones_like(t)
    score = 0.6 * novelty + 0.4 * salience + 0.12 * np.sin(np.pi * t)
    # Highlight the contact, apex, or transition of these particular source actions.
    if key in (42, 44, 98):
        score += 0.58 * t
    if key == 81:
        y = world["ForearmL"].apply([1, 0, 0])[:, 1] + world["ForearmR"].apply([-1, 0, 0])[:, 1]
        score += 0.65 * y
    if key in (1, 70, 71):
        score += 0.65 * h / max(0.01, h.max())
    if key in (73, 74):
        score -= 0.5 * h / max(0.01, h.max())
    if key in (11, 22, 26, 31, 32):
        score += 0.55 * t
    if key in (34, 35):
        score += 0.35 * (1 - t)
    if key in (86, 89, 82):
        score += 0.3 * t
    if key in (88, 91, 84):
        score += 0.3 * (1 - t)
    idx = int(np.argmax(score))
    # Curator picks: preserve readable movement accents, never synthesize a pose.
    idx = {
        81: 14,
        74: 9,
        86: 11,
        88: 14,
        82: 39,
        84: 25,
        22: 7,
        26: 7,
        31: 22,
        32: 22,
        36: 29,
        37: 12,
        55: 19,
        11: 6,
        19: 15,
        18: 13,
    }.get(key, idx)
    previous.append(v[idx])
    return idx


def build(path, dest):
    assert hashlib.sha256(path.read_bytes()).hexdigest() == SHA, (
        "Get the free 1.1 pack; source ordering is version-specific."
    )
    with zipfile.ZipFile(path) as f:
        animations = list(all_animations(f))
    assert len(animations) == 139
    prior = []
    pack = []
    manifest = []
    signatures = set()
    stills = set()
    loops = 0
    for idx, category, action, pose in rows():
        source, path, nodes, tracks, dur = animations[idx]
        assert dur > 0.3 and 0 < len(action) <= 40 and 0 < len(pose) <= 40
        local, world, h = convert(nodes, tracks, dur, idx in (1, 70, 71, 73, 74))
        index = freeze(idx, world, h, prior)
        frames = [{} for _ in h]
        for key, q in local.items():
            for frame, val in zip(frames, compact(q)):
                frame[key] = val
        for frame, dy in zip(frames, compact(h)):
            if dy > 0:
                frame["lift"] = dy
        seam = max(
            np.rad2deg((R.from_quat(q[0]).inv() * R.from_quat(q[-1])).magnitude())
            for q in local.values()
        )
        loop = bool(seam < 5 and abs(h[0] - h[-1]) < 0.01)
        loops += int(loop)
        item = {
            "name": action,
            "category": category,
            "source": "KayKit/" + source,
            "poseName": pose,
            "poseIndex": index,
            "duration": round(float(dur), 6),
            "loop": loop,
            "frames": frames,
        }
        assert len({json.dumps(x) for x in frames}) >= 3
        assert all(
            abs(np.linalg.norm(v) - 1) < 2e-5
            for frame in frames
            for k, v in frame.items()
            if k != "lift"
        )
        signatures.add(hashlib.sha256(json.dumps(frames).encode()).digest())
        stills.add(json.dumps(frames[index]))
        pack.append(item)
        manifest.append(
            [
                action,
                pose,
                source,
                Path(path).name,
                item["duration"],
                len(frames),
                index,
                round(index * float(dur) / (len(h) - 1), 6),
                loop,
            ]
        )
    assert len(signatures) == len(stills) == len(pack) == 110
    for k in ("source", "name", "poseName"):
        assert len({p[k].lower() for p in pack}) == 110
    with (HERE / "clips.csv").open("w", newline="") as out:
        w = csv.writer(out, lineterminator="\n")
        w.writerow(
            [
                "Action",
                "Pose",
                "Original track",
                "Source GLB",
                "Seconds",
                "Samples",
                "Pose index (zero-based)",
                "Time in original (s)",
                "Loop",
            ]
        )
        w.writerows(manifest)
    with dest.open("w") as out:
        out.write(
            "// KayKit Character Animations 1.1, Kay Lousberg (CC0 1.0). Rebuild: tools/kaykit/README.md\n"
        )
        out.write("export const motionPack = [\n")
        for p in pack:
            out.write(json.dumps(p, separators=(",", ":"), allow_nan=False) + ",\n")
        out.write("];\n")
    print(
        f"{len(pack)} source clips / {len(pack)} poses / {sum(len(x['frames']) for x in pack)} samples / {loops} seamless loops / {dest.stat().st_size} bytes"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument(
        "--out",
        type=Path,
        default=HERE.parent.parent / "app/src/main/assets/web/motion-pack.js",
    )
    args = parser.parse_args()
    build(args.archive, args.out)

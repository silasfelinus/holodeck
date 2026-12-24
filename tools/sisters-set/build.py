"""Packs one sister's separate parts into the light GLB that stands in the hall, plus her makeup.

    python build.py PARTS.json OUT_DIR        (run where `npm i meshoptimizer` was done)

PARTS names the files garment-fit.py and face-kit.py made, her clips, where each wig sits and how
many triangles each part may keep (README.md). The skin of the front of her face is baked into one
sharp picture; each makeup, the freckles and the tattoo are clear pictures to lay over it. Body
sliders (shape.py) go into the parts they move. Hair is packed apart, by wig.py. Hidden skin is
already gone. Nothing generated is kept here.
"""
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import binary_dilation, distance_transform_edt
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

here = Path(__file__).parent
sys.path.insert(0, str(Path(__file__).parent))
import shape as body_shape

spec = importlib.util.spec_from_file_location("face_kit", here.parent / "face-kit.py")
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)
fit = kit.fit
KINDS = {"POSITION": ("VEC3", 5126), "NORMAL": ("VEC3", 5126), "TEXCOORD_0": ("VEC2", 5126), "COLOR_0": ("VEC4", 5126),
         "JOINTS_0": ("VEC4", 5123), "WEIGHTS_0": ("VEC4", 5126)}


class Part:
    """A mesh out of any of the files: attributes, faces and morphs as arrays."""

    def __init__(self, glb, index=0):
        mesh = glb.doc["meshes"][index]
        primitive = mesh["primitives"][0]
        self.glb, self.name, self.material = glb, mesh.get("name", ""), glb.doc["materials"][primitive["material"]]
        self.at = {key: glb.read(value).astype(float) for key, value in primitive["attributes"].items() if key in KINDS}
        self.faces = glb.read(primitive["indices"]).reshape(-1, 3).astype(int)
        names = mesh.get("extras", {}).get("targetNames", [])
        self.turns = {}      # how the normals go with a morph, where that is known
        self.morphs = {name: glb.read(target["POSITION"]).astype(float) for name, target in zip(names, primitive.get("targets", []))}

    def picture(self):
        source = self.glb.doc["textures"][self.material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]
        return Image.open(io.BytesIO(self.glb.view(self.glb.doc["images"][source]["bufferView"])))

    def keep(self, faces):
        """Only these faces, and only the vertices they use."""
        used, back = np.unique(faces, return_inverse=True)
        out = object.__new__(Part)
        out.__dict__.update(self.__dict__, faces=back.reshape(-1, 3), at={k: v[used] for k, v in self.at.items()},
                            morphs={k: v[used] for k, v in self.morphs.items()}, turns={k: v[used] for k, v in self.turns.items()}, used=used)
        return out


def lighten(part, target, lock=None, error=0.02):
    """Fewer triangles on the same vertices."""
    if len(part.faces) <= target:
        return part
    with tempfile.TemporaryDirectory() as folder:
        def put(kind, values, dtype):
            (Path(folder) / f"m.{kind}").write_bytes(np.ascontiguousarray(values, dtype).tobytes())
        put("faces", part.faces, "<u4")
        put("points", part.at["POSITION"], "<f4")
        put("extra", np.c_[part.at["NORMAL"], part.at["TEXCOORD_0"]], "<f4")
        put("lock", np.zeros(len(part.at["POSITION"])) if lock is None else lock, "u1")
        subprocess.run(["node", str(here / "simplify.mjs"), folder, "m", str(target), str(error)], check=True)
        faces = np.frombuffer((Path(folder) / "m.out").read_bytes(), "<u4").reshape(-1, 3).astype(int)
    return part.keep(faces)


def bake(points, faces, depth, uv, texture, size, base=None):
    """Draw faces into a picture by their 0..1 `points`, coloured from `texture`; the nearest wins."""
    texture = np.asarray(texture.convert("RGB"), float)
    high, wide = texture.shape[:2]
    out = np.zeros((size, size, 3)) if base is None else base
    near = np.full((size, size), -np.inf)
    for face in faces:
        spot = points[face] * size - 0.5
        low, top = np.floor(spot.min(0)).astype(int).clip(0), np.ceil(spot.max(0)).astype(int).clip(max=size - 1)
        a, b, c = spot
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9 or (top < low).any():
            continue
        x, y = np.meshgrid(np.arange(low[0], top[0] + 1), np.arange(low[1], top[1] + 1))
        v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
        w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
        share = np.stack([1 - v - w, v, w], -1)
        z = share @ depth[face]
        hit = (share > -0.02).all(-1) & (z > near[y, x])
        if not hit.any():
            continue
        spots = (share[hit] @ uv[face]) * [wide, high] - 0.5
        cell = np.floor(spots).astype(int)
        part = spots - cell
        def pixel(dx, dy):
            return texture[(cell[:, 1] + dy).clip(0, high - 1), (cell[:, 0] + dx).clip(0, wide - 1)]
        s, t = part[:, :1], part[:, 1:]
        out[y[hit], x[hit]] = (pixel(0, 0) * (1 - s) + pixel(1, 0) * s) * (1 - t) + (pixel(0, 1) * (1 - s) + pixel(1, 1) * s) * t
        near[y[hit], x[hit]] = z[hit]
    return out, np.isfinite(near)


def bleed(colors, known):
    """Carry the edge colours outwards, so nothing dark shows at the seams."""
    _, (row, column) = distance_transform_edt(~known, return_indices=True)
    return Image.fromarray(colors[row, column].clip(0, 255).round().astype("uint8"))


def retint(picture, body, color):
    """The plain grey of the base top, where the outfit leaves it in view, in a colour of the outfit's own."""
    pixels = np.asarray(picture, float)
    size = pixels.shape[0]
    uv = body.at["TEXCOORD_0"]
    _, ours = bake(uv, body.faces, np.zeros(len(uv)), uv, Image.new("RGB", (4, 4)), size)
    ours = binary_dilation(ours, iterations=8)   # the picture runs a little past each patch's edge
    spread = pixels.max(-1) - pixels.min(-1)
    grey = (1 - kit.smooth(spread, 14, 30)) * ours
    light = pixels.mean(-1)
    usual = np.median(light[grey > 0.9])
    tint = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)])
    dyed = tint * (light / usual).clip(0.5, 1.5)[..., None]
    return Image.fromarray((pixels * (1 - grey[..., None]) + dyed * grey[..., None]).clip(0, 255).round().astype("uint8"))


def firm(face, marks, head):
    """The front of the face turns with the head. The rig ties half of it to the neck, and then the teeth show through a cheek."""
    hinge, chin, points = np.array(marks["jawHinge"], float), marks["chin"], face.at["POSITION"]
    hold = kit.smooth(points[:, 1], chin - 0.02, chin + 0.012) * kit.smooth(points[:, 2], hinge[2] - 0.02, hinge[2] + 0.02)
    hold = np.maximum(hold, kit.smooth(points[:, 1], hinge[1] - 0.01, hinge[1] + 0.03))
    joints, weights = face.at["JOINTS_0"].astype(int), face.at["WEIGHTS_0"] / face.at["WEIGHTS_0"].sum(1, keepdims=True)
    weights = weights * (1 - hold[:, None])
    rows = np.arange(len(points))
    # Her head bone's own place in the list, or the lightest one's if she has none there.
    slot = np.where((joints == head).any(1), (joints == head).argmax(1), weights.argmin(1))
    joints[rows, slot] = np.where(hold > 0, head, joints[rows, slot])
    weights[rows, slot] += hold
    face.at["JOINTS_0"], face.at["WEIGHTS_0"] = joints, weights


def cropped(face, body, shape, marks, plan, bone):
    """Hair cut close: the scalp again, a finger's width further out, down to a hairline."""
    out = []
    brow = max(p[1] for line in marks["brows"] for p in line)
    crown = plan["crown"]
    for part in (face, body):
        points, normals = part.at["POSITION"], fit.unit(part.at["NORMAL"])
        side = np.abs(points[:, 0] - shape.mid)
        # Round the head from the forehead (0) past the temple and over the ear to the nape (180).
        turn = np.degrees(np.arctan2(side, points[:, 2] - bone[2] - 0.02))
        up, down = crown - brow, brow - marks["chin"]
        line = brow + PchipInterpolator([0, 40, 62, 76, 88, 112, 135, 180], [0.46 * up, 0.40 * up, 0.12 * up, -0.22 * down, 0.05 * up, -0.02 * down, -0.5 * down, -0.62 * down])(turn)
        height = kit.smooth(points[:, 1] - line, 0, 0.012)
        faces = part.faces[(height[part.faces] > 0).any(1)]
        if not len(faces):
            continue
        cap = part.keep(faces)
        cap.at = {k: v for k, v in cap.at.items() if k != "TEXCOORD_0"}
        cap.at["POSITION"] = points[cap.used] + normals[cap.used] * (height[cap.used] * 0.007 - 0.0015)[:, None]
        grain = np.random.default_rng(5).uniform(0.5, 0.75, len(cap.used))
        cap.at["COLOR_0"] = np.c_[np.repeat(grain[:, None], 3, 1), np.ones(len(grain))]
        cap.morphs, cap.turns = {}, {}
        out.append(cap)
    count = np.cumsum([0] + [len(p.at["POSITION"]) for p in out])
    whole = object.__new__(Part)
    whole.at = {k: np.vstack([p.at[k] for p in out]) for k in ("POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0")}
    whole.faces, whole.morphs, whole.turns = np.vstack([p.faces + n for p, n in zip(out, count)]), {}, {}
    return whole


def webp(picture, **how):
    data = io.BytesIO()
    picture.save(data, "WEBP", method=6, **how)
    return data.getvalue()


def main(plan_path, out_dir):
    plan_path, out_dir = Path(plan_path), Path(out_dir)
    plan = json.loads(plan_path.read_text())
    root, slug, keep = plan_path.parent, plan["slug"], plan["triangles"]
    load = lambda name: fit.Glb(root / plan[name])
    figure, rig = load("face"), load("rig")
    body, face, mouth = (Part(figure, i) for i in range(3))
    marks = json.loads((root / plan["landmarks"]).read_text())
    skin = body.picture().convert("RGB")
    joints = [figure.doc["nodes"][j]["name"] for j in figure.doc["skins"][0]["joints"]]
    head = joints.index("Head")

    firm(face, marks, head)

    # Sliders: read on the undressed body, then worn by every part. "shape" in PARTS is where she herself stands.
    def shares(part):
        held = np.zeros((len(part.at["POSITION"]), len(joints)))
        weights = part.at["WEIGHTS_0"] / part.at["WEIGHTS_0"].sum(1, keepdims=True)
        np.add.at(held, (np.arange(len(held))[:, None], part.at["JOINTS_0"].astype(int)), weights)
        return lambda *names: held[:, [joints.index(name) for name in names]].sum(1)
    nude, worlds = Part(rig), rig.worlds()
    bones = {node.get("name"): worlds[i][:3, 3] for i, node in enumerate(rig.doc["nodes"]) if i in worlds}
    figured = body_shape.Shape(nude.at["POSITION"], nude.faces, shares(nude), bones)
    print(slug, "waist", round(figured.waist, 3), "hips", round(figured.hips, 3), "bust", [p.round(3).tolist() for p in figured.bust])

    def sized(part):
        """The part in her own shape, able to take any other."""
        held = shares(part)
        moves = figured.moves(part.at["POSITION"], held)
        turns = body_shape.turned(part.at["POSITION"], part.at["NORMAL"], part.faces, moves)
        for name, amount in plan.get("shape", {}).items():
            part.at["POSITION"] = part.at["POSITION"] + moves[name] * amount / 10
            part.at["NORMAL"] = part.at["NORMAL"] + turns[name] * amount / 10
        part.morphs, part.turns = moves, turns
        return part
    body = sized(body)

    # The front of the face: straight-on picture coordinates, as the painted layers use.
    makeup = fit.Glb(root / plan["makeup"])
    paint, shades = Part(makeup, 0), Part(makeup, 1)
    skinward = paint.at["POSITION"] - fit.unit(paint.at["NORMAL"]) * kit.LIFT
    gap, match = cKDTree(skinward).query(face.at["POSITION"])
    flat = np.where((gap < 5e-5)[:, None], paint.at["TEXCOORD_0"][match], np.nan)
    ahead = fit.unit(face.at["NORMAL"])[:, 2]
    rim = np.linalg.norm(flat - ((face.at["POSITION"][:, :2] - [0, kit.Face(marks).height + 0.04]) / kit.WINDOW * [1, -1] + 0.5), axis=1) > 0.004
    front = np.isfinite(flat[face.faces]).all((1, 2)) & ((ahead[face.faces] > 0.3).all(1) | rim[face.faces].any(1))
    straight = front & ~rim[face.faces].any(1)
    colors, known = bake(flat, face.faces[straight], face.at["POSITION"][:, 2], face.at["TEXCOORD_0"], skin, 1024)
    portrait = bleed(colors, known)
    looks = {"signature": marks["look"], **json.loads((here / "looks.json").read_text())}
    out_dir.mkdir(parents=True, exist_ok=True)
    layers = {f"makeup-{name}": kit.paint_makeup(kit.Face(marks), look) for name, look in looks.items()}
    layers["freckles"] = kit.paint_freckles(kit.Face(marks))
    for name, canvas in layers.items():
        picture = canvas.image.resize((1024, 1024), Image.LANCZOS)
        (out_dir / f"{slug}-{name}.webp").write_bytes(webp(picture, quality=88, alpha_quality=90))

    parts = []   # name, part, picture or None
    edge = np.zeros(len(face.at["POSITION"]))
    edge[np.intersect1d(face.faces[front], face.faces[~front])] = 1
    # The cheeks beside the mouth stay whole, close as they lie to its lining.
    shape = kit.Face(marks)
    aside = (face.at["POSITION"][:, :2] - [shape.mid, shape.height - 0.01]) / [shape.half * 2, 0.05]
    edge[(np.linalg.norm(aside, axis=1) < 1) & (ahead > 0)] = 1
    whole = lighten(face, keep["face"], edge, 0.004)
    was = np.isin(whole.used, np.unique(face.faces[front]))
    chosen = np.isfinite(flat[whole.used][whole.faces]).all((1, 2)) & was[whole.faces].all(1) & (
        (ahead[whole.used][whole.faces] > 0.29).all(1) | rim[whole.used][whole.faces].any(1))
    fore = whole.keep(whole.faces[chosen])
    fore.at["TEXCOORD_0"] = flat[whole.used][fore.used]
    parts.append(("face", fore, portrait))

    if "tattoo" in plan:
        ink = Part(load("tattoo"))
        # The ink was laid on her arm before she took her own shape.
        bare = Part(figure)
        gap, match = cKDTree(ink.at["POSITION"] - fit.unit(ink.at["NORMAL"]) * kit.LIFT).query(bare.at["POSITION"])
        spot = np.where((gap < 5e-5)[:, None], ink.at["TEXCOORD_0"][match], np.nan)
        patch = np.isfinite(spot[body.faces]).all((1, 2)) & (np.nan_to_num(spot[body.faces], nan=-9) >= 0).all((1, 2)) & (np.nan_to_num(spot[body.faces], nan=9) <= 1).all((1, 2))
        colors, known = bake(spot, body.faces[patch], np.zeros(len(spot)), body.at["TEXCOORD_0"], skin, 512)
        # Stray dark flecks in the generated skin would show once the ink is off.
        known &= ~binary_dilation(colors.mean(-1) < 0.82 * np.median(colors[known].mean(-1)), iterations=6)
        arm = bleed(colors, known)
        (out_dir / f"{slug}-tattoo.webp").write_bytes(webp(ink.picture().convert("RGBA").resize((512, 512), Image.LANCZOS), quality=90))
        inked = body.keep(body.faces[patch])
        inked.at["TEXCOORD_0"] = spot[inked.used]
        parts.append(("tattoo", inked, arm))
        body = body.keep(body.faces[~patch])
    if "top" in plan:
        skin = retint(skin, body, plan["top"])
    parts.append(("face-back", whole.keep(whole.faces[~chosen]), skin.resize((1024, 1024), Image.LANCZOS)))
    parts.insert(0, ("body", lighten(body, keep["body"]), "face-back"))
    for name, size in (("suit", 1024), ("boots", 512)):
        worn = sized(Part(load(name)))
        parts.append((name, lighten(worn, keep[name]), worn.picture().convert("RGB").resize((size, size), Image.LANCZOS)))

    # Mouth and lids, eyeshadow, jewelry and close-cropped hair have plain colours and no picture.
    def joined(pieces):
        count = np.cumsum([0] + [len(p.at["POSITION"]) for p in pieces])
        out = object.__new__(Part)
        out.at = {k: np.vstack([p.at[k] for p in pieces]) for k in ("POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0")}
        out.faces = np.vstack([p.faces + n for p, n in zip(pieces, count)])
        out.turns, out.morphs = {}, {}
        if any(p.morphs for p in pieces):
            out.morphs = {k: np.vstack([p.morphs.get(k, np.zeros_like(p.at["POSITION"])) for p in pieces]) for k in kit.MORPHS}
        return out
    parts.append(("small", joined([mouth]), None))
    # White where the eyeshadow goes, so the client colours it to match the makeup; the lashes stay black.
    dark = shades.at["COLOR_0"][:, :3].max(1) < 0.02
    shades.at["COLOR_0"][:, :3] = np.where(dark[:, None], shades.at["COLOR_0"][:, :3], 1)
    parts.append(("shade", joined([shades]), None))
    trinkets, pieces = load("jewelry"), []
    for i in range(len(trinkets.doc["meshes"])):
        piece = Part(trinkets, i)
        tint = piece.material["pbrMetallicRoughness"]["baseColorFactor"]
        piece.at["COLOR_0"] = np.tile(tint, (len(piece.at["POSITION"]), 1))
        pieces.append(piece)
    parts.append(("jewelry", joined(pieces), None))
    parts.append(("buzz", cropped(face, body, shape, marks, plan, bones["Head"]), None))

    out = fit.Writer()
    doc = {"asset": {"version": "2.0", "generator": "holodeck sisters-set"}, "extensionsUsed": ["EXT_texture_webp"], "extensionsRequired": ["EXT_texture_webp"],
           "scene": 0, "meshes": [], "materials": [], "images": [], "textures": [], "samplers": [{"wrapS": 33071, "wrapT": 33071}], "animations": []}
    doc["nodes"] = [{k: v for k, v in node.items() if k not in ("mesh", "skin")} for node in rig.doc["nodes"]]
    doc["scenes"] = [{"nodes": list(rig.doc["scenes"][rig.doc.get("scene", 0)]["nodes"])}]
    skinning = rig.doc["skins"][0]
    doc["skins"] = [{"joints": skinning["joints"], "inverseBindMatrices": out.add(rig.read(skinning["inverseBindMatrices"]), "MAT4", 5126)}]
    assert [rig.doc["nodes"][j]["name"] for j in skinning["joints"]] == joints
    materials = {}
    for name, part, picture in parts:
        look = {"name": name, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.7}, "doubleSided": name in ("small", "shade", "suit", "boots")}
        if isinstance(picture, Image.Image):
            doc["images"].append({"mimeType": "image/webp", "bufferView": out.raw(webp(picture, quality=88))})
            doc["textures"].append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(doc["images"]) - 1}}})
            look["pbrMetallicRoughness"]["baseColorTexture"] = {"index": len(doc["textures"]) - 1}
        if isinstance(picture, str):
            index = None
        else:
            doc["materials"].append(look)
            index = materials[name] = len(doc["materials"]) - 1
        attributes = {}
        for key, value in part.at.items():
            if key == "WEIGHTS_0":
                value = value / value.sum(1, keepdims=True)
            attributes[key] = out.add(fit.unit(value) if key == "NORMAL" else value, *KINDS[key])
        flat_faces = part.faces.reshape(-1, 1)
        primitive = {"attributes": attributes, "indices": out.add(flat_faces, "SCALAR", 5123 if flat_faces.max() < 65535 else 5125),
                     "material": index if index is not None else picture}
        mesh = {"name": name, "primitives": [primitive]}
        if part.morphs:
            # A slider that never reaches a part is left out of it.
            names = [k for k, v in part.morphs.items() if part is whole or k in kit.MORPHS or np.abs(v).max() > 2e-4]
            primitive["targets"] = [{"POSITION": out.add(part.morphs[k], "VEC3", 5126),
                                     **({"NORMAL": out.add(part.turns[k], "VEC3", 5126)} if k in part.turns else {})} for k in names]
            mesh.update(weights=[0] * len(names), extras={"targetNames": names})
            if not names:
                del primitive["targets"], mesh["weights"], mesh["extras"]
        doc["meshes"].append(mesh)
        doc["nodes"].append({"name": name, "mesh": len(doc["meshes"]) - 1, "skin": 0})
        doc["scenes"][0]["nodes"].append(len(doc["nodes"]) - 1)
    for mesh in doc["meshes"]:
        if isinstance(mesh["primitives"][0]["material"], str):
            mesh["primitives"][0]["material"] = materials[mesh["primitives"][0]["material"]]

    # Where each wig sits: an empty place on her head bone that takes the wig as it is (wig.py).
    head_node = next(i for i, node in enumerate(doc["nodes"]) if node.get("name") == "Head")
    for style, wig in json.loads((here / "wigs.json").read_text()).items():
        place = {**wig["seat"], **wig.get(slug, {})}
        if wig.get("own") is None:      # wigs were seated on Sabrina; a differently shaped head says how it differs
            for key, value in plan.get("head", {}).items():
                place[key] = place[key] * value if key == "scale" else place[key] + value
        seat = np.diag([place["scale"]] * 3 + [1.0])
        seat[:3, 3] = [bones["Head"][0] + place.get("side", 0), plan["crown"] + place["up"], bones["Head"][2] + place["back"]]
        local = np.linalg.inv(worlds[head_node]) @ seat
        size = np.linalg.norm(local[:3, 0])
        doc["nodes"].append({"name": "wig-" + style, "translation": local[:3, 3].tolist(), "scale": [size] * 3,
                             "rotation": Rotation.from_matrix(local[:3, :3] / size).as_quat().tolist()})
        doc["nodes"][head_node].setdefault("children", []).append(len(doc["nodes"]) - 1)

    # Clips: turning bones and moving hips are all a standing figure needs.
    names = {node.get("name"): i for i, node in enumerate(doc["nodes"])}
    for clip, path in plan["clips"].items():
        source = fit.Glb(root / path)
        moves = source.doc["animations"][0]
        end = max(float(source.read(s["input"]).max()) for s in moves["samplers"])
        times = np.linspace(0, end, max(2, round(end * 15) + 1))
        clock, channels, samplers = out.add(times[:, None], "SCALAR", 5126), [], []
        out.accessors[clock].update(min=[0.0], max=[float(np.float32(end))])
        for channel in moves["channels"]:
            bone_name, path_name = source.doc["nodes"][channel["target"]["node"]]["name"], channel["target"]["path"]
            if path_name != "rotation" and not (path_name == "translation" and bone_name == "Hips"):
                continue
            sampler = moves["samplers"][channel["sampler"]]
            t, value = source.read(sampler["input"])[:, 0].astype(float), source.read(sampler["output"]).astype(float)
            if path_name == "rotation":
                for i in range(1, len(value)):
                    if value[i] @ value[i - 1] < 0:
                        value[i] = -value[i]
            sampled = np.stack([np.interp(times, t, column) for column in value.T], 1)
            # Bring the end back to the beginning over the last half second, so the loop has no jump.
            ease = kit.smooth(times, end - min(0.5, end / 3), end)[:, None]
            first = sampled[0] * (np.sign(sampled[-1] @ sampled[0]) or 1) if path_name == "rotation" else sampled[0]
            sampled = sampled * (1 - ease) + first * ease
            if path_name == "rotation":
                sampled /= np.linalg.norm(sampled, axis=1, keepdims=True)
            samplers.append({"input": clock, "output": out.add(sampled, "VEC4" if path_name == "rotation" else "VEC3", 5126)})
            channels.append({"sampler": len(samplers) - 1, "target": {"node": names[bone_name], "path": path_name}})
        doc["animations"].append({"name": clip, "channels": channels, "samplers": samplers})

    out.save(out_dir / f"{slug}.glb", doc)
    total = {name: len(part.faces) for name, part, _ in parts}
    print(slug, total, "total", sum(total.values()), (out_dir / f"{slug}.glb").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(*sys.argv[1:])

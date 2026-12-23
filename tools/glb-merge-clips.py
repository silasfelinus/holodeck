"""Put named animation clips into one rigged GLB, matching bones by name.

Unreal writes the animal and each animation sequence as separate files that
share a skeleton. This copies only the keyframes. Bones a clip moves that the
model does not have are left out; a clip that matches less than half of its
bones belongs to a different body and is skipped with a reason. Standard
library only: it runs inside Unreal's Python.
"""
import json
import os
import struct

MAX_JSON_BYTES = 3 * 1024 * 1024 + 512 * 1024  # The GLB checker accepts 4 MiB.
LIBRARY_BYTES = 30 * 1024 * 1024  # The private library shows files up to 32 MB.
MIN_CLIP_BYTES = 4 * 1024 * 1024
COMPONENT = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
PATHS = ("translation", "rotation", "scale", "weights")


def read_glb(path):
    with open(path, "rb") as handle:
        data = handle.read()
    if len(data) < 28 or data[:4] != b"glTF" or struct.unpack("<II", data[4:12]) != (2, len(data)):
        raise ValueError("Invalid GLB")
    length = struct.unpack("<I", data[12:16])[0]
    if data[16:20] != b"JSON" or 28 + length > len(data) or data[24 + length:28 + length] != b"BIN\0":
        raise ValueError("Unexpected GLB layout")
    size = struct.unpack("<I", data[20 + length:24 + length])[0]
    if 28 + length + size != len(data):
        raise ValueError("Incorrect GLB binary length")
    return json.loads(data[20:20 + length].decode("utf-8")), data[28 + length:]


def encode(document):
    text = json.dumps(document, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")
    return text + b" " * (-len(text) % 4)


def write_glb(path, document, binary):
    text = encode(document)
    temp = str(path) + ".part"
    with open(temp, "xb") as handle:
        handle.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(binary)))
        handle.write(struct.pack("<I4s", len(text), b"JSON") + text)
        handle.write(struct.pack("<I4s", len(binary), b"BIN\0") + binary)
    os.replace(temp, path)


def bone_index(document):
    """Name -> node, preferring real bones; a name used twice is ambiguous."""
    nodes = document.get("nodes", [])
    joints = {joint for skin in document.get("skins", []) for joint in skin.get("joints", [])}
    found = {}
    for group in (joints, set(range(len(nodes))) - joints):
        seen = {}
        for node in sorted(group):
            seen.setdefault(nodes[node].get("name"), []).append(node)
        for name, matches in seen.items():
            if name and name not in found:
                found[name] = matches[0] if len(matches) == 1 else None
    return {name: node for name, node in found.items() if node is not None}, len(joints)


def accessor_bytes(document, binary, index):
    accessor = document["accessors"][index]
    if "sparse" in accessor or "bufferView" not in accessor:
        raise ValueError("Unsupported keyframe storage")
    view = document["bufferViews"][accessor["bufferView"]]
    item = COMPONENT[accessor["componentType"]] * WIDTH[accessor["type"]]
    stride = view.get("byteStride", item)
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    count = accessor["count"]
    if count < 1 or stride < item or start + stride * (count - 1) + item > len(binary):
        raise ValueError("Keyframes outside the file")
    if stride == item:
        return binary[start:start + item * count]
    return b"".join(binary[start + stride * i:start + stride * i + item] for i in range(count))


def clip_parts(document, bones, source, data):
    """Channels that fit this model, with their keyframes packed together."""
    animations = source.get("animations", [])
    if not animations:
        raise ValueError("No animation in the exported clip")
    animation = animations[0]
    names = [node.get("name") for node in source.get("nodes", [])]
    channels, samplers, accessors, packed = [], [], [], bytearray()
    sampler_map, accessor_map, moved, matched = {}, {}, set(), set()

    def copy(index):
        if index not in accessor_map:
            raw = accessor_bytes(source, data, index)
            packed.extend(b"\0" * (-len(packed) % 4))
            row = {key: value for key, value in source["accessors"][index].items()
                   if key in ("componentType", "count", "type", "normalized", "min", "max")}
            row["byteOffset"] = len(packed)
            packed.extend(raw)
            accessor_map[index] = len(accessors)
            accessors.append(row)
        return accessor_map[index]

    for channel in animation.get("channels", []):
        target = channel.get("target", {})
        if target.get("path") not in PATHS or "node" not in target:
            continue
        name = names[target["node"]]
        moved.add(name)
        if name not in bones or (target["path"] == "weights" and "mesh" not in document["nodes"][bones[name]]):
            continue
        matched.add(name)
        if channel["sampler"] not in sampler_map:
            sampler = animation["samplers"][channel["sampler"]]
            row = {"input": copy(sampler["input"]), "output": copy(sampler["output"])}
            if "interpolation" in sampler:
                row["interpolation"] = sampler["interpolation"]
            sampler_map[channel["sampler"]] = len(samplers)
            samplers.append(row)
        channels.append({"sampler": sampler_map[channel["sampler"]],
                         "target": {"node": bones[name], "path": target["path"]}})
    if not channels or len(matched) * 2 < len(moved):
        raise ValueError("Only %d of %d moving bones match this model" % (len(matched), len(moved)))
    return channels, samplers, accessors, bytes(packed)


def merge_clips(model_path, clips):
    """Add (name, path) clips to the model in place. Returns what happened."""
    document, binary = read_glb(model_path)
    if not document.get("skins"):
        raise ValueError("The exported model has no skeleton")
    bones, joints = bone_index(document)
    for key in ("accessors", "bufferViews"):
        document.setdefault(key, [])
    binary = bytearray(binary[:document["buffers"][0]["byteLength"]])
    budget = max(LIBRARY_BYTES - os.path.getsize(model_path), MIN_CLIP_BYTES)
    json_bytes = len(encode(document))
    added, skipped, used = [], [], 0
    names = {animation.get("name") for animation in document.get("animations", [])}
    for name, path in clips:
        try:
            source, data = read_glb(path)
            channels, samplers, accessors, packed = clip_parts(document, bones, source, data)
            unique, number = name, 2
            while unique in names:
                unique, number = "%s %d" % (name, number), number + 1
            view, base = len(document["bufferViews"]), len(document["accessors"])
            for accessor in accessors:
                accessor["bufferView"] = view
            for sampler in samplers:
                sampler["input"] += base
                sampler["output"] += base
            animation = {"name": unique, "channels": channels, "samplers": samplers}
            extra = len(encode([animation, accessors])) + 128
            if used + len(packed) > budget or json_bytes + extra > MAX_JSON_BYTES:
                raise ValueError("Left out to keep the model a usable size")
        except (ValueError, KeyError, IndexError, TypeError, struct.error) as error:
            skipped.append((name, str(error)[:200]))
            continue
        binary.extend(b"\0" * (-len(binary) % 4))
        document["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(packed)})
        binary.extend(packed)
        document["accessors"].extend(accessors)
        document.setdefault("animations", []).append(animation)
        names.add(unique)
        added.append(unique)
        used += len(packed)
        json_bytes += extra
    if added:
        binary.extend(b"\0" * (-len(binary) % 4))
        document["buffers"][0]["byteLength"] = len(binary)
        write_glb(model_path, document, bytes(binary))
    return {"added": added, "skipped": skipped, "joints": joints}

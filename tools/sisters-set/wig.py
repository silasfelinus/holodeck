"""Packs one hairstyle, worn by either sister, into its own small GLB.

    python wig.py HAIR.glb OUT.glb [--triangles 6500] [--turn 180] [--pale]     (run where `npm i meshoptimizer` was done)

The top of the hair is moved to 0 0 0 and its size kept; wigs.json says where it sits, and build.py
puts that into each sister's file as a place named wig-*. --pale evens a grey style out to near white, so the client can give it any
colour by multiplying; without it the picture stays as painted and the client dyes it.
"""
import argparse

import numpy as np
from PIL import Image

from build import KINDS, Part, fit, lighten, webp


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("hair")
    parser.add_argument("out")
    parser.add_argument("--triangles", type=int, default=6500)
    parser.add_argument("--turn", type=float, default=0)
    parser.add_argument("--pale", action="store_true")
    args = parser.parse_args()
    hair = Part(fit.Glb(args.hair))
    node = next(i for i, n in enumerate(hair.glb.doc["nodes"]) if "mesh" in n)
    angle = np.radians(args.turn)
    spin = np.array([[np.cos(angle), 0, np.sin(angle), 0], [0, 1, 0, 0], [-np.sin(angle), 0, np.cos(angle), 0], [0, 0, 0, 1]])
    world = spin @ hair.glb.worlds()[node]
    points = hair.at["POSITION"] @ world[:3, :3].T + world[:3, 3]
    low, high = points.min(0), points.max(0)
    hair.at["POSITION"] = points - [(low[0] + high[0]) / 2, high[1], (low[2] + high[2]) / 2]
    hair.at["NORMAL"] = fit.unit(hair.at["NORMAL"] @ world[:3, :3].T)
    hair = lighten(hair, args.triangles, error=0.05)
    picture = hair.picture().convert("RGB").resize((1024, 1024), Image.LANCZOS)
    if args.pale:
        light = np.asarray(picture.convert("L"), float)
        used = light[light > 8]
        light = 185 * (light / np.percentile(used, 60)) ** 1.25
        picture = Image.fromarray(np.repeat(light.clip(0, 255).round().astype("uint8")[..., None], 3, 2))
    out, flat = fit.Writer(), hair.faces.reshape(-1, 1)
    keys = ("POSITION", "NORMAL", "TEXCOORD_0")
    doc = {"asset": {"version": "2.0", "generator": "holodeck sisters-set"}, "extensionsUsed": ["EXT_texture_webp"], "extensionsRequired": ["EXT_texture_webp"],
           "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "hair", "mesh": 0}],
           "meshes": [{"name": "hair", "primitives": [{"attributes": {k: out.add(hair.at[k], *KINDS[k]) for k in keys},
                                                       "indices": out.add(flat, "SCALAR", 5123 if flat.max() < 65535 else 5125), "material": 0}]}],
           "materials": [{"name": "hair", "doubleSided": True, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.7, "baseColorTexture": {"index": 0}}}],
           "images": [{"mimeType": "image/webp", "bufferView": out.raw(webp(picture, quality=86))}],
           "samplers": [{"wrapS": 33071, "wrapT": 33071}], "textures": [{"sampler": 0, "extensions": {"EXT_texture_webp": {"source": 0}}}]}
    out.save(args.out, doc)
    size = (hair.at["POSITION"].max(0) - hair.at["POSITION"].min(0)).round(3).tolist()
    print(args.out, len(hair.faces), "triangles, size", size)


if __name__ == "__main__":
    main()

"""Looks at finished pieces from all sides, with the light the headset gives them.

    python view.py OUT.jpg NAME.glb [NAME.glb ...] [--joy 1] [--turns 0,90,180] [--tilt 12] [--size 640]
"""
import json
import struct
import sys

import numpy as np
from PIL import Image
import io

from piece import F, gl

LIGHT = """
const vec3 KEY = vec3(-0.6226, 0.5222, -0.5825), MOON = vec3(-0.4521, 0.3416, 0.8239);
vec3 bow(float t) { t = fract(t) * 7.0; vec3 r[7]; r[0]=vec3(1.,.294,.431); r[1]=vec3(1.,.604,.18); r[2]=vec3(1.,.886,.239); r[3]=vec3(.388,.941,.416); r[4]=vec3(.208,.847,1.); r[5]=vec3(.561,.42,1.); r[6]=vec3(1.,.384,.824); int i = int(t); return mix(r[i], r[(i + 1) % 7], smoothstep(0.1, 0.9, fract(t))); }
"""


def read(path):
    data = open(path, "rb").read(); n = struct.unpack("<I", data[12:16])[0]; book = json.loads(data[20:20 + n]); blob = data[28 + n:]
    view = lambda i: blob[book["bufferViews"][i]["byteOffset"]:][:book["bufferViews"][i]["byteLength"]]
    a = book["accessors"]; kinds = {5126: "<f4", 5121: "u1", 5123: "<u2", 5125: "<u4"}; wide = {"VEC3": 3, "VEC2": 2, "VEC4": 4, "SCALAR": 1}
    arrays = [np.frombuffer(view(x["bufferView"]), kinds[x["componentType"]]).reshape(-1, wide[x["type"]]) for x in a]
    return (*arrays, Image.open(io.BytesIO(view(book["images"][0]["bufferView"]))).convert("RGB"))


def look(model, yaw, tilt, size=640, joy=0.0, back=(0.10, 0.07, 0.16), lit=True, wide=None, zoom=1.0):
    import moderngl
    g = gl(); v, n, uv, e, f, pic = model; tex = g.texture(pic.size, 3, pic.tobytes()); tex.build_mipmaps(); tex.anisotropy = 4
    mid = (v.min(0) + v.max(0)) / 2; r = np.linalg.norm(v - mid, axis=1).max() / zoom; y, t = np.radians(yaw), np.radians(tilt)
    # From in front of a thing that looks along -z, yaw 0 is its face; x is to the right as in the game.
    eye = np.array([np.sin(y) * np.cos(t), np.sin(t), -np.cos(y) * np.cos(t)]); z = -eye; x = np.cross([0, 1, 0], z); x /= np.linalg.norm(x); up = np.cross(z, x); m = np.eye(4); m[0, :3], m[1, :3], m[2, :3] = x / r, up / r, z / r / 2; m[:3, 3] = -m[:3, :3] @ mid
    prog = g.program(vertex_shader="#version 330\nin vec3 p; in vec3 n; in vec2 uv; in vec4 e; uniform mat4 m; centroid out vec3 vn; centroid out vec2 vu; centroid out vec4 ve; void main() { vn = n; vu = uv; ve = e; gl_Position = m * vec4(p, 1.0); }",
        fragment_shader="#version 330\ncentroid in vec3 vn; centroid in vec2 vu; centroid in vec4 ve; out vec4 o; uniform sampler2D pic; uniform vec3 eye; uniform float joy; uniform float lit;" + LIGHT + """void main() { vec3 n = normalize(vn); float f = dot(n, eye); if (f < 0.0) { n = -n; f = -f; } vec3 c = texture(pic, vu).rgb;
        float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, bow(ve.r * 1.5 + n.y * 0.10) * (0.35 + 1.1 * l), joy * ve.g);
        vec3 k = c; if (lit > 0.5) { float key = pow(clamp(dot(n, KEY) * 0.72 + 0.28, 0.0, 1.0), 1.3), moon = pow(clamp(dot(n, MOON) * 0.7 + 0.3, 0.0, 1.0), 1.6); k = c * (vec3(0.30, 0.20, 0.38) * (0.75 + 0.25 * n.y) + vec3(1.02, 0.80, 0.76) * key + vec3(0.20, 0.36, 0.42) * moon); }
        float rim = pow(1.0 - f, 3.0); k += rim * mix(vec3(0.42, 0.12, 0.34), vec3(0.16, 0.42, 0.50), 0.5 + 0.5 * n.y) * 0.55; k = mix(k, c * 1.25 + 0.05, ve.b); o = vec4(k, 1.0); }""")
    for name, value in (("m", m.T.astype(F).tobytes()),):
        prog[name].write(value)
    for name, value in (("eye", tuple(eye)), ("joy", joy), ("lit", float(lit))):
        if name in prog: prog[name].value = value
    rows = np.hstack([v, n, uv, e.astype(F) / 255]).astype(F); vao = g.vertex_array(prog, [(g.buffer(rows.tobytes()), "3f 3f 2f 4f", "p", "n", "uv", "e")], g.buffer(f.astype("i4").tobytes()))
    a = g.framebuffer([g.renderbuffer((size, size), 3, samples=4)], g.depth_renderbuffer((size, size), samples=4)); b = g.simple_framebuffer((size, size), 3); a.use(); a.clear(*back, 1.0); g.enable(moderngl.DEPTH_TEST); tex.use(0); vao.render(); g.disable(moderngl.DEPTH_TEST); g.copy_framebuffer(b, a)
    return Image.frombytes("RGB", (size, size), b.read(components=3)).transpose(Image.FLIP_TOP_BOTTOM)


if __name__ == "__main__":
    args = sys.argv[1:]; get = lambda k, d: args.pop(args.index(k) + 1) if k in args else d
    joy, turns, tilt, size, zoom = float(get("--joy", 0)), [float(x) for x in get("--turns", "35,90,180,270").split(",")], float(get("--tilt", 12)), int(get("--size", 520)), float(get("--zoom", 1.15)); fixed = "--fixed" in args; args = [a for a in args if not a.startswith("--")]
    out, *names = args; sheet = Image.new("RGB", (size * len(turns), size * len(names)))
    for j, name in enumerate(names):
        model = read(name); print(name, len(model[4]) // 1 if model[4].shape[1] == 3 else model[4].size // 3, "triangles")
        for i, yaw in enumerate(turns):
            sheet.paste(look(model, yaw, tilt, size, joy, lit=not fixed, zoom=zoom), (i * size, j * size))
    sheet.save(out, quality=90)

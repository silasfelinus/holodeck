"""From clay to something a headset can draw: fewer triangles, one painted picture, one GLB.

A Piece is made of clay (one body, cut down from a fine skin) and of sheets (fins, leaves,
pipes: rows of points that know their own paint). Its picture is painted texel by texel:
each asks the clay what is there, how hidden it is and how the fine skin leans, so that
seams and folds that no triangle carries are still seen.
"""
import io
import json
import os
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from clay import F, Clay, clamp, fbm, mix, noise, rgb, step, unit

# The one light of the place (TECHNICOLOR-SUBLIME.md): a warm rose key, low from the left and a
# little behind the captain, the cool of the moon from ahead on the left, and violet everywhere else.
# The shaders have the same numbers (princessShaders.ts).
# A quick look: half the picture, and a coarser skin.
DRAFT = bool(os.environ.get("DRAFT"))
KEY, MOON = unit([-0.62, 0.52, -0.58]), unit([-0.45, 0.34, 0.82])
KEY_COLOR, MOON_COLOR, SHADE = np.array([1.02, 0.80, 0.76], F), np.array([0.20, 0.36, 0.42], F), np.array([0.30, 0.20, 0.38], F)


def lit(n, shadow=1.0):
    key = clamp((n @ KEY) * 0.72 + 0.28) ** 1.3 * shadow; moon = clamp((n @ MOON) * 0.7 + 0.3) ** 1.6; up = 0.75 + 0.25 * n[..., 1]
    return SHADE * up[..., None] + KEY_COLOR * key[..., None] + MOON_COLOR * moon[..., None]


_gl = None


def gl():
    global _gl
    if _gl is None:
        import moderngl
        _gl = moderngl.create_standalone_context(backend="egl"); _gl.disable(moderngl.CULL_FACE)
    return _gl


def spread(uv, triangles, rows, size):
    """Each texel's own number for every column of `rows`, and where there is any."""
    import moderngl
    g = gl(); rows = np.asarray(rows, F); out = []; mask = None
    for k in range(0, rows.shape[1], 4):
        part = np.zeros((len(rows), 4), F); part[:, :min(4, rows.shape[1] - k)] = rows[:, k:k + 4]
        prog = g.program(vertex_shader="#version 330\nin vec2 uv; in vec4 v; out vec4 o; void main() { o = v; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }", fragment_shader="#version 330\nin vec4 o; out vec4 c; layout(location = 1) out float m; void main() { c = o; m = 1.0; }".replace("out vec4 c", "layout(location = 0) out vec4 c"))
        tex, cover = g.texture((size, size), 4, dtype="f4"), g.texture((size, size), 1, dtype="f4"); buf = g.framebuffer([tex, cover]); buf.use(); buf.clear()
        vao = g.vertex_array(prog, [(g.buffer(np.hstack([uv, part]).astype(F).tobytes()), "2f 4f", "uv", "v")], g.buffer(triangles.astype("i4").tobytes())); vao.render(moderngl.TRIANGLES)
        out.append(np.frombuffer(tex.read(), F).reshape(size, size, 4)); mask = np.frombuffer(cover.read(), F).reshape(size, size) > 0
        for x in (vao, buf, tex, cover, prog):
            x.release()
    return np.concatenate(out, -1)[..., :rows.shape[1]], mask


def fill(picture, mask, steps=10):
    """Runs the paint a little over every edge, so that no seam shows when it is seen from afar."""
    picture, mask = picture.copy(), mask.copy()
    for _ in range(steps):
        total, n = np.zeros_like(picture), np.zeros(mask.shape, F)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            m = np.roll(mask, (dy, dx), (0, 1)); total += np.roll(picture, (dy, dx), (0, 1)) * m[..., None]; n += m
        new = ~mask & (n > 0); picture[new] = total[new] / n[new][:, None]; mask |= new
    picture[~mask] = picture[mask].mean(0) if mask.any() else 0; return picture


def front(v, n, f, sizes):
    """Turns each part's triangles the way Babylon reads as the front, all of a part together so that it stays one skin."""
    g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); keep = np.linalg.norm(g, axis=1) > 1e-10; f, g = f[keep], g[keep]; out = f.copy(); at = 0
    for size in sizes:
        own = (f[:, 0] >= at) & (f[:, 0] < at + size); at += size
        if own.any() and (g[own] * n[f[own]].sum(1)).sum() > 0: out[own] = f[own][:, [0, 2, 1]]
    return out


class Piece:
    def __init__(self, name, texture=1024, fixed=False, light=None, smooth=1):
        """`fixed` things never turn, so their light is painted on. `smooth` paints that much larger first, so that hard edges come out clean for whoever stands right in front of them."""
        self.smooth = 1 if DRAFT else smooth
        self.name, self.texture, self.fixed, self.parts, self.extra, self.light = name, texture // (2 if DRAFT else 1), fixed, [], [], light

    def clay(self, clay, low, high, size, triangles, wave=0.0):
        import fast_simplification
        size *= 1.6 if DRAFT else 1; v, f = clay.surface(low, high, size); dense = len(f)
        v, f = fast_simplification.simplify(v, f.astype(np.int32), target_count=triangles, agg=4)
        v = v.astype(F); f = f.astype(np.int64); n = clay.normal(v, size)
        _, _, e = clay.field(v, True); self.parts.append(("clay", clay, v, n, f, np.column_stack([e, np.full(len(v), wave, F)]), None)); print(f"  {self.name}: {dense} -> {len(f)} triangles", flush=True); return self

    def sheet(self, points, paint, free=0.0, glow=0.0, wave=0.0, along=None, normal=None, closed=False, shade=1.0):
        """Rows by columns by three. `paint(u, v, p)` gives colors, u along the rows and v across. Drawn from both sides."""
        points = np.asarray(points, F); a, b = points.shape[:2]; u, v = np.meshgrid(np.linspace(0, 1, a), np.linspace(0, 1, b), indexing="ij")
        du, dv = np.gradient(points, axis=0), np.gradient(points, axis=1)
        if closed:
            dv = np.roll(points, -1, 1) - np.roll(points, 1, 1); dv[:, 0] = points[:, 1] - points[:, -2]; dv[:, -1] = dv[:, 0]
        n = unit(np.cross(du, dv)) if normal is None else np.broadcast_to(normal, points.shape)
        i = (np.arange(a - 1)[:, None] * b + np.arange(b - 1)).ravel(); f = np.concatenate([np.stack([i, i + 1, i + b], 1), np.stack([i + 1, i + b + 1, i + b], 1)])
        spread_ = lambda x: np.broadcast_to(np.asarray(x(u, v) if callable(x) else x, F), (a, b)).ravel()
        e = np.column_stack([spread_(along if along is not None else 0.0), spread_(free), spread_(glow), spread_(wave)])
        self.parts.append(("sheet", paint, points.reshape(-1, 3), n.reshape(-1, 3).astype(F), f, e, (np.column_stack([u.ravel(), v.ravel()]), shade))); return self

    def pipe(self, line, radius, color, around=7, steps=None, glow=0.0, free=0.0, wave=0.0, cap=True, along=None):
        """A round thing along a line; radius may be one for each point."""
        from clay import curve
        line = np.asarray(line, float); r = np.broadcast_to(np.asarray(radius, float), (len(line),)); rows = curve(np.column_stack([line, r]), steps or len(line) * 3)
        ahead = unit(np.gradient(rows[:, :3], axis=0)); up = np.array([0, 1, 0], F) if abs(ahead[:, 1]).max() < 0.9 else np.array([0.31, 0.1, 0.95], F); side = unit(np.cross(up, ahead)); up = np.cross(ahead, side)
        a = np.linspace(0, 2 * np.pi, around + 1); pts = rows[:, None, :3] + rows[:, None, 3:4] * (np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * up[:, None])
        n = np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * up[:, None]
        if cap:
            pts = np.concatenate([np.broadcast_to(rows[:1, None, :3], (1, around + 1, 3)), pts, np.broadcast_to(rows[-1:, None, :3], (1, around + 1, 3))]); n = np.concatenate([np.broadcast_to(-ahead[:1, None], (1, around + 1, 3)), n, np.broadcast_to(ahead[-1:, None], (1, around + 1, 3))])
        return self.sheet(pts, color if callable(color) else (lambda u, v, p: np.broadcast_to(rgb(color), p.shape)), free, glow, wave, along, normal=n)

    def finish(self, quality=88):
        import xatlas
        v, n, f, e, who, own, at = [], [], [], [], [], [], 0
        for i, (_, _, pv, pn, pf, pe, more) in enumerate(self.parts):
            v.append(pv); n.append(pn); f.append(pf + at); e.append(pe); who.append(np.full(len(pv), i, F)); own.append(more[0] if more else np.zeros((len(pv), 2), F)); at += len(pv)
        v, n, f, e, who, own = (np.concatenate(x) for x in (v, n, f, e, who, own))
        f = front(v, n, f, [len(x[2]) for x in self.parts])
        atlas = xatlas.Atlas(); atlas.add_mesh(v, f.astype(np.uint32), n); pack = xatlas.PackOptions(); pack.resolution, pack.padding, pack.bilinear = self.texture, 4, True; chart = xatlas.ChartOptions(); chart.max_iterations = 3; chart.max_cost = 4.0; chart.normal_deviation_weight = 1.0
        f0 = f; atlas.generate(chart_options=chart, pack_options=pack); order, f, uv = atlas[0]
        if atlas.atlas_count > 1 or max(atlas.width, atlas.height) > self.texture * 1.02:
            pack.texels_per_unit = atlas.texels_per_unit * 0.94
            for _ in range(24):
                atlas = xatlas.Atlas(); atlas.add_mesh(v, f0.astype(np.uint32), n); atlas.generate(chart_options=chart, pack_options=pack); order, f, uv = atlas[0]
                if atlas.atlas_count == 1 and max(atlas.width, atlas.height) <= self.texture: break
                pack.texels_per_unit *= 0.94
        v, n, e, who, own = v[order], n[order], e[order], who[order], own[order]; f = f.astype(np.int64); uv = uv.astype(F)
        picture = self.paint(uv, f, v, n, who, own)
        self.v, self.n, self.f, self.e, self.uv, self.picture = v, n, f, e, uv, picture
        print(f"  {self.name}: {len(f)} triangles, {len(v)} corners, picture {self.texture}, used {np.mean(self.mask):.0%}", flush=True); return self

    def hidden(self, p, n, clays, scale):
        """How open a point is to the sky, from the clay round it: 1 is out in the open."""
        out = np.zeros(len(p), F)
        for i, h in enumerate((0.03, 0.08, 0.18, 0.4)):
            h *= scale; d = np.full(len(p), 1e3, F)
            for c in clays:
                d = np.minimum(d, c.field(p + n * F(h)))
            out += np.maximum(h - d, 0) / h * (0.34, 0.3, 0.24, 0.2)[i]
        return clamp(1 - out)

    def shadow(self, p, n, clays, scale):
        t, out = np.full(len(p), 0.05 * scale, F), np.ones(len(p), F); q = p + n * F(0.03 * scale)
        for _ in range(12):
            d = np.full(len(p), 1e3, F)
            for c in clays:
                d = np.minimum(d, c.field(q + KEY * t[:, None]))
            out = np.minimum(out, clamp(0.5 + 5 * d / t)); t += clamp(d, 0.04 * scale, 0.5 * scale)
        return out

    def paint(self, uv, f, v, n, who, own):
        size = self.texture * self.smooth; rows, mask = spread(uv, f, np.column_stack([v, n, who, own]), size); self.mask = mask
        q = rows[mask]; p, m, w, o = q[:, :3], unit(q[:, 3:6]), np.round(q[:, 6]).astype(int), q[:, 7:9]; color = np.zeros((len(q), 3), F); fine = m.copy(); scale = float(np.linalg.norm(np.ptp(v, axis=0))) * 0.25; clays = [x[1] for x in self.parts if x[0] == "clay"] + self.extra
        give = np.ones(len(q), F)
        for i, part in enumerate(self.parts):
            at = np.flatnonzero(w == i)
            for k in range(0, len(at), 120000):
                s = at[k:k + 120000]
                if part[0] == "clay":
                    c, x = part[1], p[s].copy()
                    for _ in range(3):
                        x -= (clamp(c.field(x), -0.06 * scale, 0.06 * scale) * F(0.9))[:, None] * c.normal(x, 0.002 * scale)
                    _, color[s], _ = c.field(x, True); fine[s] = c.normal(x, 0.0022 * scale); p[s] = x
                else:
                    color[s] = part[1](o[s, 0], o[s, 1], p[s]); give[s] = part[6][1]
        ao = np.concatenate([self.hidden(p[k:k + 120000], m[k:k + 120000], clays, scale) for k in range(0, len(p), 120000)]) if clays else np.ones(len(p), F)
        ao = mix(1.0, ao, give)
        # A hand's own unevenness: broad changes of warmth, and fine strokes.
        wash, stroke = fbm(p, 3.2 / scale, 3) - 0.5, noise(p * np.array([1.0, 2.6, 1.0], F), 26 / scale) - 0.5
        color = color * (1 + 0.16 * wash[:, None] * np.array([1.0, 0.7, 0.9], F) + 0.05 * stroke[:, None])
        # What the fine skin does that the triangles cannot say.
        lean = (fine * (KEY * 0.7 + np.array([0, 0.5, 0], F))).sum(-1) - (m * (KEY * 0.7 + np.array([0, 0.5, 0], F))).sum(-1); color = color * (1 + 0.85 * clamp(lean, -0.7, 0.7))[:, None]
        deep = color * np.array([0.34, 0.24, 0.46], F); color = mix(deep, color, (ao ** 1.15)[:, None])
        if self.fixed:
            shadow = np.concatenate([self.shadow(p[k:k + 120000], m[k:k + 120000], clays, scale) for k in range(0, len(p), 120000)]) if clays else 1.0
            color = color * lit(m, shadow if self.light is None else shadow * self.light[0]) if self.light is None else self.light(color, p, m, shadow, ao)
        picture = np.zeros((size, size, 3), F); picture[mask] = clamp(color); picture = fill(picture, mask, 10 * self.smooth); k = self.smooth
        return picture if k == 1 else picture.reshape(size // k, k, size // k, k, 3).mean((1, 3))

    def bytes(self):
        """A plain GLB with its picture inside; TEXCOORD_0 from the picture's top, COLOR_0 along, free, glow, wave."""
        keep = np.column_stack([np.clip(np.round(clamp(self.e) * 255), 0, 255)]).astype(np.uint8)
        pic = io.BytesIO(); Image.fromarray(np.round(clamp(self.picture) * 255).astype("u1")).save(pic, "WEBP", quality=90, method=6)
        uv = self.uv.copy(); wide = np.uint16 if len(self.v) < 65536 else np.uint32
        blobs = [(self.v.astype("<f4").tobytes(), 34962), (self.n.astype("<f4").tobytes(), 34962), (uv.astype("<f4").tobytes(), 34962), (keep.tobytes(), 34962), (self.f.astype(wide).tobytes(), 34963), (pic.getvalue(), None)]
        blob, views = b"", []
        for data, target in blobs:
            blob += b"\0" * (-len(blob) % 4); views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), **({"target": target} if target else {})}); blob += data
        blob += b"\0" * (-len(blob) % 4); n = len(self.v)
        acc = [{"bufferView": 0, "componentType": 5126, "count": n, "type": "VEC3", "min": self.v.min(0).tolist(), "max": self.v.max(0).tolist()}, {"bufferView": 1, "componentType": 5126, "count": n, "type": "VEC3"}, {"bufferView": 2, "componentType": 5126, "count": n, "type": "VEC2"}, {"bufferView": 3, "componentType": 5121, "normalized": True, "count": n, "type": "VEC4"}, {"bufferView": 4, "componentType": 5123 if wide is np.uint16 else 5125, "count": int(self.f.size), "type": "SCALAR"}]
        book = {"asset": {"version": "2.0", "generator": "holodeck tools/space-princess-set"}, "extensionsUsed": ["EXT_texture_webp"], "buffers": [{"byteLength": len(blob)}], "bufferViews": views, "accessors": acc, "images": [{"bufferView": 5, "mimeType": "image/webp"}], "textures": [{"extensions": {"EXT_texture_webp": {"source": 0}}}], "materials": [{"name": self.name, "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0}}], "meshes": [{"name": self.name, "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2, "COLOR_0": 3}, "indices": 4, "material": 0}]}], "nodes": [{"name": self.name, "mesh": 0}], "scenes": [{"nodes": [0]}], "scene": 0}
        head = json.dumps(book, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4)
        return struct.pack("<III", 0x46546C67, 2, 28 + len(head) + len(blob)) + struct.pack("<II", len(head), 0x4E4F534A) + head + struct.pack("<II", len(blob), 0x004E4942) + blob

    def save(self, folder):
        path = Path(folder) / f"{self.name}.glb"; path.write_bytes(self.bytes()); print(f"  {path.name}: {path.stat().st_size // 1024} KB", flush=True); return self

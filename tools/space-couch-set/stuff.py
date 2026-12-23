"""Flat pictures the room is papered and floored with, drawn in code."""
import numpy as np


def rough(shape, cells, seed, octaves=4):
    """Noise that repeats at the edges, 0 to 1. `cells` are how many bumps fit down and across."""
    out, weight, total = np.zeros(shape), 1.0, 0.0
    rng = np.random.default_rng(seed)
    for k in range(octaves):
        rows, cols = cells[0] * 2 ** k, cells[1] * 2 ** k
        if rows > shape[0] or cols > shape[1]:
            break
        grid = rng.random((rows, cols))
        y, x = np.arange(shape[0]) * rows / shape[0], np.arange(shape[1]) * cols / shape[1]
        y0, x0 = y.astype(int), x.astype(int)
        fy, fx = y - y0, x - x0
        fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None]
        a, b = grid[y0][:, x0], grid[y0][:, (x0 + 1) % cols]
        c, d = grid[(y0 + 1) % rows][:, x0], grid[(y0 + 1) % rows][:, (x0 + 1) % cols]
        out += weight * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        total += weight
        weight *= 0.55
    return out / total


def rgb(tone):
    return np.array([int(tone[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def wood(shape, tones, seed, turns=9.0):
    """Long grain running down the picture, from one dark tone to one light."""
    h, w = shape
    warp = rough(shape, (2, 3), seed)
    rings = np.sin((np.arange(w)[None] / w * 3 + warp * 1.4) * turns * 2 * np.pi / 3) * 0.5 + 0.5
    fibre = rough(shape, (4, w // 6), seed + 1, 3)
    k = np.clip(0.18 + 0.42 * rings * rough(shape, (3, 4), seed + 2) * 1.5 + 0.42 * fibre, 0, 1)[..., None]
    return rgb(tones[0]) * (1 - k) + rgb(tones[1]) * k


def planks(size=1024, metres=2.0, boards=12):
    """Oak boards of uneven length, laid along the room. Repeats every `metres`."""
    out, rng = np.zeros((size, size, 3)), np.random.default_rng(5)
    edges = np.round(np.linspace(0, size, boards + 1)).astype(int)
    for i in range(boards):
        a, b = edges[i], edges[i + 1]
        cut = int(rng.integers(size))
        for part in range(2):
            grain = wood((size, b - a), ("#7d4a25", "#c98a4f"), 100 + i * 7 + part, 3 + rng.random() * 3)
            shade = 0.82 + 0.3 * rng.random()
            rows = (np.arange(size // 2) + cut + part * size // 2) % size
            board = grain[rows] * shade
            board[:2] *= 0.42
            out[rows, a:b] = board
        out[:, a] *= 0.4
        out[:, a + 1] *= 0.75
    return np.clip(out, 0, 1)


def paper(width=1024, height=1396, across=1.5, up=2.05):
    """Atomic-age wallpaper: starbursts, boomerangs and small planets on deep teal."""
    from PIL import Image, ImageDraw
    over = 3
    w, h = width * over, height * over
    per = w / across
    base = Image.new("RGB", (w, h), "#1f6268")
    draw = ImageDraw.Draw(base)

    def star(x, y, r, tone, dot):
        for i in range(12):
            a, reach = i * np.pi / 6, r * (1 if i % 2 else 0.55)
            draw.line([(x + np.cos(a) * r * 0.12, y + np.sin(a) * r * 0.12), (x + np.cos(a) * reach, y + np.sin(a) * reach)], fill=tone, width=max(2, int(r * 0.035)))
            if i % 2:
                e = r * 0.055
                draw.ellipse([x + np.cos(a) * reach - e, y + np.sin(a) * reach - e, x + np.cos(a) * reach + e, y + np.sin(a) * reach + e], fill=dot)
        e = r * 0.13
        draw.ellipse([x - e, y - e, x + e, y + e], fill=dot)

    def planet(x, y, r, tone, ring):
        draw.ellipse([x - r * 1.9, y - r * 0.5, x + r * 1.9, y + r * 0.5], outline=ring, width=max(2, int(r * 0.12)))
        draw.pieslice([x - r, y - r, x + r, y + r], 180, 360, fill=tone)
        draw.ellipse([x - r, y - r, x + r, y + r], outline=tone, width=max(2, int(r * 0.1)))

    def boomerang(x, y, r, turn, tone):
        points = []
        for t in np.linspace(-1, 1, 24):
            a = t * 1.05
            points.append((np.sin(a) * r, -np.cos(a) * r + r * 0.6))
        for t in np.linspace(1, -1, 24):
            a = t * 1.05
            points.append((np.sin(a) * r * 0.86, -np.cos(a) * r * (0.72 + 0.16 * abs(t)) + r * 0.6))
        c, s = np.cos(turn), np.sin(turn)
        draw.polygon([(x + px * c - py * s, y + px * s + py * c) for px, py in points], fill=tone)

    step = across / 4
    for col in range(-1, 6):
        for row in range(-1, int(up / step) + 2):
            x, y = (col + 0.5 * (row % 2)) * step * per, row * step * per
            kind = (col % 4 * 2 + row) % 4
            if kind in (0, 2):
                star(x, y, step * per * 0.36, "#d9c48c" if kind else "#e8dcbb", "#dba236" if kind else "#e0764a")
            elif kind == 1:
                planet(x, y, step * per * 0.13, "#e0764a", "#e8dcbb")
            else:
                boomerang(x, y, step * per * 0.2, col * 1.3 + row, "#3f8d90")
    out = np.asarray(base.resize((width, height), Image.LANCZOS)) / 255
    fibre = rough((height, width), (height // 5, width // 5), 21, 2)[..., None]
    return np.clip(out * (0.93 + 0.14 * fibre), 0, 1)


def linear(picture):
    return np.where(picture <= 0.04045, picture / 12.92, ((picture + 0.055) / 1.055) ** 2.4)


def display(light):
    light = np.clip(light, 0, None)
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)

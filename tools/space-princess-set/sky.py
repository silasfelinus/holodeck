"""The sky over Pinkwake, all round and from twelve degrees under the horizon to overhead:

    python sky.py FOLDER

Dark above, a rose haze at the edge of the water, one great cloud to the right of the lane, and the cool of the
moon to the left of it. The moon and the leviathan are pieces of their own (places.py, creatures.py).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from clay import F, clamp, fbm, mix, noise, rgb, step

WIDE, HIGH, LOW = 4096, 1024, -12.0


def paint(az, el):
    """Degrees; the color there."""
    a, e = np.radians(az), np.radians(el); d = np.stack([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)], -1).astype(F); near = lambda x, y, wide, high: np.exp(-((((az - x + 180) % 360) - 180) / wide) ** 2 - ((el - y) / high) ** 2).astype(F)
    c = mix(rgb("#3a2a52"), rgb("#161629"), step(4, 34, el)[..., None]); c = mix(c, rgb("#0d0e1c"), step(30, 85, el)[..., None])
    warp = np.stack([fbm(d + 3.1, 2.1, 4), fbm(d + 7.7, 2.1, 4), fbm(d + 1.3, 2.1, 4)], -1) - 0.5; q = d + warp * 0.9; big, fine = fbm(q, 2.4, 5), fbm(q + 11, 6.5, 4)
    # Dust everywhere, a great cloud on the right, and its ember edge.
    dust = step(0.46, 0.75, big) * step(2, 16, el); c = mix(c, rgb("#473668"), (dust * 0.55)[..., None]); cloud = clamp(near(52, 30, 46, 26) * 1.25 + near(150, 42, 60, 30) * 0.5 + near(-120, 34, 40, 20) * 0.45); body = cloud * step(0.36, 0.66, big * 0.75 + fine * 0.25)
    c = mix(c, rgb("#7a3f92"), (body * 0.80)[..., None]); c = mix(c, rgb("#c0528c"), (body * step(0.50, 0.72, fine) * 0.75)[..., None]); ember = cloud * step(0.60, 0.74, big) * step(0.42, 0.62, fine); c = mix(c, rgb("#e0563a"), (ember * 0.70)[..., None]); c = mix(c, rgb("#ffc08a"), (ember * step(0.62, 0.75, fine) * 0.6)[..., None])
    lane = cloud * step(0.05, 0.0, np.abs(big - 0.49)) * 0.35; c = mix(c, rgb("#1a1230"), lane[..., None])
    c = mix(c, rgb("#3f8fa8"), (near(-34, 24, 26, 20) * (0.20 + 0.30 * step(0.4, 0.7, big)))[..., None])
    # Stars: many faint, few bright, none where a cloud is thick or the haze is.
    clear = (1 - body * 0.8) * step(5, 20, el); cell = np.stack([np.floor(az * 4.2 * np.maximum(0.12, np.cos(e))), np.floor(el * 4.2), np.zeros_like(az)], -1); pick = lambda k: np.abs(np.sin((cell[..., 0] * 127.1 + cell[..., 1] * 311.7 + k * 74.7)) * 43758.5453) % 1
    x, y = (az * 4.2 * np.maximum(0.12, np.cos(e))) % 1 - 0.25 - 0.5 * pick(1), (el * 4.2) % 1 - 0.25 - 0.5 * pick(2); size = 0.10 + 0.16 * pick(3) ** 6; star = (pick(4) > 0.80) * step(size, size * 0.2, np.hypot(x, y)) * (0.25 + 0.75 * pick(5) ** 3); tint = mix(rgb("#ffd9c4"), rgb("#c4ecff"), pick(6)[..., None]); c = c + tint * (star * clear)[..., None]
    # The haze, and two ranges of far land in it.
    c = mix(c, rgb("#9a6c9c"), (step(17, 3, el) * 0.62)[..., None]); c = mix(c, rgb("#d9a2c0"), (step(8.5, 0.5, el) * (0.62 + 0.38 * np.cos(np.radians(az + 20))) * 0.85)[..., None]); hill = lambda s, k: fbm(np.stack([np.sin(a) * s + k, np.cos(a) * s, a * 0 + k], -1).astype(F), 1.0, 4)
    for s, k, high, color in ((3.0, 5, 8.5, "#b77fa6"), (5.0, 9, 5.5, "#95587f"), (8.0, 2, 3.2, "#6f3f66")):
        top = (hill(s, k) - 0.36) * high * 2.1; c = mix(c, mix(rgb(color), rgb("#c793b6"), (step(2.5, 0.0, el) * 0.45)[..., None]), step(-0.06, 0.06, top - el)[..., None])
    return clamp(c)


if __name__ == "__main__":
    rows = []
    for y in np.array_split(np.arange(HIGH), 16):
        az, el = np.meshgrid((np.arange(WIDE) + 0.5) / WIDE * 360 - 180, 90 - (y + 0.5) / HIGH * (90 - LOW)); rows.append(paint(az.astype(F), el.astype(F)))
    picture = np.concatenate(rows); picture += np.random.default_rng(1).uniform(-0.6, 0.6, picture.shape) / 255; Image.fromarray(np.round(clamp(picture) * 255).astype("u1")).save(Path(sys.argv[1]) / "sky.webp", quality=90, method=6); print("sky.webp", (Path(sys.argv[1]) / "sky.webp").stat().st_size // 1024, "KB")

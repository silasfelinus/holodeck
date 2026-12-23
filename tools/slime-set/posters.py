"""The posters, the sign and the far end of the sewer, on one picture.

    python posters.py ART_DIR OUT_DIR

ART_DIR holds the Kind Robots pictures named in CARDS and slime-city-title.webp
(all are public pictures of the game's own site). Writes slime-pictures.webp,
2048 x 1408: four posters side by side on top, the sign and the skyline below.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART, OUT = Path(sys.argv[1]), Path(sys.argv[2])
CARDS = ("artimage-289588-8fac922f", "artimage-289684-c1f1e5da", "artimage-288365-29a503c2", "artimage-289582-97dad967")
INK, PAPER, LIME, PINK, VIOLET = (23, 15, 30), (255, 244, 217), (213, 255, 34), (255, 41, 158), (185, 120, 255)
rng = np.random.default_rng(5)
sheet = Image.new("RGBA", (2048, 1408), (0, 0, 0, 0))


def noise(w, h, cells, octaves=4):
    out = np.zeros((h, w))
    for k in range(octaves):
        n = cells * 2 ** k
        small = Image.fromarray((rng.random((max(2, n * h // w), n)) * 255).astype("uint8"))
        out += np.asarray(small.resize((w, h), Image.BICUBIC), float) / 255 / 2 ** k
    return (out - out.min()) / (out.max() - out.min())


for i, name in enumerate(CARDS):
    art = Image.open(ART / f"{name}.webp").convert("RGB").resize((512, 748), Image.LANCZOS)
    a = np.asarray(art, float)
    # Grime at the edges, and a bite out of the paper.
    y, x = np.mgrid[0:748, 0:512]
    edge = np.minimum(np.minimum(x, 511 - x), np.minimum(y, 747 - y))
    rag = noise(512, 748, 9)
    a *= np.clip(0.45 + edge / 60 + 0.4 * (rag - 0.5), 0.3, 1)[..., None]
    stain = np.clip((noise(512, 748, 4) - 0.66) * 6, 0, 1)[..., None] * 0.45
    a = a * (1 - stain) + np.array([96, 124, 16]) * stain
    alpha = np.where(edge > 5 + 16 * np.clip(rag - 0.35, 0, 1), 255, 0)
    sheet.paste(Image.fromarray(np.dstack([np.clip(a, 0, 255), alpha]).astype("uint8"), "RGBA"), (i * 512, 0))

# The sign: the game's own title, as large as it goes.
title = Image.open(ART / "slime-city-title.webp").convert("RGBA")
title = title.crop(title.getbbox())
k = min(980 / title.width, 330 / title.height)
title = title.resize((round(title.width * k), round(title.height * k)), Image.LANCZOS)
sheet.paste(title, (512 - title.width // 2, 748 + 24 + 170 - title.height // 2))

# Where the sewer comes out: the city, under a sick moon.
W, H, S = 1024, 640, 2
sky = Image.new("RGB", (W * S, H * S), INK)
top, low = np.array([44, 14, 74]), np.array([255, 60, 150])
ramp = np.linspace(0, 1, H * S)[:, None, None] ** 1.7
bands = np.floor(ramp * 9 + 0.5 * noise(W * S, H * S, 6)[..., None]) / 9
sky = Image.fromarray((top + (low - top) * np.clip(bands, 0, 1)).astype("uint8"), "RGB")
d = ImageDraw.Draw(sky)
d.ellipse([1180, 90, 1560, 470], fill=(225, 255, 90), outline=INK, width=10)
for cx, cy, r in ((1290, 210, 44), (1430, 330, 60), (1400, 180, 24), (1260, 350, 30)):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(176, 214, 40), outline=INK, width=5)
for layer, (tone, light, floor) in enumerate((((112, 42, 122), (255, 150, 200), 640), ((66, 26, 92), (213, 255, 34), 840), ((28, 14, 40), (255, 190, 80), 1040))):
    x = -40
    while x < W * S:
        w, h = int(rng.integers(90, 210)), int(rng.integers(120, 480) * (1.15 - 0.2 * layer))
        y = floor - h
        lean = int(rng.integers(-14, 15))
        d.polygon([(x, H * S), (x + lean, y), (x + w + lean, y + int(rng.integers(-30, 30))), (x + w, H * S)], fill=tone, outline=INK, width=7)
        kind = rng.integers(4)
        if kind == 0:
            d.line([(x + w / 2 + lean, y), (x + w / 2 + lean, y - 110)], fill=INK, width=8)
            d.ellipse([x + w / 2 + lean - 9, y - 124, x + w / 2 + lean + 9, y - 106], fill=PINK)
        elif kind == 1:
            d.rectangle([x + w * 0.2 + lean, y - 70, x + w * 0.8 + lean, y], fill=tone, outline=INK, width=7)
            for t in (0.3, 0.5, 0.7):
                d.line([(x + w * t + lean, y), (x + w * t + lean, y + 44)], fill=INK, width=5)
        for wy in range(y + 40, H * S, 46):
            for wx in range(x + 20, x + w - 28, 34):
                if rng.random() < 0.34:
                    d.rectangle([wx + lean, wy, wx + 15 + lean, wy + 22], fill=light if rng.random() < 0.85 else PINK)
        x += w + int(rng.integers(-24, 26))
# Slime over the outfall's lip.
edge = 40 + 60 * noise(W * S, 4, 24)[0]
for x in range(0, W * S, 4):
    d.rectangle([x, 0, x + 4, int(edge[x])], fill=(120, 170, 14))
    d.rectangle([x, int(edge[x]), x + 4, int(edge[x]) + 8], fill=INK)
sheet.paste(sky.resize((W, H), Image.LANCZOS).convert("RGBA"), (1024, 758))
OUT.mkdir(parents=True, exist_ok=True)
sheet.save(OUT / "slime-pictures.webp", quality=84, method=6)
print((OUT / "slime-pictures.webp").stat().st_size)
flat = Image.new("RGB", sheet.size, (60, 60, 70)); flat.paste(sheet, mask=sheet.split()[3]); flat.resize((1024, 704)).save("/tmp/pictures.png")

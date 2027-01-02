"""The one picture that everything in the Velvet Crypt wears. Painted in code; no photographs, nobody else's work."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SIZE = 2048
# Where each material lies, in pixels: left, top, wide, high. What repeats has GUTTER of itself round it.
GUTTER = 24
PLACES = {
    'velvet': (0, 0, 512, 512), 'tuft': (512, 0, 512, 512), 'stone': (1024, 0, 512, 512), 'check': (1536, 0, 512, 512),
    'sequin': (0, 512, 512, 512), 'drape': (512, 512, 512, 512), 'mirror': (1024, 512, 512, 512), 'vault': (1536, 512, 512, 512),
    'gilt': (0, 1024, 256, 256), 'wood': (256, 1024, 256, 256), 'carpet': (0, 1280, 512, 512), 'plain': (512, 1792, 128, 128), 'facet': (640, 1792, 256, 256),
    'sleeve': (512, 1024, 768, 768), 'door': (1280, 1024, 384, 704), 'name': (900, 1800, 1024, 224), 'bulb': (1800, 1408, 64, 64),
}
REPEATS = {'velvet', 'tuft', 'stone', 'check', 'sequin', 'drape', 'mirror', 'vault', 'gilt', 'wood', 'carpet', 'plain', 'facet'}
SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'


def rgb(text):
    return np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)], float)


def noise(w, h, cells, rng, rows=None):
    """Soft noise, 0 to 1, that meets itself at the edges."""
    gx, gy = cells, rows or cells
    g = rng.random((gy, gx))
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w * gx, y / h * gy
    i, j = u.astype(int), v.astype(int)
    a, b = u - i, v - j
    a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    at = lambda jj, ii: g[jj % gy, ii % gx]
    return (at(j, i) * (1 - a) + at(j, i + 1) * a) * (1 - b) + (at(j + 1, i) * (1 - a) + at(j + 1, i + 1) * a) * b


def layers(w, h, rng, first, count=4):
    total, much = np.zeros((h, w)), 0
    for k in range(count):
        total += noise(w, h, first * 2 ** k, rng) / 2 ** k
        much += 1 / 2 ** k
    return total / much


def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def velvet(n, rng, low, mid, high, flecks=0):
    f = layers(n, n, rng, 4)
    g = layers(n, n, rng, 9, 3)
    im = mix(mix(np.ones((n, n, 3)) * rgb(low), rgb(mid), step(.34, .62, f)), rgb(high), step(.58, .8, g) * .55)
    if flecks:
        im = dab(im, flecks, ['#c9a2ec', '#e27ad0', '#8f7be8'], rng, 5, 11)
    return im


def dab(im, count, colors, rng, small, big):
    """Strokes of a brush that wrap round the edges."""
    n = im.shape[0]
    out = Image.fromarray(im.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(out)
    for _ in range(count):
        x, y, a, s = rng.random() * n, rng.random() * n, rng.random() * math.pi, small + rng.random() * (big - small)
        c = tuple(int(v) for v in rgb(colors[int(rng.random() * len(colors))]))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                p = [(x + ox + math.cos(a + q) * s * r, y + oy + math.sin(a + q) * s * r) for q, r in ((.5, 1), (2.6, 1), (3.6, 1), (5.8, 1))]
                d.polygon(p, fill=c)
    return np.asarray(out).astype(float)


def paint_stone(n, rng):
    im = np.zeros((n, n, 3))
    f, g = layers(n, n, rng, 5), layers(n, n, rng, 16, 3)
    rows = 4
    h = n / rows
    y, x = np.mgrid[0:n, 0:n]
    wob = (noise(n, n, 7, rng) - .5) * 9
    wob2 = (noise(n, n, 6, rng) - .5) * 9
    for r in range(rows):
        cuts = sorted([(r * .37 + k / 3 + (rng.random() - .5) * .1) % 1 * n for k in range(3)])
        for k in range(3):
            a, b = cuts[k], cuts[(k + 1) % 3] + (n if k == 2 else 0)
            tone = .86 + rng.random() * .3
            hue = mix(np.ones((n, n, 3)) * rgb('#8d8497'), rgb('#b9a78f'), np.full((n, n), rng.random()))
            for o in (0, -n):
                u, v = x - o + wob, y + wob2 - r * h
                dx, dy = np.minimum(u - a, b - u), np.minimum(v, h - v)
                edge = np.minimum(dx, dy)
                inside = (edge > -1) & (u > a - 2) & (u < b + 2)
                lit = .72 + .34 * step(0, 16, edge) + .16 * step(18, 2, v) * step(0, 5, edge) - .18 * step(h - 20, h, v)
                col = hue * (tone * lit * (.8 + .4 * f))[..., None]
                im = np.where(inside[..., None], col, im)
                im = np.where((inside & (edge < 4))[..., None], rgb('#2a2033') * .9, im)
    bare = im.sum(2) == 0
    im[bare] = rgb('#2a2033')
    return im * (.88 + .24 * g)[..., None]


def paint_check(n, rng):
    """Two by two: old cream and black, and now and then the purple of the room in it."""
    y, x = np.mgrid[0:n, 0:n]
    half = n // 2
    f, g = layers(n, n, rng, 5), layers(n, n, rng, 11, 3)
    cream, black = mix(np.ones((n, n, 3)) * rgb('#e6d3b4'), rgb('#b58fc4'), step(.48, .78, f)), mix(np.ones((n, n, 3)) * rgb('#1f1729'), rgb('#4d2f6d'), step(.5, .8, g))
    im = np.where((((x // half) + (y // half)) % 2 == 0)[..., None], cream, black)
    u, v = x % half, y % half
    edge = np.minimum(np.minimum(u, half - 1 - u), np.minimum(v, half - 1 - v))
    im = im * (.8 + .2 * step(0, 12, edge))[..., None]
    im = np.where((edge < 2)[..., None], rgb('#150d1c'), im)
    return dab(im, 26, ['#f3e2c0', '#d9a6dc', '#3b2453', '#c98ab9'], rng, 4, 10) * .5 + im * .5


def paint_folds(n, rng, low, mid, high, count):
    y, x = np.mgrid[0:n, 0:n]
    bend = (noise(n, n, 3, rng) - .5) * 26
    t = (x + bend) / n * count
    f = .5 + .5 * np.cos(2 * np.pi * t + .8 * np.sin(2 * np.pi * t))
    g = layers(n, n, rng, 8, 3)
    return mix(mix(np.ones((n, n, 3)) * rgb(low), rgb(mid), step(.1, .6, f)), rgb(high), step(.72, 1, f) * (.4 + .6 * g))


def paint_sequin(n, rng):
    im = paint_folds(n, rng, '#7a4a12', '#d9992b', '#ffd66b', 4)
    out = Image.fromarray(im.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(out)
    grid = 40
    for j in range(grid):
        for i in range(grid):
            x, y = (i + (j % 2) * .5) * n / grid, (j + .5) * n / grid
            k = .62 + .62 * rng.random() ** 1.4
            base = im[int(y) % n, int(x) % n]
            c = np.clip(base * k + (rng.random() > .86) * np.array([95, 90, 70]), 0, 255)
            r = n / grid * .47
            for ox in (0, n):
                d.ellipse([x - r + ox, y - r, x + r + ox, y + r], fill=tuple(int(v) for v in c))
                if k > 1.02:
                    d.ellipse([x - r * .5 + ox, y - r * .62, x + r * .1 + ox, y - r * .1], fill=(255, 246, 206))
    return np.asarray(out).astype(float)


def paint_mirror(n, rng):
    """Tiles of looking glass, each a little askew, that hold the room's colors."""
    y, x = np.mgrid[0:n, 0:n]
    im = np.zeros((n, n, 3))
    k = 4
    w = n // k
    for j in range(k):
        for i in range(k):
            a = rng.random() * 2 * math.pi
            u, v = (x[:w, :w] / w - .5), (y[:w, :w] / w - .5)
            s = .5 + (u * math.cos(a) + v * math.sin(a)) * .8
            base = rgb(['#54407f', '#6b5a9c', '#413063', '#7d6bb0'][int(rng.random() * 4)])
            t = mix(np.ones((w, w, 3)) * base, rgb(['#b59ad8', '#d6a7e0', '#9fb4e6', '#e0b777'][int(rng.random() * 4)]), step(.35, .95, s) * .7)
            glint = np.abs(u * math.cos(a + 1) + v * math.sin(a + 1) - (rng.random() - .5) * .5)
            t = mix(t, rgb('#f3e9ff'), step(.05, .02, glint) * .32)
            e = np.minimum(np.minimum(x[:w, :w], w - 1 - x[:w, :w]), np.minimum(y[:w, :w], w - 1 - y[:w, :w]))
            t = np.where((e < 4)[..., None], rgb('#241a35'), t)
            t = np.where(((e >= 4) & (e < 9))[..., None], t * .55 + rgb('#e9dcff') * .45, t)
            im[j * w:(j + 1) * w, i * w:(i + 1) * w] = t
    return im


def paint_facet(n, rng):
    im = np.zeros((n, n, 3))
    k = 8
    w = n // k
    for j in range(k):
        for i in range(k):
            c = rgb(['#dfe6ff', '#b9aee8', '#8f86c8', '#f4e6ff', '#6b5f9e', '#ffe2a8', '#ffffff', '#a6c8ee'][int(rng.random() * 8)])
            t = np.ones((w, w, 3)) * c
            t[:2], t[-2:], t[:, :2], t[:, -2:] = (rgb('#2b2340'),) * 4
            im[j * w:(j + 1) * w, i * w:(i + 1) * w] = t
    return im


def paint_gilt(n, rng):
    f, g = layers(n, n, rng, 5), layers(n, n, rng, 12, 2)
    return mix(mix(np.ones((n, n, 3)) * rgb('#a8742a'), rgb('#e0ac4b'), step(.35, .6, f)), rgb('#ffe39a'), step(.6, .85, g) * .7)


def paint_wood(n, rng):
    f = noise(n, n, 3, rng, 22) * .6 + noise(n, n, 5, rng, 44) * .4
    return mix(mix(np.ones((n, n, 3)) * rgb('#3c2224'), rgb('#6f4030'), step(.3, .65, f)), rgb('#9a6340'), step(.68, .9, f) * .6)


def paint_tuft(n, rng):
    im = velvet(n, rng, '#4a1a5c', '#8a2f96', '#c95fc4')
    y, x = np.mgrid[0:n, 0:n]
    u, v = (x / n * 2) % 1 - .5, y / n
    swell = np.cos(np.pi * u) ** .5
    im = im * (.45 + .65 * swell * (.75 + .25 * np.sin(np.pi * v)))[..., None]
    return im


def sleeve(w, h, rng):
    """The record of 1974, as it hangs on the wall: four of them, in sequins, with nobody's face shown."""
    s = 2
    im = Image.new('RGB', (w * s, h * s), (243, 232, 206))
    d = ImageDraw.Draw(im)
    W, H = w * s, h * s
    d.rounded_rectangle([W * .2, H * .15, W * .96, H * .95], W * .2, fill=(146, 84, 190))
    d.ellipse([W * .36, H * .2, W * .8, H * .64], fill=(232, 158, 74))
    d.ellipse([W * .41, H * .25, W * .75, H * .59], fill=(247, 205, 110))
    f = lambda size: ImageFont.truetype(SERIF, int(size * s))
    d.text((W * .045, H * .035), 'MONSTRIQUE', font=f(66), fill=(40, 20, 54))
    d.text((W * .78, H * .05), '1974', font=f(40), fill=(150, 40, 110))
    for i in range(34):
        y = H * (.17 + i * .0225)
        d.rectangle([W * .05, y, W * (.1 + .07 * rng.random()), y + H * .007], fill=(96, 78, 104))
    people = [((34, 18, 42), (60, 34, 74), .31, 'bob'), ((205, 44, 62), (255, 146, 120), .49, 'mane'), ((32, 150, 138), (150, 240, 214), .67, 'tower'), ((222, 168, 60), (255, 232, 150), .85, 'crown')]
    for dark, lit, x, hair in people:
        cx, top, foot, k = W * x, H * .3, H * .93, W * .001
        outline = [(-26, 0), (-58, 22), (-66, 90), (-44, 172), (-62, 232), (-58, 330), (-82, 486), (82, 486), (58, 330), (62, 232), (44, 172), (66, 90), (58, 22), (26, 0)]
        scale = (foot - top) / 486
        d.polygon([(cx + a * k * 1.06, top + b * scale) for a, b in outline], fill=dark)
        for _ in range(520):
            b = rng.random() * 480
            half = np.interp(b, [0, 22, 90, 172, 232, 330, 486], [26, 58, 66, 44, 62, 58, 82])
            a, r = (rng.random() * 2 - 1) * half * .94, (1.2 + rng.random() * 2.4) * s
            d.ellipse([cx + a * k * 1.06 - r, top + b * scale - r, cx + a * k * 1.06 + r, top + b * scale + r], fill=lit if rng.random() > .4 else tuple(int(v * .6 + 60) for v in dark))
        shade, hy, r = (30, 16, 38), top - H * .05, W * .041
        d.rectangle([cx - r * .36, hy, cx + r * .36, top + 6], fill=shade)
        d.ellipse([cx - r * .82, hy - r * 1.1, cx + r * .82, hy + r * 1.05], fill=shade)
        if hair == 'bob':
            d.pieslice([cx - r * 1.3, hy - r * 1.5, cx + r * 1.3, hy + r * 1.5], 180, 360, fill=shade); d.rectangle([cx - r * 1.3, hy, cx + r * 1.3, hy + r * .9], fill=shade)
        if hair == 'mane':
            for i in range(16):
                a = math.pi * (.9 + i / 15 * 1.2); d.polygon([(cx, hy), (cx + math.cos(a) * r * 2.1, hy + math.sin(a) * r * 1.9 + r * .3), (cx + math.cos(a + .2) * r * 1.5, hy + math.sin(a + .2) * r * 1.5 + r * .3)], fill=shade)
            for q in (-1, 1): d.polygon([(cx + q * r * .4, hy - r), (cx + q * r * 1.15, hy - r * 2.3), (cx + q * r * 1.2, hy - r * .5)], fill=shade)
        if hair == 'tower':
            d.rounded_rectangle([cx - r * 1.0, hy - r * 2.9, cx + r * 1.0, hy + r * .2], r * .8, fill=shade); d.line([(cx - r * .5, hy - r * 2.5), (cx - r * .1, hy - r * 1.7), (cx - r * .5, hy - r * 1.2), (cx - r * .1, hy - r * .5)], fill=(240, 236, 250), width=5 * s)
        if hair == 'crown':
            d.rectangle([cx - r * 1.15, hy - r * .8, cx + r * 1.15, hy + r * 1.5], fill=shade); d.polygon([(cx - r * 1.1, hy - r * .8), (cx - r * .5, hy - r * 1.5), (cx, hy - r * 2.0), (cx + r * .5, hy - r * 1.5), (cx + r * 1.1, hy - r * .8)], fill=(222, 168, 60))
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(float)


def door(w, h, rng):
    im = velvet(704, rng, '#35194b', '#552a73', '#7d45a0')[:h, :w]
    pic = Image.fromarray(im.clip(0, 255).astype(np.uint8)).resize((w * 2, h * 2))
    d = ImageDraw.Draw(pic)
    cx, cy, R = w, h * .62, w * .44
    for k, c in ((1.1, (74, 40, 18)), (1, (236, 184, 84)), (.62, (255, 224, 142))):
        d.polygon([(cx + math.sin(i * math.pi / 5) * R * k * (1 if i % 2 == 0 else .42), cy - math.cos(i * math.pi / 5) * R * k * (1 if i % 2 == 0 else .42)) for i in range(10)], fill=c)
    f = ImageFont.truetype(SERIF, 62)
    for i, t in enumerate(('BACK TO', 'THE HALL')):
        d.text((w, h * 1.16 + i * 84), t, font=f, fill=(255, 222, 150), anchor='mm')
    d.ellipse([w * .16, h * 1.5, w * .34, h * 1.5 + w * .18], fill=(240, 190, 96))
    return np.asarray(pic.resize((w, h), Image.LANCZOS)).astype(float)


def name(w, h):
    """Her whole career in lights."""
    s = 2
    W, H = w * s, h * s
    size = 10
    while ImageFont.truetype(SERIF, size + 2).getlength('MONSTRIQUE') < W * .9:
        size += 2
    f = ImageFont.truetype(SERIF, size)
    glow, line = Image.new('RGB', (W, H)), Image.new('RGB', (W, H))
    ImageDraw.Draw(glow).text((W / 2, H / 2), 'MONSTRIQUE', font=f, fill=(255, 50, 170), anchor='mm', stroke_width=10, stroke_fill=(255, 50, 170))
    ImageDraw.Draw(line).text((W / 2, H / 2), 'MONSTRIQUE', font=f, fill=(255, 96, 196), anchor='mm', stroke_width=8, stroke_fill=(255, 226, 246))
    soft = np.asarray(glow.filter(ImageFilter.GaussianBlur(13))).astype(float) * .8
    return np.asarray(Image.fromarray(np.maximum(soft, np.asarray(line)).clip(0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(float)


def atlas():
    rng = np.random.default_rng(1974)
    out = np.zeros((SIZE, SIZE, 3))
    made = {
        'velvet': lambda n: velvet(n, rng, '#3a1450', '#6b2784', '#9a46b0', 34), 'vault': lambda n: velvet(n, rng, '#2a1242', '#4a2070', '#7138a0', 46),
        'tuft': lambda n: paint_tuft(n, rng), 'stone': lambda n: paint_stone(n, rng), 'check': lambda n: paint_check(n, rng), 'sequin': lambda n: paint_sequin(n, rng),
        'drape': lambda n: paint_folds(n, rng, '#3c1054', '#842a98', '#c452c2', 3), 'mirror': lambda n: paint_mirror(n, rng), 'gilt': lambda n: paint_gilt(n, rng), 'wood': lambda n: paint_wood(n, rng),
        'carpet': lambda n: velvet(n, rng, '#6d2374', '#b23c9c', '#ec7cc4', 14), 'plain': lambda n: np.full((n, n, 3), 250.), 'facet': lambda n: paint_facet(n, rng),
    }
    for key, (x, y, w, h) in PLACES.items():
        if key in REPEATS:
            n = w - 2 * GUTTER
            n -= n % 8
            one = made[key](n)
            big = np.take(np.take(one, np.arange(-GUTTER, h - GUTTER) % n, 0), np.arange(-GUTTER, w - GUTTER) % n, 1)
        elif key == 'sleeve': big = sleeve(w, h, rng)
        elif key == 'door': big = door(w, h, rng)
        elif key == 'name': big = name(w, h)
        elif key == 'bulb': big = np.full((h, w, 3), 255.)
        out[y:y + h, x:x + w] = big
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))


def spot(key):
    """The part of the picture a material may use, 0 to 1: left, top, right, bottom."""
    x, y, w, h = PLACES[key]
    if key in REPEATS:
        n = w - 2 * GUTTER
        n -= n % 8
        return (x + GUTTER) / SIZE, (y + GUTTER) / SIZE, (x + GUTTER + n) / SIZE, (y + GUTTER + n) / SIZE
    return (x + 1.5) / SIZE, (y + 1.5) / SIZE, (x + w - 1.5) / SIZE, (y + h - 1.5) / SIZE

"""What the made things of the estuary have in common: coral enamel in panels, with seams, hatches and lamps."""
import numpy as np

from clay import F, clamp, mix, noise, rgb, step, unit

CORAL, CORAL_LIGHT, CORAL_DEEP = rgb("#dd7c86"), rgb("#ffb4ae"), rgb("#8a3c50")
RED, RED_LIGHT, RED_DEEP = rgb("#d8483f"), rgb("#ff8a72"), rgb("#6e1f2e")
GREY, DARK, AMBER, GLASS, CREAM = rgb("#8b8796"), rgb("#2c2438"), rgb("#ffb52e"), rgb("#1b2440"), rgb("#ffe6d2")


def dice(*n):
    """One number from 0 to 1 for each cell."""
    s = np.sin(sum(np.floor(v) * k for v, k in zip(n, (127.1, 311.7, 74.7)))) * 43758.5453; return (s - np.floor(s)).astype(F)


def line(v, w):
    """1 on every whole number of `v`, `w` wide."""
    k = np.abs(v - np.round(v)); return step(w, w * 0.45, k)


def enamel(u, v, seam=0.035, body=CORAL, light=CORAL_LIGHT, deep=CORAL_DEEP, grey=0.10, lamps=0.05, shift=True):
    """Paint for a place `u`, `v` in panels; also how deep the seam is there. Each row is shifted by its own amount, as plates are."""
    v = np.asarray(v, F); u = np.asarray(u, F) + dice(v, v * 0 + 3) * (0.9 if shift else 0); n = dice(u, v); fu, fv = u - np.floor(u), v - np.floor(v)
    # Long plates: many a seam between two of them has been filled and painted over.
    s = np.maximum(line(u, seam * 0.6) * (dice(np.round(u) + 0.1, v + 5) > 0.35), line(v, seam * 0.6) * (dice(u, np.round(v) + 0.1) > 0.25))
    c = mix(body, light, (n * 0.28)[..., None]); c = mix(c, deep, (step(0.86, 0.861, n) * 0.30)[..., None]); c = mix(c, GREY * (0.75 + 0.3 * n[..., None]), step(1 - grey * 0.45, 1 - grey * 0.45 + 0.001, n)[..., None])
    # A hatch in some: a dark slot with a lit window or two.
    m = dice(u + 31, v + 7); hole = (np.abs(fu - 0.5) < 0.30) & (np.abs(fv - 0.5) < 0.16) & (m > 1 - 0.13); c = np.where(hole[..., None], DARK, c); glow = (np.abs(fu - 0.5) < 0.22) & (np.abs(fv - 0.5) < 0.07) & (m > 1 - lamps); c = np.where(glow[..., None], mix(AMBER, CREAM, 0.5), c)
    c = mix(c, deep * 0.8, (s * 0.62)[..., None]); edge = np.maximum(step(seam * 3, seam * 1.2, fu), step(seam * 3, seam * 1.2, fv)) * (1 - s); c = mix(c, light * 1.05, (edge * 0.16)[..., None])
    return clamp(c).astype(F), (s + hole * 0.8).astype(F)

// Wood type for the wasteland's signs: thin stems and slabs like bricks, as a
// frontier printer would have it, drawn here because no headset has such a font.
// Each letter is a few shapes on a square one high; `y` runs down.
type Path = Pick<CanvasRenderingContext2D, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill'>
type Pen = {
  /** A stem from y0 to y1. */ v(x: number, y0?: number, y1?: number): void
  /** A slab, its middle at x. */ s(x: number, y: number, wide?: number): void
  /** A bar. */ h(x0: number, x1: number, y: number, thick?: number): void
  /** A slanting stem, `top` and `foot` its middles. */ d(x0: number, y0: number, x1: number, y1: number, thick?: number): void
  /** Part of a ring in that box, from one turn to another: 0 is up, 0.25 right. */ o(x0: number, y0: number, x1: number, y1: number, from?: number, to?: number): void
}
const STEM = 0.15, SLAB = 0.17, BAR = 0.1
const LETTERS: Record<string, [number, (p: Pen) => void]> = {
  A: [0.74, p => { p.d(0.36, 0, 0.13, 1, 0.12); p.d(0.38, 0, 0.61, 1, 0.17); p.h(0.2, 0.54, 0.62); p.s(0.13, 0.83, 0.26); p.s(0.6, 0.83, 0.28); p.s(0.36, 0, 0.26) }],
  B: [0.62, p => { p.v(0.14); p.o(0.1, 0, 0.56, 0.53, 0, 0.5); p.o(0.1, 0.45, 0.6, 1, 0, 0.5); p.h(0, 0.33, 0, SLAB); p.h(0, 0.35, 0.83, SLAB); p.h(0.1, 0.33, 0.45) }],
  C: [0.6, p => { p.o(0.02, 0, 0.62, 1, 0.42, 1.08); p.h(0.42, 0.56, 0.02, 0.34); p.h(0.42, 0.56, 0.7, 0.26) }],
  D: [0.64, p => { p.v(0.14); p.o(0.0, 0, 0.62, 1, 0, 0.5); p.h(0, 0.32, 0, SLAB); p.h(0, 0.32, 0.83, SLAB) }],
  E: [0.58, p => { p.v(0.14); p.h(0, 0.54, 0, SLAB); p.h(0, 0.56, 0.83, SLAB); p.h(0.1, 0.4, 0.45); p.h(0.44, 0.54, 0, 0.32); p.h(0.46, 0.56, 0.68, 0.32); p.h(0.34, 0.41, 0.38, 0.24) }],
  F: [0.56, p => { p.v(0.14); p.h(0, 0.54, 0, SLAB); p.s(0.15, 0.83, 0.34); p.h(0.1, 0.4, 0.47); p.h(0.44, 0.54, 0, 0.32); p.h(0.34, 0.41, 0.4, 0.24) }],
  G: [0.64, p => { p.o(0.02, 0, 0.62, 1, 0.36, 1.08); p.h(0.42, 0.56, 0.02, 0.34); p.v(0.52, 0.55, 1); p.h(0.36, 0.64, 0.52, 0.13) }],
  H: [0.7, p => { p.v(0.15); p.v(0.55); p.h(0.15, 0.55, 0.45); for (const x of [0.15, 0.55]) { p.s(x, 0, 0.3); p.s(x, 0.83, 0.3) } }],
  I: [0.34, p => { p.v(0.17); p.s(0.17, 0, 0.34); p.s(0.17, 0.83, 0.34) }],
  J: [0.5, p => { p.v(0.34, 0, 0.7); p.s(0.34, 0, 0.34); p.o(0, 0.36, 0.42, 1, 0.25, 0.75); p.h(0, 0.15, 0.6, 0.2) }],
  K: [0.7, p => { p.v(0.15); p.d(0.56, 0.05, 0.22, 0.56, 0.12); p.d(0.32, 0.4, 0.58, 0.95, 0.17); p.s(0.15, 0, 0.3); p.s(0.15, 0.83, 0.3); p.s(0.55, 0, 0.28); p.s(0.57, 0.83, 0.28) }],
  L: [0.56, p => { p.v(0.14); p.s(0.15, 0, 0.34); p.h(0, 0.54, 0.83, SLAB); p.h(0.43, 0.54, 0.62, 0.38) }],
  M: [0.84, p => { p.v(0.14); p.v(0.7); p.d(0.18, 0.02, 0.42, 0.84, 0.15); p.d(0.66, 0.02, 0.42, 0.84, 0.12); p.s(0.12, 0, 0.24); p.s(0.72, 0, 0.24); p.s(0.14, 0.83, 0.27); p.s(0.7, 0.83, 0.27) }],
  N: [0.72, p => { p.v(0.14, 0, 1); p.v(0.58, 0, 1); p.d(0.16, 0.02, 0.56, 0.98, 0.17); p.s(0.11, 0, 0.22); p.s(0.58, 0, 0.28); p.s(0.14, 0.83, 0.28) }],
  O: [0.64, p => p.o(0.01, 0, 0.63, 1)],
  P: [0.6, p => { p.v(0.14); p.o(0.05, 0, 0.58, 0.6, 0, 0.5); p.h(0, 0.33, 0, SLAB); p.h(0.1, 0.33, 0.43, SLAB); p.s(0.15, 0.83, 0.34) }],
  Q: [0.64, p => { p.o(0.01, 0, 0.63, 1); p.d(0.36, 0.7, 0.58, 1.12, 0.15) }],
  R: [0.68, p => { p.v(0.14); p.o(0.05, 0, 0.58, 0.56, 0, 0.5); p.h(0, 0.33, 0, SLAB); p.h(0.1, 0.33, 0.42, 0.14); p.d(0.33, 0.5, 0.55, 0.95, 0.17); p.s(0.15, 0.83, 0.32); p.s(0.56, 0.83, 0.24) }],
  S: [0.58, p => { p.o(0.02, 0, 0.54, 0.56, 0.5, 1.1); p.o(0.04, 0.44, 0.57, 1, 0, 0.6); p.h(0.4, 0.51, 0.02, 0.3); p.h(0.05, 0.16, 0.68, 0.3) }],
  T: [0.62, p => { p.v(0.31); p.h(0, 0.62, 0, SLAB); p.h(0, 0.1, 0, 0.36); p.h(0.52, 0.62, 0, 0.36); p.s(0.31, 0.83, 0.34) }],
  U: [0.7, p => { p.v(0.15, 0, 0.7); p.v(0.55, 0, 0.7); p.o(0.075, 0.3, 0.625, 1, 0.25, 0.75); p.s(0.15, 0, 0.3); p.s(0.55, 0, 0.28) }],
  V: [0.7, p => { p.d(0.14, 0, 0.36, 1, 0.17); p.d(0.57, 0, 0.34, 1, 0.12); p.s(0.14, 0, 0.28); p.s(0.57, 0, 0.25) }],
  W: [0.98, p => { p.d(0.13, 0, 0.29, 1, 0.16); p.d(0.48, 0, 0.3, 1, 0.11); p.d(0.48, 0, 0.67, 1, 0.16); p.d(0.85, 0, 0.67, 1, 0.11); p.s(0.13, 0, 0.26); p.s(0.48, 0, 0.24); p.s(0.85, 0, 0.24) }],
  X: [0.68, p => { p.d(0.13, 0, 0.55, 1, 0.17); p.d(0.54, 0, 0.13, 1, 0.12); for (const x of [0.13, 0.55]) { p.s(x, 0, 0.26); p.s(x, 0.83, 0.26) } }],
  Y: [0.68, p => { p.d(0.13, 0, 0.35, 0.56, 0.17); p.d(0.56, 0, 0.35, 0.56, 0.12); p.v(0.35, 0.5, 1); p.s(0.13, 0, 0.26); p.s(0.56, 0, 0.24); p.s(0.35, 0.83, 0.34) }],
  Z: [0.56, p => { p.h(0.01, 0.54, 0, SLAB); p.h(0.01, 0.55, 0.83, SLAB); p.d(0.45, 0.08, 0.11, 0.92, 0.17); p.h(0.01, 0.11, 0, 0.32); p.h(0.45, 0.55, 0.68, 0.32) }],
  0: [0.56, p => p.o(0, 0, 0.55, 1)], 1: [0.38, p => { p.v(0.21); p.h(0.02, 0.2, 0.1, 0.14); p.s(0.2, 0.83, 0.38) }],
  2: [0.56, p => { p.o(0.02, 0, 0.53, 0.6, 0.75, 1.42); p.d(0.44, 0.42, 0.1, 0.92, 0.15); p.h(0.02, 0.54, 0.83, SLAB) }], 3: [0.54, p => { p.o(0, 0, 0.5, 0.54, 0.8, 1.5); p.o(0, 0.44, 0.53, 1, 0, 0.7) }],
  4: [0.6, p => { p.d(0.38, 0, 0.07, 0.68, 0.12); p.h(0, 0.58, 0.62, 0.13); p.v(0.41); p.s(0.41, 0.83, 0.32) }], 5: [0.56, p => { p.h(0.07, 0.5, 0, SLAB); p.v(0.13, 0, 0.45); p.o(0, 0.36, 0.55, 1, 0, 0.72); p.h(0.07, 0.3, 0.36, 0.13) }],
  6: [0.56, p => { p.o(0, 0.36, 0.55, 1); p.o(0, 0, 0.6, 1.1, 0.72, 1.06) }], 7: [0.54, p => { p.h(0, 0.53, 0, SLAB); p.d(0.45, 0.08, 0.2, 1, 0.15) }],
  8: [0.56, p => { p.o(0.03, 0, 0.52, 0.54); p.o(0, 0.44, 0.55, 1) }], 9: [0.56, p => { p.o(0, 0, 0.55, 0.64); p.o(-0.05, -0.1, 0.55, 1, 0.22, 0.56) }],
  '.': [0.2, p => p.h(0.02, 0.18, 0.84, 0.16)], ',': [0.2, p => { p.h(0.02, 0.18, 0.84, 0.16); p.d(0.13, 0.95, 0.06, 1.16, 0.09) }], '\'': [0.2, p => { p.h(0.02, 0.18, 0, 0.15); p.d(0.13, 0.1, 0.06, 0.32, 0.09) }],
  ':': [0.2, p => { p.h(0.02, 0.18, 0.3, 0.16); p.h(0.02, 0.18, 0.84, 0.16) }], '!': [0.22, p => { p.d(0.11, 0, 0.11, 0.7, 0.17); p.h(0.03, 0.19, 0.84, 0.16) }], '-': [0.36, p => p.h(0.02, 0.33, 0.44, 0.14)], '&': [0.66, p => { p.o(0.08, 0, 0.46, 0.5); p.o(0, 0.42, 0.52, 1, 0.3, 1.02); p.d(0.16, 0.36, 0.58, 0.98, 0.15); p.h(0.42, 0.66, 0.5, 0.11) }],
  '?': [0.52, p => { p.o(0, 0, 0.5, 0.56, 0.78, 1.46); p.v(0.24, 0.48, 0.7); p.h(0.15, 0.32, 0.84, 0.16) }], '>': [0.7, p => { p.h(0, 0.5, 0.42, 0.16); p.d(0.38, 0.14, 0.62, 0.52, 0.16); p.d(0.62, 0.48, 0.38, 0.86, 0.16) }], '<': [0.7, p => { p.h(0.2, 0.7, 0.42, 0.16); p.d(0.32, 0.14, 0.08, 0.52, 0.16); p.d(0.08, 0.48, 0.32, 0.86, 0.16) }],
}
const SPACE = 0.3, GAP = 0.055
/** How wide a line of it is, for letters one high. */
export function typeWidth(text: string): number { let wide = 0; for (const letter of text.toUpperCase()) wide += (LETTERS[letter]?.[0] ?? SPACE) + GAP; return Math.max(0, wide - GAP) }
/** Letters it cannot set, for a test to complain about. */
export function untypable(text: string): string[] { return [...text.toUpperCase()].filter(letter => letter !== ' ' && !LETTERS[letter]) }
/** Sets a line with the top left of its first letter there, in whatever the canvas fills with. */
export function setType(c: Path, text: string, left: number, top: number, high: number, squeeze = 1) {
  let at = left
  const wide = high * squeeze
  const poly = (points: readonly (readonly [number, number])[]) => { c.beginPath(); points.forEach(([x, y], i) => { const px = at + x * wide, py = top + y * high; if (i) c.lineTo(px, py); else c.moveTo(px, py) }); c.closePath(); c.fill() }
  const bar = (x0: number, y0: number, x1: number, y1: number) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
  const pen: Pen = {
    v: (x, y0 = 0, y1 = 1) => bar(x - STEM / 2, y0, x + STEM / 2, y1),
    s: (x, y, w = 0.3) => bar(x - w / 2, y, x + w / 2, y + SLAB),
    h: (x0, x1, y, thick = BAR) => bar(x0, y, x1, y + thick),
    d: (x0, y0, x1, y1, thick = STEM) => { const k = thick / 2 * Math.hypot(1, (x1 - x0) / (y1 - y0 || 1)); poly([[x0 - k, y0], [x0 + k, y0], [x1 + k, y1], [x1 - k, y1]]) },
    o: (x0, y0, x1, y1, from = 0, to = 1) => {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, steps = Math.max(6, Math.ceil((to - from) * 28)), side: [number, number][] = [], back: [number, number][] = []
      // Rounder than a box and squarer than an egg.
      const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.82
      for (let i = 0; i <= steps; i++) { const a = (from + (to - from) * i / steps) * Math.PI * 2, s = round(Math.sin(a)), k = -round(Math.cos(a)); side.push([cx + s * rx, cy + k * ry]); back.unshift([cx + s * Math.max(0.01, rx - STEM), cy + k * Math.max(0.01, ry - SLAB)]) }
      poly([...side, ...back])
    },
  }
  for (const letter of text.toUpperCase()) { const glyph = LETTERS[letter]; glyph?.[1](pen); at += ((glyph?.[0] ?? SPACE) + GAP) * wide }
}

// Everything that is modelled, as plain numbers: the bridge, the ship round it, the reef it
// flies through, the pickets and the Pearl Seahorse. Color is in the corners; its fourth number
// is how much a surface glows by itself. For creatures the color says which part it is instead
// (back, belly, fin), and the shader has the palettes, so one body can change its mind.
import { ARCH, CREW, DECK, DESK, EYE, LILT, PAWS, RAD, WINDOW_SIDE, archAt, crewPlace, deskPoint, shellPoint, windowAt } from './plan.ts'
import type { V3 } from './plan.ts'

export type Shape = { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] }
export type RGBA = readonly [number, number, number, number]
export const shape = (): Shape => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] })
export const rgba = (hex: string, glow = 0): RGBA => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).concat(glow) as unknown as RGBA
export const triangles = (s: Shape) => s.indices.length / 3

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }, mix = (a: number, b: number, k: number) => a + (b - a) * k
const mixed = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => mix(v, b[i]!, k))
/** A number between 0 and 1 that is always the same one. */
export const dice = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

function corner(o: Shape, p: V3, n: V3, uv: readonly [number, number], c: readonly number[]) { o.positions.push(...p); o.normals.push(...n); o.uvs.push(...uv); o.colors.push(...c); return o.positions.length / 3 - 1 }
/** Three corners, turned the way Babylon reads as the front: away from their own normals. */
function tri(o: Shape, a: number, b: number, c: number) {
  const P = (i: number): V3 => [o.positions[i * 3]!, o.positions[i * 3 + 1]!, o.positions[i * 3 + 2]!], N = (i: number): V3 => [o.normals[i * 3]!, o.normals[i * 3 + 1]!, o.normals[i * 3 + 2]!]
  const g = cross(sub(P(b), P(a)), sub(P(c), P(a))); if (Math.hypot(...g) < 1e-10) return
  if (dot(g, add(add(N(a), N(b)), N(c))) > 0) o.indices.push(a, c, b); else o.indices.push(a, b, c)
}
/** Rows of corners, sewn together. */
function sew(o: Shape, rows: readonly (readonly number[])[]) { for (let i = 1; i < rows.length; i++) for (let k = 1; k < rows[i]!.length; k++) { const a = rows[i - 1]![k - 1]!, b = rows[i - 1]![k]!, c = rows[i]![k - 1]!, d = rows[i]![k]!; tri(o, a, b, c); tri(o, b, d, c) } }
function flat(o: Shape, points: readonly V3[], normal: V3, color: readonly number[]) { const first = points.map((p, i) => corner(o, p, normal, [i / points.length, 0], color))[0]!; for (let i = 2; i < points.length; i++) tri(o, first, first + i - 1, first + i) }
/** Adds one shape to another, moved by `at` and turned into the three directions of `axes`. */
export function put(o: Shape, s: Shape, at: V3 = [0, 0, 0], axes: readonly [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], size: number | V3 = 1, color?: readonly number[]) {
  const k: V3 = typeof size === 'number' ? [size, size, size] : size, first = o.positions.length / 3, to = (v: V3): V3 => [0, 1, 2].map(i => axes[0][i]! * v[0] + axes[1][i]! * v[1] + axes[2][i]! * v[2]) as V3
  for (let i = 0; i < s.positions.length; i += 3) { o.positions.push(...add(at, to([s.positions[i]! * k[0], s.positions[i + 1]! * k[1], s.positions[i + 2]! * k[2]]))); o.normals.push(...unit(to([s.normals[i]! / k[0], s.normals[i + 1]! / k[1], s.normals[i + 2]! / k[2]]))) }
  o.uvs.push(...s.uvs); if (color) for (let i = 0; i < s.positions.length / 3; i++) o.colors.push(...color); else o.colors.push(...s.colors)
  const odd = dot(cross(axes[0], axes[1]), axes[2]) * k[0] * k[1] * k[2] < 0
  for (let i = 0; i < s.indices.length; i += 3) { const [a, b, c] = [s.indices[i]!, s.indices[i + 1]!, s.indices[i + 2]!].map(v => v + first) as V3; if (odd) o.indices.push(a, c, b); else o.indices.push(a, b, c) }
  return o
}
/** Turned to face along `way`, with `up` as near up as that allows: right, up, ahead. */
export function facing(way: V3, up: V3 = [0, 1, 0]): [V3, V3, V3] { const z = unit(way), x = unit(cross(up, z)); return [x, cross(z, x), z] }

export function ball(around: number, rings: number, color: readonly number[], of: (v: V3) => readonly number[] = () => color): Shape {
  const o = shape(), rows: number[][] = []
  for (let j = 0; j <= rings; j++) { const a = j / rings * Math.PI, row: number[] = []; for (let k = 0; k <= around; k++) { const b = k / around * Math.PI * 2, n: V3 = [Math.sin(b) * Math.sin(a), Math.cos(a), Math.cos(b) * Math.sin(a)]; row.push(corner(o, n, n, [k / around, j / rings], of(n))) } rows.push(row) }
  sew(o, rows); return o
}
export function ring(radius: number, thick: number, around: number, sides: number, color: readonly number[], of: (turn: number) => readonly number[] = () => color, squash = 1): Shape {
  const o = shape(), rows: number[][] = []
  for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, out: V3 = [Math.sin(a), Math.cos(a), 0], row: number[] = []; for (let k = 0; k <= sides; k++) { const b = k / sides * Math.PI * 2, n: V3 = [out[0] * Math.cos(b), out[1] * Math.cos(b), Math.sin(b)]; row.push(corner(o, [out[0] * (radius + thick * Math.cos(b)), out[1] * (radius + thick * Math.cos(b)), Math.sin(b) * thick * squash], n, [i / around, k / sides], of(i / around))) } rows.push(row) }
  sew(o, rows); return o
}
/** A box with its edges cut off, so that they catch the light. */
export function box(w: number, h: number, d: number, color: readonly number[], cut = Math.min(w, h, d) * 0.18, top = color): Shape {
  const o = shape(), half: V3 = [w / 2, h / 2, d / 2]
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, n: V3 = [0, 0, 0]; n[axis] = s
    flat(o, [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => { const p: V3 = [0, 0, 0]; p[axis] = s * half[axis]!; p[u] = a! * (half[u]! - cut); p[v] = b! * (half[v]! - cut); return p }), n, axis === 1 && s > 0 ? top : color)
  }
  for (let axis = 0; axis < 3; axis++) for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, n: V3 = [0, 0, 0]; n[u] = a; n[v] = b
    const at = (e: number, outer: 0 | 1): V3 => { const p: V3 = [0, 0, 0]; p[axis] = e * (half[axis]! - cut); p[u] = a * (half[u]! - (outer ? 0 : cut)); p[v] = b * (half[v]! - (outer ? cut : 0)); return p }
    flat(o, [at(-1, 0), at(-1, 1), at(1, 1), at(1, 0)], unit(n), (u === 1 && a > 0) || (v === 1 && b > 0) ? top : color)
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) flat(o, [[a * half[0], b * (half[1] - cut), c * (half[2] - cut)], [a * (half[0] - cut), b * half[1], c * (half[2] - cut)], [a * (half[0] - cut), b * (half[1] - cut), c * half[2]]], unit([a, b, c]), b > 0 ? top : color)
  return o
}
/** A profile turned round the upright axis. */
export function turned(profile: readonly (readonly [number, number, readonly number[]])[], around: number, from = 0, to = Math.PI * 2): Shape {
  const o = shape()
  for (let i = 0; i < profile.length - 1; i++) { const [r0, y0, c] = profile[i]!, [r1, y1] = profile[i + 1]!, l = Math.hypot(r1 - r0, y1 - y0) || 1, rows: number[][] = [[], []]; for (let k = 0; k <= around; k++) { const a = mix(from, to, k / around), s = Math.sin(a), z = Math.cos(a), n: V3 = [s * (y1 - y0) / l, -(r1 - r0) / l, z * (y1 - y0) / l]; rows[0]!.push(corner(o, [s * r0, y0, z * r0], n, [k / around, 0], c)); rows[1]!.push(corner(o, [s * r1, y1, z * r1], n, [k / around, 1], c)) } sew(o, rows) }
  return o
}
/** A flat figure with a little body: a heart, a star, a paw. */
export function slab(outline: readonly (readonly [number, number])[], deep: number, color: readonly number[], edge = color): Shape {
  const o = shape(), n = outline.length, mid = outline.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]) as [number, number]
  for (const s of [-1, 1]) { const c = corner(o, [mid[0], mid[1], s * deep * 0.9], [0, 0, s], [0.5, 0.5], color), rim = outline.map(([x, y]) => corner(o, [x * 0.9 + mid[0] * 0.1, y * 0.9 + mid[1] * 0.1, s * deep / 2], unit([(x - mid[0]) * 0.5, (y - mid[1]) * 0.5, s]), [0, 0], color)); for (let i = 0; i < n; i++) tri(o, c, rim[i]!, rim[(i + 1) % n]!)
    const out = outline.map(([x, y]) => corner(o, [x, y, 0], unit([x - mid[0], y - mid[1], s * 0.25]), [0, 0], edge)), again = outline.map(([x, y]) => corner(o, [x * 0.9 + mid[0] * 0.1, y * 0.9 + mid[1] * 0.1, s * deep / 2], unit([x - mid[0], y - mid[1], s]), [0, 0], edge)); for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(o, out[i]!, out[j]!, again[i]!); tri(o, out[j]!, again[j]!, again[i]!) } }
  return o
}
export const heartLine = (size: number, points = 22): [number, number][] => Array.from({ length: points }, (_, i) => { const t = i / points * Math.PI * 2; return [size * 0.0625 * 16 * Math.sin(t) ** 3, size * 0.0625 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] })
export const starLine = (size: number, points = 5, deep = 0.48): [number, number][] => Array.from({ length: points * 2 }, (_, i) => { const a = i / points * Math.PI, r = i % 2 ? size * deep : size; return [Math.sin(a) * r, Math.cos(a) * r] })

type Knot = { at: V3; r: number; up: V3 }
const curve = (p: readonly number[][], t: number): number[] => { const n = p.length - 1, x = Math.max(0, Math.min(n - 1e-6, t * n)), i = Math.floor(x), f = x - i, a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(n, i + 2)]!; return b.map((v, k) => 0.5 * (2 * v + (c[k]! - a[k]!) * f + (2 * a[k]! - 5 * v + 4 * c[k]! - d[k]!) * f * f + (3 * v - a[k]! - 3 * c[k]! + d[k]!) * f ** 3)) }
/** A point on a line of knots, which way it goes there and where its back is. */
export function along(knots: readonly Knot[], t: number): { at: V3; r: number; ahead: V3; up: V3; side: V3 } {
  const rows = knots.map(k => [...k.at, k.r, ...k.up]), p = curve(rows, t), q = curve(rows, Math.min(1, t + 0.004)), b = curve(rows, Math.max(0, t - 0.004))
  const ahead = unit([q[0]! - b[0]!, q[1]! - b[1]!, q[2]! - b[2]!]), want: V3 = [p[4]!, p[5]!, p[6]!], up = unit(add(want, ahead, -dot(want, ahead)))
  return { at: [p[0]!, p[1]!, p[2]!], r: Math.max(0.01, p[3]!), ahead, up, side: cross(up, ahead) }
}
/** A body along those knots: uv.x is how far along it, and `of` says what each part is, by how near its back it is (1 back, -1 belly). */
export function body(knots: readonly Knot[], steps: number, around: number, of: (back: number, t: number) => readonly number[], wide = 1): Shape {
  const o = shape(), rows: number[][] = []
  for (let i = 0; i <= steps; i++) { const t = i / steps, k = along(knots, t), row: number[] = [], a0 = along(knots, Math.max(0, t - 0.008)), a1 = along(knots, Math.min(1, t + 0.008)), lean = (a1.r - a0.r) / Math.max(1e-4, Math.hypot(...sub(a1.at, a0.at))); for (let j = 0; j <= around; j++) { const a = j / around * Math.PI * 2, n = unit([0, 1, 2].map(x => k.up[x]! * Math.cos(a) + k.side[x]! * Math.sin(a) / wide - k.ahead[x]! * lean) as V3); row.push(corner(o, [0, 1, 2].map(x => k.at[x]! + (k.up[x]! * Math.cos(a) + k.side[x]! * Math.sin(a) * wide) * k.r) as V3, n, [t, j / around], of(Math.cos(a), t))) } rows.push(row) }
  sew(o, rows); return o
}
/** One spike of a fin: a blade with a soft belly to it. */
function spike(o: Shape, at: V3, up: V3, ahead: V3, high: number, long: number, thick: number, color: readonly number[], u: number, lean = 0.55) {
  const side = unit(cross(up, ahead)), tip = add(add(at, up, high), ahead, long * lean), a = add(at, ahead, -long / 2), b = add(at, ahead, long / 2), m = add(add(at, up, high * 0.42), ahead, long * lean * 0.35)
  for (const s of [-1, 1]) { const mid = add(m, side, s * thick), n = unit(add(side.map(v => v * s) as V3, up, 0.25)), i = corner(o, a, n, [u, 0], color), j = corner(o, b, n, [u, 0], color), t = corner(o, tip, n, [u, 1], color), c = corner(o, mid, n, [u, 0.5], color); tri(o, i, c, t); tri(o, c, j, t); tri(o, i, j, c) }
}

// ---- The bridge -------------------------------------------------------------------------
const NIGHT = '#2a1258', PLUM = '#47198a', GRAPE = '#6a2bc4', HOT = '#ff3da8', ROSE = '#ff8fd0', SKY = '#36dcff', SUN = '#ffd23a', LIME = '#a6ff4d', INK = '#150a33', CREAM = '#fff0fb'
export const RAINBOW = ['#ff4b6e', '#ff9a2e', '#ffe23d', '#63f06a', '#35d8ff', '#8f6bff', '#ff62d2'] as const
export const rainbowAt = (t: number, glow = 0): readonly number[] => { const x = ((t % 1) + 1) % 1 * RAINBOW.length, i = Math.floor(x); return mixed(rgba(RAINBOW[i % 7]!, glow), rgba(RAINBOW[(i + 1) % 7]!, glow), x - i) }

/** The shell with its two openings, its lit rims, the deck and everything that is fixed to it. */
export function bridgeShape(): Shape {
  const o = shape(), night = rgba(NIGHT), plum = rgba(PLUM)
  // The shell, three degrees at a time: below the opening, above it, or all the way up.
  const angles: number[] = []; for (let a = -180; a <= 180; a += 3) angles.push(a); for (const e of [-WINDOW_SIDE, WINDOW_SIDE, -180 + ARCH.side, 180 - ARCH.side]) for (const d of [-0.01, 0.01]) angles.push(e + d); angles.sort((a, b) => a - b)
  const open = (a: number) => Math.abs(a) <= WINDOW_SIDE ? windowAt(a) : Math.abs(a) >= 180 - ARCH.side ? archAt(180 - Math.abs(a)) : null
  const patch = (from: (a: number) => number, to: (a: number) => number, list: number[], rows: number) => {
    const lines: number[][] = []
    for (const a of list) { const row: number[] = []; for (let j = 0; j <= rows; j++) { const el = mix(from(a), to(a), j / rows), p = shellPoint(a, el), n = unit(sub([0, EYE, 0], p)), rib = Math.abs(((a + 360) % 24) - 12) < 1.6, tone = mixed(mixed(night, plum, Math.max(0, Math.min(1, (el + 30) / 80))), rgba(GRAPE), rib ? 0.75 : 0.12 + Math.max(0, Math.cos(a * RAD)) * 0.18); row.push(corner(o, p, n, [a / 360, el / 90], [...tone.slice(0, 3), 0])) } lines.push(row) }
    sew(o, lines)
  }
  for (let i = 1; i < angles.length; i++) { const pair = [angles[i - 1]!, angles[i]!], mid = (pair[0]! + pair[1]!) / 2, hole = open(mid)
    if (!hole) { patch(() => -25, () => 90, pair, 14); continue }
    const edge = (key: 'low' | 'high') => (a: number) => open(Math.max(mid - 1.5, Math.min(mid + 1.5, a)))?.[key] ?? open(mid)![key]
    if (hole.low > -24.9) patch(() => -25, a => Math.max(-25, edge('low')(a)), pair, 2); patch(edge('high'), () => 90, pair, 9) }
  // A rainbow round the viewport, and a pink band round the way out to the back.
  const rim = (points: V3[], r: number, of: (t: number) => readonly number[], closed: boolean) => { const knots = points.map(at => ({ at, r, up: unit(sub([0, EYE, 0], at)) })); if (closed) knots.push(knots[0]!); put(o, body(knots, points.length * 2, 7, (_, t) => of(t))) }
  const edge = (degrees: number, top: boolean): V3 => shellPoint(degrees, top ? windowAt(degrees)!.high : windowAt(degrees)!.low, 0.05), list = Array.from({ length: 53 }, (_, i) => -WINDOW_SIDE + i * WINDOW_SIDE / 26)
  const loop = [...list.map(a => edge(a, true)), ...list.slice(1, -1).reverse().map(a => edge(a, false))]
  rim(loop, 0.075, t => rainbowAt(t * 2, 0.85), true); rim(loop.map(p => add(p, unit(sub(p, [0, EYE, 0])), 0.13)), 0.16, () => rgba(INK), true)
  const arch = Array.from({ length: 31 }, (_, i) => -ARCH.side + 0.4 + i * (ARCH.side - 0.4) / 15).map(a => shellPoint(180 + a, Math.max(-14, archAt(a)!.high), 0.05)); rim(arch, 0.1, () => rgba(HOT, 0.55), false)
  // Strips of light along both walls, over the crew and under them.
  for (const s of [-1, 1]) for (const [el, r] of [[47, 0.05], [-7, 0.035]] as const) put(o, body(Array.from({ length: 15 }, (_, i) => { const at = shellPoint(s * (85 + i * 3.6), el + (el > 0 ? Math.sin(i / 14 * Math.PI) * 7 : 0), 0.06); return { at, r, up: unit(sub([0, EYE, 0], at)) } }), 42, 7, (_, t) => el > 0 ? rainbowAt(t * 0.95, 0.9) : rgba(HOT, 0.85)))
  // The deck: a wide floor with lit circles, and the step that the chair stands on.
  const deck: number[][] = []; for (let n = 0; n < 16; n++) { const j = Math.ceil(n / 2), tone = Math.floor(n / 2) % 2, row: number[] = []; for (let k = 0; k <= 72; k++) { const a = k / 72 * Math.PI * 2, far = (5.35 + 2.75 * Math.max(0, -Math.cos(a)) ** 2) * j / 8; row.push(corner(o, [Math.sin(a) * far, DECK, Math.cos(a) * far], [0, 1, 0], [k / 72, j / 8], tone ? rgba('#4a24a0') : rgba('#35157a'))) } deck.push(row) } sew(o, deck)
  for (const [r, c] of [[2.35, HOT], [3.9, SKY]] as const) put(o, turned([[r, DECK + 0.006, rgba(c, 0.9)], [r + 0.045, DECK + 0.006, rgba(c, 0.9)]].reverse() as never, 72))
  put(o, turned([[1.5, DECK, rgba(PLUM)], [1.5, -0.05, rgba(ROSE, 0.6)], [1.46, 0, rgba('#381a80')], [0, 0, rgba('#381a80')]], 48)); put(o, slab(heartLine(0.8), 0.006, rgba(HOT, 0.25)), [0, 0.006, 0.55], [[1, 0, 0], [0, 0, 1], [0, 1, 0]])
  chair(o); desk(o); consoles(o)
  // Stickers, as a talented kid would have them: everywhere, and none quite straight.
  const colors = [HOT, SKY, SUN, LIME, ROSE, '#b98bff', '#ff9a2e']
  for (let i = 0, n = 0; i < 260 && n < 64; i++) { const a = dice(i) * 360 - 180, el = dice(i + 500) * 74 - 6, hole = open(a), near = open(a - 5) ?? open(a + 5), big = 0.11 + dice(i + 900) ** 2 * 0.24; if ((hole && el < hole.high + 7) || (near && el < near.high + 7 && el > near.low - 7)) continue; n++; const p = shellPoint(a, el, 0.03), [x, y, z] = facing(unit(sub([0, EYE, 0], p))), t = dice(i + 77) * 1.4 - 0.7, c = Math.cos(t), s = Math.sin(t), axes: [V3, V3, V3] = [add(x.map(v => v * c) as V3, y, s), add(y.map(v => v * c) as V3, x, -s), z]; put(o, slab(n % 3 ? starLine(big) : heartLine(big), 0.012, rgba(CREAM, 0.5)), p, axes, 1.22); put(o, slab(n % 3 ? starLine(big) : heartLine(big), 0.03, rgba(colors[n % 7]!, 0.55)), p, axes) }
  return o
}
/** The captain's chair: pink, buttoned, and with ears of its own, low enough to look back over. */
function chair(o: Shape) {
  const pink = rgba('#ff5db4'), dark = rgba('#c22a8a'), gold = rgba(SUN, 0.2)
  put(o, turned([[0.30, 0, rgba(INK)], [0.30, 0.05, gold], [0.09, 0.09, rgba(PLUM)], [0.09, 0.34, rgba(PLUM)], [0.24, 0.40, dark]], 24), [0, 0, -0.18])
  put(o, box(0.62, 0.13, 0.58, pink, 0.05), [0, 0.45, -0.14]); put(o, box(0.60, 0.36, 0.13, pink, 0.055), [0, 0.67, -0.47], [[1, 0, 0], [0, 0.985, -0.17], [0, 0.17, 0.985]])
  for (const s of [-1, 1]) {
    put(o, slab([[-0.13, 0], [0, 0.19], [0.13, 0]], 0.09, pink, dark), [s * 0.19, 0.845, -0.49]); put(o, slab([[-0.07, 0.01], [0, 0.115], [0.07, 0.01]], 0.11, rgba(ROSE, 0.3)), [s * 0.19, 0.845, -0.485])
    put(o, box(0.10, 0.07, 0.50, dark, 0.03), [s * 0.37, 0.66, -0.10]); put(o, box(0.05, 0.20, 0.07, rgba(PLUM), 0.015), [s * 0.37, 0.54, -0.24]); put(o, ball(12, 8, rgba(s < 0 ? SKY : SUN, 0.5)), [s * 0.37, 0.735, 0.08], undefined, 0.042)
  }
  for (const [x, y] of [[-0.14, 0.61], [0.14, 0.61], [0, 0.68], [-0.14, 0.76], [0.14, 0.76]] as const) put(o, ball(8, 5, gold), [x, y, -0.385 - (y - 0.74) * 0.17], undefined, 0.016)
}
/** The curved desk. The picture on it is laid over its slope by whoever draws it. */
function desk(o: Shape) {
  const H = DESK.half, rows: number[][] = [], plum = rgba('#391a86'), under: number[][] = []
  for (let i = 0; i <= 40; i++) { const a = -H + i * H / 20, c = Math.cos(a * RAD), s = Math.sin(a * RAD), n = unit([-s * 0.45, 0.89, -c * 0.45]); rows.push([0, 0.5, 1].map(u => corner(o, deskPoint(a, u), n, [i / 40, u], plum)))
    under.push([[DESK.far, DESK.high], [DESK.far + 0.02, DESK.high - 0.06], [DESK.far - 0.06, 0.2], [DESK.far - 0.02, 0]].map(([r, y]) => corner(o, [s * r!, y!, c * r!], [s, 0, c], [0, 0], rgba(INK)))) }
  sew(o, rows); sew(o, under)
  for (const [up, r, glow] of [[0, 0.022, 0.8], [1, 0.022, 0.8]] as const) put(o, body(Array.from({ length: 13 }, (_, i) => ({ at: deskPoint(-H + i * H / 6, up, 0), r, up: [0, 1, 0] as V3 })), 36, 7, (_, t) => up ? rainbowAt(t, glow) : rgba(HOT, glow)))
  // Front skirt, toward the knees.
  const skirt: number[][] = []; for (let i = 0; i <= 40; i++) { const a = -H + i * H / 20, c = Math.cos(a * RAD), s = Math.sin(a * RAD); skirt.push([[DESK.near, DESK.low], [DESK.near + 0.07, DESK.low - 0.12], [DESK.far - 0.06, 0]].map(([r, y]) => corner(o, [s * r!, y!, c * r!], [-s, 0, -c], [0, 0], rgba('#240f5e')))) } sew(o, skirt)
  // Big friendly knobs at both ends.
  for (const s of [-1, 1]) for (const [i, c] of [SUN, LIME, SKY].entries()) put(o, turned([[0.034, 0, rgba(INK)], [0.034, 0.02, rgba(c, 0.45)], [0.02, 0.034, rgba(c, 0.45)], [0, 0.038, rgba(c, 0.45)]], 14), deskPoint(s * (30.5 + i * 5), 0.5, 0.0))
  put(o, turned([[0.09, 0, rgba(INK)], [0.09, 0.03, rgba(SUN, 0.3)], [0.055, 0.05, rgba(HOT, 0.9)], [0, 0.055, rgba(HOT, 0.9)]], 20), [LILT.at[0], LILT.at[1] - 0.30, LILT.at[2]]); put(o, turned([[0.05, DECK, rgba(PLUM)], [0.035, LILT.at[1] - 0.30, rgba(PLUM)]], 12), [LILT.at[0], 0, LILT.at[2]])
}
/** The mark of each pilot, from the game's own shapes on the instruments. */
export function markShape(mark: string, size: number, color: readonly number[]): Shape {
  const o = shape(); if (mark === 'rings') { put(o, ring(size * 0.9, size * 0.13, 24, 6, color)); put(o, ring(size * 0.45, size * 0.13, 18, 6, color)) } else if (mark === 'star') put(o, slab(starLine(size, 3, 0.36), size * 0.3, color)); else if (mark === 'needle') put(o, slab([[0, size * 1.25], [size * 0.36, 0], [0, -size * 1.25], [-size * 0.36, 0]], size * 0.3, color)); else for (const a of [0, 1, 2, 3]) put(o, slab([[0, 0], [size * 0.38, size * 0.55], [0, size * 1.1], [-size * 0.38, size * 0.55]], size * 0.3, color), [0, 0, 0], [[Math.cos(a * Math.PI / 2), Math.sin(a * Math.PI / 2), 0], [-Math.sin(a * Math.PI / 2), Math.cos(a * Math.PI / 2), 0], [0, 0, 1]])
  return o
}
/** A curved bench in front of each of the crew, which is also where each picture ends. */
function consoles(o: Shape) {
  for (const c of CREW) {
    const at = crewPlace(c), to = unit([-at[0], 0, -at[2]]), [x, , z] = facing(to), lit = rgba(c.color, 0.75), top = c.foot + 0.14
    const s = shape(); put(s, turned([[0.50, 0, rgba(INK)], [0.50, 0.06, lit], [0.47, 0.09, rgba('#32157a')], [0.47, top - 0.05, rgba(c.color, 0.1)], [0.55, top, lit], [0.55, top + 0.03, rgba('#4a22a6')], [0.34, top + 0.05, rgba('#4a22a6')]], 26, -1.75, 1.75))
    put(s, markShape(c.mark, 0.125, rgba(c.color, 0.95)), [0, top * 0.53, 0.485]); for (const k of [-1, 1]) put(s, slab(heartLine(0.05), 0.03, rgba(ROSE, 0.5)), [k * 0.27, top * 0.53, 0.40], facing([k * 0.56, 0, 0.83]))
    for (const [i, k] of [-0.9, -0.6, 0.6, 0.9].entries()) put(s, ball(8, 5, rgba([SUN, LIME, SKY, HOT][i]!, 0.7)), [Math.sin(k) * 0.46, top + 0.05, Math.cos(k) * 0.46], undefined, 0.028)
    put(o, s, add(at, to, 0.02), [x, [0, 1, 0], z])
  }
}

// ---- The ship round it --------------------------------------------------------------------
/** What a captain sees of the ship: two paws ahead, and behind, a long back with stripes, two fins and a tail that will not keep still (its own shape). */
export function hullShape(): Shape {
  const o = shape(), pink = rgba('#ff86cc'), pale = rgba('#ffc4e6'), deep = rgba('#e0389a')
  for (const p of PAWS) {
    const from: V3 = [p[0] * 0.92, p[1] - 0.5, 2.5]; put(o, body([{ at: from, r: 1.05, up: [0, 1, 0] }, { at: [p[0], p[1] - 0.1, 6.5], r: 1.0, up: [0, 1, 0] }, { at: [p[0], p[1], 9.8], r: 1.0, up: [0, 1, 0] }, { at: [p[0], p[1], 11.2], r: 0.86, up: [0, 1, 0] }, { at: [p[0], p[1], 11.75], r: 0.06, up: [0, 1, 0] }], 22, 18, (_, t) => t > 0.55 ? pale : Math.sin(t * 46) > 0.35 ? deep : pink))
    for (const k of [-0.5, 0, 0.5]) put(o, ball(10, 7, rgba(HOT, 0.35)), [p[0] + k, p[1] + 0.30 - Math.abs(k) * 0.35, 11.35], undefined, [0.2, 0.24, 0.2]); put(o, ring(0.66, 0.1, 22, 8, rgba(SUN, 0.5)), [p[0], p[1] - 0.05, 11.4])
  }
  const stripe = (back: number, t: number) => back > -0.2 && Math.sin(t * 62 + back * 1.4) > 0.45 ? rgba(HOT) : back > -0.35 ? pink : pale
  put(o, body([{ at: [0, -3.9, -5], r: 3.3, up: [0, 1, 0] }, { at: [0, -4.1, -11], r: 3.7, up: [0, 1, 0] }, { at: [0, -4.1, -19], r: 3.8, up: [0, 1, 0] }, { at: [0, -3.7, -27], r: 3.0, up: [0, 1, 0] }, { at: [0, -3.1, -33], r: 1.8, up: [0, 1, 0] }, { at: [0, -2.9, -35.5], r: 0.3, up: [0, 1, 0] }], 46, 30, stripe, 1.25))
  for (const s of [-1, 1]) {
    // A back foot each, with an engine in it.
    put(o, body([{ at: [s * 4.0, -4.6, -20], r: 1.5, up: [0, 1, 0] }, { at: [s * 5.6, -4.3, -25], r: 1.45, up: [0, 1, 0] }, { at: [s * 6.3, -3.9, -30], r: 1.25, up: [0, 1, 0] }, { at: [s * 6.4, -3.8, -32.5], r: 1.05, up: [0, 1, 0] }], 18, 16, (_, t) => t > 0.8 ? rgba(SUN, 0.2) : Math.sin(t * 30) > 0.5 ? deep : pink)); put(o, ring(1.0, 0.16, 24, 8, rgba(CREAM, 0.7)), [s * 6.4, -3.8, -32.6])
    const fin = shape(); put(fin, slab([[0, 0], [1.2, 3.4], [3.9, 4.5], [5.6, 3.6], [4.3, 0]], 0.34, rgba('#b04dff'), rgba(SUN, 0.4))); put(o, fin, [s * 2.9, -1.4, -14], [[0, 0, -1], unit([s * 0.5, 0.87, 0]), unit([-s * 0.87, 0.5, 0])])
  }
  for (const z of [-10, -16, -22]) put(o, slab(heartLine(0.62), 0.16, rgba(CREAM, 0.35)), [0, -0.33 + (z < -20 ? 0.16 : 0), z], [[1, 0, 0], [0, -0.05, -1], [0, 1, -0.05]])
  return o
}
/** The tail: uv.x is how far along it, and the shader sways it by that. */
export const tailShape = (): Shape => { const o = body([{ at: [0, -2.5, -31], r: 0.95, up: [0, 1, 0] }, { at: [0, -1.3, -35], r: 0.9, up: [0, 1, -0.4] }, { at: [0, 2.4, -38], r: 0.85, up: [0, 0.2, -1] }, { at: [0, 6.4, -37.4], r: 0.82, up: [0, 0.3, -1] }, { at: [0, 8.9, -34.6], r: 0.86, up: [0, 1, 0] }, { at: [0, 9.0, -32.2], r: 0.8, up: [0, 1, 0.4] }, { at: [0, 8.3, -31], r: 0.1, up: [0, 0.5, 1] }], 40, 14, (_, t) => Math.sin(t * 44) > 0.3 ? rgba(HOT) : t > 0.86 ? rgba('#ffe3f4') : rgba('#ff86cc')); return o }

// ---- Pinkwake Estuary, in the flight's own units -------------------------------------------
/** An arch of coral to fly through: fat knuckles of it, as the painted ones are. It opens along z and stands on the water. */
export function archShape(): Shape {
  const o = shape(), n = 13, R = 7.4
  for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * Math.PI * 1.16, p: V3 = [Math.sin(a) * R, Math.cos(a) * R - 1.4, Math.sin(i * 2.1) * 0.25], k = 1.32 + 0.16 * Math.sin(i * 1.7); put(o, ball(14, 9, rgba(i % 2 ? '#ff6f9f' : '#ff8fb0')), p, facing([0, 0, 1], unit([Math.sin(a), Math.cos(a), 0])), [1.15 * k * 0.9, 1.0, 1.15], i % 2 ? rgba('#ff5f98') : rgba('#ff93ad')) }
  for (let i = 0; i < 16; i++) { const a = (dice(i) - 0.5) * 2.6, r = R + 1.0; put(o, body([{ at: [0, 0, 0], r: 0.2, up: [1, 0, 0] }, { at: [dice(i + 3) * 0.5 - 0.25, 0.7, 0], r: 0.15, up: [1, 0, 0] }, { at: [dice(i + 7) * 1.1 - 0.55, 1.5 + dice(i + 9), 0], r: 0.09, up: [1, 0, 0] }], 4, 5, () => rgba(i % 2 ? '#c33bff' : '#ff3da8', 0.15)), [Math.sin(a) * r, Math.cos(a) * r - 1.4, dice(i + 21) * 1.4 - 0.7], facing([0, 0, 1], unit([Math.sin(a), Math.cos(a), 0]))) }
  return o
}
/** A stand of coral reaching out of the water. */
export function coralShape(seed = 0): Shape {
  const o = shape(), limb = (at: V3, way: V3, long: number, r: number, deep: number, n: number) => { const end = add(at, way, long), bend = add(add(at, way, long * 0.5), [dice(n) - 0.5, 0, dice(n + 1) - 0.5], long * 0.28); put(o, body([{ at, r, up: [1, 0, 0.1] }, { at: bend, r: r * 0.86, up: [1, 0, 0.1] }, { at: end, r: r * 0.66, up: [1, 0, 0.1] }], 3, 5, () => [1, 1, 1, 0])); if (!deep) { put(o, ball(6, 4, [1, 1, 1, 0.5]), end, undefined, r * 0.95); return } for (const k of [0, 1, 2].slice(0, deep > 1 ? 3 : 2)) limb(end, unit([way[0] + (dice(n * 3 + k) - 0.5) * 1.6, 0.9 + dice(n + k) * 0.4, way[2] + (dice(n * 5 + k) - 0.5) * 1.6]), long * 0.72, r * 0.68, deep - 1, n * 3 + k + 1) }
  limb([0, -1, 0], [0, 1, 0], 2.4, 0.36, 2, seed + 3); return o
}
/** A glass buoy: a pearl in a gold ring. */
export function buoyShape(): Shape { const o = shape(); put(o, ball(11, 7, [1, 1, 1, 0.35])); put(o, ring(1.12, 0.14, 16, 5, rgba(SUN, 0.25)), [0, 0, 0], [[1, 0, 0], [0, 0, 1], [0, 1, 0]]); put(o, slab(starLine(0.34), 0.12, rgba(SUN, 0.5)), [0, 1.5, 0]); return o }
/** The palace at the end of the water. */
export function palaceShape(): Shape {
  const o = shape(), wall = rgba('#9a7bff', 0.55), roof = rgba('#ff6fd0', 0.6), tower = (x: number, z: number, r: number, h: number) => { put(o, turned([[r, 0, wall], [r * 0.92, h, wall]], 10), [x, 0, z]); put(o, turned([[r * 1.35, h, roof], [0, h + r * 4.2, roof]], 10), [x, 0, z]); put(o, ball(6, 4, rgba(SUN, 1)), [x, h + r * 4.3, z], undefined, r * 0.3) }
  for (const [x, z, r, h] of [[0, 0, 2, 17], [-4, 1, 1.5, 12], [4, 1, 1.5, 12], [-7.5, 0, 1.3, 8], [7.5, 0, 1.3, 8], [-2.2, -2, 1, 9], [2.2, -2, 1, 9], [-10.5, 1, 1, 5], [10.5, 1, 1, 5]] as const) tower(x, z, r, h); put(o, box(20, 4, 4, wall, 0.3), [0, 2, 0]); return o
}

// ---- Who is out there -----------------------------------------------------------------------
/** Parts by color: red is back, green belly, blue fin. The fourth number glows. */
const BACK: RGBA = [1, 0, 0, 0], BELLY: RGBA = [0, 1, 0, 0], FIN: RGBA = [0, 0, 1, 0.12]
const split = (back: number) => { const k = Math.max(0, Math.min(1, (back + 0.35) / 0.3)); return [k, 1 - k, 0, 0] }
/** A seahorse picket: a fish that was made into a craft. It looks along -z. */
export function picketShape(): Shape {
  const o = shape(), up: V3 = [0, 1, 0]
  put(o, body([{ at: [0, 0.1, -1.55], r: 0.1, up }, { at: [0, 0.08, -1.3], r: 0.27, up }, { at: [0, 0.05, -0.95], r: 0.25, up }, { at: [0, 0.1, -0.5], r: 0.66, up }, { at: [0, 0.1, 0.15], r: 0.78, up }, { at: [0, 0, 0.9], r: 0.5, up }, { at: [0, -0.1, 1.5], r: 0.2, up }, { at: [0, -0.1, 1.7], r: 0.06, up }], 24, 14, (back, t) => t < 0.3 ? [0, 1, 0, 0.1] : split(back), 0.82))
  for (let i = 0; i < 6; i++) spike(o, [0, 0.66 - Math.abs(i - 1.6) * 0.06, -0.55 + i * 0.29], unit([0, 1, 0.2]), [0, 0, 1], 0.85 - i * 0.07, 0.34, 0.06, FIN, 0.3 + i * 0.1)
  for (const s of [-1, 1]) { spike(o, [s * 0.5, -0.15, 0.2], unit([s, -0.35, 0.2]), [0, 0, 1], 0.95, 0.6, 0.05, FIN, 0.5); spike(o, [0, -0.1, 1.5], unit([0, s, 0.55]), [0, 0, 1], 0.85, 0.5, 0.05, FIN, 1); put(o, ball(12, 9, [1, 1, 1, 1]), [s * 0.47, 0.36, -0.68], undefined, 0.24) }
  return o
}
/** The black of an eye, for whoever has woken up. */
export function pupilShape(at: readonly V3[], size: number, out: number): Shape { const o = shape(); for (const p of at) { const way = unit([Math.sign(p[0]) * 0.42, 0.06, -1]); put(o, ball(12, 8, rgba('#1a0b3c')), add(p, way, out), facing(way), [size, size * 1.15, size * 0.42]); put(o, ball(8, 6, rgba('#ffffff', 1)), add(add(p, way, out + size * 0.34), [Math.sign(p[0]) * -0.0 + size * 0.28, size * 0.42, 0]), undefined, size * 0.3) } return o }
export const PICKET_EYES: readonly V3[] = [[-0.47, 0.36, -0.68], [0.47, 0.36, -0.68]]
/** A collar: gold, with a heart for a lock. */
export function collarShape(r = 1): Shape { const o = shape(); put(o, ring(r, r * 0.17, 30, 9, rgba(SUN, 0.25), t => Math.floor(t * 20) % 2 ? rgba('#ffe98a', 0.5) : rgba('#ffb52e', 0.15)), [0, 0, 0], undefined); for (const s of [-1, 1]) put(o, slab(heartLine(r * 0.44), r * 0.24, rgba('#ff3d6e', 0.9), rgba('#ffe98a', 0.5)), [0, -r * 1.08, s * r * 0.1]); return o }
/** The station beside the rail: a shell of a place with a ring of lit windows. */
export function stationShape(): Shape {
  const o = shape(), hull = rgba('#ffb3dc'), blue = rgba('#3ec9ff')
  put(o, turned([[0.05, -2.1, rgba(SUN, 0.5)], [0.3, -1.5, hull], [1.1, -0.85, rgba('#ff7fc4')], [1.95, -0.2, hull], [1.95, 0.15, blue], [1.3, 0.75, rgba('#8ce9ff')], [0.5, 1.2, rgba('#8ce9ff')], [0, 1.3, rgba('#8ce9ff')]], 26)); put(o, ring(2.35, 0.22, 36, 9, hull, t => Math.floor(t * 24) % 2 ? rgba(SUN, 1) : rgba('#ff7fc4')), [0, 0, 0], [[1, 0, 0], [0, 0, 1], [0, 1, 0]])
  for (const a of [0, 2.1, 4.2]) put(o, body([{ at: [0, 0, 0], r: 0.13, up: [1, 0, 0] }, { at: [0, 1.0, 0.1], r: 0.09, up: [1, 0, 0] }, { at: [0, 1.7, 0.45], r: 0.05, up: [1, 0, 0] }], 6, 7, (_, t) => t > 0.85 ? rgba(HOT, 1) : rgba('#b98bff')), [Math.sin(a) * 1.0, 0.8, Math.cos(a) * 1.0], facing([Math.sin(a), 0, Math.cos(a)])); return o
}
/** Two halves of a shell with a pearl between. */
export function podShape(): Shape { const o = shape(); for (const s of [-1, 1]) { const half = shape(); for (let i = -3; i <= 3; i++) { const a = i * 0.4; put(half, body([{ at: [0, 0, 0], r: 0.1, up: [0, 0, -1] }, { at: [Math.sin(a) * 0.6, Math.cos(a) * 0.5, -0.24], r: 0.24, up: [0, 0, -1] }, { at: [Math.sin(a) * 1.0, Math.cos(a) * 0.95, 0.05], r: 0.18, up: [0, 0, -1] }], 7, 7, () => rgba(i % 2 ? '#ff5fb4' : '#ffb0da', 0.15))) } put(o, half, [0, s * 0.05, 0.15], [[1, 0, 0], [0, s * 0.92, 0.38], [0, -s * 0.38, 0.92]]) } put(o, ball(16, 12, rgba('#fff2ff', 0.75)), [0, 0, -0.1], undefined, 0.52); return o }
/** A friendly shot: a fat heart, point first. */
export const heartShape = (): Shape => slab(heartLine(1, 18), 0.75, [1, 1, 1, 1])
/** One of theirs: a burr of light. */
export function burrShape(): Shape { const o = shape(); put(o, ball(9, 7, [1, 1, 1, 1]), undefined, undefined, 0.62); for (const v of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.6, 0.6], [-0.6, 0.6, -0.6], [0.6, -0.6, -0.6], [-0.6, -0.6, 0.6]] as V3[]) { const u = unit(v), s = unit(Math.abs(u[1]) > 0.9 ? [1, 0, 0] : cross(u, [0, 1, 0])); spike(o, [u[0] * 0.5, u[1] * 0.5, u[2] * 0.5], u, s, 0.72, 0.42, 0.14, [0.72, 0.6, 0.72, 1], 0, 0) } return o }

// ---- The Pearl Seahorse, from where its rules have it -----------------------------------------
/** From the back of the head down the neck, along the ground and round the coil that holds the pod. */
export const BOSS: readonly Knot[] = [
  { at: [-2.5, 4.3, -0.9], r: 0.84, up: [0.25, 0.65, 0.7] }, { at: [-2.15, 3.2, -0.05], r: 0.84, up: [0.7, 0.35, 0.65] }, { at: [-1.75, 1.8, 0.05], r: 0.90, up: [0.85, 0.1, 0.5] }, { at: [-2.05, 0.3, 0.25], r: 1.12, up: [0.8, 0.2, 0.55] },
  { at: [-1.65, -1.35, 0.3], r: 1.38, up: [0.6, 0.65, 0.4] }, { at: [0.1, -2.35, 0.25], r: 1.48, up: [0.1, 1, 0.2] }, { at: [2.3, -2.75, 0.2], r: 1.45, up: [-0.15, -0.8, 0.5] }, { at: [4.6, -1.9, 0.3], r: 1.38, up: [0.8, -0.6, 0.35] },
  { at: [5.5, 0.3, 0.7], r: 1.30, up: [1, 0.1, 0.25] }, { at: [4.5, 2.35, 1.0], r: 1.20, up: [0.6, 0.8, 0.2] }, { at: [2.4, 2.9, 1.3], r: 1.08, up: [-0.1, 1, 0.2] }, { at: [0.75, 1.9, 1.7], r: 0.96, up: [-0.8, 0.6, 0.3] },
  { at: [0.35, 0.0, 2.3], r: 0.80, up: [-1, 0, 0.4] }, { at: [1.6, -1.5, 3.0], r: 0.64, up: [-0.4, -0.8, 0.6] }, { at: [3.6, -1.2, 3.8], r: 0.46, up: [0.5, -0.8, 0.5] }, { at: [4.9, 0.9, 4.2], r: 0.30, up: [1, -0.1, 0.4] }, { at: [4.5, 2.9, 4.0], r: 0.17, up: [0.7, 0.6, 0.3] }, { at: [3.5, 3.5, 3.6], r: 0.04, up: [0, 1, 0.2] }]
/** Where along itself it wears the collar. */
export const COLLAR_AT = 0.118
export function bossShape(): Shape {
  const o = body(BOSS, 150, 20, split)
  for (let i = 1; i < 60; i++) { const t = i / 61, k = along(BOSS, t), high = (0.75 + 0.35 * Math.sin(i * 2.3)) * (0.35 + k.r * 0.85); if (Math.abs(t - COLLAR_AT) < 0.022) continue; spike(o, add(k.at, k.up, k.r * 0.86), k.up, k.ahead, high, k.r * 0.62, 0.1, FIN, t) }
  // Two small front feet, for propping itself up.
  for (const s of [-1, 1]) put(o, body([{ at: [-1.9, -0.9, 0.3 + s * 0.8], r: 0.5, up: [0, 0, s] }, { at: [-2.6, -2.0, 0.1 + s * 1.3], r: 0.42, up: [0, 0, s] }, { at: [-3.2, -2.9, -0.6 + s * 1.35], r: 0.34, up: [0, 1, 0] }, { at: [-3.6, -3.05, -1.3 + s * 1.4], r: 0.12, up: [0, 1, 0] }], 10, 10, () => [1, 0, 0, 0])); return o
}
/** Its head looks along -z from the end of its neck. The jaw is another shape, hung where `JAW` says. */
export const JAW: V3 = [0, -0.34, -0.95]
export const BOSS_EYES: readonly V3[] = [[-0.80, 0.52, -1.28], [0.80, 0.52, -1.28]]
export function headShape(): Shape {
  const up: V3 = [0, 1, 0], o = body([{ at: [0, -0.1, 0.75], r: 0.5, up }, { at: [0, 0.0, 0.3], r: 0.98, up }, { at: [0, 0.14, -0.5], r: 1.14, up }, { at: [0, 0.18, -1.2], r: 1.02, up }, { at: [0, 0.06, -1.9], r: 0.70, up }, { at: [0, 0.02, -2.6], r: 0.60, up }, { at: [0, 0.04, -3.1], r: 0.54, up }, { at: [0, 0.02, -3.4], r: 0.28, up }, { at: [0, 0, -3.47], r: 0.02, up }], 34, 20, (back, t) => back > -0.55 ? [1, 0, 0, 0] : [0.6, 0.4, 0, t > 0.3 ? 0.1 : 0], 0.95)
  for (let i = 0; i < 8; i++) { const z = -1.1 + i * 0.28; spike(o, [0, 0.9 + 0.22 * Math.sin((i + 1) / 9 * Math.PI), z], unit([0, 1, 0.55]), [0, 0, 1], 1.55 - Math.abs(i - 3) * 0.16, 0.5, 0.11, FIN, 0) }
  for (const s of [-1, 1]) { put(o, ball(18, 12, [1, 1, 1, 1]), BOSS_EYES[s < 0 ? 0 : 1]!, undefined, 0.46); put(o, ring(0.47, 0.1, 22, 7, [0.7, 0.3, 0, 0]), BOSS_EYES[s < 0 ? 0 : 1]!, facing(unit([s * 0.62, 0.1, -0.78]))); put(o, ball(8, 6, [0.25, 0, 0, 0]), [s * 0.24, 0.32, -3.2], undefined, [0.1, 0.07, 0.1]); for (const k of [0, 1, 2]) spike(o, [s * 1.0, 0.25 - k * 0.3, 0.1 + k * 0.1], unit([s, 0.25 - k * 0.3, 0.6]), [0, 0, 1], 0.95 - k * 0.2, 0.4, 0.06, FIN, 0) }
  // Teeth, which only show when it is made to roar.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) spike(o, [s * (0.5 - i * 0.02 - (i > 4 ? 0.2 : 0)), -0.30, -3.15 + i * 0.3], [0, -1, 0], [0, 0, 1], 0.3, 0.2, 0.06, [1, 1, 1, 0.9], 0, 0)
  return o
}
export function jawShape(): Shape { const up: V3 = [0, 1, 0], o = body([{ at: [0, 0.05, 0.5], r: 0.4, up }, { at: [0, -0.1, 0], r: 0.66, up }, { at: [0, -0.1, -0.9], r: 0.52, up }, { at: [0, -0.06, -1.7], r: 0.44, up }, { at: [0, -0.04, -2.15], r: 0.3, up }, { at: [0, -0.02, -2.3], r: 0.03, up }], 20, 16, back => back > 0.35 ? [1, 0.15, 0.45, 0.8] : [0, 1, 0, 0], 1.05); for (let i = 1; i < o.positions.length; i += 3) o.positions[i]! *= 0.62; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) spike(o, [s * (0.36 - (i > 3 ? 0.14 : 0)), 0.16, -2.0 + i * 0.32], up, [0, 0, 1], 0.24, 0.17, 0.05, [1, 1, 1, 0.9], 0, 0); return o }

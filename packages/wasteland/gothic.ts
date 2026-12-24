// The buildings of Dustwater Crossing (owner direction 2026-12-23: "the gothic horror
// of the weird west, oppressive architecture"): narrow houses that lean out over the
// street, pointed windows, too many gables, and what the town is built out of: the
// ribs of something, and what people left behind. The same metres as the plan.
import type { Vec3 } from './cast.ts'
import type { Builder } from './plan.ts'

const E = Math.PI / 2, W = -Math.PI / 2
const DARK = '#1d1822', IRON = '#46434c', LIT = '#ffae3c', BONE = '#d6ccb4', SLATE = '#3d3a49', SOOT = '#352f38'
/** How far the ground floor stands back from the street, how far the walk before it reaches, and how high it is. */
export const FRONT = 8.7, WALK = 2.3, GROUND = 3.9
const STOREY = 3.5

/** A stick from one point to another, thinner at its far end. */
export function limb(b: Builder, from: Vec3, to: Vec3, wide: number, end: number, color: string, look: 'plain' | 'plank' | 'iron' | 'rock' = 'plain') {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], long = Math.hypot(...d)
  b.part('tube', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - long / 2, (from[2] + to[2]) / 2], [wide, long * 1.04, wide], color, look, { yaw: Math.atan2(d[0], d[2]), tip: Math.acos(Math.max(-1, Math.min(1, d[1] / long))), top: end / wide })
}
/** A chain with a belly in it, and what hangs from its middle. */
export function chain(b: Builder, from: Vec3, to: Vec3, sag: number, links = 7) {
  const at = (t: number): Vec3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t]
  for (let i = 0; i < links; i++) limb(b, at(i / links), at((i + 1) / links), 0.05, 0.05, IRON, 'iron')
  return at(0.5)
}
/** A pointed window in a wall that looks along `o` (1 east, -1 west): `on(out, up, along)` is the wall. */
type On = (out: number, up: number, along: number) => Vec3
function lancet(b: Builder, on: On, along: number, y: number, w: number, h: number, lit: boolean, trim: string, deep = 0, turn = 1) {
  const color = lit ? LIT : '#17131d', look = lit ? 'glow' : 'plain', peak = w * 0.95
  b.part('box', on(deep, y, along), [0.1, h, w], color, look); b.part('wedge', on(deep, y + h, along), [w, peak, 0.1], color, look, { yaw: E })
  for (const k of [-1, 1]) b.part('box', on(deep + 0.05, y - 0.1, along + k * (w / 2 + 0.06)), [0.16, h + 0.16, 0.12], trim, 'plank')
  // Its hood, and the bar down its middle.
  const long = Math.hypot(w / 2 + 0.1, peak + 0.1), lean = Math.atan2(peak, w / 2)
  for (const k of [-1, 1]) b.part('box', on(deep + 0.06, y + h + peak / 2 - 0.03, along + k * (w / 4 + 0.03)), [0.2, 0.11, long], trim, 'plank', { tip: k * turn * lean })
  b.part('box', on(deep + 0.07, y, along), [0.05, h + peak * 0.8, 0.05], trim); b.part('box', on(deep + 0.07, y + h * 0.55, along), [0.05, 0.05, w], trim); b.part('box', on(deep + 0.08, y - 0.18, along), [0.26, 0.1, w + 0.34], trim, 'plank')
  if (lit) { b.lamp(on(deep + 0.8, y + h * 0.6, along), LIT, 6); b.plan.panes.push({ at: on(deep + 0.056, y, along), yaw: turn > 0 ? W : E, width: w, height: h + peak * 0.6 }) }
}
/** Something pointed on top of something. */
const spike = (b: Builder, at: Vec3, high: number, wide = 0.12) => { b.part('tube', at, [wide, high, wide], IRON, 'iron', { top: 0.05 }); b.part('ball', [at[0], at[1] + high * 0.3, at[2]], [wide * 2.2, wide * 1.8, wide * 2.2], IRON, 'iron') }

export type House = {
  x: number; z: number; side: 1 | -1; wide: number; deep: number; color: string; trim: string; roof?: string; name?: string; line?: string
  /** Leaves a doorway that wide, to walk in by. */
  open?: number
  storeys?: number; /** A share of its windows. */ lit?: number; door?: number; blind?: boolean; /** Which end has a turret on it. */ turret?: 1 | -1; gables?: number
}
/** `side` 1 is the east of the street. The ground floor stands back; everything over it does not. */
export function house(b: Builder, { x, z, side, wide, deep, color, trim, roof = SLATE, name, line, open = 0, storeys = 2, lit = 0.4, door = 0, blind, turret, gables }: House) {
  const o = -side, yaw = o > 0 ? E : W, mid = x - o * deep / 2, t = 0.2, high = GROUND
  const on: On = (out, y, along) => [x + o * out, y, z + along * side]
  if (open) {
    for (const k of [-1, 1]) { b.wall([mid, 0, z + k * (wide / 2 - t / 2)], [deep, high, t], color); const w = (wide - open) / 2; b.wall(on(-t / 2, 0, k * (open / 2 + w / 2)), [t, high, w], color) }
    b.wall([x - o * (deep - t / 2), 0, z], [t, high, wide], color); b.part('box', on(-t / 2, 2.9, 0), [t, high - 2.9, open], color, 'plank'); b.part('box', [mid, 0, z], [deep - 0.3, 0.03, wide - 0.3], '#6b5f5c', 'plank'); b.part('box', [mid, high - 0.06, z], [deep, 0.1, wide], SOOT, 'plank')
  } else b.wall([mid, 0, z], [deep, high, wide], color)
  // The walk, and pointed arches over it that carry the rest.
  b.part('box', on(WALK / 2, 0, 0), [WALK, 0.09, wide + 0.5], '#7a6a62', 'plank'); b.part('box', on(WALK - 0.02, 0, 0), [0.1, 0.13, wide + 0.5], SOOT, 'plank')
  const posts = Math.max(2, Math.round(wide / 3.4)), gap = (wide + 0.1) / posts, spring = 2.55, rise = high - spring - 0.12
  for (let i = 0; i <= posts; i++) {
    const along = (i / posts - 0.5) * (wide + 0.1), at = on(WALK - 0.18, 0, along)
    b.part('box', at, [0.24, high, 0.24], trim, 'plank'); b.part('box', [at[0], 0, at[2]], [0.38, 0.5, 0.38], trim, 'plank'); b.part('box', [at[0], spring - 0.1, at[2]], [0.36, 0.14, 0.36], trim, 'plank'); b.solid(at, [0.17, 3.1, 0.17])
    if (i < posts) for (const k of [-1, 1]) b.part('box', on(WALK - 0.18, spring + rise / 2 - 0.1, along + gap / 2 + k * gap / 4), [0.17, 0.2, Math.hypot(gap / 2, rise) + 0.08], trim, 'plank', { tip: k * side * Math.atan2(rise, gap / 2) })
  }
  b.lantern(on(WALK - 0.7, 3.05, wide * 0.24), 17, 0.5); if (wide > 9) b.lantern(on(WALK - 0.7, 3.05, -wide * 0.3), 13, 0.5)
  // Floor on floor, each a little further out over the road than the last.
  const back = -(deep - 1.4), n = gables ?? Math.max(1, Math.round(wide / 5.4)); let out = WALK
  for (let i = 0; i < storeys; i++) {
    const y = high + i * STOREY; out = WALK + 0.1 + i * 0.2
    b.part('box', on((out + back) / 2, y, 0), [out - back, STOREY, wide + i * 0.16], color, 'plank'); b.part('box', on(out - 0.02, y - 0.12, 0), [0.34, 0.26, wide + 0.3 + i * 0.16], trim, 'plank')
    for (let g = 0; g < n; g++) {
      const middle = ((g + 0.5) / n - 0.5) * wide, two = wide / n > 4.4
      if (blind && !i) continue
      for (const k of two ? [-1, 1] : [0]) lancet(b, on, middle + k * wide / n * 0.2, y + 0.85, 0.72, 1.35, b.rnd() < lit, trim, out, side)
    }
  }
  const top = high + storeys * STOREY, all = wide + (storeys - 1) * 0.16, gw = all / n, peak = gw * 1.3, long = out - back + 0.7
  for (let g = 0; g < n; g++) {
    const middle = ((g + 0.5) / n - 0.5) * all
    b.part('wedge', on((out + back) / 2 + 0.1, top, middle), [gw + 0.34, peak, long], roof, 'shingle', { yaw: E })
    const lean = Math.atan2(peak, gw / 2), run = Math.hypot(gw / 2, peak) + 0.2
    for (const k of [-1, 1]) b.part('box', on(out + 0.42, top + peak / 2 - 0.1, middle + k * (gw / 4 + 0.05)), [0.16, 0.26, run], trim, 'plank', { tip: k * side * lean })
    // An eye in every gable.
    const eye = b.rnd() < lit * 0.8, at = on(out + 0.46, top + peak * 0.34, middle)
    b.part('tube', [at[0], at[1] - 0.05, at[2]], [gw * 0.24, 0.1, gw * 0.24], eye ? LIT : '#17131d', eye ? 'glow' : 'plain', { roll: Math.PI / 2 }); b.part('ring', [at[0], at[1] - 0.05, at[2]], [gw * 0.26, 0.12, gw * 0.26], trim, 'plank', { roll: Math.PI / 2 })
    b.part('box', [at[0] + o * 0.06, at[1] - gw * 0.12, at[2]], [0.05, gw * 0.24, 0.05], trim); b.part('box', [at[0] + o * 0.06, at[1] - 0.025, at[2]], [0.05, 0.05, gw * 0.24], trim); if (eye) b.lamp(on(out + 1.4, top + peak * 0.34, middle), LIT, 7)
    spike(b, on(out + 0.4, top + peak - 0.1, middle), 1.5 + b.rnd(0, 0.8))
  }
  // Ribs up the front, each with its own small steeple.
  for (let g = 0; g <= n; g++) { const at = on(out + 0.02, high - 0.1, (g / n - 0.5) * all); b.part('box', at, [0.4, top - high + 0.9, 0.34], trim, 'plank'); b.part('tube', [at[0], top + 0.8, at[2]], [0.5, 1.7, 0.5], roof, 'shingle', { top: 0.03 }) }
  blank(b, [x + o * (out + back) / 2, high, z - all / 2], Math.PI, out - back - 0.3, top - high, STOREY, lit * 0.6)
  const cx = on(back * 0.45, top, all * (b.rnd() < 0.5 ? 0.27 : -0.27)); b.part('box', cx, [0.8, peak + 1.7, 0.8], '#4d4248', 'rock', { roll: b.rnd(-0.06, 0.06) }); b.part('box', [cx[0], cx[1] + peak + 1.6, cx[2]], [1.05, 0.25, 1.05], SOOT, 'rock')
  if (turret) {
    const at = on(out - 0.3, high + 0.6, turret * (all / 2 - 0.5)), h = top - high + 2.6
    b.part('tube', [at[0], at[1] - 1.3, at[2]], [0.5, 1.35, 0.5], trim, 'plank', { top: 5 }); b.part('tube', at, [2.6, h, 2.6], color, 'plank'); b.part('tube', [at[0], at[1] + h, at[2]], [3.2, 5.2, 3.2], roof, 'shingle', { top: 0.02 }); b.part('tube', [at[0], at[1] + h - 0.1, at[2]], [2.9, 0.24, 2.9], trim, 'plank'); spike(b, [at[0], at[1] + h + 5, at[2]], 1.8)
    lancet(b, (u, y, along) => on(u + out - 0.3 + 1.26, y, along + turret * (all / 2 - 0.5)), 0, top - 0.2, 0.62, 1.4, true, trim, 0, side)
  }
  // Its door, and what is beside it.
  if (!open) {
    b.part('box', on(0.04, 0.09, door), [0.1, 2.3, 1.15], DARK, 'plank'); b.part('wedge', on(0.04, 2.39, door), [1.15, 0.8, 0.1], DARK, 'plain', { yaw: E }); for (const k of [-1, 1]) { b.part('box', on(0.1, 0.09, door + k * 0.66), [0.16, 2.4, 0.16], trim, 'plank'); b.part('box', on(0.1, 2.75, door + k * 0.31), [0.18, 0.12, 1.05], trim, 'plank', { tip: k * side * 0.95 }) }
    b.part('ball', on(0.12, 1.05, door + 0.4), [0.1, 0.1, 0.1], '#8a6a34', 'iron')
    if (!blind) for (const k of [-1, 1]) { const along = door + k * (wide / 4 + 0.7); if (Math.abs(along) < wide / 2 - 0.8) lancet(b, on, along, 0.95, 1, 1.25, b.rnd() < lit + 0.25, trim, 0, side) }
  }
  if (name) { const w = Math.min(wide - 1, name.length * 0.5 + 1.1); b.part('box', on(WALK + 0.42, high - 0.62, 0), [0.1, 1.04, w + 0.16], SOOT, 'plank'); b.sign(on(WALK + 0.5, high - 0.1, 0), yaw, w, 0.9, name, 'board', line); for (const k of [-1, 1]) b.part('box', on(WALK + 0.3, high + 0.3, k * w * 0.42), [0.5, 0.06, 0.06], IRON, 'iron') }
}

/** Ribs up a wall that has nothing else on it, and tall blind windows between them, one in a few of which is not blind. `at` is the middle of its foot. */
function blank(b: Builder, [x, y0, z]: Vec3, yaw: number, across: number, high: number, floor: number, lit: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), on = (a: number, y: number, d: number): Vec3 => [x + a * c + d * s, y0 + y, z - a * s + d * c], bays = Math.max(2, Math.round(across / 2.7))
  for (let i = 1; i < bays; i++) b.part('box', on((i / bays - 0.5) * across, 0, 0), [0.3, high, 0.34], '#443d4a', 'plank', { yaw })
  b.part('box', on(0, high - 0.2, 0), [across + 0.3, 0.4, 0.5], '#4d4553', 'plank', { yaw })
  for (let i = 0; i < bays; i++) for (let k = 0; k < Math.floor(high / floor); k++) { const on_ = b.rnd() < lit, a = ((i + 0.5) / bays - 0.5) * across, y = floor * (k + 0.24), h = floor * 0.46, color = on_ ? LIT : '#15111b', look = on_ ? 'glow' : 'plain'; b.part('box', on(a, y, 0.02), [0.8, h, 0.08], color, look, { yaw }); b.part('wedge', on(a, y + h, 0.02), [0.8, 0.85, 0.08], color, look, { yaw }); if (on_) b.part('box', on(a, y, 0.08), [0.07, h + 0.6, 0.05], DARK, 'plain', { yaw }) }
}

/** The dark houses behind the houses: nobody has said who lives there. */
export function looming(b: Builder, x: number, z: number, wide: number, deep: number, high: number, yaw: number, color = '#322d38', spire = false) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, y: number, d: number): Vec3 => [x + a * c + d * s, y, z - a * s + d * c]
  b.part('box', [x, 0, z], [wide, high, deep], color, 'plank', { yaw }); b.solid([x, 0, z], [Math.abs(wide * c) + Math.abs(deep * s), 4, Math.abs(wide * s) + Math.abs(deep * c)])
  b.part('wedge', [x, high, z], [wide + 0.6, wide * 1.35, deep + 0.6], SLATE, 'shingle', { yaw })
  for (const k of [-1, 1]) { b.part('box', at(k * wide / 2, 0, deep / 2), [0.5, high + 1.2, 0.5], '#443d4a', 'plank', { yaw }); b.part('tube', at(k * wide / 2, high + 1.2, deep / 2), [0.8, 2.6, 0.8], SLATE, 'shingle', { top: 0.03 }) }
  spike(b, at(0, high + wide * 1.32, deep / 2), 2.2, 0.16)
  const face = (turn: number, across: number, out: number) => blank(b, [x + Math.sin(yaw + turn) * out, 0, z + Math.cos(yaw + turn) * out], yaw + turn, across, high, 5.2, 0.34)
  face(0, wide, deep / 2); face(yaw > 0 ? Math.PI / 2 : -Math.PI / 2, deep, wide / 2)
  if (spire) { b.part('box', at(0, high * 0.8, 0), [wide * 0.5, high * 0.75, wide * 0.5], color, 'plank', { yaw }); b.part('tube', at(0, high * 1.55, 0), [wide * 0.75, high * 0.8, wide * 0.75], SLATE, 'shingle', { top: 0.02 }); spike(b, at(0, high * 2.33, 0), 3, 0.18) }
}

/** What the road goes in under: the ribs of something nobody has a name for, still in a row. */
export function ribs(b: Builder, x: number, from: number, to: number, count: number) {
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), z = from + (to - from) * t, size = 0.82 + 0.18 * Math.sin(t * Math.PI), reach = 7 * size, high = 9.2 * size
    for (const k of [-1, 1]) {
      const broken = (i * 5 + (k > 0 ? 2 : 0)) % 7 === 3, at = (e: number): Vec3 => [x + k * reach * Math.cos(e) ** 0.72, high * Math.sin(e) - 0.4, z + (1 - Math.cos(e)) * 1.1]
      for (let s = 0; s < (broken ? 3 : 6); s++) { const a = s / 6 * 1.54, c = (s + 1) / 6 * 1.54; limb(b, at(a), at(c), 0.62 - s * 0.05, broken && s === 2 ? 0.1 : 0.58 - s * 0.05, i % 2 ? BONE : '#c4b9a2') }
      b.solid([x + k * reach, 0, z], [0.7, 3, 0.7])
    }
    b.part('ball', [x, high - 0.8, z + 0.9], [1.1, 0.95, 1.5], BONE); b.part('tube', [x, high - 0.1, z + 0.9], [0.4, 1.3, 0.55], '#c4b9a2', 'plain', { top: 0.2, tip: 0.35 })
  }
}
/** A long skull with a long pair of horns, at any height. */
export function horned(b: Builder, [x, y, z]: Vec3, size: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, up: number, d: number): Vec3 => [x + (a * c + d * s) * size, y + up * size, z + (d * c - a * s) * size]
  b.part('ball', at(0, 0, 0), [0.8 * size, 0.7 * size, 0.6 * size], BONE, 'plain', { yaw }); b.part('tube', at(0, -0.95, 0.1), [0.34 * size, 1.2 * size, 0.3 * size], BONE, 'plain', { yaw, top: 1.9 }); b.part('box', at(0, -1, 0.16), [0.3 * size, 0.22 * size, 0.24 * size], '#b8ad96', 'plain', { yaw })
  for (const k of [-1, 1]) { b.part('ball', at(k * 0.22, 0.14, 0.2), [0.22 * size, 0.24 * size, 0.14 * size], DARK, 'plain', { yaw }); let last = at(k * 0.32, 0.45, 0); for (let i = 1; i <= 5; i++) { const t = i / 5, next = at(k * (0.32 + 1.75 * Math.sin(t * 1.35)), 0.45 + 0.1 * t + 1.05 * t * t * t, 0.12 * t); limb(b, last, next, (0.26 - i * 0.04) * size, (0.22 - i * 0.04) * size + 0.01, '#8d806c'); last = next } }
}

/** The tower at the end of the street: it stands between the town and the moon, and nobody has rung it. */
export function belltower(b: Builder, [x, , z]: Vec3) {
  const WOOD = '#453a42', TRIM = '#5c4f55'
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    // Four legs that lean together, and what keeps them from falling.
    limb(b, [x + s * 3.1, 0, z + t * 3.1], [x + s * 2.3, 11.5, z + t * 2.3], 0.8, 0.7, WOOD, 'plank'); b.solid([x + s * 3, 0, z + t * 3], [0.8, 6, 0.8])
    limb(b, [x + s * 8.6, 0, z + t * 3.2], [x + s * 2.7, 8.6, z + t * 2.6], 0.55, 0.45, TRIM, 'plank'); b.solid([x + s * 8.4, 0, z + t * 3.2], [0.7, 3, 0.7]); b.part('box', [x + s * 8.6, 0, z + t * 3.2], [1, 2.6, 1], '#4d4248', 'rock'); b.part('tube', [x + s * 8.6, 2.6, z + t * 3.2], [1.2, 2.4, 1.2], SLATE, 'shingle', { top: 0.03 })
    b.part('box', [x + s * 2.6, 11.4, z + t * 2.6], [0.9, 13, 0.9], TRIM, 'plank'); b.part('tube', [x + s * 2.6, 24.4, z + t * 2.6], [1.3, 5, 1.3], SLATE, 'shingle', { top: 0.02 }); spike(b, [x + s * 2.6, 29.2, z + t * 2.6], 1.4)
  }
  for (const y of [4.4, 8.2]) for (const s of [-1, 1]) { b.part('box', [x, y, z + s * 2.75], [5.6, 0.34, 0.3], WOOD, 'plank'); b.part('box', [x + s * 2.75, y, z], [0.3, 0.34, 5.6], WOOD, 'plank'); limb(b, [x - 2.7, y, z + s * 2.7], [x + 2.5, y + 3.6, z + s * 2.55], 0.2, 0.2, WOOD, 'plank'); limb(b, [x + 2.7, y, z + s * 2.7], [x - 2.5, y + 3.6, z + s * 2.55], 0.2, 0.2, WOOD, 'plank') }
  // The house of the bell, shut, with windows like an open mouth.
  b.part('box', [x, 11.4, z], [5.6, 0.5, 5.6], WOOD, 'plank'); b.part('box', [x, 15.4, z], [5.2, 9, 5.2], WOOD, 'plank'); b.part('box', [x, 15.2, z], [6, 0.4, 6], TRIM, 'plank'); b.part('box', [x, 24.2, z], [6.1, 0.4, 6.1], TRIM, 'plank')
  for (const k of [-1, 0, 1]) { const h = k ? 4.2 : 5.4; b.part('box', [x + k * 1.4, 16.4, z - 2.62], [0.85, h, 0.1], '#0f0c14'); b.part('wedge', [x + k * 1.4, 16.4 + h, z - 2.62], [0.85, 1, 0.1], '#0f0c14'); for (const s of [-1, 1]) b.part('box', [x + k * 1.4 + s * 0.5, 16.3, z - 2.7], [0.14, h + 0.2, 0.2], TRIM, 'plank') }
  // One light in it. It moves, some nights.
  b.part('box', [x + 1.4, 17.2, z - 2.7], [0.4, 0.7, 0.05], '#b38cff', 'glow'); b.lamp([x + 1.4, 17.6, z - 4], '#a77bff', 24)
  b.part('tube', [x, 24.5, z], [6.8, 15, 6.8], SLATE, 'shingle', { top: 0.015 }); spike(b, [x, 39, z], 4, 0.26); b.part('box', [x, 41, z], [1.7, 0.16, 0.16], IRON, 'iron')
  // The bell itself. Look up inside it, and there is nothing to ring it with.
  b.part('box', [x, 11.1, z], [0.4, 0.4, 5.4], WOOD, 'plank'); b.part('tube', [x, 8.6, z], [2.6, 0.5, 2.6], '#7c6236', 'iron', { top: 0.86 }); b.part('tube', [x, 9.1, z], [2.2, 1.3, 2.2], '#7c6236', 'iron', { top: 0.66 }); b.part('ball', [x, 10, z], [1.5, 0.95, 1.5], '#7c6236', 'iron'); b.part('tube', [x, 10.7, z], [0.26, 0.5, 0.26], IRON, 'iron')
  b.part('tube', [x + 0.7, 1.5, z + 0.4], [0.06, 7.2, 0.06], '#a8977a', 'cloth', { roll: 0.02 }); b.part('box', [x, 0, z], [7.4, 0.1, 7.4], '#6b5f5c', 'plank')
}

/** Iron towers that once carried something along wires. They look like what the town prays to, and that is no accident. */
export function pylon(b: Builder, x: number, z: number, high: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, y: number, d: number): Vec3 => [x + a * c + d * s, y, z - a * s + d * c], rust = '#4a3c40'
  for (const k of [-1, 1]) for (const t of [-1, 1]) limb(b, at(k * high * 0.11, 0, t * high * 0.05), at(k * high * 0.02, high, 0), high * 0.013, high * 0.009, rust, 'iron')
  for (let i = 0; i < 4; i++) { const y = high * (0.12 + i * 0.17), w = high * 0.11 * (1 - y / high * 0.82), y2 = y + high * 0.15, w2 = high * 0.11 * (1 - y2 / high * 0.82); limb(b, at(-w, y, 0), at(w2, y2, 0), high * 0.007, high * 0.007, rust, 'iron'); limb(b, at(w, y, 0), at(-w2, y2, 0), high * 0.007, high * 0.007, rust, 'iron') }
  for (const [y, w] of [[0.72, 0.2], [0.84, 0.15], [0.95, 0.1]] as const) { b.part('box', at(0, high * y, 0), [high * w * 2, high * 0.013, high * 0.013], rust, 'iron', { yaw }); for (const k of [-1, 1]) limb(b, at(k * high * w, high * y, 0), at(k * high * 0.02, high * (y + 0.05), 0), high * 0.007, high * 0.007, rust, 'iron') }
  return [-1, 1].map(k => at(k * high * 0.2, high * 0.72, 0))
}
/** What is left of something that used to go by itself. */
export function hulk(b: Builder, x: number, z: number, yaw: number, color: string) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, y: number, d: number): Vec3 => [x + a * c + d * s, y, z - a * s + d * c]
  b.part('box', at(0, 0.3, 0), [1.7, 0.62, 4.1], color, 'iron', { yaw, tip: 0.05 }); b.part('box', at(0, 0.9, -0.25), [1.5, 0.12, 1.9], color, 'iron', { yaw, tip: 0.05 }); b.part('box', at(0, 1.38, -0.3), [1.42, 0.09, 1.6], color, 'iron', { yaw, tip: 0.04 })
  for (const k of [-1, 1]) for (const d of [-1.05, 0.5]) b.part('box', at(k * 0.68, 0.92, d), [0.08, 0.5, 0.08], color, 'iron', { yaw })
  for (const k of [-1, 1]) for (const d of [-1.3, 1.35]) b.part('tube', at(k * 0.8, 0.02, d), [0.62, 0.2, 0.62], '#1f1b22', 'iron', { yaw, roll: Math.PI / 2 })
  for (const k of [-1, 1]) b.part('ball', at(k * 0.55, 0.6, 2.08), [0.3, 0.3, 0.14], '#8d8890', 'iron', { yaw }); b.solid([x, 0, z], [Math.abs(1.8 * c) + Math.abs(4.1 * s), 1.4, Math.abs(1.8 * s) + Math.abs(4.1 * c)])
}

/** Somebody's last house: `yaw` is the way its door looks, `glow` what is still up inside. */
export function crypt(b: Builder, [x, , z]: Vec3, yaw: number, size: number, glow: string | null) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, y: number, d: number): Vec3 => [x + (a * c + d * s) * size, y * size, z + (d * c - a * s) * size], box = (a: number, y: number, d: number, w: number, h: number, long: number, color: string, look: 'rock' | 'plain' | 'glow' | 'iron' = 'rock') => b.part('box', at(a, y, d), [w * size, h * size, long * size], color, look, { yaw }), STONE = '#7d7480', EDGE = '#5c5560'
  box(0, 0, 0, 2.5, 0.25, 3, EDGE); box(0, 0.25, 0, 2, 2.3, 2.5, STONE); b.part('wedge', at(0, 2.55, 0), [2.5 * size, 1.9 * size, 2.9 * size], EDGE, 'rock', { yaw }); for (const k of [-1, 1]) { box(k * 0.95, 0.25, 1.32, 0.3, 2.45, 0.3, EDGE); b.part('tube', at(k * 0.95, 2.7, 1.32), [0.32 * size, 1.1 * size, 0.32 * size], EDGE, 'rock', { top: 0.04 }) }
  box(0, 0.25, 1.24, 0.9, 1.5, 0.08, glow ?? '#120e14', glow ? 'glow' : 'plain'); b.part('wedge', at(0, 1.75, 1.24), [0.9 * size, 0.8 * size, 0.08 * size], glow ?? '#120e14', glow ? 'glow' : 'plain', { yaw })
  // A door of iron bars, not quite shut.
  for (let i = 0; i < 5; i++) box((i - 2) * 0.19, 0.25, 1.32 + i * 0.03, 0.045, 1.72 - Math.abs(i - 2) * 0.16, 0.045, IRON, 'iron'); for (const y of [0.7, 1.5]) box(0, y, 1.38, 0.9, 0.05, 0.05, IRON, 'iron')
  spike(b, at(0, 4.4, 1.3), 0.9 * size, 0.09); if (glow) b.lamp(at(0, 1.2, 2.3), glow, 15)
}
/** One of theirs in stone, with its hands over its face; whose skull it is, is anybody's guess. */
export function weeper(b: Builder, [x, , z]: Vec3, yaw: number, high: number, ears: 'hare' | 'stag' | 'ram') {
  const c = Math.cos(yaw), s = Math.sin(yaw), k = high / 3, at = (a: number, y: number, d: number): Vec3 => [x + (a * c + d * s) * k, y * k, z + (d * c - a * s) * k], STONE = '#8a8390', DIM = '#645d6a'
  b.part('box', at(0, 0, 0), [1.1 * k, 0.75 * k, 1.1 * k], DIM, 'rock', { yaw }); b.part('tube', at(0, 0.75, 0), [0.95 * k, 1.5 * k, 0.8 * k], STONE, 'rock', { yaw, top: 0.5 }); b.part('tube', at(0, 2.05, 0), [0.6 * k, 0.4 * k, 0.45 * k], STONE, 'rock', { yaw, top: 0.4 }); b.part('ball', at(0, 2.28, 0.14), [0.38 * k, 0.44 * k, 0.46 * k], STONE, 'rock', { yaw })
  for (const t of [-1, 1]) {
    limb(b, at(t * 0.3, 2.3, 0), at(t * 0.36, 1.85, 0.42), 0.18 * k, 0.15 * k, STONE, 'rock'); limb(b, at(t * 0.36, 1.85, 0.42), at(t * 0.09, 2.45, 0.42), 0.15 * k, 0.12 * k, STONE, 'rock')
    // Wings, for all the good they did.
    limb(b, at(t * 0.2, 2.1, -0.2), at(t * 0.85, 3.1, -0.4), 0.26 * k, 0.16 * k, DIM, 'rock'); for (let i = 0; i < 3; i++) limb(b, at(t * (0.85 - i * 0.2), 3.05 - i * 0.28, -0.4), at(t * (0.95 - i * 0.18), 1.5 - i * 0.22, -0.42), 0.26 * k, 0.04 * k, DIM, 'rock')
    if (ears === 'hare') limb(b, at(t * 0.1, 2.62, 0.05), at(t * 0.2, 3.2, -0.12), 0.13 * k, 0.05 * k, STONE, 'rock'); else if (ears === 'stag') { limb(b, at(t * 0.1, 2.62, 0.05), at(t * 0.5, 3.15, 0), 0.08 * k, 0.05 * k, STONE, 'rock'); limb(b, at(t * 0.5, 3.15, 0), at(t * 0.42, 3.6, 0.05), 0.06 * k, 0.02 * k, STONE, 'rock'); limb(b, at(t * 0.36, 2.95, 0), at(t * 0.18, 3.35, 0.08), 0.05 * k, 0.02 * k, STONE, 'rock') } else { limb(b, at(t * 0.12, 2.62, 0.05), at(t * 0.42, 2.75, -0.1), 0.16 * k, 0.13 * k, STONE, 'rock'); limb(b, at(t * 0.42, 2.75, -0.1), at(t * 0.42, 2.4, 0.18), 0.13 * k, 0.04 * k, STONE, 'rock') }
  }
}
/** The front of a church with nothing behind it, looking west down the gulch. */
export function ruin(b: Builder, x: number, z: number) {
  const STONE = '#6a626e', EDGE = '#4d4652', RED = '#d8261c'
  b.part('box', [x, 0, z], [1.2, 9, 8.6], STONE, 'rock'); b.part('wedge', [x, 9, z], [9, 7, 1.2], STONE, 'rock', { yaw: E })
  for (const s of [-1, 1]) {
    const high = s > 0 ? 17 : 11.5; b.part('box', [x - 0.3, 0, z + s * 5.6], [3, high, 3], EDGE, 'rock'); if (s > 0) { b.part('tube', [x - 0.3, high, z + s * 5.6], [4, 9, 4], SLATE, 'shingle', { top: 0.02 }); spike(b, [x - 0.3, high + 8.8, z + s * 5.6], 2, 0.2) } else for (let i = 0; i < 4; i++) b.part('rock', [x - 1 + i % 2 * 1.5, high - 0.4, z + s * 5.6 - 0.8 + (i > 1 ? 1.6 : 0)], [1.6, 1 + i * 0.7, 1.6], EDGE, 'rock', { yaw: i })
    for (const y of [4, 8.4]) if (s > 0 || y < 8) { b.part('box', [x - 1.83, y, z + s * 5.6], [0.08, 2, 0.7], '#120e14'); b.part('wedge', [x - 1.83, y + 2, z + s * 5.6], [0.7, 0.8, 0.08], '#120e14', 'plain', { yaw: E }) }
    b.part('box', [x - 0.64, 1.2, z + s * 2.7], [0.1, 3.4, 0.9], RED, 'glow'); b.part('wedge', [x - 0.64, 4.6, z + s * 2.7], [0.9, 1.1, 0.1], RED, 'glow', { yaw: E }); for (const k of [-0.25, 0, 0.25]) b.part('box', [x - 0.7, 1.2, z + s * 2.7 + k], [0.08, 3.6, 0.06], EDGE, 'iron')
  }
  // A window that was round, and the door under it.
  b.part('tube', [x - 0.62, 8.2 - 0.05, z], [3.4, 0.1, 3.4], RED, 'glow', { roll: E }); b.part('ring', [x - 0.66, 8.2 - 0.2, z], [3.5, 0.36, 3.5], EDGE, 'rock', { roll: E }); for (let i = 0; i < 4; i++) b.part('box', [x - 0.74, 8.2 - 1.7, z], [0.1, 3.4, 0.12], EDGE, 'iron', { tip: i * Math.PI / 4 })
  b.part('box', [x - 0.64, 0, z], [0.1, 3.6, 2.4], '#120e14'); b.part('wedge', [x - 0.64, 3.6, z], [2.4, 1.9, 0.1], '#120e14', 'plain', { yaw: E }); for (const k of [-1, 1]) b.part('box', [x - 0.8, 0, z + k * 1.35], [0.4, 3.7, 0.34], EDGE, 'rock')
  horned(b, [x - 0.9, 5.2, z], 1.3, W); b.lamp([x - 3.2, 6.5, z], '#ff4a30', 60); b.lamp([x - 2.6, 2.4, z - 3], '#ff3a24', 24); b.lamp([x - 2.6, 2.4, z + 3], '#ff3a24', 24)
}

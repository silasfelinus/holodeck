// Dustwater Crossing, in Zuzu's wasteland: every part, wall, lamp and sign of it
// (docs/zuzu-wasteland.md says whose idea each is). Metres: x east, y up, z north,
// from the middle of the street. The rip to Slime City's lab is at the south end,
// the bell tower and the sun at the north. The client draws this and bumps into it,
// and tools/wasteland-set/ lights it in Blender. Pure, and tested.
import { dice } from '../superfamous/plan.ts'
import type { Panel, Solid } from '../superfamous/plan.ts'
import type { Lamp, Look, Part, Shape, Vec3 } from './cast.ts'
import { GULCH, gulch } from './gulch.ts'
import { POST, postBoards } from './places.ts'
import { RANGE, range } from './range.ts'

export type { Lamp, Part, Vec3 } from './cast.ts'
const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2
/** A painted board. `text` in one or two lines; `kind` says how it is lettered. */
export type Sign = Panel & { text: string; line?: string; kind: 'board' | 'faded' | 'arrow' | 'stone' | 'crate' | 'glass'; tilt?: number }
/** A sheet of paper on a wall: somebody from Kind Robots' own pictures, or a plain notice. */
export type Notice = Panel & { bust?: string; head: string; foot: string }
/** A flame that moves: a campfire, a torch, a candle, by its size. */
export type Flame = { at: Vec3; size: number; color?: string }
/** Somebody of Zuzu's world, who stands or sits there: `figures.ts` has their shapes. */
export type FolkId = 'zuzu' | 'coyote' | 'mags' | 'mittens' | 'peddler' | 'ash' | 'hester'
export type Folk = { id: FolkId; at: Vec3; yaw: number; says: readonly string[] }
export type WastePlan = { parts: Part[]; solids: Solid[]; lamps: Lamp[]; signs: Sign[]; notices: Notice[]; flames: Flame[]; folk: Folk[] }

const DARK = '#241a1c', TIMBER = '#7d5a43', PALE = '#a5835f', GREY = '#86776c', RED = '#8e4032', TEAL = '#4d6a68', OCHRE = '#b88440', BONE = '#e2d3b4', IRON = '#4a4648', ROCK = '#8a4f3c', LIT = '#ffb84e', SLIME = '#b4ec1e'
/** Where people arrive, and the rip they came through: its middle, upright, and the way somebody faces who steps out of it. */
export const RIFT = { at: [0, 1.75, -45] as Vec3, yaw: N, half: [1.75, 1.75] as [number, number] }
/** The ground anybody can walk on. */
export const BOUNDS = { min: [-60, -56] as [number, number], max: [86, 58] as [number, number] }
export const WATER = { at: [-24, 0, -38] as Vec3, half: [8.5, 6] as [number, number] }
export const BELL = [0, 0, 47] as Vec3
/** The door that stands by itself. Nobody has opened it. */
export const DOOR = { at: [40, 0, -34] as Vec3, yaw: 2.35 }

export class Builder {
  readonly plan: WastePlan = { parts: [], solids: [], lamps: [], signs: [], notices: [], flames: [], folk: [] }
  private readonly random = dice(18851223)
  rnd(low = 0, high = 1) { return low + (high - low) * this.random() }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]! }
  part(shape: Shape, at: Vec3, size: Vec3, color: string, look: Look = 'plain', more: Partial<Part> = {}) { this.plan.parts.push({ shape, at, size, color, look, seed: Math.floor(this.random() * 97), ...more }) }
  solid(at: Vec3, size: Vec3) { this.plan.solids.push({ min: [at[0] - size[0] / 2, at[1], at[2] - size[2] / 2], max: [at[0] + size[0] / 2, at[1] + size[1], at[2] + size[2] / 2] }) }
  /** A box that is both seen and bumped into. */
  wall(at: Vec3, size: Vec3, color: string, look: Look = 'plank') { this.part('box', at, size, color, look); this.solid(at, size) }
  lamp(at: Vec3, color = LIT, power = 10) { this.plan.lamps.push({ at, color, power }) }
  /** `hung` is how much wire there is over it; one that stands on something has none. */
  lantern(at: Vec3, power = 9, hung = 0.3) {
    if (hung) this.part('box', [at[0], at[1] + 0.15, at[2]], [0.022, hung, 0.022], IRON, 'iron')
    this.part('box', [at[0], at[1] - 0.17, at[2]], [0.15, 0.24, 0.15], LIT, 'glow'); this.part('tube', [at[0], at[1] + 0.07, at[2]], [0.24, 0.1, 0.24], IRON, 'iron', { top: 0.3 }); this.part('box', [at[0], at[1] - 0.21, at[2]], [0.2, 0.04, 0.2], IRON, 'iron')
    this.lamp([at[0], at[1] - 0.25, at[2]], LIT, power)
  }
  barrel(x: number, z: number, y = 0, size = 1, color = TIMBER) {
    this.part('tube', [x, y, z], [0.68 * size, 0.46 * size, 0.68 * size], color, 'plank', { top: 1.12 }); this.part('tube', [x, y + 0.46 * size, z], [0.762 * size, 0.46 * size, 0.762 * size], color, 'plank', { top: 0.89 })
    for (const h of [0.14, 0.72]) this.part('tube', [x, y + h * size, z], [0.755 * size, 0.06, 0.755 * size], IRON, 'iron')
    this.solid([x, y, z], [0.62 * size, 0.92 * size, 0.62 * size])
  }
  crate(x: number, z: number, y = 0, size = 0.8, yaw = 0, color = PALE) {
    this.part('box', [x, y, z], [size, size, size], color, 'plank', { yaw })
    for (const s of [-1, 1]) { this.part('box', [x, y + (s > 0 ? size * 0.9 : 0), z], [size + 0.05, size * 0.1, size + 0.05], TIMBER, 'plank', { yaw }) }
    this.solid([x, y, z], [size, size, size])
  }
  wheel(at: Vec3, size: number, yaw: number, tip = 0) {
    this.part('ring', [at[0], at[1] - 0.05, at[2]], [size, 0.1, size], TIMBER, 'plank', { yaw, roll: Math.PI / 2, tip })
    for (let i = 0; i < 4; i++) this.part('box', [at[0], at[1] - size / 2 + 0.03, at[2]], [0.05, size - 0.06, 0.07], PALE, 'plank', { yaw, tip: i * Math.PI / 4 + tip })
    this.part('ball', [at[0], at[1] - 0.1, at[2]], [0.24, 0.2, 0.2], IRON, 'iron', { yaw })
  }
  /** Dead wood: a trunk that forks. */
  tree(x: number, z: number, high: number, color = '#3b2c2a') {
    const lean = this.rnd(-0.12, 0.12)
    this.part('tube', [x, -0.1, z], [0.5, high * 0.55, 0.5], color, 'plank', { top: 0.62, roll: lean }); this.solid([x, 0, z], [0.45, 2.4, 0.45])
    const go = (at: Vec3, long: number, wide: number, yaw: number, tip: number, left: number) => {
      const s = Math.sin(tip), way: Vec3 = [Math.sin(yaw) * s, Math.cos(tip), Math.cos(yaw) * s]
      this.part('tube', [at[0] + way[0] * long / 2, at[1] + way[1] * long / 2 - long / 2, at[2] + way[2] * long / 2], [wide, long * 1.08, wide], color, 'plank', { yaw, tip, top: 0.6 })
      const end: Vec3 = [at[0] + way[0] * long, at[1] + way[1] * long, at[2] + way[2] * long]
      if (left) for (const k of [-1, 1]) go(end, long * this.rnd(0.6, 0.8), wide * 0.62, yaw + k * this.rnd(0.5, 1.3), clampTip(tip + this.rnd(-0.1, 0.7)), left - 1)
    }
    const y = high * 0.42, top: Vec3 = [x - Math.sin(lean) * high * 0.27, y, z]
    for (let i = 0; i < 3; i++) go(top, high * 0.32, 0.26, i * 2.1 + x, 0.5 + i * 0.12, 2)
  }
  reeds(x: number, z: number, count: number, spread: number, high = 1.4) { for (let i = 0; i < count; i++) { const h = high * this.rnd(0.5, 1.1); this.part('tube', [x + this.rnd(-spread, spread), -0.05, z + this.rnd(-spread, spread)], [0.045, h, 0.045], '#2e2a22', 'plain', { top: 0.1, yaw: this.rnd(0, 6), tip: this.rnd(0, 0.3) }) } }
  sign(at: Vec3, yaw: number, width: number, height: number, text: string, kind: Sign['kind'] = 'board', line?: string, tilt = 0) { this.plan.signs.push({ at, yaw, width, height, text, kind, ...(line ? { line } : {}), ...(tilt ? { tilt } : {}) }) }
  skull(x: number, z: number, size = 1, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, y: number, b: number): Vec3 => [x + (a * c + b * s) * size, y * size, z + (b * c - a * s) * size]
    this.part('ball', at(0, 0.02, 0), [0.42 * size, 0.36 * size, 0.46 * size], BONE, 'plain', { yaw }); this.part('box', at(0, 0, 0.36), [0.24 * size, 0.2 * size, 0.42 * size], BONE, 'plain', { yaw, tip: 0.12 })
    for (const k of [-1, 1]) { this.part('ball', at(k * 0.12, 0.15, 0.17), [0.13 * size, 0.12 * size, 0.1 * size], DARK, 'plain', { yaw }); this.part('tube', at(k * 0.42, 0.2, -0.06), [0.1 * size, 0.5 * size, 0.1 * size], BONE, 'plain', { yaw, roll: -k * 1.25, top: 0.25 }) }
  }
}
const clampTip = (v: number) => Math.max(0.15, Math.min(1.35, v))

type House = { x: number; z: number; side: 1 | -1; wide: number; deep: number; high: number; face: number; color: string; trim: string; name?: string; line?: string; open?: number; upstairs?: number; lit?: number; steps?: 0 | 1 | 2; door?: number; bare?: boolean; /** No windows at street level: something else hangs there. */ blind?: boolean }
const FRONT = 8.7, WALK = 2.3
/** A false-fronted building on the street: `side` 1 is the east. `open` leaves a doorway that wide to walk in by. */
function house(b: Builder, { x, z, side, wide, deep, high, face, color, trim, name, line, open = 0, upstairs = 0, lit = 1, steps = 1, door = 0, bare, blind }: House) {
  const o = -side, yaw = o > 0 ? E : W, mid = x - o * deep / 2, t = 0.2
  const on = (out: number, y: number, along: number): Vec3 => [x + o * out, y, z + along * side]
  if (open) {
    // Something to walk into: four walls, a floor and a lid.
    for (const k of [-1, 1]) { b.wall([mid, 0, z + k * (wide / 2 - t / 2)], [deep, high, t], color); const w = (wide - open) / 2; b.wall(on(-t / 2, 0, k * (open / 2 + w / 2)), [t, high, w], color) }
    b.wall([x - o * (deep - t / 2), 0, z], [t, high, wide], color); b.part('box', on(-t / 2, 2.9, 0), [t, high - 2.9, open], color, 'plank'); b.part('box', [mid, 0, z], [deep - 0.3, 0.03, wide - 0.3], GREY, 'plank'); b.part('box', [mid, high - 0.2, z], [deep, 0.2, wide], trim, 'plank')
  } else b.wall([mid, 0, z], [deep, high, wide], color)
  // The front pretends to a floor that is not there.
  b.part('box', on(0.03, high - 0.3, 0), [0.24, face - high + 0.3, wide + 0.3], color, 'plank')
  if (steps) b.part('box', on(0.03, face, 0), [0.24, 0.7, wide * 0.6], color, 'plank'); if (steps > 1) b.part('box', on(0.03, face + 0.7, 0), [0.24, 0.55, wide * 0.3], color, 'plank')
  const tops: [number, number, number][] = steps === 0 ? [[face, 0, wide + 0.7]] : steps === 1 ? [[face, wide * 0.41, wide * 0.24], [face, -wide * 0.41, wide * 0.24], [face + 0.7, 0, wide * 0.6 + 0.3]] : [[face, wide * 0.41, wide * 0.24], [face, -wide * 0.41, wide * 0.24], [face + 0.7, wide * 0.23, wide * 0.18], [face + 0.7, -wide * 0.23, wide * 0.18], [face + 1.25, 0, wide * 0.3 + 0.3]]
  for (const [y, along, long] of tops) b.part('box', on(0.08, y, along), [0.5, 0.16, long], trim, 'plank')
  b.part('wedge', [mid - o * 0.1, high, z], [wide + 0.5, 1.3, deep - 0.2], GREY, 'shingle', { yaw: E })
  for (const k of [-1, 1]) b.part('box', on(0.1, 0, k * (wide / 2 - 0.06)), [0.2, face - 0.05, 0.22], trim, 'plank')
  // Boardwalk, posts and the roof over it.
  if (!bare) {
    b.part('box', on(WALK / 2, 0, 0), [WALK, 0.09, wide + 0.5], PALE, 'plank'); b.part('box', on(WALK - 0.02, 0, 0), [0.1, 0.13, wide + 0.5], TIMBER, 'plank')
    b.part('box', on(WALK / 2 - 0.05, 3.18, 0), [WALK + 0.3, 0.1, wide + 0.7], trim, 'shingle', { roll: o * -0.1 })
    const posts = Math.max(2, Math.round(wide / 3.4))
    for (let i = 0; i <= posts; i++) { const along = (i / posts - 0.5) * (wide + 0.1); b.part('box', on(WALK - 0.18, 0, along), [0.17, 3.12, 0.17], trim, 'plank'); b.solid(on(WALK - 0.18, 0, along), [0.17, 3.1, 0.17]); b.part('box', on(WALK - 0.18, 2.74, along), [0.12, 0.5, 0.12], trim, 'plank', { tip: i % 2 ? 0.7 : -0.7 }) }
    b.lantern(on(WALK - 0.5, 2.72, wide * 0.24), 11)
  }
  const pane = (along: number, y: number, w: number, h: number, on_: boolean) => {
    b.part('box', on(0.03, y, along), [0.1, h, w], on_ ? LIT : '#2b2530', on_ ? 'glow' : 'plain'); for (const k of [-1, 1]) { b.part('box', on(0.08, y - 0.08, along + k * (w / 2 + 0.05)), [0.12, h + 0.16, 0.12], trim, 'plank') }
    for (const h2 of [-0.1, h - 0.02]) b.part('box', on(0.1, y + h2, along), [0.16, 0.12, w + 0.3], trim, 'plank')
    b.part('box', on(0.1, y, along), [0.05, h, 0.05], trim); b.part('box', on(0.1, y + h * 0.5, along), [0.05, 0.05, w], trim)
    if (on_) b.lamp(on(0.9, y + h / 2, along), LIT, 7)
  }
  if (!open) {
    b.part('box', on(0.04, 0.09, door), [0.1, 2.25, 1.1], DARK, 'plank'); for (const k of [-1, 1]) b.part('box', on(0.09, 0.09, door + k * 0.62), [0.14, 2.35, 0.14], trim, 'plank'); b.part('box', on(0.09, 2.38, door), [0.16, 0.16, 1.5], trim, 'plank'); b.part('ball', on(0.14, 1.1, door + 0.4), [0.08, 0.08, 0.08], OCHRE, 'iron')
    if (!blind) for (const k of [-1, 1]) { const along = door + k * (wide / 4 + 0.6); if (Math.abs(along) < wide / 2 - 0.8) pane(along, 1, Math.min(1.7, wide / 4), 1.25, lit > 0 && (lit > 1 || k > 0)) }
  }
  for (let i = 0; i < upstairs; i++) { const along = ((i + 0.5) / upstairs - 0.5) * (wide - 1); pane(along, 4.05, 0.9, 1.25, (i * 7 + wide) % 3 < lit) }
  if (name) b.sign(on(0.2, face - (steps ? 0.35 : 0.75), 0), yaw, Math.min(wide - 0.8, name.length * 0.52 + 1), Math.min(1.25, (face - 3.3) * 0.62), name, 'board', line)
}

/** What the lab has lost through the rip: tiles, a trolley, a sign, and a leak somebody has begun to bottle. */
function arrival(b: Builder) {
  const [x, , z] = RIFT.at
  // Sand turned to glass, in a ring, and what stood there turned to splinters.
  for (let i = 0; i < 15; i++) { const a = i * 0.42 + 0.2, r = 2.5 + b.rnd(0, 1.3); if (Math.abs(Math.sin(a) * r) < 1.5 && Math.cos(a) > 0) continue; b.part('rock', [x + Math.sin(a) * r, -0.15, z + Math.cos(a) * r * 0.8], [b.rnd(0.4, 1.1), b.rnd(0.4, 1.5), b.rnd(0.3, 0.8)], b.pick(['#3a5a34', '#2c3a30', '#56801f']), 'plain', { yaw: b.rnd(0, 6), tip: 0.35 }) }
  for (let i = 0; i < 22; i++) { const a = b.rnd(0, 6.28), r = b.rnd(0.6, 4.2); b.part('box', [x + Math.sin(a) * r, 0.005, z + 1.2 + Math.cos(a) * r], [0.5, 0.03, 0.5], i % 3 ? '#d5dde0' : '#8fb0b4', 'plain', { yaw: b.rnd(0, 6) }) }
  // Slime runs out over the sill and away down the wheel ruts, in blobs that have found one another.
  for (let i = 0; i < 26; i++) { const t = i / 25, wide = 1.05 * (1 - t * 0.72), dx = Math.sin(t * 5.2) * 0.75 - t * 1.3 + b.rnd(-0.6, 0.6) * (1 - t * 0.6), dz = 0.5 + t * 5.6; b.part('ball', [x + dx, -0.05, z + dz], [wide * b.rnd(0.8, 1.35), 0.13, wide * b.rnd(0.8, 1.5)], '#93cc16', 'glow') }
  for (let i = 0; i < 9; i++) { const t = i / 9; b.part('ball', [x + Math.sin(t * 5.2) * 0.75 - t * 1.3 + b.rnd(-0.2, 0.2), 0.045, z + 0.7 + t * 5], [b.rnd(0.12, 0.3), 0.05, b.rnd(0.06, 0.12)], '#e2ff70', 'glow', { yaw: b.rnd(0, 3) }) }
  b.lamp([x, 0.8, z + 1.6], '#a6e02a', 14); b.lamp([x, 2.2, z + 1.2], '#c46bff', 12)
  // A trolley that was wheeled into it, and the sign that was over it.
  b.part('box', [x + 3.6, 0.62, z + 2.6], [0.75, 0.08, 1.9], '#c9d6d8', 'iron', { yaw: 0.5, roll: 0.28 }); b.solid([x + 3.6, 0, z + 2.6], [1.4, 0.9, 1.6]); for (const [a, c] of [[0.1, -0.8], [0.8, 0.5], [-0.7, -0.5], [0, 0.9]] as const) b.part('tube', [x + 3.6 + a, 0, z + 2.6 + c], [0.05, 0.62, 0.05], '#8f9ea4', 'iron')
  b.part('tube', [x + 3.3, 0.8, z + 2.3], [0.22, 0.3, 0.22], SLIME, 'glow', { top: 0.4, roll: 0.3 }); b.part('tube', [x + 4, 0.55, z + 3], [0.16, 0.34, 0.16], '#c46bff', 'glow', { top: 0.6 })
  b.part('box', [x - 3.5, 0, z + 1.4], [0.12, 1.15, 2.7], '#103a4a', 'iron', { yaw: -0.5, tip: 0, roll: 0.5 }); b.sign([x - 3.27, 0.63, z + 1.55], E - 0.5, 2.4, 0.72, 'ACCIDENT LABS', 'glass', undefined, -0.5)
  for (const [dx, dz, a] of [[2.4, 0.4, 0.8], [-2.2, 3, 2.2]] as const) b.part('tube', [x + dx, 0.07 - 1.3, z + dz], [0.12, 2.6, 0.12], '#2a2a33', 'iron', { yaw: a, tip: 1.5 })
  // Brother Peddler knows a miracle when he sees one leaking.
  const cx = x + 6.4, cz = z + 9.5
  b.part('box', [cx, 0.75, cz], [2.5, 0.14, 1.3], TIMBER, 'plank'); for (const s of [-1, 1]) { b.part('box', [cx, 0.86, cz + s * 0.62], [2.5, 0.3, 0.07], RED, 'plank'); b.wheel([cx + 0.2, 0.55, cz + s * 0.75], 1.1, E) }
  b.solid([cx, 0, cz], [2.6, 1.3, 1.7]); for (const [a, c] of [[-1.15, -0.55], [-1.15, 0.55], [1.15, -0.55], [1.15, 0.55]] as const) b.part('tube', [cx + a, 0.86, cz + c], [0.07, 1.75, 0.07], TIMBER, 'plank')
  for (let i = 0; i < 6; i++) b.part('box', [cx - 1.25 + i * 0.5, 2.6, cz], [0.5, 0.06, 1.7], i % 2 ? BONE : RED, 'cloth', { roll: 0.02 })
  for (let i = 0; i < 9; i++) { b.part('tube', [cx - 1 + i % 5 * 0.44, 0.89, cz - 0.32 + (i > 4 ? 0.35 : 0)], [0.13, 0.27, 0.13], i % 4 === 3 ? '#8ab8c4' : SLIME, i % 4 === 3 ? 'plain' : 'glow', { top: 0.9 }); b.part('tube', [cx - 1 + i % 5 * 0.44, 1.16, cz - 0.32 + (i > 4 ? 0.35 : 0)], [0.07, 0.1, 0.07], DARK) }
  b.lamp([cx - 0.4, 1.5, cz - 0.9], SLIME, 7); b.lantern([cx - 1.15, 2.45, cz - 0.7], 7)
  b.sign([cx, 2.95, cz - 0.86], S, 2.3, 0.55, 'BLESSED WATER', 'board', 'Now greener'); b.part('box', [cx, 2.68, cz - 0.82], [2.4, 0.6, 0.06], DARK, 'plank')
  b.plan.folk.push({ id: 'peddler', at: [cx - 1.7, 0, cz - 0.9], yaw: S - 0.5, says: ['Blessed water, friend! Fresh from the miracle.', 'It glows because it is holy. Mostly holy.', 'Those fellows up Boot Hill had a case each. Look how they\'ve come on.'] })
}

/** Zuzu, his fire, the water with something in it, and the tree. */
function desert(b: Builder) {
  // The fire he is always at, by the road in.
  const [fx, fz] = [-7, -32]
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.part('rock', [fx + Math.sin(a) * 0.62, -0.04, fz + Math.cos(a) * 0.62], [0.36, 0.26, 0.3], '#6a5a55', 'rock', { yaw: a }) }
  for (let i = 0; i < 4; i++) b.part('tube', [fx, 0.17 - 0.475, fz], [0.13, 0.95, 0.13], '#3a2620', 'plank', { yaw: i * 0.8, tip: 1.2 })
  b.plan.flames.push({ at: [fx, 0.12, fz], size: 0.95 }); b.lamp([fx, 0.7, fz], '#ff8a32', 34); b.solid([fx, 0, fz], [0.9, 0.5, 0.9])
  b.plan.folk.push({ id: 'zuzu', at: [fx - 1.45, 0, fz + 0.5], yaw: 1.75, says: ['. . .'] }); b.solid([fx - 1.45, 0, fz + 0.5], [0.9, 1.1, 0.9])
  b.part('tube', [fx + 0.6, 0.18 - 1.05, fz + 2.1], [0.4, 2.1, 0.4], TIMBER, 'plank', { roll: Math.PI / 2, yaw: 0.35 }); b.solid([fx + 0.6, 0, fz + 2.1], [2, 0.5, 0.7])
  // Apples, left on a stone.
  b.part('rock', [fx + 2.6, -0.05, fz + 1.4], [0.9, 0.5, 0.7], '#7a665c', 'rock'); for (const [a, c] of [[0, 0], [0.14, 0.06], [0.05, -0.13]] as const) b.part('ball', [fx + 2.6 + a, 0.42, fz + 1.4 + c], [0.12, 0.12, 0.12], '#c4281e')
  // The watering hole, with its black stones.
  const [wx, , wz] = WATER.at, [rx, rz] = WATER.half
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = 1.06 + b.rnd(0, 0.14); b.part('rock', [wx + Math.sin(a) * rx * r, -0.2, wz + Math.cos(a) * rz * r], [b.rnd(0.9, 2.2), b.rnd(0.5, 1.5), b.rnd(0.8, 1.8)], b.pick(['#2c2829', '#3a3231', '#262327']), 'rock', { yaw: b.rnd(0, 6) }) }
  for (const [a, n] of [[0.8, 16], [2.4, 14], [3.9, 18], [5.4, 12]] as const) b.reeds(wx + Math.sin(a) * rx * 0.98, wz + Math.cos(a) * rz * 0.98, n, 0.9, 1.9)
  b.solid([wx, 0, wz], [rx * 2 - 1, 1, rz * 2 - 1.4]); b.part('ring', [wx + rx + 2.2, 0.02, wz + 1], [0.62, 0.12, 0.62], '#6d6460', 'rock'); b.skull(wx + rx + 1.6, wz - 3.2, 1.5, 1.2)
  // One living tree.
  const [tx, tz] = [28, -44]
  b.tree(tx, tz, 5.2, '#4a322a')
  for (let i = 0; i < 26; i++) { const a = b.rnd(0, 6.28), r = b.rnd(0.3, 2.3), y = 3.1 + b.rnd(0, 2.2); b.part('rock', [tx + Math.sin(a) * r, y - r * 0.18, tz + Math.cos(a) * r], [b.rnd(0.9, 1.6), b.rnd(0.6, 1), b.rnd(0.9, 1.5)], b.pick(['#b03424', '#c84a28', '#8e2a24']), 'plain', { yaw: b.rnd(0, 6) }) }
  for (let i = 0; i < 9; i++) { const a = i * 0.7; b.part('ball', [tx + Math.sin(a) * 1.7, 2.7 + (i % 3) * 0.35, tz + Math.cos(a) * 1.7], [0.15, 0.15, 0.15], '#e8432a') }
  b.lamp([tx, 3.2, tz - 1], '#ff7a4a', 12)
  // A wagon nobody came back for.
  const gx = 17, gz = -40
  b.part('box', [gx, 0.75, gz], [1.7, 0.16, 3.6], GREY, 'plank', { yaw: 0.5, roll: 0.09 }); for (const s of [-1, 1]) b.part('box', [gx + Math.cos(0.5) * s * 0.85, 0.85, gz - Math.sin(0.5) * s * 0.85], [0.09, 0.6, 3.6], GREY, 'plank', { yaw: 0.5, roll: 0.09 })
  b.part('canvas', [gx, 1.35, gz], [1.9, 1.35, 3.1], '#a89684', 'cloth', { yaw: 0.5, roll: 0.09 }); b.solid([gx, 0, gz], [2.8, 2.4, 3.6])
  for (const [a, c] of [[1, 1.2], [1, -1.2], [-1, 1.2]] as const) b.wheel([gx + Math.cos(0.5) * a * 1.05 + Math.sin(0.5) * c, 0.6, gz - Math.sin(0.5) * a * 1.05 + Math.cos(0.5) * c], 1.2, 0.5)
  b.wheel([gx - 2.2, 0.12, gz + 0.8], 1.2, 0.2, 0); b.barrel(gx + 2.2, gz + 1.4)
  // The door. It is only a door.
  const { at: [dx, , dz], yaw } = DOOR
  b.part('box', [dx, 0, dz], [1.05, 2.2, 0.1], '#a5693a', 'plank', { yaw }); for (const s of [-1, 1]) b.part('box', [dx + Math.cos(yaw) * s * 0.6, 0, dz - Math.sin(yaw) * s * 0.6], [0.16, 2.35, 0.24], '#7a4a2a', 'plank', { yaw }); b.part('box', [dx, 2.25, dz], [1.36, 0.16, 0.24], '#7a4a2a', 'plank', { yaw })
  b.part('ball', [dx + Math.cos(yaw) * 0.38 + Math.sin(yaw) * 0.1, 1.02, dz - Math.sin(yaw) * 0.38 + Math.cos(yaw) * 0.1], [0.09, 0.09, 0.09], OCHRE, 'iron'); b.part('box', [dx + Math.sin(yaw) * 0.35, 0.002, dz + Math.cos(yaw) * 0.35], [0.95, 0.012, 0.5], '#b06cff', 'glow', { yaw }); b.solid([dx, 0, dz], [1.2, 2.3, 1.2]); b.lamp([dx + Math.sin(yaw) * 0.6, 0.3, dz + Math.cos(yaw) * 0.6], '#b06cff', 9)
  for (const [x, z, r] of [[-15, -24, 0.2], [24, -28, 1.4], [-40, -20, 2.6], [50, -46, 0.6]] as const) b.skull(x, z, 0.8 + r * 0.2, r)
  // Rails that go nowhere: nobody alive can say who laid them.
  for (let i = 0; i < 12; i++) if (i < 9 || i % 2) b.part('box', [-52 + i * 1.1, 0.01, -8 - i * 0.55], [0.28, 0.1, 2.3], '#5a463c', 'plank', { yaw: 0.46 })
  for (const s of [-1, 1]) b.part('box', [-46.2 + s * 0.35, 0.09, -10.9 + s * 0.7], [12.4, 0.1, 0.09], '#7a4a36', 'iron', { yaw: 0.464, roll: -0.004 })
  // Scrub, and stones to be going on with.
  for (let i = 0; i < 60; i++) { const x = b.rnd(-58, 84), z = b.rnd(-55, 57); if (!open(x, z, 2.4)) continue; if (i % 3) { b.part('rock', [x, -0.1, z], [b.rnd(0.4, 1.5), b.rnd(0.25, 0.8), b.rnd(0.4, 1.2)], b.pick([ROCK, '#7a4a3a', '#9a6248']), 'rock', { yaw: b.rnd(0, 6) }) } else b.reeds(x, z, 7, 0.35, 0.75) }
}
/** Whether a spot is out in the open, clear of the road, the houses and everything there is to do. */
function open(x: number, z: number, near: number) {
  const inside = (x0: number, z0: number, x1: number, z1: number) => x > x0 - near && x < x1 + near && z > z0 - near && z < z1 + near
  return !(inside(-19, -29, 20, 52) || inside(-4, -56, 14, -28) || inside(-34, -46, -13, -26) || inside(-52, -8, -18, 10) || inside(...RANGE.keep) || inside(...GULCH.keep) || inside(14, -50, 32, -36) || inside(36, -38, 44, -30) || inside(-56, -18, -38, -4) || inside(-14, -38, -2, -28))
}

function street(b: Builder) {
  // The name over the road.
  for (const s of [-1, 1]) { b.wall([s * 5.6, 0, -27], [0.42, 5.4, 0.42], TIMBER); b.part('box', [s * 5.6, 0, -26.3], [0.24, 2.2, 0.24], TIMBER, 'plank', { tip: -0.42 }); b.lantern([s * 4.7, 4.1, -27], 12) }
  b.part('box', [0, 4.3, -27], [12.6, 0.2, 0.3], TIMBER, 'plank'); b.part('box', [0, 4.5, -27], [10.4, 1.3, 0.18], '#5a4236', 'plank'); b.part('box', [0, 5.8, -27], [11.4, 0.16, 0.34], TIMBER, 'plank')
  b.sign([0, 5.15, -27.12], S, 10, 1.2, 'DUSTWATER CROSSING', 'board', 'WATER BY THE CUP. NO CREDIT.'); b.sign([0, 5.15, -26.88], N, 10, 1.2, 'YOU ARE LEAVING DUSTWATER', 'faded', 'TAKE YOUR TROUBLE WITH YOU')
  // West: Old Ash, the saloon, the store, the hotel.
  house(b, { x: -FRONT, z: -8.5, side: -1, wide: 11, deep: 9, high: 4.2, face: 5.9, color: '#8a5f45', trim: RED, name: 'MAGS\'', line: 'SALOON', open: 2.3, steps: 2 })
  saloon(b)
  house(b, { x: -FRONT, z: 9, side: -1, wide: 8, deep: 8, high: 3.9, face: 5, color: TEAL, trim: BONE, name: 'DRY GOODS', line: 'EVERYTHING HERE IS DRY', steps: 0, door: -1.4 })
  b.barrel(-7.4, 6.2); b.barrel(-7.6, 7); b.crate(-7.5, 12, 0, 0.7, 0.3); b.part('ball', [-7.5, 0.72, 12], [0.7, 0.3, 0.7], BONE, 'cloth')
  b.plan.folk.push({ id: 'mittens', at: [-7.05, 3.26, 10.6], yaw: E, says: ['Weren\'t me.', 'Them boots ain\'t for me. They\'re for somebody.', 'You came through the green hole. I seen you. I see everything.'] })
  house(b, { x: -FRONT, z: 21.5, side: -1, wide: 11, deep: 10, high: 6.8, face: 8.2, color: '#5d5868', trim: '#3a3442', name: 'SILVER GULCH HOTEL', line: 'YOUR ROOM IS READY. IT ALWAYS WAS.', upstairs: 4, lit: 0, door: 3.6, steps: 1, blind: true })
  frame(b, [-8.5, 1.72, 22.5], E, 2.9, '#3a3442')
  b.lamp([-6.8, 1.4, 20], '#9a6bff', 16); b.part('box', [-8.6, 4.05, 25.4], [0.14, 1.25, 0.9], '#c99bff', 'glow'); b.lamp([-7.6, 4.6, 25.4], '#a77bff', 16); b.sign([-8.42, 5.5, 25.4], E, 0.7, 0.3, '13', 'faded')
  // East: the ring, the gallery, the marshal's.
  house(b, { x: FRONT, z: 19, side: 1, wide: 8.5, deep: 8, high: 4, face: 5.3, color: '#94785a', trim: DARK, name: 'MARSHAL', line: 'BACK SOON', lit: 0, door: 1.6, steps: 1 })
  // His chair, his hat peg, and who he was looking for when he died.
  b.part('box', [7.5, 0.5, 22.6], [0.5, 0.07, 0.5], TIMBER, 'plank'); b.part('box', [7.72, 0.5, 22.6], [0.06, 0.75, 0.5], TIMBER, 'plank'); for (const [a, c] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) b.part('tube', [7.5 + a, 0.09, 22.6 + c], [0.05, 0.42, 0.05], TIMBER)
  const wanted: [string, string, string][] = [['hyena', 'WANTED', 'THE MATRIARCH. BRING FRIENDS'], ['komodo', 'WANTED', 'OLD KOMODO. PATIENCE ADVISED'], ['witch', 'WANTED', 'THE SWAMP WITCH. SIGN NOTHING'], ['croc', 'WANTED', 'ONE CROCODILE. ONE HAND, RETURNED'], ['zuzu', 'WANTED', 'FOR WHAT HE DID AT THE MISSION']]
  b.part('box', [8.56, 0.95, 16.6], [0.08, 1.75, 3], '#4a382e', 'plank')
  wanted.slice(0, 4).forEach(([bust, head, foot], i) => b.plan.notices.push({ at: [8.5, 1.86, 15.6 + i * 0.68], yaw: W, width: 0.6, height: 0.86, bust, head, foot })); b.plan.notices.push({ at: [-8.47, 1.95, 9.05], yaw: E, width: 0.62, height: 0.88, bust: wanted[4]![0], head: wanted[4]![1], foot: wanted[4]![2] })
  // A wall of small notices, all from the mission road. The town has stopped looking at it.
  b.wall([8.9, 0, 12.4], [0.16, 2.6, 3.4], GREY)
  for (let i = 0; i < 12; i++) b.plan.notices.push({ at: [8.8, 0.95 + Math.floor(i / 6) * 0.72 + b.rnd(-0.05, 0.05), 11 + i % 6 * 0.55 + b.rnd(-0.05, 0.05)], yaw: W, width: 0.42, height: 0.56, head: 'MISSING', foot: ['LARK', 'TWO BROTHERS', 'PIP', 'ANSWERS TO BEE', 'OUR GIRL', 'ROSIN', 'LAST SEEN MISSION RD', 'JUNE', 'THE THREE OF THEM', 'WILL PAY IN WATER', 'TOBY', 'PLEASE'][i]! })
  // Hitching rails, troughs and a well with a lock on it.
  for (const [x, z] of [[-5.6, -13], [5.6, 14], [-5.6, 13.5]] as const) { for (const s of [-1, 1]) b.part('tube', [x, 0, z + s], [0.12, 1.02, 0.12], TIMBER, 'plank'); b.part('tube', [x, -0.1, z], [0.1, 2.4, 0.1], TIMBER, 'plank', { tip: Math.PI / 2 }); b.solid([x, 0, z], [0.2, 1.1, 2.2]) }
  b.part('tube', [4.6, 0, 27.5], [2.1, 0.85, 2.1], '#7c6a60', 'rock'); b.part('tube', [4.6, 0.86, 27.5], [1.7, 0.03, 1.7], DARK); b.solid([4.6, 0, 27.5], [2, 1, 2]); for (const s of [-1, 1]) b.part('box', [4.6 + s * 0.95, 0, 27.5], [0.14, 2.4, 0.14], TIMBER, 'plank'); b.part('wedge', [4.6, 2.35, 27.5], [1.7, 0.6, 2.5], GREY, 'shingle', { yaw: E }); b.part('box', [4.6, 0.88, 27.5], [2.2, 0.1, 0.3], IRON, 'iron', { yaw: 0.7 }); b.part('box', [4.6, 0.88, 27.5], [2.2, 0.1, 0.3], IRON, 'iron', { yaw: -0.7 }); b.sign([4.6, 0.55, 26.42], S, 1.3, 0.36, 'PROPERTY OF G. VANE', 'crate')
  // Ruts in the road.
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.part('box', [s * 0.85 + Math.sin(i * 0.9) * 0.2, -0.045, -36 + i * 8], [0.22, 0.06, 8.2], '#6d4432', 'plain', { yaw: Math.sin(i * 0.9 + 0.5) * 0.03 })
}

/** Wood round a game's picture that hangs on a wall or a gate. */
function frame(b: Builder, [x, y, z]: Vec3, yaw: number, wide: number, color: string) {
  const high = wide / 1.6, c = Math.cos(yaw), s = Math.sin(yaw), put = (a: number, up: number, w: number, h: number) => b.part('box', [x + a * c - s * 0.03, y + up, z - a * s - c * 0.03], [w, h, 0.14], color, 'plank', { yaw })
  for (const k of [-1, 1]) { put(k * (wide / 2 + 0.08), -high / 2 - 0.16, 0.16, high + 0.32); put(0, k > 0 ? high / 2 : -high / 2 - 0.16, wide, 0.16) }
}
function saloon(b: Builder) {
  // Inside, x from -9 to -17.6, z from -13.8 to -3.2.
  b.wall([-15.6, 0, -8.5], [0.75, 1.08, 6.6], '#5e4030'); b.part('box', [-15.5, 1.08, -8.5], [1, 0.08, 6.9], '#8a5a3a', 'plank')
  for (const y of [1.5, 2, 2.5]) { b.part('box', [-17.35, y, -8.5], [0.3, 0.06, 6], TIMBER, 'plank'); for (let i = 0; i < 17; i++) if (b.rnd() > 0.16) b.part('tube', [-17.35, y + 0.06, -11.3 + i * 0.35], [0.12, b.rnd(0.24, 0.36), 0.12], b.pick(['#5a7a52', '#8a4a2a', '#3f5a68', '#b89a5a', '#6a3a4a']), 'plain', { top: 0.55 }) }
  b.sign([-17.2, 3.15, -8.5], E, 3.4, 0.62, 'WATER 9. WHISKY 2.', 'faded'); b.lantern([-14, 3.3, -6.4], 16); b.lantern([-14, 3.3, -10.8], 16); b.lantern([-10.8, 3.3, -5], 10)
  b.plan.folk.push({ id: 'mags', at: [-16.5, 0, -7.6], yaw: E, says: ['Truth costs a kindness. Everything else is two bits.', 'The table by the wall rings when it wants to. Mind the crocodile.', 'You\'re not from the mission road. Good.'] })
  for (const [x, z] of [[-11.4, -5.4]] as const) { b.part('tube', [x, 0.74, z], [1.25, 0.07, 1.25], '#8a5a3a', 'plank'); b.part('tube', [x, 0, z], [0.16, 0.74, 0.16], DARK); b.solid([x, 0, z], [1, 0.8, 1]); for (const a of [0.6, 2.7, 4.6]) { b.part('tube', [x + Math.sin(a) * 1.05, 0.42, z + Math.cos(a) * 1.05], [0.42, 0.06, 0.42], TIMBER, 'plank'); b.part('tube', [x + Math.sin(a) * 1.05, 0, z + Math.cos(a) * 1.05], [0.3, 0.42, 0.3], TIMBER, 'plank', { top: 0.7 }) } b.part('tube', [x, 0.81, z], [0.14, 0.3, 0.14], '#5a7a52', 'plain', { top: 0.5 }) }
  // The table that rings: a cabinet with its back to the south wall.
  b.part('box', [-12.7, 0, -13.35], [1.9, 0.82, 0.62], '#7a2b22', 'plank'); b.part('box', [-12.7, 0.82, -13.45], [1.9, 1.25, 0.3], '#5a201c', 'plank'); b.part('box', [-12.7, 2.05, -13.38], [2, 0.42, 0.5], '#8e4032', 'plank'); b.part('box', [-12.7, 2.12, -13.11], [1.7, 0.28, 0.03], LIT, 'glow'); for (const s of [-1, 1]) { b.part('box', [-12.7 + s * 0.95, 0.82, -13.28], [0.1, 1.3, 0.55], '#8e4032', 'plank'); b.part('ball', [-12.7 + s * 0.95, 2.45, -13.3], [0.2, 0.2, 0.2], OCHRE, 'iron') }
  b.solid([-12.7, 0, -13.35], [2, 2.4, 0.7]); b.lamp([-12.7, 1.9, -12.5], LIT, 9)
  // One notice in a frame of knotted string, where a mirror would hang.
  b.plan.notices.push({ at: [-17.42, 2.2, -4.4], yaw: E, width: 0.46, height: 0.6, head: 'MISSING', foot: 'LARK' })
  // The coyote takes his on the porch.
  b.plan.folk.push({ id: 'coyote', at: [-7.5, 0.09, -12.4], yaw: E + 0.25, says: ['A croc has the other one. We\'re not on terms.', 'He bandaged it. Never said a word. Still hasn\'t.', 'I shoot left now. Stand anywhere but the target.'] })
}

/** The five lands' own table, the ring, the bell and the fortress: places for the games (towns.ts has their doors). */
function stages(b: Builder) {
  // Old Ash's tent, at the crossroads.
  const ax = -12.5, az = -20.5
  for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]] as const) { b.part('tube', [ax + x, 0, az + z], [0.11, 2.8, 0.11], TIMBER, 'plank'); b.solid([ax + x, 0, az + z], [0.14, 2.6, 0.14]) }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.part('box', [ax - 1.92 + i * 0.96, 2.95, az + s * 1.2], [0.97, 0.05, 2.65], i % 2 ? '#3d4a58' : '#6b4a7a', 'cloth', { tip: s * 0.36 })
  b.part('box', [ax - 2.2, 0.4, az], [0.06, 2.5, 4.3], '#4a3a5a', 'cloth'); b.part('box', [ax, 0, az], [4, 0.025, 3.8], '#7a3a3a', 'cloth'); b.lantern([ax, 2.8, az], 16)
  b.part('box', [ax - 0.3, 0.72, az], [1.5, 0.08, 2.1], '#5a3a2a', 'plank'); for (const [x, z] of [[-0.6, -0.9], [0.6, -0.9], [-0.6, 0.9], [0.6, 0.9]] as const) b.part('box', [ax - 0.3 + x, 0, az + z], [0.1, 0.72, 0.1], '#5a3a2a', 'plank'); b.solid([ax - 0.3, 0, az], [1.4, 0.9, 2.1])
  for (let i = 0; i < 3; i++) { b.part('tube', [ax - 1.85, 0.6, az - 1.5 + i * 1.5], [0.05, 0.16, 0.05], BONE); b.plan.flames.push({ at: [ax - 1.85, 0.78, az - 1.5 + i * 1.5], size: 0.09 }) }
  b.part('box', [ax - 1.85, 0, az], [0.4, 0.6, 3.6], '#5a3a2a', 'plank')
  b.plan.folk.push({ id: 'ash', at: [ax - 1.1, 0, az + 1.75], yaw: E + 0.4, says: ['I see a door. I see you not opening it.', 'The road you came by is not the road there now.', 'Sit. You pay after. You will know what.'] })
  // The Showdown's ring: four posts, a rope, sawdust.
  const rx = 14.6, rz = -19.5, r = 3.6
  b.part('tube', [rx, -0.02, rz], [9, 0.05, 9], '#c79a62'); for (const s of [-1, 1]) for (const t of [-1, 1]) { b.part('box', [rx + s * r, 0, rz + t * r], [0.28, 1.6, 0.28], RED, 'plank'); b.solid([rx + s * r, 0, rz + t * r], [0.3, 1.6, 0.3]); b.part('ball', [rx + s * r, 1.56, rz + t * r], [0.34, 0.3, 0.34], BONE) }
  for (const y of [0.55, 0.95, 1.3]) { for (const t of [-1, 1]) b.part('tube', [rx, y - r, rz + t * r], [0.06, r * 2, 0.06], '#d8c094', 'cloth', { roll: Math.PI / 2 }); b.part('tube', [rx + r, y - r, rz], [0.06, r * 2, 0.06], '#d8c094', 'cloth', { tip: Math.PI / 2 }) }
  for (const t of [-1, 1]) b.solid([rx, 0, rz + t * r], [r * 2, 1.4, 0.2]); b.solid([rx + r, 0, rz], [0.2, 1.4, r * 2])
  for (let i = 0; i < 3; i++) for (const t of [1]) b.part('box', [rx + 0.4, 0.4 + i * 0.4, rz + t * (r + 1.2 + i * 0.7)], [6, 0.08, 0.5], PALE, 'plank'); b.solid([rx + 0.4, 0, rz + r + 1.9], [6, 1.2, 2])
  for (const s of [-1, 1]) { b.part('box', [rx + r + 0.75, 0, rz + s * 2.15], [0.24, 4.1, 0.24], TIMBER, 'plank'); b.plan.flames.push({ at: [rx + r + 0.4, 3.05, rz + s * 2.75], size: 0.34 }); b.part('tube', [rx + r + 0.4, 2.2, rz + s * 2.75], [0.09, 0.85, 0.09], TIMBER, 'plank'); b.lamp([rx + r, 3.2, rz + s * 2.75], '#ff9a42', 15) }
  b.part('box', [rx + r + 0.75, 3.35, rz], [0.16, 0.8, 4.7], '#5a3a2a', 'plank'); b.sign([rx + r + 0.65, 3.75, rz], W, 4.3, 0.68, 'THE SHOWDOWN', 'board', 'NINE FIGHTERS. ONE KOALA.')
  // The bell nobody hears: a chapel's worth of tower, black against the sun.
  const [bx, , bz] = BELL
  for (const s of [-1, 1]) for (const t of [-1, 1]) { b.part('box', [bx + s * 2.1, 0, bz + t * 2.1], [0.46, 9.4, 0.46], '#6a4c3a', 'plank', { roll: s * 0.05, tip: -t * 0.05 }); b.solid([bx + s * 2.2, 0, bz + t * 2.2], [0.5, 6, 0.5]) }
  for (const y of [3.6, 6.6]) for (const s of [-1, 1]) { b.part('box', [bx, y, bz + s * 2.02], [4.4, 0.26, 0.24], '#6a4c3a', 'plank'); b.part('box', [bx + s * 2.02, y, bz], [0.24, 0.26, 4.4], '#6a4c3a', 'plank') }
  for (const s of [-1, 1]) b.part('box', [bx + s * 1.0, 3.7, bz - 2.02], [0.16, 3.5, 0.14], '#6a4c3a', 'plank', { roll: s * 0.62 })
  b.part('box', [bx, 9.1, bz], [4.7, 0.3, 4.7], '#6a4c3a', 'plank'); b.part('wedge', [bx, 9.4, bz], [5.6, 2.5, 5.4], '#574a48', 'shingle'); b.part('tube', [bx, 11.7, bz], [0.12, 1.7, 0.12], IRON, 'iron', { top: 0.3 })
  b.part('box', [bx, 8.7, bz], [0.3, 0.34, 4], TIMBER, 'plank')
  // The bell itself. Look up inside it, and there is nothing to ring it with.
  b.part('tube', [bx, 6.9, bz], [1.75, 0.35, 1.75], '#7c6236', 'iron', { top: 0.86 }); b.part('tube', [bx, 7.25, bz], [1.5, 0.95, 1.5], '#7c6236', 'iron', { top: 0.66 }); b.part('ball', [bx, 7.95, bz], [1.02, 0.66, 1.02], '#7c6236', 'iron'); b.part('tube', [bx, 8.5, bz], [0.2, 0.3, 0.2], IRON, 'iron')
  b.part('tube', [bx + 0.55, 1.5, bz + 0.4], [0.05, 5.5, 0.05], '#c9b183', 'cloth', { roll: 0.02 })
  b.part('box', [bx, 0, bz], [5.6, 0.1, 5.6], PALE, 'plank')
  // A book on a stand, as wide as a table.
  b.part('box', [bx, 0, bz - 3.05], [0.5, 0.95, 0.42], '#5a3a2a', 'plank'); b.part('box', [bx, 0, bz - 3.05], [1.2, 0.14, 0.9], '#5a3a2a', 'plank'); b.solid([bx, 0, bz - 3.0], [1.7, 1.25, 0.8])
  for (const s of [-1, 1]) { b.part('tube', [bx + s * 1.5, 0, bz - 3.1], [0.12, 1.3, 0.12], IRON, 'iron'); b.plan.flames.push({ at: [bx + s * 1.5, 1.32, bz - 3.1], size: 0.2 }); b.lamp([bx + s * 1.5, 1.7, bz - 3.3], '#ffb04a', 10) }
  signpost(b)
  // The Emperor's fortress: a gate in a wall of everything that was ever thrown away.
  const ex = -46, ez = 1
  for (let i = 0; i < 13; i++) { const z = ez - 15 + i * 2.5; if (Math.abs(z - ez) < 3.6) continue; const h = 4.2 + b.rnd(0, 2.4); b.wall([ex, 0, z], [1.4, h, 2.65], b.pick(['#6e5145', '#7a5a42', '#5a5552', '#8a5a3a']), i % 2 ? 'iron' : 'plank'); b.part('tube', [ex + 0.2, h - 0.2, z], [0.34, 1.8, 0.34], DARK, 'plank', { top: 0.05 }); if (i % 3 === 0) b.wheel([ex + 0.85, 1.6 + b.rnd(0, 1), z], 1.4, 0) }
  for (const s of [-1, 1]) { b.wall([ex, 0, ez + s * 3.4], [2, 8.4, 2], '#7a5a42', 'iron'); b.part('tube', [ex, 8.4, ez + s * 3.4], [3, 0.5, 3], '#5a4a42', 'iron'); b.part('tube', [ex, 8.9, ez + s * 3.4], [2.6, 1.9, 2.6], '#8a4a32', 'shingle', { top: 0.02 }); b.plan.flames.push({ at: [ex + 1.2, 3.75, ez + s * 3.4], size: 0.42 }); b.part('tube', [ex + 1.2, 3.35, ez + s * 3.4], [0.5, 0.35, 0.5], IRON, 'iron', { top: 1.3 }); b.lamp([ex + 1.9, 4.2, ez + s * 3.4], '#ff8a32', 26); b.part('box', [ex + 1.02, 4.6, ez + s * 3.4], [0.05, 3, 1], '#a8322a', 'cloth') }
  b.part('box', [ex, 4.6, ez], [1.5, 1.4, 5], '#6e5145', 'iron'); b.part('box', [ex - 0.1, 0, ez], [0.6, 4.6, 4.8], '#4a3a34', 'plank'); frame(b, [ex + 0.28, 2.12, ez], E, 4.2, '#5a4a42'); b.solid([ex, 0, ez], [1.2, 6, 5]); b.sign([ex + 0.8, 5.3, ez], E, 4.4, 1, 'FIFTY DAYS', 'board', 'PETITIONS HEARD AT DAWN')
  // His tower behind it, and the ribs of what he built it on.
  b.part('tube', [ex - 11, 0, ez + 3], [9, 13, 9], '#6e5145', 'plank', { top: 0.72 }); b.part('tube', [ex - 11, 13, ez + 3], [8.2, 0.8, 8.2], '#5a4a42', 'iron'); b.part('tube', [ex - 11, 13.8, ez + 3], [6.4, 5, 6.4], '#8a4a32', 'shingle', { top: 0.02 })
  for (let i = 0; i < 5; i++) b.part('box', [ex - 6.55 + (i % 2) * 0.05, 4 + i * 1.7, ez + 1 + i * 0.9], [0.4, 1, 0.5], LIT, 'glow')
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const a = k * 0.42 + 0.1, z = ez - 9.5 - i * 0.2, x = ex + 9 + i * 1.7; b.part('tube', [x, Math.sin(a) * 3 - 0.75 + 0.5, z + s * Math.cos(a) * 1.9], [0.2 - k * 0.03, 1.55, 0.2 - k * 0.03], BONE, 'plain', { tip: s * (a - 0.15) }) }
}

/** Every place there is, on one post by the road in. */
function signpost(b: Builder) {
  const [x, , z] = POST.at, list = postBoards(), high = POST.foot + list.length * POST.step + 0.2
  b.part('box', [x, 0, z], [0.2, high, 0.2], TIMBER, 'plank'); b.solid([x, 0, z], [0.5, high, 0.4]); b.lantern([x, high + 0.21, z], 14, 0)
  list.forEach(({ at, text }) => { b.part('box', [at[0], at[1] - POST.tall / 2, z - 0.115], [POST.wide, POST.tall, 0.04], '#8a6a4c', 'plank'); b.sign([at[0], at[1], at[2] - 0.012], S, POST.wide - 0.04, POST.tall - 0.03, text, 'arrow') })
}
/** The far country: where nobody can go, and everybody looks. */
function country(b: Builder) {
  const list: [number, number, number, number, string][] = [[-46, 120, 46, 34, '#8e4a38'], [58, 128, 34, 48, '#94503a'], [98, 104, 40, 26, '#7e4234'], [-104, 74, 44, 30, '#87483a'], [-118, 6, 36, 40, '#7a4436'], [-92, -78, 42, 22, '#8a4c3a'], [-24, -118, 54, 20, '#7c4638'], [52, -112, 38, 30, '#8a4a38'], [122, -58, 44, 36, '#7e4436'], [136, 26, 40, 44, '#884838'], [18, 158, 26, 60, '#8a4836']]
  for (const [x, z, w, h, color] of list) b.part('rock', [x, -2, z], [w, h, w * 0.8], color, 'rock', { yaw: x })
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + b.rnd(-0.1, 0.1), r = b.rnd(74, 92); b.part('rock', [14 + Math.sin(a) * r, -0.6, Math.cos(a) * r * 0.86], [b.rnd(3, 9), b.rnd(2, 5.6), b.rnd(3, 8)], b.pick([ROCK, '#7a4436', '#94563f']), 'rock', { yaw: b.rnd(0, 6) }) }
  // The mission on its hill, with one light on.
  const [mx, my, mz] = [-78, 6.6, -58]
  b.part('rock', [mx, -3, mz], [38, 10.6, 30], '#75453a', 'rock'); b.part('box', [mx, my, mz], [6, 4, 11], '#c9b79a', 'adobe', { yaw: 0.8 }); b.part('wedge', [mx, my + 4, mz], [6.6, 2.4, 11.4], '#5a4a48', 'shingle', { yaw: 0.8 }); b.part('box', [mx + 4, my, mz + 4], [2.6, 8, 2.6], '#c9b79a', 'adobe', { yaw: 0.8 }); b.part('tube', [mx + 4, my + 8, mz + 4], [3.4, 4, 3.4], '#5a4a48', 'shingle', { top: 0.02 }); b.part('box', [mx + 5, my + 5, mz + 5], [0.8, 1.2, 0.8], LIT, 'glow', { yaw: 0.8 })
}

/** Everything of the town. */
export function wastePlan(): WastePlan {
  const b = new Builder()
  arrival(b); desert(b); street(b); stages(b); range(b); gulch(b); country(b)
  // The edge of what can be walked: a wall nobody sees, a stride before the dunes begin.
  const { min: [x0, z0], max: [x1, z1] } = BOUNDS
  for (const x of [x0 - 0.5, x1 + 0.5]) b.solid([x, 0, (z0 + z1) / 2], [1, 4, z1 - z0 + 2]); for (const z of [z0 - 0.5, z1 + 0.5]) b.solid([(x0 + x1) / 2, 0, z], [x1 - x0 + 2, 4, 1])
  return b.plan
}

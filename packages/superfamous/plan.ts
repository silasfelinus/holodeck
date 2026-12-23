// The Superfamous city (t-053, owner direction 2026-12-22): where everything
// stands. Pure data in city metres: x east, z north, y up, the middle of the
// scramble crossing at the origin. The headset client builds it from these
// parts, tools/superfamous-city/ models it in Blender from the same parts, and
// flight, fireballs and the hidden orbs all use the same solids, so what is seen
// and what is bumped into never disagree.
import { BLADES, SHOPS } from './brands.ts'
import type { Trade } from './brands.ts'

export type Vec3 = [number, number, number]
/** What a surface is made of; the city's one shader draws the windows from it. */
export type Look = 'plain' | 'flats' | 'glass' | 'deco' | 'glow' | 'brick' | 'shutter'
export const LOOKS: readonly Look[] = ['plain', 'flats', 'glass', 'deco', 'glow', 'brick', 'shutter']
export type Shape = 'box' | 'tube' | 'cone' | 'ball' | 'wedge' | 'ring'
/**
 * One piece. `at` is the middle of its underside and `size` its width, height and
 * depth. A tube and a cone take `top`, the width of the upper end as a share of
 * the lower; a wedge is a ridge along its depth; a ring lies flat, `size` being
 * its width, its thickness and unused.
 */
export type Part = {
  shape: Shape; at: Vec3; size: Vec3; color: string; look: Look
  /** Radians: about y first, then about the piece's own x (tip) and z (roll), all round its middle. */
  yaw?: number; tip?: number; roll?: number
  top?: number; seed?: number
}
/** A box nothing passes through. */
export type Solid = { min: Vec3; max: Vec3 }
/** A lit rectangle: `at` is its middle, `yaw` the way it faces (0 is north, a quarter turn east). */
export type Panel = { at: Vec3; yaw: number; width: number; height: number }
export type ShopSign = Panel & { shop: number }
export type Blade = Panel & { blade: number }
export type Front = Panel & { trade: Trade; art: number }
export type Screen = Panel & { id: number; giant: boolean }
export type Ticker = Panel & { offset: number }
export type Lamp = { at: Vec3; color: string; power: number }
export type CityPlan = {
  parts: Part[]; solids: Solid[]; sculpts: Sculpt[]
  signs: ShopSign[]; blades: Blade[]; fronts: Front[]; screens: Screen[]; tickers: Ticker[]; lamps: Lamp[]
  orbs: Vec3[]
  shrines: Shrine[]; gates: Gate[]
  /** The jetpack's course, ring after ring. */
  rings: Vec3[]
  /** Where the critics sit, and the orb they keep people from. */
  critics: Vec3[]
}
/** Three spells and one way of flying. The last is hidden; the rest are everyone's from the start. */
export type Power = 'fire' | 'stone' | 'ice' | 'soar'
/** Where a hidden power waits: `at` is the middle of what floats there. */
export type Shrine = { power: Power; at: Vec3 }
/** Something in the way until the right power removes it: paper burns, flames are frozen out. `at` is the middle of its foot. */
export type Gate = { id: string; kind: 'paper' | 'flames'; at: Vec3; size: Vec3; solid: Solid }

/** Something the Blender set models properly; without the set, its run of plain parts stands in. */
export type Sculpt = { kind: 'cat-head' | 'lucky-cat' | 'doughnut' | 'statue' | 'yarn' | 'tree' | 'chair' | 'table' | 'parasol'; at: Vec3; yaw: number; size: number; color: string; parts: [number, number] }

/** The city stands in its own part of the Holodeck, far to the east of the hub. */
export const CITY = { half: 109, ceiling: 118, edge: 150, avenue: 20, street: 10 }
/** The blocks' near and far edges, from the middle out. */
export const BLOCKS: readonly [number, number][] = [[-106, -82], [-72, -46], [-36, -10], [10, 36], [46, 72], [82, 106]]
/** The cafe terrace, on the corner across from the big screens. */
export const CAFE = {
  arrival: [15, 0, -18.5] as Vec3,
  look: [-12, 11, 14] as Vec3,
  /** The table the board game is played on: the middle of its top. */
  table: [17.6, 0.76, -14.2] as Vec3, tableSize: 1.5,
  /** Which way the game's top edge points: away from the chair nearest whoever arrives. */
  tableYaw: Math.PI * 0.32,
  board: { at: [13.1, 1.55, -14.4] as Vec3, yaw: Math.PI * 0.86, width: 1.5, height: 1.05 } as Panel,
  /** The way back to the hub, behind whoever arrives. */
  arch: { at: [19.6, 1.45, -22.6] as Vec3, yaw: -0.8, width: 2.2, height: 2.9 } as Panel,
}
/** The middle of the hillside letters, and where the monorail runs. */
export const HILL_SIGN = { at: [0, 30, 158] as Vec3, letters: 'SUPERFAMOUS', height: 13, pitch: 10.4 }
export const RAIL = { half: 41, height: 9.4, corner: 9, cars: 4 }
/** The airship's circle over the city. */
export const AIRSHIP = { radius: 60, height: 84, seconds: 190, length: 26, width: 9 }

/** The same city for everyone: a small random number maker with a fixed start. */
export function dice(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const NORTH = 0, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2
type Face = typeof NORTH | typeof EAST | typeof SOUTH | typeof WEST
const out = (yaw: number): [number, number] => [Math.round(Math.sin(yaw)), Math.round(Math.cos(yaw))]

const PAINT: Record<Trade, readonly string[]> = {
  cat: ['#ff9fb0', '#ffb47a', '#ffd9a0', '#f58fc4', '#c9a2ff', '#8fd8d2'],
  hero: ['#5c8dff', '#ff5a52', '#ffd05a', '#6fc3ff', '#f4efe2', '#4b6ad8'],
  villain: ['#7a4bd0', '#4a2a86', '#3f8f5a', '#5a3aa8', '#343056', '#9a3f8a'],
  fame: ['#ffd77a', '#ff6fae', '#5fd8dc', '#f6e7cf', '#ff9a5a', '#a77bff'],
}
const TRIM: Record<Trade, string> = { cat: '#ff5fa2', hero: '#ffd23f', villain: '#7dff6a', fame: '#5fe0e6' }
const GOLD = '#e8b858', STONE = '#efe2cc', DARK = '#2a2140', STEEL = '#8d8aa8'

export class Builder {
  readonly plan: CityPlan = { parts: [], solids: [], sculpts: [], signs: [], blades: [], fronts: [], screens: [], tickers: [], lamps: [], orbs: [], shrines: [], gates: [], critics: [], rings: [] }
  private readonly random = dice(20261222)
  private nextShop: Record<Trade, number> = { cat: 0, hero: 0, villain: 0, fame: 0 }
  private readonly shops = Object.fromEntries((['cat', 'hero', 'villain', 'fame'] as const).map(t => [t, SHOPS.map((s, i) => [s, i] as const).filter(([s]) => s.trade === t).map(([, i]) => i)])) as Record<Trade, number[]>

  rnd(low = 0, high = 1) { return low + (high - low) * this.random() }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]! }
  part(shape: Shape, at: Vec3, size: Vec3, color: string, look: Look = 'plain', more: Partial<Part> = {}) {
    this.plan.parts.push({ shape, at, size, color, look, seed: Math.floor(this.random() * 997), ...more })
    // A building's own rim is part of its roof: feet stand on it, not in it.
    if (shape === 'box' && Math.min(size[0], size[2]) > 6 && size[1] < 1.3 && at[1] > 3 && !more.tip && !more.roll) this.solid(at, size)
  }
  /** The parts made in here are one thing, which the Blender set has a better one of. */
  sculpt(kind: Sculpt['kind'], at: Vec3, yaw: number, size: number, color: string, make: () => void) {
    const from = this.plan.parts.length
    make()
    this.plan.sculpts.push({ kind, at, yaw, size, color, parts: [from, this.plan.parts.length] })
  }
  solid(at: Vec3, size: Vec3) {
    this.plan.solids.push({ min: [at[0] - size[0] / 2, at[1], at[2] - size[2] / 2], max: [at[0] + size[0] / 2, at[1] + size[1], at[2] + size[2] / 2] })
  }
  /** A box that is both seen and bumped into. */
  wall(at: Vec3, size: Vec3, color: string, look: Look = 'plain') { this.part('box', at, size, color, look); this.solid(at, size) }
  gate(id: string, kind: Gate['kind'], at: Vec3, size: Vec3) {
    const solid: Solid = { min: [at[0] - size[0] / 2, at[1], at[2] - size[2] / 2], max: [at[0] + size[0] / 2, at[1] + size[1], at[2] + size[2] / 2] }
    this.plan.gates.push({ id, kind, at, size, solid })
    if (kind === 'flames') this.lamp([at[0], at[1] + size[1] / 2, at[2]], '#ff7a2b', 30)
  }
  shrine(power: Power, at: Vec3, color: string) {
    this.plan.shrines.push({ power, at }); this.lamp([at[0], at[1] + 0.4, at[2]], color, 16)
    this.part('tube', [at[0], at[1] - 1.35, at[2]], [1.7, 0.16, 1.7], '#efe2cc'); this.part('tube', [at[0], at[1] - 1.19, at[2]], [1.3, 0.1, 1.3], color, 'glow')
  }
  lamp(at: Vec3, color: string, power: number) { this.plan.lamps.push({ at, color, power }) }

  shop(trade: Trade) { const list = this.shops[trade]; return list[this.nextShop[trade]++ % list.length]! }

  /** A shop front along one face of a box: window, sign and awning. */
  front(x: number, z: number, half: number, yaw: Face, width: number, trade: Trade) {
    const [ox, oz] = out(yaw), px = x + ox * half, pz = z + oz * half
    const w = Math.min(width - 0.8, 8.4)
    this.plan.fronts.push({ at: [px + ox * 0.06, 1.75, pz + oz * 0.06], yaw, width: w, height: 3.3, trade, art: Math.floor(this.random() * 8) })
    const long = Math.min(width - 0.6, 7.6)
    this.plan.signs.push({ at: [px + ox * 0.34, 4.75, pz + oz * 0.34], yaw, width: long, height: long / 4, shop: this.shop(trade) })
    this.part('box', [px + ox * 0.16, 4.7 - long / 8, pz + oz * 0.16], ox ? [0.3, long / 4 + 0.1, long + 0.1] : [long + 0.1, long / 4 + 0.1, 0.3], DARK)
    this.part('wedge', [px + ox * 0.55, 3.42, pz + oz * 0.55], [1.3, 0.34, w + 0.3], this.pick([TRIM[trade], ...PAINT[trade]]), 'plain', { yaw: yaw + EAST })
    this.lamp([px + ox * 1.1, 4.6, pz + oz * 1.1], TRIM[trade], long)
  }
  blade(x: number, z: number, half: number, yaw: Face, side: number, y: number, trade: Trade, height = 6) {
    // Hangs out over the pavement, square to the wall, read from both sides.
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox]
    const at: Vec3 = [x + ox * (half + 0.95) + tx * side, y + height / 2, z + oz * (half + 0.95) + tz * side]
    const options = BLADES.map((b, i) => [b, i] as const).filter(([b]) => b.trade === trade)
    const blade = this.pick(options)[1]
    for (const turn of [EAST, WEST]) {
      const [nx, nz] = out(yaw + turn)
      this.plan.blades.push({ at: [at[0] + nx * 0.17, at[1], at[2] + nz * 0.17], yaw: yaw + turn, width: height / 4, height, blade })
    }
    this.part('box', [at[0], y - 0.1, at[2]], ox ? [height / 4 + 0.16, height + 0.2, 0.3] : [0.3, height + 0.2, height / 4 + 0.16], DARK)
  }
  screen(at: Vec3, yaw: number, width: number, giant = false) {
    const height = width * 9 / 16
    this.plan.screens.push({ at, yaw, width, height, id: this.plan.screens.length, giant })
  }
  /** A screen on a face of a box, with its frame. */
  mounted(x: number, z: number, half: number, yaw: Face, y: number, width: number, shift = 0, giant = false) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox], height = width * 9 / 16
    const px = x + ox * half + tx * shift, pz = z + oz * half + tz * shift
    this.part('box', [px + ox * 0.2, y - 0.25, pz + oz * 0.2], ox ? [0.4, height + 0.5, width + 0.5] : [width + 0.5, height + 0.5, 0.4], '#33265c')
    this.screen([px + ox * 0.55, y + height / 2, pz + oz * 0.55], yaw, width, giant)
  }
  ticker(at: Vec3, yaw: number, width: number, height = 1.2) { this.plan.tickers.push({ at, yaw, width, height, offset: this.plan.tickers.length * 0.17 }) }

  /** Two pointed ears on a roof: the cat quarter's way of ending a building. */
  ears(x: number, y: number, z: number, wide: number, color: string, yaw = 0) {
    const s = wide * 0.3
    for (const side of [-1, 1]) {
      const px = x + Math.cos(yaw) * side * wide * 0.31, pz = z - Math.sin(yaw) * side * wide * 0.31
      this.part('cone', [px, y, pz], [s, s * 1.15, s * 0.7], color, 'plain', { top: 0, yaw })
      this.part('cone', [px + Math.sin(yaw) * s * 0.2, y + 0.05, pz + Math.cos(yaw) * s * 0.2], [s * 0.6, s * 0.75, s * 0.4], '#ff9fb8', 'plain', { top: 0, yaw })
    }
  }
  /** A board on legs, on a roof, with a screen on each side. */
  hoarding(x: number, y: number, z: number, yaw: Face, width: number) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox], height = width * 9 / 16
    for (const s of [-0.36, 0.36]) this.part('box', [x + tx * s * width, y, z + tz * s * width], [0.35, 2.4, 0.35], STEEL)
    const size: Vec3 = ox ? [0.5, height + 0.5, width + 0.5] : [width + 0.5, height + 0.5, 0.5]
    this.wall([x, y + 2.2, z], size, '#43347a', 'shutter')
    for (const turn of [0, SOUTH]) { const [nx, nz] = out(yaw + turn); this.screen([x + nx * 0.36, y + 2.45 + height / 2, z + nz * 0.36], yaw + turn, width) }
  }
  roofThings(x: number, y: number, z: number, w: number, d: number, trade: Trade) {
    const roll = this.random()
    if (trade === 'cat' && roll < 0.55) return this.ears(x, y, z, Math.min(w, 11), this.pick(PAINT.cat), this.pick([0, EAST]))
    if (roll < 0.3) {
      // A water tower, with room to stand underneath.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.part('box', [x + sx * 1.1, y, z + sz * 1.1], [0.22, 2.4, 0.22], STEEL)
      this.part('tube', [x, y + 2.4, z], [3.4, 2.7, 3.4], this.pick(['#c77b4a', '#b98cff', '#5fd8dc']), 'brick')
      this.part('cone', [x, y + 5.1, z], [3.8, 1.4, 3.8], this.pick(PAINT[trade]), 'plain', { top: 0 })
      this.solid([x, y + 2.4, z], [3.1, 3.6, 3.1])
    } else if (roll < 0.55) {
      for (let i = 0; i < 3; i++) this.wall([x + this.rnd(-w / 3, w / 3), y, z + this.rnd(-d / 3, d / 3)], [this.rnd(1.2, 2.4), this.rnd(0.8, 1.8), this.rnd(1.2, 2.4)], STEEL, 'shutter')
    } else if (roll < 0.8) {
      this.part('box', [x, y, z], [w * 0.7, 0.35, d * 0.7], '#5aa86a')
      for (let i = 0; i < 3; i++) this.tree(x + this.rnd(-w / 4, w / 4), y + 0.3, z + this.rnd(-d / 4, d / 4), this.rnd(0.7, 1.1))
    } else {
      this.part('tube', [x, y, z], [0.3, 7, 0.3], STEEL, 'plain', { top: 0.3 })
      this.part('ball', [x, y + 6.8, z], [0.7, 0.7, 0.7], TRIM[trade], 'glow')
    }
  }
  tree(x: number, y: number, z: number, size = 1) {
    const color = this.pick(['#f58fc4', '#ff9fb0', '#7fd08a', '#ffb7d4'])
    this.sculpt('tree', [x, y, z], x * 1.7 + z, size, color, () => {
      this.part('tube', [x, y, z], [0.3 * size, 1.9 * size, 0.3 * size], '#7a5138')
      this.part('ball', [x, y + 1.3 * size, z], [2.5 * size, 2.3 * size, 2.5 * size], color)
    })
  }

  /** An ordinary building on its lot: shops below, home or office above, something on the roof. */
  building(x: number, z: number, w: number, d: number, height: number, trade: Trade, faces: readonly Face[]) {
    const color = this.pick(PAINT[trade]), style = this.random()
    const look: Look = height > 26 ? (style < 0.45 ? 'glass' : 'deco') : style < 0.5 ? 'flats' : style < 0.75 ? 'deco' : 'brick'
    const base = 6.4
    this.wall([x, 0, z], [w, base, d], this.pick([STONE, color, DARK]), 'plain')
    this.part('box', [x, base, z], [w + 0.5, 0.45, d + 0.5], TRIM[trade], this.random() < 0.6 ? 'glow' : 'plain')
    let y = base + 0.45, tw = w - 0.4, td = d - 0.4, left = height - base
    const steps = height > 34 ? 3 : height > 22 ? 2 : 1
    for (let i = 0; i < steps; i++) {
      const h = i === steps - 1 ? left : left * this.rnd(0.45, 0.62)
      this.wall([x, y, z], [tw, h, td], color, look)
      y += h; left -= h
      this.part('box', [x, y, z], [tw + 0.45, 0.5, td + 0.45], look === 'deco' ? GOLD : this.pick([STONE, TRIM[trade], color]))
      y += 0.5
      if (i < steps - 1) { tw *= 0.74; td *= 0.74 }
    }
    this.roofThings(x, y, z, tw, td, trade)
    for (const yaw of faces) {
      const along = yaw === NORTH || yaw === SOUTH, wide = along ? w : d, half = (along ? d : w) / 2
      if (wide >= 15) for (const s of [-1, 1]) this.front(x + (along ? s * wide / 4 : 0), z + (along ? 0 : s * wide / 4), half, yaw, wide / 2, trade)
      else this.front(x, z, half, yaw, wide, trade)
      const upper = half - 0.2
      if (height > 15 && this.random() < 0.6) this.mounted(x, z, upper, yaw, 8.4 + this.rnd(0, Math.max(0, height * 0.35 - 6)), Math.min(wide - 2, 12))
      else if (this.random() < 0.8) this.blade(x, z, upper, yaw, (this.random() < 0.5 ? -1 : 1) * (wide / 2 - 0.9), 7.6, trade, Math.min(8, Math.max(4, height - 9)))
    }
    return y
  }

  /** A block cut into lots, with alleys between them wide enough to fly down. */
  block(col: number, row: number, trade: Trade, tall: number) {
    const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, inset = 2.2, alley = 2.6
    const ax = x0 + inset, bx = x1 - inset, az = z0 + inset, bz = z1 - inset
    const far = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2)
    const height = () => Math.max(9, tall * this.rnd(0.55, 1.15) * (1.25 - far / 170))
    const cut = this.random()
    if (cut < 0.18 && tall > 24) { this.building((ax + bx) / 2, (az + bz) / 2, bx - ax, bz - az, height() * 1.35, trade, [NORTH, EAST, SOUTH, WEST]); return }
    const mx = ax + (bx - ax) * this.rnd(0.42, 0.58), mz = az + (bz - az) * this.rnd(0.42, 0.58)
    for (const [lx0, lx1, ew] of [[ax, mx - alley / 2, WEST], [mx + alley / 2, bx, EAST]] as const) for (const [lz0, lz1, ns] of [[az, mz - alley / 2, SOUTH], [mz + alley / 2, bz, NORTH]] as const) {
      this.building((lx0 + lx1) / 2, (lz0 + lz1) / 2, lx1 - lx0, lz1 - lz0, height(), trade, [ew, ns])
    }
    // Something to hide behind, down the alley.
    this.wall([mx - 0.2, 0, mz + this.rnd(-6, 6)], [1.3, 1.25, 0.9], this.pick(['#3f8f5a', '#5c8dff', '#ff9a5a']), 'shutter')
  }
}

/** Cat's-head tower: the tallest thing in the city, whiskers and all. */
function nineLivesTower(b: Builder) {
  const x = -23, z = 23, w = 22
  b.wall([x, 0, z], [w, 7, w], STONE)
  b.part('box', [x, 7, z], [w + 0.8, 0.6, w + 0.8], '#ff5fa2', 'glow')
  b.wall([x, 7.6, z], [w - 0.6, 27, w - 0.6], '#ffd9a0', 'deco')
  b.part('box', [x, 34.6, z], [w + 0.4, 0.8, w + 0.4], GOLD)
  b.wall([x, 35.4, z], [16, 20, 16], '#ffb47a', 'deco')
  b.part('box', [x, 55.4, z], [17, 0.8, 17], GOLD)
  // The head looks south-east, over the crossing to the cafe.
  const yaw = Math.PI * 0.75, y = 56.2, fur = '#ff9f5a', [fx, fz] = [Math.sin(yaw), Math.cos(yaw)], [rx, rz] = [Math.cos(yaw), -Math.sin(yaw)]
  b.solid([x, y + 1, z], [12.5, 11.5, 12.5])
  b.lamp([x + fx * 17, y + 3, z + fz * 17], '#ffe0b0', 260)
  b.sculpt('cat-head', [x, y, z], yaw, 1, fur, () => {
  b.part('ball', [x, y, z], [17, 14, 15], fur, 'plain', { yaw })
  for (const s of [-1, 1]) {
    b.part('cone', [x + rx * s * 5, y + 11.2, z + rz * s * 5], [5.4, 6.4, 3.6], fur, 'plain', { top: 0, yaw, roll: -s * 0.24 })
    b.part('cone', [x + rx * s * 5 + fx * 0.9, y + 11.4, z + rz * s * 5 + fz * 0.9], [3.3, 4.6, 2.2], '#ff9fb8', 'plain', { top: 0, yaw, roll: -s * 0.24 })
    b.part('ball', [x + rx * s * 3.4 + fx * 6.5, y + 5.9, z + rz * s * 3.4 + fz * 6.5], [4.6, 4.4, 2.6], '#8dffb0', 'glow', { yaw })
    b.part('ball', [x + rx * s * 3.4 + fx * 7.6, y + 6.4, z + rz * s * 3.4 + fz * 7.6], [1, 3.5, 0.9], '#1a1030', 'plain', { yaw })
    for (const k of [-0.16, 0.06, 0.28]) b.part('tube', [x + rx * s * 8 + fx * 5.6, y + 1.5 + k * 6, z + rz * s * 8 + fz * 5.6], [0.16, 6.5, 0.16], '#ffffff', 'glow', { yaw, roll: s * (Math.PI / 2 - k) })
  }
  b.part('ball', [x + fx * 7.4, y + 4.6, z + fz * 7.4], [1.7, 1.2, 1.1], '#ff5f8a', 'plain', { yaw })
  // The mask every cat here wears.
  b.part('ball', [x + fx * 1.2, y + 5.3, z + fz * 1.2], [16.2, 5.6, 13.6], '#5a2ad0', 'plain', { yaw })
  })
  b.mounted(x, z, w / 2 - 0.3, SOUTH, 10, 20, 0, true)
  b.mounted(x, z, w / 2 - 0.3, EAST, 10, 20, 0, true)
  b.mounted(x, z, w / 2 - 0.3, SOUTH, 23, 18, 0)
  b.mounted(x, z, w / 2 - 0.3, EAST, 23, 18, 0)
  b.mounted(x, z, 8, NORTH, 40, 14); b.mounted(x, z, 8, WEST, 40, 14)
  for (const yaw of [SOUTH, EAST] as const) { const [ox, oz] = out(yaw); b.ticker([x + ox * (w / 2 + 0.5), 8.6, z + oz * (w / 2 + 0.5)], yaw, w) }
  for (const s of [-1, 1]) for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) { const [ox, oz] = out(yaw); b.front(x + Math.abs(oz) * s * 5.5, z + Math.abs(ox) * s * 5.5, w / 2, yaw, 11, 'cat') }
}

/** Heroplex: a round-cornered department store wrapped in screens. */
function heroplex(b: Builder) {
  const x = 23, z = 23
  b.wall([x, 0, z], [22, 7, 22], '#4b6ad8')
  b.part('box', [x, 7, z], [22.8, 0.6, 22.8], '#ffd23f', 'glow')
  b.wall([x, 7.6, z], [21.4, 20, 21.4], '#5c8dff', 'glass')
  b.part('box', [x, 27.6, z], [22, 0.7, 22], '#ffd23f')
  b.part('tube', [x, 28.3, z], [15, 13, 15], '#ff5a52', 'deco'); b.solid([x, 28.3, z], [12.5, 13, 12.5])
  b.part('tube', [x, 41.3, z], [16, 0.8, 16], '#ffd23f', 'glow')
  // A cape on the roof, in a wind of its own.
  for (let i = 0; i < 5; i++) b.part('box', [x - 4 + i * 2, 42.1, z + 1 + Math.sin(i * 1.4) * 0.7], [2.1, 9 - Math.abs(i - 2) * 1.2, 0.25], i % 2 ? '#e8303f' : '#ff4a55', 'plain', { yaw: Math.sin(i * 1.4) * 0.35, tip: 0.22 })
  b.part('ball', [x, 49.5, z - 0.4], [2.6, 2.6, 2.6], '#ffd23f', 'glow')
  b.mounted(x, z, 10.7, WEST, 9.4, 19.5, 0, true)
  b.mounted(x, z, 10.7, SOUTH, 9.4, 19.5, 0, true)
  b.mounted(x, z, 10.7, NORTH, 10, 16); b.mounted(x, z, 10.7, EAST, 10, 16)
  for (const yaw of [SOUTH, WEST] as const) { const [ox, oz] = out(yaw); b.ticker([x + ox * 11.4, 22.3, z + oz * 11.4], yaw, 21) }
  for (const s of [-1, 1]) for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) { const [ox, oz] = out(yaw); b.front(x + Math.abs(oz) * s * 5.5, z + Math.abs(ox) * s * 5.5, 11, yaw, 11, 'hero') }
}

/** The Daily Yarn: the city's newspaper, under a ball of wool the size of a house. */
function dailyYarn(b: Builder) {
  const x = -23, z = -23
  b.wall([x, 0, z], [22, 7, 22], STONE)
  b.part('box', [x, 7, z], [22.6, 0.6, 22.6], GOLD)
  b.wall([x, 7.6, z], [20, 22, 20], '#f6e7cf', 'deco')
  b.part('box', [x, 29.6, z], [21, 0.8, 21], GOLD)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.part('box', [x + sx * 3.4, 30.4, z + sz * 3.4], [0.7, 4.4, 0.7], GOLD)
  // Hollow underneath: there is a roof under the ball, and space between them.
  b.solid([x, 35.4, z], [9.4, 10, 9.4])
  b.sculpt('yarn', [x, 40.5, z], 0, 6.5, '#ff4f8a', () => {
  b.part('ball', [x, 34, z], [13, 13, 13], '#ff4f8a')
  for (const [yaw, tip] of [[0, 0.3], [0.9, 1.2], [1.7, 0.8], [2.4, 1.5], [0.4, 2.2], [2.9, 0.5]] as const) b.part('ring', [x, 40.3, z], [13.3, 0.5, 0], '#ff86b0', 'plain', { yaw, tip })
  })
  for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) {
    const [ox, oz] = out(yaw)
    b.ticker([x + ox * 10.6, 31.1, z + oz * 10.6], yaw, 21, 1.6)
    for (const s of [-1, 1]) b.front(x + Math.abs(oz) * s * 5.5, z + Math.abs(ox) * s * 5.5, 11, yaw, 11, s > 0 ? 'fame' : 'cat')
  }
  b.mounted(x, z, 10, NORTH, 10, 17, 0, true); b.mounted(x, z, 10, EAST, 10, 17, 0, true)
}

/** The corner cafe: tables in the open air, a striped awning, and its cat. */
function cafe(b: Builder) {
  const x = 27.5, z = -27.5
  b.wall([x, 0, z], [13, 5.4, 13], '#ffd9a0')
  b.part('box', [x, 5.4, z], [13.6, 0.5, 13.6], '#ff5fa2')
  b.wall([x + 1, 5.9, z - 1], [9, 5, 9], '#ff9fb0', 'flats')
  b.part('box', [x + 1, 10.9, z - 1], [9.5, 0.4, 9.5], GOLD)
  b.ears(x + 1, 11.3, z - 1, 9, '#ff9fb0', -Math.PI / 4)
  for (let i = 0; i < 9; i++) {
    b.part('box', [x - 6 + i * 1.5, 3.3, z + 7.6], [1.5, 0.12, 2.5], i % 2 ? '#ffffff' : '#ff5fa2', 'plain', { tip: 0.24 })
    b.part('box', [x - 7.6, 3.3, z - 6 + i * 1.5], [1.5, 0.12, 2.5], i % 2 ? '#ffffff' : '#ff5fa2', 'plain', { yaw: WEST, tip: 0.24 })
  }
  for (const yaw of [NORTH, WEST] as const) {
    const [ox, oz] = out(yaw)
    b.plan.fronts.push({ at: [x + ox * 6.56, 1.65, z + oz * 6.56], yaw, width: 9, height: 3, trade: 'cat', art: 7 })
    b.lamp([x + ox * 8, 3.6, z + oz * 8], '#ffd0a0', 14)
  }
  b.hoarding(x + 1, 11.3, z - 4.4, NORTH, 8)
  // The board game's table, a proper one with four seats, then the cafe's others.
  const table = (tx: number, tz: number, wide: number, top: string) => {
    b.sculpt('table', [tx, 0, tz], 0, wide, top, () => {
      b.part('tube', [tx, 0, tz], [0.75, 0.05, 0.75], '#3a2c48')
      b.part('tube', [tx, 0.04, tz], [0.11, 0.66, 0.11], '#3a2c48')
      b.part('tube', [tx, 0.7, tz], [wide, 0.06, wide], top)
    })
    b.solid([tx, 0, tz], [wide * 0.8, 0.74, wide * 0.8])
  }
  const chair = (cx: number, cz: number, yaw: number, color: string) => b.sculpt('chair', [cx, 0, cz], yaw, 1, color, () => {
    b.part('box', [cx, 0.43, cz], [0.44, 0.05, 0.44], color, 'plain', { yaw })
    b.part('box', [cx - Math.sin(yaw) * 0.21, 0.48, cz - Math.cos(yaw) * 0.21], [0.44, 0.5, 0.04], color, 'plain', { yaw })
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.part('box', [cx + Math.cos(yaw) * s * 0.19 + Math.sin(yaw) * t * 0.19, 0, cz - Math.sin(yaw) * s * 0.19 + Math.cos(yaw) * t * 0.19], [0.04, 0.44, 0.04], '#3a2c48', 'plain', { yaw })
  })
  const [gx, , gz] = CAFE.table
  table(gx, gz, CAFE.tableSize, '#5a2a86')
  for (let i = 0; i < 3; i++) { const a = Math.PI * (0.32 + i * 0.5); chair(gx + Math.sin(a) * 1.25, gz + Math.cos(a) * 1.25, a + Math.PI, ['#ff5fa2', '#ffd23f', '#5fe0e6'][i]!) }
  for (const [tx, tz, turn] of [[24, -15.5, 0.3], [30, -14, 1.1], [13.4, -25, 0.7], [14.6, -31, 2]] as const) {
    table(tx, tz, 0.9, STONE)
    for (const s of [0, 1]) chair(tx + Math.sin(turn + s * Math.PI) * 0.85, tz + Math.cos(turn + s * Math.PI) * 0.85, turn + (1 - s) * Math.PI, b.pick(['#ff9fb0', '#5fe0e6', '#ffd23f']))
    // A parasol over each of the small tables.
    const shade = b.pick(['#ff5fa2', '#5c8dff', '#7d5fff'])
    b.sculpt('parasol', [tx, 0.7, tz], turn, 3, shade, () => {
      b.part('tube', [tx, 0.7, tz], [0.07, 1.9, 0.07], '#ffffff')
      b.part('cone', [tx, 2.35, tz], [3, 0.7, 3], shade, 'plain', { top: 0.03 })
    })
    b.lamp([tx, 2.2, tz], '#ffd9a0', 2)
  }
  for (const [px, pz] of [[11.6, -11.6], [33.6, -11.6], [11.6, -34.4]] as const) { b.part('tube', [px, 0, pz], [1.5, 0.7, 1.5], '#ff9a5a', 'plain', { top: 1.15 }); if (px === 11.6 && pz === -11.6) b.part('ball', [px, 0.45, pz], [1.5, 0.75, 1.5], '#ff86b8'); else b.tree(px, 0.6, pz, 1.1); b.solid([px, 0, pz], [1.1, 0.9, 1.1]) }
}

/** The Hole in One: a doughnut on a roof that is asking to be flown through. */
function doughnut(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [18, 8, 18], '#f6e7cf')
  b.part('box', [x, 8, z], [18.8, 0.7, 18.8], '#ff5fa2', 'glow')
  b.wall([x, 8.7, z], [3, 2.2, 3], '#c77b4a')
  const y = 16.4
  b.sculpt('doughnut', [x, y, z], 0, 5.7, '#ff7ab8', () => {
  b.part('ring', [x, y, z], [11.4, 4, 0], '#d9924e', 'plain', { tip: Math.PI / 2 })
  for (const s of [-1, 1]) b.part('ring', [x, y, z + s * 0.32], [11.3, 3.8, 0], '#ff7ab8', 'plain', { tip: Math.PI / 2 })
  for (let i = 0; i < 26; i++) { const a = i * 2.399, r = 5.7 + Math.sin(i * 5.1) * 1.1; b.part('box', [x + Math.cos(a) * r, y + Math.sin(a) * r, z + 2.15], [0.24, 0.8, 0.24], b.pick(['#ffd23f', '#5fe0e6', '#ffffff', '#7dff6a']), 'glow', { roll: i }) }
  })
  // The ring is solid all the way round, and its middle is not.
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.solid([x + Math.cos(a) * 5.7, y - 1.5 + Math.sin(a) * 5.7, z], [3, 3, 3.2]) }
  for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) { const [ox, oz] = out(yaw); for (const s of [-1, 1]) b.front(x + Math.abs(oz) * s * 4.5, z + Math.abs(ox) * s * 4.5, 9, yaw, 9, 'fame') }
}

/** Doom Tower: a lair with a volcano for a hat. */
function doomTower(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [21, 7, 21], '#343056')
  b.part('box', [x, 7, z], [21.8, 0.6, 21.8], '#7dff6a', 'glow')
  b.wall([x, 7.6, z], [19, 26, 19], '#4a2a86', 'deco')
  b.part('box', [x, 33.6, z], [20.4, 0.9, 20.4], '#7dff6a')
  // The crater is hollow: four walls round a floor of lava.
  b.part('tube', [x, 34.5, z], [19, 11, 19], '#2b2338', 'plain', { top: 0.62 })
  b.part('tube', [x, 45.45, z], [10.6, 0.12, 10.6], '#ff7a2b', 'glow')
  for (const [sx, sz, wx, wz] of [[-1, 0, 3, 15], [1, 0, 3, 15], [0, -1, 15, 3], [0, 1, 15, 3]] as const) {
    b.part('box', [x + sx * 5.6, 45, z + sz * 5.6], [wx * 0.62, 2.6, wz * 0.62], '#2b2338')
    b.solid([x + sx * 6.4, 34.5, z + sz * 6.4], [wx, 13, wz])
  }
  b.solid([x, 34.5, z], [12, 11, 12])
  b.gate('crater', 'flames', [x, 47.6, z], [9.8, 1.8, 9.8])
  b.lamp([x, 48, z], '#ff7a2b', 60)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.part('cone', [x + sx * 8.6, 34.5, z + sz * 8.6], [2, 7, 2], '#7a4bd0', 'plain', { top: 0 })
  for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) {
    const [ox, oz] = out(yaw)
    for (const s of [-1, 1]) b.front(x + Math.abs(oz) * s * 5.2, z + Math.abs(ox) * s * 5.2, 10.5, yaw, 10.5, 'villain')
    b.mounted(x, z, 9.5, yaw, 11, 15)
  }
}

/** The covered arcade: a street of small shops under one long roof, open at both ends. */
function coveredArcade(b: Builder, col: number, row: number) {
  const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2, long = x1 - x0 - 3
  for (const s of [-1, 1]) {
    const cz = z + s * 7.4
    b.wall([x, 0, cz], [long, 6.4, 8.4], s > 0 ? '#ffb47a' : '#f58fc4')
    b.part('box', [x, 6.4, cz], [long + 0.5, 0.45, 8.8], '#ff5fa2', 'glow')
    for (let i = 0; i < 3; i++) {
      const w = long / 3
      b.wall([x - long / 2 + w * (i + 0.5), 6.85, cz], [w - 0.7, b.rnd(5, 11), 7.6], b.pick(PAINT.cat), b.pick(['flats', 'brick', 'deco'] as const))
      for (const yaw of [NORTH, SOUTH] as const) b.front(x - long / 2 + w * (i + 0.5), cz, 4.2, yaw, w, 'cat')
    }
  }
  // Ribs, a pitched glass roof, lanterns and a gate at each end.
  for (let i = 0; i <= 6; i++) { const px = x - long / 2 + i * long / 6; b.part('box', [px, 6.6, z], [0.3, 0.3, 6.6], GOLD); b.part('ball', [px, 5.2, z], [0.8, 0.9, 0.8], i % 2 ? '#ff5fa2' : '#ffd9a0', 'glow') }
  b.part('wedge', [x, 6.9, z], [6.8, 1.9, long], '#b9f0f2', 'shutter', { yaw: EAST })
  b.solid([x, 6.6, z], [long, 1.9, 6.4])
  for (const s of [-1, 1]) { b.wall([x + s * (long / 2 + 0.3), 5.7, z], [0.6, 2.6, 8], '#ff5fa2'); b.ears(x + s * (long / 2 + 0.3), 8.3, z, 7, '#ff5fa2', EAST) }
  b.lamp([x, 4.8, z], '#ffb0c8', 40)
  // Shut for a grand re-opening that needs somebody with a light.
  for (const s of [-1, 1]) b.gate(s < 0 ? 'arcade-west' : 'arcade-east', 'paper', [x + s * (long / 2 + 0.3), 0, z], [0.4, 5.7, 6.4])
}

/** Cape Park: grass, blossom, a pond and a hero who never gets tired of posing. */
function park(b: Builder, col: number, row: number) {
  const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2
  b.part('tube', [x, 0, z], [6, 1.2, 6], STONE); b.solid([x, 0, z], [5, 1.2, 5])
  b.part('tube', [x, 1.2, z], [4, 1.6, 4], GOLD); b.solid([x, 1.2, z], [3.4, 1.6, 3.4])
  // The statue: boots, a wide stance, fists on hips, cape.
  const bronze = '#ffcf6a'
  b.sculpt('statue', [x, 2.8, z], 0, 1, bronze, () => {
  for (const s of [-1, 1]) {
    b.part('tube', [x + s * 0.75, 2.8, z], [0.85, 3, 0.85], bronze, 'plain', { roll: s * 0.14, top: 1.15 })
    b.part('tube', [x + s * 1.75, 6.9, z], [0.55, 1.9, 0.55], bronze, 'plain', { roll: s * 0.7 })
    b.part('tube', [x + s * 1.7, 5.8, z + 0.1], [0.5, 1.7, 0.5], bronze, 'plain', { roll: -s * 0.75 })
  }
  b.part('tube', [x, 5.5, z], [1.7, 2.9, 1.1], bronze, 'plain', { top: 1.4 })
  b.part('ball', [x, 8.4, z], [1.35, 1.6, 1.35], bronze)
  b.ears(x, 9.6, z, 1.5, bronze, 0)
  b.part('box', [x, 2.9, z - 0.95], [3.2, 5.2, 0.18], '#ff5a52', 'plain', { tip: 0.16 })
  })
  b.solid([x, 2.8, z], [2.6, 7, 1.6])
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1.15], [1.1, 0.1], [-1.15, 0]] as const) b.tree(x + sx * 9 + b.rnd(-1, 1), 0, z + sz * 9 + b.rnd(-1, 1), b.rnd(1.3, 1.9))
  // The bandstand: a roof on posts, low enough to miss from above.
  const bx = x - 5.5, bz = z + 6
  for (let i = 0; i < 6; i++) b.part('box', [bx + Math.cos(i * Math.PI / 3) * 2.2, 0, bz + Math.sin(i * Math.PI / 3) * 2.2], [0.18, 2.9, 0.18], '#ffffff')
  b.part('cone', [bx, 2.9, bz], [5.6, 1.7, 5.6], '#5c8dff', 'plain', { top: 0.05 }); b.solid([bx, 2.9, bz], [4.6, 1.1, 4.6])
}

/** The Ego: a picture palace with one name on its marquee. */
function theatre(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [21, 12, 21], '#c02a4a', 'plain')
  b.part('box', [x, 12, z], [21.8, 0.7, 21.8], GOLD)
  b.wall([x, 12.7, z], [15, 8, 15], '#ff6fae', 'deco')
  b.part('ball', [x, 18, z], [13, 9, 13], GOLD); b.solid([x, 20.7, z], [9, 2, 9])
  b.part('cone', [x, 26.6, z], [1.4, 6, 1.4], '#ffd23f', 'glow', { top: 0 })
  // The marquee stands out over the pavement, with room to float underneath.
  b.wall([x - 12, 4.6, z], [4.4, 2.6, 12], '#2a1040')
  b.part('box', [x - 12, 4.4, z], [4.8, 0.2, 12.4], '#ffe9a8', 'glow')
  b.ticker([x - 14.3, 5.9, z], WEST, 11.6, 1.9)
  b.lamp([x - 12, 4.2, z], '#ffe9a8', 40)
  b.mounted(x, z, 10.5, NORTH, 5.6, 10); b.mounted(x, z, 10.5, SOUTH, 5.6, 10); b.mounted(x, z, 10.5, EAST, 2.6, 15)
  b.blade(x, z, 10.5, WEST, 8.6, 8, 'fame', 9); b.blade(x, z, 10.5, WEST, -8.6, 8, 'fame', 9)
}

/** The clock house: an open belfry over a slow clock. */
function clockHouse(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [16, 12, 16], STONE, 'brick')
  b.part('box', [x, 12, z], [16.8, 0.6, 16.8], GOLD)
  b.wall([x, 12.6, z], [8, 18, 8], '#6fc3ff', 'deco')
  for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) {
    const [ox, oz] = out(yaw)
    b.part('tube', [x + ox * 4.05, 24.2, z + oz * 4.05], [5.4, 0.3, 5.4], '#fff6da', 'glow', { yaw, tip: Math.PI / 2 })
    b.part('box', [x + ox * 4.3, 24.4, z + oz * 4.3], [0.24, 2.3, 0.1], '#1a1030', 'plain', { yaw })
    b.part('box', [x + ox * 4.3 + Math.abs(oz) * 0.7, 23.9, z + oz * 4.3 + Math.abs(ox) * 0.7], [0.3, 1.6, 0.1], '#1a1030', 'plain', { yaw, roll: 1.2 })
    b.front(x, z, 8, yaw, 12, 'hero')
  }
  b.part('box', [x, 30.6, z], [9, 0.6, 9], GOLD)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.part('box', [x + sx * 3.5, 31.2, z + sz * 3.5], [1, 5, 1], STONE); b.solid([x + sx * 3.5, 31.2, z + sz * 3.5], [1, 5, 1]) }
  for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) { const [ox, oz] = out(yaw); b.wall([x + ox * 3.8, 31.2, z + oz * 3.8], ox ? [0.4, 1.5, 6] : [6, 1.5, 0.4], STONE) }
  b.part('cone', [x, 32.9, z], [2.8, 2.4, 2.8], GOLD, 'plain', { top: 0.45 })
  b.part('cone', [x, 36.2, z], [10.4, 8, 10.4], '#ff5a52', 'plain', { top: 0 }); b.solid([x, 36.2, z], [7.4, 4, 7.4])
}

/** Plot Armor Assurance: a slab with a shield through it. */
function shieldHouse(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [20, 7, 20], '#4b6ad8')
  b.part('box', [x, 7, z], [20.8, 0.6, 20.8], '#ffd23f', 'glow')
  for (const s of [-1, 1]) b.wall([x + s * 6.3, 7.6, z], [7, 34, 17], '#6fc3ff', 'glass')
  // Two towers with a gap between them, a bridge, and the shield hung in the gap.
  b.wall([x, 21, z], [6, 3, 9], '#ffd23f')
  b.part('box', [x, 41.6, z], [20.4, 0.9, 17.8], '#ffd23f'); b.solid([x, 41.6, z], [20, 0.9, 17.4])
  b.part('ball', [x, 27, z - 7], [5.4, 9.5, 1.4], '#ffd23f'); b.part('ball', [x, 28, z - 7.4], [3.7, 7.2, 1.3], '#ff5a52')
  for (const yaw of [NORTH, EAST, SOUTH, WEST] as const) { const [ox, oz] = out(yaw); for (const s of [-1, 1]) b.front(x + Math.abs(oz) * s * 5, z + Math.abs(ox) * s * 5, 10, yaw, 10, 'hero') }
  b.mounted(x, z, 9.8, EAST, 12, 14); b.mounted(x, z, 9.8, WEST, 12, 14)
  for (const s of [-1, 1]) b.gate(s < 0 ? 'shield-south' : 'shield-north', 'flames', [x, 24, z + s * 4.2], [5.6, 17.6, 0.5])
}

/** Block letters for the hillside, as strokes [x, y, width, height, lean] in a box one wide and one high. */
const STROKES: Record<string, readonly [number, number, number, number, number?][]> = {
  S: [[0.5, 0.9, 0.9, 0.2], [0.15, 0.7, 0.24, 0.4], [0.5, 0.5, 0.9, 0.2], [0.85, 0.3, 0.24, 0.4], [0.5, 0.1, 0.9, 0.2]],
  U: [[0.15, 0.5, 0.24, 1], [0.85, 0.5, 0.24, 1], [0.5, 0.1, 0.9, 0.2]],
  P: [[0.15, 0.5, 0.24, 1], [0.5, 0.9, 0.8, 0.2], [0.85, 0.7, 0.24, 0.5], [0.5, 0.48, 0.8, 0.2]],
  E: [[0.15, 0.5, 0.24, 1], [0.55, 0.9, 0.8, 0.2], [0.5, 0.5, 0.7, 0.2], [0.55, 0.1, 0.8, 0.2]],
  R: [[0.15, 0.5, 0.24, 1], [0.5, 0.9, 0.8, 0.2], [0.85, 0.72, 0.24, 0.45], [0.5, 0.52, 0.8, 0.2], [0.72, 0.22, 0.24, 0.52, 0.42]],
  F: [[0.15, 0.5, 0.24, 1], [0.55, 0.9, 0.8, 0.2], [0.48, 0.5, 0.65, 0.2]],
  A: [[0.27, 0.5, 0.24, 1.04, -0.24], [0.73, 0.5, 0.24, 1.04, 0.24], [0.5, 0.36, 0.5, 0.18]],
  M: [[0.12, 0.5, 0.22, 1], [0.88, 0.5, 0.22, 1], [0.33, 0.66, 0.2, 0.66, 0.42], [0.67, 0.66, 0.2, 0.66, -0.42]],
  O: [[0.15, 0.5, 0.24, 0.9], [0.85, 0.5, 0.24, 0.9], [0.5, 0.9, 0.8, 0.2], [0.5, 0.1, 0.8, 0.2]],
}
function hillSign(b: Builder) {
  const { at: [x, y, z], letters, height, pitch } = HILL_SIGN, wide = height * 0.62
  ;[...letters].forEach((letter, i) => {
    const lx = x + (i - (letters.length - 1) / 2) * pitch, ly = y + Math.sin(i * 1.7) * 0.8
    for (const [sx, sy, sw, sh, lean = 0] of STROKES[letter]!) b.part('box', [lx + (sx - 0.5) * wide, ly + (sy - sh / 2) * height, z], [sw * wide, sh * height, 1.1], '#fff4dc', 'glow', { roll: lean })
    for (const s of [-1, 1]) b.part('box', [lx + s * wide * 0.33, ly - 7, z + 1.4], [0.5, height + 6, 0.5], STEEL, 'plain', { tip: -0.12 })
  })
}

/** The monorail's beam and legs. The train itself moves, so the client draws it. */
function monorail(b: Builder) {
  const { half, height, corner } = RAIL, straight = (half - corner) * 2
  for (const s of [-1, 1]) {
    b.part('box', [s * half, height, 0], [1, 0.9, straight], STONE); b.solid([s * half, height, 0], [1, 0.9, straight])
    b.part('box', [0, height, s * half], [straight, 0.9, 1], STONE); b.solid([0, height, s * half], [straight, 0.9, 1])
    for (const t of [-1, 1]) for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 8, cx = s * (half - corner), cz = t * (half - corner)
      b.part('box', [cx + s * Math.sin(a) * corner, height, cz + t * Math.cos(a) * corner], [corner * 0.42, 0.9, 1], STONE, 'plain', { yaw: s * t * a })
    }
    for (const t of [-30, -15, 15, 30]) {
      b.part('box', [s * half, 0, t], [0.9, height, 0.9], STEEL, 'plain'); b.solid([s * half, 0, t], [0.9, height, 0.9])
      b.part('box', [t, 0, s * half], [0.9, height, 0.9], STEEL, 'plain'); b.solid([t, 0, s * half], [0.9, height, 0.9])
    }
  }
}

function streetThings(b: Builder) {
  const lamp = (x: number, z: number, color: string) => {
    b.part('tube', [x, 0, z], [0.2, 5, 0.2], '#3a2c58', 'plain', { top: 0.6 })
    b.part('ball', [x, 4.8, z], [0.8, 0.8, 0.8], color, 'glow')
    b.lamp([x, 4.4, z], color, 8)
  }
  for (let t = -100; t <= 100; t += 14) {
    if (Math.abs(t) < 13) continue
    for (const s of [-1, 1]) {
      // None on the cafe's own corner: it would stand in front of the big screens.
      if (!(s === 1 && t === -16)) lamp(s * 9.2, t, t % 28 ? '#ffd9a0' : '#ff9fd0')
      if (!(s === -1 && t === 24)) lamp(t, s * 9.2, t % 28 ? '#ffd9a0' : '#9fe8ff')
    }
  }
  // Vending machines and post boxes stand against the walls, in twos and threes.
  for (let i = 0; i < 26; i++) {
    const [a, e] = b.pick(BLOCKS), [c, f] = b.pick(BLOCKS), onX = b.rnd() < 0.5
    const x = onX ? b.rnd(a + 4, e - 4) : (b.rnd() < 0.5 ? a + 1.7 : e - 1.7), z = onX ? (b.rnd() < 0.5 ? c + 1.7 : f - 1.7) : b.rnd(c + 4, f - 4)
    if (x > 8 && x < 38 && z < -8 && z > -38) continue
    for (let k = 0; k < 2; k++) { const px = x + (onX ? k * 1.05 : 0), pz = z + (onX ? 0 : k * 1.05); b.part('box', [px, 0, pz], [0.95, 1.95, 0.8], b.pick(['#ff4f6a', '#5c8dff', '#ffffff', '#7de05a']), 'plain'); b.part('box', [px, 0.8, pz], [0.7, 0.95, 0.86], '#e8fbff', 'glow') }
    b.solid([x + (onX ? 0.5 : 0), 0, z + (onX ? 0 : 0.5)], [onX ? 2 : 0.8, 1.95, onX ? 0.8 : 2])
  }
  // Waving cats at the four corners of the crossing.
  for (const [x, z, yaw] of [[-12.4, 12.4, 2.36], [12.4, 12.4, -2.36], [-12.4, -12.4, 0.79]] as const) {
    b.solid([x, 0, z], [1.7, 4, 1.7])
    b.sculpt('lucky-cat', [x, 0, z], yaw, 1, '#fff6ec', () => {
    b.part('tube', [x, 0, z], [2, 0.7, 2], '#c02a4a'); b.part('ball', [x, 0.5, z], [2, 2.3, 1.8], '#fff6ec', 'plain', { yaw })
    b.part('ball', [x, 2.3, z], [1.9, 1.6, 1.7], '#fff6ec', 'plain', { yaw }); b.ears(x, 3.55, z, 1.9, '#fff6ec', yaw)
    b.part('tube', [x + Math.cos(yaw) * 0.95, 2.1, z - Math.sin(yaw) * 0.95], [0.5, 1.6, 0.5], '#fff6ec', 'plain', { yaw, roll: -0.2 })
    b.part('ring', [x, 2.45, z], [1.5, 0.2, 0], '#ff3b5c'); b.part('ball', [x + Math.sin(yaw) * 0.85, 1.9, z + Math.cos(yaw) * 0.85], [0.45, 0.45, 0.45], '#ffd23f', 'glow')
    })
  }
}

function hills(b: Builder) {
  // A ring of soft hills shuts the city in; the tallest carries the sign.
  for (let i = 0; i < 26; i++) {
    const a = i * Math.PI * 2 / 26 + 0.1, r = 205 + Math.sin(i * 2.3) * 16, north = Math.max(0, Math.cos(a)) ** 3
    const w = b.rnd(78, 118), h = b.rnd(34, 56) + north * 44
    b.part('ball', [Math.sin(a) * r, -h * 0.52, Math.cos(a) * r], [w, h, w * 0.8], b.pick(['#7a5a8a', '#8a5f86', '#6a4f86', '#94688a']), 'plain', { yaw: a })
  }
  b.part('ball', [0, -44, 196], [190, 98, 92], '#86608c')
}

/** The Critics' Circle: a lane with two hard seats at the end of it, and a roof so that nobody drops in. */
function criticsCircle(b: Builder, col: number, row: number) {
  const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2, long = x1 - x0 - 3
  for (const s of [-1, 1]) {
    b.wall([x, 0, z + s * 7], [long, 7, 8.6], s > 0 ? '#343056' : '#5a3aa8')
    b.part('box', [x, 7, z + s * 7], [long + 0.6, 0.6, 9], '#7dff6a', 'glow')
    b.wall([x + s * 3, 7.6, z + s * 7], [long - 7, 9 + s * 3, 7.4], s > 0 ? '#7a4bd0' : '#3f8f5a', 'deco')
    b.front(x - 5.2, z + s * 7, 4.3, s > 0 ? NORTH : SOUTH, 10, 'villain'); b.front(x + 5.2, z + s * 7, 4.3, s > 0 ? NORTH : SOUTH, 10, 'villain')
  }
  b.wall([x, 6.2, z], [long, 0.8, 5.6], '#2b2338')
  b.wall([x + long / 2 - 0.6, 0, z], [1.2, 6.2, 5.6], '#c02a4a')
  // The box they sit in, red velvet, over the prize.
  const bx = x + long / 2 - 2
  b.wall([bx, 2.7, z], [1.7, 0.9, 5.2], '#e8303f'); b.part('box', [bx - 0.9, 3.55, z], [0.2, 0.16, 5.3], '#ffd23f', 'glow')
  for (const s of [-1, 1]) {
    b.part('ball', [bx, 3.3, z + s * 1.3], [0.95, 1.2, 0.95], s > 0 ? '#1a1030' : '#3a2c58'); b.part('ball', [bx - 0.05, 4.3, z + s * 1.3], [0.66, 0.74, 0.66], s > 0 ? '#ffcf9f' : '#b9794f')
    b.part('tube', [bx, 4.92, z + s * 1.3], [0.9, 0.14, 0.9], s > 0 ? '#e8303f' : '#5fe0e6'); b.part('box', [bx - 0.36, 4.62, z + s * 1.3], [0.08, 0.13, 0.6], '#120626')
    b.plan.critics.push([bx - 1.15, 4.1, z + s * 1.3])
  }
  b.part('box', [x - long / 2 - 0.1, 5.1, z], [0.3, 1.5, 5.4], '#120626'); b.solid([x - long / 2 - 0.1, 5.1, z], [0.3, 1.5, 5.4])
  b.ticker([x - long / 2 - 0.3, 5.85, z], WEST, 5.3, 1)
  for (let i = 0; i < 4; i++) { b.lamp([x - 8 + i * 5, 4.6, z], i % 2 ? '#ff9fd0' : '#7dffb0', 34); b.part('box', [x - 8 + i * 5, 5.9, z], [0.5, 0.2, 5.2], i % 2 ? '#ff9fd0' : '#7dffb0', 'glow') }
  return [bx - 1, 1.5, z] as Vec3
}

/** Where the twelve glowing balls are. Not for reading before playing. */
function orbs(b: Builder, at: { doom: Vec3; dough: Vec3; ego: Vec3; clock: Vec3; shield: Vec3; park: Vec3; arcade: Vec3; critics: Vec3 }) {
  b.plan.orbs.push(
    [at.doom[0], 46.6, at.doom[2]], [at.dough[0], 16.4, at.dough[2]], [at.ego[0] - 12, 2.6, at.ego[2]], [at.clock[0] - 2, 32, at.clock[2] + 2],
    [at.shield[0], 30, at.shield[2] + 3], [at.park[0] - 5.5, 1.5, at.park[2] + 6], [at.arcade[0] - 7, 1.6, at.arcade[2]],
    [-23, 32.4, -23], [HILL_SIGN.at[0] + HILL_SIGN.pitch * 3, HILL_SIGN.at[1] + 6.5, HILL_SIGN.at[2]], at.critics, [-41, 7.6, -41 + 2],
    [33.7, 7, -28.5],
  )
}

let known: CityPlan | undefined
/** The whole city. Made once; everyone who asks gets the same one. */
export function cityPlan(): CityPlan {
  if (known) return known
  const b = new Builder()
  nineLivesTower(b); heroplex(b); dailyYarn(b); cafe(b)
  const middle = (i: number) => (BLOCKS[i]![0] + BLOCKS[i]![1]) / 2
  const at = {
    doom: [middle(4), 0, middle(4)] as Vec3, dough: [middle(1), 0, middle(1)] as Vec3, ego: [middle(4), 0, middle(2)] as Vec3, clock: [middle(0), 0, middle(3)] as Vec3,
    shield: [middle(3), 0, middle(5)] as Vec3, park: [middle(1), 0, middle(4)] as Vec3, arcade: [middle(1), 0, middle(2)] as Vec3,
  }
  doomTower(b, at.doom[0], at.doom[2]); doughnut(b, at.dough[0], at.dough[2]); theatre(b, at.ego[0], at.ego[2]); clockHouse(b, at.clock[0], at.clock[2])
  shieldHouse(b, at.shield[0], at.shield[2]); park(b, 1, 4); coveredArcade(b, 1, 2)
  const critics = criticsCircle(b, 5, 4)
  // The hidden power is as high as this city goes.
  b.shrine('soar', [-23, 71.8, 23], '#d9b3ff')
  b.plan.rings.push([0, 11, 4], [0, 17, 32], [-20, 24, 41], [-41, 31, 18], [-41, 38, -10], [-41, 30, -41], [-18, 36, -41], [0, 46, -62], [22, 40, -41], [41, 31, -18], [41, 26, 14], [22, 34, 41], [0, 28, 41], [0, 18, 14], [0, 8, -14])
  const taken = new Set(['2,3', '3,3', '2,2', '3,2', '4,4', '1,1', '4,2', '0,3', '3,5', '1,4', '1,2', '5,4'])
  for (let col = 0; col < 6; col++) for (let row = 0; row < 6; row++) {
    if (taken.has(col + ',' + row)) continue
    // Heroes to the north-west, villains to the north-east, cats to the south-west, fame to the south-east.
    const trade: Trade = row >= 3 ? (col <= 2 ? 'hero' : 'villain') : col <= 2 ? 'cat' : 'fame'
    const outer = col === 0 || col === 5 || row === 0 || row === 5
    b.block(col, row, b.rnd() < 0.2 ? 'cat' : trade, outer ? 30 : 46)
  }
  monorail(b); streetThings(b); hillSign(b); hills(b)
  orbs(b, { ...at, critics })
  return known = b.plan
}

// The hub city (t-053), which is Slime City (owner direction 2026-12-23): where
// everything stands, with Superfamous far above it. Pure data in city metres: x east, z north, y up, the middle of the
// scramble crossing at the origin. The headset client builds it from these
// parts, tools/superfamous-city/ models it in Blender from the same parts, and
// flight, fireballs and the hidden orbs all use the same solids, so what is seen
// and what is bumped into never disagree.
import { BLADES, SHOPS } from './brands.ts'
import { BILLS, CIVIC } from './civic.ts'
import type { BillPanel, CivicPanel } from './civic.ts'
import { LOTS, SKIPS } from './lots.ts'
import type { Lot } from './lots.ts'
import { TURFS, TURF_IDS, turfAt } from './turf.ts'
import type { Turf } from './turf.ts'

export type Vec3 = [number, number, number]
/** What a surface is made of: one inked tile each (tools/slime-streets), but for `glow`, which is only bright. */
export type Look = 'plain' | 'flats' | 'glass' | 'deco' | 'glow' | 'brick' | 'shutter' | 'plate' | 'flesh' | 'goo' | 'stone' | 'road'
export const LOOKS: readonly Look[] = ['plain', 'flats', 'glass', 'deco', 'glow', 'brick', 'shutter', 'plate', 'flesh', 'goo', 'stone', 'road']
export type Shape = 'box' | 'tube' | 'cone' | 'ball' | 'wedge' | 'ring' | 'drip' | 'turned' | 'hose'
/**
 * One piece. `at` is the middle of its underside and `size` its width, height and
 * depth. A tube and a cone take `top`, the width of the upper end as a share of
 * the lower; a wedge is a ridge along its depth; a ring lies flat, `size` being
 * its width, its thickness and unused. A drip is slime over a ledge: `at` is the
 * middle of its top edge, `size` its width, its longest tongue and how far it
 * stands off the wall behind it. Something turned goes round `outline`, and a hose
 * runs along `path`, `size` being how thick it is where it starts and where it ends.
 */
export type Part = {
  shape: Shape; at: Vec3; size: Vec3; color: string; look: Look
  /** Radians: about y first, then about the piece's own x (tip) and z (roll), all round its middle. */
  yaw?: number; tip?: number; roll?: number
  top?: number; seed?: number
  /** Every other panel of something round, like a tent. */
  stripe?: string
  /** Of something turned: how far out, as a share of half its width, and how far up, from where it starts to where it ends; and how lumpy it came out. */
  outline?: readonly (readonly [number, number])[]; lumps?: number
  /** Of a hose: the points it passes, from `at`. */
  path?: readonly Vec3[]
}
/** A box nothing passes through. */
export type Solid = { min: Vec3; max: Vec3 }
/** A lit rectangle: `at` is its middle, `yaw` the way it faces (0 is north, a quarter turn east). */
export type Panel = { at: Vec3; yaw: number; width: number; height: number }
export type ShopSign = Panel & { shop: number }
export type Blade = Panel & { blade: number }
export type Front = Panel & { turf: Turf; art: number }
export type Screen = Panel & { id: number; giant: boolean }
export type Ticker = Panel & { offset: number }
export type Lamp = { at: Vec3; color: string; power: number }
export type CityPlan = {
  parts: Part[]; solids: Solid[]; sculpts: Sculpt[]
  signs: ShopSign[]; blades: Blade[]; civic: CivicPanel[]; bills: BillPanel[]; fronts: Front[]; screens: Screen[]; tickers: Ticker[]; lamps: Lamp[]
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
export type Sculpt = { kind: 'slimmy' | 'waver' | 'jaws' | 'statue' | 'eye' | 'lungs' | 'lipstick' | 'chair' | 'table' | 'parasol'; at: Vec3; yaw: number; size: number; color: string; parts: [number, number] }

/** The city stands in its own part of the Holodeck, far to the east of the hub. */
export const CITY = { half: 109, ceiling: 118, edge: 150, avenue: 20, street: 10 }
/** The blocks' near and far edges, from the middle out. */
export const BLOCKS: readonly [number, number][] = [[-106, -82], [-72, -46], [-36, -10], [10, 36], [46, 72], [82, 106]]
/** The Sewer Sommelier's terrace, on the corner across from the big screens. */
export const CAFE = {
  arrival: [15, 0, -18.5] as Vec3,
  look: [-12, 11, 14] as Vec3,
  board: { at: [13.1, 1.55, -14.4] as Vec3, yaw: Math.PI * 0.86, width: 1.5, height: 1.05 } as Panel,
  /** The way back to the hub, behind whoever arrives. */
  arch: { at: [19.6, 1.45, -22.6] as Vec3, yaw: -0.8, width: 2.2, height: 2.9 } as Panel,
}
/** The letters on the hill. The fifth is newer than the others. */
export const HILL_SIGN = { at: [0, 30, 158] as Vec3, letters: 'SLIME CITY', height: 13, pitch: 10.4 }
export const RAIL = { half: 41, height: 9.4, corner: 9, cars: 4 }
/** Superfamous, above the smog: its deck, and the one terrace that visitors from below are let on to. */
export const HEIGHTS = {
  smog: 88, at: [-14, 158, 196] as Vec3, radius: 46,
  terrace: { at: [-16, 104, 139] as Vec3, width: 17, depth: 14 },
  /** The board game's table up there, and which way its top edge points. */
  table: [-16, 104.76, 139.5] as Vec3, tableYaw: 0,
  /** Where the lift lets somebody out, and what they see first. */
  arrival: [-11.6, 104, 135.4] as Vec3, look: [-15, 105.6, 141] as Vec3,
  /** The way back down. */
  hatch: [-9.4, 104, 143.6] as Vec3,
}
/** The one clean thing on the crossing: the lift that brings Superfamous its deliveries. It opens to the north. */
export const LIFT = { at: [17.6, 0, -14.2] as Vec3, size: 2.3, high: 3 }
/** Whether somebody standing here has stepped into the lift, or onto the way back down. */
export function liftAt([x, y, z]: Vec3): 'up' | 'down' | null {
  const { at, size } = LIFT, { hatch } = HEIGHTS
  if (Math.abs(x - at[0]) < size / 2 - 0.3 && Math.abs(z - at[2]) < size / 2 - 0.2 && y < 2) return 'up'
  return Math.hypot(x - hatch[0], z - hatch[2]) < 0.75 && Math.abs(y - hatch[1]) < 1 ? 'down' : null
}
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

const INK = '#1d1226', BONE = '#f2e4c4', SLIME = '#a6dd18', BRASS = '#dba63a', RUST = '#a5532e', STEEL = '#8a83a6', GUM = '#e0607e', MINT = '#a9cdb4', CLEAN = '#fff6e2', GILT = '#ffcf5a'
/** Two colours, `k` of the way from the first to the second. */
export const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')

export class Builder {
  readonly plan: CityPlan = { parts: [], solids: [], sculpts: [], signs: [], blades: [], civic: [], bills: [], fronts: [], screens: [], tickers: [], lamps: [], orbs: [], shrines: [], gates: [], critics: [], rings: [] }
  private readonly random = dice(20261223)
  private readonly nextShop = Object.fromEntries(TURF_IDS.map(turf => [turf, 0])) as Record<Turf, number>
  private readonly shops = Object.fromEntries(TURF_IDS.map(turf => [turf, SHOPS.flatMap((shop, i) => shop.turf === turf ? [i] : [])])) as Record<Turf, number[]>
  private nextBill = 0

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
    this.part('tube', [at[0], at[1] - 1.35, at[2]], [1.7, 0.16, 1.7], BONE); this.part('tube', [at[0], at[1] - 1.19, at[2]], [1.3, 0.1, 1.3], color, 'glow')
  }
  lamp(at: Vec3, color: string, power: number) { this.plan.lamps.push({ at, color, power }) }
  /** Slime over a ledge of a box, on the side that faces this way. */
  drip(x: number, y: number, z: number, half: number, yaw: Face, width: number, long: number, side = 0, color = SLIME) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox]
    this.part('drip', [x + ox * half + tx * side, y, z + oz * half + tz * side], [width, long, 0.2], color, 'goo', { yaw })
  }
  /** Bills pasted side by side on a wall that faces this way. */
  bills(x: number, y: number, z: number, yaw: Face, count: number, height = 1.5, step = 0) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox], wide = height * 2 / 3
    for (let i = 0; i < count; i++) {
      const side = (i - (count - 1) / 2) * (wide + 0.06), lift = this.rnd(-0.12, 0.12) + step * i
      // The pasting goes round all of them, a stride that shares nothing with their number.
      const bill = this.nextBill = (this.nextBill + 7) % BILLS.length
      this.plan.bills.push({ at: [x + ox * (0.03 + i * 0.004) + tx * side, y + lift, z + oz * (0.03 + i * 0.004) + tz * side], yaw, width: wide, height, bill })
    }
  }
  civic(at: Vec3, yaw: Face, width: number, sign: number) { this.plan.civic.push({ at, yaw, width, height: width / 4, sign }) }

  shop(turf: Turf) { const list = this.shops[turf]; return list[this.nextShop[turf]++ % list.length]! }

  /** A shop front along one face of a box: window, sign and awning. */
  front(x: number, z: number, half: number, yaw: Face, width: number, turf: Turf) {
    const [ox, oz] = out(yaw), px = x + ox * half, pz = z + oz * half, { trim, glow, walls } = TURFS[turf]
    const w = Math.min(width - 0.8, 8.4)
    this.plan.fronts.push({ at: [px + ox * 0.06, 1.75, pz + oz * 0.06], yaw, width: w, height: 3.3, turf, art: Math.floor(this.random() * 5) })
    const long = Math.min(width - 0.6, 7.6)
    this.plan.signs.push({ at: [px + ox * 0.34, 4.75, pz + oz * 0.34], yaw, width: long, height: long / 4, shop: this.shop(turf) })
    this.part('box', [px + ox * 0.16, 4.7 - long / 8, pz + oz * 0.16], ox ? [0.3, long / 4 + 0.1, long + 0.1] : [long + 0.1, long / 4 + 0.1, 0.3], INK)
    this.part('wedge', [px + ox * 0.55, 3.42, pz + oz * 0.55], [1.3, 0.34, w + 0.3], this.pick([trim, ...walls]), 'shutter', { yaw: yaw + EAST })
    if (this.random() < 0.34) this.drip(px, 3.72, pz, 0.62, yaw, this.rnd(1.6, w * 0.6), this.rnd(0.5, 1.1), this.rnd(-1.4, 1.4))
    this.lamp([px + ox * 1.1, 4.6, pz + oz * 1.1], glow, long)
  }
  blade(x: number, z: number, half: number, yaw: Face, side: number, y: number, turf: Turf, height = 6) {
    // Hangs out over the pavement, square to the wall, read from both sides.
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox]
    const at: Vec3 = [x + ox * (half + 0.95) + tx * side, y + height / 2, z + oz * (half + 0.95) + tz * side]
    const blade = this.pick(BLADES.flatMap((b, i) => b.turf === turf ? [i] : []))
    for (const turn of [EAST, WEST]) {
      const [nx, nz] = out(yaw + turn)
      this.plan.blades.push({ at: [at[0] + nx * 0.17, at[1], at[2] + nz * 0.17], yaw: yaw + turn, width: height / 4, height, blade })
    }
    this.part('box', [at[0], y - 0.1, at[2]], ox ? [height / 4 + 0.16, height + 0.2, 0.3] : [0.3, height + 0.2, height / 4 + 0.16], INK)
  }
  screen(at: Vec3, yaw: number, width: number, giant = false) {
    const height = width * 9 / 16
    this.plan.screens.push({ at, yaw, width, height, id: this.plan.screens.length, giant })
  }
  /** A screen on a face of a box, with its frame, its brackets and what grows on it. */
  mounted(x: number, z: number, half: number, yaw: Face, y: number, width: number, shift = 0, giant = false) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox], height = width * 9 / 16
    const px = x + ox * half + tx * shift, pz = z + oz * half + tz * shift
    this.part('box', [px + ox * 0.2, y - 0.25, pz + oz * 0.2], ox ? [0.4, height + 0.5, width + 0.5] : [width + 0.5, height + 0.5, 0.4], '#3a2a5c', 'plate')
    this.screen([px + ox * 0.55, y + height / 2, pz + oz * 0.55], yaw, width, giant)
    const wide = giant ? width * 0.34 : width * 0.3, side = (this.random() < 0.5 ? -1 : 1) * (width - wide) / 2
    this.drip(px, y + height + 0.3, pz, 0.62, yaw, wide, height * (giant ? 0.3 : 0.24), side)
  }
  ticker(at: Vec3, yaw: number, width: number, height = 1.2) { this.plan.tickers.push({ at, yaw, width, height, offset: this.plan.tickers.length * 0.17 }) }

  /** A board on legs, on a roof, with a screen on each side. */
  hoarding(x: number, y: number, z: number, yaw: Face, width: number) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox], height = width * 9 / 16
    for (const s of [-0.36, 0.36]) this.part('box', [x + tx * s * width, y, z + tz * s * width], [0.35, 2.4, 0.35], RUST)
    const size: Vec3 = ox ? [0.5, height + 0.5, width + 0.5] : [width + 0.5, height + 0.5, 0.5]
    this.wall([x, y + 2.2, z], size, '#4a3570', 'plate')
    for (const turn of [0, SOUTH]) { const [nx, nz] = out(yaw + turn); this.screen([x + nx * 0.36, y + 2.45 + height / 2, z + nz * 0.36], yaw + turn, width) }
  }
  /** What each crew keeps on its roofs. */
  roofThings(x: number, y: number, z: number, w: number, d: number, turf: Turf, { roof, boxes }: Pick<Lot, 'roof' | 'boxes'>) {
    const { walls, trim, glow } = TURFS[turf]
    if (roof === 'tank') {
      // A tank of something, with room to stand underneath.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.part('box', [x + sx * 1.1, y, z + sz * 1.1], [0.22, 2.4, 0.22], RUST)
      const lit = turf === 'chimera' || turf === 'undertow'
      this.part('tube', [x, y + 2.4, z], [3.4, 2.7, 3.4], lit ? glow : this.pick(['#b8683a', '#7a5aa8']), lit ? 'glow' : 'plate')
      if (lit) { this.part('tube', [x, y + 2.3, z], [3.6, 0.3, 3.6], INK); this.part('tube', [x, y + 4.95, z], [3.6, 0.3, 3.6], INK); this.part('ball', [x + 0.2, y + 2.9, z], [2.2, 1.9, 2.2], GUM, 'flesh'); this.lamp([x, y + 3.4, z], glow, 12) }
      this.part('cone', [x, y + 5.1, z], [3.8, 1.4, 3.8], this.pick(walls), 'plate', { top: 0.1 })
      this.solid([x, y + 2.4, z], [3.1, 3.6, 3.1])
      for (const yaw of [SOUTH, EAST] as const) this.drip(x, y + 2.5, z, 1.66, yaw, 1.6, 1.9)
    } else if (roof === 'boxes') {
      for (const [bx, bz, bw, bh, bd] of boxes ?? []) { this.wall([bx!, y, bz!], [bw!, bh!, bd!], RUST, 'shutter'); this.part('tube', [bx!, y + bh!, bz!], [0.5, 0.9, 0.5], STEEL, 'plate') }
    } else if (roof === 'garden') {
      this.part('box', [x, y, z], [w * 0.7, 0.35, d * 0.7], turf === 'crown' ? BRASS : '#4f7a2a', turf === 'crown' ? 'plain' : 'flesh')
      // Rooftop crops: whatever still grows here.
      for (let i = 0; i < 3; i++) this.weed(x + this.rnd(-w / 4, w / 4), y + 0.3, z + this.rnd(-d / 4, d / 4), this.rnd(0.8, 1.2), turf)
    } else if (roof === 'mast') {
      this.part('tube', [x, y, z], [0.3, 7, 0.3], STEEL, 'plain', { top: 0.3 })
      this.part('ball', [x, y + 6.8, z], [0.7, 0.7, 0.7], trim, 'glow')
      for (const h of [2.4, 4.2]) this.part('box', [x, y + h, z], [1.8 - h * 0.2, 0.14, 0.14], STEEL, 'plain', { yaw: h })
    } else this.crest(x, y, z, Math.min(w, 11), turf)
  }
  /** The mark a crew puts where a roof can carry it. */
  crest(x: number, y: number, z: number, wide: number, turf: Turf) {
    const { walls: [paint], trim, glow } = TURFS[turf], s = wide * 0.3
    if (turf === 'chimera') for (const k of [-1, 1]) {
      // Ears, one of them bitten.
      this.part('cone', [x + k * wide * 0.31, y, z], [s, s * (k < 0 ? 1.15 : 0.95), s * 0.7], paint!, 'plate', { top: k < 0 ? 0 : 0.2 })
      this.part('cone', [x + k * wide * 0.31, y + 0.05, z - s * 0.2], [s * 0.6, s * 0.7, s * 0.4], trim, 'glow', { top: 0 })
    } else if (turf === 'foundry') {
      for (const k of [-1, 0, 1]) { const h = wide * (k ? 0.42 : 0.58); this.part('tube', [x + k * wide * 0.27, y, z], [1.3, h, 1.3], RUST, 'brick', { top: 0.8 }); this.part('tube', [x + k * wide * 0.27, y + h - 0.35, z], [1.3, 0.35, 1.3], trim, 'glow') }
    } else if (turf === 'undertow') {
      // Something that came up the drain and stayed to look.
      const reach = wide * 0.5
      for (let i = 0; i < 6; i++) this.part('tube', [x - reach * 0.3 + Math.sin(i * 0.8) * reach * 0.34, y + i * 0.95, z + Math.cos(i * 0.9) * 0.6], [1.5 - i * 0.21, 1.25, 1.5 - i * 0.21], '#3f8fa0', 'flesh', { roll: Math.cos(i * 0.8) * -0.45, top: 0.88 })
      this.part('ball', [x + reach * 0.42, y, z], [2.2, 1.9, 2.2], BONE); this.part('ball', [x + reach * 0.42, y + 0.55, z - 0.85], [0.95, 0.95, 0.6], glow, 'glow'); this.part('ball', [x + reach * 0.42, y + 0.75, z - 1.1], [0.24, 0.6, 0.2], INK)
    } else if (turf === 'redline') {
      // A cannon, pointed at nobody in particular.
      this.part('tube', [x, y + 0.7, z], [1.6, 4.6, 1.6], '#2a1a3a', 'plate', { roll: -0.8, top: 0.85 }); for (const k of [-1, 1]) this.part('tube', [x - 0.6, y, z + k * 1.05], [1.8, 0.3, 1.8], trim, 'plain', { tip: Math.PI / 2 })
      this.part('ball', [x + 1.65, y + 3.9, z], [1, 1, 1], glow, 'glow')
    } else if (turf === 'needles') {
      for (let i = 0; i < 5; i++) this.part('cone', [x + (i - 2) * wide * 0.17, y, z + (i % 2 ? 0.8 : -0.8)], [0.8, 3.2 + (i * 3 % 4) * 1.2, 0.8], i % 2 ? STEEL : paint!, 'plate', { top: 0, roll: (i - 2) * -0.12 })
      this.part('box', [x, y, z], [wide * 0.5, 1.7, 1.3], INK, 'shutter')
    } else {
      this.part('cone', [x, y, z], [wide * 0.5, wide * 0.42, wide * 0.5], BRASS, 'deco', { top: 0.3 }); this.part('ball', [x, y + wide * 0.42, z], [1.3, 1.3, 1.3], GILT, 'glow')
      for (const k of [-1, 1]) this.part('cone', [x + k * wide * 0.2, y + wide * 0.1, z], [0.7, 2.6, 0.7], BONE, 'plain', { top: 0, roll: -k * 0.7 })
    }
  }
  weed(x: number, y: number, z: number, size: number, turf: Turf) {
    const [stalk, head] = turf === 'needles' ? ['#5a3a94', '#ff4fd0'] : turf === 'foundry' ? ['#7a5a2a', '#ff8a2a'] : turf === 'crown' ? [BRASS, '#c02a4a'] : ['#4f8a2a', '#c8f040']
    this.part('tube', [x, y, z], [0.24 * size, 1.7 * size, 0.24 * size], stalk!, 'flesh', { roll: 0.14 })
    this.part('ball', [x - 0.22 * size, y + 1.4 * size, z], [1.2 * size, 0.9 * size, 1.2 * size], head!, 'flesh'); this.part('cone', [x - 0.22 * size, y + 2.1 * size, z], [0.5 * size, 0.5 * size, 0.5 * size], BONE, 'plain', { top: 0 })
  }
  /** A pair of lungs on a windpipe: what the city plants in place of trees. */
  lungs(x: number, y: number, z: number, size = 1, yaw = 0) {
    const pink = this.pick(['#f08098', '#e8708c', '#f59aa6']), c = Math.cos(yaw), s = Math.sin(yaw)
    this.sculpt('lungs', [x, y, z], yaw, size, pink, () => {
      this.part('tube', [x, y, z], [0.42 * size, 2.2 * size, 0.42 * size], '#f0d8c0', 'flesh', { top: 0.7 })
      for (const k of [-1, 1]) this.part('ball', [x + c * k * 0.72 * size, y + 1.25 * size, z - s * k * 0.72 * size], [1.3 * size, 2.5 * size, 1.25 * size], pink, 'flesh', { yaw, roll: k * 0.16 })
    })
  }

  /** What each crew hangs on its walls, on a side of a storey. */
  dress(x: number, z: number, half: number, yaw: Face, wide: number, low: number, high: number, turf: Turf) {
    const [ox, oz] = out(yaw), [tx, tz] = [oz, -ox], { trim, glow } = TURFS[turf], tall = high - low
    const at = (side: number, y: number, off: number): Vec3 => [x + ox * (half + off) + tx * side, y, z + oz * (half + off) + tz * side], flat = (across: number, up: number, deep: number): Vec3 => ox ? [deep, up, across] : [across, up, deep]
    const edge = (this.random() < 0.5 ? -1 : 1) * (wide / 2 - 0.6), roll = this.random()
    if (this.random() < 0.5) this.drip(x, high + 0.2, z, half + 0.24, yaw, this.rnd(1.4, wide * 0.55), Math.min(tall * 0.6, this.rnd(1.6, 5)), this.rnd(-wide / 5, wide / 5))
    if (turf === 'foundry' || turf === 'undertow') {
      // Pipes, one of them split.
      this.part('tube', at(edge, low, 0.22), [0.46, tall, 0.46], turf === 'foundry' ? RUST : '#3f7f8a', 'plate')
      if (tall > 5) { this.part('tube', at(edge, low + tall * 0.55, 0.22), [0.7, 0.4, 0.7], turf === 'foundry' ? trim : STEEL, 'plate'); this.part('drip', at(edge, low + tall * 0.55, 0.42), [0.8, Math.min(3.4, tall * 0.5), 0.2], SLIME, 'goo', { yaw }) }
    }
    if (turf === 'chimera' && roll < 0.5) {
      // The building has caught something.
      const y = low + this.rnd(0.1, 0.5) * tall
      this.part('ball', at(-edge, y, -0.2), [2.2, 2.8, 2.2], GUM, 'flesh'); this.part('ball', at(-edge * 0.72, y + 1.7, -0.2), [1.5, 1.7, 1.5], '#c85a90', 'flesh'); this.part('ball', at(-edge, y + 0.95, 0.76), [0.8, 0.8, 0.5], glow, 'glow'); this.part('ball', at(-edge, y + 1.1, 0.98), [0.18, 0.5, 0.14], INK)
    } else if (turf === 'needles' && tall > 4) {
      this.part('tube', at(edge, low + 0.6, 0.6), [0.2, Math.min(7, tall - 0.8), 0.2], STEEL, 'plain', { yaw, roll: 0.1 }); this.part('ring', at(edge, low + 0.4, 0.6), [0.9, 0.2, 0], STEEL, 'plain', { yaw, tip: Math.PI / 2 })
    } else if (turf === 'redline' && tall > 3) {
      for (let i = 0; i < 5; i++) this.part('cone', at((i - 2) * wide * 0.18, high - 1.15 - 0.35 * (2 - Math.abs(i - 2)), 0.3), [0.9, 0.9, 0.2], i % 2 ? trim : '#ff3b6a', 'glow', { yaw, top: 0, roll: Math.PI })
    } else if (turf === 'crown' && tall > 4) {
      // Hooks, in use.
      this.part('box', at(edge, high - 0.9, 0.9), flat(0.2, 0.2, 1.8), INK); this.part('ball', at(edge, high - 3.4, 1.5), [0.95, 2.3, 0.8], '#c03a4a', 'flesh', { yaw }); this.part('cone', at(edge, high - 1.6, 1.5), [0.22, 0.8, 0.22], BONE, 'plain', { top: 0.6 })
    }
    // Boxes that hum: every third window has one.
    if (roll > 0.4 && tall > 4.5) for (let i = 0; i < 2; i++) this.part('box', at(this.rnd(-0.34, 0.34) * wide, low + this.rnd(0.12, 0.75) * tall, 0.3), flat(1.05, 0.72, 0.62), this.pick([STEEL, '#c9bba0', RUST]), 'shutter')
  }

  /** An ordinary building on its lot: shops below, home or office above, something on the roof. */
  building({ block, at: [x, z], size: [w, d], steps, faces: turns, roof, boxes, hung }: Lot) {
    const faces = turns.map(turn => turn * EAST as Face)
    const turf = turfAt(...block), { walls, trim, glow, street, middle, top } = TURFS[turf], paint = this.pick(walls), base = 6.4
    this.wall([x, 0, z], [w, base, d], mix(this.pick(walls), INK, 0.18), this.pick(street))
    this.part('box', [x, base, z], [w + 0.5, 0.45, d + 0.5], this.random() < 0.5 ? trim : mix(paint, INK, 0.5), this.random() < 0.5 ? 'glow' : 'plate')
    let y = base + 0.45, tw = w - 0.4, td = d - 0.4
    steps.forEach((h, i) => {
      // The higher, the better kept: money rises, and everything else runs down.
      const last = i === steps.length - 1, rich = last && y + h > 24, look = this.pick(rich ? top : middle)
      this.wall([x, y, z], [tw, h, td], rich ? mix(paint, '#ffe0c0', 0.24) : paint, look)
      for (const yaw of faces) this.dress(x, z, (Math.round(Math.cos(yaw)) ? td : tw) / 2, yaw, Math.round(Math.cos(yaw)) ? tw : td, y, y + h, turf)
      y += h
      this.part('box', [x, y, z], [tw + 0.45, 0.5, td + 0.45], rich ? BRASS : this.pick([mix(paint, INK, 0.45), trim, '#6a5a80']), 'plate')
      y += 0.5
      if (!last) { tw *= 0.74; td *= 0.74 }
    })
    this.roofThings(x, y, z, tw, td, turf, { roof, ...(boxes ? { boxes } : {}) })
    for (const yaw of faces) {
      const along = yaw === NORTH || yaw === SOUTH, wide = along ? w : d, half = (along ? d : w) / 2
      if (wide >= 15) for (const s of [-1, 1]) this.front(x + (along ? s * wide / 4 : 0), z + (along ? 0 : s * wide / 4), half, yaw, wide / 2, turf)
      else this.front(x, z, half, yaw, wide, turf)
    }
    for (const [kind, turn, a, b] of hung) {
      const yaw = turn * EAST as Face, half = (yaw === NORTH || yaw === SOUTH ? d : w) / 2 - 0.2
      if (kind === 'screen') this.mounted(x, z, half, yaw, a, b); else this.blade(x, z, half, yaw, a, 7.6, turf, b)
    }
    return { y, glow }
  }
}

const FOUR = [NORTH, EAST, SOUTH, WEST] as const
/** Shops all round the foot of something big, and bills in the gaps between them. */
function skirt(b: Builder, x: number, z: number, half: number, apart: number, width: number, turf: (yaw: Face, s: number) => Turf) {
  for (const yaw of FOUR) {
    const [ox, oz] = out(yaw)
    for (const s of [-1, 1]) b.front(x + Math.abs(oz) * s * apart, z + Math.abs(ox) * s * apart, half, yaw, width, turf(yaw, s))
    if (apart * 2 - Math.min(width - 0.8, 8.4) > 1.1) b.bills(x + ox * half, 1.75, z + oz * half, yaw, 2, 1.5)
  }
}

/** Slim Tower: where the city was made leaner, and its mascot, who is not well. */
function slimTower(b: Builder) {
  const x = -23, z = 23, w = 22
  b.wall([x, 0, z], [w, 7, w], '#8fae9c', 'stone')
  b.part('box', [x, 7, z], [w + 0.8, 0.6, w + 0.8], '#ff299e', 'glow')
  b.wall([x, 7.6, z], [w - 0.6, 27, w - 0.6], MINT, 'deco')
  b.part('box', [x, 34.6, z], [w + 0.4, 0.8, w + 0.4], BRASS, 'plate')
  b.wall([x, 35.4, z], [16, 20, 16], mix(MINT, '#ffffff', 0.2), 'deco')
  b.part('box', [x, 55.4, z], [17, 0.8, 17], BRASS, 'plate')
  // The head looks south-east, over the crossing.
  const yaw = Math.PI * 0.75, y = 56.2, skin = '#c9e8c4', [fx, fz] = [Math.sin(yaw), Math.cos(yaw)], [rx, rz] = [Math.cos(yaw), -Math.sin(yaw)]
  const on = (side: number, up: number, ahead: number): Vec3 => [x + rx * side + fx * ahead, y + up, z + rz * side + fz * ahead]
  b.solid([x, y + 1, z], [12.5, 11.5, 12.5])
  b.lamp([x + fx * 17, y + 3, z + fz * 17], '#ffd0f0', 300)
  b.sculpt('slimmy', [x, y, z], yaw, 1, skin, () => {
    b.part('ball', [x, y, z], [17, 14, 15], skin, 'plain', { yaw })
    // A smile that was paid for by the tooth.
    b.part('ball', on(0, 1.6, 4.4), [11.5, 5, 7.4], INK, 'plain', { yaw })
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3; b.part('box', on(Math.sin(a) * 6.1, 3.2 + Math.abs(i - 3) * 0.24, 1.6 + Math.cos(a) * 6.1), [1.6, 2.5, 0.7], i === 5 ? BRASS : BONE, 'plain', { yaw: yaw + a }) }
    for (const s of [-1, 1]) {
      // One eye still sells it. The other is on its way down.
      const drop = s > 0 ? 0 : -3.4
      b.part('ball', on(s * 3.6, 7 + drop, 5.2), [4.6, 4.8, 3.4], '#fff8e0', 'plain', { yaw }); b.part('ball', on(s * 3.6, 8 + drop, 6.8), [1.7, 2.4, 0.8], INK, 'plain', { yaw })
      b.part('box', on(s * 3.6, 12.2 + (s < 0 ? 0.8 : 0), 5.4), [4.4, 0.8, 1], '#2f5a4a', 'plain', { yaw, roll: s * 0.22 })
    }
    b.part('drip', on(-3.6, 6.4, 6.6), [3.4, 7.5, 0.6], SLIME, 'goo', { yaw }); b.part('drip', on(2.4, 13, 4.4), [8, 5.6, 1.4], SLIME, 'goo', { yaw }); b.part('drip', on(0, 2.4, 8), [6, 5.2, 0.5], SLIME, 'goo', { yaw })
    // The scissors he did it with, open over his head like a pair of ears.
    for (const s of [-1, 1]) { b.part('ring', on(s * 5.4, 13.2, -1.5), [4.4, 1.1, 0], '#ff299e', 'plain', { yaw, tip: Math.PI / 2 }); b.part('box', on(s * 3.2, 9.4, -1.5), [0.9, 4, 0.7], STEEL, 'plate', { yaw, roll: -s * 0.7 }) }
  })
  b.mounted(x, z, w / 2 - 0.3, SOUTH, 10, 20, 0, true)
  b.mounted(x, z, w / 2 - 0.3, EAST, 10, 20, 0, true)
  b.mounted(x, z, w / 2 - 0.3, SOUTH, 23, 18, 0)
  b.mounted(x, z, w / 2 - 0.3, EAST, 23, 18, 0)
  b.mounted(x, z, 8, NORTH, 40, 14); b.mounted(x, z, 8, WEST, 40, 14)
  for (const yaw of [SOUTH, EAST] as const) { const [ox, oz] = out(yaw); b.ticker([x + ox * (w / 2 + 0.5), 8.6, z + oz * (w / 2 + 0.5)], yaw, w); b.drip(x, 35.3, z, w / 2 + 0.25, yaw, 9, 9, yaw === SOUTH ? 5 : -5); b.drip(x, 56, z, 8.6, yaw, 10, 13) }
  skirt(b, x, z, w / 2, 5.5, 11, () => 'chimera')
}

/** Gutter Glam: a department store for people who are going out tonight whatever happens. */
function gutterGlam(b: Builder) {
  const x = 23, z = 23, red = '#ff1f56'
  b.wall([x, 0, z], [22, 7, 22], '#a02a6a', 'stone')
  b.part('box', [x, 7, z], [22.8, 0.6, 22.8], '#ffd23f', 'glow')
  b.wall([x, 7.6, z], [21.4, 20, 21.4], '#d8488f', 'glass')
  b.part('box', [x, 27.6, z], [22, 0.7, 22], BRASS, 'plate')
  b.solid([x, 28.3, z], [12.5, 13, 12.5])
  b.sculpt('lipstick', [x, 28.3, z], Math.PI * 1.25, 1, red, () => {
    b.part('tube', [x, 28.3, z], [15, 7, 15], INK, 'plate'); b.part('tube', [x, 35, z], [13.2, 6.3, 13.2], BRASS, 'deco'); b.part('tube', [x, 41.3, z], [13.8, 0.8, 13.8], GILT, 'plate')
    b.part('tube', [x, 42.1, z], [10, 5, 10], red, 'flesh'); b.part('cone', [x, 47.1, z], [10, 5.6, 10], red, 'flesh', { top: 0.34, roll: 0.14 })
    for (const yaw of FOUR) b.part('drip', [x + out(yaw)[0] * 6.9, 42, z + out(yaw)[1] * 6.9], [7, 8 + yaw, 0.5], red, 'goo', { yaw })
  })
  b.lamp([x - 9, 40, z - 9], '#ff6a9a', 90)
  b.mounted(x, z, 10.7, WEST, 9.4, 19.5, 0, true)
  b.mounted(x, z, 10.7, SOUTH, 9.4, 19.5, 0, true)
  b.mounted(x, z, 10.7, NORTH, 10, 16); b.mounted(x, z, 10.7, EAST, 10, 16)
  for (const yaw of [SOUTH, WEST] as const) { const [ox, oz] = out(yaw); b.ticker([x + ox * 11.4, 22.3, z + oz * 11.4], yaw, 21); b.drip(x, 28.2, z, 11.1, yaw, 7, 5, yaw === SOUTH ? -5 : 5, red) }
  skirt(b, x, z, 11, 5.5, 11, (yaw, s) => yaw === NORTH || (yaw === EAST && s > 0) ? 'needles' : 'redline')
}

/** KSLM 66.6, The Ooze: the news, from something that never blinks. The client turns its iris. */
export const EYE = { at: [-23, 40.5, -23] as Vec3, radius: 6.5 }
function kslm(b: Builder) {
  const x = -23, z = -23
  b.wall([x, 0, z], [22, 7, 22], '#3f6f86', 'brick')
  b.part('box', [x, 7, z], [22.6, 0.6, 22.6], '#3fd0ff', 'glow')
  b.wall([x, 7.6, z], [20, 22, 20], '#4a78a0', 'flats')
  b.part('box', [x, 29.6, z], [21, 0.8, 21], RUST, 'plate')
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.part('box', [x + sx * 3.4, 30.4, z + sz * 3.4], [0.7, 4.4, 0.7], RUST)
  // Hollow underneath: there is a roof under the eye, and space between them.
  b.solid([x, 35.4, z], [9.4, 10, 9.4])
  b.sculpt('eye', EYE.at, 0, EYE.radius, '#fff0d8', () => {
    b.part('ball', [x, 34, z], [13, 13, 13], '#ffeccc', 'flesh')
    b.part('ring', [x, 40.3, z], [13.2, 0.7, 0], STEEL, 'plate'); b.part('ring', [x, 36.6, z], [11, 0.6, 0], STEEL, 'plate')
  })
  b.part('tube', [x, 46.8, z], [0.4, 9, 0.4], STEEL, 'plain', { top: 0.3 }); b.part('ball', [x, 55.4, z], [1, 1, 1], '#ff3b5c', 'glow')
  for (const h of [49, 51.4, 53.4]) b.part('ring', [x, h, z], [(56 - h) * 0.7, 0.14, 0], '#ff3b5c', 'glow')
  b.lamp([x + 12, 44, z + 12], '#e8ffb0', 90)
  for (const yaw of FOUR) { const [ox, oz] = out(yaw); b.ticker([x + ox * 10.6, 31.1, z + oz * 10.6], yaw, 21, 1.6); b.drip(x, 30.3, z, 10.6, yaw, 6, 7, 6) }
  skirt(b, x, z, 11, 5.5, 11, (yaw, s) => yaw === WEST || (yaw === NORTH && s < 0) ? 'foundry' : 'undertow')
  b.mounted(x, z, 10, NORTH, 10, 17, 0, true); b.mounted(x, z, 10, EAST, 10, 17, 0, true)
}

/** White, gilded, scrubbed twice a day, and none of it for you: a cabin on a thread that goes up through the smog. */
function serviceLift(b: Builder) {
  const { at: [x, , z], size: w, high: h } = LIFT, k = w / 2
  b.part('box', [x, 0, z], [w + 0.5, 0.07, w + 0.5], GILT); b.part('box', [x, 0.07, z], [w - 0.2, 0.02, w - 0.2], '#c0203a')
  b.wall([x, 0.07, z - k + 0.08], [w, h, 0.16], CLEAN)
  for (const s of [-1, 1]) { b.wall([x + s * (k - 0.08), 0.07, z - 0.08], [0.16, h, w - 0.16], CLEAN); b.part('box', [x + s * (k + 0.01), 0.5, z], [0.04, 0.08, w - 0.3], GILT); b.part('box', [x + s * (k + 0.01), 2.4, z], [0.04, 0.08, w - 0.3], GILT); b.part('tube', [x + s * (k - 0.06), 0, z + k + 0.02], [0.2, h + 0.1, 0.2], GILT) }
  b.part('box', [x, 2.6, z + k - 0.05], [w - 0.3, 0.5, 0.12], CLEAN); b.part('box', [x, 2.5, z + k], [w - 0.3, 0.08, 0.14], '#ffe9a8', 'glow')
  // Light from above, on the inside, and a panel with one button.
  b.part('box', [x, h - 0.06, z], [w - 0.4, 0.06, w - 0.4], '#fff6da', 'glow'); b.part('box', [x, 1.05, z - k + 0.18], [0.3, 0.5, 0.05], GILT); b.part('ball', [x, 1.24, z - k + 0.22], [0.12, 0.12, 0.06], '#ffd23f', 'glow')
  b.part('box', [x, h + 0.07, z], [w + 0.4, 0.22, w + 0.4], GILT); b.part('cone', [x, h + 0.29, z], [w, 1.1, w], CLEAN, 'plain', { top: 0.12 }); b.part('ball', [x, h + 1.3, z], [0.5, 0.5, 0.5], '#ffe9a8', 'glow')
  b.solid([x, h, z], [w + 0.4, 0.5, w + 0.4])
  b.part('tube', [x, h + 1.6, z], [0.12, HEIGHTS.smog - h, 0.12], '#ffe9a8', 'glow')
  // A rope, so that people know what they are.
  for (const s of [-1, 1]) { b.part('tube', [x + s * 1.5, 0, z + k + 0.9], [0.1, 0.95, 0.1], GILT); b.part('ball', [x + s * 1.5, 0.92, z + k + 0.9], [0.17, 0.17, 0.17], GILT); b.part('tube', [x + s * 1.4, 0.72, z + k + 0.5], [0.07, 0.95, 0.07], '#c0203a', 'plain', { tip: Math.PI / 2 }) }
  b.lamp([x, 2.5, z + 0.4], '#fff0c8', 5); b.lamp([x, 3.2, z + 2.4], '#ffe2a0', 7)
}

/** The Sewer Sommelier's bar: tables in what passes for open air, and the last of the good drains. */
function sommelier(b: Builder) {
  const x = 27.5, z = -27.5, wine = '#7a2a5a'
  b.wall([x, 0, z], [13, 5.4, 13], '#5a8a7a', 'brick')
  b.part('box', [x, 5.4, z], [13.6, 0.5, 13.6], '#c8f040', 'glow')
  b.wall([x + 1, 5.9, z - 1], [9, 5, 9], '#4a7a8a', 'flats')
  b.part('box', [x + 1, 10.9, z - 1], [9.5, 0.4, 9.5], RUST, 'plate')
  // A bottle the size of a van, poured out over the corner.
  b.part('tube', [x - 1.4, 11.3, z + 1.2], [3, 4.6, 3], '#2f8a4a', 'plate'); b.part('cone', [x - 1.4, 15.9, z + 1.2], [3, 1.4, 3], '#2f8a4a', 'plate', { top: 0.36 }); b.part('tube', [x - 1.4, 17.2, z + 1.2], [1.1, 1.6, 1.1], BRASS, 'plate')
  for (const yaw of [NORTH, WEST] as const) { b.part('drip', [x - 1.4 + out(yaw)[0] * 0.6, 18.8, z + 1.2 + out(yaw)[1] * 0.6], [1.1, 6.6, 1], SLIME, 'goo', { yaw }); b.drip(x + 1, 11.3, z - 1, 4.75, yaw, 4.6, 4.4, yaw === NORTH ? 2 : -2) }
  for (let i = 0; i < 9; i++) {
    b.part('box', [x - 6 + i * 1.5, 3.3, z + 7.6], [1.5, 0.12, 2.5], i % 2 ? BONE : wine, 'plain', { tip: 0.24 })
    b.part('box', [x - 7.6, 3.3, z - 6 + i * 1.5], [1.5, 0.12, 2.5], i % 2 ? BONE : wine, 'plain', { yaw: WEST, tip: 0.24 })
  }
  for (const yaw of [NORTH, WEST] as const) {
    const [ox, oz] = out(yaw)
    b.plan.fronts.push({ at: [x + ox * 6.56, 1.65, z + oz * 6.56], yaw, width: 9, height: 3, turf: 'undertow', art: 1 })
    b.lamp([x + ox * 8, 3.6, z + oz * 8], '#d8ff9a', 14)
  }
  b.hoarding(x + 1, 11.3, z - 4.4, NORTH, 8)
  const table = (tx: number, tz: number, wide: number, top: string) => {
    b.sculpt('table', [tx, 0, tz], 0, wide, top, () => {
      b.part('tube', [tx, 0, tz], [0.75, 0.05, 0.75], INK)
      b.part('tube', [tx, 0.04, tz], [0.11, 0.66, 0.11], INK)
      b.part('tube', [tx, 0.7, tz], [wide, 0.06, wide], top)
    })
    b.solid([tx, 0, tz], [wide * 0.8, 0.74, wide * 0.8])
    // A bottle of the house drain, and two glasses nobody finished.
    b.part('tube', [tx + 0.1, 0.76, tz], [0.1, 0.24, 0.1], '#2f8a4a'); b.part('tube', [tx + 0.1, 1, tz], [0.04, 0.12, 0.04], '#2f8a4a')
    for (const s of [-1, 1]) { b.part('cone', [tx + s * 0.22, 0.86, tz + 0.12], [0.1, 0.12, 0.1], '#c8f040', 'glow', { top: 0.1, roll: Math.PI }); b.part('tube', [tx + s * 0.22, 0.76, tz + 0.12], [0.02, 0.1, 0.02], BONE) }
  }
  const chair = (cx: number, cz: number, yaw: number, color: string) => b.sculpt('chair', [cx, 0, cz], yaw, 1, color, () => {
    b.part('box', [cx, 0.43, cz], [0.44, 0.05, 0.44], color, 'plain', { yaw })
    b.part('box', [cx - Math.sin(yaw) * 0.21, 0.48, cz - Math.cos(yaw) * 0.21], [0.44, 0.5, 0.04], color, 'plain', { yaw })
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.part('box', [cx + Math.cos(yaw) * s * 0.19 + Math.sin(yaw) * t * 0.19, 0, cz - Math.sin(yaw) * s * 0.19 + Math.cos(yaw) * t * 0.19], [0.04, 0.44, 0.04], INK, 'plain', { yaw })
  })
  serviceLift(b)
  for (const [tx, tz, turn, shade] of [[24, -15.5, 0.3, wine], [30, -14, 1.1, '#5a8a2a'], [13.4, -25, 0.7, '#3f5a9a'], [14.6, -31, 2, '#8a3a4a']] as const) {
    table(tx, tz, 0.9, '#9a8a7a')
    for (const s of [0, 1]) chair(tx + Math.sin(turn + s * Math.PI) * 0.85, tz + Math.cos(turn + s * Math.PI) * 0.85, turn + (1 - s) * Math.PI, s ? '#c8f040' : '#ff8a5a')
    // A parasol over each of the small tables. It is for the drizzle, and shows it.
    b.sculpt('parasol', [tx, 0.7, tz], turn, 3, shade, () => {
      b.part('tube', [tx, 0.7, tz], [0.07, 1.9, 0.07], BONE)
      b.part('cone', [tx, 2.35, tz], [3, 0.7, 3], shade, 'plain', { top: 0.03, stripe: mix(shade, BONE, 0.7) })
    })
    b.lamp([tx, 2.2, tz], '#e8ff9a', 2)
  }
  for (const [px, pz] of [[11.6, -11.6], [33.6, -11.6], [11.6, -34.4]] as const) {
    b.part('tube', [px, 0, pz], [1.5, 0.7, 1.5], RUST, 'plate', { top: 1.15 })
    if (px === 11.6 && pz === -11.6) b.part('ball', [px, 0.45, pz], [1.5, 0.75, 1.5], '#7ab82a', 'flesh'); else b.weed(px, 0.6, pz, 1.5, 'needles')
    b.solid([px, 0, pz], [1.1, 0.9, 1.1])
  }
}

/** The Jaws: the Ironjaws' own steel smile, wide enough to fly through. */
function jaws(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [18, 8, 18], '#9a5a3a', 'plate')
  b.part('box', [x, 8, z], [18.8, 0.7, 18.8], '#ff8a2a', 'glow')
  b.wall([x, 8.7, z], [3, 2.2, 3], RUST, 'plate')
  const y = 16.4
  b.sculpt('jaws', [x, y, z], 0, 5.7, STEEL, () => {
    b.part('ring', [x, y, z], [11.4, 4, 0], '#9f9ac0', 'plate', { tip: Math.PI / 2 })
    for (const s of [-1, 1]) b.part('ring', [x, y, z + s * 1.2], [9.6, 1.5, 0], GUM, 'flesh', { tip: Math.PI / 2 })
    for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7 + 0.22; for (const s of [-1, 1]) b.part('cone', [x + Math.cos(a) * 3.7, y - 0.8 + Math.sin(a) * 3.7, z + s * 1.2], [0.95, 1.6, 0.7], i % 5 === 2 ? GILT : BONE, 'plain', { top: 0.1, roll: a + Math.PI / 2 }) }
  })
  // The ring is solid all the way round, and its middle is not.
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.solid([x + Math.cos(a) * 5.7, y - 1.5 + Math.sin(a) * 5.7, z], [3, 3, 3.2]) }
  for (const yaw of FOUR) b.drip(x, 8.7, z, 9.45, yaw, 6, 2.2, 4)
  b.lamp([x, 12, z + 9], '#ffb060', 60); b.lamp([x, 12, z - 9], '#ffb060', 60)
  skirt(b, x, z, 9, 4.5, 9, () => 'foundry')
}

/** The Incinerator: where the council sent everything extra. Still lit. */
function incinerator(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [21, 7, 21], '#4a3a68', 'stone')
  b.part('box', [x, 7, z], [21.8, 0.6, 21.8], '#ff4fd0', 'glow')
  b.wall([x, 7.6, z], [19, 26, 19], '#6a3f8a', 'brick')
  b.part('box', [x, 33.6, z], [20.4, 0.9, 20.4], '#ff4fd0', 'glow')
  // The flue is hollow: four walls round a floor of embers.
  b.part('tube', [x, 34.5, z], [19, 11, 19], '#3a2a4a', 'brick', { top: 0.62 })
  b.part('tube', [x, 45.45, z], [10.6, 0.12, 10.6], '#ff7a2b', 'glow')
  for (const [sx, sz, wx, wz] of [[-1, 0, 3, 15], [1, 0, 3, 15], [0, -1, 15, 3], [0, 1, 15, 3]] as const) {
    b.part('box', [x + sx * 5.6, 45, z + sz * 5.6], [wx * 0.62, 2.6, wz * 0.62], '#3a2a4a', 'plate')
    b.solid([x + sx * 6.4, 34.5, z + sz * 6.4], [wx, 13, wz])
  }
  b.solid([x, 34.5, z], [12, 11, 12])
  b.gate('crater', 'flames', [x, 47.6, z], [9.8, 1.8, 9.8])
  b.lamp([x, 48, z], '#ff7a2b', 60)
  // Four needles, for the crew that moved in underneath.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.part('cone', [x + sx * 8.6, 34.5, z + sz * 8.6], [2, 13, 2], STEEL, 'plate', { top: 0 }); b.part('ring', [x + sx * 8.6, 36, z + sz * 8.6], [2.6, 0.4, 0], '#ff4fd0', 'glow') }
  for (const yaw of FOUR) { b.mounted(x, z, 9.5, yaw, 11, 15); b.drip(x, 34.4, z, 10.3, yaw, 7, 8, -6, '#ff4fd0') }
  // The council had a good deal to say to these people in particular.
  for (const [yaw, sign] of [[WEST, 14], [SOUTH, 13], [EAST, 22]] as const) { const [ox, oz] = out(yaw); b.part('box', [x + ox * 9.6, 8.35, z + oz * 9.6], ox ? [0.3, 1.8, 7] : [7, 1.8, 0.3], '#2f5a4a', 'plate'); b.civic([x + ox * 9.78, 9.25, z + oz * 9.78], yaw, 6.8, sign) }
  skirt(b, x, z, 10.5, 5.2, 10.5, () => 'needles')
}

/** Brinewater Market: a street of butchers inside something that died there. */
function market(b: Builder, col: number, row: number) {
  const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2, long = x1 - x0 - 3
  for (const s of [-1, 1]) {
    const cz = z + s * 7.4
    b.wall([x, 0, cz], [long, 6.4, 8.4], s > 0 ? '#a8583a' : '#8a4a5a', 'brick')
    b.part('box', [x, 6.4, cz], [long + 0.5, 0.45, 8.8], '#ff5a3a', 'glow')
    for (let i = 0; i < 3; i++) {
      const w = long / 3, h = [[5.55, 10.97, 8.01], [5.45, 7.79, 7.65]][s > 0 ? 1 : 0]![i]!
      b.wall([x - long / 2 + w * (i + 0.5), 6.85, cz], [w - 0.7, h, 7.6], TURFS.foundry.walls[(i + (s > 0 ? 2 : 0)) % 5]!, (['flats', 'brick', 'plate'] as const)[(i + (s > 0 ? 1 : 0)) % 3]!)
      for (const yaw of [NORTH, SOUTH] as const) b.front(x - long / 2 + w * (i + 0.5), cz, 4.2, yaw, w, 'foundry')
    }
  }
  // Its ribs, its hide over them, and what hangs from its spine.
  for (let i = 0; i <= 6; i++) {
    const px = x - long / 2 + i * long / 6
    b.part('box', [px, 6.6, z], [0.5, 0.3, 6.6], BONE)
    for (const s of [-1, 1]) { b.part('tube', [px, 3.6, z + s * 3.1], [0.5, 3.2, 0.5], BONE, 'plain', { tip: s * -0.12, top: 0.8 }); b.part('cone', [px, 1.7, z + s * 2.86], [0.4, 2, 0.4], BONE, 'plain', { tip: Math.PI + s * 0.1, top: 0.1 }) }
    if (i % 2) { b.part('ball', [px, 4.6, z], [0.9, 2, 0.8], '#c03a4a', 'flesh'); b.part('cone', [px, 6.1, z], [0.16, 0.6, 0.16], STEEL, 'plain', { top: 1 }) } else b.part('ball', [px, 5.2, z], [0.8, 0.9, 0.8], '#ff7a4a', 'glow')
  }
  b.part('wedge', [x, 6.9, z], [6.8, 1.9, long], '#c87a8a', 'flesh', { yaw: EAST })
  b.solid([x, 6.6, z], [long, 1.9, 6.4])
  for (const s of [-1, 1]) {
    const gx = x + s * (long / 2 + 0.3)
    b.wall([gx, 5.7, z], [0.6, 2.6, 8], BONE)
    // A skull over each door, in no mood.
    b.part('ball', [gx + s * 0.4, 6.6, z], [2.6, 3.2, 3.6], BONE); for (const k of [-1, 1]) { b.part('ball', [gx + s * 1.45, 7.9, z + k * 0.85], [0.7, 0.9, 0.9], '#ff3b2b', 'glow'); b.part('cone', [gx + s * 0.4, 8.8, z + k * 1.7], [0.9, 2.6, 0.9], BONE, 'plain', { top: 0.05, tip: k * 0.7 }) }
  }
  b.lamp([x, 4.8, z], '#ff9a80', 40)
  // Shut for a grand re-opening that needs somebody with a light.
  for (const s of [-1, 1]) b.gate(s < 0 ? 'arcade-west' : 'arcade-east', 'paper', [x + s * (long / 2 + 0.3), 0, z], [0.4, 5.7, 6.4])
}

/** The Lungs of the City: a park, going by the sign. It breathes for everybody, and keeps a list. */
function park(b: Builder, col: number, row: number) {
  const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2
  b.part('tube', [x, 0, z], [6, 1.2, 6], '#8fae9c', 'stone'); b.solid([x, 0, z], [5, 1.2, 5])
  b.part('tube', [x, 1.2, z], [4, 1.6, 4], MINT, 'stone'); b.solid([x, 1.2, z], [3.4, 1.6, 3.4])
  // The founder: a stiff coat, a pair of shears, and what people have done to him since.
  const bronze = '#7ab09a'
  b.sculpt('statue', [x, 2.8, z], 0, 1, bronze, () => {
    for (const s of [-1, 1]) b.part('tube', [x + s * 0.5, 2.8, z], [0.8, 2.6, 0.8], bronze, 'plate', { roll: s * 0.05 })
    b.part('cone', [x, 4.6, z], [2.6, 3.6, 1.8], bronze, 'plate', { top: 0.62 }); b.part('ball', [x, 8, z], [1.35, 1.7, 1.35], bronze, 'plate')
    b.part('tube', [x + 1.5, 6.4, z + 0.3], [0.5, 2.6, 0.5], bronze, 'plate', { roll: 0.9 }); for (const s of [-1, 1]) b.part('box', [x + 2.8, 7.3, z + 0.3], [0.24, 2.4, 0.14], STEEL, 'plain', { roll: s * 0.2 })
    b.part('cone', [x, 9.4, z], [1.7, 2.2, 1.7], '#ff6a1f', 'plain', { top: 0.1 }); b.part('ring', [x, 9.9, z], [1.2, 0.34, 0], BONE)
    b.part('ring', [x, 7.7, z], [1.5, 0.6, 0], '#ff299e', 'plain'); b.part('box', [x + 0.5, 5.7, z + 0.95], [0.45, 2.3, 0.16], '#ff299e', 'plain', { roll: 0.12 })
    for (const s of [-1, 1]) { b.part('ball', [x + s * 0.32, 8.7, z + 0.56], [0.52, 0.52, 0.3], '#ffffff', 'glow'); b.part('ball', [x + s * 0.32 + 0.08, 8.72, z + 0.72], [0.2, 0.2, 0.1], INK) }
  })
  b.solid([x, 2.8, z], [2.6, 7, 1.6])
  for (const [sx, sz, size] of [[-1, -1, 1.7], [1, -1, 1.5], [-1, 1, 1.4], [1, 1, 1.8], [0, 1.15, 1.6], [1.1, 0.1, 1.35], [-1.15, 0, 1.75]] as const) { b.lungs(x + sx * 9, 0, z + sz * 9, size, sx + sz); b.lamp([x + sx * 7, 2, z + sz * 7], '#ff9fc0', 5) }
  // The bandstand: a roof on posts, low enough to miss from above.
  const bx = x - 5.5, bz = z + 6
  for (let i = 0; i < 6; i++) b.part('box', [bx + Math.cos(i * Math.PI / 3) * 2.2, 0, bz + Math.sin(i * Math.PI / 3) * 2.2], [0.18, 2.9, 0.18], BONE)
  b.part('cone', [bx, 2.9, bz], [5.6, 1.7, 5.6], '#3f8f8a', 'plate', { top: 0.05, stripe: '#c85a90' }); b.solid([bx, 2.9, bz], [4.6, 1.1, 4.6])
}

/** The Beautiful Catastrophe: Anarkiss under canvas, every night, uninsured. */
function bigTop(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [21, 12, 21], '#c02a4a', 'shutter')
  b.part('box', [x, 12, z], [21.8, 0.7, 21.8], '#ffd23f', 'glow')
  b.wall([x, 12.7, z], [15, 8, 15], '#e84a7a', 'deco'); b.solid([x, 20.7, z], [9, 2, 9])
  b.part('cone', [x, 14.4, z], [23, 5.4, 23], '#e8203f', 'plain', { top: 0.5, stripe: BONE }); b.part('cone', [x, 19.8, z], [11.6, 8.2, 11.6], '#e8203f', 'plain', { top: 0.06, stripe: BONE })
  b.part('tube', [x, 28, z], [0.3, 4.4, 0.3], STEEL); b.part('box', [x + 1.5, 30.6, z], [2.8, 1.6, 0.1], '#ff299e', 'glow', { roll: 0.08 })
  // A cannon through the roof, and somebody's boots.
  b.part('tube', [x + 5, 16.4, z + 4], [2, 7.4, 2], '#2a1a3a', 'plate', { roll: -0.6, tip: 0.3, top: 0.86 }); for (const s of [-1, 1]) b.part('tube', [x + 7.8 + s * 0.4, 22.6, z + 5.2], [0.5, 1.9, 0.5], '#5fe0e6', 'plain', { roll: s * 0.3 })
  // The marquee stands out over the pavement, with room to float underneath.
  b.wall([x - 12, 4.6, z], [4.4, 2.6, 12], INK)
  b.part('box', [x - 12, 4.4, z], [4.8, 0.2, 12.4], '#ffe9a8', 'glow')
  b.ticker([x - 14.3, 5.9, z], WEST, 11.6, 1.9)
  b.lamp([x - 12, 4.2, z], '#ffe9a8', 40); b.lamp([x - 12, 20, z], '#ff9a80', 90); b.lamp([x, 20, z + 14], '#ff9a80', 60)
  b.mounted(x, z, 10.5, NORTH, 5.6, 10); b.mounted(x, z, 10.5, SOUTH, 5.6, 10); b.mounted(x, z, 10.5, EAST, 2.6, 15)
  b.blade(x, z, 10.5, WEST, 8.6, 8, 'redline', 9); b.blade(x, z, 10.5, WEST, -8.6, 8, 'redline', 9)
}

/** The Shift Clock: it has been ten to five for six years. */
function shiftClock(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [16, 12, 16], '#9a5a40', 'brick')
  b.part('box', [x, 12, z], [16.8, 0.6, 16.8], RUST, 'plate')
  b.wall([x, 12.6, z], [8, 18, 8], '#b0703a', 'plate')
  for (const yaw of FOUR) {
    const [ox, oz] = out(yaw), face = (side: number, y: number, off: number): Vec3 => [x + ox * off + oz * side, y, z + oz * off - ox * side]
    b.part('tube', face(0, 24.2, 4.05), [5.4, 0.3, 5.4], '#ffd890', 'glow', { yaw, tip: Math.PI / 2 }); b.part('ring', face(0, 24.05, 4.1), [5.5, 0.6, 0], RUST, 'plate', { yaw, tip: Math.PI / 2 })
    b.part('box', face(-0.62, 24.1, 4.35), [0.26, 1.7, 0.1], INK, 'plain', { yaw, roll: -0.85 }); b.part('box', face(0.95, 24.0, 4.35), [0.3, 2.3, 0.1], INK, 'plain', { yaw, roll: 1.06 })
    b.front(x, z, 8, yaw, 12, 'foundry'); b.lamp(face(0, 24, 6), '#ffb060', 14); b.drip(x, 30.7, z, 4.05, yaw, 3.4, 3, -2)
  }
  b.part('box', [x, 30.6, z], [9, 0.6, 9], RUST, 'plate')
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.part('box', [x + sx * 3.5, 31.2, z + sz * 3.5], [1, 5, 1], RUST, 'plate'); b.solid([x + sx * 3.5, 31.2, z + sz * 3.5], [1, 5, 1]) }
  for (const yaw of FOUR) { const [ox, oz] = out(yaw); b.wall([x + ox * 3.8, 31.2, z + oz * 3.8], ox ? [0.4, 1.5, 6] : [6, 1.5, 0.4], RUST, 'plate') }
  b.part('cone', [x, 32.9, z], [2.8, 2.4, 2.8], BRASS, 'plate', { top: 0.45 })
  b.part('cone', [x, 36.2, z], [10.4, 8, 10.4], '#7a4a5a', 'plate', { top: 0.12 }); b.solid([x, 36.2, z], [7.4, 4, 7.4])
}

/** Splice Residences: two towers, one nervous system. The client beats its heart. */
export const HEART = { at: [23, 28.4, 86.4] as Vec3, height: 9 }
function splice(b: Builder, x: number, z: number) {
  b.wall([x, 0, z], [20, 7, 20], '#5a4a9a', 'stone')
  b.part('box', [x, 7, z], [20.8, 0.6, 20.8], '#4ff0e0', 'glow')
  for (const s of [-1, 1]) b.wall([x + s * 6.3, 7.6, z], [7, 34, 17], s > 0 ? '#5aa0b0' : '#6a7ac0', 'glass')
  // A bridge between them, a roof over both, and what they share hung in the gap.
  b.wall([x, 21, z], [6, 3, 9], GUM, 'flesh')
  b.part('box', [x, 41.6, z], [20.4, 0.9, 17.8], '#4ff0e0', 'glow'); b.solid([x, 41.6, z], [20, 0.9, 17.4])
  for (const s of [-1, 1]) for (const [y, roll, wide] of [[12, 0.9, 0.7], [18, 0.6, 0.9], [33, -0.7, 0.8], [36.5, -0.95, 0.6], [15, 0.4, 0.5]] as const) b.part('tube', [x + s * 1.9, y, z - 8], [wide, 4.4, wide], '#d84a70', 'flesh', { roll: s * roll, top: 0.7 })
  b.lamp([x, 28, z - 11], '#ff5a80', 50)
  for (const s of [-1, 1]) { b.part('ball', [x + s * 6.3, 42.4, z], [5, 4, 7], GUM, 'flesh'); b.part('ball', [x + s * 6.3, 43.6, z - 3], [2, 2, 1.4], '#4ff0e0', 'glow') }
  skirt(b, x, z, 10, 5, 10, () => 'chimera')
  b.mounted(x, z, 9.8, EAST, 12, 14); b.mounted(x, z, 9.8, WEST, 12, 14)
  for (const s of [-1, 1]) b.gate(s < 0 ? 'shield-south' : 'shield-north', 'flames', [x, 24, z + s * 4.2], [5.6, 17.6, 0.5])
}

/** Block letters for the hillside, as strokes [x, y, width, height, lean] in a box one wide and one high. */
const STROKES: Record<string, readonly [number, number, number, number, number?][]> = {
  S: [[0.5, 0.9, 0.9, 0.2], [0.15, 0.7, 0.24, 0.4], [0.5, 0.5, 0.9, 0.2], [0.85, 0.3, 0.24, 0.4], [0.5, 0.1, 0.9, 0.2]],
  L: [[0.15, 0.5, 0.24, 1], [0.55, 0.1, 0.8, 0.2]],
  I: [[0.5, 0.5, 0.26, 1], [0.5, 0.92, 0.7, 0.16], [0.5, 0.08, 0.7, 0.16]],
  M: [[0.12, 0.5, 0.22, 1], [0.88, 0.5, 0.22, 1], [0.33, 0.66, 0.2, 0.66, 0.42], [0.67, 0.66, 0.2, 0.66, -0.42]],
  E: [[0.15, 0.5, 0.24, 1], [0.55, 0.9, 0.8, 0.2], [0.5, 0.5, 0.7, 0.2], [0.55, 0.1, 0.8, 0.2]],
  C: [[0.15, 0.5, 0.24, 0.9], [0.52, 0.9, 0.8, 0.2], [0.52, 0.1, 0.8, 0.2]],
  T: [[0.5, 0.45, 0.26, 0.9], [0.5, 0.9, 1, 0.2]],
  Y: [[0.5, 0.25, 0.26, 0.5], [0.27, 0.72, 0.24, 0.6, 0.5], [0.73, 0.72, 0.24, 0.6, -0.5]],
  U: [[0.15, 0.5, 0.24, 1], [0.85, 0.5, 0.24, 1], [0.5, 0.1, 0.9, 0.2]],
  P: [[0.15, 0.5, 0.24, 1], [0.5, 0.9, 0.8, 0.2], [0.85, 0.7, 0.24, 0.5], [0.5, 0.48, 0.8, 0.2]],
  R: [[0.15, 0.5, 0.24, 1], [0.5, 0.9, 0.8, 0.2], [0.85, 0.72, 0.24, 0.45], [0.5, 0.52, 0.8, 0.2], [0.72, 0.22, 0.24, 0.52, 0.42]],
  F: [[0.15, 0.5, 0.24, 1], [0.55, 0.9, 0.8, 0.2], [0.48, 0.5, 0.65, 0.2]],
  A: [[0.27, 0.5, 0.24, 1.04, -0.24], [0.73, 0.5, 0.24, 1.04, 0.24], [0.5, 0.36, 0.5, 0.18]],
  O: [[0.15, 0.5, 0.24, 0.9], [0.85, 0.5, 0.24, 0.9], [0.5, 0.9, 0.8, 0.2], [0.5, 0.1, 0.8, 0.2]],
}
/** `y` is the letter's foot. */
function letter(b: Builder, name: string, x: number, y: number, z: number, height: number, color: string, deep: number, turn = 0) {
  const wide = height * 0.62, c = Math.cos(turn), s = Math.sin(turn)
  for (const [sx, sy, sw, sh, lean = 0] of STROKES[name]!) { const u = (sx - 0.5) * wide, v = (sy - 0.5) * height; b.part('box', [x + u * c - v * s, y + height / 2 + u * s + v * c - sh * height / 2, z], [sw * wide, sh * height, deep], color, 'glow', { roll: turn + lean }) }
}
function hillSign(b: Builder) {
  const { at: [x, y, z], letters, height, pitch } = HILL_SIGN, wide = height * 0.62
  ;[...letters].forEach((name, i) => {
    if (name === ' ') return
    const lx = x + (i - (letters.length - 1) / 2) * pitch, ly = y + Math.sin(i * 1.7) * 0.8, added = i === 4
    // Nine letters by the council. One by everybody else, out of whatever was lying about.
    letter(b, name, lx, ly + (added ? 0.9 : 0), z - (added ? 0.8 : 0), height * (added ? 1.12 : 1), added ? '#c8ff1f' : '#ffe6c8', 1.1, added ? 0.13 : 0)
    if (added) { b.lamp([lx, ly + 6, z - 6], '#c8ff1f', 160); for (const [dx, up, long] of [[-2.6, 13.6, 9], [1.4, 14.6, 5], [1.6, 7.6, 4], [1.4, 2.6, 6]] as const) b.part('drip', [lx + dx, ly + up, z - 1.5], [2.6, long, 0.4], SLIME, 'goo', { yaw: SOUTH }) }
    for (const s of [-1, 1]) b.part('box', [lx + s * wide * 0.33, ly - 7, z + 1.4], [0.5, height + 6, 0.5], added ? RUST : STEEL, 'plain', { tip: -0.12, roll: added ? s * 0.12 : 0 })
  })
}

/** The monorail's beam and legs, and the council's name over every street that leaves the crossing. The train itself moves, so the client draws it. */
function monorail(b: Builder) {
  const { half, height, corner } = RAIL, straight = (half - corner) * 2, beam = '#7a6a8a'
  for (const s of [-1, 1]) {
    b.part('box', [s * half, height, 0], [1, 0.9, straight], beam, 'plate'); b.solid([s * half, height, 0], [1, 0.9, straight])
    b.part('box', [0, height, s * half], [straight, 0.9, 1], beam, 'plate'); b.solid([0, height, s * half], [straight, 0.9, 1])
    for (const t of [-1, 1]) for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 8, cx = s * (half - corner), cz = t * (half - corner)
      b.part('box', [cx + s * Math.sin(a) * corner, height, cz + t * Math.cos(a) * corner], [corner * 0.42, 0.9, 1], beam, 'plate', { yaw: s * t * a })
    }
    for (const t of [-30, -15, 15, 30]) {
      b.part('box', [s * half, 0, t], [0.9, height, 0.9], RUST, 'plate'); b.solid([s * half, 0, t], [0.9, height, 0.9])
      b.part('box', [t, 0, s * half], [0.9, height, 0.9], RUST, 'plate'); b.solid([t, 0, s * half], [0.9, height, 0.9])
      // Whatever stands still here gets pasted on.
      b.bills(s * (half - 0.46), 1.7, t, s > 0 ? WEST : EAST, 1, 1.2); b.bills(t, 1.7, s * (half - 0.46), s > 0 ? SOUTH : NORTH, 1, 1.2); b.bills(t, 1.75, s * (half + 0.46), s > 0 ? NORTH : SOUTH, 1, 1.2)
      if (t > 0) { b.part('drip', [s * (half - 0.5), height + 0.7, t * 0.6], [2.4, 3, 0.2], SLIME, 'goo', { yaw: s > 0 ? WEST : EAST }); b.part('drip', [t * 0.7, height + 0.7, s * (half - 0.5)], [2.4, 3, 0.2], SLIME, 'goo', { yaw: s > 0 ? SOUTH : NORTH }) }
    }
  }
  // North, east, south, west: the side that faces the crossing first.
  FOUR.forEach((yaw, i) => {
    const [ox, oz] = out(yaw), wide = 13, high = wide / 4, y = height - high - 0.15
    b.part('box', [ox * half, y - 0.12, oz * half], ox ? [0.4, high + 0.24, wide + 0.3] : [wide + 0.3, high + 0.24, 0.4], '#2f5a4a', 'plate')
    for (const s of [-1, 1]) b.part('box', [ox * half + oz * s * 5.4, height - 0.3, oz * half + ox * s * 5.4], [0.3, 0.5, 0.3], RUST)
    b.civic([ox * (half - 0.23), y + high / 2, oz * (half - 0.23)], [SOUTH, WEST, NORTH, EAST][i]!, wide, i)
    b.civic([ox * (half + 0.23), y + high / 2, oz * (half + 0.23)], yaw, wide, i + 4)
    b.lamp([ox * (half - 3.4), y + 1, oz * (half - 3.4)], '#e8ffd0', 16)
  })
}

function streetThings(b: Builder) {
  const lamp = (x: number, z: number, color: string, i: number) => {
    // Every other one was saved. Somebody has put something else on those.
    const lit = i % 2 === 0
    b.part('tube', [x, 0, z], [0.2, 5, 0.2], INK, 'plain', { top: 0.6 })
    b.part('ball', [x, 4.8, z], [0.8, 0.8, 0.8], lit ? color : i % 3 ? BONE : GUM, lit ? 'glow' : 'flesh')
    if (lit) b.lamp([x, 4.4, z], color, 14); else if (i % 3) b.part('ball', [x + 0.1, 4.95, z - 0.28], [0.34, 0.4, 0.3], INK)
  }
  for (let t = -100, i = 0; t <= 100; t += 14, i++) {
    if (Math.abs(t) < 13) continue
    for (const s of [-1, 1]) {
      // None on the bar's own corner: it would stand in front of the big screens.
      if (!(s === 1 && t === -16)) lamp(s * 9.2, t, i % 4 ? '#d8ff6a' : '#ff8fd8', i + (s > 0 ? 1 : 0))
      if (!(s === -1 && t === 24)) lamp(t, s * 9.2, i % 4 ? '#ffb46a' : '#8fe8ff', i + (s > 0 ? 0 : 1))
    }
    // Parking meters. Do not make eye contact.
    for (const s of [-1, 1]) for (const [mx, mz, yaw] of [[s * 9, t + 5, s > 0 ? WEST : EAST], [t + 5, s * 9, s > 0 ? SOUTH : NORTH]] as const) {
      if (Math.abs(t + 5) < 14 || Math.abs(Math.abs(t + 5) - RAIL.half) < 3) continue
      const [ox, oz] = out(yaw)
      b.part('tube', [mx, 0, mz], [0.09, 1.15, 0.09], STEEL); b.part('ball', [mx, 1.05, mz], [0.36, 0.5, 0.3], '#5a5578', 'plate', { yaw }); b.part('ball', [mx + ox * 0.1, 1.3, mz + oz * 0.1], [0.22, 0.16, 0.16], '#ff3b2b', 'glow', { yaw })
    }
  }
  // Machines stand against the walls, in twos and threes: teeth, loans, warm milk.
  for (const [x, z, onX] of VENDING) {
    for (let k = 0; k < 2; k++) { const px = x + (onX ? k * 1.05 : 0), pz = z + (onX ? 0 : k * 1.05); b.part('box', [px, 0, pz], [0.95, 1.95, 0.8], b.pick(['#c02a4a', '#3f6fa0', '#c9bba0', '#6a9a2a']), 'plate'); b.part('box', [px, 0.8, pz], [0.7, 0.95, 0.86], b.pick(['#e8ffb0', '#ffc0e0', '#b0f4ff']), 'glow') }
    b.solid([x + (onX ? 0.5 : 0), 0, z + (onX ? 0 : 0.5)], [onX ? 2 : 0.8, 1.95, onX ? 0.8 : 2])
    b.lamp([x, 1.2, z], '#e8ffb0', 3)
  }
  // Prime Cuts, the Meat Exchange's greeter, waves from three corners of the crossing. It is one person's job to mean it.
  for (const [x, z, yaw] of [[-12.4, 12.4, 2.36], [12.4, 12.4, -2.36], [-12.4, -12.4, 0.79]] as const) {
    b.solid([x, 0, z], [1.7, 4, 1.7])
    const pig = '#f08aa0', c = Math.cos(yaw), s = Math.sin(yaw), on = (side: number, up: number, ahead: number): Vec3 => [x + c * side + s * ahead, up, z - s * side + c * ahead]
    b.sculpt('waver', [x, 0, z], yaw, 1, pig, () => {
      b.part('tube', [x, 0, z], [2, 0.7, 2], '#5a1420', 'plate'); b.part('ball', [x, 0.5, z], [2, 2.3, 1.8], '#fff0dc', 'plain', { yaw }); b.part('ball', on(0, 0.85, 0.42), [1.5, 1.5, 1.2], '#c02a3a', 'plain', { yaw })
      b.part('ball', [x, 2.3, z], [1.9, 1.7, 1.7], pig, 'plain', { yaw }); b.part('ball', on(0, 2.75, 0.75), [0.85, 0.6, 0.6], '#e06a86', 'plain', { yaw })
      for (const k of [-1, 1]) { b.part('ball', on(k * 0.2, 2.95, 1.02), [0.14, 0.24, 0.12], INK, 'plain', { yaw }); b.part('ball', on(k * 0.46, 3.2, 0.62), [0.42, 0.46, 0.3], '#fffbe8', 'glow', { yaw }); b.part('ball', on(k * 0.46, 3.32, 0.76), [0.13, 0.16, 0.1], INK, 'plain', { yaw }); b.part('cone', on(k * 0.72, 3.6, 0), [0.7, 0.7, 0.3], pig, 'plain', { yaw, top: 0, roll: -k * 0.5 }) }
      b.part('tube', on(0, 3.95, 0), [1, 0.5, 1], '#fff0dc', 'plain', { yaw, top: 1.3 })
      b.part('tube', on(0.95, 2.1, 0), [0.5, 1.6, 0.5], pig, 'plain', { yaw, roll: -0.2 }); b.part('box', on(1.12, 3.6, 0), [0.7, 0.95, 0.1], '#c9d0e0', 'plain', { yaw, roll: -0.2 })
    })
  }
}
/** Where they stand: x, z, and whether the second is to the east of the first or to the north. */
const VENDING: readonly [number, number, boolean][] = [[99.25, -70.30, true], [47.70, 65.46, false], [-104.30, -94.95, false], [70.30, 55.94, false], [-11.70, 63.83, false], [104.30, -50.66, false], [-83.70, 65.82, false], [11.70, -99.46, false], [-54.35, -83.70, true], [95.78, 104.30, true], [34.30, 94.10, false], [104.30, 97.17, false], [-20.09, -70.30, true], [92.25, 11.70, true], [-70.30, -56.65, false], [-15.84, -11.70, true], [99.04, -47.70, true], [88.84, 83.70, true], [-11.70, -67.90, false], [-20.65, 47.70, true], [-70.30, 21.52, false], [-34.30, -58.36, false], [-70.30, 15.99, false], [-104.30, -23.02, false], [70.30, 100.32, false]]

/** What shuts the city in: the tip, its gulls, and the dome that nobody will say who built. */
function hills(b: Builder) {
  for (let i = 0; i < 26; i++) {
    const a = i * Math.PI * 2 / 26 + 0.1, r = 205 + Math.sin(i * 2.3) * 16, north = Math.max(0, Math.cos(a)) ** 3
    const w = b.rnd(78, 118), h = b.rnd(34, 56) + north * 44, x = Math.sin(a) * r, z = Math.cos(a) * r
    b.part('ball', [x, -h * 0.52, z], [w, h, w * 0.8], b.pick(['#5a3f72', '#6a3f78', '#4a3a70', '#73466a']), 'stone', { yaw: a })
    // Slum towers on the tip, leaning on one another.
    if (north < 0.6) for (let k = 0; k < 2; k++) { const s = (k - 0.5) * 26 + b.rnd(-6, 6), t = b.rnd(26, 62), wide = b.rnd(9, 15); b.part('box', [x * 0.93 + Math.cos(a) * s, h * 0.18, z * 0.93 - Math.sin(a) * s], [wide, t, wide], b.pick(['#5a4a94', '#7a3f84', '#3f5a90', '#8a3f64']), b.pick(['flats', 'flats', 'deco', 'glass'] as const), { yaw: a + b.rnd(-0.3, 0.3), roll: b.rnd(-0.07, 0.07) }) }
  }
  b.part('ball', [0, -44, 196], [190, 98, 92], '#5a3f6a', 'stone')
  // The dome, full, with a crack in it.
  const x = -92, z = 176, wide = 74
  b.part('tube', [x, 6, z], [wide * 0.96, 22, wide * 0.96], '#4a3a6a', 'plate', { top: 0.94 }); b.part('ball', [x, 28 - wide * 0.44, z], [wide, wide * 0.88, wide], '#b6f02a', 'goo')
  for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; b.part('drip', [x + Math.sin(a) * wide * 0.485, 31, z + Math.cos(a) * wide * 0.485], [wide * 0.3, 14 + (i * 5 % 4) * 5, 1.6], SLIME, 'goo', { yaw: a }) }
  b.part('ring', [x, 27, z], [wide * 1.01, 2.4, 0], '#8a83a6', 'plate')
  b.lamp([x + 34, 48, z - 44], '#b6ff2a', 4200)
}

/** The Critics' Circle: a lane with two hard seats at the end of it, and a roof so that nobody drops in. */
function criticsCircle(b: Builder, col: number, row: number) {
  const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2, long = x1 - x0 - 3
  for (const s of [-1, 1]) {
    b.wall([x, 0, z + s * 7], [long, 7, 8.6], s > 0 ? '#7a3a5a' : '#8a3048', 'brick')
    b.part('box', [x, 7, z + s * 7], [long + 0.6, 0.6, 9], '#ffd23f', 'glow')
    b.wall([x + s * 3, 7.6, z + s * 7], [long - 7, 9 + s * 3, 7.4], s > 0 ? '#c04a6a' : '#a83a78', 'deco')
    b.front(x - 5.2, z + s * 7, 4.3, s > 0 ? NORTH : SOUTH, 10, 'redline'); b.front(x + 5.2, z + s * 7, 4.3, s > 0 ? NORTH : SOUTH, 10, 'redline')
  }
  b.wall([x, 6.2, z], [long, 0.8, 5.6], '#3a2a4a', 'plate')
  b.wall([x + long / 2 - 0.6, 0, z], [1.2, 6.2, 5.6], '#a02a4a', 'shutter')
  // The box they sit in, red velvet, over the prize.
  const bx = x + long / 2 - 2
  b.wall([bx, 2.7, z], [1.7, 0.9, 5.2], '#c8283a', 'flesh'); b.part('box', [bx - 0.9, 3.55, z], [0.2, 0.16, 5.3], '#ffd23f', 'glow')
  for (const s of [-1, 1]) {
    const skin = s > 0 ? '#7fc04a' : '#c07ad0'
    b.part('ball', [bx, 3.3, z + s * 1.3], [0.95, 1.2, 0.95], INK); b.part('ball', [bx - 0.05, 4.3, z + s * 1.3], [0.66, 0.74, 0.66], skin, 'flesh')
    b.part('tube', [bx, 4.92, z + s * 1.3], [0.9, 0.14, 0.9], s > 0 ? '#e8303f' : '#5fe0e6'); b.part('box', [bx - 0.36, 4.62, z + s * 1.3], [0.08, 0.13, 0.6], INK)
    b.plan.critics.push([bx - 1.15, 4.1, z + s * 1.3])
  }
  b.part('box', [x - long / 2 - 0.1, 5.1, z], [0.3, 1.5, 5.4], INK); b.solid([x - long / 2 - 0.1, 5.1, z], [0.3, 1.5, 5.4])
  b.ticker([x - long / 2 - 0.3, 5.85, z], WEST, 5.3, 1)
  for (let i = 0; i < 4; i++) { b.lamp([x - 8 + i * 5, 4.6, z], i % 2 ? '#ff9fd0' : '#c8ff6a', 34); b.part('box', [x - 8 + i * 5, 5.9, z], [0.5, 0.2, 5.2], i % 2 ? '#ff9fd0' : '#c8ff6a', 'glow') }
  return [bx - 1, 1.5, z] as Vec3
}

/** Superfamous: white, gold and spotless, on gold legs that are not, as far above all this as money goes. */
function heights(b: Builder) {
  const { at: [x, y, z], radius: r, terrace } = HEIGHTS, blue = '#8fd0ff'
  b.part('tube', [x, y, z], [r * 2, 5, r * 2], CLEAN, 'plain', { top: 1.04 }); b.part('tube', [x, y + 5, z], [r * 2.12, 1.6, r * 2.12], GILT, 'glow'); b.part('cone', [x, y - 13, z], [r * 1.86, 13, r * 1.86], '#e8d8b0', 'plain', { top: 1.06 })
  b.part('ring', [x, y - 1.4, z], [r * 2, 1.6, 0], '#ffe9a8', 'glow')
  // What it shows the people under it: gilding, and lights that are never off.
  for (const [k, w] of [[0.86, 1.1], [0.56, 0.8], [0.26, 0.8]] as const) b.part('ring', [x, y - 13.6, z], [r * 1.86 * k, w, 0], '#ffe9a8', 'glow')
  for (let i = 0; i < 6; i++) b.part('box', [x, y - 13.7, z], [r * 1.7, 0.7, 1.3], GILT, 'plain', { yaw: i * Math.PI / 6 })
  for (const [k, w] of [[0, 9], [1, 6], [2, 3]] as const) b.part('cone', [x, y - 17 - k * 3, z], [w, 3, w], k % 2 ? '#fff6da' : GILT, k % 2 ? 'glow' : 'plain', { top: 1.3 })
  for (const [dx, dz, w, h, color, look] of [[0, 4, 17, 92, CLEAN, 'glass'], [-19, 0, 13, 60, blue, 'glass'], [19, -2, 13, 68, '#ffd9ec', 'glass'], [-31, 9, 10, 40, CLEAN, 'glass'], [32, 8, 10, 44, blue, 'glass'], [-10, -17, 11, 38, '#ffeec0', 'glass'], [12, -18, 11, 32, CLEAN, 'glass'], [-25, -20, 8, 22, '#ffd9ec', 'glass'], [27, -21, 8, 24, '#ffeec0', 'glass']] as const) {
    b.part('tube', [x + dx, y + 6, z + dz], [w, h, w], color, look, { top: 0.8 }); b.part('cone', [x + dx, y + 6 + h, z + dz], [w * 0.8, w * 0.9, w * 0.8], GILT, 'plain', { top: 0.04 }); b.part('ball', [x + dx, y + 5.4 + h + w * 0.86, z + dz], [w * 0.2, w * 0.2, w * 0.2], '#fff6c0', 'glow')
  }
  // Its own name, facing nobody below in particular.
  const name = 'SUPERFAMOUS', pitch = 6.6
  ;[...name].forEach((c, i) => { const a = (i - (name.length - 1) / 2) * pitch; letter(b, c, x + a, y + 7.4, z - Math.sqrt(Math.max(0, (r - 1) ** 2 - a * a)) , 8.4, '#fff2c0', 0.9) })
  // Four legs down into the tip. The gold stops where the cleaning does.
  for (const [dx, dz] of [[-27, -14], [27, -14], [-24, 24], [24, 24]] as const) {
    b.part('tube', [x + dx, 92, z + dz], [7, y - 100, 7], GILT, 'plain', { top: 1.15 }); b.part('tube', [x + dx, 0, z + dz], [8, 92, 8], '#8a6a4a', 'plate', { top: 0.9 }); b.part('tube', [x + dx, 90.5, z + dz], [9, 1.4, 9], '#ffe9a8', 'glow')
    b.part('drip', [x + dx, 80, z + dz - 4.2], [7, 26, 0.6], '#7ab020', 'goo', { yaw: SOUTH })
  }
  // Where it all goes when they pull the chain.
  b.part('tube', [x + 38, y - 8, z - 24], [6, 14, 6], GILT, 'plain', { tip: 1.1, top: 1.2 }); b.part('drip', [x + 38, y - 3.4, z - 32], [7, 128, 2], SLIME, 'goo', { yaw: SOUTH }); b.part('drip', [x + 38, y - 3.4, z - 31], [7, 120, 1], SLIME, 'goo', { yaw: NORTH })
  // The terrace for visitors from below, on a golden arm, with a rail and a good view of the smog.
  const { at: [tx, ty, tz], width, depth } = terrace
  b.wall([tx, ty - 0.8, tz], [width, 0.8, depth], CLEAN); b.part('box', [tx, ty - 1.1, tz], [width + 0.6, 0.3, depth + 0.6], GILT, 'glow')
  b.part('cone', [tx, ty - 6, tz], [9, 5, 9], GILT, 'plain', { top: 1.5 }); b.part('tube', [tx, ty - 4, tz + 21], [2.6, 50, 2.6], GILT, 'plain', { tip: 1.15 })
  for (const s of [-1, 1]) {
    b.solid([tx + s * width / 2, ty, tz], [0.2, 1.05, depth]); b.part('box', [tx + s * width / 2, ty + 0.98, tz], [0.14, 0.08, depth], GILT); b.part('box', [tx, ty + 0.98, tz + s * depth / 2], [width, 0.08, 0.14], GILT)
    b.solid([tx, ty, tz + s * depth / 2], [width, 1.05, 0.2])
    for (let i = 0; i <= 8; i++) b.part('tube', [tx - width / 2 + i * width / 8, ty, tz + s * depth / 2], [0.09, 1, 0.09], CLEAN); for (let i = 1; i < 7; i++) b.part('tube', [tx + s * width / 2, ty, tz - depth / 2 + i * depth / 7], [0.09, 1, 0.09], CLEAN)
    b.part('tube', [tx + s * 7, ty, tz + 5.6], [1.1, 0.9, 1.1], CLEAN, 'plain', { top: 1.2 }); b.part('ball', [tx + s * 7, ty + 0.7, tz + 5.6], [1.5, 1.6, 1.5], '#7fdc8a')
  }
  // Inlay, and a carpet nobody has been sick on.
  for (let i = 0; i < 5; i++) b.part('box', [tx, ty, tz - 5.6 + i * 2.8], [width - 0.6, 0.015, 0.1], GILT)
  b.part('box', [HEIGHTS.table[0], ty, HEIGHTS.table[2]], [7.4, 0.02, 6.4], GILT); b.part('box', [HEIGHTS.table[0], ty + 0.02, HEIGHTS.table[2]], [7, 0.015, 6], '#5a8fd8'); b.part('box', [HEIGHTS.table[0], ty + 0.035, HEIGHTS.table[2]], [6.2, 0.01, 5.2], '#dcebff')
  // The board game's table, laid for people who were expected.
  const [gx, , gz] = HEIGHTS.table
  b.part('tube', [gx, ty, gz], [0.9, 0.06, 0.9], GILT); b.part('tube', [gx, ty + 0.05, gz], [0.16, 0.66, 0.16], GILT); b.part('tube', [gx, ty + 0.7, gz], [1.7, 0.06, 1.7], CLEAN); b.solid([gx, ty, gz], [1.3, 0.74, 1.3])
  for (const s of [-1, 1]) { b.part('box', [gx + s * 1.45, ty + 0.42, gz], [0.5, 0.08, 0.5], CLEAN); b.part('box', [gx + s * 1.68, ty + 0.48, gz], [0.07, 0.62, 0.5], GILT); for (const k of [-1, 1]) for (const j of [-1, 1]) b.part('tube', [gx + s * 1.45 + k * 0.2, ty, gz + j * 0.2], [0.05, 0.44, 0.05], GILT) }
  b.part('tube', [gx, ty + 0.7, gz + 1.7], [0.1, 2.4, 0.1], GILT); b.part('cone', [gx, ty + 2.9, gz + 0.6], [4.6, 0.9, 4.6], blue, 'plain', { top: 0.04, stripe: CLEAN })
  // The way back, for people who were not.
  const [hx, , hz] = HEIGHTS.hatch
  b.part('tube', [hx, ty, hz], [1.8, 0.05, 1.8], '#ff299e', 'glow'); b.part('tube', [hx, ty + 0.03, hz], [1.5, 0.05, 1.5], INK, 'plate')
}

/** Where the twelve glowing balls are. Not for reading before playing. */
function orbs(b: Builder, at: { doom: Vec3; dough: Vec3; ego: Vec3; clock: Vec3; shield: Vec3; park: Vec3; arcade: Vec3; critics: Vec3 }) {
  b.plan.orbs.push(
    [at.doom[0], 46.6, at.doom[2]], [at.dough[0], 16.4, at.dough[2]], [at.ego[0] - 12, 2.6, at.ego[2]], [at.clock[0] - 2, 32, at.clock[2] + 2],
    [at.shield[0], 30, at.shield[2] + 3], [at.park[0] - 5.5, 1.5, at.park[2] + 6], [at.arcade[0] - 7, 1.6, at.arcade[2]],
    [-23, 32.4, -23], HILL_BALL, at.critics, [-41, 7.6, -41 + 2],
    [33.7, 7, -28.5],
  )
}
/** The one on the hill, just where it was before the letters changed. */
const HILL_BALL: Vec3 = [HILL_SIGN.at[0] + HILL_SIGN.pitch * 3, HILL_SIGN.at[1] + 6.5, HILL_SIGN.at[2]]

/** The council's boards over the mouths of the alleys, a skip down each, and more paper. */
function alleys(b: Builder) {
  SKIPS.forEach(([x, z], i) => b.wall([x, 0, z], [1.3, 1.25, 0.9], ['#4f8a5a', '#5a6fb0', '#b8683a'][i % 3]!, 'plate'))
  const blocks = new Map<string, Lot[]>()
  for (const lot of LOTS) { const key = lot.block.join(','); blocks.set(key, [...blocks.get(key) ?? [], lot]) }
  for (const [key, lots] of blocks) {
    if (lots.length < 4) continue
    const [col, row] = key.split(',').map(Number) as [number, number], turf = turfAt(col, row)
    const west = lots.filter(l => l.faces.includes(-1)), south = lots.filter(l => l.faces.includes(2)), mx = Math.max(...west.map(l => l.at[0] + l.size[0] / 2)) + 1.3, mz = Math.max(...south.map(l => l.at[1] + l.size[1] / 2)) + 1.3
    const [x0, x1] = BLOCKS[col]!, [z0, z1] = BLOCKS[row]!, own = CIVIC.findIndex((sign, i) => i >= 8 && (sign.turf === turf || !sign.turf) && !b.plan.civic.some(c => c.sign === i))
    // On the side nearest the crossing, where people pass.
    const byX = Math.abs(x0 + x1) > Math.abs(z0 + z1), yaw: Face = byX ? (x0 + x1 > 0 ? WEST : EAST) : (z0 + z1 > 0 ? SOUTH : NORTH), [ox, oz] = out(yaw)
    const px = byX ? (ox > 0 ? x1 : x0) - ox * 2.3 : mx, pz = byX ? mz : (oz > 0 ? z1 : z0) - oz * 2.3
    if (own >= 0) {
      b.part('box', [px, 3.05, pz], ox ? [0.2, 1.3, 5] : [5, 1.3, 0.2], '#2f5a4a', 'plate'); b.civic([px + ox * 0.13, 3.7, pz + oz * 0.13], yaw, 4.8, own); b.lamp([px + ox * 1.4, 3.4, pz + oz * 1.4], '#e8ffd0', 5)
    }
    // Both walls of the alley, just inside.
    const side = 1.28
    if (byX) { b.bills(px - ox * 2.2, 1.5, mz - side, NORTH, 3); b.bills(px - ox * 2.4, 1.5, mz + side, SOUTH, 3) } else { b.bills(mx - side, 1.5, pz - oz * 2.2, EAST, 3); b.bills(mx + side, 1.5, pz - oz * 2.4, WEST, 3) }
  }
}

let known: CityPlan | undefined
/** The whole city. Made once; everyone who asks gets the same one. */
export function cityPlan(): CityPlan {
  if (known) return known
  const b = new Builder()
  slimTower(b); gutterGlam(b); kslm(b); sommelier(b)
  const middle = (i: number) => (BLOCKS[i]![0] + BLOCKS[i]![1]) / 2
  const at = {
    doom: [middle(4), 0, middle(4)] as Vec3, dough: [middle(1), 0, middle(1)] as Vec3, ego: [middle(4), 0, middle(2)] as Vec3, clock: [middle(0), 0, middle(3)] as Vec3,
    shield: [middle(3), 0, middle(5)] as Vec3, park: [middle(1), 0, middle(4)] as Vec3, arcade: [middle(1), 0, middle(2)] as Vec3,
  }
  incinerator(b, at.doom[0], at.doom[2]); jaws(b, at.dough[0], at.dough[2]); bigTop(b, at.ego[0], at.ego[2]); shiftClock(b, at.clock[0], at.clock[2])
  splice(b, at.shield[0], at.shield[2]); park(b, 1, 4); market(b, 1, 2)
  const critics = criticsCircle(b, 5, 4)
  // The hidden power is as high as this city goes.
  b.shrine('soar', [-23, 71.8, 23], '#d9b3ff')
  b.plan.rings.push([0, 11, 4], [0, 17, 32], [-20, 24, 41], [-41, 31, 18], [-41, 38, -10], [-41, 30, -41], [-18, 36, -41], [0, 46, -62], [22, 40, -41], [41, 31, -18], [41, 26, 14], [22, 34, 41], [0, 28, 41], [0, 18, 14], [0, 8, -14])
  for (const lot of LOTS) b.building(lot)
  alleys(b); monorail(b); streetThings(b); hillSign(b); hills(b); heights(b)
  orbs(b, { ...at, critics })
  return known = b.plan
}

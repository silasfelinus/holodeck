// Everything in a location that opens: drawers, roll tops and curtains. Which of them
// stands open is the hunt's own business (packages/finders-keepers/shift.ts); this draws
// how it gets there, and says which one a hand or a ray is at.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import type { Mesh } from '@babylonjs/core'
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import type { Population, Thing } from '../../../packages/finders-keepers/place.ts'
import { RACK, aside, handleOf, inBay } from '../../../packages/finders-keepers/rack.ts'
import type { Nook } from '../../../packages/finders-keepers/rack.ts'
import { Batch } from './huntBatch'
import { COLOURS, LID, curtain, drawer, lid } from './huntShop'

/** Seconds from shut to open. */
const LONG = 0.28
type One = { nook: Nook; batch: Batch; tint: Vec3; /** 0 shut to 1 open. */ open: number; lit: boolean; /** Its things, by who they are. */ holds: Thing[] }
/** The middle of what can be taken hold of, its half width and half height, and which way it looks. */
type Front = { at: Vec3; half: readonly [number, number]; yaw: number }

export class Nooks {
  readonly all: One[]
  private readonly batches: Batch[] = []
  private readonly m = new Matrix(); private readonly q = new Quaternion(); private readonly s = new Vector3(); private readonly p = new Vector3()
  constructor(pop: Population, mesh: (name: string, shapes: readonly Shape[]) => Mesh) {
    const kinds = new Map<string, Batch>()
    this.all = pop.nooks.map(nook => {
      const key = [nook.form, nook.width.toFixed(3), nook.high.toFixed(3)].join('/'), colours = COLOURS[nook.form], hex = colours[(nook.bay * 2 + nook.id) % colours.length]!
      let batch = kinds.get(key)
      if (!batch) { batch = new Batch(mesh('nook-' + nook.form, nook.form === 'drawer' ? drawer(nook) : nook.form === 'lid' ? lid(nook) : curtain(nook)), pop.nooks.filter(n => n.form === nook.form).length); kinds.set(key, batch); this.batches.push(batch) }
      const one: One = { nook, batch, tint: [1, 3, 5].map(j => parseInt(hex.slice(j, j + 2), 16) / 255) as Vec3, open: 0, lit: false, holds: pop.things.filter(t => t.home?.nook === nook.id) }
      this.draw(one); return one
    })
    for (const batch of this.batches) batch.flush()
  }
  private draw({ nook, batch, tint, open, lit }: One) {
    // Out of the wall quickly, and gently to a stop.
    const k = open * open * (3 - 2 * open)
    Quaternion.RotationYawPitchRollToRef(nook.yaw, 0, 0, this.q); this.s.setAll(1)
    if (nook.form === 'drawer') this.p.set(...inBay(nook, 0, 0, RACK.slide * k))
    else if (nook.form === 'lid') { this.p.set(...inBay(nook, 0, LID.up, LID.out)); Quaternion.RotationYawPitchRollToRef(nook.yaw, -LID.turn * k * Math.PI / 180, 0, this.q) }
    else { const wide = 1 + (RACK.gathered - 1) * k; this.s.x = wide; this.s.z = 1 + 0.5 * k; this.p.set(...inBay(nook, aside(nook) * nook.width / 2 * (1 - wide), 0, 0.004)) }
    Matrix.ComposeToRef(this.s, this.q, this.p, this.m); batch.put(nook.id, this.m, tint, lit)
  }
  /** How far open it is, 0 to 1. */
  open(id: number) { return this.all[id]?.open ?? 1 }
  /** Where something in it is drawn, from where it lies once it is open; null while it cannot be seen. */
  off(thing: Thing): Vec3 | null {
    const one = this.all[thing.nook]
    if (!one || one.open < 0.02) return null
    if (one.nook.form !== 'drawer') return [0, 0, 0]
    const k = one.open * one.open * (3 - 2 * one.open), back = RACK.slide * (k - 1)
    return [Math.sin(one.nook.yaw) * back, 0, Math.cos(one.nook.yaw) * back]
  }
  /** Moves them along; answers which changed. `near`: what somebody is at. */
  update(dt: number, open: ReadonlySet<number>, near: readonly (number | null)[]): One[] {
    const moved: One[] = []
    for (const one of this.all) {
      const to = open.has(one.nook.id) ? 1 : 0, lit = near.includes(one.nook.id)
      if (one.open === to && one.lit === lit) continue
      if (one.open !== to) { one.open = to ? Math.min(1, one.open + dt / LONG) : Math.max(0, one.open - dt / LONG); moved.push(one) }
      one.lit = lit; this.draw(one)
    }
    for (const batch of this.batches) batch.flush()
    return moved
  }
  /** At once, as somebody finds it who comes in later. */
  set(open: ReadonlySet<number>) { for (const one of this.all) { one.open = open.has(one.nook.id) ? 1 : 0; this.draw(one) } for (const batch of this.batches) batch.flush() }
  private front({ nook, open }: One): Front {
    const wide = nook.width / 2, high = nook.high / 2, { yaw } = nook, on = open > 0.5
    if (nook.form === 'drawer') return { at: inBay(nook, 0, 0, RACK.slide * open + 0.015), half: [wide, high], yaw }
    if (nook.form === 'lid')
      // The whole trunk will do, and once it is open the part of it that stays.
      return on ? { at: inBay(nook, 0, -0.1, 0.012), half: [wide, 0.085], yaw } : { at: inBay(nook, 0, 0.03, 0.012), half: [wide, 0.21], yaw }
    return on ? { at: inBay(nook, aside(nook) * wide * (1 - RACK.gathered), 0, 0.02), half: [wide * RACK.gathered + 0.003, high], yaw } : { at: inBay(nook, 0, 0, 0.02), half: [wide, high], yaw }
  }
  /** What a ray falls on, and how far off. */
  aimed(origin: Vector3, ahead: Vector3): { id: number; far: number } | null {
    let best: { id: number; far: number } | null = null
    for (const one of this.all) {
      const { at, half: [wide, high], yaw } = this.front(one), s = Math.sin(yaw), c = Math.cos(yaw), down = ahead.x * s + ahead.z * c
      if (down > -0.03) continue
      const far = ((at[0] - origin.x) * s + (at[2] - origin.z) * c) / down
      if (far < 0.05 || far > 5 || (best && far >= best.far)) continue
      const x = origin.x + ahead.x * far - at[0], z = origin.z + ahead.z * far - at[2]
      if (Math.abs(x * c - z * s) < wide && Math.abs(origin.y + ahead.y * far - at[1]) < high) best = { id: one.nook.id, far }
    }
    return best
  }
  /** What a palm is at, and how near. A drawer is taken by any part of its front. */
  nearest(hand: Vector3, most: number): { id: number; far: number } | null {
    let best: { id: number; far: number } | null = null
    for (const one of this.all) {
      const { at, half: [wide, high], yaw } = this.front(one), s = Math.sin(yaw), c = Math.cos(yaw), dx = hand.x - at[0], dz = hand.z - at[2]
      const far = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - wide), Math.max(0, Math.abs(hand.y - at[1]) - high), dx * s + dz * c)
      if (far < most && (!best || far < best.far)) best = { id: one.nook.id, far }
    }
    return best
  }
  /** For tests and pictures. */
  peek() { return this.all.map(one => ({ id: one.nook.id, form: one.nook.form, open: one.open > 0.5, at: this.front(one).at, handle: handleOf(one.nook, one.open > 0.5) })) }
  dispose() { for (const batch of this.batches) batch.mesh.dispose() }
}

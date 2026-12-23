// The twelve glowing balls: which have been found, remembered on this device.
// Finding is by flying up to one; nothing here says where they are.
import type { Vec3 } from './plan.ts'

export const HUNT_KEY = 'holodeck.superfamous-orbs.v1'
export const GRAB = 1.5
export const HUM = 26
type Store = Pick<Storage, 'getItem' | 'setItem'>
export class Hunt {
  readonly found = new Set<number>()
  readonly total: number
  private readonly orbs: readonly Vec3[]
  private readonly store: Store | undefined
  constructor(orbs: readonly Vec3[], store?: Store) {
    this.orbs = orbs; this.total = orbs.length; this.store = store
    try { const saved: unknown = JSON.parse(store?.getItem(HUNT_KEY) ?? '[]'); if (Array.isArray(saved)) for (const i of saved) if (Number.isInteger(i) && i >= 0 && i < orbs.length) this.found.add(i) } catch { /* a damaged list starts the hunt again */ }
  }
  get done() { return this.found.size === this.total }
  /** Takes the ball within reach of any of these points, if there is one. */
  reach(points: readonly Vec3[]): number | null {
    for (let i = 0; i < this.orbs.length; i++) if (!this.found.has(i) && points.some(p => distance(p, this.orbs[i]!) < GRAB)) { this.found.add(i); this.save(); return i }
    return null
  }
  /** The nearest ball still out there, near enough to hear, and how near: 1 is on top of it. */
  hum(ears: Vec3): { orb: number; near: number } | null {
    let best: { orb: number; near: number } | null = null
    this.orbs.forEach((orb, i) => { if (this.found.has(i)) return; const near = 1 - distance(ears, orb) / HUM; if (near > 0 && (!best || near > best.near)) best = { orb: i, near } })
    return best
  }
  again() { this.found.clear(); this.save() }
  private save() { try { this.store?.setItem(HUNT_KEY, JSON.stringify([...this.found].sort((a, b) => a - b))) } catch { /* kept for this visit */ } }
}
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

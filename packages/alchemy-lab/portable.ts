import { Cauldron } from './brew.ts'
import type { Keeper } from './keep.ts'
import type { Vec3 } from './plan.ts'
import { ELEMENTS } from './rules/catalog/index.ts'

export const PORTABLE_WINDOW = 5
export function portablePlacement(eyes: Vec3, aim: Vec3): { position: Vec3; yaw: number } | null {
  if (![...eyes, ...aim].every(Number.isFinite)) return null
  const length = Math.hypot(aim[0], aim[2])
  if (length < .15) return null
  const x = aim[0] / length, z = aim[2] / length
  // Eye-relative reach works without supposing there is a table or a known room floor.
  return { position: [eyes[0] + x * 1.06, eyes[1] - .44, eyes[2] + z * 1.06], yaw: Math.atan2(x, z) }
}

/** Ephemeral controls over the laboratory's existing progress, not another save or recipe engine. */
export class PortableAlchemist {
  readonly pot = new Cauldron()
  private at = 0
  private version = -1
  private ids: readonly string[] = []
  readonly keeper: Keeper
  constructor(keeper: Keeper) { this.keeper = keeper }
  private catalog() {
    if (this.version !== this.keeper.version) {
      this.version = this.keeper.version
      this.ids = ELEMENTS.filter(e => this.keeper.found.has(e.id)).map(e => e.id)
      this.at %= Math.max(1, this.ids.length)
    }
    return this.ids
  }
  get index() { this.catalog(); return this.at }
  get count() { return this.catalog().length }
  window() {
    const ids = this.catalog()
    return Array.from({ length: Math.min(ids.length, PORTABLE_WINDOW) }, (_, i) => ids[(i + this.at) % ids.length]!)
  }
  scroll(by: number) {
    if (!Number.isSafeInteger(by) || !by) return false
    const n = this.count
    if (n <= PORTABLE_WINDOW) return false
    this.at = ((this.at + by % n) % n + n) % n
    return true
  }
  add(id: string) {
    return this.keeper.found.has(id) && this.catalog().includes(id) && this.pot.add(id, (first, second) => this.keeper.brew(first, second))
  }
  dismiss() {
    this.pot.now = { stage: 'empty' }
    this.at = 0
    void this.keeper.save()
  }
}

import { Bubbles } from './bubbles.ts'
import { add, unit } from './world.ts'
import type { Vec3, World } from './world.ts'

export const BUBBLE_TOYS = { limit: 16, gentleLimit: 8, autoEvery: 0.62, gentleEvery: 1.05, life: 4.6 } as const

/** One local pool for both toys. It has no room protocol or persistent state. */
export class BubbleToys {
  readonly bubbles: Bubbles
  placed: { at: Vec3; yaw: number; on: boolean } | null = null
  emitted = 0
  private wait = 0
  constructor(seed: number) { this.bubbles = new Bubbles(seed) }
  toggle(placement: { at: Vec3; yaw: number } | null) {
    if (this.placed) this.placed.on = !this.placed.on
    else if (placement) this.placed = { ...placement, on: true }
    this.wait = 0
  }
  blow(from: Vec3, way: Vec3, note: number, gentle: boolean, world: World, source?: Vec3) {
    const limit = gentle ? BUBBLE_TOYS.gentleLimit : BUBBLE_TOYS.limit
    while (this.bubbles.list.length >= limit) this.bubbles.list.shift()
    const bubble = this.bubbles.blow(from, way, note)
    const wall = world.trace(source ?? from, bubble.at, bubble.radius)
    if (wall) bubble.at = add(wall.point, wall.normal, 0.025)
    bubble.lives = BUBBLE_TOYS.life
    this.emitted++
  }
  step(dt: number, gentle: boolean, world: World, source: Vec3 | null, note: () => number, points: readonly { at: Vec3; reach: number }[]) {
    if (source && this.placed?.on) {
      this.wait -= dt
      if (this.wait <= 0) {
        this.wait = gentle ? BUBBLE_TOYS.gentleEvery : BUBBLE_TOYS.autoEvery
        const yaw = this.placed.yaw
        this.blow(source, unit([Math.sin(yaw) * 0.35, 1, Math.cos(yaw) * 0.35]), note(), gentle, world, [this.placed.at[0], this.placed.at[1] + 0.23, this.placed.at[2]])
      }
    }
    this.bubbles.step(dt, world, points)
    if (gentle && this.bubbles.list.length > BUBBLE_TOYS.gentleLimit) this.bubbles.list.splice(0, this.bubbles.list.length - BUBBLE_TOYS.gentleLimit)
  }
  clear() { this.placed = null; this.bubbles.clear(); this.wait = 0 }
}

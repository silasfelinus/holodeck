import { Bubbles, type Bubble } from './bubbles.ts'
import { add, chances, long, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'

export const BUBBLE_TOYS = { limit: 16, gentleLimit: 8, autoEvery: 0.62, gentleEvery: 1.05, life: 4.6 } as const

// North is +Z in the current room, not a device compass reading.
export const BUBBLE_WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export const BUBBLE_WIND_STRENGTHS = ['Off', 'Low', 'Medium', 'High'] as const
const NO_WIND: Vec3 = [0, 0, 0]
export type BubbleContact = { at: Vec3; reach: number }

/** One local pool for both toys. It has no room protocol or persistent state. */
export class BubbleToys {
  readonly bubbles: Bubbles
  placed: { at: Vec3; yaw: number; on: boolean } | null = null
  emitted = 0
  popped = 0
  direction = 0
  strength = 0
  private readonly machine = new WeakSet<Bubble>()
  private readonly roll: () => number
  private wait = 0
  constructor(seed: number) { this.bubbles = new Bubbles(seed); this.roll = chances(seed ^ 0x72855) }
  turnWind() { this.direction = (this.direction + 1) % BUBBLE_WIND_DIRECTIONS.length }
  changeWindStrength() { this.strength = (this.strength + 1) % BUBBLE_WIND_STRENGTHS.length }
  private wind(): Vec3 {
    const yaw = this.direction * Math.PI / 4, acceleration = this.strength * 0.48
    return [Math.sin(yaw) * acceleration, 0, Math.cos(yaw) * acceleration]
  }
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
    return bubble
  }
  step(dt: number, gentle: boolean, world: World, source: Vec3 | null, note: () => number, points: readonly BubbleContact[], neighbors: readonly BubbleContact[] = [], ray: { from: Vec3; way: Vec3 } | null = null) {
    if (source && this.placed?.on) {
      this.wait -= dt
      if (this.wait <= 0) {
        this.wait += (gentle ? BUBBLE_TOYS.gentleEvery : BUBBLE_TOYS.autoEvery) * (0.65 + this.roll() * 0.65)
        const count = gentle ? 1 : (this.roll() < 0.66 ? 1 : 2 + Number(this.roll() > 0.8))
        const { yaw, at } = this.placed
        for (let i = 0; i < count; i++) {
          const heading = yaw + (this.roll() - 0.5) * 0.75, pitch = 0.23 + 0.30 * this.roll()
          this.machine.add(this.blow(source, unit([Math.sin(heading) * pitch, 1, Math.cos(heading) * pitch]), note(), gentle, world, [at[0], at[1] + 0.23, at[2]]))
        }
      }
    }
    const wind = this.wind()
    const popped = this.bubbles.step(dt, world, points, ray, {
      wind: bubble => this.machine.has(bubble) ? wind : NO_WIND,
      near: bubble => this.machine.has(bubble) && neighbors.some(point => long(sub(point.at, bubble.at)) < bubble.radius + point.reach),
    }).filter(event => event.touched && this.machine.has(event.bubble))
    this.popped += popped.length
    if (gentle && this.bubbles.list.length > BUBBLE_TOYS.gentleLimit) this.bubbles.list.splice(0, this.bubbles.list.length - BUBBLE_TOYS.gentleLimit)
    return popped
  }
  clear() { this.placed = null; this.bubbles.clear(); this.wait = this.direction = this.strength = 0 }
}

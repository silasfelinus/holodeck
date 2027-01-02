// Bubbles that each hold a note of the song (Conductor resonance-worlds/t-031). They slow
// down, drift up, wobble, come off walls and burst: at a touch, with their note, or by
// themselves after a while, without a sound worth the name. Pure numbers.
import { add, chances, dot, long, reflect, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'

export const BUBBLES = { most: 30, small: 0.055, large: 0.13, whale: 0.42, inside: 10, speed: 2.7, rise: 0.13, lives: 15 }
export type Bubble = { id: number; at: Vec3; v: Vec3; radius: number; age: number; lives: number; note: number; octave: number; whale: boolean; seed: number; /** Just struck a wall, or just made. */ squash: number }
export type BubbleEvent = { kind: 'pop'; bubble: Bubble; /** Somebody's doing. */ touched: boolean }

export class Bubbles {
  readonly list: Bubble[] = []
  private made = 0
  private readonly roll: () => number
  constructor(seed = 1) { this.roll = chances(seed) }
  blow(from: Vec3, way: Vec3, note: number, whale = false, carried: Vec3 = [0, 0, 0]): Bubble {
    const { roll } = this, size = whale ? BUBBLES.whale : BUBBLES.small + (BUBBLES.large - BUBBLES.small) * roll() ** 1.6, speed = BUBBLES.speed * (whale ? 0.8 : 0.55 + 0.6 * roll()), go = unit(way), spread = whale ? 0 : 1.1
    const v: Vec3 = [go[0] * speed + carried[0] * 0.6 + (roll() - 0.5) * spread, go[1] * speed + carried[1] * 0.6 + (roll() - 0.5) * spread, go[2] * speed + carried[2] * 0.6 + (roll() - 0.5) * spread]
    const bubble: Bubble = { id: ++this.made, at: add(from, go, size), v, radius: size, age: 0, lives: BUBBLES.lives * (0.75 + 0.5 * roll()) * (whale ? 1.6 : 1), note, octave: whale ? -1 : size < 0.075 ? 2 : size < 0.1 ? 1 : 0, whale, seed: roll(), squash: 1 }
    this.list.push(bubble)
    if (this.list.length > BUBBLES.most) this.list.splice(this.list.findIndex(one => !one.whale), 1)
    return bubble
  }
  /** `points` are hands and whatever else is sharp; `ray` the pointer of a page. */
  step(seconds: number, world: World, points: readonly { at: Vec3; reach: number }[], ray: { from: Vec3; way: Vec3 } | null = null, environment?: { wind(bubble: Bubble): Vec3; near(bubble: Bubble): boolean }): BubbleEvent[] {
    const dt = Math.min(0.05, Math.max(0, seconds)), events: BubbleEvent[] = [], gone: Bubble[] = []
    for (const bubble of this.list) {
      bubble.age += dt; bubble.squash = Math.max(0, bubble.squash - dt * 1.6)
      const slow = Math.max(0, 1 - 1.5 * dt), t = bubble.age + bubble.seed * 40, sway = 0.10 * dt
      bubble.v = [bubble.v[0] * slow + Math.sin(t * 1.1) * sway, bubble.v[1] * slow + BUBBLES.rise * 1.5 * dt, bubble.v[2] * slow + Math.cos(t * 0.9) * sway]
      if (environment) bubble.v = add(bubble.v, environment.wind(bubble), dt)
      const to = add(bubble.at, bubble.v, dt), wall = world.trace(bubble.at, to, bubble.radius)
      if (wall) { bubble.at = add(wall.point, wall.normal, 0.004); if (dot(bubble.v, wall.normal) < -0.5) bubble.squash = 0.6; bubble.v = reflect(bubble.v, wall.normal, 0.7) } else bubble.at = to
      // One that has just left the fish is safe from the hand that has it.
      const touched = !!wall?.real || bubble.age > 0.45 && (points.some(({ at, reach }) => long(sub(at, bubble.at)) < bubble.radius + reach) || environment?.near(bubble) || (!!ray && bubble.age > 1.2 && this.meets(bubble, ray)))
      if (touched || bubble.age > bubble.lives) { gone.push(bubble); events.push({ kind: 'pop', bubble, touched }) }
    }
    for (const bubble of gone) this.list.splice(this.list.indexOf(bubble), 1)
    return events
  }
  private meets({ at, radius }: Bubble, { from, way }: { from: Vec3; way: Vec3 }) { const d = sub(at, from), along = dot(d, way); return along > 0.3 && along < 14 && dot(d, d) - along * along < radius * radius }
  clear() { this.list.length = 0 }
}

// Getting about in the sanctuary. Nobody sinks and nobody is pushed: whoever lets go of the
// stick hangs where they are, and close to the ground they walk on it. The stick goes the
// way they look, so looking up and pushing is swimming up. Pure: metres of the sanctuary.
import { clamp, smooth } from '../space-couch/sculpt.ts'
import { POSTS, WATERS, under } from './plan.ts'
import type { Vec3 } from './plan.ts'

export type Push = {
  /** The stick: to the right, and ahead; -1 to 1 each. */
  x: number; y: number
  /** Straight up (1) or down (-1), by a button. */
  up: number
}
export type SwimWay = { /** Metres a second. */ speed: number; /** Starts and stops at once: for whoever a glide makes queasy. */ gentle: boolean }
/** Nobody swims through anything nearer to its middle than this and its own width. */
const ROOM = 0.36
/** Looking a little up or down is still looking ahead. */
const LEVEL = 0.2

export class Swimmer {
  /** Metres a second. */
  readonly speed: Vec3 = [0, 0, 0]
  /** Whether their feet are on something. */
  standing = true
  /** How long they have hardly moved, in seconds. */
  rest = 0
  still() { this.speed[0] = this.speed[1] = this.speed[2] = 0; this.standing = true }

  /**
   * One frame. `eyes` is where they are now, `tall` how high they hold them over their own floor (which
   * a headset knows, sitting or standing), `look` where they look. Answers where their eyes are next.
   */
  step(eyes: Vec3, tall: number, look: Vec3, push: Push, way: SwimWay, seconds: number): Vec3 {
    const dt = clamp(seconds, 0, 0.1), flat = Math.hypot(look[0], look[2]) || 1e-6, long = Math.hypot(...look) || 1
    // Up and down count only past a few degrees, and then all at once would be a jolt: so they ease in.
    const pitch = look[1] / long, rises = Math.sign(pitch) * smooth(LEVEL, 0.62, Math.abs(pitch)) * Math.abs(pitch), ahead: Vec3 = [look[0] / flat * Math.sqrt(1 - rises * rises), rises, look[2] / flat * Math.sqrt(1 - rises * rises)]
    const right: Vec3 = [look[2] / flat, 0, -look[0] / flat], most = Math.max(1, Math.hypot(push.x, push.y)), sx = push.x / most, sy = push.y / most
    const wish: Vec3 = [0, 1, 2].map(i => (ahead[i]! * sy + right[i]! * sx + (i === 1 ? push.up * 0.8 : 0)) * way.speed) as Vec3
    // Straight down in front of one's feet is walking, not digging.
    if (this.standing && wish[1] < 0) { const level = Math.hypot(wish[0], wish[2]), k = level > 1e-6 ? Math.hypot(...wish) / level : 0; wish[0] *= Math.min(k, 1.6); wish[2] *= Math.min(k, 1.6); wish[1] = 0 }
    const pushing = Math.hypot(...wish) > 0.02, k = way.gentle ? 1 : 1 - Math.exp(-dt / (pushing ? 0.22 : 0.4))
    for (let i = 0; i < 3; i++) this.speed[i]! += (wish[i]! - this.speed[i]!) * k
    if (!pushing && Math.hypot(...this.speed) < 0.015) this.speed[0] = this.speed[1] = this.speed[2] = 0
    this.rest = pushing ? 0 : this.rest + dt
    let x = eyes[0] + this.speed[0] * dt, z = eyes[2] + this.speed[2] * dt, feet = eyes[1] - tall + this.speed[1] * dt
    // The far side of the water: it only stops them, softly, and turns nobody round.
    const out = Math.hypot(x, z), edge = WATERS.radius + (z > 0 ? (WATERS.north - WATERS.radius) * smooth(0.5, 0.95, z / (out || 1)) : 0)
    if (out > edge) { x *= edge / out; z *= edge / out }
    for (const { at, radius, from, to } of POSTS) {
      if (feet > to || feet + tall + 0.15 < from) continue
      const dx = x - at[0], dz = z - at[1], far = Math.hypot(dx, dz), keep = radius + ROOM
      if (far < keep && far > 1e-6) { x = at[0] + dx / far * keep; z = at[1] + dz / far * keep }
    }
    const floor = under(x, z, feet), bottom = floor > WATERS.deepest
    // Whoever walks follows the ground down as well as up; whoever swims only never goes through it.
    if (bottom && this.standing && this.speed[1] <= 0.05 && feet - floor < 0.6) feet = Math.max(floor - 0.25, feet + (floor - feet) * (1 - Math.exp(-dt / 0.07)))
    else { this.standing = bottom && feet <= floor; feet = Math.max(feet, bottom ? floor : WATERS.deepest) }
    if (this.standing) this.speed[1] = Math.max(0, this.speed[1])
    feet = Math.min(feet, WATERS.ceiling)
    return [x, feet + tall, z]
  }
}

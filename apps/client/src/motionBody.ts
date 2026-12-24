// Where the visitor's hands are, for motion.ts (Conductor resonance-worlds
// t-006). In a headset the controllers or bare hands say so; on the page the
// pointer is a hand and three keys do what one pointer cannot. Both give the
// same samples, so that every world answers a desk as it answers a headset.
import type { BodySample, HandSample, V3 } from '../../../packages/resonance/motion.ts'
import { ease } from '../../../packages/resonance/spectrum.ts'
import { jointIndex } from './handSkeleton.ts'

/** Hold the first and the pointer is a hand; hold the second and both hands come together, let go and they fly apart; tap the third in time to dance. */
export const DESK_KEYS = { hand: 'KeyV', both: 'KeyB', dance: 'KeyN' } as const
/** What to do, in words, for the page and the tablet. */
export const MOTION_HINTS = {
  desk: 'Hold V: the pointer draws · hold B, let go · tap N to dance',
  headset: 'Sweep · circle · hands together, apart · point · dance',
  away: 'Your hands have other work here',
} as const

const NOD_MS = 230
const ARM_M = 1.05
const WIDE_M = 0.8
const NEAR_M = 0.09

/** The page's two hands. */
export class DeskBody {
  private held = { hand: false, both: false, dance: false }
  private apart = WIDE_M
  /** Both hands stay a moment after they were thrown apart. */
  private after = 0
  private nod = Infinity
  private readonly last: V3 = [0, 0, 0]
  /** `keys` are the keys down now; `ray` is where the pointer points, from the eyes. */
  step(keys: ReadonlySet<string>, ray: { from: V3; way: V3 }, body: { eyes: V3; yaw: number; floor: number | null }, deltaMs: number): BodySample {
    const now = { hand: keys.has(DESK_KEYS.hand), both: keys.has(DESK_KEYS.both), dance: keys.has(DESK_KEYS.dance) }
    const beginBoth = now.both && !this.held.both && this.after <= 0
    if (beginBoth) this.apart = WIDE_M
    // The recognizer must see the wide pose before the hands close, even on a slow frame.
    deltaMs = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0))
    if (!now.both && this.held.both) this.after = 520
    if (now.dance && !this.held.dance) this.nod = 0
    this.held = now
    this.nod += deltaMs
    const dip = this.nod < NOD_MS ? Math.sin(this.nod / NOD_MS * Math.PI) * 0.085 : 0, eyes: V3 = [body.eyes[0], body.eyes[1] - dip, body.eyes[2]]
    const at: V3 = [ray.from[0] + ray.way[0] * ARM_M, ray.from[1] + ray.way[1] * ARM_M, ray.from[2] + ray.way[2] * ARM_M], out: BodySample = { eyes, yaw: body.yaw, floor: body.floor, left: null, right: null }
    if (now.both || this.after > 0) {
      if (now.both) { if (!beginBoth) this.apart = Math.max(NEAR_M, this.apart - deltaMs / 1000 * 3) }
      else { this.after -= deltaMs; this.apart = Math.min(1.3, this.apart + deltaMs / 1000 * 5) }
      // Before the chest, wherever the pointer is; it steers them a little slower than one hand.
      for (let k = 0; k < 3; k++) this.last[k] = ease(this.last[k]!, at[k]!, deltaMs, 90)
      const x = Math.cos(body.yaw) * this.apart / 2, z = -Math.sin(body.yaw) * this.apart / 2, y = Math.max(this.last[1], body.eyes[1] - 0.6)
      out.left = { at: [this.last[0] - x, y, this.last[2] - z], way: ray.way }
      out.right = { at: [this.last[0] + x, y, this.last[2] + z], way: ray.way }
      return out
    }
    for (let k = 0; k < 3; k++) this.last[k] = at[k]!
    // Held still it points; motion.ts tells the two apart by how fast it goes.
    if (now.hand) out.right = { at, way: ray.way, points: true }
    return out
  }
}

/** Whether a bare hand points: the first finger out, the other three folded. `joints` is sixteen numbers a joint, as handSkeleton.ts has them. */
export function isPointing(joints: ArrayLike<number>): boolean {
  const far = (a: number, b: number) => Math.hypot(joints[a * 16 + 12]! - joints[b * 16 + 12]!, joints[a * 16 + 13]! - joints[b * 16 + 13]!, joints[a * 16 + 14]! - joints[b * 16 + 14]!)
  const wrist = jointIndex('wrist'), palm = far(wrist, jointIndex('middle-finger-phalanx-proximal'))
  if (!(palm > 0.03)) return false
  const reach = (name: string) => far(wrist, jointIndex(name + '-finger-tip')) / palm
  return reach('index') > 1.55 && (reach('middle') + reach('ring') + reach('pinky')) / 3 < 1.15
}
/** A hand that has just had other work is not taken at once for one that waves. */
export class Busy {
  private until: Record<string, number> = {}
  step(side: string, busy: boolean, now: number): boolean { if (busy) this.until[side] = now + 350; return now < (this.until[side] ?? -Infinity) }
}
export const handSample = (at: { x: number; y: number; z: number }, way: { x: number; y: number; z: number }, points: boolean, busy: boolean): HandSample => ({ at: [at.x, at.y, at.z], way: [way.x, way.y, way.z], points, busy })

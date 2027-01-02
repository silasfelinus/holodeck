// A toy that somebody let go of, as the floor and the other toys have it: a round one
// (hold.ts) or a long one (rods.ts), always with the same few numbers outside. Pure.
import { LOOSE, fall, thrown } from './hold.ts'
import type { Body } from './hold.ts'
import { round } from './contact.ts'
import type { Solid, Touch } from './contact.ts'
import { LONG, middleOf, pointing, rod, stand, topple } from './rods.ts'
import type { Rod } from './rods.ts'
import { stuffOf } from './stuff.ts'
import { long, sub } from './world.ts'
import type { Vec3, World } from './world.ts'

export type Lying = Body & {
  id: string; radius: number
  /** What the others knock into. */
  solid: Solid
  /** For a club or a torch: its two ends. */
  rod?: Rod
  /** Lies on another toy and not on the room, which may go. */
  propped: boolean
  /** Hit since somebody last looked. */
  knocked: boolean
}
/** `up` is the way a long one points, and `turning` how it turns, in radians a second. */
export function lie(id: string, at: Vec3, v: Vec3, radius: number, up: Vec3 = [0, 1, 0], turning: Vec3 = [0, 0, 0]): Lying {
  const body = thrown(at, v), stuff = stuffOf(id), form = LONG[id], one = { ...body, id, radius, propped: false, knocked: false } as Lying
  if (form) one.rod = rod(form, at, up, body.v, turning, stuff.weight)
  const met = (_: Solid, touch: Touch) => knock(one, touch)
  one.solid = one.rod ? { ends: one.rod.ends, springs: stuff.springs, voice: stuff.voice, firm: false, asleep: false, met } : round(at, body.v, radius, stuff.weight, { springs: stuff.springs, voice: stuff.voice, met })
  return one
}
function knock(one: Lying, { a, normal, hard, fresh }: Touch) {
  const { solid, rod } = one, mine = a === solid, up = mine ? normal[1] : -normal[1], stuff = stuffOf(one.id)
  for (const end of solid.ends) { const fast = long(end.v); if (fast > LOOSE.fastest) end.v = end.v.map(x => x * LOOSE.fastest / fast) as Vec3 }
  if (!solid.asleep && one.rest >= 1) wake(one)
  if (solid.asleep) return
  if (fresh && hard > 1) { one.knocked = true; one.squash = Math.max(one.squash, Math.min(0.8, hard / 12)) }
  if (rod) {
    // Leaning on another toy is as good as leaning on the floor.
    if (up > 0.5 && hard < 0.4) { const i = rod.ends[0].at[1] < rod.ends[1].at[1] ? 1 : 0; if (rod.on[i]! < up) rod.on[i as 0] = up; rod.for[i as 0] = 4; one.propped = true }
    return
  }
  const [end] = solid.ends
  one.at = [...end.at]; one.v = [...end.v]
  if (fresh && hard > 1) one.spin = Math.min(3, long(one.v) * 0.35)
  if (up > 0.6 && long(one.v) < stuff.still && Math.sqrt(1 - Math.min(1, up * up)) <= up * stuff.holds) { one.rest = Math.min(1, one.rest + 0.1); one.v = [0, 0, 0]; end.v = [0, 0, 0]; one.spin = 0; one.propped = true; if (one.rest >= 1) solid.asleep = true }
}
/** Something happened: it has another look at what it lies on. */
export function wake(one: Lying) { one.rest = 0; one.propped = false; one.solid.asleep = false; if (one.rod) one.rod.rest = 0 }
/** Put down on its foot rather than dropped: it stands. */
export function standUp(one: Lying, ground: number) { if (!one.rod) return; stand(one.rod, ground); one.at = middleOf(one.rod); one.v = [0, 0, 0]; one.spin = 0; one.rest = 1; one.solid.asleep = true }
/** Each frame, before the toys are looked at together. True when it lands hard enough to be heard. */
export function move(one: Lying, seconds: number, world: World): boolean {
  const { solid, rod } = one, stuff = stuffOf(one.id)
  let landed: boolean
  if (rod) {
    landed = topple(rod, seconds, world, stuff)
    one.at = middleOf(rod); one.v = [...rod.ends[1].v]; one.rest = rod.rest; one.squash = Math.max(0, one.squash - seconds * 5)
  } else {
    landed = fall(one, seconds, world, one.radius, stuff)
    const [end] = solid.ends
    end.at = [...one.at]; end.v = [...one.v]
  }
  solid.asleep = one.rest >= 1
  return landed
}
export const wayOf = (one: Lying): Vec3 | null => one.rod ? pointing(one.rod) : null
/** Whoever lies on, or against, something that is no longer there looks again. */
export function unprop(all: readonly Lying[], gone?: Lying) {
  for (const one of all) if (one !== gone && one.rest >= 1 && (one.propped || gone) && (gone ? touching(one, gone) : !all.some(other => other !== one && touching(one, other)))) wake(one)
}
const reach = (one: Lying) => one.rod ? one.rod.form.head - one.rod.form.foot : one.radius
const touching = (a: Lying, b: Lying) => long(sub(a.at, b.at)) < reach(a) + reach(b) + 0.05

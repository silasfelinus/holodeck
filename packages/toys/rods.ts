// Long things: clubs and torches. Two round ends that keep their distance, so one turns over
// in the air, comes down on one end and then the other, leans on a wall and lies on its
// side as it would. Set down gently on its foot it stands, wobbles when it is nudged and
// goes over when it is knocked. Pure numbers; metres, seconds, y up.
import { add, dot, long, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'
import { LOOSE } from './hold.ts'
import type { End } from './contact.ts'
import type { Stuff } from './stuff.ts'

/** Where its two ends are along it, from its middle, how thick each is, and how much of its weight the upper one has. */
export type Long = { foot: number; head: number; thin: number; thick: number; share: number }
export const LONG: Partial<Record<string, Long>> = {
  'juggling-club': { foot: -0.138, head: 0.097, thin: 0.026, thick: 0.057, share: 0.66 },
  'juggling-torch': { foot: -0.122, head: 0.1, thin: 0.024, thick: 0.042, share: 0.55 },
}
export type Rod = { ends: [End, End]; form: Long; rest: number; /** On its foot, as far as it knows. */ stands: boolean; squash: number; /** How level what each end is on is, and for how many more frames that counts: a touch comes and goes. */ on: [number, number]; for: [number, number] }
/** How far it may lean and still come back up, and how stiffly it does. */
const LEAN = 0.26, UPRIGHT = 110, WOBBLE = 4

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** From its middle, the way it points and how it moves; `turning` is in radians a second. */
export function rod(form: Long, at: Vec3, way: Vec3, v: Vec3, turning: Vec3, weight: number): Rod {
  const end = (far: number, radius: number, share: number): End => { const arm = unit(way).map(x => x * far) as Vec3, p = add(at, arm); return { at: p, was: [...p], v: add(v, cross(turning, arm)), radius, weight: weight * share } }
  return { ends: [end(form.foot, form.thin, 1 - form.share), end(form.head, form.thick, form.share)], form, rest: 0, stands: false, squash: 0, on: [0, 0], for: [0, 0] }
}
export const pointing = ({ ends: [foot, head] }: Rod): Vec3 => unit(sub(head.at, foot.at))
export const middleOf = (one: Rod): Vec3 => add(one.ends[0].at, pointing(one), -one.form.foot)
/** Upright on whatever is at this height under it, and still. */
export function stand(one: Rod, ground: number) {
  const [foot, head] = one.ends, { at: [x, , z] } = { at: middleOf(one) }, y = ground + foot.radius + 0.002
  foot.at = [x, y, z]; head.at = [x, y + one.form.head - one.form.foot, z]
  for (const end of one.ends) { end.was = [...end.at]; end.v = [0, 0, 0] }
  one.rest = 1; one.stands = true
}
/** True on the frame it lands hard enough to be heard. */
export function topple(one: Rod, seconds: number, world: World, stuff: Stuff): boolean {
  one.squash = Math.max(0, one.squash - seconds * 5)
  if (one.rest >= 1) return false
  const dt = Math.min(0.05, seconds), [foot, head] = one.ends, far = one.form.head - one.form.foot, all = foot.weight + head.weight, k = head.weight / all
  const was = sub(head.v, foot.v)
  let way = pointing(one), landed = false
  // What is rigid moves as one: its middle, and its turning round that.
  const along = (p: Vec3, q: Vec3): Vec3 => add([p[0] * (1 - k), p[1] * (1 - k), p[2] * (1 - k)], q, k)
  const go = along(foot.v, head.v), turning = cross(way, sub(head.v, foot.v)).map(x => x / far) as Vec3
  go[1] -= LOOSE.weight * dt
  const angle = long(turning) * dt, middle = add(along(foot.at, head.at), go, dt)
  if (angle > 1e-6) { const axis = unit(turning), side = cross(axis, way); way = unit(add(way.map(x => x * Math.cos(angle)) as Vec3, side, Math.sin(angle))) }
  foot.v = add(go, cross(turning, way), -far * k); head.v = add(go, cross(turning, way), far * (1 - k))
  const goal = [add(middle, way, -far * k), add(middle, way, far * (1 - k))] as const, { on } = one
  for (const [i, end] of one.ends.entries()) {
    let move = sub(goal[i]!, end.at), met = -1
    for (let part = 0; part < 3 && long(move) > 1e-6; part++) {
      const to = add(end.at, move), wall = world.trace(end.at, to, end.radius)
      if (!wall) { end.at = to; break }
      const n = wall.normal, into = -dot(end.v, n)
      end.at = add(wall.point, n, 0.002); move = move.map(x => x * (1 - wall.at)) as Vec3; move = add(move, n, -Math.min(0, dot(move, n)))
      met = Math.max(met, n[1])
      if (into > 0) {
        // Struck on one end: that end stops, the whole of it slows, and the rest becomes turning.
        const other = one.ends[1 - i]!, axial = dot(n, way), aside = add(n, way, -axial), easy = dot(aside, aside) / end.weight + axial * axial / all, push = (1 + (into > 1 ? stuff.springs : 0)) * into / easy
        end.v = add(add(end.v, aside, push / end.weight), way, push * axial / all); other.v = add(other.v, way, push * axial / all)
        if (into > 1) { landed = true; one.squash = Math.min(1, into / 9) }
      }
      if (n[1] > 0.6) { const rub = Math.max(0, 1 - stuff.grip * dt); end.v[0] *= rub; end.v[2] *= rub }
    }
    if (met >= 0) { on[i as 0] = met; one.for[i as 0] = 4 } else if (one.for[i]! > 0) one.for[i as 0]-- ; else on[i as 0] = 0
  }
  // The ends keep their distance: whichever is free gives way.
  const now = sub(head.at, foot.at), off = long(now) - far, u = unit(now), firm = on.map(x => x > 0), give = firm[0] === firm[1] ? 1 - k : firm[0] ? 1 : 0
  for (const [end, by] of [[head, -off * give], [foot, off * (1 - give)]] as const) { if (Math.abs(by) < 1e-7) continue; const to = add(end.at, u, by), wall = world.trace(end.at, to, end.radius); end.at = wall ? add(wall.point, wall.normal, 0.002) : to }
  // On its foot, and nearly straight: it rights itself.
  const lean: Vec3 = [head.at[0] - foot.at[0], 0, head.at[2] - foot.at[2]], out = long(lean) / far
  one.stands = on[0]! > 0.9 && head.at[1] > foot.at[1] && out < LEAN
  if (one.stands) for (const i of [0, 2] as const) { foot.v[i] *= Math.max(0, 1 - 14 * dt); head.v[i] = foot.v[i] + was[i] * (1 - WOBBLE * dt) - lean[i] * UPRIGHT * dt }
  const slow = Math.max(long(foot.v), long(head.v)) < Math.max(stuff.still, LOOSE.weight * dt * 1.2)
  const lies = on[0]! > 0.6 && on[1]! > 0.6, slope = Math.min(1, ...on.filter(x => x > 0)), holds = Math.sqrt(Math.max(0, 1 - slope * slope)) <= slope * stuff.holds
  if (slow && holds && (lies || (one.stands && out < 0.02))) {
    one.rest = Math.min(1, one.rest + seconds * 4 + 0.05)
    for (const end of one.ends) end.v = [0, 0, 0]
  } else one.rest = 0
  return landed
}

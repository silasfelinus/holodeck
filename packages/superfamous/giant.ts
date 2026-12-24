// Being large, and being small (owner direction 2026-12-24: "Is there a reason the growing effect
// looks like the city is shrinking instead of me growing?", and then "when you grow or
// shrink we aren't changing the height of the eye camera"). The city keeps its own size and
// stays where it is, and the visitor's eyes go up or down in it, so nothing in it turns into a toy: two eyes
// as far apart as ever see a street as wide as ever, from higher up. What makes it
// a body and not a lift is worked out here: how high the eyes are, how much slower
// something so heavy moves, and where its two feet come down. Pure numbers in the
// city's metres and seconds.
import type { Vec3 } from './plan.ts'

/** `heavy`: how much of their quickness goes as they grow. `shows`: from what size there is a body to see. */
export const GIANT = { heavy: 0.35, shows: 1.25, wide: 0.15, reach: 0.34, step: 0.34, lift: 0.2, rise: 11, gentle: 5, sinks: 3.5, hand: 0.5, low: 0.12, reads: 0.62 }
/**
 * How high the eyes are above their feet. `tall` is what the headset measures now and
 * `stands` what it measured before they grew: a nod or a crouch stays the size it is,
 * or every small sway of the head would throw a giant about. Somebody small who ducks has less
 * and less room to duck in, and never sees the street from below.
 */
export function heightOf(size: number, tall: number, stands: number): number {
  const base = stands * size, nod = tall - stands
  if (size >= 1 || nod >= 0) return base + nod
  const own = Math.max(0, Math.min(1, size * 2 - 1))
  return Math.max(GIANT.low, base + nod * own + (base * Math.exp(nod / base) - base) * (1 - own))
}
/** How large hands are, and how far they reach. Really small ones would be too near the eyes for both to look at, so they stop at half. */
export const handsOf = (size: number) => size >= 1 ? size : Math.max(GIANT.hand, size)
/** How fast time goes for a body this large, against its own: it walks with longer steps, and fewer, and somebody small scurries. */
export const paceOf = (size: number) => size === 1 ? 1 : size > 1 ? size ** -GIANT.heavy : size ** -0.4
/** The next size on the way to `wish`: quick, and never so quick that the eyes go up or down faster than a fast lift. */
export function grow(size: number, wish: number, stands: number, seconds: number, quick: boolean, gentle = false): number {
  const dt = Math.min(0.05, seconds), gap = Math.log(wish / size), most = Math.min(gentle ? GIANT.gentle : GIANT.rise, Math.max(size, wish) > 1 ? Infinity : GIANT.sinks) * dt / Math.max(0.5, stands)
  if (Math.abs(gap) < 0.012 && Math.abs(wish - size) <= most) return wish
  const next = size * Math.exp(gap * (1 - Math.exp(-dt * (quick ? 16 : 5))))
  return Math.max(size - most, Math.min(size + most, next))
}
/** Three spurts, as somebody does who has eaten the wrong mushroom: when each comes, and how large it leaves them. */
export const SPURTS: readonly (readonly [after: number, size: number])[] = [[0, 1.7], [0.5, 2.7], [1, 4.2]]

export type Foot = { at: Vec3; from: Vec3; to: Vec3; t: number; long: number }
/** Two feet under a body: one stands while the other swings to where the body will be. */
export class Stride {
  readonly feet: readonly [Foot, Foot] = [foot(), foot()]
  private last = 1
  private up = true
  /**
   * `middle` is between the feet, on the ground or off it; `speed` how fast that goes.
   * `ground` finds what is underfoot. Returns where a foot came down.
   */
  step(seconds: number, middle: Vec3, speed: Vec3, yaw: number, size: number, grounded: boolean, ground: (x: number, z: number, feet: number) => number): Vec3[] {
    const dt = Math.min(0.05, seconds), down: Vec3[] = [], long = GIANT.step / paceOf(size), pace = Math.hypot(speed[0], speed[2])
    const home = (i: number, ahead: number): Vec3 => { const side = (i ? 1 : -1) * GIANT.wide * size, x = middle[0] + Math.cos(yaw) * side + speed[0] * ahead, z = middle[2] - Math.sin(yaw) * side + speed[2] * ahead; return [x, 0, z] }
    if (!grounded) { this.up = true; this.feet.forEach((f, i) => { const at = home(i, 0); f.at = [at[0], middle[1], at[2]]; f.t = 1 }); return down }
    if (this.up) {
      this.up = false
      this.feet.forEach((f, i) => { const at = home(i, 0); f.at = [at[0], ground(at[0], at[2], middle[1]), at[2]]; f.t = 1; down.push([...f.at]) })
      return down
    }
    for (const f of this.feet) {
      if (f.t >= 1) continue
      f.t = Math.min(1, f.t + dt / f.long)
      const k = f.t * f.t * (3 - 2 * f.t)
      f.at = [f.from[0] + (f.to[0] - f.from[0]) * k, f.from[1] + (f.to[1] - f.from[1]) * k + Math.sin(Math.PI * f.t) * GIANT.lift * size, f.from[2] + (f.to[2] - f.from[2]) * k]
      if (f.t >= 1) down.push([...f.at])
    }
    if (this.feet.some(f => f.t < 1)) return down
    // The one left furthest behind goes next; after a stop both come home.
    const far = this.feet.map((f, i) => { const at = home(i, 0); return Math.hypot(at[0] - f.at[0], at[2] - f.at[2]) }), first = far[0]! > far[1]! + 0.02 * size ? 0 : far[1]! > far[0]! + 0.02 * size ? 1 : 1 - this.last
    if (far[first]! < (pace > 0.3 * size ? GIANT.reach * 0.55 : 0.1) * size) return down
    // Further than a step can mend: they were carried there.
    if (far[first]! > 3 * size) { this.feet.forEach((f, i) => { const at = home(i, 0); f.at = [at[0], ground(at[0], at[2], middle[1]), at[2]] }); return down }
    const f = this.feet[first]!, to = home(first, long * 1.15)
    f.from = [...f.at]; f.to = [to[0], ground(to[0], to[2], middle[1]), to[2]]; f.t = 0; f.long = long; this.last = first
    return down
  }
}
function foot(): Foot { return { at: [0, 0, 0], from: [0, 0, 0], to: [0, 0, 0], t: 1, long: 1 } }
/** Where a joint bends between two ends, `a` and `b` long, toward `out`. */
export function bend(from: Vec3, to: Vec3, a: number, b: number, out: Vec3): Vec3 {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], far = Math.hypot(...d) || 1e-6, reach = Math.min(far, (a + b) * 0.999), along = (reach * reach + a * a - b * b) / (2 * reach), side = Math.sqrt(Math.max(0, a * a - along * along))
  const n = d.map(v => v / far) as Vec3, lean = out[0] * n[0] + out[1] * n[1] + out[2] * n[2], p: Vec3 = [out[0] - n[0] * lean, out[1] - n[1] * lean, out[2] - n[2] * lean], long = Math.hypot(...p) || 1
  return [from[0] + n[0] * along + p[0] / long * side, from[1] + n[1] * along + p[1] / long * side, from[2] + n[2] * along + p[2] / long * side]
}

// The shapes of what play.ts has to play with: a squid, a seahorse, a drum, a fan worm and a
// string of lamps, made in code. A vertex's fourth colour is how much it glows; `own` is how
// far it moves, and where along the body it is (for the garland and the worm, as for corals).
import { seeded } from '../space-couch/sculpt.ts'
import type { Vec3 } from './plan.ts'
import { Maker, faced } from './shapes.ts'
import type { Shape } from './shapes.ts'

const TAU = Math.PI * 2
type Paint = readonly [number, number, number, number]
const grey = (k: number, glow = 0): Paint => [k, k, k, glow]

/** About a metre long, the tip of its mantle toward z, which is the way it goes. `own[1]`: 0 at the tip, 1 at the eyes, 2 at the ends of the arms. */
export function squid(): Shape {
  const m = new Maker()
  m.tube(Array.from({ length: 8 }, (_, i) => [0, 0, 0.62 - i / 7 * 0.62] as Vec3), t => 0.012 + 0.115 * Math.sin(Math.min(1, t * 1.25) * 1.5708) * (1 - 0.12 * t), 9, t => grey(0.7 + 0.3 * t, 0.12), t => [1, t], false)
  // Two fins at the tip, seen from both sides.
  for (const s of [-1, 1]) for (const face of [1, -1]) {
    const ids = ([[0.03, 0.60, 0], [0.24, 0.44, 1], [0.05, 0.30, 0.2]] as const).map(([x, z, k]) => m.at().point([s * x, 0.004 * face, z], [0, face, 0], grey(0.95, k ? 0.6 : 0.15), [2 + k, (0.62 - z) / 0.62]))
    m.face(...(s * face > 0 ? ids : ids.reverse()))
  }
  m.ball([0, 0, -0.05], [0.085, 0.075, 0.09], 8, 5, () => grey(0.85, 0.1), () => [0, 1])
  for (const s of [-1, 1]) m.ball([s * 0.075, 0.012, -0.05], [0.034, 0.04, 0.04], 6, 4, up => up > -0.4 ? [0.05, 0.08, 0.1, 0] : [1, 1, 1, 0.9], () => [0, 1])
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU, long = i % 4 === 1 ? 0.62 : 0.34, s = Math.sin(a), c = Math.cos(a)
    m.tube([0, 0.4, 0.75, 1].map(t => [s * (0.045 + 0.03 * Math.sin(t * 2.6)), c * (0.04 + 0.03 * Math.sin(t * 2.6)), -0.11 - long * t] as Vec3), t => 0.018 * (1 - 0.75 * t), 3, t => grey(0.8, 0.15 + 0.75 * t * t), t => [0, 1 + t], false)
  }
  return faced(m.s)
}
/** Half a metre tall and looking toward z, its middle at the origin. `own[0]`: how far it curls and flutters; `own[1]`: 0 at the crown, 1 at the tip of the tail. */
export function seahorse(): Shape {
  const m = new Maker(), path: Vec3[] = []
  // Down the neck, out over the belly, and a tail that curls in under it.
  for (const [y, z] of [[0.21, 0.02], [0.17, -0.025], [0.11, -0.03], [0.05, 0.0], [-0.01, 0.02], [-0.07, 0.005], [-0.12, -0.025], [-0.17, -0.035], [-0.215, -0.01], [-0.232, 0.03], [-0.215, 0.062], [-0.185, 0.06], [-0.178, 0.036]] as const) path.push([0, y, z])
  const wide = [0.03, 0.033, 0.045, 0.06, 0.064, 0.052, 0.036, 0.026, 0.02, 0.016, 0.012, 0.009, 0.006]
  m.tube(path, t => wide[Math.round(t * 12)]! * (Math.round(t * 12) % 2 ? 1.1 : 0.92), 6, t => grey(Math.round(t * 12) % 2 ? 1.05 : 0.7, Math.round(t * 12) % 2 ? 0.3 : 0.05), t => [t * t, t], false)
  m.ball([0, 0.225, 0.03], [0.034, 0.038, 0.045], 7, 5, () => grey(0.95, 0.1), () => [0, 0]); m.tube([[0, 0.215, 0.06], [0, 0.2, 0.1], [0, 0.192, 0.13]], t => 0.017 - 0.006 * Math.sin(t * 3), 5, () => grey(0.9, 0.1), () => [0, 0])
  for (const s of [-1, 1]) m.ball([s * 0.03, 0.235, 0.045], [0.01, 0.012, 0.012], 5, 3, () => [0.02, 0.03, 0.05, 0], () => [0, 0])
  // A crown, and a fin on its back that never stops.
  for (const [x, z] of [[-0.016, 0.015], [0.016, 0.015], [0, -0.005]] as const) m.at([0, 0.255, 0.02]).tube([[x, 0, z - 0.02], [x * 1.9, 0.035, z * 1.6 - 0.035]], t => 0.008 * (1 - 0.7 * t), 3, t => grey(1, 0.4 + 0.6 * t), () => [0, 0])
  m.at(); for (const face of [1, -1]) { const ids = ([[0.07, -0.035], [0.075, -0.1], [0.03, -0.115], [0.0, -0.08], [0.0, -0.03]] as const).map(([y, z]) => m.point([0.002 * face, y, z], [face, 0, 0], grey(1.1, z < -0.07 ? 0.8 : 0.2), [z < -0.07 ? 3 : 0, 0.4])); m.face(...(face > 0 ? ids : ids.reverse())) }
  return faced(m.s)
}
/** A coral with a skin across it; its middle is the middle of the skin, a metre is its radius, and the stalk goes down to `down`. `own[0]`: how far the skin gives. */
export function drum(down: number): Shape {
  const m = new Maker(), wave = (t: number) => 1 + 0.05 * Math.sin(t * 5) + 0.03 * Math.sin(t * 9 + 1)
  m.lathe([[0.9, -down], [0.42, -down + 0.35], [0.3, -down * 0.55], [0.36, -0.9], [0.86, -0.34], [1.02, -0.1], [1.08, 0.02], [0.98, 0.05]], 10, r => grey(0.34 + r * 0.05, r > 5 ? 0.35 : 0), () => [0, 0], { bump: t => wave(t) })
  m.lathe([[0.97, 0.045], [0.72, 0], [0.62, 0], [0.34, 0], [0.26, 0], [0.01, 0]], 14, r => grey(r === 1 || r === 2 ? 1.1 : 0.85, r === 0 ? 0.9 : r === 1 || r === 2 ? 0.75 : r > 3 ? 0.6 : 0.3), r => [r ? 1 - [0, 0.72, 0.62, 0.34, 0.26, 0][r]! : 0, 0.1 * r])
  return faced(m.s)
}
/** One crown on its stalk. `position` says which corner it is: round the crown, and 0 the ground, 1 where the crown begins, 2 its rim. The shader stands it up. */
export const WORM_SIDES = 6
export function worm(): Shape {
  const m = new Maker()
  for (const y of [0, 1]) for (const x of [-1, 1]) m.point([x, y, 0], [0, 0, 1], grey(0.6), [0, y])
  m.face(0, 1, 3, 2)
  for (const row of [1, 2]) for (let k = 0; k <= WORM_SIDES; k++) { const a = k / WORM_SIDES * TAU; m.point([Math.sin(a), row, Math.cos(a)], [Math.sin(a), 0.6, Math.cos(a)], grey(1, row - 1), [k / WORM_SIDES, row]) }
  for (let k = 0; k < WORM_SIDES; k++) { const a = 4 + k; m.face(a, a + 1, a + WORM_SIDES + 2, a + WORM_SIDES + 1) }
  return m.s
}
/** A string with five lamps on it, a metre long, hanging from the origin. */
export function garland(): Shape {
  const m = new Maker(), lost = seeded(7), sway = (y: number) => 0.2 * y * y
  for (const face of [1, -1]) { const first = m.s.positions.length / 3; for (let k = 0; k <= 4; k++) for (const e of [-1, 1]) m.point([e * 0.006, -k / 4, 0], [0, 0.2, face], grey(0.5), [sway(k / 4), k * 0.6]); for (let k = 0; k < 4; k++) { const a = first + k * 2; if (face > 0) m.face(a, a + 1, a + 3, a + 2); else m.face(a, a + 2, a + 3, a + 1) } }
  for (let i = 0; i < 5; i++) { const y = 0.22 + i * 0.19 + lost() * 0.05; m.ball([(lost() - 0.5) * 0.05, -y, (lost() - 0.5) * 0.05], [0.026 + 0.012 * (i % 2), 0.036 + 0.012 * (i % 2), 0.026 + 0.012 * (i % 2)], 4, 2, () => grey(1.1, 0.95), () => [sway(y), y * 2.4]) }
  return faced(m.s)
}
/** Five blades, a metre tall at the most, each lit toward its tip. */
export function tuft(): Shape {
  const m = new Maker(), lost = seeded(23)
  for (let i = 0; i < 5; i++) { const a = i * 2.4, s = Math.sin(a), c = Math.cos(a), high = 0.55 + 0.45 * lost(), out = 0.05 + 0.05 * i, lean = 0.12 + 0.2 * lost(); m.face(m.point([s * out - c * 0.075, 0, c * out + s * 0.075], [s, 0.6, c], grey(0.6, 0.38), [0, a]), m.point([s * out + c * 0.075, 0, c * out - s * 0.075], [s, 0.6, c], grey(0.6, 0.38), [0, a]), m.point([s * (out + lean), high, c * (out + lean)], [s, 0.6, c], grey(1.15, 1), [0.42, a])) }
  return m.s
}

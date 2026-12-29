// The new shore stays south of the original surf band and blankets: open paths
// between two beds of twelve-note flora, a listening pavilion and distant ruins.
import { Kit, LIT, NONE, TAU, TONES, paint } from './kit.ts'
import type { Kitted } from './kit.ts'
import { ground, RESORT_CONSOLE, RESORT_SEATS } from './plan.ts'
import type { Vec3 } from './plan.ts'

const T = TONES
export const GARDEN = Array.from({ length: 12 }, (_, note) => {
  const x = note % 2 === 0 ? -29 : -25.5
  const z = -8.5 + Math.floor(note / 2) * 3
  return { at: [x, ground(x, z), z] as Vec3, note, yaw: note * 2.4, size: 0.75 + (note % 3) * 0.12 }
})
export const RESORT: Vec3 = [-27, 0, 14.2]
export const RESORT_POSTS: readonly Vec3[] = [
  [-29.2, 0, 12], [-24.8, 0, 12], [-29.2, 0, 16.4], [-24.8, 0, 16.4],
]
const roofAt = (z: number) => 3.09 + (z - RESORT[2]) * 0.6 / 5.04
export const RUINS: readonly Vec3[] = [[-51, 0, 13], [-59, 0, 6], [-71, 0, 1]]

/** One reusable specimen: a sculpted stem, folded luminous petals and a many-faceted heart.
 * The opening material uses the instance's note and only expands the tagged petals.
 */
export function bloom(): Kitted {
  const m = new Kit()
  m.lathe([[0.22, 0], [0.19, 0.13], [0.075, 0.8], [0.13, 1.12]], 8,
    () => paint(T.teal), () => NONE)
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, x = Math.cos(a), z = Math.sin(a)
    m.tag = [0.55, i]
    m.plate([[0, 1.03, 0], [0.39 * x - 0.17 * z, 1.18, 0.39 * z + 0.17 * x],
      [0.64 * x, 1.59, 0.64 * z], [0.39 * x + 0.17 * z, 1.18, 0.39 * z - 0.17 * x]],
      [x, 0.8, z], paint(i % 2 ? T.hot : T.lilac, 0.8), [0, 0])
    // The underside has real thickness: the opening shader renders both faces.
    m.plate([[0, 1.00, 0], [0.39 * x + 0.17 * z, 1.15, 0.39 * z - 0.17 * x],
      [0.64 * x, 1.56, 0.64 * z], [0.39 * x - 0.17 * z, 1.15, 0.39 * z + 0.17 * x]],
      [-x, -0.8, -z], paint(T.plum, 0.5), [0, 0])
  }
  m.tag = [0, 0]
  m.lathe([[0.13, 1.05], [0.19, 1.28], [0.12, 1.49], [0.015, 1.67]], 6,
    () => paint(T.toxic, 0.85), () => [0, 0])
  return m.done()
}

/** Faceted crystals flank the plants without filling the path. */
export function gardenCrystals(): Kitted {
  const m = new Kit()
  for (const { at, note } of GARDEN) {
    const x = at[0] + (note % 2 === 0 ? -0.65 : 0.65), z = at[2] + 0.27
    for (let i = 0; i < 3; i++) {
      m.at([x + (i - 1) * 0.24, ground(x, z), z], note * 0.9 + i, (i - 1) * 0.13)
      const h = 0.44 + 0.18 * ((note + i) % 4)
      m.lathe([[0.12, 0], [0.15, h * 0.65], [0.015, h]], 5,
        (row, turn) => paint(row === 2 ? T.cream : T.mint, 0.65, 0.66 + 0.20 * Math.cos(turn)),
        () => [note, 0])
    }
  }
  return m.done()
}

/** Googie roof, chrome poles, cantilevered benches and a clear opening to the ocean. */
export function resort(): Kitted {
  const m = new Kit()
  for (const at of RESORT_POSTS) {
    // The roof rises toward the sea, and every post goes up to it.
    m.at(at).rod([0, 0, 0], [0, roofAt(at[2]), 0], 0.085, 8, paint(T.chrome))
    m.rod([0, 0.18, 0], [0, 0.75, 0], 0.105, 8, paint(T.teal, 0.5), [LIT.neon, 0])
  }
  m.at(RESORT)
  m.plate([[-2.55, 2.8, -2.52], [2.55, 2.8, -2.52], [2.55, 3.4, 2.52], [-2.55, 3.4, 2.52]],
    [0, 1, -0.12], paint(T.teal))
  m.plate([[-2.55, 2.78, -2.52], [-2.55, 3.38, 2.52], [2.55, 3.38, 2.52], [2.55, 2.78, -2.52]],
    [0, -1, 0.12], paint(T.cream))
  for (const x of [-2.55, 2.55]) {
    m.rod([x, 2.81, -2.52], [x, 3.41, 2.52], 0.055, 6, paint(T.hot, 0.75), [LIT.neon, 0])
  }
  m.rod([-2.55, 3.4, 2.52], [2.55, 3.4, 2.52], 0.055, 6, paint(T.sunny, 0.75), [LIT.bass, 0])
  // A freestanding atomic-age console, to the side so it never clips the picture.
  m.at(RESORT_CONSOLE.at, RESORT_CONSOLE.yaw)
  m.lathe([[0.32, 0], [0.28, 0.09], [0.14, 0.54], [0.19, 0.72]], 10, () => paint(T.chrome), () => NONE)
  m.block([1.27, 0.94, 0.19], [0, 1.14, -0.13], () => paint(T.teal))
  m.block([1.31, 0.065, 0.23], [0, 1.62, -0.13], () => paint(T.chrome))
  for (const at of RESORT_SEATS) {
    m.at(at)
    m.block([1.5, 0.16, 0.62], [0, 0.32, 0], () => paint(T.hot))
    m.block([1.5, 0.55, 0.13], [0, 0.55, -0.32], () => paint(T.teal))
    for (const x of [-0.55, 0.55]) m.rod([x, 0, 0], [x, 0.29, 0], 0.055, 7, paint(T.chrome))
  }
  return m.done()
}

/** Monumental abandoned antenna arrays on the dunes, not in the navigable sand. */
export function atomicRuins(): Kitted {
  const m = new Kit()
  for (const [i, at] of RUINS.entries()) {
    m.at([at[0], ground(at[0], at[2]), at[2]], i * 0.45)
    const h = 7 + i * 2
    m.block([2.8, 0.7, 2.8], [0, 0.35, 0], () => paint(T.stone))
    m.block([0.72, h, 0.9], [0, h / 2, 0], () => paint(T.concrete))
    m.rod([0, h - 1, 0], [0, h + 0.7, 0], 0.23, 8, paint(T.chrome))
    for (let k = 0; k < 10; k++) {
      const a = k * TAU / 10, b = (k + 1) * TAU / 10
      const edge = (angle: number): Vec3 => [3 * Math.cos(angle), h + 3 * Math.sin(angle), -0.4]
      // A broken circular aerial; a missing arc is part of its silhouette.
      if (k !== i && k !== i + 1) {
        m.rod(edge(a), edge(b), 0.12, 6, paint(T.chrome))
        m.rod([0, h, 0.5], edge(a), 0.055, 5, paint(T.slate))
      }
    }
    m.ball([0, h, 0.6], [0.36, 0.36, 0.36], 8, 5,
      () => paint(T.toxic, 0.7), () => [i * 4, 0])
  }
  return m.done()
}

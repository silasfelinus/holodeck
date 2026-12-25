// Where whoever lives in the glen is, at any second (Conductor resonance-worlds t-016, t-017):
// fairies in their figures, the acorn folk on their way, and the hundreds of lights of a Fairy
// Gathering. The same for the same second, with nothing kept between two frames. The lights work
// out their own places in the shader from gatherAt's sums; here they are for the tests.
import { smooth } from '../space-couch/sculpt.ts'
import { ARCH, CAPS, GLEN, OAK, TREES, ground } from './plan.ts'
import type { Vec3 } from './plan.ts'

const TAU = Math.PI * 2, [, , AZ] = GLEN.altar
export const FAIRIES = 16
/** The figures they dance. With no music each keeps to a tree of her own. */
export const FIGURES = ['ring', 'chain', 'spiral'] as const
const near = TREES.filter(t => !t.far)
/** `beats`: turns of the dance; `lively` 0 to 1 widens the bounce. */
export function fairyAt(i: number, figure: number, beats: number, now: number, lively: number): Vec3 {
  const k = i / FAIRIES, a = k * TAU + beats * TAU / 32, hop = Math.sin(beats * Math.PI + i * 2.1) * (0.10 + 0.14 * lively)
  if (figure === 1) {
    // Hands across, in and out: half of them go one way round and half the other.
    const s = i % 2 ? 1 : -1, b = k * TAU + s * beats * TAU / 32, r = 6.6 + 1.15 * Math.sin(b * 4 + (s > 0 ? 0 : Math.PI))
    return [Math.sin(b) * r, 1.75 + 0.35 * Math.sin(b * 2) + hop, AZ + Math.cos(b) * r]
  }
  if (figure === 2) { const u = (k + beats / 64) % 1, b = u * TAU * 2.5 + now * 0.1, r = 4.6 - 2.5 * u; return [Math.sin(b) * r, 1.5 + 4 * u + hop * 0.6, AZ + Math.cos(b) * r] }
  const r = 5.4 + 0.5 * Math.sin(now * 0.3 + i); return [Math.sin(a) * r, 1.9 + 0.45 * Math.sin(a * 3) + hop, AZ + Math.cos(a) * r]
}
/** At rest: round her own tree, or over the pool's edge, up and down as moths go. */
export function fairyHome(i: number, now: number): Vec3 {
  const t = near[(i * 5 + 1) % near.length]!, s = i % 2 ? 1 : -1, a = s * (now * (0.16 + 0.02 * (i % 5)) + i * 2.4), r = 1.9 + 0.8 * Math.sin(now * 0.23 + i * 1.7), inward = 0.84
  return [t.at[0] * inward + Math.sin(a) * r, 2.1 + 1.3 * Math.sin(now * 0.31 + i * 1.3) + 0.12 * Math.sin(now * 2.3 + i), t.at[2] * inward + Math.cos(a) * r]
}

// ---- The acorn folk: from behind the oak, round the clearing and out by the arch.
export const FOLK = 14
/** Seconds the whole walk takes for one of them, and between two of them. */
export const WALK = 62, GAP = 1.35
const PATH: readonly (readonly [number, number])[] = [[-6.2, 21.5], [-5, 16.4], [-3.4, 12.6], [-3.7, 8.2], [-4.6, 4.2], [-4.2, 0.2], [-1.9, -2.3], [1.4, -2.6], [2.9, -4.6], [1.6, -7.2], [0.5, -9.8], [0, -12.4], [0, -15.6], [0.4, -19.5]]
const along = (t: number): [number, number] => {
  const u = Math.max(0, Math.min(PATH.length - 1.001, t * (PATH.length - 1))), i = Math.floor(u), f = u - i, p = (k: number) => PATH[Math.max(0, Math.min(PATH.length - 1, k))]!, [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
  const at = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)
  return [at(0), at(1)]
}
export type Walker = { at: Vec3; yaw: number; step: number; there: number }
/** One of them `age` seconds after the first set out. `there` 0 to 1: how much of it has come out of the dark. */
export function folkAt(i: number, age: number): Walker {
  const t = (age - i * GAP) / WALK
  if (t <= 0 || t >= 1) return { at: [0, -9, 0], yaw: 0, step: 0, there: 0 }
  const [x, z] = along(t), [nx, nz] = along(Math.min(1, t + 0.004)), [px, pz] = along(Math.max(0, t - 0.004)), step = (age - i * GAP) * 1.75
  return { at: [x + 0.12 * Math.sin(i * 2.7), ground(x, z) + 0.045 * Math.abs(Math.sin(step * Math.PI)), z + 0.1 * Math.cos(i * 1.9)], yaw: Math.atan2(-(nx - px), -(nz - pz)), step, there: smooth(0, 0.05, t) * smooth(1, 0.94, t) }
}
export const FOLK_LASTS = WALK + FOLK * GAP

// ---- The Fairy Gathering.
export const LIGHTS = 960
/** How far each part of it has come, 0 to 1: they arrive, dance in rings, wind up into a tower, open as a great flower, and go home. */
export type Gathering = { come: number; tower: number; flower: number; turn: number }
/** Where one of the lights is; `u` and `v` are its own, 0 to 1. The shader does the same sum. */
export function gatherAt(u: number, v: number, { tower, flower, turn }: Gathering): Vec3 {
  const lane = Math.floor(v * 3), s = lane === 1 ? -1 : 1, a = u * TAU + s * turn * (1 - 0.18 * lane), weave = Math.sin(a * 6 + lane * 2.1 + turn * 2)
  const ring: Vec3 = [Math.sin(a) * (5.6 + lane * 0.95 + 0.5 * weave), 1.15 + lane * 0.75 + 0.35 * Math.cos(a * 6 + turn * 2), Math.cos(a) * (5.6 + lane * 0.95 + 0.5 * weave)]
  const b = u * TAU * 5 + turn * 1.6 + lane * TAU / 3, high = 2.2 + u * 6.4, r = 1.15 + 0.55 * Math.sin(u * 9 + turn) + 1.6 * (1 - u) ** 3
  const column: Vec3 = [Math.sin(b) * r, high, Math.cos(b) * r]
  // Twelve petals, one for each note; every light lies on the edge or the rib of one.
  const petal = Math.floor(u * 12), w = (u * 12 - petal) * 2 - 1, out = (v * 7.3) % 1, c = (petal + 0.5) / 12 * TAU + turn * 0.18 + w * 0.24 * Math.sin(Math.PI * Math.min(1, out * 1.02)), R = 0.7 + 6.6 * out
  const open: Vec3 = [Math.sin(c) * R, 7.3 - 2.6 * out * out + 1.0 * Math.sin(out * Math.PI), Math.cos(c) * R]
  const k = smooth(0, 1, Math.max(0, Math.min(1, tower * 1.6 - u * 0.6))), f = smooth(0, 1, Math.max(0, Math.min(1, flower * 1.5 - out * 0.5)))
  return [0, 1, 2].map(i => { const one = ring[i]! + (column[i]! - ring[i]!) * k; return one + (open[i]! - one) * f + (i === 2 ? AZ : 0) }) as Vec3
}
/** Where a moth settles for somebody who keeps still: a little below the eyes and in reach. */
export function mothAt(i: number, eyes: Vec3, yaw: number, now: number, come: number): Vec3 {
  const side = [0, -1, 1][i % 3]!, a = yaw + 0.10 + side * 0.40, far = 0.86 + 0.10 * Math.abs(side), perch: Vec3 = [eyes[0] + Math.sin(a) * far, eyes[1] - 0.30 - 0.04 * i, eyes[2] + Math.cos(a) * far]
  const b = now * (0.8 + 0.1 * i) + i * 2.1, r = 1.5 + 5 * (1 - come), away: Vec3 = [perch[0] + Math.sin(b) * r, perch[1] + 0.5 + 0.45 * Math.sin(now * 1.7 + i) + 1.6 * (1 - come), perch[2] + Math.cos(b) * r], k = smooth(0.55, 1, come)
  return [0, 1, 2].map(n => away[n]! + (perch[n]! - away[n]!) * k + (n === 1 ? 0.012 * Math.sin(now * 1.3 + i) : 0)) as Vec3
}
/** The spots a hand can wake, for the page's own checks: a cap of the trail and the oak's face. */
export const capTop = (note: number): Vec3 => { const c = CAPS[note]!; return [c.at[0], c.high * 0.86 + c.wide * 0.62, c.at[2]] }
export const OAK_FACE: Vec3 = [0, 4.2, OAK.at[2] - OAK.radius]
export const OUT: Vec3 = [ARCH.at[0], 1.6, ARCH.at[2]]

// Everybody who dances on this beach or off it (Conductor resonance-worlds t-033), each as one
// mesh hung on bones (rig.ts). All of them are our own, and nobody's film. They look along +z.
// How they move is in dance.ts.
import { ALWAYS, Kit, LIT, NONE, TAU, TONES, blend, paint } from './kit.ts'
import type { Kitted, Own, Paint } from './kit.ts'
import { CABANA, CABANAS } from './plan.ts'
import type { Vec3 } from './plan.ts'
import { chain } from './rig.ts'
import type { Bone } from './rig.ts'

const T = TONES
export type Puppet = { shape: Kitted; bones: readonly Bone[] }
/** Which bone carries what is at a height, or that far along: straight lines between the places named. */
const ramp = (...stops: readonly (readonly [at: number, bone: number])[]) => (v: number): number => { let i = 0; while (i < stops.length - 2 && v > stops[i + 1]![0]) i++; const [a, x] = stops[i]!, [b, y] = stops[i + 1]!, t = Math.max(0, Math.min(1, (v - a) / (b - a))); return x + (y - x) * t }
const by = (of: (v: number) => number, axis: 0 | 1 | 2 = 1) => (at: Vec3): Own => [of(at[axis]), 0]
const on = (m: Kit, bone: number) => { m.tag = [bone, 0]; return m }
/** An eye that looks along +z, a little to `side`. */
function eye(m: Kit, [x, y, z]: Vec3, r: number, iris: Vec3, side = 0, glow = 0.25) {
  m.ball([x, y, z], [r, r, r * 0.8], 14, 10, () => paint([1, 0.98, 0.93], glow), () => ALWAYS)
  m.ball([x + side * r * 0.2, y, z + r * 0.46], [r * 0.62, r * 0.62, r * 0.42], 12, 8, () => paint(iris, 0.5), () => ALWAYS); m.ball([x + side * r * 0.24, y, z + r * 0.66], [r * 0.34, r * 0.38, r * 0.28], 10, 6, () => paint([0.06, 0.03, 0.10]), () => NONE); m.ball([x + side * r * 0.24 - r * 0.18, y + r * 0.24, z + r * 0.86], [r * 0.12, r * 0.12, r * 0.08], 6, 4, () => paint(T.white, 1), () => ALWAYS)
}
/** An upper lid over an eye, open: it turns down about the eye's own middle. */
function lid(m: Kit, [x, y, z]: Vec3, r: number, tone: Vec3, lashes = 0) {
  m.ball([x, y, z], [r * 1.08, r * 1.08, r * 0.9], 14, 8, () => paint(tone), () => NONE, d => d[1] > 0.55 - 0.0 * d[2] && d[2] < 0.62 ? 1 : d[2] < 0.05 || d[1] > 0.55 ? 1 : 0.75)
  for (let i = 0; i < lashes; i++) { const a = (i / Math.max(1, lashes - 1) - 0.5) * 1.7; m.rod([x + Math.sin(a) * r * 0.9, y + r * 0.62, z + r * 0.72 * Math.cos(a)], [x + Math.sin(a) * r * 1.55, y + r * 1.12, z + r * 1.15 * Math.cos(a)], r * 0.07, 4, paint(T.dark), NONE, r * 0.015) }
}
/** Five petals and a heart, facing along `n`. */
function flower(m: Kit, at: Vec3, n: Vec3, r: number, tone: Vec3, own: Own, petals = 5) {
  const side: Vec3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [n[2], 0, -n[0]], l = Math.hypot(...side) || 1, a = side.map(v => v / l) as Vec3, b: Vec3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], p = (q: number, k: number, lift: number): Vec3 => [0, 1, 2].map(i => at[i]! + (a[i]! * Math.cos(q) + b[i]! * Math.sin(q)) * k * r + n[i]! * lift * r) as Vec3
  for (let i = 0; i < petals; i++) { const q = i / petals * TAU; m.plate([p(q, 0.12, 0.12), p(q - 0.42, 0.72, 0.30), p(q - 0.18, 1, 0.16), p(q + 0.18, 1, 0.16), p(q + 0.42, 0.72, 0.30)], n, k => paint(blend(T.white, tone, k ? 0.9 : 0.4), 0.55), own) }
  m.ball([at[0] + n[0] * r * 0.24, at[1] + n[1] * r * 0.24, at[2] + n[2] * r * 0.24], [r * 0.22, r * 0.22, r * 0.22], 8, 5, () => paint(T.sunny, 0.8), () => own)
}
/** A limb through these places, thick as `wide` says, its joints blended over a share of their length. */
function limb(m: Kit, path: readonly Vec3[], wide: readonly number[], first: number, sides: number, colour: (t: number, turn: number) => Paint, own: (t: number, turn: number) => Own = () => NONE, each = 5) {
  const rounds: { at: Vec3; wide: number; deep: number; t: number }[] = []
  for (let i = 0; i < path.length - 1; i++) for (let k = i ? 1 : 0; k <= each; k++) { const u = k / each, a = path[Math.max(0, i - 1)]!, b = path[i]!, c = path[i + 1]!, d = path[Math.min(path.length - 1, i + 2)]!, at = [0, 1, 2].map(n => 0.5 * (2 * b[n]! + (c[n]! - a[n]!) * u + (2 * a[n]! - 5 * b[n]! + 4 * c[n]! - d[n]!) * u * u + (3 * b[n]! - a[n]! - 3 * c[n]! + d[n]!) * u * u * u)) as Vec3, w = wide[i]! + (wide[i + 1]! - wide[i]!) * u; rounds.push({ at, wide: w, deep: w, t: i + u }) }
  let row = 0; const n = path.length - 1
  m.tag = (_, o) => { const v = o[1]; const i = Math.min(n - 1, Math.floor(v)), u = v - i; return [first + (i ? i - 0.5 + Math.min(1, u * 1 + 0.5) : Math.max(0, u - 0.5)) + 0 * row, 0] }
  // `own` is wanted for its light, and the tag for its bone: the place along goes through `own`, and is put right after.
  const from = m.s.positions.length / 3; m.body(rounds, sides, (r, turn) => colour(rounds[r]!.t / n, turn), r => [LIT.none, rounds[r]!.t])
  rounds.forEach((r, i) => { for (let k = 0; k <= sides; k++) { const [who, along] = own(r.t / n, k / sides * TAU), v = from + i * (sides + 1) + k; m.s.own[v * 2] = who; m.s.own[v * 2 + 1] = along } }); row++
}

// --- Tsunamona ------------------------------------------------------------
export const TSUNAMONA = { hips: 0, waist: 1, chest: 2, neck: 3, head: 4, arms: [5, 8, 11, 14], skirt: 17, hair: 20, mouth: 25, lids: 26, tail: 27 } as const
/** Seventeen metres of somebody who has waited a hundred thousand years for a song in four-four. */
export function tsunamona(): Puppet {
  const m = new Kit(), bones: Bone[] = [], SKIN: Vec3 = [0.10, 0.72, 0.62], DEEP: Vec3 = [0.10, 0.38, 0.62], BELLY: Vec3 = [1, 0.84, 0.62], HAIR: Vec3 = [0.92, 0.16, 0.52]
  chain(bones, -1, [[0, 3.2, 0], [0, 5.2, 0], [0, 7, 0], [0, 9.3, 0], [0, 10.1, 0]])
  const arms: readonly (readonly Vec3[])[] = [[[1.55, 8.7, 0], [3.5, 8.0, 0.2], [5.3, 8.3, 0.7]], [[-1.55, 8.7, 0], [-3.5, 8.0, 0.2], [-5.3, 8.3, 0.7]], [[1.45, 7.0, 0.1], [3.0, 5.9, 0.5], [4.4, 5.8, 1.3]], [[-1.45, 7.0, 0.1], [-3.0, 5.9, 0.5], [-4.4, 5.8, 1.3]]]
  for (const path of arms) chain(bones, 2, path)
  chain(bones, 0, [[0, 3.5, 0], [0, 2.1, 0], [0, 0.8, 0]]); chain(bones, 4, [[0, 11.9, -0.9], [0, 10.2, -1.7], [0, 8.3, -1.9], [0, 6.4, -1.9], [0, 4.6, -1.8]]); bones.push({ on: 4, at: [0, 10.75, 1.2] }, { on: 4, at: [0, 11.55, 0.78] }); chain(bones, 0, [[0, 2.6, -1.2], [0, 1.8, -3.2], [0, 1.6, -5.2]])
  // Her body: scales behind, plates in front.
  const height = ramp([3.0, 0], [5.3, 1], [7.1, 2], [9.0, 2], [9.6, 3], [10.2, 4]); m.tag = by(height)
  const torso = ([[-2.2, 1.9, 1.5], [0.2, 1.95, 1.55], [2.2, 2.05, 1.6], [3.3, 2.1, 1.6], [4.3, 1.7, 1.35], [5.2, 1.38, 1.12], [6.2, 1.55, 1.2], [7.2, 1.85, 1.35], [8.1, 1.95, 1.3], [8.8, 1.55, 1.05], [9.3, 0.80, 0.72], [9.9, 0.66, 0.62], [10.3, 0.72, 0.66]] as const).flatMap(([y, w, d], i, all) => { const next = all[i + 1]; return next ? [0, 0.5].map(t => ({ at: [0, y + (next[0] - y) * t, 0] as Vec3, wide: w + (next[1] - w) * t, deep: d + (next[2] - d) * t })) : [{ at: [0, y, 0] as Vec3, wide: w, deep: d }] })
  m.body(torso, 26, (r, t) => { const front = Math.cos(t), y = torso[r]!.at[1]; return front > 0.62 && y > 2.4 && y < 8.6 ? paint(BELLY, 0, r % 2 ? 0.86 : 1.02) : paint(blend(SKIN, DEEP, 0.5 - 0.5 * front), 0, 0.92 + 0.14 * ((r + Math.round(t / TAU * 26)) % 2)) })
  // Fins down her back that carry the notes, and a tail that slaps the water.
  for (let i = 0; i < 6; i++) { const y = 4.2 + i * 1.02, h = 0.55 + 0.35 * Math.sin(i / 5 * Math.PI); m.cut([[0, 0], [h * 1.5, h * 0.2], [h * 1.15, h * 0.7], [h * 1.7, h * 1.2], [0, h * 1.1]].map(([a, b]) => [a!, b!] as const), 0, 0, paint(T.hot, 0.5), paint(T.hot)); const v = m.s.positions.length / 3; void v; m.at([0, y, -1.05 - 0.1 * Math.sin(i)], Math.PI / 2); m.cut([[0, 0], [h * 1.5, h * 0.2], [h * 1.15, h * 0.7], [h * 1.7, h * 1.2], [0, h * 1.1]], -0.06, 0.06, paint(HAIR, 0.55), paint(T.pink, 0.3), [(i * 2) % 12, 0]); m.at() }
  limb(m, [[0, 2.6, -1.2], [0, 1.8, -3.2], [0, 1.6, -5.2], [0, 2.4, -7.0]], [1.0, 0.75, 0.5, 0.18], 27, 12, t => paint(blend(SKIN, DEEP, t))); on(m, 29); m.cut([[0, 2.0], [1.7, 3.4], [0.9, 2.6], [0, 2.9], [-0.9, 2.6], [-1.7, 3.4]].map(([x, y]) => [x!, y!] as const), -7.3, -7.1, paint(HAIR, 0.5), paint(T.pink), [LIT.bands, 0.1])
  // Four arms, bangles on all of them, four fingers to a hand.
  arms.forEach((path, a) => {
    const s = a % 2 ? -1 : 1, first = TSUNAMONA.arms[a]!, end = path[2]!, hand: Vec3 = [end[0] + 0.55 * s, end[1] + 0.12, end[2] + 0.35]; limb(m, [...path, hand], [0.62, 0.50, 0.36, 0.42], first, 12, (t, turn) => Math.cos(turn) > 0.5 ? paint(blend(SKIN, BELLY, 0.45)) : paint(blend(SKIN, DEEP, 0.15 + 0.3 * t), 0, 0.95 + 0.1 * (Math.round(t * 15) % 2)))
    on(m, first + 2); m.ball(hand, [0.46, 0.40, 0.46], 10, 7, () => paint(SKIN), () => NONE)
    for (let f = 0; f < 4; f++) { const b = (f - 1.5) * 0.34, long = f === 0 || f === 3 ? 0.75 : 0.95, p = (k: number, up: number): Vec3 => [hand[0] + s * (0.25 + k) * Math.cos(b * 0.5), hand[1] + 0.12 + b * 0.9 + up, hand[2] + 0.12 + k * 0.35]; m.tube([p(0, 0), p(long * 0.5, 0.05), p(long, 0.20)], t => 0.13 * (1 - 0.45 * t), 6, t => paint(t > 0.8 ? T.hot : SKIN, t > 0.8 ? 0.35 : 0), () => ALWAYS) }
    for (const [k, tone] of [T.sunny, T.hot, T.teal].entries()) { on(m, first + 1.75 + 0 * k); const q = 0.62 + k * 0.13, c: Vec3 = [0, 1, 2].map(i => path[1]![i]! + (path[2]![i]! - path[1]![i]!) * q) as Vec3, ring = Array.from({ length: 13 }, (_, i): Vec3 => { const g = i / 12 * TAU; return [c[0], c[1] + Math.sin(g) * 0.50, c[2] + Math.cos(g) * 0.50] }); m.tag = [first + 1, 0]; m.tube(ring, () => 0.085, 5, () => paint(tone, 0.8), () => [(k * 4 + a * 3) % 12, 0], false) }
  })
  // A garland of sixteen blossoms, a head, and what is in her hair.
  on(m, 2); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, drop = 0.5 - 0.5 * Math.cos(a), x = Math.sin(a) * (1.0 + 0.35 * drop), front = -Math.cos(a), z = front * (0.95 + 0.45 * (front > 0 ? 1 : 0)), y = 9.05 - 1.75 * Math.max(0, front) ** 1.5; flower(m, [x, y, z * 0.98], [Math.sin(a) * 0.5, 0.3, front], 0.52, [T.hot, T.sunny, T.white, T.tangerine][i % 4]!, [i % 12, 0]) }
  on(m, 4); m.ball([0, 11.35, 0.05], [1.5, 1.42, 1.3], 24, 16, up => paint(blend(SKIN, DEEP, 0.15 - 0.15 * up)), () => NONE, d => 1 + 0.10 * Math.max(0, -d[1]) * Math.max(0, d[2])); m.ball([0, 10.72, 0.72], [0.98, 0.60, 0.80], 18, 10, () => paint(blend(SKIN, BELLY, 0.55)), () => NONE)
  for (const s of [-1, 1]) { eye(m, [s * 0.58, 11.55, 0.92], 0.44, T.sunny, -s * 0.5); m.ball([s * 0.24, 10.95, 1.48], [0.07, 0.05, 0.05], 6, 4, () => paint(T.dark), () => NONE); m.ball([s * 0.95, 11.0, 0.98], [0.24, 0.15, 0.1], 8, 5, () => paint(T.hot, 0.35), () => ALWAYS); for (let i = 0; i < 4; i++) { const a = -0.5 + i * 0.36; m.plate([[s * 1.35, 11.2, 0], [s * (1.45 + Math.cos(a) * 1.15), 11.3 + Math.sin(a) * 1.15, -0.25], [s * (1.45 + Math.cos(a + 0.2) * 0.95), 11.3 + Math.sin(a + 0.2) * 0.95, -0.2], [s * (1.45 + Math.cos(a + 0.36) * 1.15), 11.3 + Math.sin(a + 0.36) * 1.15, -0.25]], [0, 0, 1], paint(HAIR, 0.45), [(i * 3 + (s > 0 ? 1 : 0)) % 12, 0]) } m.rod([s * 0.42, 10.62, 1.36], [s * 0.46, 10.95, 1.50], 0.09, 6, paint(T.cream), NONE, 0.02) }
  on(m, 25); m.ball([0, 10.62, 1.30], [0.50, 0.24, 0.24], 14, 8, () => paint([0.55, 0.05, 0.22]), () => NONE); m.ball([0, 10.52, 1.42], [0.26, 0.10, 0.12], 8, 5, () => paint(T.hot, 0.2), () => ALWAYS); on(m, 4); m.tube(Array.from({ length: 9 }, (_, i): Vec3 => { const t = i / 8 * 2 - 1; return [t * 0.66, 10.60 + 0.20 * t * t, 1.42 - 0.30 * t * t] }), () => 0.075, 6, () => paint(T.hot, 0.2), () => ALWAYS)
  on(m, 26); for (const s of [-1, 1]) lid(m, [s * 0.58, 11.55, 0.92], 0.44, [0.52, 0.20, 0.72], 4)
  // Hair like a wave that has not made up its mind, and a palm tree behind her ear.
  const strands = [-1.15, -0.6, 0, 0.6, 1.15]; for (const [i, x] of strands.entries()) limb(m, [[x * 0.6, 12.3, -0.4], [x * 1.1, 10.6, -1.45], [x * 1.35, 8.4, -1.9 - 0.15 * (i % 2)], [x * 1.5, 6.4, -1.8], [x * 1.4 + 0.3 * (i % 2 ? 1 : -1), 4.3 + 0.4 * (i % 2), -1.75]], [0.55, 0.62, 0.55, 0.42, 0.10], 20, 9, t => paint(blend(HAIR, [0.55, 0.10, 0.72], t), 0, 0.92 + 0.12 * (i % 2)), t => [LIT.none, t], 4)
  on(m, 4); m.ball([0, 12.05, -0.25], [1.5, 0.98, 1.28], 18, 10, () => paint(HAIR), () => NONE, d => d[2] > 0.5 && d[1] < 0.1 ? 0.8 : 1); for (let i = 0; i < 5; i++) m.ball([-1.0 + i * 0.5, 12.25 + 0.10 * Math.sin(i * 2), 0.86 - 0.12 * Math.abs(i - 2)], [0.40, 0.30, 0.30], 10, 6, () => paint(HAIR, 0, 1.05), () => NONE)
  m.tube([[1.25, 11.9, 0.2], [1.75, 12.8, 0.1], [2.1, 13.7, 0]], t => 0.13 - 0.05 * t, 7, t => paint(T.wood, 0, 0.8 + 0.3 * (Math.round(t * 8) % 2)), () => NONE); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, s = Math.sin(a), c = Math.cos(a), p = (r: number, y: number, w: number): Vec3 => [2.1 + s * r + c * w, 13.75 + y, c * r - s * w]; m.plate([p(0, 0, 0), p(0.6, 0.30, 0.16), p(1.35, -0.18, 0), p(0.6, 0.30, -0.16)], [0, 1, 0.2], paint([0.30, 0.80, 0.30], 0.12), ALWAYS) } for (let i = 0; i < 3; i++) m.ball([2.1 + 0.16 * Math.sin(i * 2.1), 13.6, 0.16 * Math.cos(i * 2.1)], [0.13, 0.13, 0.13], 7, 5, () => paint(T.tangerine, 0.9), () => [i * 4, 0])
  flower(m, [-1.25, 12.05, 0.75], [-0.55, 0.2, 0.8], 0.72, T.sunny, [LIT.beacon, 0], 6)
  // A skirt of kelp: every strand ends in a light.
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 30; i++) {
    const a = (i + ring * 0.5) / 30 * TAU, s = Math.sin(a), c = Math.cos(a), low = 0.35 + 0.5 * ((i * 0.618 + ring * 0.3) % 1), out = (y: number) => 2.12 + 0.10 * ring + (3.6 - y) * 0.26, w = 0.19, rows = [3.72, 2.7, 1.6, low]; m.tag = at => [ramp([3.4, 17], [2.1, 18], [0.8, 19])(at[1]) , 0]
    const wet = ramp([0.8, 19], [2.1, 18], [3.4, 17]); m.tag = at => [wet(at[1]), 0]
    const p = (y: number, side: number): Vec3 => [s * out(y) + c * w * side, y, c * out(y) * 0.80 - s * w * side], tone = blend([0.66, 0.80, 0.16], [0.14, 0.56, 0.34], (i * 0.37 + ring * 0.4) % 1)
    for (let k = 0; k < 3; k++) m.plate([p(rows[k]!, -1), p(rows[k]!, 1), p(rows[k + 1]!, k === 2 ? 0.3 : 1), p(rows[k + 1]!, k === 2 ? -0.3 : -1)], [s, 0.2, c], paint(tone, 0, 1.05 - 0.10 * k)); if (i % 2) { const q = p(rows[3]!, 0); m.ball(q, [0.15, 0.20, 0.15], 6, 4, () => paint(T.toxic, 1), () => [i % 12, 0]) }
  }
  on(m, 0); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; flower(m, [Math.sin(a) * 2.22, 3.72, Math.cos(a) * 1.78], [Math.sin(a), 0.25, Math.cos(a)], 0.34, i % 2 ? T.hot : T.sunny, [(i * 5) % 12, 0], 5) }
  return { shape: m.done(), bones }
}

// --- Pompadorsal ----------------------------------------------------------
export const POMPADORSAL = { neck: 0, joints: 9, head: 9, jaw: 10, wave: 11, glasses: 14, humps: 15 } as const
/** A serpent of the old school: nineteen metres of throat, and hair that breaks to the left. */
export function pompadorsal(): Puppet {
  const m = new Kit(), bones: Bone[] = [], SKIN: Vec3 = [0.34, 0.16, 0.74], PALE: Vec3 = [1, 0.66, 0.36], path: Vec3[] = Array.from({ length: 10 }, (_, i) => [0, -1.5 + i * 1.62, -1.7 * Math.sin(i / 9 * Math.PI) - 0.2 * i]) as Vec3[], top = path[9]!
  chain(bones, -1, path.slice(0, 9)); bones.push({ on: 8, at: top }, { on: 9, at: [0, top[1] + 0.15, top[2] + 0.55] }); chain(bones, 9, [[0, top[1] + 1.6, top[2] + 0.5], [0, top[1] + 2.9, top[2] + 1.0], [0, top[1] + 3.5, top[2] + 2.2]]); bones.push({ on: 9, at: [0, top[1] + 1.05, top[2] + 1.5] }, { on: -1, at: [4.2, -1, -4.5] }, { on: -1, at: [9.2, -1, -6.5] }, { on: -1, at: [13.4, -1, -7.5] })
  const wide = [1.75, 1.65, 1.5, 1.38, 1.28, 1.2, 1.12, 1.05, 1.0, 0.95]
  limb(m, path, wide, 0, 18, (t, turn) => { const c = Math.cos(turn), ring = Math.round(t * 45) % 2; return c > 0.55 ? paint(PALE, 0, ring ? 0.84 : 1.02) : paint(blend(SKIN, [0.10, 0.30, 0.70], 0.5 - 0.5 * c), 0, 0.94 + 0.12 * ring) }, () => NONE, 5)
  // Lights up both sides of his neck: a graph of the song.
  for (const s of [-1, 1]) for (let i = 0; i < 18; i++) { const k = i / 18 * 8.4, j = Math.floor(k), u = k - j, a = path[j]!, b = path[j + 1]!, w = wide[j]! + (wide[j + 1]! - wide[j]!) * u; m.tag = [Math.max(0, k - 0.5), 0]; m.ball([s * w * 0.90, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + w * 0.42], [0.20, 0.24, 0.20], 8, 5, () => paint(s > 0 ? T.toxic : T.sunny, 1), () => [LIT.bands + (s > 0 ? 1 : 2), i / 19]) }
  // Fins along the back, in the pinks of his hair.
  for (let i = 0; i < 9; i++) { const k = i * 0.95, j = Math.floor(k), u = k - j, a = path[j]!, b = path[j + 1]!; m.at([0, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u - 0.8], Math.PI / 2); m.tag = [Math.max(0, k - 0.3), 0]; m.cut([[0, -0.7], [1.2, -0.1], [1.0, 0.35], [1.7, 0.9], [0, 0.9]], -0.05, 0.05, paint(T.hot, 0.5), paint(T.pink), [(i * 5) % 12, 0]); m.at() }
  // The head: a long upper jaw, a lower one on a hinge, nostrils, a chin that has been told it is handsome.
  const [, y, z] = top; on(m, 9); m.body([[-0.9, 0.2, 0.85, 0.9], [-0.3, 0.75, 1.25, 1.15], [0.6, 1.0, 1.42, 1.18], [1.5, 1.0, 1.35, 0.98], [2.4, 0.82, 1.18, 0.74], [3.2, 0.70, 1.02, 0.60], [3.8, 0.66, 0.70, 0.42], [4.0, 0.64, 0.10, 0.08]].map(([dz, dy, w, d]) => ({ at: [0, y + dy!, z + dz!] as Vec3, wide: w!, deep: d! })), 20, (r, t) => paint(Math.cos(t) > 0.35 && r > 2 ? blend(SKIN, T.hot, 0.35) : SKIN, 0, 0.98 + 0.06 * (r % 2)))
  for (const s of [-1, 1]) { m.ball([s * 0.42, y + 1.12, z + 3.45], [0.20, 0.16, 0.24], 8, 5, () => paint(blend(SKIN, T.dark, 0.4)), () => NONE); for (let i = 0; i < 6; i++) m.lathe([[0.001, 0]], 3, () => paint(T.cream), () => NONE); for (let i = 0; i < 7; i++) { const dz = 1.5 + i * 0.34, w = 1.12 - 0.05 * i; m.rod([s * w * 0.92, y + 0.38, z + dz], [s * w * 0.88, y + 0.02, z + dz + 0.05], 0.10, 5, paint(T.cream), NONE, 0.015) } m.cut([[0, 0], [0.7, 0.55], [1.5, 0.35], [1.0, 0], [1.4, -0.5], [0.5, -0.4]].map(([a, b]) => [s * (1.15 + a!), y + 0.7 + b!] as const), z - 0.35, z - 0.25, paint(T.hot, 0.45), paint(T.pink), [LIT.bands + 3, 0.1]) }
  on(m, 10); m.body([[0.2, -0.10, 0.95, 0.42], [1.2, -0.20, 1.12, 0.40], [2.3, -0.16, 0.98, 0.34], [3.1, -0.06, 0.80, 0.36], [3.55, 0.0, 0.42, 0.26], [3.7, 0.02, 0.06, 0.05]].map(([dz, dy, w, d]) => ({ at: [0, y + dy!, z + dz!] as Vec3, wide: w!, deep: d! })), 16, () => paint(PALE)); m.ball([0, y + 0.16, z + 2.0], [0.62, 0.16, 1.25], 12, 6, () => paint([0.96, 0.22, 0.40], 0.25), () => ALWAYS); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.rod([s * 0.78, y + 0.12, z + 1.3 + i * 0.42], [s * 0.74, y + 0.42, z + 1.3 + i * 0.42], 0.08, 5, paint(T.cream), NONE, 0.012)
  on(m, 9); m.ball([0, y + 0.42, z + 1.6], [0.92, 0.10, 1.7], 12, 5, () => paint([0.40, 0.03, 0.20]), () => NONE)
  // Sunglasses the size of a rowing boat, with the sunset in them.
  on(m, 14); for (const s of [-1, 1]) { const lens = ([[0.10, 0.36], [1.25, 0.62], [1.42, 0.20], [1.05, -0.42], [0.42, -0.46], [0.12, -0.05]] as const).map(([a, b]) => [s * a, y + 1.35 + b] as const); m.cut(lens.map(([a, b]) => [a * 1.10, y + 1.35 + (b - y - 1.35) * 1.18] as const), z + 1.62, z + 1.86, paint(T.cream), paint(T.cream)); m.plate(lens.map(([a, b]): Vec3 => [a, b, z + 1.90]), [0, 0.2, 1], i => paint(blend(T.hot, T.sunny, i % 3 / 2), 0.9), i => [LIT.neon, i / 6]); m.rod([s * 1.42, y + 1.55, z + 1.7], [s * 1.35, y + 1.35, z - 0.3], 0.08, 5, paint(T.cream)) }
  // And the hair. It is a wave: it stands up, it curls, it has foam on it.
  const curl = (t: number, out: number): Vec3 => { const a = -0.5 + t * 4.3, r = 1.75 * (1 - 0.62 * t); return [0, y + 2.55 + Math.sin(a) * r + 0.55 * out + t * 0.6, z + 0.55 - Math.cos(a) * r + t * 1.1] }
  for (const [n, x] of [-1.0, -0.5, 0, 0.5, 1.0].entries()) { const lean = 1 - 0.10 * Math.abs(n - 2); m.tag = (_, o) => [11 + Math.min(1.99, o[1] * 2.4), 0]; const from = m.s.own.length; m.tube(Array.from({ length: 17 }, (_, i) => { const p = curl(i / 16, 0); return [x * (1 - 0.35 * i / 16), y + 1.2 + (p[1] - y - 1.2) * lean, p[2]] as Vec3 }), t => 0.62 * (1 - 0.72 * t), 10, t => paint(blend(blend(T.navy, T.teal, 0.45 + 0.1 * n), T.cream, t > 0.86 ? 0.9 : 0.16 * (n % 2)), t > 0.86 ? 0.5 : 0.05), t => [LIT.bands, t]); void from }
  on(m, 9); m.ball([0, y + 1.75, z - 0.1], [1.28, 0.85, 1.25], 16, 9, () => paint(blend(T.navy, T.teal, 0.45)), () => NONE); for (const s of [-1, 1]) m.ball([s * 1.18, y + 0.75, z + 0.55], [0.18, 0.85, 0.42], 8, 6, () => paint(blend(T.navy, T.teal, 0.35)), () => NONE)
  // The rest of him, in the distance, coming up for air.
  for (const [i, [x, dz, r]] of ([[4.2, -4.5, 1.35], [9.2, -6.5, 1.1], [13.4, -7.5, 0.8]] as const).entries()) { on(m, 15 + i); m.body(Array.from({ length: 13 }, (_, k) => { const a = Math.PI * k / 12, w = r * (0.6 + 0.4 * Math.sin(a)) * (i === 2 && k > 8 ? 1 - (k - 8) * 0.2 : 1); return { at: [x + Math.cos(a) * r * 1.9, -1.2 + Math.sin(a) * r * 2.3, dz] as Vec3, wide: w, deep: w } }), 14, (r2, t) => paint(Math.sin(t) > 0.3 ? blend(SKIN, [0.10, 0.30, 0.70], 0.4) : SKIN, 0, 0.94 + 0.12 * (r2 % 2))); for (let k = 0; k < 4; k++) { const a = Math.PI * (0.25 + k * 0.17), px = x + Math.cos(a) * r * 1.9, py = -1.2 + Math.sin(a) * r * 2.3; m.plate([[px - 0.4, py + r * 0.8, dz], [px + 0.4, py + r * 0.8, dz], [px + Math.cos(a) * 0.9, py + r * 0.9 + 1.1, dz]], [0, 0, 1], paint(T.hot, 0.5), [(k * 4 + i) % 12, 0]) } }
  return { shape: m.done(), bones }
}

// --- Crabigail ------------------------------------------------------------
export const CRABIGAIL = { body: 0, legs: 1, arms: [7, 10], eyes: [13, 14], lamp: 15, mouth: 16 } as const
/** A crab the size of a small hotel, in a headscarf; somebody still tends the lighthouse on her back. */
export function crabigail(): Puppet {
  const m = new Kit(), bones: Bone[] = [{ on: -1, at: [0, 3.2, 0] }], SHELL: Vec3 = [1, 0.34, 0.20], PALE: Vec3 = [1, 0.80, 0.56]
  for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, k = Math.floor(i / 2); bones.push({ on: 0, at: [s * 3.1, 3.0, 0.8 - k * 1.3] }) }
  for (const s of [1, -1]) chain(bones, 0, [[s * 3.0, 3.4, 1.4], [s * 5.0, 3.6, 3.0], [s * 5.2, 5.0, 3.6]])
  bones.push({ on: 0, at: [1.0, 5.2, 2.2] }, { on: 0, at: [-1.0, 5.2, 2.2] }, { on: 0, at: [0.6, 9.4, -0.8] }, { on: 0, at: [0, 3.3, 3.3] })
  on(m, 0); m.ball([0, 3.7, 0], [4.1, 2.0, 3.2], 30, 16, up => paint(blend(SHELL, PALE, up < -0.15 ? 0.85 : 0), 0, 0.95 + 0.1 * up), () => NONE, d => 1 + 0.05 * Math.cos(Math.atan2(d[0], d[2]) * 9) * Math.max(0, 0.6 - Math.abs(d[1])))
  // Barnacles, spots that shine, and a headscarf with polka dots, tied under where a chin would be.
  for (let i = 0; i < 26; i++) { const a = i * 2.399, h = 0.25 + 0.62 * ((i * 0.618) % 1), r = Math.sqrt(1 - h * h), at: Vec3 = [Math.sin(a) * r * 4.05, 3.7 + h * 1.98, Math.cos(a) * r * 3.15]; if (i % 3) m.ball(at, [0.30, 0.20, 0.30], 8, 5, () => paint(i % 2 ? T.sunny : T.toxic, 1), () => [i % 12, 0]); else m.lathe([[0.001, 0]], 3, () => paint(T.cream), () => NONE) }
  m.ball([0, 4.05, 0.55], [3.35, 2.05, 2.55], 26, 12, () => paint(T.teal), () => NONE, d => d[1] > 0.10 && d[2] > -0.75 ? 1.03 : 0.72); for (let i = 0; i < 40; i++) { const a = i * 2.399, h = 0.30 + 0.66 * ((i * 0.618) % 1), r = Math.sqrt(1 - h * h), z = Math.cos(a) * r; if (z < -0.5) continue; m.ball([Math.sin(a) * r * 3.42, 4.05 + h * 2.10, 0.55 + z * 2.6], [0.20, 0.13, 0.20], 7, 4, () => paint(T.cream, 0.3), () => ALWAYS) }
  // Her lighthouse, with a gallery, and a lamp that turns.
  m.at([0.6, 5.6, -0.9]); m.lathe([[1.0, 0], [0.86, 1.0], [0.74, 2.0], [0.62, 3.0]], 14, r => paint(r % 2 ? T.red : T.cream), () => NONE); m.lathe([[0.62, 3.0], [0.95, 3.05], [0.95, 3.2], [0.5, 3.2]], 14, () => paint(T.navy), () => NONE); m.lathe([[0.62, 4.1], [0.40, 4.5], [0.02, 4.8]], 12, () => paint(T.red), () => NONE); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.rod([Math.sin(a) * 0.55, 3.2, Math.cos(a) * 0.55], [Math.sin(a) * 0.55, 4.1, Math.cos(a) * 0.55], 0.04, 4, paint(T.navy)) } for (let i = 0; i < 3; i++) m.plate([[0.70 * Math.sin(0.1) - 0.16, 0.6 + i * 0.8, 0.94 - i * 0.12], [0.24, 0.6 + i * 0.8, 0.94 - i * 0.12], [0.24, 1.0 + i * 0.8, 0.90 - i * 0.12], [-0.16, 1.0 + i * 0.8, 0.90 - i * 0.12]], [0, 0, 1], paint(T.sunny, 1), ALWAYS); m.at()
  on(m, 15); m.ball([0.6, 9.25, -0.9], [0.30, 0.36, 0.30], 10, 6, () => paint([1, 0.96, 0.7], 1), () => [LIT.beacon, 0]); for (const s of [-1, 1]) m.lathe([[0.001, 0]], 3, () => paint(T.sunny), () => NONE); for (const s of [-1, 1]) m.plate([[0.6, 9.25 - 0.12, -0.9 + s * 0.3], [0.6, 9.25 + 0.12, -0.9 + s * 0.3], [0.6 + 0.5, 9.25 + 0.55, -0.9 + s * 5.5], [0.6 - 0.5, 9.25 + 0.55, -0.9 + s * 5.5], [0.6 - 0.5, 9.25 - 0.75, -0.9 + s * 5.5]], [0, 1, 0], k => paint([1, 0.92, 0.55], k > 1 ? 0.0 : 1), ALWAYS)
  for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, k = Math.floor(i / 2), z = 0.8 - k * 1.3; on(m, 1 + i); m.tube([[s * 2.9, 2.9, z], [s * 5.2, 4.3 - 0.3 * k, z * 1.3], [s * 6.6, 1.6, z * 1.6 - 0.2], [s * 7.2, -1.6, z * 1.7]], t => 0.42 * (1 - 0.72 * t), 9, t => paint(blend(SHELL, T.plum, t * 0.7)), () => NONE) }
  for (const [a, s] of [[7, 1], [10, -1]] as const) {
    limb(m, [[s * 3.0, 3.4, 1.4], [s * 5.0, 3.6, 3.0], [s * 5.2, 5.0, 3.6]], [0.62, 0.66, 0.8], a, 11, () => paint(SHELL))
    // A claw: the still half, and the half that claps.
    const fist = (lo: boolean): [number, number][] => lo ? [[-0.9, 0], [-1.25, 1.2], [-1.0, 2.5], [-0.30, 3.5], [0.05, 3.7], [-0.10, 2.7], [-0.12, 1.7], [0.10, 1.1], [0.9, 0.7], [0.7, 0]] : [[0.05, 0.7], [0.95, 0.55], [1.35, 1.5], [1.1, 2.7], [0.42, 3.55], [0.20, 3.6], [0.32, 2.7], [0.22, 1.7]]
    const c: Vec3 = [s * 5.2, 4.7, 3.9]; on(m, a + 1); m.at([c[0], c[1], c[2]], s > 0 ? 0 : Math.PI, 0); m.cut(fist(true), -0.52, 0.52, paint(SHELL, 0, 1.05), paint(blend(SHELL, T.plum, 0.3))); for (let i = 0; i < 4; i++) m.ball([-0.95 + 0.12 * i, 0.7 + i * 0.62, 0.55], [0.13, 0.13, 0.08], 6, 4, () => paint(T.sunny, 1), () => [i * 3, 0]); on(m, a + 2); m.cut(fist(false), -0.42, 0.42, paint(blend(SHELL, T.hot, 0.35)), paint(SHELL)); m.at()
  }
  for (const [b, s] of [[13, 1], [14, -1]] as const) { on(m, b); m.rod([s * 1.0, 4.9, 2.0], [s * 1.15, 6.5, 2.7], 0.17, 8, paint(PALE)); eye(m, [s * 1.18, 6.9, 2.8], 0.62, T.teal, -s * 0.4); lid(m, [s * 1.18, 6.9, 2.75], 0.62, T.hot, 4) }
  on(m, 16); m.ball([0, 3.55, 3.05], [0.85, 0.34, 0.30], 12, 6, () => paint([0.50, 0.04, 0.20]), () => NONE); on(m, 0); m.tube(Array.from({ length: 9 }, (_, i): Vec3 => { const t = i / 8 * 2 - 1; return [t * 1.15, 3.45 + 0.34 * t * t, 3.22 - 0.30 * t * t] }), () => 0.12, 6, () => paint(T.red, 0.2), () => ALWAYS)
  return { shape: m.done(), bones }
}

// --- the kick-line ---------------------------------------------------------
export const KICKLINE = { legs: 8, joints: 4, head: 32, lids: 33, hat: 34 } as const
/** Eight tentacles in stockings, and behind them the one they belong to, who is counting. */
export function kickline(): Puppet {
  const m = new Kit(), bones: Bone[] = []
  for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 2.05; chain(bones, -1, [[x, -1, 0], [x, 1.4, 0], [x, 3.4, 0], [x, 5.4, 0]]) }
  bones.push({ on: -1, at: [0, 0, -5] }, { on: 32, at: [0, 2.6, -2.75] }, { on: 32, at: [0, 5.4, -4.9] })
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 2.05, tone = i % 2 ? T.hot : T.plum, sock = i % 2 ? T.sunny : T.teal, first = i * 4
    limb(m, [[x, -1, 0], [x, 1.4, 0], [x, 3.4, 0], [x, 5.4, 0], [x, 6.9, 0.25], [x, 7.35, 0.95]], [0.72, 0.60, 0.50, 0.38, 0.22, 0.06], first, 12, (t, turn) => { const y = t * 5, back = Math.cos(turn) < -0.55; if (y > 1.6 && y < 4.1) return paint(Math.floor(y * 7) % 2 ? sock : T.cream); return paint(back ? T.pink : tone, 0, 0.94 + 0.10 * (Math.floor(y * 9) % 2)) }, () => NONE, 5)
    // The last bones are only three: whatever lies past the third stays with it.
    for (let v = m.more.length / 2 - 13 * 26; v < m.more.length / 2; v++) m.more[v * 2] = Math.min(first + 3, m.more[v * 2]!)
    // Suckers down the side people see, one light for each: a graph once more. A garter, a bow, and a shoe that shines.
    for (let k = 0; k < 7; k++) { const y = -0.2 + k * 0.42, r = 0.70 - 0.035 * k; m.tag = [first + Math.max(0, (y - 0.2) / 2.4), 0]; m.ball([x, y, r * 0.93], [0.17, 0.15, 0.08], 8, 5, () => paint(T.sunny, 1), () => [LIT.graph + (i * 5) % 12, k / 7]) }
    on(m, first + 1.4); m.lathe([[0.001, 0]], 3, () => paint(T.red), () => NONE); m.at([x, 2.0, 0]); m.lathe([[0.60, -0.16], [0.70, -0.05], [0.66, 0.05], [0.72, 0.16]], 16, r => paint(r % 2 ? T.red : T.white, 0.15), () => ALWAYS, { bump: t => 1 + 0.05 * Math.cos(t * 12) }); m.at()
    for (const s of [-1, 1]) m.plate([[x, 2.0, 0.70], [x + s * 0.42, 2.26, 0.74], [x + s * 0.42, 1.76, 0.74]], [0, 0, 1], paint(T.red, 0.25), ALWAYS); on(m, first + 3); m.ball([x, 7.35, 1.05], [0.17, 0.17, 0.34], 9, 6, () => paint([T.red, T.sunny][i % 2]!, 0.75), () => [(i * 5) % 12, 0])
  }
  // Behind them: a brow, two eyes with everything painted on, and a top hat.
  on(m, 32); m.ball([0, 0.2, -5], [4.6, 4.4, 3.2], 30, 18, up => paint(blend(T.plum, T.hot, 0.35 + 0.35 * up)), () => NONE, d => 1 + 0.03 * Math.sin(d[0] * 9) * Math.sin(d[1] * 8)); for (const s of [-1, 1]) { eye(m, [s * 1.75, 2.6, -2.55], 1.05, T.toxic, -s * 0.3); m.ball([s * 3.0, 1.5, -2.9], [0.6, 0.35, 0.3], 8, 5, () => paint(T.hot, 0.4), () => ALWAYS) } on(m, 33); for (const s of [-1, 1]) lid(m, [s * 1.75, 2.6, -2.6], 1.05, T.teal, 5)
  on(m, 34); m.at([0, 4.2, -5]); m.lathe([[2.5, 0], [2.6, 0.12], [1.5, 0.22], [1.42, 1.1], [1.5, 2.6], [1.58, 2.7], [0.02, 2.75]], 24, r => paint(T.navy, 0, r > 4 ? 1.15 : 1), () => NONE); m.lathe([[1.50, 0.30], [1.52, 0.75]], 24, () => paint(T.sunny, 0.85), () => [LIT.bands + 2, 0.1]); m.at()
  return { shape: m.done(), bones }
}

// --- The Half-Lifes --------------------------------------------------------
const wood = (k: number) => paint(blend(T.tangerine, T.wood, 0.4), 0, k)
export const DRUMMER = { body: 0, head: 1, arms: [2, 5, 8, 11], lids: 14, cymbals: [15, 16], hat: 17, still: 18, skin: 19 } as const
/** Where each of the four arms finds something to hit: snare, tom, and a cymbal at either side. */
export const KIT_HITS: readonly Vec3[] = [[0.42, 0.80, 0.52], [-0.46, 0.80, 0.52], [0.98, 1.22, 0.42], [-1.0, 1.26, 0.42]]
/** An octopus who has never dropped a beat, there being always another arm. */
export function drummer(): Puppet {
  const m = new Kit(), SKIN: Vec3 = [0.98, 0.42, 0.24], bones: Bone[] = [{ on: -1, at: [0, 0.45, -0.25] }, { on: 0, at: [0, 0.95, -0.25] }]
  const arms = KIT_HITS.map(([x, y, z], i): Vec3[] => { const s = Math.sign(x), a: Vec3 = [s * 0.20, 0.78 + (i > 1 ? 0.10 : 0), -0.18], b: Vec3 = [x * 0.72 + s * 0.12, y + 0.16, z * 0.30 - 0.08], c: Vec3 = [x * 0.92, y + 0.20, z * 0.66]; return [a, b, c] }); for (const a of arms) chain(bones, 0, a)
  bones.push({ on: 1, at: [0, 1.30, -0.02] }, { on: -1, at: [0.98, 1.20, 0.42] }, { on: -1, at: [-1.0, 1.24, 0.42] }, { on: 1, at: [0, 1.62, -0.25] }, { on: -1, at: [0, 0, 0] }, { on: -1, at: [0, 0.42, 0.95] })
  on(m, 0); m.ball([0, 0.62, -0.28], [0.27, 0.30, 0.25], 14, 9, () => paint(SKIN), () => NONE); for (let i = 0; i < 4; i++) { const a = -1.2 + i * 0.8, x = Math.sin(a), z = Math.cos(a); m.tube([[x * 0.15, 0.45, -0.28 + z * 0.12], [x * 0.42, 0.18, -0.20 + z * 0.3], [x * 0.62, 0.05, -0.1 + z * 0.34], [x * 0.75, 0.10, -0.05 + z * 0.30]], t => 0.085 * (1 - 0.75 * t), 7, () => paint(SKIN, 0, 0.92), () => NONE) }
  on(m, 1); m.ball([0, 1.30, -0.28], [0.36, 0.42, 0.34], 20, 14, up => paint(blend(SKIN, T.hot, 0.25 + 0.25 * up)), () => NONE, d => 1 + 0.10 * Math.max(0, d[1])); for (let i = 0; i < 7; i++) m.ball([0.30 * Math.sin(i * 2.4) * 0.9, 1.48 + 0.12 * Math.cos(i * 1.7), -0.28 - 0.18 - 0.1 * ((i * 0.6) % 1)], [0.05, 0.05, 0.04], 6, 4, () => paint(T.sunny, 0.8), () => [i, 0])
  for (const s of [-1, 1]) eye(m, [s * 0.14, 1.30, -0.01], 0.115, T.toxic, -s * 0.3); m.tube(Array.from({ length: 7 }, (_, i): Vec3 => { const t = i / 6 * 2 - 1; return [t * 0.13, 1.09 + 0.045 * t * t, 0.045 - 0.05 * t * t] }), () => 0.018, 5, () => paint([0.45, 0.05, 0.15]), () => NONE); on(m, 14); for (const s of [-1, 1]) lid(m, [s * 0.14, 1.30, -0.01], 0.115, T.plum)
  // A sweatband, and a hat with a propeller on it.
  on(m, 1); m.at([0, 1.50, -0.28]); m.lathe([[0.345, -0.03], [0.355, 0.05]], 20, () => paint(T.teal, 0.2), () => ALWAYS); m.at()
  arms.forEach((path, i) => { const hit = KIT_HITS[i]!, end: Vec3 = [hit[0] * 0.95, hit[1] + 0.20, hit[2] * 0.84]; limb(m, [...path, end], [0.095, 0.075, 0.055, 0.035], 2 + i * 3, 8, t => paint(blend(SKIN, T.pink, t * 0.5)), () => NONE, 4); on(m, 4 + i * 3); m.rod([path[2]![0], path[2]![1] + 0.03, path[2]![2]], [hit[0], hit[1] + 0.05, hit[2]], 0.013, 5, paint(T.cream), NONE, 0.010); m.ball([hit[0], hit[1] + 0.05, hit[2]], [0.022, 0.022, 0.022], 6, 4, () => paint(T.cream), () => NONE) })
  // The kit: a bass drum with the name on it, a snare, a tom, a floor tom, and cymbals.
  const drum = (at: Vec3, r: number, h: number, tone: Vec3, who: number) => { m.at(at); m.lathe([[r, 0], [r, h]], 20, () => paint(tone, 0.10), () => [LIT.bass, 0]); m.lathe([[r * 1.04, 0], [r * 1.04, 0.03], [r, 0.03]], 20, () => paint(T.chrome), () => NONE); m.lathe([[r * 1.04, h - 0.03], [r * 1.04, h], [r * 0.95, h + 0.005], [0.01, h + 0.005]], 20, k => paint(k > 1 ? T.cream : T.chrome, k > 1 ? 0.5 : 0), k => k > 1 ? [who, 0] : NONE); m.at(); for (const a of [0.5, 2.6, 4.7]) m.rod([at[0] + Math.sin(a) * r, at[1] + 0.1, at[2] + Math.cos(a) * r], [at[0] + Math.sin(a) * r * 1.5, 0, at[2] + Math.cos(a) * r * 1.5], 0.012, 4, paint(T.chrome)) }
  on(m, 18); drum([0.42, 0.62, 0.52], 0.20, 0.16, T.teal, LIT.snare); drum([-0.46, 0.60, 0.52], 0.20, 0.18, T.teal, 7); drum([0.92, 0.18, 0.0], 0.26, 0.42, T.teal, 4)
  const face = (z: number, r0: number, r1: number, c: Paint, own: Own) => { for (let i = 0; i < 26; i++) { const p = (q: number, r: number): Vec3 => [Math.sin(q) * r, 0.42 + Math.cos(q) * r, z]; m.plate([p(i / 26 * TAU, r0), p((i + 1) / 26 * TAU, r0), p((i + 1) / 26 * TAU, r1), p(i / 26 * TAU, r1)], [0, 0, 1], c, own) } }
  for (let i = 0; i < 26; i++) { const p = (q: number, z: number): Vec3 => [Math.sin(q) * 0.42, 0.42 + Math.cos(q) * 0.42, z], a = i / 26 * TAU, b = (i + 1) / 26 * TAU; m.plate([p(a, 0.55), p(b, 0.55), p(b, 0.95), p(a, 0.95)], [Math.sin(a), Math.cos(a), 0], paint(T.teal, 0.08), [LIT.bass, 0]) } face(0.965, 0.45, 0.37, paint(T.sunny, 0.35), [LIT.bass, 0]); on(m, 19); face(0.95, 0.38, 0.0, paint(T.cream, 0.30), [LIT.bass, 0])
  for (const [b, x, y] of [[15, 0.98, 1.20], [16, -1.0, 1.24]] as const) { on(m, 18); m.rod([x, 0, 0.42], [x, y, 0.42], 0.014, 5, paint(T.chrome)); on(m, b); m.at([x, y, 0.42]); m.lathe([[0.27, -0.015], [0.12, 0.012], [0.05, 0.03], [0.001, 0.035]], 20, () => paint(T.sunny, 0.45), () => [LIT.hat, 0]); m.at() }
  return { shape: m.done(), bones }
}

export const GUITARIST = { root: 0, chest: 1, head: 2, strum: 3, fret: 5, guitar: 7, feelers: [8, 12], lids: 16, tail: 17, foot: 20 } as const
/** A lobster in a bow tie, whose reverb is natural. */
export function guitarist(): Puppet {
  const m = new Kit(), SHELL: Vec3 = [0.95, 0.14, 0.24], bones: Bone[] = [{ on: -1, at: [0, 0.75, 0] }, { on: 0, at: [0, 1.0, 0] }, { on: 1, at: [0, 1.52, 0] }]
  chain(bones, 1, [[0.24, 1.40, 0.02], [0.42, 1.12, 0.14]]); chain(bones, 1, [[-0.24, 1.40, 0.02], [-0.48, 1.22, 0.20]]); bones.push({ on: 1, at: [0, 1.05, 0.24] }); chain(bones, 2, [[0.09, 1.86, 0.10], [0.20, 2.15, 0.16], [0.36, 2.40, 0.10], [0.56, 2.52, -0.04]]); chain(bones, 2, [[-0.09, 1.86, 0.10], [-0.20, 2.15, 0.16], [-0.36, 2.40, 0.10], [-0.56, 2.52, -0.04]]); bones.push({ on: 2, at: [0, 1.80, 0.18] }); chain(bones, 0, [[0, 0.70, -0.16], [0, 0.42, -0.36], [0, 0.20, -0.62]]); bones.push({ on: -1, at: [0.14, 0, 0.1] })
  m.tag = by(ramp([0.7, 0], [1.05, 1], [1.45, 1], [1.6, 2])); m.body([[0.45, 0.13, 0.12], [0.6, 0.19, 0.17], [0.75, 0.22, 0.19], [0.92, 0.24, 0.20], [1.08, 0.26, 0.21], [1.25, 0.28, 0.22], [1.42, 0.26, 0.20], [1.54, 0.16, 0.14]].map(([y, w, d]) => ({ at: [0, y!, 0] as Vec3, wide: w!, deep: d! })), 16, (r, t) => paint(Math.cos(t) > 0.5 ? T.tangerine : SHELL, 0, r % 2 ? 0.86 : 1.04))
  on(m, 0); for (const s of [-1, 1]) { m.tube([[s * 0.11, 0.55, 0], [s * 0.17, 0.28, 0.06], [s * 0.15, 0.03, 0.02]], t => 0.065 - 0.015 * t, 7, () => paint(SHELL, 0, 0.9), () => NONE) } on(m, 20); m.ball([0.17, 0.05, 0.10], [0.09, 0.06, 0.17], 9, 6, () => paint(T.navy), () => NONE); on(m, 0); m.ball([-0.17, 0.05, 0.10], [0.09, 0.06, 0.17], 9, 6, () => paint(T.navy), () => NONE)
  limb(m, [[0, 0.70, -0.16], [0, 0.42, -0.36], [0, 0.20, -0.62], [0, 0.22, -0.86]], [0.17, 0.14, 0.10, 0.05], 17, 10, t => paint(SHELL, 0, Math.floor(t * 9) % 2 ? 0.8 : 1.02)); on(m, 19); for (let i = -2; i <= 2; i++) m.plate([[i * 0.04, 0.22, -0.80], [i * 0.10 - 0.06, 0.24, -1.08], [i * 0.10 + 0.06, 0.24, -1.08]], [0, 1, 0], paint(T.tangerine, 0.2), ALWAYS)
  // Head: a beak of a face, eyes on short stalks, dark glasses would be too much.
  on(m, 2); m.ball([0, 1.68, 0.03], [0.21, 0.23, 0.24], 16, 11, up => paint(blend(SHELL, T.tangerine, up < -0.2 ? 0.7 : 0)), () => NONE); m.rod([0, 1.82, 0.18], [0, 1.95, 0.36], 0.05, 6, paint(SHELL), NONE, 0.008); for (const s of [-1, 1]) { eye(m, [s * 0.11, 1.80, 0.19], 0.075, T.teal, -s * 0.3) } m.tube(Array.from({ length: 7 }, (_, i): Vec3 => { const t = i / 6 * 2 - 1; return [t * 0.10, 1.585 + 0.03 * t * t, 0.245 - 0.04 * t * t] }), () => 0.014, 5, () => paint([0.35, 0.02, 0.10]), () => NONE); on(m, 16); for (const s of [-1, 1]) lid(m, [s * 0.11, 1.80, 0.185], 0.075, SHELL)
  on(m, 1); for (const s of [-1, 1]) m.plate([[0, 1.46, 0.215], [s * 0.13, 1.53, 0.215], [s * 0.13, 1.39, 0.215]], [0, 0, 1], paint(T.sunny, 0.6), [LIT.neon, 0]); for (const [f, s] of [[8, 1], [12, -1]] as const) limb(m, [[s * 0.09, 1.86, 0.10], [s * 0.20, 2.15, 0.16], [s * 0.36, 2.40, 0.10], [s * 0.56, 2.52, -0.04], [s * 0.80, 2.50, -0.18]], [0.022, 0.018, 0.014, 0.010, 0.005], f, 5, t => paint(blend(SHELL, T.sunny, t), t * 0.4), () => [LIT.hat, 0], 4)
  const claw = (hand: number, at: Vec3, s: number) => { on(m, hand); m.ball([at[0], at[1], at[2]], [0.11, 0.14, 0.09], 10, 7, () => paint(SHELL), () => NONE); for (const k of [-1, 1]) m.tube([[at[0] + k * 0.05, at[1] - 0.05, at[2] + 0.04], [at[0] + k * 0.10 - s * 0.02, at[1] - 0.16, at[2] + 0.07], [at[0] + k * 0.02 - s * 0.04, at[1] - 0.25, at[2] + 0.09]], t => 0.045 * (1 - 0.7 * t), 6, () => paint(SHELL, 0, 1.05), () => NONE) }
  limb(m, [[0.24, 1.40, 0.02], [0.42, 1.12, 0.14], [0.16, 1.12, 0.33]], [0.075, 0.062, 0.055], 3, 8, () => paint(SHELL)); claw(4, [0.13, 1.14, 0.36], 1); limb(m, [[-0.24, 1.40, 0.02], [-0.48, 1.22, 0.20], [-0.62, 1.38, 0.34]], [0.075, 0.062, 0.055], 5, 8, () => paint(SHELL)); claw(6, [-0.62, 1.44, 0.36], -1)
  // A guitar with a body like a palette, in mint, and a neck that goes off to one side.
  on(m, 7); m.at([0.02, 1.05, 0.28], 0, -0.30); m.cut([[0.36, -0.02], [0.30, 0.15], [0.14, 0.13], [0.02, 0.10], [-0.12, 0.17], [-0.26, 0.20], [-0.22, 0.08], [-0.20, -0.08], [-0.24, -0.20], [-0.08, -0.15], [0.06, -0.12], [0.20, -0.17], [0.34, -0.16]], -0.03, 0.03, paint(T.mint), paint(T.cream)); m.block([0.62, 0.045, 0.03], [-0.52, 0.02, 0.035], () => wood(1)); m.block([0.13, 0.09, 0.03], [-0.88, 0.035, 0.03], () => paint(T.mint)); for (const x of [-0.05, 0.07, 0.18]) m.block([0.025, 0.10, 0.02], [x, 0.0, 0.04], () => paint(T.cream, 0.8), [LIT.snare, 0]); for (let i = 0; i < 4; i++) m.block([0.98, 0.004, 0.004], [-0.32, -0.012 + i * 0.012, 0.055], () => paint(T.sunny, 0.8), [i * 3, 0]); m.at()
  return { shape: m.done(), bones }
}

export const BASSIST = { root: 0, body: 1, lids: 2, fins: [3, 4], tail: 5, bass: 6, tuft: 7 } as const
/** A pufferfish. Every low note goes in, and stays in for a moment. */
export function bassist(): Puppet {
  const m = new Kit(), SKIN: Vec3 = [1, 0.76, 0.20], R = 0.42, C: Vec3 = [0, 1.02, 0], bones: Bone[] = [{ on: -1, at: [0, 0.55, 0] }, { on: 0, at: C }, { on: 1, at: [0, 1.18, 0.33] }, { on: 0, at: [0.38, 1.05, 0.12] }, { on: 0, at: [-0.38, 1.05, 0.12] }, { on: 1, at: [0, 1.0, -0.42] }, { on: -1, at: [0.42, 0, 0.42] }, { on: 1, at: [0, 1.42, 0] }]
  on(m, 1); m.ball(C, [R, R * 0.96, R], 26, 18, up => paint(up < -0.12 ? T.cream : blend(SKIN, T.tangerine, 0.5 * up), 0), () => NONE); for (let i = 0; i < 46; i++) { const h = 1 - 2 * (i + 0.5) / 46, a = i * 2.399, r = Math.sqrt(1 - h * h), d: Vec3 = [Math.sin(a) * r, h, Math.cos(a) * r]; if (d[2] > 0.62 && Math.abs(d[0]) < 0.62) continue; m.rod([C[0] + d[0] * R * 0.95, C[1] + d[1] * R * 0.92, C[2] + d[2] * R * 0.95], [C[0] + d[0] * (R + 0.11), C[1] + d[1] * (R + 0.11), C[2] + d[2] * (R + 0.11)], 0.028, 5, paint(i % 2 ? T.hot : T.tangerine, 0.35), [LIT.bass, 0], 0.004) }
  for (const s of [-1, 1]) { eye(m, [s * 0.155, 1.18, 0.33], 0.115, T.teal, -s * 0.3); m.ball([s * 0.28, 1.02, 0.32], [0.055, 0.035, 0.03], 7, 4, () => paint(T.hot, 0.4), () => ALWAYS) } m.ball([0, 0.98, 0.42], [0.085, 0.065, 0.05], 10, 6, () => paint(T.hot), () => NONE); m.ball([0, 0.98, 0.462], [0.035, 0.03, 0.02], 7, 4, () => paint([0.35, 0.02, 0.10]), () => NONE); on(m, 2); for (const s of [-1, 1]) lid(m, [s * 0.155, 1.18, 0.325], 0.115, T.tangerine)
  on(m, 7); m.at([0, 1.38, 0]); m.lathe([[0.30, 0], [0.31, 0.02], [0.17, 0.05], [0.16, 0.16], [0.02, 0.18]], 18, k => paint(k === 2 ? T.red : T.bamboo, 0, 1), () => NONE); m.at(); on(m, 0); for (const s of [-1, 1]) { m.tube([[s * 0.13, 0.66, 0.02], [s * 0.15, 0.32, 0.05], [s * 0.14, 0.05, 0.02]], () => 0.045, 6, () => paint(SKIN), () => NONE); m.ball([s * 0.15, 0.04, 0.09], [0.08, 0.05, 0.15], 8, 5, () => paint(T.red), () => NONE) }
  for (const [b, s] of [[3, 1], [4, -1]] as const) { on(m, b); m.cut([[s * 0.34, 1.10], [s * 0.60, 1.22], [s * 0.66, 1.08], [s * 0.58, 0.94], [s * 0.34, 0.98]], 0.10, 0.15, paint(T.tangerine, 0.15), paint(T.hot), ALWAYS) } on(m, 5); m.cut([[-0.02, 0.92], [0.02, 1.08], [0.22, 1.28], [0.26, 1.0], [0.20, 0.74]].map(([a, b]) => [a!, b!] as const), -0.52, -0.48, paint(T.tangerine), paint(T.hot))
  // A double bass as tall as he is, twice.
  on(m, 6); m.at([0.52, 0, 0.36], -0.35, 0.10); m.cut([[0.28, 0.12], [0.31, 0.34], [0.20, 0.55], [0.18, 0.68], [0.25, 0.86], [0.18, 1.04], [0.05, 1.10], [-0.05, 1.10], [-0.18, 1.04], [-0.25, 0.86], [-0.18, 0.68], [-0.20, 0.55], [-0.31, 0.34], [-0.28, 0.12], [0, 0.06]], -0.10, 0.10, wood(1.05), wood(0.7)); m.block([0.055, 1.05, 0.045], [0, 1.45, 0.10], () => paint(T.dark)); m.ball([0, 2.02, 0.09], [0.05, 0.08, 0.06], 8, 5, () => wood(1), () => NONE); for (let i = 0; i < 4; i++) m.block([0.005, 1.5, 0.005], [-0.021 + i * 0.014, 1.12, 0.145], () => paint(T.sunny, 0.8), [LIT.bass, 0]); for (const s of [-1, 1]) m.block([0.02, 0.20, 0.006], [s * 0.13, 0.56, 0.104], () => paint(T.dark)); m.rod([0, 0.08, 0], [0, -0.03, 0], 0.015, 5, paint(T.chrome)); m.at()
  return { shape: m.done(), bones }
}

export const SAXOPHONIST = { root: 0, body: 1, neck: 2, head: 5, bill: 6, wings: [7, 9], horn: 11, lids: 12, foot: 13 } as const
/** A pelican, who can hold a note, a sandwich and several fish. */
export function saxophonist(): Puppet {
  const m = new Kit(), WHITE: Vec3 = [1, 0.95, 0.88], bones: Bone[] = [{ on: -1, at: [0, 0.5, 0] }, { on: 0, at: [0, 0.75, 0] }]
  chain(bones, 1, [[0, 1.02, 0.12], [0, 1.26, 0.02], [0, 1.50, 0.02]]); bones.push({ on: 4, at: [0, 1.66, 0.08] }, { on: 5, at: [0, 1.60, 0.16] }); chain(bones, 1, [[0.24, 0.98, 0], [0.38, 0.80, 0.16]]); chain(bones, 1, [[-0.24, 0.98, 0], [-0.38, 0.80, 0.16]]); bones.push({ on: 5, at: [0, 1.50, 0.42] }, { on: 5, at: [0, 1.72, 0.12] }, { on: -1, at: [0.1, 0, 0.1] })
  on(m, 1); m.ball([0, 0.82, -0.05], [0.29, 0.34, 0.36], 20, 13, up => paint(WHITE, 0, 0.93 + 0.08 * up), () => NONE); m.ball([0, 0.72, 0.12], [0.22, 0.22, 0.22], 14, 9, () => paint(T.cream), () => NONE); for (let i = -1; i <= 1; i++) m.plate([[i * 0.07, 0.78, -0.36], [i * 0.12 - 0.05, 0.72, -0.62], [i * 0.12 + 0.05, 0.72, -0.62]], [0, 1, 0], paint(WHITE, 0, 0.9)); on(m, 0); for (const s of [-1, 1]) m.rod([s * 0.10, 0.55, 0], [s * 0.11, 0.05, 0.03], 0.028, 6, paint(T.tangerine)); m.plate([[-0.11, 0.03, -0.03], [-0.20, 0.03, 0.17], [-0.11, 0.03, 0.20], [-0.02, 0.03, 0.17]], [0, 1, 0], paint(T.tangerine)); on(m, 13); m.plate([[0.11, 0.03, -0.03], [0.02, 0.03, 0.17], [0.11, 0.03, 0.20], [0.20, 0.03, 0.17]], [0, 1, 0], paint(T.tangerine))
  limb(m, [[0, 0.98, 0.14], [0, 1.24, 0.03], [0, 1.48, 0.02], [0, 1.64, 0.08]], [0.13, 0.085, 0.08, 0.10], 2, 11, () => paint(WHITE)); on(m, 5); m.ball([0, 1.70, 0.08], [0.125, 0.12, 0.15], 14, 9, () => paint(WHITE), () => NONE); for (let i = 0; i < 4; i++) m.rod([0, 1.78 - i * 0.03, 0.0 - i * 0.03], [0, 1.95 - i * 0.05, -0.16 - i * 0.04], 0.022, 5, paint(T.sunny, 0.2), ALWAYS, 0.004); for (const s of [-1, 1]) eye(m, [s * 0.085, 1.72, 0.155], 0.05, T.tangerine, -s * 0.2); on(m, 12); for (const s of [-1, 1]) lid(m, [s * 0.085, 1.72, 0.152], 0.05, T.lilac)
  // A bill, and the bag under it that fills as he plays.
  on(m, 5); m.body([[0.18, 1.66, 0.085, 0.035], [0.36, 1.60, 0.07, 0.028], [0.56, 1.52, 0.05, 0.022], [0.66, 1.475, 0.018, 0.018]].map(([z, y, w, d]) => ({ at: [0, y!, z!] as Vec3, wide: w!, deep: d! })), 10, () => paint(T.tangerine)); on(m, 6); m.body([[0.16, 1.60, 0.08, 0.06], [0.28, 1.53, 0.085, 0.085], [0.42, 1.49, 0.068, 0.065], [0.60, 1.46, 0.03, 0.02]].map(([z, y, w, d]) => ({ at: [0, y!, z!] as Vec3, wide: w!, deep: d! })), 10, () => paint(blend(T.tangerine, T.hot, 0.4), 0.10), () => [LIT.neon, 0]); on(m, 5); m.ball([0, 1.735, 0.215], [0.115, 0.035, 0.02], 10, 4, () => paint(T.dark), () => NONE)
  for (const [b, s] of [[7, 1], [9, -1]] as const) { limb(m, [[s * 0.24, 0.98, 0], [s * 0.38, 0.80, 0.16], [s * 0.10, 0.92 + s * 0.12, 0.46]], [0.10, 0.09, 0.03], b, 8, t => paint(blend(WHITE, T.navy, t > 0.7 ? 0.7 : 0))); on(m, b + 1); for (let i = 0; i < 3; i++) m.plate([[s * 0.36, 0.80 - 0.02 * i, 0.16], [s * (0.40 - 0.03 * i), 0.62 - 0.03 * i, 0.14 + 0.08 * i], [s * (0.30 - 0.05 * i), 0.66 - 0.01 * i, 0.26 + 0.05 * i]], [s, 0, 0], paint(blend(WHITE, T.navy, 0.25 * i))) }
  on(m, 11); const gold = paint(T.sunny, 0.30), brass: Own = [LIT.neon, 0]; m.tube([[0, 1.50, 0.42], [0, 1.44, 0.50], [0, 1.28, 0.52], [0, 1.0, 0.50], [0, 0.76, 0.48], [0, 0.64, 0.55], [0, 0.68, 0.66], [0, 0.84, 0.72], [0, 0.96, 0.78]], t => t < 0.12 ? 0.014 : 0.02 + 0.055 * t * t + (t > 0.94 ? 0.05 : 0), 11, () => gold, () => brass, false); for (let i = 0; i < 6; i++) m.ball([0.045, 1.28 - i * 0.09, 0.525], [0.02, 0.02, 0.014], 6, 4, () => paint(T.cream, 0.5), () => [i * 2, 0])
  return { shape: m.done(), bones }
}

// --- on the beach -----------------------------------------------------------
export const LIFEGUARD = { root: 0, spine: 1, head: 4, flippers: [5, 7], lids: 9, whistle: 10, tail: 11 } as const
/** A seal with shoulders. He has seen things, and blown his whistle at them. */
export function lifeguard(): Puppet {
  const m = new Kit(), SKIN: Vec3 = [0.52, 0.42, 0.56], bones: Bone[] = [{ on: -1, at: [0, 0.2, 0] }]
  chain(bones, 0, [[0, 0.45, 0], [0, 0.85, 0], [0, 1.22, 0.02]]); bones.push({ on: 3, at: [0, 1.45, 0.05] }); chain(bones, 2, [[0.36, 1.02, 0.04], [0.60, 0.72, 0.16]]); chain(bones, 2, [[-0.36, 1.02, 0.04], [-0.60, 0.72, 0.16]]); bones.push({ on: 4, at: [0, 1.60, 0.14] }, { on: 3, at: [0, 1.20, 0.24] }, { on: 0, at: [0, 0.15, -0.25] })
  const height = ramp([0.3, 0], [0.55, 1], [0.9, 2], [1.25, 3], [1.42, 3], [1.5, 4]); m.tag = by(height); m.body([[0.02, 0.26, 0.28], [0.18, 0.33, 0.33], [0.40, 0.33, 0.30], [0.60, 0.34, 0.27], [0.80, 0.41, 0.28], [0.98, 0.46, 0.29], [1.12, 0.42, 0.26], [1.26, 0.24, 0.20], [1.40, 0.17, 0.17]].map(([y, w, d]) => ({ at: [0, y!, 0] as Vec3, wide: w!, deep: d! })), 20, (r, t) => paint(r > 0 && r < 7 && Math.abs(Math.sin(t)) < 0.93 ? T.red : SKIN, 0, 1))
  // The shirt says what he is; the cross is ours.
  on(m, 2); for (const [w, h] of [[0.20, 0.065], [0.065, 0.20]] as const) m.plate([[-w / 2, 0.93 - h / 2, 0.305], [w / 2, 0.93 - h / 2, 0.305], [w / 2, 0.93 + h / 2, 0.305], [-w / 2, 0.93 + h / 2, 0.305]], [0, 0, 1], paint(T.cream, 0.5), ALWAYS)
  on(m, 4); m.ball([0, 1.60, 0.02], [0.22, 0.21, 0.22], 18, 12, () => paint(SKIN), () => NONE); m.ball([0, 1.53, 0.18], [0.125, 0.085, 0.11], 12, 8, () => paint(blend(SKIN, T.cream, 0.5)), () => NONE); m.ball([0, 1.585, 0.285], [0.045, 0.032, 0.03], 8, 5, () => paint(T.cream, 0.4), () => ALWAYS); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.rod([s * 0.07, 1.53 - i * 0.02, 0.24], [s * 0.26, 1.55 - i * 0.045, 0.24], 0.005, 3, paint(T.cream)); for (const s of [-1, 1]) { eye(m, [s * 0.10, 1.66, 0.165], 0.052, [0.3, 0.2, 0.1], -s * 0.3) } on(m, 9); for (const s of [-1, 1]) m.ball([s * 0.10, 1.66, 0.20], [0.082, 0.062, 0.035], 10, 6, () => paint([0.10, 0.12, 0.30], 0.25), () => [LIT.neon, 0]); m.rod([-0.2, 1.68, 0.17], [0.2, 1.68, 0.17], 0.014, 4, paint(T.sunny))
  on(m, 4); m.at([0, 1.72, 0.0]); m.lathe([[0.36, -0.02], [0.37, 0.01], [0.20, 0.05], [0.18, 0.15], [0.02, 0.19]], 18, k => paint(k === 2 ? T.red : T.bamboo), () => NONE); m.at()
  for (const [b, s] of [[5, 1], [7, -1]] as const) { limb(m, [[s * 0.36, 1.02, 0.04], [s * 0.60, 0.72, 0.16], [s * 0.56, 0.50, 0.40]], [0.145, 0.115, 0.07], b, 9, () => paint(SKIN)); on(m, b + 1); m.ball([s * 0.55, 0.44, 0.45], [0.09, 0.05, 0.15], 9, 6, () => paint(SKIN, 0, 0.85), () => NONE) }
  on(m, 10); m.tube(Array.from({ length: 11 }, (_, i): Vec3 => { const a = i / 10 * TAU; return [Math.sin(a) * 0.20, 1.24 - 0.12 * Math.cos(a) * -1 - 0.06, 0.10 + 0.16 * Math.cos(a)] }), () => 0.012, 4, () => paint(T.sunny), () => NONE, false); m.ball([0, 1.03, 0.33], [0.035, 0.03, 0.05], 7, 5, () => paint(T.chrome, 0.2), () => ALWAYS); on(m, 11); m.cut([[0, 0.02], [0.30, 0.10], [0.34, 0.02], [0.10, -0.04], [-0.10, -0.04], [-0.34, 0.02], [-0.30, 0.10]].map(([a, b]) => [a!, 0.12 + b!] as const), -0.48, -0.36, paint(SKIN, 0, 0.8), paint(SKIN))
  return { shape: m.done(), bones }
}
export const CALLER = { root: 0, cage: 1, eyes: [2, 3], claws: [4, 6], balls: 8, handle: 9, mouth: 10 } as const
/** A hermit crab who moved into the machine, and calls. */
export function caller(): Puppet {
  const m = new Kit(), SKIN: Vec3 = [0.96, 0.44, 0.40], C: Vec3 = [0, 0.98, -0.12], R = 0.55, bones: Bone[] = [{ on: -1, at: [0, 0.3, 0] }, { on: 0, at: C }, { on: 0, at: [0.13, 0.62, 0.48] }, { on: 0, at: [-0.13, 0.62, 0.48] }]
  chain(bones, 0, [[0.32, 0.40, 0.40], [0.58, 0.52, 0.62]]); chain(bones, 0, [[-0.32, 0.40, 0.40], [-0.58, 0.52, 0.62]]); bones.push({ on: 1, at: C }, { on: 0, at: [R + 0.12, 0.98, -0.12] }, { on: 0, at: [0, 0.40, 0.70] })
  on(m, 0); m.ball([0, 0.40, 0.30], [0.34, 0.26, 0.36], 16, 10, up => paint(blend(SKIN, T.cream, up < -0.1 ? 0.6 : 0)), () => NONE); for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, z = 0.42 - (i >> 1) * 0.22; m.tube([[s * 0.28, 0.36, z], [s * 0.58, 0.44, z * 1.1], [s * 0.74, 0.02, z * 1.3]], t => 0.055 * (1 - 0.6 * t), 6, () => paint(SKIN, 0, 0.92), () => NONE) }
  // The cage: brass hoops, and the balls that tumble in it.
  for (const s of [-1, 1]) m.rod([s * (R + 0.06), 0.98, -0.12], [s * (R + 0.10), 0.18, -0.12], 0.03, 6, paint(T.sunny, 0.2), ALWAYS); on(m, 1); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI; m.tube(Array.from({ length: 21 }, (_, k): Vec3 => { const q = k / 20 * TAU; return [Math.cos(q) * R, C[1] + Math.sin(q) * Math.sin(a) * R, C[2] + Math.sin(q) * Math.cos(a) * R] }), () => 0.013, 4, () => paint(T.sunny, 0.35), () => [LIT.bingo, 0], false) }
  on(m, 8); for (let i = 0; i < 26; i++) { const h = 1 - 2 * (i + 0.5) / 26, a = i * 2.399, r = Math.sqrt(1 - h * h), k = 0.30 + 0.16 * ((i * 0.618) % 1); m.ball([C[0] + Math.sin(a) * r * k, C[1] + h * k, C[2] + Math.cos(a) * r * k], [0.06, 0.06, 0.06], 8, 6, () => paint([T.hot, T.cream, T.teal, T.sunny, T.toxic][i % 5]!, 0.55), () => [i % 12, 0]) } on(m, 9); m.rod([R + 0.06, 0.98, -0.12], [R + 0.20, 0.98, -0.12], 0.025, 6, paint(T.chrome)); m.rod([R + 0.20, 0.98, -0.12], [R + 0.20, 1.18, -0.12], 0.02, 6, paint(T.chrome)); m.ball([R + 0.24, 1.19, -0.12], [0.06, 0.035, 0.035], 7, 5, () => paint(T.red, 0.4), () => ALWAYS)
  for (const [b, s] of [[2, 1], [3, -1]] as const) { on(m, b); m.rod([s * 0.13, 0.56, 0.48], [s * 0.15, 0.80, 0.56], 0.028, 6, paint(SKIN)); eye(m, [s * 0.15, 0.86, 0.57], 0.09, T.teal, -s * 0.4) } on(m, 10); m.ball([0, 0.40, 0.655], [0.10, 0.055, 0.03], 10, 5, () => paint([0.42, 0.03, 0.14]), () => NONE)
  for (const [b, s] of [[4, 1], [6, -1]] as const) { limb(m, [[s * 0.32, 0.40, 0.40], [s * 0.58, 0.52, 0.62], [s * 0.50, 0.70, 0.78]], [0.07, 0.075, 0.09], b, 8, () => paint(SKIN)); on(m, b + 1); for (const k of [-1, 1]) m.tube([[s * 0.50 + k * 0.05, 0.72, 0.78], [s * 0.50 + k * 0.12, 0.88, 0.80], [s * 0.50 + k * 0.03, 1.02, 0.80]], t => 0.06 * (1 - 0.7 * t), 6, () => paint(SKIN, 0, 1.05), () => NONE) }
  // A bow tie, because it is a show.
  on(m, 0); for (const s of [-1, 1]) m.plate([[0, 0.26, 0.66], [s * 0.15, 0.33, 0.66], [s * 0.15, 0.18, 0.66]], [0, 0, 1], paint(T.navy, 0.1)); return { shape: m.done(), bones }
}
/** The cabanas' curtains (one bone each), and whoever is changing in there (two each). */
export const CHANGING = { curtain: (i: number) => i, body: (i: number) => 5 + i * 2, lids: (i: number) => 6 + i * 2 } as const
export function changing(): Puppet {
  const m = new Kit(), bones: Bone[] = CABANAS.map(c => ({ on: -1, at: [c.at[0] - Math.cos(c.yaw) * CABANA.half, 0, c.at[2] + Math.sin(c.yaw) * CABANA.half] as Vec3 })), tones: Vec3[] = [T.toxic, T.lilac, T.hot, T.teal, T.sunny], place = (i: number, x: number, y: number, z: number): Vec3 => { const c = CABANAS[i]!, s = Math.sin(c.yaw), k = Math.cos(c.yaw); return [c.at[0] + x * k + z * s, y, c.at[2] - x * s + z * k] }
  CABANAS.forEach((_, i) => { bones.push({ on: -1, at: place(i, 0, 0, -0.95) }, { on: 5 + i * 2, at: place(i, 0, 1.28, -0.65) }) })
  CABANAS.forEach((c, i) => {
    const a = [T.tangerine, T.teal, T.toxic, T.red, T.hot][i]!; on(m, i); m.at([c.at[0], 0, c.at[2]], c.yaw); const n = 14, w = CABANA.half - 0.03, x = (k: number) => -w + k / n * 2 * w, z = (k: number) => 0.045 * Math.sin(k * 2.2)
    for (let k = 0; k < n; k++) m.plate([[x(k), 0.10, z(k) * 1.6], [x(k + 1), 0.10, z(k + 1) * 1.6], [x(k + 1), CABANA.high - 0.06, z(k + 1)], [x(k), CABANA.high - 0.06, z(k)]], [Math.cos(k * 2.2) * 0.6, 0, 1], paint(k % 4 < 2 ? blend(a, T.cream, 0.12) : T.cream, 0, 0.97))
    // Whoever it is: five bathers, five opinions about the right number of eyes. A towel each.
    const tone = tones[i]!; on(m, 5 + i * 2); m.at([c.at[0] - Math.sin(c.yaw) * 0.95, 0, c.at[2] - Math.cos(c.yaw) * 0.95], c.yaw)
    m.body([[0.05, 0.26], [0.3, 0.30], [0.7, 0.33], [1.05, 0.36], [1.35, 0.33], [1.56, 0.20], [1.64, 0.03]].map(([y, r]) => ({ at: [0, y!, 0] as Vec3, wide: r!, deep: r! * 0.9 })), 14, r => r > 0 && r < 3 ? paint(r % 2 ? T.cream : T.hot) : paint(tone)); for (const s of [-1, 1]) { m.tube([[s * 0.30, 1.0, 0], [s * 0.52, 1.2, 0.12], [s * 0.42, 1.48, 0.20]], () => 0.07, 6, () => paint(tone, 0, 0.92), () => NONE); m.tube([[s * 0.13, 0.12, 0], [s * 0.15, 0.02, 0.16]], () => 0.08, 6, () => paint(tone, 0, 0.8), () => NONE) }
    const eyes: readonly (readonly [number, number, number])[] = [[[0, 1.28, 0.20]], [[-0.15, 1.30, 0.10], [0.15, 1.30, 0.10]], [[-0.19, 1.26, 0.09], [0, 1.40, 0.09], [0.19, 1.26, 0.09]], [[-0.13, 1.36, 0.07], [0.13, 1.36, 0.07], [-0.13, 1.14, 0.05], [0.13, 1.14, 0.05]], [[0, 1.62, 0.18], [-0.24, 1.56, 0.10], [0.24, 1.56, 0.10]]][i] as never, r = [0.215, 0.13, 0.11, 0.10, 0.12][i]!
    for (const [x0, y0, z0] of eyes) eye(m, [x0, y0, z0 + 0.12], r, [T.hot, T.teal, T.sunny, T.plum, T.red][i]!, 0); m.ball([0, 0.96, 0.31], [0.11, 0.055, 0.04], 10, 5, () => paint([0.35, 0.03, 0.14]), () => NONE); if (i % 2 === 0) for (let k = 0; k < 5; k++) { const q = -0.9 + k * 0.45; m.rod([Math.sin(q) * 0.2, 1.52, 0], [Math.sin(q) * 0.36, 1.88 - 0.08 * Math.abs(k - 2), 0], 0.05, 5, paint(T.lilac, 0.3), [k * 2, 0], 0.01) }
    on(m, 6 + i * 2); for (const [x0, y0, z0] of eyes) lid(m, [x0, y0, z0 + 0.115], r, blend(tone, T.plum, 0.4)); m.at()
  })
  return { shape: m.done(), bones }
}
/** Crabs that dance on the wet sand, seven of them, three bones each. */
export const CRABS = { many: 7, body: (i: number) => i * 3, claws: (i: number) => [i * 3 + 1, i * 3 + 2] as const } as const
export const CRAB_SPOTS: readonly Vec3[] = [[-9.5, -0.05, 15.8], [-3.6, -0.05, 15.2], [3.0, -0.05, 15.6], [9.2, -0.05, 15.0], [-15, -0.05, 14.6], [0.4, -0.10, 17.4], [12.4, -0.05, 12.2]]
export function crabs(): Puppet {
  const m = new Kit(), bones: Bone[] = []; CRAB_SPOTS.forEach(([x, y, z]) => { bones.push({ on: -1, at: [x, y, z] }); const b = bones.length - 1; bones.push({ on: b, at: [x + 0.15, y + 0.14, z - 0.08] }, { on: b, at: [x - 0.15, y + 0.14, z - 0.08] }) })
  CRAB_SPOTS.forEach(([x, y, z], i) => { const tone = [T.hot, T.tangerine, T.teal, T.sunny, T.red, T.lilac, T.toxic][i]!; on(m, i * 3); m.at([x, y, z], Math.PI).ball([0, 0.12, 0], [0.19, 0.095, 0.14], 14, 8, up => paint(up < 0 ? T.cream : tone), () => NONE); for (const s of [-1, 1]) { m.rod([s * 0.06, 0.19, 0.08], [s * 0.07, 0.27, 0.10], 0.012, 4, paint(tone)); eye(m, [s * 0.07, 0.29, 0.10], 0.036, T.navy, 0); for (let k = 0; k < 3; k++) m.tube([[s * 0.15, 0.11, 0.05 - k * 0.06], [s * 0.26, 0.15, 0.06 - k * 0.08], [s * 0.32, 0, 0.07 - k * 0.09]], t => 0.022 * (1 - 0.6 * t), 5, () => paint(tone, 0, 0.9), () => NONE) }
    for (const [b, s] of [[1, -1], [2, 1]] as const) { on(m, i * 3 + b); m.tube([[s * 0.14, 0.13, 0.08], [s * 0.24, 0.17, 0.14], [s * 0.25, 0.25, 0.15]], () => 0.022, 5, () => paint(tone), () => NONE); for (const k of [-1, 1]) m.tube([[s * 0.25 + k * 0.015, 0.25, 0.15], [s * 0.25 + k * 0.055, 0.31, 0.155], [s * 0.25 + k * 0.012, 0.37, 0.155]], t => 0.03 * (1 - 0.65 * t), 5, () => paint(tone, 0, 1.1), () => NONE) } m.at() })
  return { shape: m.done(), bones }
}

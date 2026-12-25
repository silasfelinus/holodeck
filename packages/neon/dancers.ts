// The holographic dancers of Neon Neko (Conductor resonance-worlds t-018, t-022): what one looks
// like, and where her hands, feet and hips are at any beat. They change their dance with a new
// part of the song, and whoever dances before them is copied, hand for hand. Pure numbers: the
// shader is given which way each half of each limb points (neonShaders.ts).
import { Maker, faced } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { smooth, unit } from '../space-couch/sculpt.ts'
import { cast, join } from './blob.ts'
import type { Blob, Vec3 } from './blob.ts'

const TAU = Math.PI * 2, BOTH = [-1, 1] as const
/** Her joints as she is modelled, arms and legs straight down, looking along +z. Left is -x: she is a mirror of whoever faces her. */
export const FRAME = { shoulder: [0.165, 1.335, 0] as Vec3, hip: [0.08, 0.9, 0] as Vec3, upper: 0.26, fore: 0.27, thigh: 0.42, shin: 0.43, foot: 0.05 } as const
/** Parts: body, head, then upper and lower of the left arm, right arm, left leg and right leg, and the tail. */
export const LIMB = { body: 0, head: 1, leftArm: 2, rightArm: 4, leftLeg: 6, rightLeg: 8, tail: 10 } as const
export const LIMBS = 8

const TAIL: readonly Vec3[] = [[0, 0.98, -0.1], [0, 0.93, -0.24], [0, 0.98, -0.38], [0, 1.12, -0.46], [0, 1.27, -0.44], [0, 1.38, -0.36]]
export function dancer(cell = 0.036): Shape {
  const { shoulder: S, hip: H, upper, fore, thigh, shin } = FRAME, elbow = S[1] - upper, wrist = elbow - fore, knee = H[1] - thigh, ankle = knee - shin
  const figure_: Blob[] = [
    { a: [0, 0.93, -0.01], ra: 0.14, flat: [1.12, 0.85, 0.85] }, { a: [0, 1.0, 0], b: [0, 1.12, 0], ra: 0.1, rb: 0.088, flat: [1, 1, 0.85] }, { a: [0, 1.25, 0], ra: 0.118, flat: [1.12, 0.95, 0.82] }, { a: [-0.13, 1.33, 0], b: [0.13, 1.33, 0], ra: 0.05 }, { a: [0, 1.36, 0], b: [0, 1.44, 0.005], ra: 0.05, rb: 0.042 },
    ...BOTH.map((s): Blob => ({ a: [s * 0.055, 1.235, 0.07], ra: 0.058 })),
    // A face, and hair cut straight below the ears she does not have; the ones she has are on top.
    { a: [0, 1.535, 0.03], ra: 0.094, flat: [0.95, 1.1, 1], part: 1, melt: 0.03 }, { a: [0, 1.585, -0.035], ra: 0.122, flat: [1.04, 0.95, 0.98], part: 1, melt: 0.03 }, { a: [0, 1.625, 0.055], ra: 0.075, flat: [1.2, 0.55, 0.8], part: 1, melt: 0.03 },
    ...BOTH.flatMap((s): Blob[] => [{ a: [s * 0.102, 1.56, -0.005], b: [s * 0.108, 1.415, 0.01], ra: 0.04, rb: 0.026, part: 1, melt: 0.03 }, { a: [s * 0.068, 1.665, -0.02], b: [s * 0.1, 1.795, -0.03], ra: 0.046, rb: 0.007, flat: [1, 1, 0.55], part: 1, melt: 0.025 }]),
    ...TAIL.slice(1).map((b, i): Blob => ({ a: TAIL[i]!, b, ra: 0.026, rb: 0.026 - i * 0.002, part: 10, melt: 0.012 })),
  ]
  // Every half of a limb is a piece of its own, round at both ends, or skin would stretch between it and the rest of her.
  const limbs = BOTH.flatMap((s, i): Blob[][] => [
    [{ a: [s * S[0], S[1], 0], b: [s * S[0], elbow, 0], ra: 0.043, rb: 0.033, part: 2 + i * 2 }], [{ a: [s * S[0], elbow, 0], b: [s * S[0], wrist, 0], ra: 0.033, rb: 0.026, part: 3 + i * 2 }, { a: [s * S[0], wrist - 0.035, 0], ra: 0.038, flat: [0.8, 1.2, 0.8], part: 3 + i * 2 }],
    [{ a: [s * H[0], H[1], 0], b: [s * H[0], knee, 0], ra: 0.082, rb: 0.052, part: 6 + i * 2 }], [{ a: [s * H[0], knee, 0], b: [s * H[0], ankle + 0.06, 0], ra: 0.052, rb: 0.046, part: 7 + i * 2 }, { a: [s * H[0], 0.05, 0], b: [s * H[0], 0.04, 0.1], ra: 0.05, rb: 0.038, part: 7 + i * 2 }],
  ])
  const tail = ([, y, z]: Vec3) => { let best = Infinity, at = 0; TAIL.forEach((p, i) => { const d = Math.hypot(y - p[1], z - p[2]); if (d < best) { best = d; at = i / (TAIL.length - 1) } }); return at }
  const along = (p: Vec3, part: number) => part === LIMB.tail ? tail(p) : part < 2 ? p[1] / 1.7 : part < 6 ? (part % 2 ? (elbow - p[1]) / fore : (S[1] - p[1]) / upper) : part % 2 ? (knee - p[1]) / shin : (H[1] - p[1]) / thigh
  const paint = (p: Vec3, n: Vec3, part: number) => {
    const [x, y, z] = p, light = 0.5 + 0.3 * (n[1] * 0.5 + 0.5)
    // Hair and boots are darker, bands of light where her clothes end, pink in her ears.
    const hair = part === 1 && (y > 1.595 || z < 0.035 || Math.abs(x) > 0.085) ? 1 : 0, boot = part % 2 && part > 6 ? smooth(0.42, 0.55, along(p, part)) : 0, band = part > 1 && part < 6 && part % 2 ? smooth(0.6, 0.68, along(p, part)) * smooth(0.86, 0.8, along(p, part)) : part === 0 ? smooth(1.13, 1.15, y) * smooth(1.19, 1.17, y) : part % 2 && part > 6 ? smooth(0.36, 0.42, along(p, part)) * smooth(0.54, 0.48, along(p, part)) : part === LIMB.tail ? smooth(0.2, 0.7, Math.sin(along(p, part) * 24)) : 0
    return [light * (1 - 0.45 * Math.max(hair, boot)), band, hair && y > 1.69 && n[2] > 0.2 ? 1 : 0, 0] as const
  }, own = (p: Vec3, _n: Vec3, part: number) => [part, along(p, part)] as const
  const s = join(cast({ blobs: figure_, melt: 0.06, cell }, paint, own), ...limbs.map(blobs => cast({ blobs, melt: 0.03, cell: cell * 1.1 }, paint, own)))
  const m = new Maker(); m.at()
  // A pleated skirt that stands out, two eyes, and headphones.
  m.lathe([[0.112, 1.03], [0.135, 1.01], [0.235, 0.83], [0.238, 0.815], [0.13, 0.98]], 26, r => [0.7, r === 2 || r === 3 ? 1 : 0, 0, r === 2 || r === 3 ? 0.9 : 0.1], () => [0, 0.55], { bump: (t, r) => r === 2 || r === 3 ? 1 + 0.06 * Math.cos(t * 13) : 1 })
  for (const e of BOTH) {
    m.ball([e * 0.036, 1.545, 0.118], [0.0155, 0.02, 0.009], 7, 5, () => [1, 0, 0, 1], () => [1, 0.9]); m.ball([e * 0.118, 1.56, 0], [0.022, 0.042, 0.042], 9, 6, () => [0.95, 1, 0, 0.8], () => [1, 0.9])
  }
  return faced(join(s, m.s))
}

/** One dancer at one moment, in her own metres. */
export type Figure = {
  /** Which way each half of each limb points, in the order of LIMB. */
  ways: Vec3[]
  /** How far her hips are from where they were modelled, and how her body leans over them: to the side and ahead. */
  hips: Vec3; lean: number; bow: number
  yaw: number
}
/** Two bones from `from` that reach for `to`, with the joint between them out toward `pole`. */
export function reach(from: Vec3, to: Vec3, a: number, b: number, pole: Vec3): [Vec3, Vec3] {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], full = Math.hypot(...d) || 1e-6, long = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.002, full)), way = d.map(v => v / full) as Vec3
  const turn = Math.acos(Math.max(-1, Math.min(1, (a * a + long * long - b * b) / (2 * a * long)))), k = pole[0] * way[0] + pole[1] * way[1] + pole[2] * way[2], out = unit([pole[0] - way[0] * k, pole[1] - way[1] * k, pole[2] - way[2] * k])
  const upper = [0, 1, 2].map(i => way[i]! * Math.cos(turn) + out[i]! * Math.sin(turn)) as Vec3, joint = [0, 1, 2].map(i => from[i]! + upper[i]! * a), end = [0, 1, 2].map(i => from[i]! + way[i]! * long)
  return [upper, unit([0, 1, 2].map(i => end[i]! - joint[i]!) as Vec3)]
}

/** What her hands, feet and hips are asked to do; hands from her shoulders, feet on the ground. */
type Ask = { hips: Vec3; lean: number; bow: number; yaw: number; hands: [Vec3, Vec3]; feet: [Vec3, Vec3] }
const wave = (b: number, off = 0) => Math.sin((b + off) * Math.PI), up = (b: number, off = 0) => Math.abs(Math.sin((b + off) * Math.PI / 1)), bump = (x: number) => { const t = x - Math.floor(x); return Math.sin(Math.PI * t) }
/** Every dance is eight beats long and starts where it ends. `b` counts beats. */
export const DANCES: Readonly<Record<string, (b: number) => Ask>> = {
  // Paws up beside the face, one and then the other; a cat that has seen something.
  paws: b => { const s = wave(b), l = bump(b / 2), r = bump(b / 2 + 0.5); return { hips: [0.075 * s, -0.05 - 0.035 * up(b), 0], lean: -0.09 * s, bow: 0.07, yaw: 0.12 * wave(b / 4), hands: [[0.05, 0.02 + 0.2 * l, 0.27 + 0.05 * l], [-0.05, 0.02 + 0.2 * r, 0.27 + 0.05 * r]], feet: [[-0.02, 0.07 * Math.max(0, s), 0], [0.02, 0.07 * Math.max(0, -s), 0]] } },
  // Both arms over her head, and a wave that goes from one hand to the other.
  tide: b => { const s = wave(b / 2); return { hips: [0.1 * s, -0.045 - 0.025 * up(b), 0], lean: -0.2 * s, bow: -0.03, yaw: 0.2 * wave(b / 4), hands: [[-0.08 + 0.16 * s, 0.47 - 0.05 * wave(b, 0.3), 0.06], [0.08 + 0.16 * s, 0.47 + 0.05 * wave(b, 0.3), 0.06]], feet: [[-0.05, 0, 0.02], [0.05, 0, -0.02]] } },
  // To the side and together, with arms that swing across.
  step: b => { const s = wave(b / 2), k = wave(b / 2, -0.15); return { hips: [0.19 * s, -0.06 - 0.03 * up(b), 0], lean: 0.08 * k, bow: 0.05, yaw: -0.3 * k, hands: [[-0.1 + 0.3 * k, -0.18 + 0.16 * Math.max(0, k), 0.3], [0.1 + 0.3 * k, -0.18 + 0.16 * Math.max(0, -k), 0.3]], feet: [[-0.04 + 0.19 * s, 0.06 * Math.max(0, wave(b, 0.5)), 0], [0.04 + 0.19 * s, 0.06 * Math.max(0, wave(b, -0.5)), 0]] } },
  // One arm to the sky on every other beat, the other on her hip.
  comet: b => { const half = Math.floor(b / 4) % 2, t = bump(b / 2), high: Vec3 = [half ? 0.16 : -0.16, 0.12 + 0.36 * t, 0.12 + 0.12 * (1 - t)], low: Vec3 = [half ? 0.1 : -0.1, -0.36, 0.1]; const s = half ? 1 : -1; return { hips: [0.06 * s + 0.05 * wave(b), -0.05 - 0.04 * up(b, 0.5), 0], lean: -0.13 * s * t, bow: 0, yaw: 0.25 * s, hands: half ? [low.map((v, i) => i ? v : -Math.abs(v)) as Vec3, high] : [high, low.map((v, i) => i ? v : Math.abs(v)) as Vec3], feet: [[-0.05, 0, half ? 0.03 : 0.09], [0.05, 0, half ? 0.09 : 0.03]] } },
  // All the way round once in eight, arms wide.
  turn: b => { const t = ((b % 8) + 8) % 8 / 8, e = t * t * (3 - 2 * t); return { hips: [0.05 * wave(b), -0.04 - 0.035 * up(b), 0], lean: 0.05 * wave(b), bow: 0, yaw: e * TAU, hands: [[-0.36, 0.1 + 0.1 * wave(b), 0.08], [0.36, 0.1 - 0.1 * wave(b), 0.08]], feet: [[-0.02, 0.06 * Math.max(0, wave(b)), 0], [0.02, 0.06 * Math.max(0, wave(b, 1)), 0]] } },
}
export const DANCE_NAMES = Object.keys(DANCES)
/** With nothing playing she shifts her weight, looks at a nail, and waits. */
const waits = (now: number): Ask => ({ hips: [0.05 * Math.sin(now * 0.5), -0.015, 0], lean: -0.05 * Math.sin(now * 0.5), bow: 0.01, yaw: 0.14 * Math.sin(now * 0.23), hands: [[-0.06, -0.47 + 0.02 * Math.sin(now * 0.7), 0.06], [0.08, -0.12 + 0.03 * Math.sin(now * 0.4), 0.27]], feet: [[-0.02, 0, 0], [0.03, 0, 0.05]] })
const between = (a: Ask, b: Ask, t: number): Ask => { const n = (x: number, y: number) => x + (y - x) * t, v = (x: Vec3, y: Vec3) => x.map((q, i) => n(q, y[i]!)) as Vec3; return { hips: v(a.hips, b.hips), lean: n(a.lean, b.lean), bow: n(a.bow, b.bow), yaw: n(a.yaw, b.yaw), hands: [v(a.hands[0], b.hands[0]), v(a.hands[1], b.hands[1])], feet: [v(a.feet[0], b.feet[0]), v(a.feet[1], b.feet[1])] } }

export type Lead = {
  /** Beats since the music began, and seconds for when there are none. */
  beats: number; now: number
  /** The dance she is in, the one before, and how far she has changed over, 0 to 1. */
  dance: number; was: number; change: number
  /** 0 while she waits, 1 while she dances; and how large she dances. */
  much: number; size: number
  /** Somebody to copy: both hands from their shoulders, in metres of an arm as long as hers, left as she sees it, and how closely. */
  copy?: { hands: [Vec3, Vec3]; much: number }
}
export function figure(lead: Lead): Figure {
  const { beats, now, much, size } = lead, dance = (i: number) => DANCES[DANCE_NAMES[((i % DANCE_NAMES.length) + DANCE_NAMES.length) % DANCE_NAMES.length]!]!(beats)
  let ask = lead.change < 1 ? between(dance(lead.was), dance(lead.dance), smooth(0, 1, lead.change)) : dance(lead.dance)
  const rest = waits(now), k = 0.55 + 0.45 * size
  ask = { ...ask, hips: ask.hips.map(v => v * k) as Vec3, lean: ask.lean * k }
  ask = between(rest, ask, much)
  if (lead.copy) ask = { ...ask, hands: ask.hands.map((h, i) => h.map((v, c) => v + (lead.copy!.hands[i]![c]! - v) * lead.copy!.much)) as [Vec3, Vec3] }
  const { shoulder: S, hip: H, upper, fore, thigh, shin, foot } = FRAME, ways: Vec3[] = []
  for (const [i, s] of BOTH.entries()) { const to = ask.hands[i]!; ways.push(...reach([0, 0, 0], to, upper, fore, [s * 0.7, -0.5, -0.45])) }
  for (const [i, s] of BOTH.entries()) { const from: Vec3 = [s * H[0] + ask.hips[0], H[1] + ask.hips[1], ask.hips[2]], at = ask.feet[i]!; ways.push(...reach(from, [s * (H[0] + 0.05) + at[0], foot + at[1], at[2]], thigh, shin, [s * 0.25, 0, 1])) }
  return { ways, hips: ask.hips, lean: ask.lean, bow: ask.bow, yaw: ask.yaw }
}

// What the toys and the horde look like: a toy company's idea of a good time, sold to
// Slim City, used hard, recalled and never handed back. Chipped enamel, brass, tape and
// teeth. Items point along z from the hand that holds them, which is at the middle of
// the grip. Every part that moves by itself is a lump of its own.
import { Clay, ball, box, lathe, rod } from './clay.ts'
import type { Lump, Press } from './clay.ts'
import { FOES } from './horde.ts'
import { HUES } from './balls.ts'
import type { Vec3 } from './world.ts'

const BRASS = '#d79a35', IRON = '#5b5566', DARK = '#1b1422', CREAM = '#efe0b8', TAPE = '#b9a779', WOOD = '#8a4a2b', RUBBER = '#2c2434'
const TAU = Math.PI * 2
/** Round a circle in the plane across z, unless said otherwise. */
const round = (many: number, radius: number, more = 0) => Array.from({ length: many }, (_, i): Vec3 => { const a = more + i / many * TAU; return [Math.sin(a) * radius, Math.cos(a) * radius, a] })
const hoop = (radius: number, thick: number, seg = 14, side = 6) => rod(Array.from({ length: seg + 1 }, (_, i): Vec3 => [Math.sin(i / seg * TAU) * radius, Math.cos(i / seg * TAU) * radius, 0]), thick, side)

/** Something to hold it by, with tape where the last owner had it. */
function handle(clay: Clay, color = WOOD, tilt = 0.3) {
  const lean: Press = { turn: [tilt, 0, 0] }
  clay.add(box(0.45), color, { ...lean, at: [0, -0.012, -0.004], size: [0.019, 0.062, 0.026] })
  for (const y of [-0.03, -0.012, 0.006]) clay.add(box(0.4), TAPE, { ...lean, at: [0, y, -0.004 - y * Math.sin(tilt)], size: [0.0215, 0.0065, 0.029] })
  // The trigger and its guard.
  clay.add(rod([[0, 0.035, 0.062], [0, 0.012, 0.074], [0, -0.012, 0.062], [0, -0.022, 0.03]], 0.0045, 6), BRASS, { look: 'shine' })
  clay.add(rod([[0, 0.04, 0.038], [0, 0.02, 0.044], [0, 0.004, 0.036]], [0.006, 0.006, 0.004], 6), IRON, { look: 'shine' })
}

/** The superball launcher: half a gumball machine, half a fairground cannon. */
function superball() {
  const PINK = '#e02a77', TEAL = '#2b8a86', body = new Clay(), barrel = new Clay(), crank = new Clay()
  handle(body)
  body.add(box(0.3), TEAL, { at: [0, 0.078, 0.005], size: [0.043, 0.042, 0.105] })
  body.add(lathe([[0, -0.03], [0.026, -0.028], [0.036, -0.012], [0.038, 0.012]], 14), BRASS, { at: [0, 0.078, -0.105], look: 'shine' })
  for (const [x, y, z] of [[0.044, 0.105, 0.09], [0.044, 0.05, 0.09], [0.044, 0.105, -0.08], [0.044, 0.05, -0.08]] as Vec3[]) for (const s of [1, -1]) body.add(ball(6, 4), BRASS, { at: [x * s, y, z], size: 0.007, look: 'shine' })
  // A dial for how angry it is, and the tag that says it should have been sent back.
  body.add(lathe([[0.024, 0], [0.024, 0.008], [0.019, 0.01], [0, 0.01]], 14), BRASS, { at: [-0.043, 0.082, 0.045], turn: [0, -Math.PI / 2, 0], look: 'shine' }).add(lathe([[0.018, 0.0105], [0, 0.0105]], 12), CREAM, { at: [-0.043, 0.082, 0.045], turn: [0, -Math.PI / 2, 0], look: 'glow' }).add(box(0), '#c21f2f', { at: [-0.0545, 0.086, 0.049], size: [0.0008, 0.0095, 0.002], turn: [0.7, 0, 0] })
  body.add(rod([[0.03, 0.04, -0.06], [0.05, 0.018, -0.066], [0.048, -0.006, -0.07]], 0.0018, 5), CREAM).add(box(0), '#d8c48a', { at: [0.05, -0.03, -0.072], size: [0.0015, 0.024, 0.016], turn: [0.25, 0.3, 0.12] }).add(box(0), '#c21f2f', { at: [0.0518, -0.03, -0.0725], size: [0.001, 0.005, 0.013], turn: [0.6, 0.3, 0.12] })
  // The glass went long ago: a cage keeps the balls in.
  body.add(lathe([[0.03, 0], [0.046, 0.008], [0.05, 0.02], [0.044, 0.026]], 14), BRASS, { at: [0, 0.112, 0.01], turn: [-Math.PI / 2, 0, 0], look: 'shine' })
  const nest: Vec3 = [0, 0.197, 0.01], spots: Vec3[] = [[0, 0, 0], ...round(5, 0.036).map(([x, y]): Vec3 => [x, -0.028, y]), ...round(5, 0.04, 0.6).map(([x, y]): Vec3 => [x, 0.012, y]), ...round(3, 0.022, 0.2).map(([x, y]): Vec3 => [x, 0.043, y])]
  spots.forEach(([x, y, z], i) => body.add(ball(9, 6), HUES[i % HUES.length]!, { at: [nest[0] + x, nest[1] + y, nest[2] + z], size: 0.0245, look: 'shine' }))
  for (let i = 0; i < 3; i++) body.add(rod(Array.from({ length: 11 }, (_, k): Vec3 => { const a = -2.5 + k / 10 * 5; return [Math.sin(a) * 0.068, Math.cos(a) * 0.068, 0] }), 0.0032, 5), BRASS, { at: nest, turn: [0, i * Math.PI / 3, 0], look: 'shine' })
  body.add(lathe([[0.034, 0], [0.026, 0.012], [0.01, 0.018], [0.01, 0.026]], 12), PINK, { at: [0, nest[1] + 0.062, nest[2]], turn: [-Math.PI / 2, 0, 0], look: 'shine' }).add(ball(8, 6), BRASS, { at: [0, nest[1] + 0.098, nest[2]], size: 0.013, look: 'shine' })
  // The barrel, bell at the end, which swells as one goes through.
  barrel.add(lathe([[0.03, -0.01], [0.044, 0], [0.044, 0.03], [0.036, 0.036], [0.036, 0.1], [0.041, 0.106], [0.041, 0.12], [0.037, 0.126], [0.04, 0.17], [0.054, 0.215], [0.07, 0.238]], 18), PINK, { at: [0, 0.078, 0.1], look: 'shine' })
  barrel.add(lathe([[0.07, 0.238], [0.08, 0.236], [0.084, 0.246], [0.079, 0.255], [0.066, 0.252]], 18), BRASS, { at: [0, 0.078, 0.1], look: 'shine' }).add(lathe([[0.066, 0.252], [0.05, 0.225], [0.036, 0.18], [0, 0.17]], 16), DARK, { at: [0, 0.078, 0.1] })
  for (const [x, y] of round(9, 0.0755)) barrel.add(ball(6, 4), CREAM, { at: [x, 0.078 + y, 0.354], size: 0.0065, look: 'glow' })
  for (const z of [0.13, 0.2]) barrel.add(lathe([[0.0375, 0], [0.0415, 0.003], [0.0415, 0.011], [0.0375, 0.014]], 16), CREAM, { at: [0, 0.078, z + 0.012] })
  // Turned round its own axle, at its middle.
  crank.add(rod([[0, 0, 0], [0.02, 0, 0], [0.024, 0.034, 0], [0.024, 0.044, 0]], 0.0055, 7), IRON, { look: 'shine' }).add(rod([[0.024, 0.044, 0], [0.062, 0.044, 0]], 0.0045, 6), IRON, { look: 'shine' }).add(ball(9, 6), '#e6b422', { at: [0.056, 0.044, 0], size: [0.02, 0.0145, 0.0145], look: 'shine' })
  return { body: body.lump, barrel: barrel.lump, crank: crank.lump }
}

/** Half a set of false teeth that never belonged to anybody, a metre across. `up` is the upper half. */
function jaw(up: boolean) {
  const clay = new Clay(), s = up ? 1 : -1, GUM = '#c93246', at = (a: number, r: number): [number, number] => [Math.sin(a) * r * 0.5, 0.02 + Math.cos(a) * r * 0.5]
  const arch = Array.from({ length: 9 }, (_, i) => -1.95 + i / 8 * 3.9)
  clay.add(rod(arch.map((a): Vec3 => { const [x, z] = at(a, 0.78); return [x, s * 0.2, z] }), [0.075, 0.1, 0.105, 0.11, 0.115, 0.11, 0.105, 0.1, 0.075], 9), GUM, { look: 'shine' })
  clay.add(box(0.6), '#a32439', { at: [0, s * 0.235, -0.06], size: [0.34, 0.07, 0.3] })
  for (let i = 0; i < 8; i++) {
    const a = -1.62 + i / 7 * 3.24, [x, z] = at(a, 0.86), front = 1 - Math.abs(a) / 2.4, gold = up ? i === 2 : i === 6
    clay.add(box(0.35), gold ? BRASS : i === 5 && up ? '#c9b777' : '#f2ead0', { at: [x, s * (0.115 - (i % 3 === 1 ? 0.012 : 0)), z], size: [0.062 + 0.022 * front, 0.075 + 0.022 * front, 0.04], turn: [0, a, (i % 2 ? 0.07 : -0.05)], look: 'shine' })
  }
  if (up) {
    // The key in its back.
    clay.add(rod([[0, 0.22, -0.32], [0, 0.22, -0.52]], 0.03, 7), IRON, { look: 'shine' }); for (const k of [1, -1]) clay.add(hoop(0.09, 0.024, 10, 6), BRASS, { at: [k * 0.085, 0.22, -0.56], look: 'shine' })
  } else for (const k of [1, -1]) {
    // Shoes: it has somewhere to be.
    clay.add(rod([[k * 0.17, -0.28, 0], [k * 0.18, -0.4, 0.01]], 0.04, 7), CREAM).add(ball(10, 6), '#d33a2a', { at: [k * 0.19, -0.44, 0.1], size: [0.105, 0.075, 0.19], look: 'shine' }).add(box(0.5), CREAM, { at: [k * 0.19, -0.5, 0.09], size: [0.11, 0.025, 0.2] })
  }
  return clay.lump
}
/** What sits on top of The Smile: two eyes that do not agree, and a hat. */
function brow() {
  const clay = new Clay()
  for (const [x, r, look] of [[-0.2, 0.17, -0.25], [0.19, 0.14, 0.3]] as const) clay.add(rod([[x * 0.8, 0.28, 0.12], [x, 0.42, 0.14]], 0.05, 7), '#a32439').add(ball(12, 8), '#f3ecc9', { at: [x, 0.5, 0.16], size: r, look: 'shine' }).add(ball(9, 6), '#e04b1f', { at: [x + look * 0.08, 0.5, 0.16 + r * 0.72], size: [r * 0.5, r * 0.5, r * 0.34], look: 'glow' }).add(ball(7, 5), DARK, { at: [x + look * 0.09, 0.5, 0.16 + r * 0.98], size: r * 0.2 })
  clay.add(rod([[-0.38, 0.68, 0.24], [-0.06, 0.58, 0.32]], [0.045, 0.035], 7), DARK).add(rod([[0.06, 0.57, 0.32], [0.36, 0.7, 0.22]], [0.035, 0.05], 7), DARK)
  clay.add(lathe([[0, 0], [0.34, 0], [0.35, 0.03], [0.21, 0.045], [0.2, 0.05]], 16), RUBBER, { at: [0.05, 0.66, 0.02], turn: [-Math.PI / 2 + 0.16, 0, -0.18] }).add(lathe([[0.2, 0], [0.21, 0.09]], 16), '#c21f2f', { at: [0.05, 0.7, 0.015], turn: [-Math.PI / 2 + 0.16, 0, -0.18] }).add(lathe([[0.21, 0], [0.235, 0.24], [0.22, 0.26], [0, 0.26]], 16), RUBBER, { at: [0.065, 0.785, 0.002], turn: [-Math.PI / 2 + 0.16, 0, -0.18] })
  return clay.lump
}
/** A jack in the box: the box, the spring (a metre long, to be stretched) and the head. */
function jack() {
  const crate = new Clay(), spring = new Clay(), head = new Clay(), SIDE = '#4b3a86'
  crate.add(box(0.12), SIDE, { at: [0, 0.27, 0], size: [0.26, 0.25, 0.26] })
  for (const x of [-1, 1]) for (const z of [-1, 1]) crate.add(box(0.3), BRASS, { at: [x * 0.25, 0.27, z * 0.25], size: [0.025, 0.265, 0.025], look: 'shine' })
  for (const [x, z, turn] of [[0, 0.262, 0], [0.262, 0, Math.PI / 2], [-0.262, 0, -Math.PI / 2], [0, -0.262, Math.PI]] as const) crate.add(ball(5, 2), '#e8c02e', { at: [x, 0.29, z], size: [0.13, 0.16, 0.012], turn: [0, turn, 0] }).add(ball(10, 6), '#c21f2f', { at: [x * 1.03, 0.29, z * 1.03], size: [0.05, 0.05, 0.012], turn: [0, turn, 0] })
  crate.add(box(0.2), SIDE, { at: [0, 0.6, -0.36], size: [0.26, 0.02, 0.25], turn: [-1.15, 0, 0] })
  crate.add(rod([[0.26, 0.27, 0], [0.33, 0.27, 0], [0.335, 0.36, 0], [0.42, 0.36, 0]], 0.018, 6), IRON, { look: 'shine' }).add(ball(8, 6), '#d33a2a', { at: [0.42, 0.36, 0], size: 0.036, look: 'shine' })
  for (const k of [1, -1]) crate.add(ball(8, 5), DARK, { at: [k * 0.13, 0.02, 0.06], size: [0.07, 0.04, 0.12] })
  spring.add(rod(Array.from({ length: 45 }, (_, i): Vec3 => { const a = i / 44 * TAU * 5.5; return [Math.sin(a) * 0.1, i / 44, Math.cos(a) * 0.1] }), 0.02, 5), '#b9b3c4', { look: 'shine' })
  head.add(ball(14, 10), '#e9d9b4', { at: [0, 0.19, 0], size: [0.2, 0.21, 0.19] }).add(ball(9, 6), '#d9263c', { at: [0, 0.18, 0.2], size: 0.055, look: 'shine' })
  for (const k of [1, -1]) head.add(ball(9, 6), '#2f9f58', { at: [k * 0.21, 0.23, -0.02], size: [0.09, 0.12, 0.1] }).add(ball(9, 6), '#f3ecc9', { at: [k * 0.075, 0.27, 0.15], size: [0.055, 0.07, 0.05], look: 'shine' }).add(ball(6, 5), k > 0 ? '#e04b1f' : DARK, { at: [k * 0.07, 0.262, 0.197], size: k > 0 ? 0.021 : 0.028, look: k > 0 ? 'glow' : 'dull' }).add(rod([[k * 0.14, 0.375, 0.13], [k * 0.03, 0.335, 0.185]], 0.013, 5), DARK)
  // A grin with too much in it.
  head.add(rod(Array.from({ length: 9 }, (_, i): Vec3 => { const a = -1.15 + i / 8 * 2.3; return [Math.sin(a) * 0.13, 0.155 - Math.cos(a) * 0.075, 0.155 + Math.cos(a) * 0.035] }), 0.033, 6), '#7d1530')
  for (let i = 0; i < 7; i++) { const a = -0.95 + i / 6 * 1.9; head.add(box(0.3), i === 4 ? BRASS : '#f2ead0', { at: [Math.sin(a) * 0.125, 0.155 - Math.cos(a) * 0.07, 0.18 + Math.cos(a) * 0.035], size: [0.016, 0.022, 0.012], turn: [0, a * 0.6, a * 0.7], look: 'shine' }) }
  for (const [x, y, z, color] of [[0, 0.36, 0, '#c21f2f'], [-0.13, 0.33, 0, '#e8c02e'], [0.13, 0.33, 0, '#4b3a86']] as const) { const out = Math.sign(x); head.add(rod([[x, y, z], [x + out * 0.09, y + 0.15, -0.02], [x + out * 0.2, y + 0.13 + (out ? 0 : 0.13), -0.04]], [0.09, 0.05, 0.012], 8), color).add(ball(7, 5), BRASS, { at: [x + out * 0.21, y + 0.12 + (out ? 0 : 0.14), -0.04], size: 0.032, look: 'shine' }) }
  head.add(lathe([[0.1, 0], [0.2, 0.02], [0.21, 0.035], [0.08, 0.05]], 12), CREAM, { at: [0, -0.02, 0], turn: [-Math.PI / 2, 0, 0] })
  return { crate: crate.lump, spring: spring.lump, head: head.lump }
}
/** Full of itself, tied off at the bottom. Its middle is its own. */
function gasbag() {
  const clay = new Clay(), SICK = '#8fb52a'
  clay.add(ball(16, 12), SICK, { at: [0, 0.03, 0], size: [0.35, 0.38, 0.34], look: 'shine' }).add(lathe([[0.03, 0], [0.06, 0.05], [0.02, 0.06]], 9), SICK, { at: [0, -0.33, 0], turn: [Math.PI / 2, 0, 0] })
  clay.add(rod(Array.from({ length: 9 }, (_, i): Vec3 => [Math.sin(i * 0.9) * 0.03, -0.38 - i * 0.045, Math.cos(i * 1.3) * 0.02]), 0.006, 4), CREAM)
  for (const k of [1, -1]) clay.add(ball(9, 6), '#f3ecc9', { at: [k * 0.12, 0.14, 0.27], size: [0.085, 0.07, 0.06], look: 'shine' }).add(ball(7, 5), DARK, { at: [k * 0.105, 0.125, 0.325], size: 0.026 }).add(rod([[k * 0.23, 0.245, 0.22], [k * 0.04, 0.17, 0.335]], [0.022, 0.03], 6), '#4e6b12')
  clay.add(ball(10, 7), '#3d1024', { at: [0, -0.09, 0.27], size: [0.13, 0.085, 0.07] })
  for (const [x, y] of [[-0.06, -0.035], [0.02, -0.03], [0.07, -0.05], [-0.03, -0.14]] as const) clay.add(box(0.3), '#e6dba2', { at: [x, y, 0.325], size: [0.018, 0.022, 0.012], turn: [0, 0, x * 4], look: 'shine' })
  for (const [x, y, z, r] of [[0.25, 0.2, 0.14, 0.05], [-0.28, -0.05, 0.14, 0.06], [0.2, -0.2, 0.18, 0.035], [-0.12, 0.32, 0.12, 0.04]] as const) clay.add(ball(7, 5), '#b4d63c', { at: [x, y, z], size: r })
  return clay.lump
}
/** A ball with a stripe round it, so that it is seen to turn; radius 1, white where it takes its own colour. */
function rubber() { return new Clay().add(ball(12, 9), '#ffffff', { look: 'shine' }).add(lathe([[0.985, -0.17], [1.02, 0], [0.985, 0.17]], 14), '#ffffff', { look: 'glow' }).lump }

export type Shape = 'superball' | 'superball-barrel' | 'superball-crank' | 'upper' | 'lower' | 'brow' | 'crate' | 'spring' | 'head' | 'gasbag' | 'rubber'
const made = new Map<string, Lump>()
function all(): Map<string, Lump> {
  if (made.size) return made
  const gun = superball(), box = jack()
  for (const [name, lump] of Object.entries({ superball: gun.body, 'superball-barrel': gun.barrel, 'superball-crank': gun.crank, upper: jaw(true), lower: jaw(false), brow: brow(), crate: box.crate, spring: box.spring, head: box.head, gasbag: gasbag(), rubber: rubber() } satisfies Record<Shape, Lump>)) made.set(name, lump)
  return made
}
export const shape = (name: Shape): Lump => all().get(name)!
export const SHAPES = () => [...all().keys()] as Shape[]
/** Where a superball leaves, and the axle its crank turns on. */
export const SUPERBALL = { muzzle: [0, 0.078, 0.36] as Vec3, axle: [0.043, 0.078, -0.02] as Vec3 }
/** How big a set of teeth is drawn, for each kind that is one. */
export const JAW = { teeth: FOES.teeth.radius * 1.55, boss: FOES.boss.radius * 1.5 }

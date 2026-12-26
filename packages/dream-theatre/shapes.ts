// Everything that stands or hangs in the Dream Theatre, made once from plain numbers
// (Conductor resonance-worlds t-021): velvet, walnut and gilt, and the painted flats of an
// old stage set. Original procedural geometry; no model files. Pure: metres, x east, y up,
// z north. dreamShaders.ts paints it.
//
// A corner has a colour, whose fourth number is how much of it is its own light, and four
// numbers of its own, `own`. What those mean is each shape's affair and said beside it,
// except the last, which is always how much it shines: gilt 1, velvet 0.
import { Sculpt, hex, mix, noise, seeded, smooth, times } from '../space-couch/sculpt.ts'
import type { Paint, Rgb } from '../space-couch/sculpt.ts'
import { ARCH, BOXES, CURTAIN, DECK, DOORS, FOOTLIGHTS, HIFI, HORNS, PLANETS, PROJECTOR, SEATS, STAGE, facingOf } from './plan.ts'
import type { SeatId, Vec3 } from './plan.ts'
import { HOOPS } from './hearing.ts'

export type Shape = { positions: number[]; normals: number[]; colors: number[]; own: number[]; indices: number[] }
export type Own = readonly [number, number, number, number]
const TAU = Math.PI * 2
export const VELVET = hex('#8f1431'), WINE = hex('#5a0f2a'), GILT = hex('#e2a33a'), PALE = hex('#ffd98a'), OLD = hex('#a8691f'), WALNUT = hex('#6b3a1e'), DARK = hex('#2f1a1c'), CREAM = hex('#ffe9c4'), INK = hex('#1a1030'), BULB = hex('#ffcf7a'), TEAL = hex('#2f7f86'), BAKELITE = hex('#2a1713')
const lose = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }

/** Pieces that are drawn at once. */
export class Cut {
  readonly shape: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }
  /** `glow`: how much of its colour is its own light. */
  add(own: Own, glow: number, draw: (s: Sculpt) => void, coarse = false) {
    const s = new Sculpt((_p, _n, c) => c, coarse), { shape } = this, first = shape.positions.length / 3
    draw(s)
    const { positions, normals, colors, indices } = s.mesh
    for (const v of positions) shape.positions.push(v)
    for (const v of normals) shape.normals.push(v)
    for (let i = 0; i < colors.length; i += 4) { shape.colors.push(colors[i]!, colors[i + 1]!, colors[i + 2]!, glow); shape.own.push(...own) }
    for (const i of indices) shape.indices.push(first + i)
    return this
  }
}
export const triangles = (s: Shape) => s.indices.length / 3
/** Nothing of its own light, dull; and gilt. */
export const DULL: Own = [-1, 0, 0, 0], GILDED: Own = [-1, 0, 0, 1], POLISHED: Own = [-1, 0, 0, 0.45]
/** Small lights: `own.x` the note that lights it, or -1 for one that burns with the house lights. */
const lit = (note = -1): Own => [note, 0, 0, 0.3]
/** Wood with a grain along `axis`. */
export const wood = (color: Rgb, axis = 0) => (p: Vec3, _n?: Vec3): Rgb => { const q: Vec3 = [p[0] * 9, p[1] * 9, p[2] * 9]; q[axis]! *= 0.12; return times(color as Vec3, 0.72 + 0.5 * noise(q, 3)) }
/** Plush is darker in its folds and seams, where it faces down. */
export const plush = (color: Rgb): Paint => (_p, n) => times(color as Vec3, 0.8 + 0.24 * n[1])

// ----- the furniture -----
function sofa(c: Cut, wide: number, buttons: number) {
  const seats = Math.max(1, Math.round(wide / 1.1)), body = wide - 0.5, plushy = plush(VELVET), deep = plush(WINE)
  c.add(DULL, 0, s => {
    s.box([wide - 0.16, 0.26, 1], [0, 0.27, 0], deep, { round: 0.06 })
    for (let i = 0; i < seats; i++) s.box([body / seats - 0.02, 0.22, 0.84], [(i - (seats - 1) / 2) * body / seats, 0.46, 0.1], plushy, { round: 0.08, puff: 0.035 })
    // A back that rises in the middle, like a shell.
    s.sheet(Array.from({ length: 21 }, (_, i) => i / 10 - 1), [0, 0.2, 0.45, 0.7, 0.9, 1], (u, v) => [u * (wide / 2 - 0.12), 0.4 + v * (0.62 + 0.26 * Math.max(0, Math.cos(u * Math.PI / 2)) ** 0.7), -0.32 - 0.16 * v + 0.05 * Math.cos(u * buttons * Math.PI) * v * (1.3 - v)], plushy, { out: () => [0, 0.2, 1] })
    s.sheet([-1, -0.5, 0, 0.5, 1], [0, 1], (u, v) => [u * (wide / 2 - 0.12), 0.2 + v * (0.82 + 0.26 * Math.max(0, Math.cos(u * Math.PI / 2)) ** 0.7), -0.5 - 0.05 * v], deep, { out: () => [0, 0, -1] })
    for (const k of [-1, 1]) { s.box([0.3, 0.36, 0.92], [k * (wide / 2 - 0.15), 0.5, 0.02], plushy, { round: 0.1 }); s.within({ at: [k * (wide / 2 - 0.15), 0.68, 0.02], pitch: Math.PI / 2 }, () => { s.cylinder(0.17, 0.17, 0.98, [0, 0, 0], plushy, 14) }) }
  })
  c.add(GILDED, 0, s => {
    s.tube(Array.from({ length: 15 }, (_, i) => { const u = i / 7 - 1; return [u * (wide / 2 - 0.12), 1.04 + 0.26 * Math.max(0, Math.cos(u * Math.PI / 2)) ** 0.7, -0.5] as Vec3 }), 0.032, GILT, 6)
    for (const k of [-1, 1]) { s.within({ at: [k * (wide / 2 - 0.15), 0.68, 0.515], pitch: Math.PI / 2 }, () => { s.disc(0.12, [0, 0, 0], GILT, { segments: 14 }) }); for (const z of [-0.36, 0.38]) s.cylinder(0.025, 0.05, 0.16, [k * (wide / 2 - 0.22), 0.08, z], OLD, 8) }
    for (let i = 0; i < buttons - 1; i++) s.ball(0.02, [(i - (buttons - 2) / 2) * (wide - 0.7) / buttons, 0.92, -0.38], PALE, 3, 6)
  })
}
function cushions(c: Cut) {
  const colors = ['#8f1431', '#2f7f86', '#d8902e', '#5a2f7c', '#c85a4a', '#274a78']
  c.add(DULL, 0, s => {
    s.lathe([[0, 0.02], [1.45, 0.02], [1.5, 0.09], [1.42, 0.15], [0, 0.17]], [0, 0, 0], plush(hex('#3a1f52')), 28)
    for (const [i, [x, z, w, tip]] of ([[-0.75, -0.72, 0.8, 0.5], [0.02, -0.86, 0.86, 0.62], [0.78, -0.7, 0.8, 0.5], [-1.02, 0.12, 0.62, 0.12], [1.05, 0.2, 0.6, 0.1], [0.4, 0.72, 0.52, 0.06]] as const).entries())
      s.within({ at: [x, 0.24 + tip * 0.22, z], pitch: -tip, yaw: x * -0.35 }, () => { s.box([w, 0.17, 0.56], [0, 0, 0], plush(hex(colors[i]!)), { round: 0.075, puff: 0.05 }) })
  }, true)
  c.add(GILDED, 0, s => { s.torus(1.47, 0.02, [0, 0.12, 0], GILT, 40, 5) })
}
function chaise(c: Cut) {
  c.add(DULL, 0, s => {
    s.box([1.05, 0.2, 1.75], [0, 0.36, 0.05], plush(TEAL), { round: 0.08, puff: 0.03 })
    s.within({ at: [0, 0.68, -0.78], pitch: 0.38 }, () => { s.box([1.05, 0.72, 0.2], [0, 0, 0], plush(TEAL), { round: 0.09, puff: 0.04 }) })
    s.within({ at: [0, 0.56, 0.86], roll: Math.PI / 2 }, () => { s.cylinder(0.13, 0.13, 1, [0, 0, 0], plush(TEAL), 12) })
  }, true)
  c.add(GILDED, 0, s => { s.box([1.1, 0.05, 1.8], [0, 0.24, 0.04], GILT, { round: 0.02 }); for (const x of [-0.46, 0.46]) for (const z of [-0.72, 0.78]) s.cylinder(0.02, 0.045, 0.22, [x, 0.11, z], OLD, 7) })
}
/** One seat where it stands. */
export function seat(id: SeatId): Shape {
  const c = new Cut()
  if (id === 'cushions') cushions(c); else if (id === 'rail') chaise(c); else sofa(c, id === 'sofa' ? 3.5 : 1.35, id === 'sofa' ? 9 : 4)
  return c.shape
}

// ----- the hi-fi, in its own metres: its front toward -z, as every player's body -----
const REEL = { at: [[-0.62, 1.42, 0.13], [0.06, 1.42, 0.13]] as const, radius: 0.27 }
export const DIALS = [[0.56, 1.5, 0.128], [0.96, 1.5, 0.128]] as const
export const TURNTABLE: Vec3 = [0.78, 0.985, -0.1]
export const HIFI_KEYS: readonly Vec3[] = [-0.62, -0.36, -0.1].map(x => [x, 0.985, -0.22])
export function hifi(): Shape {
  const c = new Cut(), grain = wood(WALNUT)
  c.add(POLISHED, 0, s => {
    s.box([HIFI.width, 0.66, 0.74], [0, 0.62, 0.02], grain, { round: 0.09, steps: 4 })
    s.box([2.3, 0.94, 0.18], [0.14, 1.42, 0.24], grain, { round: 0.08, steps: 3 })
  })
  c.add(DULL, 0, s => {
    // Cloth over the loudspeakers, woven, and the dark behind the glass.
    for (const x of [-0.86, 0.86]) s.sheet(Array.from({ length: 19 }, (_, i) => x + (i / 18 - 0.5) * 0.8), Array.from({ length: 11 }, (_, i) => 0.62 + (i / 10 - 0.5) * 0.46), (u, v) => [u, v, -0.358], p => times(hex('#c79a5a') as Vec3, 0.62 + 0.3 * noise([p[0] * 40, p[1] * 40, 2], 5)), { flat: [0, 0, -1] })
    s.box([0.78, 0.4, 0.02], [0, 0.62, -0.355], BAKELITE)
    s.box([2.12, 0.78, 0.02], [0.14, 1.42, 0.145], hex('#241318'))
  })
  c.add(GILDED, 0, s => {
    s.box([HIFI.width + 0.03, 0.035, 0.77], [0, 0.29, 0.02], GILT, { round: 0.015 }); s.box([HIFI.width + 0.03, 0.03, 0.77], [0, 0.945, 0.02], GILT, { round: 0.012 })
    for (const x of [-1.12, 1.12]) for (const z of [-0.24, 0.28]) s.within({ at: [x, 0.14, z], roll: x * 0.12 }, () => { s.cylinder(0.018, 0.045, 0.3, [0, 0, 0], GILT, 8) })
    for (const x of [-0.86, 0.86]) for (const r of [0.05, 0.2]) s.within({ at: [x, 0.62, -0.375], pitch: Math.PI / 2 }, () => { s.torus(r, 0.01, [0, 0, 0], GILT, 26, 5) })
    for (const x of [-1.27, 0.47, 1.27]) s.box([0.025, 0.44, 0.03], [x === 0.47 ? 0.43 : x, 0.62, -0.365], GILT); s.box([0.025, 0.44, 0.03], [-0.43, 0.62, -0.365], GILT)
    for (const [x, y] of REEL.at) s.within({ at: [x, y, 0.125], pitch: Math.PI / 2 }, () => { s.torus(REEL.radius + 0.045, 0.014, [0, 0, 0], GILT, 30, 5) })
    for (const [x, y] of DIALS) s.within({ at: [x, y, 0.135], pitch: Math.PI / 2 }, () => { s.torus(0.165, 0.014, [0, 0, 0], GILT, 26, 5) })
    // The turntable, its arm, and a small rocket, because it was the year for it.
    s.cylinder(0.27, 0.27, 0.03, [TURNTABLE[0], 0.965, TURNTABLE[2]], OLD, 30)
    s.tube([[1.18, 0.96, 0.1], [1.18, 1.06, 0.1], [1.12, 1.06, -0.02], [0.93, 1.01, -0.12]], 0.012, GILT, 6)
    s.lathe([[0.09, 0], [0.03, 0.1], [0.085, 0.2], [0.075, 0.38], [0, 0.56]], [-1.1, 1.0, 0.1], GILT, 12); for (let i = 0; i < 3; i++) s.within({ at: [-1.1, 1.05, 0.1], yaw: i * TAU / 3 }, () => { s.box([0.02, 0.17, 0.1], [0, 0, 0.1], hex('#c8402e')) })
  })
  // The three keys, like the stops of an organ.
  HIFI_KEYS.forEach(([x, y, z], i) => { c.add([-1, 0, 0, 0.8], 0.12, s => { s.lathe([[0.1, 0], [0.095, 0.03], [0.07, 0.045], [0, 0.05]], [x, y - 0.03, z], [hex('#d8902e'), hex('#c8402e'), hex('#d8902e')][i]!, 18) }) })
  // The faces of the dials, the magic eye between the reels, and valves behind a grille. own.x: -3 for what the valves light.
  c.add([-3, 0, 0, 0.1], 0.85, s => {
    for (const [x, y] of DIALS) s.within({ at: [x, y, 0.118], pitch: -Math.PI / 2 }, () => { s.disc(0.155, [0, 0, 0], p => mix(CREAM, hex('#e8a24a'), smooth(0.02, 0.16, Math.hypot(p[0], p[2]))), { segments: 24, rings: 2 }) })
    for (let i = 0; i < 7; i++) { s.within({ at: [-0.3 + i * 0.1, 0.62, -0.38] }, () => { s.lathe([[0.022, -0.13], [0.03, -0.06], [0.03, 0.06], [0.012, 0.12], [0, 0.13]], [0, 0, 0], p => mix(hex('#ff7a1e'), PALE, smooth(-0.1, 0.05, p[1])), 8) }) }
    s.within({ at: [-0.28, 1.72, 0.118], pitch: -Math.PI / 2 }, () => { s.disc(0.05, [0, 0, 0], hex('#8affc0'), { segments: 14 }) })
  })
  c.add(DULL, 0, s => { for (const [x, y] of DIALS) for (let i = -4; i <= 4; i++) s.within({ at: [x, y - 0.07, 0.110], roll: -i * 0.2 }, () => { s.box([i > 2 ? 0.012 : 0.006, 0.03, 0.002], [0, 0.185, 0], i > 2 ? hex('#c8202e') : INK) }) })
  return c.shape
}
/** What turns on the hi-fi: own.x 0 and 1 the reels, 2 and 3 the needles of the dials; own.yz is what it turns about. */
export function hifiTurns(): Shape {
  const c = new Cut()
  REEL.at.forEach(([x, y, z], i) => {
    const own: Own = [i, x, y, 0.8]
    c.add(own, 0, s => { s.within({ at: [x, y, z - 0.035], pitch: -Math.PI / 2 }, () => {
      s.disc(REEL.radius * 0.8, [0, -0.006, 0], hex('#3a1c14'), { segments: 26 })
      for (let k = 0; k < 3; k++) s.within({ yaw: k * TAU / 3 }, () => { s.sheet([0.2, 0.55, 1], [-1, -0.4, 0.4, 1], (r, v) => { const a = v * (0.42 + 0.35 * r); return [Math.sin(a) * r * REEL.radius, 0.01, Math.cos(a) * r * REEL.radius] }, GILT, { flat: [0, 1, 0] }) })
      s.disc(0.05, [0, 0.016, 0], CREAM, { segments: 12 })
    }) })
  })
  DIALS.forEach(([x, y], i) => c.add([2 + i, x, y - 0.07, 0], 0.2, s => { s.box([0.008, 0.2, 0.003], [x, y + 0.03, 0.100], hex('#b8202a')) }))
  return c.shape
}

// ----- what stands still -----
/** Deck, rail, stage, doors, the feet of the horns. own.x: the note that lights a lamp, or -1. */
export function house(): Shape {
  const c = new Cut(), { radius } = DECK
  const door = Math.asin((DOORS.half + 0.5) / radius), stageAt = Math.asin(8.8 / radius)
  // The edge of the round floor, turned like the base of a lamp, and what hangs under it.
  c.add(POLISHED, 0, s => { s.lathe([[radius + 0.25, 0], [radius + 0.45, -0.14], [radius + 0.3, -0.4], [radius - 0.6, -0.8], [radius - 3, -1.7], [radius - 7, -2.5], [2, -3.6], [0.3, -4.6], [0, -4.7]], [0, 0, 0], (p, n) => mix(wood(WALNUT)(p, n), OLD, p[1] > -0.2 ? 0.7 : 0), 48) })
  c.add(GILDED, 0, s => { s.torus(radius + 0.32, 0.09, [0, -0.02, 0], GILT, 72, 6); s.torus(radius - 3, 0.12, [0, -1.72, 0], OLD, 48, 5) })
  // The rail, from the doors round both sides to the stage.
  for (const side of [-1, 1]) {
    const from = door, to = Math.PI - stageAt, at = (k: number, y: number): Vec3 => { const a = from + (to - from) * k; return [Math.sin(a) * side * (radius - 0.12), y, -Math.cos(a) * (radius - 0.12)] }
    c.add(GILDED, 0, s => {
      s.tube(Array.from({ length: 19 }, (_, i) => at(i / 18, 0.98)), 0.045, GILT, 6); s.tube(Array.from({ length: 19 }, (_, i) => at(i / 18, 0.16)), 0.03, OLD, 5)
      for (let i = 0; i <= 30; i++) { const [x, , z] = at(i / 30, 0), post = i % 5 === 0; s.lathe(post ? [[0.09, 0], [0.09, 0.1], [0.055, 0.16], [0.055, 1.02], [0.09, 1.06], [0, 1.1]] : [[0.02, 0.16], [0.05, 0.46], [0.02, 0.96]], [x, 0, z], post ? GILT : OLD, post ? 8 : 5) }
    }, true)
    for (let i = 0; i <= 6; i++) c.add(lit(), 1, s => { const [x, , z] = at(i / 6, 0); s.ball(0.105, [x, 1.2, z], CREAM, 6, 9) })
  }
  // The stage: a lip of gilt, boards behind it, and shells over the footlights.
  c.add(POLISHED, 0, s => {
    const edge = (u: number) => STAGE.front + (u * STAGE.half / 8.4) ** 2 * 0.55 - 0.1, us = Array.from({ length: 17 }, (_, i) => i / 8 - 1)
    s.sheet(us, [0, 1], (u, v) => [u * STAGE.half, STAGE.high, edge(u) + v * (20 - edge(u))], (p, n) => times(wood(WALNUT, 2)([p[0], p[1], p[2]], n) as Vec3, 0.8 + 0.14 * (Math.floor(p[0] * 1.6 + 40) % 2)), { flat: [0, 1, 0] })
    s.sheet(us, [0, 0.4, 0.7, 1], (u, v) => [u * STAGE.half, -0.9 + v * (STAGE.high + 0.9), edge(u) + 0.12 * Math.sin(v * Math.PI)], plush(WINE), { out: () => [0, 0, -1] })
    for (const k of [-1, 1]) s.box([0.1, 1.4, 10.4], [k * STAGE.half, -0.15, 14.8], wood(WALNUT, 2))
  })
  c.add(GILDED, 0, s => {
    s.tube(Array.from({ length: 17 }, (_, i) => { const u = i / 8 - 1; return [u * STAGE.half, STAGE.high + 0.02, STAGE.front + (u * STAGE.half / 8.4) ** 2 * 0.55 - 0.12] as Vec3 }), 0.07, GILT, 6)
    for (const { at: [x, y, z] } of FOOTLIGHTS) s.sheet([0, 0.35, 0.7, 1], Array.from({ length: 9 }, (_, i) => i / 4 - 1), (r, v) => { const a = v * 1.35; return [x + Math.sin(a) * r * 0.27, y - 0.08 + Math.cos(a) * r * 0.3, z - 0.08 - 0.14 * (1 - r * r) - 0.012 * Math.cos(v * 24) * r] }, GILT, { out: () => [0, 0.2, -1] })
  })
  for (const { note, at: [x, y, z] } of FOOTLIGHTS) c.add(lit(note), 1, s => { s.ball(0.115, [x, y + 0.02, z + 0.04], CREAM, 6, 10) })
  // The doors back to the street: two gilded leaves, open, with the evening's end between them.
  const [dx, , dz] = DOORS.at, { half, high } = DOORS
  c.add(GILDED, 0, s => { for (const k of [-1, 1]) { s.box([0.24, high, 0.24], [dx + k * (half + 0.12), high / 2, dz], GILT, { round: 0.04 }); s.ball(0.16, [dx + k * (half + 0.12), high + 0.62, dz], PALE, 6, 10) } s.box([2 * half + 0.72, 0.58, 0.3], [dx, high + 0.29, dz], hex('#4a1530'), { round: 0.06 }); for (const y of [high + 0.02, high + 0.56]) s.box([2 * half + 0.78, 0.05, 0.34], [dx, y, dz], GILT); for (let i = 0; i < 5; i++) s.within({ at: [dx, high + 0.58, dz], roll: (i - 2) * 0.42 }, () => { s.box([0.05, 0.5 - Math.abs(i - 2) * 0.07, 0.06], [0, 0.28, 0], GILT) }) })
  c.add(POLISHED, 0, s => { for (const k of [-1, 1]) s.within({ at: [dx + k * half, 0, dz], yaw: k * 1.15 }, () => { s.box([0.96, high - 0.08, 0.06], [-k * 0.48, high / 2, 0], wood(WALNUT, 1)); s.box([0.6, 0.95, 0.08], [-k * 0.48, 1.85, 0], hex('#7a2038')); s.ball(0.05, [-k * 0.84, 1.08, 0.06], GILT, 5, 8) }) })
  // The feet of the horns.
  for (const { at: [x, , z] } of HORNS) c.add(POLISHED, 0, s => { s.lathe([[0.55, 0], [0.55, 0.1], [0.36, 0.2], [0.34, 0.62], [0.42, 0.7], [0, 0.72]], [x, 0, z], wood(WALNUT, 1), 16) })
  // A low table by the sofa, with two glasses and popcorn; a reading lamp by the armchair.
  c.add(POLISHED, 0, s => { s.cylinder(0.36, 0.36, 0.04, [2.25, 0.5, -4.3], wood(WALNUT), 22); s.lathe([[0.2, 0], [0.05, 0.05], [0.04, 0.48]], [2.25, 0, -4.3], OLD, 10) })
  c.add([-1, 0, 0, 0.6], 0, s => { for (const [x, z] of [[2.08, -4.42], [2.42, -4.16]] as const) s.lathe([[0.045, 0], [0.008, 0.015], [0.008, 0.1], [0.05, 0.16], [0.042, 0.23]], [x, 0.52, z], hex('#b8d8e0'), 9) })
  c.add(DULL, 0.1, s => { s.lathe([[0.07, 0], [0.1, 0.2]], [2.2, 0.52, -4.12], p => Math.floor((Math.atan2(p[0] - 2.2, p[2] + 4.12) + 9) * 2.6) % 2 ? hex('#c8202e') : CREAM, 16); for (let i = 0; i < 12; i++) s.ball(0.032, [2.2 + 0.07 * Math.sin(i * 2.4) * Math.sqrt(i / 12), 0.73 + 0.02 * lose(i), -4.12 + 0.07 * Math.cos(i * 2.4) * Math.sqrt(i / 12)], CREAM, 3, 5) }, true)
  c.add(GILDED, 0, s => { s.lathe([[0.2, 0], [0.18, 0.04], [0.025, 0.08], [0.02, 1.7]], [-4.9, 0, -4.3], GILT, 10) })
  c.add(lit(), 0.9, s => { s.lathe([[0.3, 0], [0.13, 0.32]], [-4.9, 1.5, -4.3], hex('#ffb866'), 14) })
  return c.shape
}
/** The bells of the two horns, like lilies. own.x: -2, own.y: which horn; the kick swells them about their mouths. */
export function bells(): Shape {
  const c = new Cut()
  HORNS.forEach(({ at, mouth, yaw }, i) => {
    const own: Own = [-2, i, 0, 0.9], inside = hex('#7a1238')
    c.add(own, 0, s => {
      s.tube([[at[0], 0.7, at[2]], [at[0], 1.35, at[2] + 0.2], [at[0] - Math.sin(yaw) * 0.75, 2.05, at[2] - Math.cos(yaw) * 0.75], [mouth[0] - Math.sin(yaw) * 0.75, 2.28, mouth[2] - Math.cos(yaw) * 0.75]], t => 0.045 + 0.07 * t * t, GILT, 8)
      // Eight petals round a mouth that opens like a trumpet.
      s.within({ at: mouth, yaw, pitch: -0.05 }, () => { for (const [side, color] of [[1, inside], [-1, GILT]] as const) s.sheet([0, 0.3, 0.55, 0.75, 0.9, 1], Array.from({ length: 33 }, (_, k) => k / 32), (t, v) => { const a = v * TAU, petal = 1 + 0.09 * t * t * Math.cos(a * 8), r = (0.11 + 0.75 * Math.max(0, t) ** 2.6) * petal - side * 0.008; return [Math.cos(a) * r, Math.sin(a) * r, -0.8 + 0.8 * t + 0.1 * t * t * Math.cos(a * 8) + side * 0.016] }, p => mix(color, PALE, side > 0 ? 0.75 * smooth(0.55, 0.92, Math.hypot(p[0], p[1])) : 0.2 * smooth(0.3, 0.8, Math.hypot(p[0], p[1]))), { out: p => side > 0 ? [-p[0], -p[1], 0.8] : [p[0], p[1], -0.8] }) })
    })
  })
  return c.shape
}

// ----- the arch, the curtain and the painted sea behind it -----
/** own.xy: which way a piece drifts, and how far; own.z: a phase, or for a bulb 10 and its number along the row. */
export function arch(): Shape {
  const c = new Cut(), { half, high, thick, z } = ARCH, piece = (draw: (s: Sculpt) => void, bulbs: Vec3[], away: readonly [number, number], n: number) => {
    c.add([...away, lose(n), 1], 0, draw)
    for (const [x, y, d] of bulbs) c.add([...away, 10 + bulb++, 0], 1, s => { s.ball(0.12, [x, y, z - d], BULB, 4, 6) })
  }
  let bulb = 0
  const relief: Paint = (p, n) => mix(GILT, OLD, 0.55 * (n[2] > -0.5 ? 1 : 0.35 * noise([p[0] * 2.2, p[1] * 2.2, 3], 8)))
  // Legs, in fluted drums; from the left foot up and over to the right one, so that the bulbs run all the way.
  const legs = 4, drum = (high - half * 0.62) / legs
  const leg = (side: number, i: number) => { const y = i * drum, x = side * half; piece(s => { s.box([thick + (i ? 0 : 0.5), drum - 0.14, 1.1], [x, y + drum / 2, z], relief, { round: 0.12 }); for (const k of [-0.42, 0, 0.42]) s.within({ at: [x + k, y + drum / 2, z - 0.55] }, () => { s.cylinder(0.12, 0.12, drum - 0.5, [0, 0, 0], PALE, 6) }) }, [0.25, 0.5, 0.75].map(k => [x - side * (thick / 2 + 0.06), y + drum * (side < 0 ? k : 1 - k), 0.42] as Vec3), [side * (0.7 + 0.2 * i), (i - 1) * 0.28], i + (side > 0 ? 9 : 0)) }
  for (let i = 0; i < legs; i++) leg(-1, i)
  // The bow over them, nine stones and a shell in the middle.
  const foot = legs * drum, rise = high - foot, stones = 9, on = (a: number, r: number): [number, number] => [-Math.cos(a) * (half + r), foot + Math.sin(a) * (rise + r)]
  for (let i = 0; i < stones; i++) {
    const a0 = Math.PI * i / stones + 0.012, a1 = Math.PI * (i + 1) / stones - 0.012, mid = (a0 + a1) / 2, key = i === 4
    piece(s => {
      const as = Array.from({ length: 6 }, (_, k) => a0 + (a1 - a0) * k / 5), inner = -thick / 2, outer = thick / 2 + (key ? 0.7 : 0)
      for (const face of [-1, 1]) s.sheet(as, [inner, 0, outer], (a, r) => [...on(a, r), z + face * 0.5 - (r === 0 ? 0.12 * -face : 0)] as Vec3, relief, { out: () => [0, 0, face] })
      for (const [r, up] of [[inner, -1], [outer, 1]] as const) s.sheet(as, [-0.5, 0.5], (a, d) => [...on(a, r), z + d] as Vec3, GILT, { out: ([x, y]) => [x * up, (y - foot + 4) * up, 0] })
      for (const a of [a0, a1]) s.sheet([inner, outer], [-0.5, 0.5], (r, d) => [...on(a, r), z + d] as Vec3, OLD, { out: () => [a === a0 ? -Math.sin(mid) : Math.sin(mid), a === a0 ? -Math.cos(mid) : Math.cos(mid), 0] })
      if (key) { const [x, y] = on(mid, 0.5); s.sheet([0, 0.4, 0.8, 1], Array.from({ length: 19 }, (_, k) => k / 9 - 1), (r, v) => { const b = v * 1.5; return [x + Math.sin(b) * r * 1.9, y - 0.5 + Math.cos(b) * r * 1.9, z - 0.75 - 0.35 * (1 - r * r) - 0.07 * Math.cos(v * 30) * r] }, p => mix(PALE, GILT, noise([p[0] * 3, p[1] * 3, 1])), { out: () => [0, 0, -1] }) }
    }, [0.12, 0.37, 0.62, 0.87].map(k => { const [x, y] = on(a0 + (a1 - a0) * k, -thick / 2 - 0.08); return [x, y, 0.42] as Vec3 }), [-Math.cos(mid) * (0.9 + 0.35 * lose(i)), 0.35 + Math.sin(mid) * (0.9 + 0.4 * lose(i + 5))], i + 20)
  }
  for (let i = legs - 1; i >= 0; i--) leg(1, i)
  return c.shape
}
/** Two halves of a curtain. own.x: 0 in the middle of the stage and 1 at the arch; own.y: 0 at the foot and 1 at the top; own.z: its side. */
export function curtain(): Shape {
  const out: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }, across = 96, rows = 9
  for (const side of [-1, 1]) {
    const first = out.positions.length / 3
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= across; i++) {
      const u = i / across, v = j / rows, shade = 0.86 + 0.14 * v, hem = v < 0.06
      out.positions.push(side * u * CURTAIN.half, CURTAIN.foot + v * (CURTAIN.top - CURTAIN.foot), CURTAIN.z); out.normals.push(0, 0, -1); out.own.push(u, v, side, hem ? 0.8 : 0.12)
      out.colors.push(...hem ? GILT : times(VELVET as Vec3, shade), 0)
      if (i && j) { const w = across + 1, n = first + j * w + i; if (side > 0) out.indices.push(n - w - 1, n - 1, n, n - w - 1, n, n - w); else out.indices.push(n - w - 1, n, n - 1, n - w - 1, n - w, n) }
    }
  }
  return out
}
/** Clouds sawn out of board and painted, five rows of them, with a bulb on every curl. own.x: which way a row slides; own.y: its phase; own.z: 0, or 10 and the bulb's number. */
export const FLATS: readonly { z: number; high: number; slide: number; tone: string; rim: string }[] = [
  { z: 21.2, high: 1.5, slide: 0.9, tone: '#4d3a86', rim: '#ffd0b0' }, { z: 23.4, high: 2.7, slide: -1.1, tone: '#6a4596', rim: '#ffc4a8' }, { z: 25.8, high: 3.9, slide: 1.3, tone: '#8f559a', rim: '#ffd0a0' },
  { z: 28.6, high: 5.1, slide: -1.5, tone: '#b96a92', rim: '#ffe0b0' }, { z: 33.2, high: 6.3, slide: 1.8, tone: '#dd8a86', rim: '#ffeec8' },
]
export function flats(): Shape {
  const c = new Cut()
  FLATS.forEach(({ z, high, slide, tone, rim }, row) => {
    const half = 13 + row * 1.6, curls = Array.from({ length: 11 + row }, (_, i) => { const n = 11 + row, r = 1.05 + 0.75 * lose(row * 31 + i); return { x: (i / (n - 1) * 2 - 1) * half, r, y: high * (0.62 + 0.38 * Math.sin(i * 1.9 + row * 2.1)) - r * 0.6 } })
    const top = (x: number) => Math.max(high * 0.2, ...curls.map(k => Math.abs(x - k.x) < k.r ? k.y + Math.sqrt(k.r ** 2 - (x - k.x) ** 2) : -9)), base = hex(tone), light = hex(rim), n = 110
    c.add([slide, row * 1.7, 0, 0], 0, s => {
      s.sheet(Array.from({ length: n + 1 }, (_, i) => (i / n * 2 - 1) * half), [0, 0.55, 0.86, 0.93, 1], (x, v) => [x, -4 + (top(x) + 4) * v, z], (p) => { const e = top(p[0]) - p[1]; return e < 0.16 ? light : mix(mix(base, light, 0.5 * smooth(1.8, 0.1, e) * (0.6 + 0.4 * noise([p[0] * 1.3, p[1] * 1.3, row], 5))), INK, 0.35 * smooth(0.5, 5, e)) }, { flat: [0, 0, -1] })
    })
    curls.forEach((k, i) => { for (const a of [-0.7, 0, 0.7]) { const x = k.x + Math.sin(a) * k.r * 0.96, y = k.y + Math.cos(a) * k.r * 0.96; if (y > top(x) - 0.2) c.add([slide, row * 1.7, 10 + i * 3 + a * 1.4 + row * 5, 0], 1, s => { s.ball(0.09, [x, y - 0.05, z - 0.1], BULB, 3, 5) }) } })
  })
  return c.shape
}

// ----- what hangs in the air -----
/** An opera box each. own.x: its number, for its own bobbing; own.y: 1 for what its lamp lights, 2 for the lamp. */
export function boxes(): Shape {
  const c = new Cut()
  BOXES.forEach(({ at, yaw, size }, i) => {
    const place = { at, yaw, scale: size }, arc = Array.from({ length: 13 }, (_, k) => (k / 12 - 0.5) * Math.PI)
    c.add([i, 0, 0, 0.9], 0, s => { s.within(place, () => {
      s.sheet(arc, [0, 0.25, 0.6, 0.85, 1], (a, v) => { const r = 1.45 + 0.18 * Math.sin(v * Math.PI) - 0.5 * (1 - v) ** 2; return [Math.sin(a) * r, v * 0.95 - 0.1, Math.cos(a) * r * 0.82] }, (p) => mix(GILT, CREAM, 0.5 * noise([p[0] * 5, p[1] * 5, p[2] * 5], 2)), { out: p => [p[0], 0, p[2] + 0.2] })
      s.lathe([[1.0, 0], [0.55, -0.35], [0.12, -0.75], [0, -1]], [0, -0.1, 0.1], OLD, 14); s.tube(arc.map(a => [Math.sin(a) * 1.5, 0.88, Math.cos(a) * 1.23] as Vec3), 0.07, PALE, 6)
      for (const k of [-1, 1]) { s.cylinder(0.1, 0.08, 2.5, [k * 1.42, 1.9, 0], GILT, 8); s.ball(0.15, [k * 1.42, 3.2, 0], PALE, 5, 8) }
      s.sheet(arc, [0, 1], (a, v) => [Math.sin(a) * (1.62 - v * 0.5), 3.1 + v * 0.55 + Math.cos(a) * 0.35, 0.05], GILT, { out: () => [0, 0, 1] })
    }) }, true)
    c.add([i, 1, 0, 0], 0, s => { s.within(place, () => {
      s.sheet(Array.from({ length: 21 }, (_, k) => k / 10 - 1), [0, 0.5, 1], (u, v) => [u * 1.42, v * 3.2, -0.5 + 0.09 * Math.sin(u * 26) * (1.1 - 0.4 * v)], plush(VELVET), { out: () => [0, 0, 1] })
      for (const k of [-1, 1]) s.sheet([0, 0.5, 1], [0, 0.35, 0.7, 1], (u, v) => [k * (1.4 - u * (0.25 + 0.7 * v * v)), 0.85 + v * 2.3, 0.02 - 0.05 * u], plush(WINE), { out: () => [0, 0, 1] })
      s.disc(1.3, [0, 0.02, 0.2], WINE, { segments: 12 }); for (const k of [-0.5, 0.5]) s.box([0.6, 0.75, 0.2], [k, 0.6, 0], plush(VELVET), { round: 0.08 })
    }) }, true)
    c.add([i, 2, 0, 0], 1, s => { s.within(place, () => { s.ball(0.17, [0, 2.55, 0], CREAM, 6, 9) }) })
  })
  return c.shape
}
/** The chandelier, about its own middle. own.x: the world, 0 to 5, that goes round with its arm; -1 what stays; own.y: 1 for the lamp and for a world's own light. */
export function orrery(): Shape {
  const c = new Cut(), looks: Paint[] = [
    hex('#c8a06a'), (p) => mix(hex('#f0d090'), hex('#c8843a'), 0.5 + 0.5 * Math.sin(p[1] * 30)), (p) => mix(hex('#2f7f9a'), hex('#6ab87a'), noise([p[0] * 7, p[1] * 9, p[2] * 7], 4) > 0.52 ? 1 : 0),
    (p) => mix(hex('#c8502e'), hex('#7a2a1e'), noise([p[0] * 9, p[1] * 9, p[2] * 9], 6)), (p) => mix(mix(hex('#e8b888'), hex('#a8583a'), 0.5 + 0.5 * Math.sin(p[1] * 19 + 0.8 * noise([p[0] * 4, p[1] * 4, p[2] * 4]))), CREAM, 0.25), (p) => mix(hex('#e8d0a0'), hex('#b8904a'), 0.5 + 0.5 * Math.sin(p[1] * 16)),
  ]
  c.add([-1, 0, 0, 1], 0, s => {
    s.tube([[0, 26, 0], [0, 0.6, 0]], 0.035, OLD, 5); s.lathe([[0.1, 0.95], [0.3, 0.75], [0.12, 0.55]], [0, 0, 0], GILT, 14); s.lathe([[0.3, -0.62], [0.16, -0.78], [0.05, -1.05], [0, -1.1]], [0, 0, 0], GILT, 12)
    s.torus(5.55, 0.045, [0, 0, 0], GILT, 72, 5); s.within({ pitch: 0.5 }, () => { s.torus(5.4, 0.035, [0, 0, 0], OLD, 64, 5) }); s.within({ roll: 0.42, pitch: -0.2 }, () => { s.torus(5.25, 0.03, [0, 0, 0], GILT, 64, 5) })
  })
  c.add([-1, 1, 0, 0], 1, s => { s.ball(0.5, [0, 0, 0], CREAM, 12, 18) })
  PLANETS.forEach(({ far, size, high }, i) => {
    c.add([i, 0, 0, 0.9], 0, s => { s.tube([[0, -0.62 - i * 0.03, 0], [far * 0.6, -0.62 - i * 0.03, 0], [far, high - size - 0.12, 0], [far, high - size + 0.03, 0]], 0.022, GILT, 5) })
    c.add([i, 1, 0, 0.35], 0.3, s => { s.within({ at: [far, high, 0], roll: 0.35 }, () => { s.ball(size, [0, 0, 0], looks[i]!, 12, 18); if (i === 5) for (const r of [1.5, 1.8]) s.disc(size * r, [0, 0, 0], r > 1.6 ? hex('#c89a5a') : CREAM, { inner: r > 1.6 ? 0.86 : 0.84, segments: 36 }); if (i === 5) for (const r of [1.5, 1.8]) s.disc(size * r, [0, -0.004, 0], r > 1.6 ? hex('#c89a5a') : CREAM, { inner: r > 1.6 ? 0.86 : 0.84, segments: 36, up: [0, -1, 0] }) }) })
  })
  return c.shape
}
/** Stars cut from gilt paper on strings that go up out of sight. own.x: when it glitters; own.y: 1 for the string; own.z: which are left out first. */
export const STARS = 84
export function stars(): Shape {
  const c = new Cut(), any = seeded(1902)
  for (let i = 0; i < STARS; i++) {
    const a = any() * TAU, far = 6.5 + any() * 17, at: Vec3 = [Math.sin(a) * far, 6.4 + any() * 8 + far * 0.12, Math.cos(a) * far * 0.9 - 1], size = 0.16 + 0.26 * any() ** 2, five = i % 3 ? 5 : 8
    c.add([any() * 40, 0, i / STARS, 0.8], 0.4, s => { s.within({ at, yaw: any() * TAU, roll: any() * 0.7 }, () => {
      const point = (k: number, r: number): Vec3 => { const b = k * Math.PI / five; return [Math.sin(b) * r, Math.cos(b) * r, 0] }
      for (const face of [-1, 1]) for (let k = 0; k < five * 2; k++) { const r0 = k % 2 ? 0.42 : 1, r1 = k % 2 ? 1 : 0.42; s.sheet([0, 1], [0, 1], (u, v) => { const [x, y] = u ? v ? point(k + 1, r1 * size) : point(k, r0 * size) : [0, 0]; return [x, y, u ? 0 : face * size * 0.28] }, i % 5 ? GILT : hex('#cfe0ff'), { out: () => [0, 0, face] }) }
    }) })
    c.add([0, 1, i / STARS, 0], 0, s => { s.box([0.008, 14, 0.008], [at[0], at[1] + 7 + size * 0.8, at[2]], OLD) })
  }
  return c.shape
}
/** Cranes folded from one sheet each, all in the middle and nose to the north; the shader flies them. own.x: which one, own.y: how far out on its wing, own.z: which are left out first. */
export const CRANES = 42
export function cranes(): Shape {
  const c = new Cut(), papers = ['#ffe9c4', '#ffb8a0', '#e8c0ff', '#a8d8e8', '#ffd070']
  for (let i = 0; i < CRANES; i++) {
    const paper = hex(papers[i % papers.length]!), dark = times(paper as Vec3, 0.72) as Rgb
    const leaf = (own: number, a: Vec3, b: Vec3, d: Vec3, color: Rgb) => { const s = new Sculpt(); s.sheet([0, 1], [0, 1], (u, v) => u ? v ? d : b : a, color, { out: () => [0, 1, 0] }); const { shape } = c, first = shape.positions.length / 3; shape.positions.push(...s.mesh.positions); shape.normals.push(...s.mesh.normals); for (let k = 0; k < s.mesh.positions.length / 3; k++) { shape.colors.push(...color, 0.28); shape.own.push(i, Math.abs(s.mesh.positions[k * 3]!) * own, i / CRANES, 0.1) } for (const n of s.mesh.indices) shape.indices.push(first + n) }
    for (const k of [-1, 1]) { leaf(1, [0, 0.03, 0.2], [0, 0.03, -0.2], [k * 0.62, 0.08, -0.06], paper); leaf(0, [0, -0.13, 0], [k * 0.05, 0.05, 0.24], [k * 0.05, 0.05, -0.24], dark); leaf(0, [0, 0, 0.18], [k * 0.02, 0.05, 0.12], [0, 0.3, 0.5], dark); leaf(0, [0, 0, -0.18], [k * 0.03, 0.05, -0.1], [0, 0.26, -0.56], dark) }
    leaf(0, [0, 0.3, 0.5], [0, 0.26, 0.47], [0, 0.2, 0.64], paper)
  }
  return c.shape
}
/** A ship of folded paper, with a lamp at each end. own.x: 1 for the lamps. Her bow is to the east. */
export function ship(): Shape {
  const c = new Cut(), paper: Paint = p => mix(CREAM, hex('#e8a880'), 0.3 + 0.25 * Math.sin(p[1] * 9 + p[0] * 2))
  c.add([0, 0, 0, 0.1], 0.18, s => {
    for (const face of [-1, 1]) { s.sheet([-1, 0, 1], [0, 1], (u, v) => [u * (1.5 + v * 1.1), v * (0.8 + 0.3 * u * u), face * (1 - u * u) * 0.5 * v + face * 0.02], paper, { out: () => [0, 0, face] }); for (const [x, w, h] of [[0.15, 1.15, 2.7], [-1.1, 0.8, 1.9], [1.35, 0.7, 1.6]] as const) s.sheet([0, 0.33, 0.66, 1], [0, 0.5, 1], (u, v) => [x + (v - 0.4) * w * (1 - u * 0.45), 0.95 + u * h, face * (0.05 + 0.25 * Math.sin(v * Math.PI) * (1 - u * 0.4))], paper, { out: () => [0, 0, face] }) }
    for (const [x, h] of [[0.12, 3.9], [-1.15, 3], [1.3, 2.7]] as const) { s.box([0.05, h, 0.05], [x, h / 2 + 0.3, 0], OLD); s.box([0.5, 0.18, 0.02], [x - 0.27, h + 0.22, 0], hex('#c8202e')) }
  }, true)
  c.add([1, 0, 0, 0], 1, s => { for (const x of [-2.35, 2.5]) s.ball(0.13, [x, 1.32, 0], BULB, 5, 7) })
  return c.shape
}
/** The projector on its cloud, its lens toward the stage. own.x: -1 with the house, -4 the lens. */
export function projector(): Shape {
  const c = new Cut(), [x, y, z] = PROJECTOR
  c.add(POLISHED, 0, s => { s.box([0.5, 0.62, 0.9], [x, y, z - 0.35], hex('#2a2438'), { round: 0.08 }); for (const [a, b] of [[0.62, -0.55], [0.7, 0.18]] as const) s.within({ at: [x, y + a, z - 0.35 + b], roll: Math.PI / 2 }, () => { s.cylinder(0.38, 0.38, 0.1, [0, 0, 0], hex('#3a3048'), 20) }) })
  c.add(GILDED, 0, s => { s.within({ at: [x, y, z + 0.2], pitch: Math.PI / 2 }, () => { s.cylinder(0.17, 0.2, 0.34, [0, 0, 0], GILT, 16) }); for (const [a, b] of [[0.62, -0.55], [0.7, 0.18]] as const) for (const k of [-0.055, 0.055]) s.within({ at: [x + k, y + a, z - 0.35 + b], roll: Math.PI / 2 }, () => { s.torus(0.37, 0.018, [0, 0, 0], GILT, 24, 5) }); s.within({ at: [x, y - 0.7, z - 0.35] }, () => { s.lathe([[0.5, -0.25], [0.12, 0.1], [0.12, 0.4]], [0, 0, 0], OLD, 10) }) })
  c.add([-4, 0, 0, 0], 1, s => { s.within({ at: [x, y, z + 0.375], pitch: Math.PI / 2 }, () => { s.disc(0.15, [0, 0, 0], CREAM, { segments: 16 }) }) })
  return c.shape
}
/** Hoops of light, all of radius 1 about the middle and facing north. own.x: which one. */
export function hoops(): Shape {
  const c = new Cut()
  for (let i = 0; i < HOOPS; i++) c.add([i, 0, 0, 0], 1, s => { s.within({ pitch: Math.PI / 2 }, () => { s.torus(1, 0.034, [0, 0, 0], [1, 1, 1], 48, 2) }) })
  return c.shape
}

// ----- the clouds -----
/** The sea of them: rings that lie closer the nearer they are. */
export function cloudSea(): Shape {
  const s: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }, rings = 34, sides = 84
  for (let r = 0; r <= rings; r++) for (let k = 0; k <= sides; k++) {
    const far = 5 + 295 * (r / rings) ** 2.1, a = k / sides * TAU
    s.positions.push(Math.sin(a) * far, 0, Math.cos(a) * far)
    if (r && k) { const w = sides + 1, i = r * w + k; s.indices.push(i - w - 1, i, i - 1, i - w - 1, i - w, i) }
  }
  return s
}
/** Heaps that drift by, near and far. own.xyz: the middle of a heap; own.w: a phase. */
export const HEAPS = 34
export function heaps(): Shape {
  const c = new Cut(), any = seeded(77)
  // Under the theatre and the projector first; then all round, but never before a seat by the rail.
  const spots: [number, number, number, number][] = [[-7, -4.4, -6, 3.4], [7.5, -4.6, -4, 3.6], [-6.5, -4.2, 6, 3.6], [6.5, -4.4, 7, 3.2], [0, -4.8, -9, 3.4], [0, -5, 12, 4.4], [PROJECTOR[0], PROJECTOR[1] - 1.55, PROJECTOR[2] - 0.4, 0.95]]
  while (spots.length < HEAPS) { const a = any() * TAU, far = 30 + any() ** 1.4 * 100, x = Math.sin(a) * far, z = Math.cos(a) * far; if (Math.abs(x) < 24 && z > 0 && z < 60) continue; spots.push([x, -8.4 + any() * 1.6, z, 3 + any() * 4 + far * 0.05]) }
  spots.forEach(([x, y, z, size], i) => {
    const near = i < 7, s = new Sculpt(), puffs = near ? 6 : 7
    for (let k = 0; k < puffs; k++) { const a = k / puffs * TAU + any(), d = k ? 0.75 : 0, r = size * (k ? 0.42 + 0.24 * any() : 0.7); s.ball([r * 1.15, r * 0.85, r], [x + Math.sin(a) * d * size * 1.25, y + (k ? -0.1 : 0.16) * size + any() * 0.12 * size, z + Math.cos(a) * d * size], [1, 1, 1], near ? 9 : 6, near ? 14 : 11, { from: -0.7, bump: q => 0.1 * noise([q[0] * 3 + i, q[1] * 3 + k, q[2] * 3], 9) }) }
    const { shape } = c, first = shape.positions.length / 3
    for (const v of s.mesh.positions) shape.positions.push(v); for (const v of s.mesh.normals) shape.normals.push(v); for (const n of s.mesh.indices) shape.indices.push(first + n)
    for (let k = 0; k < s.mesh.positions.length / 3; k++) { shape.colors.push(1, 1, 1, 0); shape.own.push(x, y, z, lose(i * 3) * 10) }
  })
  return c.shape
}
/** The collisions of the house, boxes and posts: [x, y, z, wide, high, deep, yaw]. */
export function walls(): readonly (readonly [number, number, number, number, number, number, number])[] {
  const out: [number, number, number, number, number, number, number][] = [], door = Math.asin((DOORS.half + 0.35) / DECK.walk), pieces = 26
  for (let i = 0; i < pieces; i++) { const a = door + (TAU - 2 * door) * (i + 0.5) / pieces, long = 2 * (DECK.walk + 0.25) * Math.tan((Math.PI - door) / pieces) + 0.08; out.push([-Math.sin(a) * (DECK.walk + 0.4), 0.9, -Math.cos(a) * (DECK.walk + 0.4), long, 1.8, 0.3, Math.atan2(-Math.sin(a), -Math.cos(a))]) }
  out.push([0, 0.8, STAGE.front + 0.35, 17, 1.6, 0.6, 0], [HIFI.at[0], 0.8, HIFI.at[2], HIFI.width, 1.6, HIFI.deep, HIFI.yaw], [2.25, 0.4, -4.3, 0.6, 0.8, 0.6, 0], [-4.9, 0.8, -4.3, 0.25, 1.6, 0.25, 0])
  for (const { at: [x, , z] } of HORNS) out.push([x, 0.9, z, 1, 1.8, 1, 0])
  return out
}
export const seatPlace = (id: SeatId) => { const s = SEATS.find(s => s.id === id)!; return { at: s.at, yaw: id === 'cushions' ? 0 : facingOf(s) } }

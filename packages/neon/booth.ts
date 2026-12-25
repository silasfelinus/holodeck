// What stands in Neon Neko Underground (Conductor resonance-worlds t-018, t-022): the sisters'
// booth with its wall of lights, speakers, podiums, the visitor's decks and the lucky cat. The
// booth's measures are choreography's, the same in every world, because arms are.
// A point's colour has its own light as its fourth number. `own` is the note that lights it (-1
// for none), and what else it does: 1 is a light that is always on, 2 to 3 a step of a column that
// climbs with its note, 4 a thread of the curtains, 5 the lucky cat's paw.
import { Maker, faced } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { DECKS as PLATES, DESK, FLOOR, MIXER, STAGE } from '../choreography/booth.ts'
import type { ControlPart } from '../choreography/booth.ts'
import type { Vec3 } from './blob.ts'
import { DECKS, LUCKY, PODIUMS, SPEAKERS, WALL } from './plan.ts'

type Paint = readonly [number, number, number, number]
const TAU = Math.PI * 2, BOTH = [-1, 1] as const, none = [-1, 0] as const, lit = [-1, 1] as const
const INK: Vec3 = [0.1, 0.075, 0.19], PLUM: Vec3 = [0.27, 0.12, 0.36], STEEL: Vec3 = [0.3, 0.3, 0.46], PINK: Vec3 = [1, 0.4, 0.74], CYAN: Vec3 = [0.36, 0.92, 0.98], GOLD: Vec3 = [1, 0.78, 0.36], WHITE: Vec3 = [0.95, 0.92, 1], VIOLET: Vec3 = [0.62, 0.42, 1]
const paint = (c: Vec3, glow = 0, k = 1): Paint => [c[0] * k, c[1] * k, c[2] * k, glow]
const TOP = STAGE.high + DESK.top
/** A line of light along an edge. */
const strip = (m: Maker, a: Vec3, b: Vec3, tone: Vec3, thick = 0.018, own: readonly [number, number] = lit) => m.tube([a, b], () => thick, 4, () => paint(tone, 1), () => own, false)

/** The booth, in booth space: everything about it that stands still. */
export function boothStill(): Shape {
  const m = new Maker(), { half, back, front, high, ramp } = STAGE, deep = front - back, mid = (front + back) / 2
  m.at().block([half * 2, high, deep], [0, high / 2, mid], n => paint(INK, 0, n[1] > 0 ? 1.5 : 1))
  for (const s of BOTH) {
    const a = s * half, b = s * (half + ramp), long = Math.hypot(high, ramp), up: Vec3 = [s * high / long, ramp / long, 0]
    m.at().face(...([[a, high, back], [a, high, front], [b, 0.005, front], [b, 0.005, back]] as Vec3[]).map(p => m.point(p, up, paint(PLUM, 0, 0.8), none)))
    for (const z of [back, front]) { const n: Vec3 = [0, 0, z > 0 ? 1 : -1]; m.face(...([[a, 0, z], [a, high, z], [b, 0.005, z]] as Vec3[]).map(p => m.point(p, n, paint(INK), none))); strip(m, [a, high + 0.006, z], [b, 0.012, z], s < 0 ? CYAN : PINK) }
    for (let i = 1; i < 5; i++) { const t = i / 5, x = a + (b - a) * t; strip(m, [x, high * (1 - t) + 0.008, back + 0.1], [x, high * (1 - t) + 0.008, front - 0.1], VIOLET, 0.009) }
  }
  // Along the front of the stage a key for each note.
  for (let note = 0; note < 12; note++) { const wide = half * 2 / 12, x = half - (note + 0.5) * wide; m.at().block([wide * 0.82, high * 0.62, 0.03], [x, high * 0.48, front + 0.012], () => paint(WHITE, 0.9), [note, 0]) }
  // The desk leans forward like the front of a car: dark, with a cat's face of light on it.
  const edge = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * 2 - 1; return [t * DESK.half, DESK.far + 0.12 * (1 - t ** 4)] as const }), foot = edge.map(([x, z]) => [x * 0.86, z - 0.17] as const)
  for (let i = 0; i < 8; i++) { const [x0, z0] = edge[i]!, [x1, z1] = edge[i + 1]!, [u0, w0] = foot[i]!, [u1, w1] = foot[i + 1]!, n: Vec3 = [-(z1 - z0), -0.18, x1 - x0]; m.at().face(...([[u0, high, w0], [u1, high, w1], [x1, TOP - 0.03, z1], [x0, TOP - 0.03, z0]] as Vec3[]).map(p => m.point(p, n, paint(INK, 0, p[1] > 1 ? 1.7 : 1.1), none))) }
  for (const s of BOTH) m.face(...([[s * DESK.half * 0.86, high, 0.45], [s * DESK.half * 0.86, high, DESK.near + 0.1], [s * DESK.half, TOP - 0.03, DESK.near], [s * DESK.half, TOP - 0.03, DESK.far]] as Vec3[]).map(p => m.point(p, [s, 0, 0], paint(PLUM, 0, 0.7), none)))
  const faceAt = (x: number, y: number): Vec3 => { const t = (y - high) / (TOP - high), k = Math.min(1, Math.abs(x) / DESK.half); return [x, y, DESK.far + 0.12 * (1 - k ** 4) - 0.17 * (1 - t) + 0.022] }
  const draw = (points: readonly (readonly [number, number])[], tone: Vec3, thick = 0.013) => m.at().tube(points.map(([x, y]) => faceAt(x, y)), () => thick, 4, () => paint(tone, 1), () => lit, false)
  const c = high + 0.44
  draw([[-0.36, c + 0.05], [-0.39, c + 0.4], [-0.19, c + 0.25], [0, c + 0.27], [0.19, c + 0.25], [0.39, c + 0.4], [0.36, c + 0.05], [0.27, c - 0.18], [0.1, c - 0.29], [-0.1, c - 0.29], [-0.27, c - 0.18], [-0.36, c + 0.05]], PINK, 0.016)
  for (const s of BOTH) { draw([[s * 0.23, c + 0.03], [s * 0.15, c + 0.1], [s * 0.07, c + 0.02]], CYAN, 0.015); draw([[0, c - 0.09], [s * 0.05, c - 0.14], [s * 0.11, c - 0.1]], CYAN, 0.011); for (const u of [-1, 1]) draw([[s * 0.42, c - 0.05 + u * 0.03], [s * 0.62, c - 0.05 + u * 0.075]], PINK, 0.009) }
  // Its top: dark, with a well for each platter and a groove for each fader.
  const outline: [number, number][] = [[DESK.half, DESK.near], [-DESK.half, DESK.near], ...edge.map(([x, z]) => [x, z] as [number, number])]
  for (const [y, up] of [[TOP, 1], [TOP - 0.03, -1]] as const) { const middle = m.at().point([0, y, 0.42], [0, up, 0], paint(INK), none), ids = outline.map(([x, z]) => m.point([x, y, z], [0, up, 0], paint(INK), none)); ids.forEach((id, i) => m.face(middle, id, ids[(i + 1) % ids.length]!)) }
  for (let i = 0; i < 8; i++) { const [x0, z0] = edge[i]!, [x1, z1] = edge[i + 1]!; strip(m, [x0, TOP - 0.014, z0 + 0.004], [x1, TOP - 0.014, z1 + 0.004], CYAN, 0.013) }
  for (const s of BOTH) {
    m.at([s * PLATES.x, TOP, PLATES.z]).lathe([[PLATES.radius + 0.03, 0.001], [PLATES.radius + 0.024, 0.009], [PLATES.radius + 0.01, 0.002]], 30, () => paint(s < 0 ? CYAN : PINK, 0.95), () => lit)
    m.at([s * MIXER.channel.x, TOP + 0.002, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.012, 0.004, MIXER.channel.to - MIXER.channel.from + 0.05], [0, 0, 0], () => paint(VIOLET, 0.9), lit)
  }
  m.at([0, TOP + 0.002, MIXER.cross.z]).block([MIXER.cross.reach * 2 + 0.05, 0.004, 0.012], [0, 0, 0], () => paint(VIOLET, 0.9), lit)
  for (let note = 0; note < 12; note++) m.at().block([0.036, 0.008, 0.02], [(note - 5.5) * -0.05, TOP + 0.005, 0.58], () => paint(WHITE, 1), [note, 0])
  // Their dance floor: a paw as wide as it, with the notes round it.
  const [fx, fz] = FLOOR.at, y = 0.05
  for (let note = 0; note < 12; note++) { const a0 = note / 12 * TAU + 0.04, a1 = (note + 1) / 12 * TAU - 0.04, ids = [0, 1, 2, 3, 4].map(i => { const a = a0 + (a1 - a0) * i / 4; return [FLOOR.radius - 0.13, FLOOR.radius].map(r => m.at().point([fx + Math.sin(a) * r, y, fz - Math.cos(a) * r], [0, 1, 0], paint(WHITE, 0.95), [note, 0])) }); for (let i = 0; i < 4; i++) m.face(ids[i]![0]!, ids[i]![1]!, ids[i + 1]![1]!, ids[i + 1]![0]!) }
  const pad = (x: number, z: number, rx: number, rz: number, tone: Vec3) => { const middle = m.at().point([fx + x, y, fz + z], [0, 1, 0], paint(tone, 0.55), lit), ring = Array.from({ length: 18 }, (_, i) => m.point([fx + x + Math.sin(i / 18 * TAU) * rx, y, fz + z + Math.cos(i / 18 * TAU) * rz], [0, 1, 0], paint(tone, 0.8), lit)); ring.forEach((id, i) => m.face(middle, id, ring[(i + 1) % 18]!)) }
  pad(0, -0.42, 0.74, 0.56, PINK); for (const [x, z] of [[-0.98, 0.35], [-0.36, 0.86], [0.36, 0.86], [0.98, 0.35]] as const) pad(x, z, 0.25, 0.33, PINK)
  return faced(m.s)
}

/** What hands move on the desk, as one mesh, each thing at rest. */
export function boothControls(): { shape: Shape; parts: ControlPart[] } {
  const m = new Maker(), parts: ControlPart[] = [], count = () => m.s.positions.length / 3
  const part = (does: ControlPart['does'], side: 0 | 1, make: () => void) => { const from = count(); make(); parts.push({ does, side, from, to: count() }) }
  for (const side of [0, 1] as const) {
    const s = side ? 1 : -1, r = PLATES.radius, tone = side ? PINK : CYAN
    part('platter', side, () => {
      m.at([s * PLATES.x, TOP + 0.004, PLATES.z]).lathe([[r, 0], [r, 0.014], [r * 0.95, 0.02], [r * 0.72, 0.018], [r * 0.69, 0.02], [r * 0.38, 0.018], [r * 0.36, 0.022], [0.004, 0.022]], 30, k => k < 3 ? paint(STEEL, 0.1) : k === 4 ? paint(tone, 0.7) : k > 5 ? paint(tone, 0.75) : paint(INK, 0.05, 1.4), () => none)
      // Ears on the label, or nobody would see it turn.
      for (const e of BOTH) m.face(...([[e * r * 0.1, 0.0235, r * 0.3], [e * r * 0.33, 0.0235, r * 0.2], [e * r * 0.3, 0.0235, r * 0.6]] as Vec3[]).map(p => m.point(p, [0, 1, 0], paint(WHITE, 1), lit)))
      m.ball([0, 0.026, 0], [0.011, 0.011, 0.011], 6, 4, () => paint(WHITE, 1), () => lit)
    })
    part('channel', side, () => { m.at([s * MIXER.channel.x, TOP + 0.004, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.042, 0.022, 0.022], [0, 0.012, 0], n => paint(tone, n[1] > 0 ? 1 : 0.4), lit) })
    part('knob', side, () => { m.at([s * MIXER.knob.x, TOP, MIXER.knob.z]).lathe([[0.026, 0], [0.024, 0.03], [0.004, 0.034]], 10, () => paint(STEEL, 0.1), () => none); m.block([0.006, 0.004, 0.02], [0, 0.034, 0.012], () => paint(WHITE, 1), lit) })
  }
  part('cross', 0, () => { m.at([0, TOP + 0.004, MIXER.cross.z]).block([0.024, 0.022, 0.038], [0, 0.012, 0], n => paint(GOLD, n[1] > 0 ? 1 : 0.4), lit) })
  return { shape: faced(m.s), parts }
}

/** Everything else that stands on the roof, in the club's own metres. */
export function furniture(): Shape {
  const m = new Maker(), { z, half, high, curtain } = WALL
  // The wall: a column for each note in the middle, twelve steps high, and curtains of light where the sisters come through.
  const frame = (from: number, to: number) => m.at().block([to - from, high, 0.24], [(from + to) / 2, high / 2, z + 0.13], n => paint(INK, 0, n[1] > 0 ? 1.8 : 1.15))
  frame(-curtain[0], curtain[0]); for (const s of BOTH) { frame(Math.min(s * curtain[1], s * half), Math.max(s * curtain[1], s * half)); m.at().block([curtain[1] - curtain[0], 0.34, 0.24], [s * (curtain[0] + curtain[1]) / 2, high - 0.17, z + 0.13], () => paint(INK, 0, 1.3)) }
  const wide = (curtain[0] * 2 - 0.3) / 12
  for (let note = 0; note < 12; note++) for (let step = 0; step < 12; step++) m.at().block([wide * 0.86, 0.15, 0.02], [(note - 5.5) * wide, 0.34 + step * 0.225, z - 0.004], () => paint(WHITE, 0.9), [note, 2 + step / 12])
  for (const s of BOTH) {
    for (let i = 0; i < 17; i++) { const x = s * (curtain[0] + 0.03 + i * (curtain[1] - curtain[0] - 0.06) / 16); m.at().block([0.05, high - 0.36, 0.012], [x, (high - 0.36) / 2 + 0.01, z + 0.12], () => paint(i % 2 ? PINK : VIOLET, 0.8), [i, 4]) }
    for (const x of [curtain[0], curtain[1]]) strip(m, [s * x, 0.02, z - 0.01], [s * x, high - 0.34, z - 0.01], CYAN, 0.024)
    // Claw marks of light on either side.
    for (let i = 0; i < 4; i++) m.at().tube([[s * (4.25 + i * 0.32), 2.72 - i * 0.06, z - 0.012], [s * (4.2 + i * 0.32 - 0.07), 1.7, z - 0.012], [s * (4.02 + i * 0.32), 0.62 + i * 0.05, z - 0.012]], t => 0.034 * Math.sin(Math.PI * (0.08 + 0.86 * t)) + 0.004, 4, () => paint(s < 0 ? CYAN : PINK, 1), () => lit)
  }
  strip(m, [-half, high + 0.01, z], [half, high + 0.01, z], PINK, 0.03)
  for (const at of SPEAKERS) {
    m.at(at, -Math.sign(at[0]) * 2.75 + (at[0] > 0 ? Math.PI * 2 : 0)); m.block([1.5, 3.5, 1.4], [0, 1.75, 0], n => paint(INK, 0, n[1] > 0 ? 1.8 : 1.2))
    for (const [y, r, note] of [[0.72, 0.52, 0], [1.88, 0.46, 4], [2.85, 0.3, 7]] as const) {
      const ring = (radius: number, thick: number, tone: Vec3, glow: number, own: readonly [number, number], out = 0) => m.tube(Array.from({ length: 25 }, (_, i): Vec3 => [Math.sin(i / 24 * TAU) * radius, y + Math.cos(i / 24 * TAU) * radius, 0.72 + out]), () => thick, 5, () => paint(tone, glow), () => own, false)
      ring(r, 0.035, WHITE, 0.95, [note, 0]); ring(r * 0.62, 0.05, PLUM, 0.1, none, -0.01); m.ball([0, y, 0.7], [r * 0.34, r * 0.34, 0.09], 12, 6, () => paint(STEEL, 0.05, 1.2), () => none)
    }
    // Every speaker here has ears.
    for (const e of BOTH) { m.face(...([[e * 0.72, 3.5, 0.2], [e * 0.18, 3.5, 0.2], [e * 0.6, 4.05, 0.2]] as Vec3[]).map(p => m.point(p, [0, 0, 1], paint(PINK, 0.9), lit))); m.face(...([[e * 0.72, 3.5, 0.19], [e * 0.18, 3.5, 0.19], [e * 0.6, 4.05, 0.19]] as Vec3[]).map(p => m.point(p, [0, 0, -1], paint(PLUM, 0.2), none))) }
  }
  // Lines of light for a roof, open toward the city; they rise with the tune.
  m.at(); for (const s of BOTH) strip(m, [s * 7.6, 5.4, -9.4], [s * 7.6, 5.4, 3], CYAN, 0.045, [-1, 6])
  for (let i = 0; i < 8; i++) strip(m, [-7.6, 5.55, -9 + i * 1.7], [7.6, 5.55, -9 + i * 1.7], VIOLET, 0.026, [-1, 6])
  PODIUMS.forEach(({ at, radius, high: tall }, i) => {
    m.at(at).lathe([[radius, 0], [radius, tall - 0.06], [radius - 0.04, tall], [0.01, tall]], 24, r => paint(INK, 0, r > 1 ? 1.7 : 1.1), () => none).lathe([[radius + 0.012, tall - 0.13], [radius + 0.03, tall - 0.1], [radius + 0.012, tall - 0.07]], 24, () => paint(WHITE, 0.95), () => [i * 3, 0]).lathe([[radius * 0.72, tall + 0.004], [radius * 0.66, tall + 0.012], [radius * 0.62, tall + 0.004]], 24, () => paint(i % 2 ? PINK : CYAN, 0.9), () => lit)
  })
  // The visitor's own decks: a wedge with its light round the edge. Its buttons and its cover are the player's.
  m.at(DECKS.at, DECKS.yaw).block([3.3, 1.02, 1], [0, 0.51, 0.02], n => paint(INK, 0, n[1] > 0 ? 1.9 : 1.2)).block([3.4, 0.05, 1.16], [0, 1.05, 0], n => paint(PLUM, 0, n[1] > 0 ? 0.75 : 0.5))
  for (const [a, b] of [[[-1.7, 1.05, -0.585], [1.7, 1.05, -0.585]], [[-1.7, 1.05, 0.585], [1.7, 1.05, 0.585]], [[-1.7, 1.05, -0.585], [-1.7, 1.05, 0.585]], [[1.7, 1.05, -0.585], [1.7, 1.05, 0.585]]] as [Vec3, Vec3][]) strip(m, a, b, PINK, 0.022)
  for (let note = 0; note < 12; note++) m.block([0.2, 0.42, 0.02], [(note - 5.5) * 0.255, 0.6, -0.492], () => paint(WHITE, 0.85), [note, 0])
  m.lathe([[0.36, 1.076], [0.35, 1.088], [0.33, 1.078]], 30, () => paint(CYAN, 0.9), () => lit)
  return faced(m.s)
}
/** The visitor's three buttons. */
export function deckButtons(at: readonly Vec3[]): Shape {
  const m = new Maker()
  at.forEach((p, i) => m.at(DECKS.at, DECKS.yaw).block([0.19, 0.05, 0.19], p, n => paint([CYAN, WHITE, PINK][i]!, n[1] > 0 ? 0.85 : 0.25), lit))
  return faced(m.s)
}

/** The lucky cat on its plinth, looking along +z; its left paw is up, and beckons. */
export const PAW_AT: Vec3 = [-0.2, 0.49, 0.03]
export function luckyCat(): Shape {
  const m = new Maker(), low = LUCKY.high, at = (y = 0): Vec3 => [0, low + y, 0]
  m.at().lathe([[0.36, 0], [0.36, low - 0.05], [0.33, low]], 6, r => paint(PLUM, 0, r ? 0.9 : 0.5), () => none).lathe([[0.01, low], [0.33, low]], 6, () => paint(INK, 0, 1.6), () => none).lathe([[0.372, low - 0.16], [0.388, low - 0.13], [0.372, low - 0.1]], 6, () => paint(GOLD, 1), () => lit)
  m.at(at()).ball([0, 0.27, 0], [0.245, 0.29, 0.21], 18, 12, () => paint(WHITE, 0.16), () => none).ball([0, 0.62, 0.02], [0.205, 0.175, 0.18], 18, 12, () => paint(WHITE, 0.18), () => none)
  for (const e of BOTH) {
    m.tube([[e * 0.115, 0.74, 0.01], [e * 0.15, 0.86, 0]], t => 0.066 * (1 - 0.92 * t), 7, () => paint(WHITE, 0.16), () => none).ball([e * 0.126, 0.775, 0.045], [0.026, 0.04, 0.022], 7, 5, () => paint(PINK, 0.6), () => none)
    m.tube(Array.from({ length: 7 }, (_, i): Vec3 => { const t = i / 6 * 2 - 1; return [e * 0.082 + t * 0.042, 0.645 + 0.024 * (1 - t * t), 0.183 + 0.008 * (1 - Math.abs(t)) - (e * t > 0 ? 0.008 : 0)] }), () => 0.0085, 4, () => paint(INK), () => none)
    m.ball([e * 0.12, 0.05, 0.16], [0.085, 0.06, 0.1], 9, 6, () => paint(WHITE, 0.16), () => none)
    for (const u of [0, 1]) m.tube([[e * 0.12, 0.6 - u * 0.03, 0.165], [e * 0.235, 0.605 - u * 0.055, 0.12]], () => 0.004, 3, () => paint(INK), () => none, false)
  }
  m.ball([0, 0.605, 0.2], [0.02, 0.014, 0.012], 7, 5, () => paint(PINK, 0.7), () => none)
  // A red collar with a bell, and the coin it holds.
  m.lathe([[0.165, 0.44], [0.19, 0.462], [0.17, 0.487]], 22, () => paint([0.9, 0.16, 0.3], 0.35), () => none).ball([0, 0.435, 0.19], [0.036, 0.036, 0.032], 9, 7, () => paint(GOLD, 0.6), () => none)
  m.ball([0.05, 0.24, 0.205], [0.1, 0.145, 0.026], 14, 9, u => paint(GOLD, 0.5 + 0.2 * u), () => none); for (let i = 0; i < 3; i++) m.block([0.055, 0.012, 0.01], [0.05, 0.19 + i * 0.045, 0.232], () => paint([0.5, 0.26, 0.05], 0.1))
  m.ball([0.2, 0.3, 0.12], [0.065, 0.11, 0.075], 9, 7, () => paint(WHITE, 0.16), () => none)
  const paw = (): readonly [number, number] => [-1, 5]
  m.tube([[PAW_AT[0], PAW_AT[1] - 0.05, PAW_AT[2]], [-0.235, 0.66, 0.06], [-0.24, 0.8, 0.08]], t => 0.062 + 0.008 * t, 9, () => paint(WHITE, 0.18), paw).ball([-0.24, 0.84, 0.09], [0.076, 0.07, 0.072], 11, 8, () => paint(WHITE, 0.2), paw).ball([-0.24, 0.835, 0.15], [0.03, 0.026, 0.016], 7, 5, () => paint(PINK, 0.7), paw)
  return faced(m.s)
}

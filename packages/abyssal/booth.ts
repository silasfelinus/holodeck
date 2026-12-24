// The booth as the sanctuary dresses it (Conductor resonance-worlds t-014): a scallop as
// tall as the desk, an arch of coral over it with a pearl for each note, and a flower with
// twelve petals to dance on. Where everything is comes from the booth itself; what is lit
// is lit by the pillars' own notes, with the pillars' own paint.
import { DECKS, DESK, FLOOR, MIXER, STAGE } from '../choreography/booth.ts'
import type { ControlPart } from '../choreography/booth.ts'
import { Maker, faced, scallop } from './shapes.ts'
import type { Shape } from './shapes.ts'
import type { Vec3 } from './plan.ts'

type Paint = readonly [number, number, number, number]
const TAU = Math.PI * 2, none = [-1, 1] as const
const STONE: Vec3 = [0.5, 0.62, 0.66], NACRE: Vec3 = [0.92, 0.95, 0.98], CORAL: Vec3 = [0.92, 0.46, 0.56], DEEP: Vec3 = [0.12, 0.16, 0.3], AMBER: Vec3 = [1, 0.76, 0.42], TEAL: Vec3 = [0.36, 0.92, 0.88], SHELL: Vec3 = [0.86, 0.6, 0.72]
const paint = (c: Vec3, glow = 0, k = 1): Paint => [c[0] * k, c[1] * k, c[2] * k, glow]
const TOP = STAGE.high + DESK.top

/** Everything that stands still, in booth space. */
export function boothStill(): Shape {
  const m = new Maker(), { half, back, front, high, ramp } = STAGE, deep = front - back, mid = (front + back) / 2
  // The stage, and a ramp up to it from either side.
  m.at().block([half * 2, high, deep], [0, high / 2, mid], n => paint(STONE, 0, n[1] > 0 ? 1.02 : 0.8))
  for (const s of [-1, 1]) {
    const a = s * half, b = s * (half + ramp), long = Math.hypot(high, ramp), up: Vec3 = [s * high / long, ramp / long, 0], top = ([[a, high, back], [a, high, front], [b, 0.005, front], [b, 0.005, back]] as Vec3[]).map(p => m.point(p, up, paint(STONE, 0, 0.94), none))
    m.face(...top)
    for (const z of [back, front]) { const n: Vec3 = [0, 0, z > 0 ? 1 : -1]; m.face(...([[a, 0, z], [a, high, z], [b, 0.005, z]] as Vec3[]).map(p => m.point(p, n, paint(STONE, 0, 0.7), none))) }
    // Slats across it, so that nobody slips.
    for (let i = 1; i < 5; i++) { const t = i / 5, x = a + (b - a) * t; m.at([x, high * (1 - t) + 0.008, mid], 0, Math.atan2(high, ramp) * s).block([0.05, 0.02, deep - 0.16], [0, 0, 0], () => paint(NACRE, 0.45, 0.8)) }
    m.at()
  }
  // Twelve flutes along the front, one for each note.
  for (let note = 0; note < 12; note++) {
    const wide = half * 2 / 12, x = half - (note + 0.5) * wide
    m.at([x, 0, front]).lathe([[wide * 0.5, 0], [wide * 0.5, high - 0.03], [wide * 0.36, high]], 6, () => paint(STONE, 0, 0.92), () => none, { from: -Math.PI / 2, to: Math.PI / 2 })
    m.lathe([[wide * 0.52, 0.09], [wide * 0.55, 0.12], [wide * 0.55, 0.17], [wide * 0.52, 0.2]], 6, () => paint(NACRE, 1), () => [note, 1], { from: -Math.PI / 2, to: Math.PI / 2 })
  }
  // The great shell stands on its hinge and carries the desk.
  const front_ = m.s.positions.length / 3
  m.at(); scallop(m, 0.9, -1, SHELL, [0.9, 0.74, 0.82], 0.75, none)
  for (let v = front_; v < m.s.positions.length / 3; v++) for (const [list, ox, oy, oz] of [[m.s.positions, 0, high - 0.02, DESK.far - 0.06], [m.s.normals, 0, 0, 0]] as const) { const y = list[v * 3 + 1]!, z = list[v * 3 + 2]!; list[v * 3] = list[v * 3]! + ox; list[v * 3 + 1] = z + oy; list[v * 3 + 2] = -y + oz }
  // Down here red is the first to go, so the shell brings some light of its own.
  for (let v = front_; v < m.s.positions.length / 3; v++) m.s.colors[v * 4 + 3] = Math.max(m.s.colors[v * 4 + 3]!, 0.42)
  for (const s of [-1, 1]) m.at([s * 0.62, high, DESK.near + 0.12]).lathe([[0.1, 0], [0.05, 0.12], [0.04, 0.6], [0.09, DESK.top - 0.05]], 8, () => paint(CORAL, 0, 0.8), () => none, { bump: (t, r) => 1 + 0.12 * Math.sin(t * 3 + r) })
  // The top of the desk: dark, so that what is on it shows.
  const edge = Array.from({ length: 13 }, (_, i) => { const t = i / 12 * 2 - 1; return [t * DESK.half, DESK.far + 0.13 * (1 - t * t)] as const }), outline: [number, number][] = [[DESK.half, DESK.near], [-DESK.half, DESK.near], ...edge.map(([x, z]) => [x, z] as [number, number])]
  m.at()
  for (const [y, up] of [[TOP, 1], [TOP - 0.05, -1]] as const) { const middle = m.point([0, y, 0.42], [0, up, 0], paint(DEEP), none), ids = outline.map(([x, z]) => m.point([x, y, z], [0, up, 0], paint(DEEP), none)); ids.forEach((id, i) => m.face(middle, id, ids[(i + 1) % ids.length]!)) }
  outline.forEach(([x, z], i) => { const [a, b] = outline[(i + 1) % outline.length]!, long = Math.hypot(a - x, b - z) || 1, n: Vec3 = [-(b - z) / long, 0, (a - x) / long], out = n[0] * (x + a) + n[2] * (z + b - 0.84) > 0 ? n : [-n[0], 0, -n[2]] as Vec3; m.face(...([[x, TOP - 0.05, z], [a, TOP - 0.05, b], [a, TOP, b], [x, TOP, z]] as Vec3[]).map(p => m.point(p, out, paint(NACRE, 0.55), none))) })
  // A well for each platter, a groove for each fader, and twelve small pearls along the far side that show her the chord.
  for (const s of [-1, 1]) {
    m.at([s * DECKS.x, TOP, DECKS.z]).lathe([[DECKS.radius + 0.03, 0.001], [DECKS.radius + 0.025, 0.008], [DECKS.radius + 0.01, 0.002]], 28, () => paint(TEAL, 0.7), () => none)
    m.at([s * MIXER.channel.x, TOP + 0.002, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.012, 0.004, MIXER.channel.to - MIXER.channel.from + 0.05], [0, 0, 0], () => paint(TEAL, 0.8))
  }
  m.at([0, TOP + 0.002, MIXER.cross.z]).block([MIXER.cross.reach * 2 + 0.05, 0.004, 0.012], [0, 0, 0], () => paint(TEAL, 0.8))
  for (let note = 0; note < 12; note++) m.at().ball([(note - 5.5) * -0.05, TOP + 0.012, 0.58], [0.014, 0.014, 0.014], 6, 4, () => paint(NACRE, 1), () => [note, 1])
  // Coral grows up over it all, and somebody has hung a pearl on it for every note.
  const arch = (t: number): Vec3 => { const a = Math.PI * t; return [Math.cos(a) * 1.75 + 0.05 * Math.sin(t * 17), 0.1 + Math.sin(a) ** 0.72 * 3.05, -0.62 + 0.07 * Math.sin(t * 11)] }
  m.at().tube(Array.from({ length: 27 }, (_, i) => arch(i / 26)), t => 0.075 - 0.03 * Math.sin(Math.PI * t), 7, () => paint(CORAL, 0.06), () => none, false)
  for (let i = 0; i < 15; i++) { const t = 0.06 + i / 14 * 0.88, p = arch(t), out: Vec3 = [Math.cos(Math.PI * t), 0.75 + 0.3 * Math.sin(i * 2.4), Math.sin(i * 1.9) * 0.6], long = 0.2 + 0.14 * Math.sin(i * 3.7) ** 2; m.tube([p, [p[0] + out[0] * long * 0.6, p[1] + out[1] * long * 0.5, p[2] + out[2] * long * 0.5], [p[0] + out[0] * long, p[1] + out[1] * long * 1.2, p[2] + out[2] * long]], u => 0.034 * (1 - 0.5 * u), 5, u => paint(CORAL, u * 0.9, 0.9 + 0.2 * u), () => none) }
  for (let note = 0; note < 12; note++) { const p = arch(0.16 + note / 11 * 0.68), drop = 0.16 + 0.1 * Math.sin(note * 2.2) ** 2; m.at().tube([[p[0], p[1], p[2]], [p[0], p[1] - drop, p[2]]], () => 0.006, 3, () => paint(NACRE, 0.2), () => none, false).ball([p[0], p[1] - drop - 0.05, p[2]], [0.06, 0.06, 0.06], 9, 6, () => paint(NACRE, 1), () => [note, 1]) }
  // The dance floor: a flower whose petals are the notes, C toward the desk.
  const [fx, fz] = FLOOR.at, y = 0.037
  for (let note = 0; note < 12; note++) {
    const yaw = Math.PI + note / 12 * TAU
    m.at([fx, y, fz], yaw)
    const rows = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [0.42 + t * (FLOOR.radius - 0.5), 0.36 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.88)) ** 0.8] as const }), ids = rows.map(([r, w], i) => [-1, 0, 1].map(e => m.point([e * w, e ? 0 : 0.012, r], [0, 1, 0], paint(NACRE, e ? 0.95 : 0.5, 0.75 + 0.03 * i), [note, 1])))
    for (let i = 0; i < rows.length - 1; i++) for (const e of [0, 1]) m.face(ids[i]![e]!, ids[i]![e + 1]!, ids[i + 1]![e + 1]!, ids[i + 1]![e]!)
  }
  m.at([fx, y, fz]).lathe([[FLOOR.radius + 0.1, 0], [FLOOR.radius + 0.06, 0.02], [FLOOR.radius, 0.004]], 48, () => paint(NACRE, 0.6), () => none).lathe([[0.34, 0], [0.3, 0.018], [0.02, 0.02]], 18, r => paint(AMBER, 0.35 + r * 0.2), () => none)
  return faced(m.s)
}

/** What moves on the desk, as one mesh, each thing at rest. */
export function boothControls(): { shape: Shape; parts: ControlPart[] } {
  const m = new Maker(), parts: ControlPart[] = [], count = () => m.s.positions.length / 3
  const part = (does: ControlPart['does'], side: 0 | 1, make: () => void) => { const from = count(); make(); parts.push({ does, side, from, to: count() }) }
  for (const side of [0, 1] as const) {
    const s = side ? 1 : -1, r = DECKS.radius
    part('platter', side, () => {
      m.at([s * DECKS.x, TOP + 0.004, DECKS.z]).lathe([[r, 0], [r, 0.014], [r * 0.94, 0.02], [r * 0.7, 0.017], [r * 0.66, 0.02], [r * 0.36, 0.017], [r * 0.34, 0.022], [0.004, 0.022]], 28, k => paint(k < 2 ? NACRE : k < 6 ? [0.34, 0.36, 0.6] : AMBER, k === 2 || k === 4 ? 0.5 : k > 5 ? 0.6 : k < 2 ? 0.35 : 0.08), () => none)
      // One line across it, or nobody would see it turn.
      m.block([0.012, 0.004, r * 0.56], [0, 0.023, r * 0.66], () => paint(TEAL, 1)); m.ball([0, 0.026, 0], [0.012, 0.012, 0.012], 6, 4, () => paint(NACRE, 1), () => none)
    })
    part('channel', side, () => { m.at([s * MIXER.channel.x, TOP + 0.004, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.042, 0.022, 0.024], [0, 0.012, 0], n => paint(AMBER, n[1] > 0 ? 0.9 : 0.4)) })
    part('knob', side, () => { m.at([s * MIXER.knob.x, TOP, MIXER.knob.z]).lathe([[0.026, 0], [0.024, 0.03], [0.004, 0.034]], 10, k => paint(SHELL, k * 0.2), () => none, { bump: (t, k) => k < 2 ? 1 + 0.08 * Math.cos(t * 5) : 1 }); m.block([0.006, 0.004, 0.02], [0, 0.034, 0.012], () => paint(NACRE, 1)) })
  }
  part('cross', 0, () => { m.at([0, TOP + 0.004, MIXER.cross.z]).block([0.024, 0.022, 0.04], [0, 0.012, 0], n => paint(CORAL, n[1] > 0 ? 0.8 : 0.3)) })
  return { shape: faced(m.s), parts }
}

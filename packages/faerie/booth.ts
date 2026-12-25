// The booth as the glen dresses it (Conductor resonance-worlds t-017): the stump of a tree that
// must have been the oak's elder, a slab of burr wood carried by its own roots, two boughs grown
// together overhead with a lantern for each note, and a fairy ring to dance in. Where everything
// is comes from the booth itself (packages/choreography/booth.ts); what glows is lit by the
// altar's runes, with the same paint.
import { DECKS, DESK, FLOOR, MIXER, STAGE } from '../choreography/booth.ts'
import type { ControlPart } from '../choreography/booth.ts'
import { Maker, faced } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { LIT } from './shapes.ts'
import type { Vec3 } from './plan.ts'

type Paint = readonly [number, number, number, number]
const TAU = Math.PI * 2, none = [LIT.none, 0] as const, always = [LIT.always, 0] as const
const BARK: Vec3 = [0.42, 0.33, 0.29], MOSS: Vec3 = [0.32, 0.52, 0.25], WOOD: Vec3 = [0.60, 0.42, 0.27], RING: Vec3 = [0.80, 0.61, 0.38], BURR: Vec3 = [0.36, 0.22, 0.15], CREAM: Vec3 = [0.97, 0.90, 0.77], AMBER: Vec3 = [1, 0.75, 0.36], JADE: Vec3 = [0.52, 0.98, 0.72], ROSE: Vec3 = [1, 0.66, 0.78], PLUM: Vec3 = [0.62, 0.38, 0.72]
const paint = (c: Vec3, glow = 0, k = 1): Paint => [c[0] * k, c[1] * k, c[2] * k, glow]
const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [0, 1, 2].map(i => a[i]! + (b[i]! - a[i]!) * t) as Vec3
const TOP = STAGE.high + DESK.top

/** Everything that stands still, in booth space. */
export function boothStill(): Shape {
  const m = new Maker(), { half, back, front, high, ramp } = STAGE, deep = front - back, mid = (front + back) / 2
  // The stump: planed flat, its rings still showing, with bark all round and a ramp of roots at either side.
  m.at().block([half * 2, high, deep], [0, high / 2, mid], n => paint(n[1] > 0 ? WOOD : BARK, 0, n[1] > 0 ? 0.92 : 0.9), [LIT.none, 0])
  for (let i = 0; i < 6; i++) { const r = 0.16 + i * 0.13; m.at([0, high + 0.0015, mid]).lathe([[r + 0.018, 0], [r, 0.0005]], 30, () => paint(RING, 0, 0.8 + 0.05 * i), () => none, { bump: t => (1 + 0.05 * Math.sin(t * 3 + i)) * Math.min(1, deep / 2 / (r * Math.max(0.01, Math.abs(Math.cos(t))) + 0.001)) }) }
  for (const s of [-1, 1]) {
    const a = s * half, b = s * (half + ramp), long = Math.hypot(high, ramp), up: Vec3 = [s * high / long, ramp / long, 0]
    m.at(); m.face(...([[a, high, back], [a, high, front], [b, 0.005, front], [b, 0.005, back]] as Vec3[]).map(p => m.point(p, up, paint(blend(BARK, MOSS, 0.6), 0, 0.95), none)))
    for (const z of [back, front]) { const n: Vec3 = [0, 0, z > 0 ? 1 : -1]; m.face(...([[a, 0, z], [a, high, z], [b, 0.005, z]] as Vec3[]).map(p => m.point(p, n, paint(BARK, 0, 0.8), none))) }
    // Rungs of root across it, so that nobody slips.
    for (let i = 1; i < 5; i++) { const t = i / 5, x = a + (b - a) * t, y = high * (1 - t); m.at().tube([[x, y, back + 0.06], [x + 0.03, y + 0.012, mid], [x, y, front - 0.06]], () => 0.024, 5, () => paint(BARK, 0, 1.15), () => none, false) }
    for (const z of [back - 0.05, front + 0.05]) m.at().tube([[s * (half - 0.3), high * 0.5, z], [s * (half + 0.3), high * 0.42, z + (z > 0 ? 0.06 : -0.06)], [s * (half + 0.9), 0.04, z + (z > 0 ? 0.12 : -0.12)], [s * (half + 1.3), -0.04, z]], t => 0.13 * (1 - 0.75 * t), 7, () => paint(blend(BARK, MOSS, 0.35)), () => none)
  }
  // Bark over the front, and along it a shelf of fungus for each note.
  for (let i = 0; i < 24; i++) { const x = -half + (i + 0.5) * half * 2 / 24; m.at([x, 0, front]).lathe([[0.075, 0], [0.066, high * 0.6], [0.05, high + 0.004]], 6, () => paint(BARK, 0, 0.86 + 0.18 * ((i * 0.618) % 1)), () => none, { from: -Math.PI / 2, to: Math.PI / 2 }) }
  for (let note = 0; note < 12; note++) { const x = half - (note + 0.5) * half * 2 / 12; m.at([x, 0.15 + 0.045 * Math.sin(note * 2.3), front + 0.05]).lathe([[0.085, 0], [0.098, 0.014], [0.05, 0.04], [0.004, 0.046]], 7, r => paint(r < 2 ? CREAM : ROSE, r < 2 ? 1 : 0.1, r < 2 ? 1 : 0.8), r => r < 2 ? [note, 1] : none, { from: -Math.PI / 2, to: Math.PI / 2 }) }
  // The desk: burr wood on three roots that have come up through the stump.
  for (const x of [-0.6, 0.02, 0.62]) m.at().tube([[x * 0.7, high - 0.02, 0.34], [x * 0.92, high + 0.3, 0.36 + 0.05 * Math.sin(x * 5)], [x * 0.86, high + 0.62, 0.42], [x, TOP - 0.05, 0.4]], t => 0.055 + 0.05 * (2 * t - 1) ** 2, 8, t => paint(blend(BARK, MOSS, 0.4 * (1 - t)), 0, 1.05), () => none, false)
  const outline: [number, number][] = [[DESK.half, DESK.near], [-DESK.half, DESK.near], ...Array.from({ length: 13 }, (_, i): [number, number] => { const t = i / 12 * 2 - 1; return [t * DESK.half, DESK.far + 0.10 * (1 - t * t) + 0.012 * Math.sin(i * 2.3)] })]
  m.at()
  for (const [y, up] of [[TOP, 1], [TOP - 0.06, -1]] as const) { const middle = m.point([0, y, 0.42], [0, up, 0], paint(BURR), none), ids = outline.map(([x, z], i) => m.point([x, y, z], [0, up, 0], paint(BURR, 0, 0.92 + 0.16 * ((i * 0.618) % 1)), none)); ids.forEach((id, i) => m.face(middle, id, ids[(i + 1) % ids.length]!)) }
  outline.forEach(([x, z], i) => { const [a, b] = outline[(i + 1) % outline.length]!, long = Math.hypot(a - x, b - z) || 1, n: Vec3 = [-(b - z) / long, 0, (a - x) / long], out = n[0] * (x + a) + n[2] * (z + b - 0.84) > 0 ? n : [-n[0], 0, -n[2]] as Vec3; m.face(...([[x, TOP - 0.06, z], [a, TOP - 0.06, b], [a, TOP, b], [x, TOP, z]] as Vec3[]).map(p => m.point(p, out, paint(RING, 0, 0.9), none))) })
  // A well of light for each platter, a groove for each fader, and twelve seeds along the far side that show the chord.
  for (const s of [-1, 1]) {
    m.at([s * DECKS.x, TOP, DECKS.z]).lathe([[DECKS.radius + 0.03, 0.001], [DECKS.radius + 0.025, 0.008], [DECKS.radius + 0.01, 0.002]], 28, () => paint(JADE, 0.8), () => always)
    m.at([s * MIXER.channel.x, TOP + 0.002, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.012, 0.004, MIXER.channel.to - MIXER.channel.from + 0.05], [0, 0, 0], () => paint(JADE, 0.9), [LIT.always, 0])
  }
  m.at([0, TOP + 0.002, MIXER.cross.z]).block([MIXER.cross.reach * 2 + 0.05, 0.004, 0.012], [0, 0, 0], () => paint(JADE, 0.9), [LIT.always, 0])
  for (let note = 0; note < 12; note++) m.at().ball([(note - 5.5) * -0.05, TOP + 0.012, 0.58], [0.014, 0.016, 0.014], 6, 4, () => paint(CREAM, 1), () => [note, 1])
  // Two boughs from behind either end meet over it, in leaf, and carry a lantern for every note.
  const bow = (t: number): Vec3 => { const a = Math.PI * t; return [Math.cos(a) * 1.85 + 0.05 * Math.sin(t * 19), -0.05 + Math.sin(a) ** 0.66 * 3.15 + 0.04 * Math.sin(t * 13), -0.66 + 0.10 * Math.sin(t * 9)] }
  m.at().tube(Array.from({ length: 25 }, (_, i) => bow(i / 24)), t => 0.115 - 0.065 * Math.sin(Math.PI * t), 7, t => paint(blend(BARK, MOSS, 0.25 + 0.25 * Math.sin(t * 20))), () => none, false)
  m.tube(Array.from({ length: 31 }, (_, i): Vec3 => { const t = i / 30, p = bow(t), w = t * 26; return [p[0] + Math.cos(w) * 0.11, p[1] + Math.sin(w) * 0.09, p[2] + Math.sin(w) * 0.11] }), () => 0.022, 4, () => paint(MOSS, 0, 1.1), () => none, false)
  for (let i = 0; i < 44; i++) { const t = 0.08 + 0.84 * ((i * 0.618) % 1), p = bow(t), a = i * 2.4, up = 0.2 + 0.6 * Math.sin(Math.PI * t), size = 0.085 + 0.05 * ((i * 0.37) % 1), way: Vec3 = [Math.cos(a) * 0.8, up, Math.sin(a) * 0.8], q: Vec3 = [p[0] + way[0] * 0.12, p[1] + way[1] * 0.12, p[2] + way[2] * 0.12], side: Vec3 = [-Math.sin(a), 0, Math.cos(a)], c = blend([0.40, 0.64, 0.34], [0.56, 0.74, 0.36], (i * 0.27) % 1); m.at().face(m.point(p, way, paint(c, 0, 0.7), none), m.point([q[0] + side[0] * size * 0.5, q[1], q[2] + side[2] * size * 0.5], way, paint(c), none), m.point([q[0] + way[0] * size * 1.2, q[1] + way[1] * size * 0.7, q[2] + way[2] * size * 1.2], way, paint(c, 0, 1.12), none), m.point([q[0] - side[0] * size * 0.5, q[1], q[2] - side[2] * size * 0.5], way, paint(c), none)) }
  for (let note = 0; note < 12; note++) { const p = bow(0.17 + note / 11 * 0.66), drop = 0.17 + 0.13 * Math.sin(note * 2.2) ** 2, at: Vec3 = [p[0], p[1] - drop, p[2] + 0.02]; m.at().tube([[p[0], p[1], p[2]], at], () => 0.006, 3, () => paint(MOSS), () => none, false); m.at([at[0], at[1] - 0.09, at[2]]).lathe([[0.012, -0.075], [0.05, -0.055], [0.066, 0.01], [0.045, 0.06], [0.012, 0.085]], 9, r => paint(blend(CREAM, AMBER, r / 6), 0.95), () => [note, 1], { bump: t => 1 + 0.07 * Math.cos(t * 5) }) }
  // The dance floor: a ring of toadstools, twelve of them, and moss inside with a petal of light for each note; C toward the desk.
  const [fx, fz] = FLOOR.at, y = 0.026
  for (let note = 0; note < 12; note++) {
    const yaw = Math.PI + note / 12 * TAU, ox = fx + Math.sin(yaw + TAU / 24) * (FLOOR.radius + 0.2), oz = fz + Math.cos(yaw + TAU / 24) * (FLOOR.radius + 0.2), size = 0.1 + 0.03 * Math.sin(note * 2.9), behind = oz < fz - FLOOR.radius * 0.55
    // Where they walk down from the desk nothing stands.
    if (!behind) { m.at([ox, 0, oz]).lathe([[0.035, 0], [0.026, size * 1.1], [0.03, size * 1.5]], 7, () => paint(CREAM, 0, 0.8), () => none); m.lathe([[0.03, size * 1.5], [size * 1.1, size * 1.42], [size * 1.12, size * 1.5]], 11, () => paint(CREAM, 0.95), () => [note, 1]); m.lathe([[size * 1.12, size * 1.5], [size * 0.95, size * 1.95], [size * 0.5, size * 2.3], [0.004, size * 2.4]], 11, r => paint(note % 2 ? PLUM : ROSE, 0.1, 0.8 + 0.07 * r), () => none) }
    m.at([fx, y, fz], yaw)
    const rows = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [0.46 + t * (FLOOR.radius - 0.62), 0.33 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.86)) ** 0.9] as const }), ids = rows.map(([r, w], i) => [-1, 0, 1].map(e => m.point([e * w, e ? 0 : 0.01, r], [0, 1, 0], paint(blend(CREAM, ROSE, i / 8), e ? 0.9 : 0.45, 0.78 + 0.03 * i), [note, 1])))
    for (let i = 0; i < rows.length - 1; i++) for (const e of [0, 1]) m.face(ids[i]![e]!, ids[i]![e + 1]!, ids[i + 1]![e + 1]!, ids[i + 1]![e]!)
  }
  m.at([fx, 0.004, fz]).lathe([[FLOOR.radius + 0.08, 0], [FLOOR.radius, 0.012], [0.02, 0.014]], 40, r => paint(blend(MOSS, [0.42, 0.62, 0.30], r / 2), 0, 0.95), () => none); m.at([fx, y, fz]).lathe([[0.36, 0], [0.3, 0.02], [0.02, 0.022]], 16, r => paint(AMBER, 0.35 + r * 0.15), () => always)
  return faced(m.s)
}

/** What moves on the desk, as one mesh, each thing at rest. */
export function boothControls(): { shape: Shape; parts: ControlPart[] } {
  const m = new Maker(), parts: ControlPart[] = [], count = () => m.s.positions.length / 3
  const part = (does: ControlPart['does'], side: 0 | 1, make: () => void) => { const from = count(); make(); parts.push({ does, side, from, to: count() }) }
  for (const side of [0, 1] as const) {
    const s = side ? 1 : -1, r = DECKS.radius
    // A slice of a young tree for a record: its rings are the grooves.
    part('platter', side, () => {
      m.at([s * DECKS.x, TOP + 0.004, DECKS.z]).lathe([[r, 0], [r, 0.014], [r * 0.94, 0.02], [r * 0.72, 0.018], [r * 0.68, 0.0205], [r * 0.46, 0.018], [r * 0.42, 0.0205], [r * 0.3, 0.018], [0.004, 0.022]], 28, k => paint(k < 2 ? BARK : k === 4 || k === 6 ? CREAM : k > 7 ? AMBER : RING, k === 4 || k === 6 ? 0.45 : k > 7 ? 0.7 : 0.05), () => always)
      // One leaf across it, or nobody would see it turn.
      m.block([0.014, 0.004, r * 0.56], [0, 0.023, r * 0.64], () => paint(JADE, 1), [LIT.always, 0]); m.ball([0, 0.026, 0], [0.012, 0.012, 0.012], 6, 4, () => paint(CREAM, 1), () => always)
    })
    part('channel', side, () => { m.at([s * MIXER.channel.x, TOP + 0.004, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.042, 0.022, 0.024], [0, 0.012, 0], n => paint(AMBER, n[1] > 0 ? 0.9 : 0.4), [LIT.always, 0]) })
    // An acorn to turn.
    part('knob', side, () => { m.at([s * MIXER.knob.x, TOP, MIXER.knob.z]).lathe([[0.024, 0], [0.027, 0.012], [0.02, 0.028], [0.004, 0.036]], 10, k => paint(k < 2 ? BARK : RING), () => none, { bump: (t, k) => k < 2 ? 1 + 0.08 * Math.cos(t * 5) : 1 }); m.block([0.006, 0.004, 0.02], [0, 0.034, 0.012], () => paint(CREAM, 1), [LIT.always, 0]) })
  }
  part('cross', 0, () => { m.at([0, TOP + 0.004, MIXER.cross.z]).block([0.024, 0.022, 0.04], [0, 0.012, 0], n => paint(ROSE, n[1] > 0 ? 0.85 : 0.3), [LIT.always, 0]) })
  return { shape: faced(m.s), parts }
}

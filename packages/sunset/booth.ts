// The booth as this beach has it (Conductor resonance-worlds t-033): a stand of driftwood and old
// deck, a longboard on two oil drums for a desk, tiki poles with fire on them, and lanterns for the
// twelve notes on a line overhead. Where everything is comes from the booth itself
// (packages/choreography/booth.ts); behind and beside it stand the rest of The Half-Lifes.
import { DECKS, DESK, FLOOR, MIXER, STAGE } from '../choreography/booth.ts'
import type { ControlPart } from '../choreography/booth.ts'
import { ALWAYS, Kit, LIT, NONE, TAU, TONES, blend, paint } from './kit.ts'
import type { Kitted, Paint } from './kit.ts'
import { BAND } from './plan.ts'
import type { Vec3 } from './plan.ts'

const T = TONES, TOP = STAGE.high + DESK.top
/** Where the lights of the two torches and the sign behind the drums are, for the motes. */
export const TORCHES: readonly Vec3[] = [[-2.75, 2.55, -1.25], [2.75, 2.55, -1.25], [-5.9, 2.2, -0.9], [5.9, 2.2, -1.0]]

/** Everything that stands still, in booth space. */
export function boothStill(): Kitted {
  const m = new Kit(), { half, back, front, high, ramp } = STAGE, planks = 11
  // Planks, each its own age, with a ramp of them at either end.
  for (let i = 0; i < planks; i++) { const w = half * 2 / planks, x = -half + (i + 0.5) * w; m.at().block([w * 0.95, 0.05, front - back], [x, high - 0.025, (front + back) / 2], n => paint(blend(T.wood, T.drift, (i * 0.618) % 1), 0, n[1] > 0 ? 1.05 : 0.8)) }
  m.block([half * 2, high - 0.05, 0.05], [0, (high - 0.05) / 2, front - 0.02], () => paint(T.wood, 0, 0.6)); m.block([half * 2, high - 0.05, 0.05], [0, (high - 0.05) / 2, back + 0.02], () => paint(T.wood, 0, 0.55))
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const a = s * (half + ramp * i / 8), b = s * (half + ramp * (i + 0.94) / 8), y = (q: number) => high * (1 - q / 8) + 0.004; m.plate([[a, y(i), back], [a, y(i), front], [b, y(i + 0.94), front], [b, y(i + 0.94), back]], [s * high, ramp, 0], paint(blend(T.wood, T.drift, (i * 0.37) % 1))); for (const z of [back, front]) m.plate([[a, 0, z], [a, y(i), z], [b, y(i + 0.94), z], [b, 0, z]], [0, 0, z > 0 ? 1 : -1], paint(T.wood, 0, 0.6)) }
  // A light for each note along the front of it: shells, each with its lamp.
  for (let note = 0; note < 12; note++) { const x = half - (note + 0.5) * half * 2 / 12, z = front + 0.015; for (let k = 0; k < 5; k++) { const a = -1.05 + k * 0.42, b = a + 0.36; m.plate([[x, 0.05, z], [x + Math.sin(a) * 0.10, 0.05 + Math.cos(a) * 0.13, z], [x + Math.sin((a + b) / 2) * 0.108, 0.05 + Math.cos((a + b) / 2) * 0.142, z], [x + Math.sin(b) * 0.10, 0.05 + Math.cos(b) * 0.13, z]], [0, 0.2, 1], paint(k % 2 ? T.cream : T.pink, 0.95), [note, 0]) } }
  // The desk: a longboard, its nose to one side, on two drums that hum a little.
  for (const s of [-1, 1]) { m.at([s * 0.52, high, 0.42]).lathe([[0.20, 0], [0.21, 0.02], [0.20, 0.04], [0.20, 0.27], [0.212, 0.29], [0.20, 0.31], [0.20, 0.56], [0.212, 0.58], [0.20, 0.60], [0.20, DESK.top - 0.06]], 18, r => paint(r > 3 && r < 6 ? T.sunny : s > 0 ? T.plum : T.red), () => NONE); for (let b = 0; b < 3; b++) { const q = b / 3 * TAU, p = (r: number, a: number): Vec3 => [Math.sin(a) * r, 0.435 + Math.cos(a) * r, 0.207]; m.plate([p(0.02, q - 0.5), p(0.085, q - 0.5), p(0.09, q), p(0.085, q + 0.5), p(0.02, q + 0.5)], [0, 0, 1], paint(T.dark)) } }
  const edge = Array.from({ length: 34 }, (_, i): [number, number] => { const a = i / 34 * TAU, s = Math.sin(a), c = Math.cos(a), x = Math.sign(s) * Math.abs(s) ** 0.55 * (DESK.half + 0.10), z = (DESK.near + DESK.far) / 2 + Math.sign(c) * Math.abs(c) ** 0.75 * (DESK.far - DESK.near) / 2 * (1.12 - 0.10 * Math.abs(x)); return [x, z] })
  m.at(); for (const [y, up] of [[TOP, 1], [TOP - 0.055, -1]] as const) { const mid = m.point([0, y, 0.41], [0, up, 0], paint(T.teal), NONE), ids = edge.map(([x, z]) => m.point([x, y, z], [0, up, 0], paint(blend(T.teal, T.mint, 0.25 + 0.2 * Math.sin(x * 4))), NONE)); ids.forEach((id, i) => m.face(mid, id, ids[(i + 1) % ids.length]!)) }
  edge.forEach(([x, z], i) => { const [a, b] = edge[(i + 1) % edge.length]!; m.plate([[x, TOP - 0.055, z], [a, TOP - 0.055, b], [a, TOP, b], [x, TOP, z]], [(x + a) / 2, 0, (z + b) / 2 - 0.41], paint(T.cream)) })
  for (const z of [0.215, 0.60]) m.plate([[-0.72, TOP + 0.0015, z - 0.008], [0.72, TOP + 0.0015, z - 0.008], [0.72, TOP + 0.0015, z + 0.008], [-0.72, TOP + 0.0015, z + 0.008]], [0, 1, 0], paint(T.hot, 0.8), [LIT.neon, 0])
  // Wells of light for the platters, grooves for the faders, and twelve keys on the far side that show the chord.
  for (const s of [-1, 1]) { m.at([s * DECKS.x, TOP, DECKS.z]).lathe([[DECKS.radius + 0.035, 0.001], [DECKS.radius + 0.028, 0.008], [DECKS.radius + 0.010, 0.002]], 28, () => paint(T.sunny, 0.85), () => [LIT.bass, 0]); m.at([s * MIXER.channel.x, TOP + 0.002, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.012, 0.004, MIXER.channel.to - MIXER.channel.from + 0.05], [0, 0, 0], () => paint(T.toxic, 0.9), ALWAYS) }
  m.at([0, TOP + 0.002, MIXER.cross.z]).block([MIXER.cross.reach * 2 + 0.05, 0.004, 0.012], [0, 0, 0], () => paint(T.toxic, 0.9), ALWAYS); for (let note = 0; note < 12; note++) m.at([(note - 5.5) * -0.045, TOP + 0.007, 0.545]).block([0.038, 0.012, 0.055], [0, 0, 0], () => paint([1, 3, 6, 8, 10].includes(note) ? T.navy : T.cream, 0.9), [note, 0])
  // Four poles with faces on them, and fire on top.
  for (const [i, [x, y, z]] of TORCHES.entries()) { const h = y - 0.18, tone = [T.wood, T.bamboo, T.drift, T.wood][i]!; m.at([x, 0, z]).lathe([[0.17, 0], [0.16, h * 0.32], [0.19, h * 0.34], [0.16, h * 0.38], [0.15, h * 0.62], [0.185, h * 0.64], [0.15, h * 0.68], [0.14, h * 0.94], [0.24, h]], 12, r => paint(tone, 0, r % 3 === 2 ? 1.15 : 0.85), () => NONE); for (const f of [0.50, 0.80]) for (const s of [-1, 1]) { m.ball([s * 0.062, h * f + 0.05, 0.135], [0.042, 0.055, 0.03], 8, 5, () => paint([T.sunny, T.toxic, T.hot, T.teal][i]!, 1), () => [LIT.torch, 0]); m.block([0.05, 0.03, 0.02], [s * 0.035, h * f - 0.055, 0.15], () => paint(T.cream, 0.3), [LIT.torch, 0]) } m.lathe([[0.10, h], [0.05, h + 0.12], [0.004, h + 0.30]], 8, r => paint(blend(T.sunny, T.hot, r / 2), 1), () => [LIT.fire, 0]) }
  // A line of paper lanterns between the two in the middle.
  const hang = (t: number): Vec3 => [-2.75 + 5.5 * t, 2.62 - 0.42 * Math.sin(Math.PI * t), -1.25 + 0.25 * Math.sin(Math.PI * t)]
  m.at().tube(Array.from({ length: 17 }, (_, i) => hang(i / 16)), () => 0.009, 4, () => paint(T.dark), () => NONE, false); for (let note = 0; note < 12; note++) { const [x, y, z] = hang((note + 0.8) / 12.6); m.tag = [0.02, note]; m.at([x, y - 0.17, z]).lathe([[0.03, -0.12], [0.10, -0.08], [0.125, 0], [0.10, 0.08], [0.03, 0.12]], 10, () => paint([T.hot, T.sunny, T.mint, T.tangerine][note % 4]!, 0.95), () => [note, 0], { bump: t => 1 + 0.05 * Math.cos(t * 8) }) } m.tag = [0, 0]
  // Round stands for the players, and a riser with bulbs round it for the drums.
  for (const [who, b] of Object.entries(BAND)) { const drums = who === 'drums', r = drums ? 1.45 : 0.78, y = b.at[1]; m.at([b.at[0], 0, b.at[2]]).lathe([[r, 0], [r, y - 0.02], [r * 0.985, y]], 26, () => paint(drums ? T.plum : T.drift, 0, 0.9), () => NONE); for (let i = 0; i < 9; i++) { const w = r * 2 / 9, x = -r + (i + 0.5) * w, z = Math.sqrt(Math.max(0, r * r - x * x)) * 0.97; m.plate([[x - w * 0.47, y + 0.001, -z], [x + w * 0.47, y + 0.001, -z], [x + w * 0.47, y + 0.001, z], [x - w * 0.47, y + 0.001, z]], [0, 1, 0], paint(blend(T.wood, T.drift, (i * 0.618) % 1), 0, 1.02)) } const n = drums ? 24 : 14; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; m.ball([Math.sin(a) * (r + 0.02), y * 0.55, Math.cos(a) * (r + 0.02)], [0.036, 0.036, 0.036], 6, 4, () => paint(T.sunny, 1), () => [i % 12, 0]) } }
  // Behind the drums the sun again, in bulbs and tin: rays that go up and down with the four bands of the song.
  m.at([0, 0.45, -4.75]); for (let i = 0; i < 17; i++) { const a = -Math.PI / 2 + Math.PI * i / 16, s = Math.sin(a), c = Math.cos(a); for (let k = 0; k < 5; k++) { const r0 = 1.72 + k * 0.26, r1 = r0 + 0.22, w = 0.055; m.plate([[s * r0 - c * w, c * r0 + s * w, 0], [s * r1 - c * w * 1.3, c * r1 + s * w * 1.3, 0], [s * r1 + c * w * 1.3, c * r1 - s * w * 1.3, 0], [s * r0 + c * w, c * r0 - s * w, 0]], [0, 0, 1], paint(blend(T.sunny, T.hot, k / 4), 0.95), [LIT.bands + (i % 4), k / 5]) } }
  const disc = Array.from({ length: 25 }, (_, i): [number, number] => { const a = -Math.PI / 2 + Math.PI * i / 24; return [Math.sin(a) * 1.6, Math.cos(a) * 1.6] }); m.cut(disc, -0.08, -0.02, paint(T.tangerine, 0.28), paint(T.cream), [LIT.neon, 0]); for (const s of [-1, 1]) m.rod([s * 1.3, -0.45, -0.1], [s * 1.3, 0.3, -0.1], 0.05, 6, paint(T.wood))
  // The floor to dance on: a compass of surfboards round a drum lid, a note to each; C toward the desk.
  const [fx, fz] = FLOOR.at; for (let note = 0; note < 12; note++) { m.at([fx, 0, fz], Math.PI + note / 12 * TAU); const rows = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [0.42 + t * (FLOOR.radius - 0.46), 0.36 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86)) ** 0.7] as const }), tone = [T.hot, T.cream, T.teal, T.sunny][note % 4]!, ids = rows.map(([r, w]) => [-1, -0.3, 0.3, 1].map(e => m.point([e * w, 0.028 + 0.010 * (1 - e * e), r], [e * 0.2, 1, 0], paint(tone, Math.abs(e) < 0.5 ? 0.72 : 0.30), [note, 0]))); for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) m.face(ids[i]![k]!, ids[i]![k + 1]!, ids[i + 1]![k + 1]!, ids[i + 1]![k]!) }
  m.at([fx, 0.03, fz]).lathe([[0.42, -0.02], [0.40, 0.02], [0.02, 0.024]], 22, r => paint(T.sunny, r ? 0.5 : 0.1), () => [LIT.bass, 0]); m.at([fx, 0.004, fz]).lathe([[FLOOR.radius + 0.16, 0], [FLOOR.radius + 0.08, 0.012], [0.02, 0.013]], 40, () => paint(blend(T.sand, T.plum, 0.35)), () => NONE)
  return m.done()
}

/** What moves on the desk, as one mesh, each thing at rest. */
export function boothControls(): { shape: Kitted; parts: ControlPart[] } {
  const m = new Kit(), parts: ControlPart[] = [], count = () => m.s.positions.length / 3, gold: Paint = paint(T.sunny, 0.35)
  const part = (does: ControlPart['does'], side: 0 | 1, make: () => void) => { const from = count(); make(); parts.push({ does, side, from, to: count() }) }
  for (const side of [0, 1] as const) {
    const s = side ? 1 : -1, r = DECKS.radius
    // A single, forty-five to the minute, in a colour nobody pressed them in.
    part('platter', side, () => { m.at([s * DECKS.x, TOP + 0.004, DECKS.z]).lathe([[r, 0], [r, 0.012], [r * 0.95, 0.018], [r * 0.80, 0.016], [r * 0.76, 0.019], [r * 0.58, 0.016], [r * 0.54, 0.019], [r * 0.40, 0.017], [r * 0.38, 0.021], [0.004, 0.022]], 30, k => paint(k > 7 ? (side ? T.hot : T.teal) : k % 2 ? T.navy : blend(T.navy, side ? T.plum : T.teal, 0.5), k > 7 ? 0.75 : 0.10), () => ALWAYS); for (let i = 0; i < 3; i++) { const q = i / 3 * TAU, p = (rr: number, a: number): Vec3 => [Math.sin(a) * rr, 0.0235, Math.cos(a) * rr]; m.plate([p(0.012, q - 0.5), p(r * 0.31, q - 0.5), p(r * 0.33, q), p(r * 0.31, q + 0.5), p(0.012, q + 0.5)], [0, 1, 0], paint(T.sunny, 0.9), ALWAYS) } m.block([0.010, 0.003, r * 0.5], [0, 0.0225, r * 0.67], () => paint(T.cream, 0.9), ALWAYS) })
    part('channel', side, () => { m.at([s * MIXER.channel.x, TOP + 0.004, (MIXER.channel.from + MIXER.channel.to) / 2]).block([0.042, 0.022, 0.024], [0, 0.012, 0], n => paint(T.hot, n[1] > 0 ? 0.9 : 0.4), ALWAYS) })
    part('knob', side, () => { m.at([s * MIXER.knob.x, TOP, MIXER.knob.z]).lathe([[0.026, 0], [0.026, 0.018], [0.018, 0.030], [0.003, 0.032]], 10, () => gold, () => NONE); m.block([0.006, 0.004, 0.02], [0, 0.033, 0.010], () => paint(T.red, 1), ALWAYS) })
  }
  part('cross', 0, () => { m.at([0, TOP + 0.004, MIXER.cross.z]).block([0.024, 0.022, 0.04], [0, 0.012, 0], n => paint(T.tangerine, n[1] > 0 ? 0.9 : 0.4), ALWAYS) })
  return { shape: m.done(), parts }
}

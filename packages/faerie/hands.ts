// What hands and a quiet body do in the glen (Conductor resonance-worlds t-017), beside the
// ribbons, sparks and spirals that they make in every world. Pure: it hears where hands are
// from the shared recogniser (packages/resonance/motion.ts), so a headset, bare hands and the
// page's pointer are all the same to it, and it says what answered. Nothing here needs music,
// a quick hand or a high reach, and one hand is enough for all of it.
import { smooth } from '../space-couch/sculpt.ts'
import { inTune } from '../resonance/skyShow.ts'
import { capTop } from './life.ts'
import { ARCH, CAPS, DOORS, DRUMS, FLOWERS, FROGS, HARP, LANTERNS, OAK, POOL, drumTop, harpString, plantable } from './plan.ts'
import type { Vec3 } from './plan.ts'

export type GlenEvent =
  /** A cap of the trail was brushed. */
  | { kind: 'cap'; note: number; at: Vec3 }
  /** A flower has been let go and gives back its light. */
  | { kind: 'glow'; at: Vec3; note: number; tone: Vec3 }
  /** A flower begins to open for a hand. */
  | { kind: 'cup'; at: Vec3; note: number }
  | { kind: 'ripple'; at: Vec3; strength: number }
  | { kind: 'blossom'; at: Vec3 }
  | { kind: 'oak'; at: Vec3 }
  | { kind: 'moths'; at: Vec3 }
  /** A string of the harp; `step` counts semitones up from the lowest C. */
  | { kind: 'string'; index: number; step: number; at: Vec3; hard: number }
  | { kind: 'drum'; index: number; note: number; at: Vec3; hard: number }
  | { kind: 'frog'; index: number; note: number; at: Vec3 }
  /** A lantern on its vine. */
  | { kind: 'bell'; note: number; at: Vec3 }
  /** Somebody has knocked, and somebody comes out to see. */
  | { kind: 'door'; index: number; at: Vec3 }
  | { kind: 'plant'; note: number; at: Vec3 }
/** One hand, in the glen's metres. */
export type GlenHand = { side: 'left' | 'right'; at: Vec3; speed: number; sweep: number }
export type GlenBody = { eyes: Vec3; yaw: number; hands: readonly GlenHand[]; /** Thrown apart just now. */ apart: boolean; /** Where a finger points to, if one does. */ pointsAt: Vec3 | null }

const between = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Where the flower's own cup is. */
export const cupOf = (f: typeof FLOWERS[number]): Vec3 => [f.at[0], f.at[1] + 0.56 * f.size, f.at[2]]
const CUP = 0.34, WET = 0.32, STEP = 0.62
/** Seconds of keeping still before a moth is sure of somebody, and how far a head may stray. */
export const STILL = 3.5, STRAY = 0.16
export const OAK_AWAKE = 13
/** Flowers that somebody may plant in one visit before the first of them makes room; how long whoever lives behind a door stays out; and how long a frog is in the air. */
export const PLANTED = 24, AT_HOME = 9, LEAP = 0.85
export type Planted = { at: Vec3; note: number; age: number; yaw: number; size: number; tone: Vec3 }
const PLANTS: readonly Vec3[] = [[1, 0.70, 0.84], [0.74, 0.72, 1], [1, 0.86, 0.60], [0.68, 0.92, 1], [0.92, 0.72, 1]]
/** How the harp is tuned now: the notes that fit the song, or a scale that is never wrong, from string to string upward. */
export function tuning(harmony: ArrayLike<number> | null): number[] {
  const notes = [...new Set([0, 1, 2, 3, 4].map(turn => inTune(harmony, turn)))].sort((a, b) => a - b)
  return Array.from({ length: HARP.strings }, (_, i) => notes[i % notes.length]! + 12 * Math.floor(i / notes.length))
}
/** Into the harp's own space: along its strings from side to side, up, and out toward whoever plays. */
const toHarp = ([x, y, z]: Vec3): Vec3 => { const s = Math.sin(HARP.yaw), c = Math.cos(HARP.yaw), dx = x - HARP.at[0], dz = z - HARP.at[2]; return [dx * c - dz * s, y, dx * s + dz * c] }
const stringX = (i: number) => (i - (HARP.strings - 1) / 2) * HARP.apart

export class GlenHands {
  /** How brightly each cap shines by hand, and each note of the runes and the blossom. */
  readonly caps = new Float32Array(12)
  readonly notes = new Float32Array(12)
  /** Up to three flowers that open for somebody: x, y, z and how far, for the shader. */
  readonly touched = new Array<number>(12).fill(0)
  /** 0 to 1: how far the moths have come. */
  moths = 0
  /** 0 to 1: how far the oak has been woken by hand. */
  oak = 0
  pointer: Vec3 | null = null
  pointing = 0
  /** How often each thing has answered. */
  readonly did: Partial<Record<GlenEvent['kind'], number>> = {}
  /** How far each string of the harp still swings, 0 to 1. */
  readonly strings = new Float32Array(HARP.strings)
  /** How far each toadstool that is drummed on is pressed down, and each frog's leap: seconds since it left, LEAP when it sits. */
  readonly drums = DRUMS.map(() => 0)
  readonly frogs = FROGS.map(() => LEAP)
  /** Seconds that whoever lives behind each door stays out yet, and how far out they are, 0 to 1. */
  readonly doors = DOORS.map(() => ({ left: 0, out: 0 }))
  readonly planted: Planted[] = []
  /** What plays now: harp, frogs and flowers are in tune with it. */
  harmony: ArrayLike<number> | null = null
  private sown = 0
  private readonly held: Record<'left' | 'right', { cap: number; flower: number; open: number; wet: number; last: Vec3 | null; blossom: number; on: string }> = { left: { cap: -1, flower: -1, open: 0, wet: 0, last: null, blossom: 0, on: '' }, right: { cap: -1, flower: -1, open: 0, wet: 0, last: null, blossom: 0, on: '' } }
  private pressed = { flower: -1, left: 0, open: 0 }
  private awake = 0
  private rest: { at: Vec3; seconds: number } | null = null
  private wade: Vec3 | null = null

  private say(events: GlenEvent[], event: GlenEvent) { this.did[event.kind] = (this.did[event.kind] ?? 0) + 1; events.push(event) }
  private strike(note: number, events: GlenEvent[]) { this.caps[note] = 1.15; this.notes[note] = Math.max(this.notes[note]!, 0.7); this.say(events, { kind: 'cap', note, at: capTop(note) }) }
  private pluck(i: number, hard: number, events: GlenEvent[]) { this.strings[i] = Math.max(this.strings[i]!, 0.35 + 0.65 * hard); const step = tuning(this.harmony)[i]!, { foot, top } = harpString(i); this.notes[step % 12] = Math.max(this.notes[step % 12]!, 0.5); this.say(events, { kind: 'string', index: i, step, at: [foot[0], (foot[1] + top[1]) / 2, foot[2]], hard }) }
  private drum(i: number, hard: number, events: GlenEvent[]) { this.drums[i] = 0.5 + 0.5 * hard; const { note } = DRUMS[i]!; this.say(events, { kind: 'drum', index: i, note, at: drumTop(i), hard }) }
  private frog(i: number, events: GlenEvent[]) { if (this.frogs[i]! < LEAP) return; this.frogs[i] = 0; const f = FROGS[i]!; this.say(events, { kind: 'frog', index: i, note: inTune(this.harmony, i), at: f.at }) }
  private knock(i: number, events: GlenEvent[]) { const d = this.doors[i]!; if (d.left > AT_HOME - 1) return; d.left = AT_HOME; this.say(events, { kind: 'door', index: i, at: DOORS[i]!.at }) }
  /** A flower of theirs, where they want one. False where nothing grows. */
  plant(x: number, z: number): GlenEvent[] {
    const events: GlenEvent[] = []
    if (!plantable(x, z) || this.planted.some(p => Math.hypot(p.at[0] - x, p.at[2] - z) < 0.16)) return events
    const i = this.sown++, note = inTune(this.harmony, i), at: Vec3 = [x, 0, z]
    if (this.planted.length >= PLANTED) this.planted.shift()
    this.planted.push({ at, note, age: 0, yaw: i * 2.4, size: 1.25 + 0.55 * ((i * 0.618) % 1), tone: PLANTS[i % PLANTS.length]! }); this.say(events, { kind: 'plant', note, at })
    return events
  }
  /** Once a frame. `body` is null while nobody's motion counts here; `eyes` always. */
  step(eyes: Vec3, body: GlenBody | null, dt: number, creatures = true): GlenEvent[] {
    const events: GlenEvent[] = []
    for (let n = 0; n < 12; n++) { this.caps[n]! *= Math.exp(-dt / 0.9); this.notes[n]! *= Math.exp(-dt / 1.1) }
    this.strings.forEach((v, i) => { this.strings[i] = v * Math.exp(-dt / 0.75) }); this.drums.forEach((v, i) => { this.drums[i] = v * Math.exp(-dt / 0.13) })
    this.frogs.forEach((v, i) => { this.frogs[i] = Math.min(LEAP, v + dt); if (v < LEAP && v + dt >= LEAP) { const { at } = FROGS[i]!; this.say(events, { kind: 'ripple', at: [at[0], 0, at[2]], strength: 0.9 }) } })
    for (const d of this.doors) { d.left = Math.max(0, d.left - dt); d.out += ((d.left > 0 && d.left < AT_HOME - 0.7 ? 1 : 0) - d.out) * (1 - Math.exp(-dt / 0.35)); if (d.out < 0.004) d.out = 0 }
    for (const p of this.planted) p.age += dt
    for (const side of ['left', 'right'] as const) {
      const h = this.held[side], hand = body?.hands.find(b => b.side === side) ?? null
      this.reach(h, hand, dt, events)
    }
    const p = this.pressed; p.left = Math.max(0, p.left - dt)
    if (p.flower >= 0 && p.left === 0) { this.release(p.flower, events); p.flower = -1 }
    p.open += ((p.flower >= 0 ? 1 : 0) - p.open) * (1 - Math.exp(-dt / 0.35))
    ;[this.held.left, this.held.right, p].forEach((h, i) => { const f = FLOWERS[h.flower]; if (f) { const c = cupOf(f); this.touched.splice(i * 4, 3, ...c) } this.touched[i * 4 + 3] = h.open })
    // Both hands thrown open before the oak, or its face pressed, or the altar asked.
    if (body?.apart && Math.cos(body.yaw - Math.atan2(OAK.at[0] - eyes[0], OAK.at[2] - eyes[2])) > 0.55 && this.awake < OAK_AWAKE - 2) this.wakeOak(events)
    this.awake = Math.max(0, this.awake - dt)
    this.oak += ((this.awake > 0 ? smooth(0, 3, this.awake) : 0) - this.oak) * (1 - Math.exp(-dt / 0.8)); if (this.oak < 0.001) this.oak = 0
    this.pointing += ((body?.pointsAt ? 1 : 0) - this.pointing) * (1 - Math.exp(-dt / 0.5)); if (this.pointing < 0.002) this.pointing = 0
    if (body?.pointsAt) this.pointer = body.pointsAt
    this.settle(eyes, dt, creatures, events); this.walk(eyes, events)
    return events
  }
  private reach(h: GlenHands['held']['left'], hand: GlenHand | null, dt: number, events: GlenEvent[]) {
    let flower = -1
    if (hand) {
      const { at } = hand
      // A cap answers once, until the hand has gone from it again; drawn along the trail they answer in turn.
      const cap = CAPS.findIndex(c => { const top = capTop(c.note); return Math.hypot(at[0] - top[0], at[2] - top[2]) < c.wide + 0.07 && Math.abs(at[1] - top[1]) < 0.2 })
      if (cap >= 0 && cap !== h.cap) this.strike(cap, events)
      h.cap = cap
      this.play(h, hand, events)
      if (hand.speed < 1.1) { let least = CUP; FLOWERS.forEach((f, i) => { const d = between(at, cupOf(f)) * (i === h.flower ? 0.7 : 1); if (d < least) { least = d; flower = i } }) }
      const over = Math.hypot(at[0] - POOL.at[0], at[2] - POOL.at[2]) < POOL.wide && at[1] < WET
      h.wet = Math.max(0, h.wet - dt)
      if (over && h.wet === 0) { h.wet = hand.speed > 0.25 ? 0.3 : 0.9; this.say(events, { kind: 'ripple', at: [at[0], 0, at[2]], strength: Math.min(1, 0.45 + hand.speed * 0.4) }) }
      h.blossom = Math.max(0, h.blossom - dt)
      if (hand.sweep > 0.45 && h.blossom === 0 && Math.abs(at[0] - ARCH.at[0]) < ARCH.half + 0.9 && Math.abs(at[2] - ARCH.at[2]) < 1.8) { h.blossom = 1.6; for (let n = 0; n < 12; n++) this.notes[n] = Math.max(this.notes[n]!, 0.8); this.say(events, { kind: 'blossom', at }) }
    } else { h.cap = -1; h.last = null; h.on = '' }
    if (flower !== h.flower) { if (h.open > 0.5) this.release(h.flower, events); h.flower = flower >= 0 ? flower : h.open > 0.02 ? h.flower : -1; if (flower >= 0) { h.open = Math.min(h.open, 0.2); this.say(events, { kind: 'cup', at: cupOf(FLOWERS[flower]!), note: FLOWERS[flower]!.note }) } }
    const on = flower >= 0
    h.open += ((on ? 1 : 0) - h.open) * (1 - Math.exp(-dt / (on ? 0.45 : 0.7)))
    if (!on && h.open < 0.02) { h.open = 0; h.flower = -1 }
  }
  /** The harp, the drums, the frogs and the doors. */
  private play(h: GlenHands['held']['left'], hand: GlenHand, events: GlenEvent[]) {
    const { at, speed } = hand, hard = Math.min(1, 0.25 + speed * 0.4), [x, y, out] = toHarp(at)
    // A hand that goes past a string plucks it, in the order it comes to them; one that goes through between them takes the nearest.
    if (h.last && Math.hypot(...at.map((v, i) => v - h.last![i]!)) < 0.8) {
      const [was, , before] = toHarp(h.last)
      if (Math.min(Math.abs(out), Math.abs(before)) < 0.13) { for (let k = 0; k < HARP.strings; k++) { const i = was < x ? k : HARP.strings - 1 - k, s = stringX(i); if ((was - s) * (x - s) < 0 && y > HARP.foot - 0.05 && y < harpString(i).top[1] + 0.1) this.pluck(i, hard, events) } }
      if (out * before < 0 && Math.abs(out - before) > Math.abs(x - was) && Math.abs(x) < stringX(HARP.strings - 1) + 0.06 && y > HARP.foot && y < 1.95) { const i = Math.max(0, Math.min(HARP.strings - 1, Math.round(x / HARP.apart + (HARP.strings - 1) / 2))); if (this.strings[i]! < 0.3) this.pluck(i, hard, events) }
    }
    h.last = [...at]
    let on = ''
    DRUMS.forEach((d, i) => { const top = drumTop(i); if (Math.hypot(at[0] - top[0], at[2] - top[2]) < d.wide * 0.95 && at[1] < top[1] + 0.05 && at[1] > top[1] - 0.24) on = 'drum' + i })
    if (!on) FROGS.forEach((f, i) => { if (Math.hypot(at[0] - f.at[0], (at[1] - 0.14) * 0.8, at[2] - f.at[2]) < 0.24 * f.size) on = 'frog' + i })
    if (!on) DOORS.forEach((d, i) => { if (between(at, d.at) < 0.34) on = 'door' + i })
    if (on && on !== h.on) { const i = Number(on.slice(4)); if (on.startsWith('drum')) this.drum(i, hard, events); else if (on.startsWith('frog')) this.frog(i, events); else this.knock(i, events) }
    h.on = on
  }
  private release(flower: number, events: GlenEvent[]) { const f = FLOWERS[flower]; if (f) this.say(events, { kind: 'glow', at: cupOf(f), note: f.note, tone: f.tone }) }
  /** Whoever keeps still has moths; a movement lets them go, and nobody has failed at anything. */
  private settle(eyes: Vec3, dt: number, creatures: boolean, events: GlenEvent[]) {
    const r = this.rest
    if (!r || between(r.at, eyes) > STRAY) this.rest = { at: [...eyes], seconds: 0 }; else { const was = r.seconds; r.seconds += dt; if (was < STILL && r.seconds >= STILL && creatures) this.say(events, { kind: 'moths', at: eyes }) }
    const here = creatures && this.rest!.seconds >= STILL
    this.moths = Math.max(0, Math.min(1, this.moths + (here ? dt / 6 : -dt / 2.2)))
  }
  /** The pool carries whoever walks on it, and says so at every step. */
  private walk(eyes: Vec3, events: GlenEvent[]) {
    const on = Math.hypot(eyes[0] - POOL.at[0], eyes[2] - POOL.at[2]) < POOL.wide
    if (!on) { this.wade = null; return }
    if (!this.wade || Math.hypot(eyes[0] - this.wade[0], eyes[2] - this.wade[2]) > STEP) { this.wade = [...eyes]; this.say(events, { kind: 'ripple', at: [eyes[0], 0, eyes[2]], strength: 0.7 }) }
  }
  wakeOak(events: GlenEvent[] = []) { this.awake = OAK_AWAKE; this.say(events, { kind: 'oak', at: [OAK.at[0], 4.2, OAK.at[2] - OAK.radius] }); return events }
  /** A click or a trigger from further off does what a hand would. */
  press(what: { cap: number } | { flower: number } | { pool: Vec3 } | { string: number } | { drum: number } | { frog: number } | { bell: number } | { door: number } | 'oak'): GlenEvent[] {
    const events: GlenEvent[] = []
    if (what === 'oak') return this.wakeOak(events)
    if ('cap' in what) this.strike(what.cap, events)
    else if ('string' in what) this.pluck(what.string, 0.7, events)
    else if ('drum' in what) this.drum(what.drum, 0.8, events)
    else if ('frog' in what) this.frog(what.frog, events)
    else if ('door' in what) this.knock(what.door, events)
    else if ('bell' in what) { const l = LANTERNS[what.bell]!; this.notes[l.note] = 1.2; this.say(events, { kind: 'bell', note: l.note, at: l.at }) }
    else if ('pool' in what) this.say(events, { kind: 'ripple', at: what.pool, strength: 0.9 })
    else { const p = this.pressed, f = FLOWERS[what.flower]!; if (p.flower >= 0 && p.flower !== what.flower) this.release(p.flower, events); p.flower = what.flower; p.left = 3; this.say(events, { kind: 'cup', at: cupOf(f), note: f.note }) }
    return events
  }
  reset() { this.caps.fill(0); this.notes.fill(0); this.touched.fill(0); this.moths = this.oak = this.awake = this.pointing = 0; this.pointer = null; this.rest = null; this.wade = null; this.pressed = { flower: -1, left: 0, open: 0 }; for (const h of [this.held.left, this.held.right]) Object.assign(h, { cap: -1, flower: -1, open: 0, wet: 0, last: null, blossom: 0, on: '' }); this.strings.fill(0); this.drums.fill(0); this.frogs.fill(LEAP); for (const d of this.doors) d.left = d.out = 0; this.planted.length = 0 }
}
/** Where a ray that meets nothing else comes to the ground, for a flower to be planted there. */
export function groundAt(from: Vec3, way: Vec3, reach = 14): [number, number] | null { if (way[1] > -0.04) return null; const k = -from[1] / way[1]; return k > 0.3 && k < reach ? [from[0] + way[0] * k, from[2] + way[2] * k] : null }
/** What a ray from `from` along `way` (a unit) would press, and how far off that is. */
export function aimAt(from: Vec3, way: Vec3, reach = 17): { what: Parameters<GlenHands['press']>[0]; far: number } | null {
  let best: ReturnType<typeof aimAt> = null, least = reach
  const ball = (at: Vec3, r: number, what: Parameters<GlenHands['press']>[0]) => { const o = [at[0] - from[0], at[1] - from[1], at[2] - from[2]] as const, along = o[0] * way[0] + o[1] * way[1] + o[2] * way[2]; if (along <= 0.1 || along >= least) return; if (Math.hypot(o[0] - way[0] * along, o[1] - way[1] * along, o[2] - way[2] * along) < r) { least = along; best = { what, far: along } } }
  for (const c of CAPS) ball([c.at[0], c.high * 0.86 + c.wide * 0.2, c.at[2]], c.wide * 1.05, { cap: c.note })
  if (way[1] < -0.02) { const k = -from[1] / way[1], x = from[0] + way[0] * k, z = from[2] + way[2] * k; if (k < least && Math.hypot(x - POOL.at[0], z - POOL.at[2]) < POOL.wide) { least = k; best = { what: { pool: [x, 0, z] }, far: k } } }
  // The nearest string to where the ray goes through the harp.
  { const a = toHarp(from), b = toHarp([from[0] + way[0], from[1] + way[1], from[2] + way[2]]), dz = b[2] - a[2], k = Math.abs(dz) > 1e-4 ? -a[2] / dz : -1; if (k > 0.1 && k < least) { const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, i = Math.round(x / HARP.apart + (HARP.strings - 1) / 2); if (i >= 0 && i < HARP.strings && y > HARP.foot - 0.04 && y < harpString(i).top[1] + 0.06) { least = k; best = { what: { string: i }, far: k } } } }
  DRUMS.forEach((d, i) => { const [x, y, z] = drumTop(i); ball([x, y - d.high * 0.14, z], d.wide * 0.9, { drum: i }) })
  FROGS.forEach((f, i) => ball([f.at[0], 0.13 * f.size, f.at[2]], 0.21 * f.size, { frog: i }))
  LANTERNS.forEach((l, i) => ball(l.at, 0.34, { bell: i }))
  DOORS.forEach((d, i) => ball(d.at, 0.40, { door: i }))
  FLOWERS.forEach((f, i) => ball(cupOf(f), 0.17 * f.size, { flower: i }))
  ball([OAK.at[0], 4.2, OAK.at[2] - OAK.radius + 0.6], 2, 'oak')
  return best
}

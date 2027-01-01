// The party items that are waved (Conductor resonance-worlds/t-031): a sparkler, a brush
// that paints the air with a rainbow, and a ball of fire on a cord. Their triggers are held
// and not fired. What hangs in the air afterwards is partyFx.ts; the cord and the paint keep
// to packages/toys/poi.ts and ribbons.ts.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { POI, Poi, roundAxis, spinRate } from '../../../packages/toys/poi.ts'
import { across, arch } from '../../../packages/toys/ribbons.ts'
import type { Stroke } from '../../../packages/toys/ribbons.ts'
import { BRUSH, LOOP, SPARKLER } from '../../../packages/toys/shapes.ts'
import { fits, noteOfBand, pitchOf, toneOf } from '../../../packages/toys/song.ts'
import { SIDES } from '../../../packages/toys/items.ts'
import type { Side } from '../../../packages/toys/items.ts'
import { add, long, sub, unit } from '../../../packages/toys/world.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { rgb } from './toyFx'
import type { Rgb } from './toyFx'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

const part = new Matrix(), size = Vector3.One(), at3 = Vector3.Zero(), way3 = Vector3.Zero(), AHEAD = Vector3.Forward(), turn = Quaternion.Identity()
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const GOLD: Rgb = [1, 0.74, 0.30], WHITE: Rgb = [1, 0.96, 0.84]
/** Any way at all, evenly. */
const anyWay = (): Vec3 => { const y = Math.random() * 2 - 1, a = Math.random() * 6.2832, r = Math.sqrt(1 - y * y); return [Math.sin(a) * r, y, Math.cos(a) * r] }
/** How many come of it in this frame at so many a second, evenly in the long run. */
const some = (rate: number, seconds: number) => { const n = rate * seconds; return Math.floor(n) + Number(Math.random() < n % 1) }
/** The colour of the chord, or one that goes round by itself. */
export function toneNow({ song }: Stage, now: number): Rgb {
  let best = -1, loud = 0.12
  for (let i = 0; i < 12; i++) if (song.notes[i]! > loud) { loud = song.notes[i]!; best = i }
  return best >= 0 && song.on > 0.2 ? toneOf(best) : toneOf(Math.floor(now * 0.8) % 12)
}

type Fountain = { at: Vec3; age: number; note: number }
type Burning = { tip: Vec3; was: Vec3; tone: Rgb; stroke: Stroke | null; writing: boolean; frame: Matrix }
export class PartySparkler implements Play {
  private readonly lit = new Map<Side, Burning>()
  private readonly fountains: Fountain[] = []
  private crossed = 0
  private crack = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.fountains.length > 0 }
  fire() { /* held, not fired */ }
  hold(grip: Grip, seconds: number, on: boolean) {
    const { stage } = this, { song, party } = stage, tip = out(SPARKLER.tip, grip.frame)
    let one = this.lit.get(grip.side)
    if (!one) this.lit.set(grip.side, one = { tip, was: tip, tone: [...GOLD], stroke: null, writing: false, frame: grip.frame })
    one.was = one.tip; one.tip = tip; one.frame = grip.frame
    const near = toneNow(stage, stage.now + (grip.side === 'left' ? 4 : 0)); one.tone = mix(one.tone, mix(GOLD, near, song.on > 0.2 ? 0.8 : on ? 0.6 : 0.15), 1 - Math.exp(-seconds * 5))
    this.spit(tip, one.tone, (song.still ? 26 : 70 + 130 * song.high + (on ? 70 : 0)) , seconds, 1.5 + 1.3 * song.high + (on ? 0.7 : 0), sub(tip, one.was), seconds)
    // Light stays where it has been: a moment by itself, and long enough to write with while the trigger is held.
    if (on !== one.writing || !one.stroke) { one.writing = on; one.stroke = party.trails.begin('light', tip, [0, 1, 0], party.now, { tone: one.tone, wide: on ? 0.016 : 0.010, stays: song.still ? 0.4 : on ? 7 : 0.55 }) }
    one.stroke.tone = one.tone; party.trails.draw(one.stroke, tip, [0, 1, 0], party.now, on ? 0.022 : 0.05)
    if ((this.crack -= seconds) < 0) { this.crack = 0.07 + Math.random() * 0.12 - 0.05 * song.high; stage.sound.crackle(tip, on ? 0.7 : 0.25); if (on) stage.haptic(grip.side, 0.12) }
    // Tip to tip.
    const [a, b] = [this.lit.get('left'), this.lit.get('right')]
    if (a && b && long(sub(a.tip, b.tip)) < 0.07 && stage.now > this.crossed) {
      this.crossed = stage.now + 0.9; const note = stage.note()
      for (let i = 0; i < (song.still ? 24 : 90); i++) { const w = anyWay(), v = 2 + 2.6 * Math.random(); party.fly('spark', tip, [w[0] * v, w[1] * v + 0.8, w[2] * v], i % 2 ? toneOf(note) : i % 4 ? GOLD : toneOf(note + 4), 0.011, 0.5 + 0.5 * Math.random(), 1.6, 5, stage.floor) }
      for (const [i, k] of [0, 4, 7, 12].entries()) stage.sound.note(tip, pitchOf(note + k, 1), 0.7, 0.12, 'sine', 1, i * 0.05)
      stage.sound.crackle(tip, 1); for (const side of SIDES) stage.haptic(side, 0.7)
    }
  }
  rest(side: Side) { this.lit.delete(side) }
  tips() { return [...this.lit].map(([side, { tip }]) => ({ side, at: tip, reach: 0.03 })) }
  private spit(at: Vec3, tone: Rgb, rate: number, seconds: number, speed: number, moved: Vec3, frame: number) {
    const { party, floor } = this.stage, carried = frame > 0.001 ? 0.35 / frame : 0
    for (let i = some(rate, seconds); i > 0; i--) {
      const w = anyWay(), v = speed * (0.35 + 0.65 * Math.random()), k = Math.random()
      // From somewhere on the way that it came this frame.
      party.fly('spark', add(at, moved, -k), [w[0] * v + moved[0] * carried, w[1] * v + 0.4 + moved[1] * carried, w[2] * v + moved[2] * carried], Math.random() < 0.3 ? WHITE : tone, 0.0055 + 0.004 * Math.random(), 0.18 + 0.32 * Math.random(), 2.4, 4.5, floor)
    }
  }
  special(grip: Grip) {
    const { stage } = this, from = out(SPARKLER.tip, grip.frame), hit = stage.world.trace(from, add(from, unit(grip.way), 7), 0.05), spot = hit ? add(hit.point, hit.normal, 0.05) : add(from, unit(grip.way), 3)
    const down = stage.world.trace(spot, [spot[0], spot[1] - 30, spot[2]], 0.02), at: Vec3 = [spot[0], down ? down.point[1] : stage.floor, spot[2]]
    this.fountains.push({ at, age: 0, note: stage.note() }); if (this.fountains.length > 3) this.fountains.shift()
    stage.sound.whoosh(at, 1); stage.sound.ring(at, pitchOf(this.fountains.at(-1)!.note), 1.2); stage.haptic(grip.side, 0.9)
    return true
  }
  step(seconds: number) {
    const { stage } = this, { party, song } = stage
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const one = this.fountains[i]!; one.age += seconds
      if (one.age > 10) { this.fountains.splice(i, 1); continue }
      const full = Math.min(1, one.age * 2) * Math.min(1, (10 - one.age) / 1.5), high = (4.8 + 2.8 * (song.on * song.low) + 0.8 * Math.sin(one.age * 2.2) * (1 - song.on)) * (0.4 + 0.6 * full), tone = mix(toneOf(one.note), toneNow(stage, stage.now), song.on * 0.8)
      for (let n = some((song.still ? 50 : 230) * full, seconds); n > 0; n--) { const a = Math.random() * 6.2832, r = 0.95 * Math.sqrt(Math.random()), v = high * (0.75 + 0.35 * Math.random()); party.fly('spark', add(one.at, [0, 0.06, 0]), [Math.sin(a) * r, v, Math.cos(a) * r], Math.random() < 0.45 ? GOLD : tone, 0.012 + 0.012 * Math.random(), 1.1 + 0.8 * Math.random(), 0.7, 6.2, one.at[1]) }
      if (Math.random() < seconds * 9) stage.sound.crackle(one.at, 0.8)
    }
  }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, tone: number) {
    const { stage } = this, tip = out(SPARKLER.tip, frame), held = [...this.lit.values()].find(one => one.frame === frame)
    stage.crowd('sparkler').add(frame, 1, 1, 1, tone)
    if (!held) return
    stage.party.draw('core', tip, 0.085 + 0.02 * stage.song.high, held.tone, [0, 0, 0], 0.95)
    if (ready) stage.fx.air.draw('star', stage.fx.local(out([0, 0.02, -0.02], frame)), 0.018, [1, 0.75, 0.2], 1, null, false, stage.now * 2)
  }
  drawAll() { for (const one of this.fountains) this.stage.party.draw('core', add(one.at, [0, 0.10, 0]), 0.34, GOLD, [0, 0, 0], Math.min(1, (10 - one.age) / 1.5)) }
  clear() { this.lit.clear(); this.fountains.length = 0 }
}

const palette = [
  ['Rainbow', ''], ['Coral', '#ff6383'], ['Gold', '#ffda62'], ['Mint', '#42f5ae'],
  ['Sky', '#53c7ff'], ['Violet', '#bf9aff'], ['White', '#fbf8f0'],
] as const
type Painting = { stroke: Stroke | null; rang: number; eraseAt?: Vec3 }
type Bow = { from: Vec3; to: Vec3; most: number; k: number; stroke: Stroke; rung: number }
export class PartyBrush implements Play {
  private readonly hands = new Map<Side, Painting>()
  private readonly bows: Bow[] = []
  private colorIndex = 0
  erasing = false
  get color() { return palette[this.colorIndex]![0] }
  nextColor() { this.colorIndex = (this.colorIndex + 1) % palette.length; this.erasing = false; this.hands.clear() }
  toggleErase() { this.erasing = !this.erasing; this.hands.clear() }
  clearArt() { this.clear(); this.stage.party.paint.clear() }
  private readonly quiet: Partial<Record<Side, number>> = {}
  /** Notes that hands have struck in the paint, and strokes that were begun. */
  strummed = 0
  strokes = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.bows.length > 0 }
  fire() { /* held, not fired */ }
  hold(grip: Grip, _seconds: number, on: boolean) {
    const { stage } = this, { party } = stage
    let one = this.hands.get(grip.side)
    if (!one) this.hands.set(grip.side, one = { stroke: null, rang: 0 })
    if (!on) { one.stroke = null; one.eraseAt = undefined; return }
    const tip = out(BRUSH.tip, grip.frame), m = grip.frame.m, side = unit([m[0]!, m[1]!, m[2]!])
    if (this.erasing) {
      if (!one.eraseAt || long(sub(tip, one.eraseAt)) >= 0.018) {
        one.eraseAt = tip
        if (party.paint.erase(tip, 0.06, party.now)) stage.haptic(grip.side, 0.12)
      }
      return
    }
    const ink = palette[this.colorIndex]![1]
    if (!one.stroke) { one.stroke = party.paint.begin(ink ? 'marker' : 'paint', tip, side, party.now, ink ? { tone: rgb(ink), wide: 0.013, stays: 1e6 } : {}); one.rang = 0; this.strokes++; stage.sound.ring(tip, pitchOf(fits(stage.song, 0)), 0.5) }
    if (!party.paint.draw(one.stroke, tip, across(sub(tip, one.stroke.at), unit([m[8]!, m[9]!, m[10]!]), side), party.now, ink ? 0.013 : undefined)) return
    if (ink) return
    // It sings as it goes: higher up, a higher note.
    if (one.stroke.along - one.rang > 0.42) { one.rang = one.stroke.along; const high = tip[1] - stage.floor; stage.sound.ring(tip, pitchOf(stage.note(), high > 1.7 ? 2 : high > 1.1 ? 1 : 0), 0.38); stage.haptic(grip.side, 0.15) }
    if (!stage.song.still && Math.random() < 0.5) party.fly('glitter', tip, anyWay().map(v => v * 0.25) as Vec3, toneOf(Math.random() * 12), 0.02, 0.7, 1.5, 0.4, stage.floor)
  }
  rest(side: Side) { this.hands.delete(side) }
  special(grip: Grip) {
    if (this.erasing) return false
    // It stands across, over the ground that is pointed at, so that it is seen from here and can be walked under.
    const { stage } = this, { party, world } = stage, tip = out(BRUSH.tip, grip.frame), flat = Math.hypot(grip.way[0], grip.way[2]) || 1, ahead: Vec3 = [grip.way[0] / flat, 0, grip.way[2] / flat], eye: Vec3 = [tip[0], stage.floor + 1.2, tip[2]], hit = world.trace(tip, add(tip, unit(grip.way), 14), 0.1), end = hit ? hit.point : add(tip, unit(grip.way), 8)
    const wall = world.trace(eye, add(eye, ahead, 9), 0.1), far = Math.max(1.6, Math.min(wall ? wall.at * 9 - 0.5 : 9, Math.max(3.4, Math.hypot(end[0] - tip[0], end[2] - tip[2])))), mid = add(eye, ahead, far), wide = Math.min(4.4, 1.2 + far * 0.55)
    const foot = (s: number): Vec3 => { const way: Vec3 = [ahead[2] * s, 0, -ahead[0] * s], stop = world.trace(mid, add(mid, way, wide), 0.2), at = add(mid, way, stop ? stop.at * wide - 0.25 : wide), down = world.trace(at, [at[0], at[1] - 30, at[2]], 0.02); return [at[0], down ? down.point[1] : stage.floor, at[2]] }
    const from = foot(-1), to = foot(1), roof = world.trace(mid, add(mid, [0, 5, 0]), 0.2), most = roof ? Math.max(0.8, roof.point[1] - 0.3 - Math.max(from[1], to[1])) : 5, first = arch(from, to, 0, most)
    this.bows.push({ from, to, most, k: 0, rung: 0, stroke: party.paint.begin('paint', first.at, first.side, party.now, { wide: 0.26 }) })
    stage.sound.whoosh(tip, 0.6); stage.haptic(grip.side, 0.8)
    return true
  }
  step(seconds: number) {
    const { stage } = this, { party } = stage
    for (let i = this.bows.length - 1; i >= 0; i--) {
      const bow = this.bows[i]!, ends = Math.min(1, bow.k + seconds / 1.3)
      for (let k = bow.k; k < ends;) { k = Math.min(ends, k + 1 / 70); const { at, side } = arch(bow.from, bow.to, k, bow.most); party.paint.draw(bow.stroke, at, side, party.now, 0.02) }
      bow.k = ends; const step = Math.floor(ends * 8)
      if (step > bow.rung) { bow.rung = step; stage.sound.ring(arch(bow.from, bow.to, ends, bow.most).at, pitchOf([0, 2, 4, 7, 9, 12, 14, 16, 19][step]! + fits(stage.song, 0)), 0.7) }
      if (ends < 1) continue
      this.bows.splice(i, 1)
      for (let n = 0; n < (stage.song.still ? 12 : 46); n++) { const w = anyWay(), v = 0.8 + 1.8 * Math.random(); party.fly('glitter', add(bow.to, [0, 0.1, 0]), [w[0] * v, Math.abs(w[1]) * v * 1.6, w[2] * v], toneOf(n % 12), 0.05, 0.8 + 0.8 * Math.random(), 1.5, 2, stage.floor) }
    }
    // A hand through the paint, or anything that burns: that band sounds.
    if (!party.paint.busy(party.now)) return
    for (const { side, at, reach, hand } of stage.touches()) {
      if ((this.quiet[side] ?? 0) > stage.now) continue
      const met = party.paint.near(at, reach + 0.03, party.now)
      if (!met) continue
      this.quiet[side] = stage.now + 0.13; this.strummed++
      stage.sound.ring(met.at, pitchOf(noteOfBand(met.band) + (stage.song.on > 0.2 ? fits(stage.song, 0) : 0), 1), 0.8); party.strike(met.at); if (hand) stage.haptic(side, 0.4)
      for (let n = 0; n < 5; n++) party.fly('glitter', met.at, anyWay().map(v => v * 0.6) as Vec3, toneOf(noteOfBand(met.band)), 0.03, 0.6, 2, 0.6, stage.floor)
    }
  }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, tone: number) {
    const { stage } = this
    stage.crowd('rainbow').add(frame, 1, 1, 1, tone)
    if (ready) stage.fx.air.draw('star', stage.fx.local(out([0, 0.1, 0.06], frame)), 0.022 + 0.008 * Math.sin(stage.now * 6), toneOf(Math.floor(stage.now * 2)), 1, null, false, stage.now * 2)
  }
  drawAll() { /* all of it hangs in the air */ }
  clear() { this.hands.clear(); this.bows.length = 0 }
}

type Swung = { poi: Poi; frame: Matrix; ring: Vec3; axis: Vec3; strokes: Stroke[]; flower: number; heard: number; flare: number; on: boolean }
export class PartyPoi implements Play {
  readonly swung = new Map<Side, Swung>()
  constructor(private readonly stage: Stage) {}
  get busy() { return false }
  fire() { /* held, not fired */ }
  hold(grip: Grip, seconds: number, on: boolean) {
    const { stage } = this, { party, song } = stage, ring = out(LOOP.ring, grip.frame)
    let one = this.swung.get(grip.side)
    if (!one) this.swung.set(grip.side, one = { poi: new Poi(ring), frame: grip.frame, ring, axis: [0, 0, 1], strokes: [], flower: 0, heard: 0, flare: 0, on: false })
    const { poi } = one
    one.frame = grip.frame; one.ring = ring; one.flower = Math.max(0, one.flower - seconds); one.flare += ((on ? 1 : 0) - one.flare) * Math.min(1, seconds * 6); one.on = on
    // The wheel stands where the hand points when it begins, and follows it slowly. The left one goes the other way round.
    const s = grip.side === 'left' ? -1 : 1, want: Vec3 = [grip.way[0] * s, grip.way[1] * s, grip.way[2] * s], k = Math.min(1, seconds * 4); one.axis = unit(add([one.axis[0] * (1 - k), one.axis[1] * (1 - k), one.axis[2] * (1 - k)], want, k))
    if (one.flower > 0 || on) poi.step(seconds, ring, one.axis, spinRate(song.bpm)); else poi.step(seconds, ring)
    // It does not go through the floor.
    if (poi.at[1] < stage.floor + POI.head) { poi.at = [poi.at[0], stage.floor + POI.head, poi.at[2]]; if (poi.v[1] < 0) poi.v = [poi.v[0], 0, poi.v[2]] }
    const fast = Math.min(1, poi.fast / 7), petals = one.flower > 0 && !song.still ? POI.petals : 1, stays = song.still ? 0.2 : petals > 1 ? 1.15 : 0.5 + 0.4 * song.low, tone = this.tone(one)
    const heads = this.heads(one, petals)
    if (one.strokes.length !== heads.length) one.strokes = heads.map(at => party.trails.begin('flame', at, [0, 1, 0], party.now))
    heads.forEach((at, i) => { const stroke = one.strokes[i]!; stroke.stays = stays; stroke.tone = petals > 1 ? toneOf(i * 12 / petals + Math.floor(stage.now)) : tone; party.trails.draw(stroke, at, [0, 1, 0], party.now, petals > 1 ? 0.13 : 0.07, 0.035 + 0.03 * fast + 0.02 * song.low) })
    if (!song.still) for (let n = some((10 + 60 * fast * (0.4 + song.high) + 40 * one.flare) / heads.length, seconds); n > 0; n--) for (const at of heads) { const w = anyWay(); party.fly('spark', at, [w[0] * 0.5 + poi.v[0] * 0.25, w[1] * 0.5 + 0.6 + poi.v[1] * 0.25, w[2] * 0.5 + poi.v[2] * 0.25], mix(GOLD, tone, 0.5), 0.007, 0.4 + 0.4 * Math.random(), 1.2, 1.5, stage.floor) }
    // Heard once each time round, on its way down.
    if (fast > 0.35 && stage.now > one.heard && poi.v[1] < -1) { one.heard = stage.now + 0.42; stage.sound.whoosh(poi.at, fast); stage.haptic(grip.side, 0.15 + 0.2 * fast) }
  }
  private tone(one: Swung): Rgb { const { song } = this.stage, fire: Rgb = [1, 0.46, 0.12]; return mix(fire, toneNow(this.stage, this.stage.now), song.on > 0.2 ? 0.75 : one.flare * 0.35) }
  /** The ball, and as many more round the hand as there are petals. */
  private heads({ poi, ring, axis }: Swung, petals: number): Vec3[] { const from = sub(poi.at, ring); return Array.from({ length: petals }, (_, i) => i ? add(ring, roundAxis(from, axis, i / petals * Math.PI * 2)) : poi.at) }
  rest(side: Side) { this.swung.delete(side) }
  tips() { return [...this.swung].map(([side, { poi }]) => ({ side, at: poi.at, reach: 0.06 })) }
  special(grip: Grip) {
    const one = this.swung.get(grip.side), { stage } = this
    if (!one) return false
    one.flower = POI.flower; stage.sound.whoosh(one.ring, 1); const note = stage.note(); for (const [i, k] of [0, 4, 7, 11, 14].entries()) stage.sound.note(one.ring, pitchOf(note + k), 0.6, 0.12, 'triangle', 1, i * 0.08)
    stage.haptic(grip.side, 1)
    return true
  }
  step() { /* it moves with the hand */ }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, flash: number) {
    const { stage } = this, one = [...this.swung.values()].find(one => one.frame === frame)
    stage.crowd('poi').add(frame, 1, 1, 1, flash)
    if (!one) {
      // Put down, its cord lies beside it.
      size.setAll(0.16); size.x = size.y = 1; at3.copyFromFloats(0, -0.02, 0.02); Matrix.ComposeToRef(size, Quaternion.Identity(), at3, part); part.multiplyToRef(frame, part); stage.crowd('poi-cord').add(part, 1, 1, 1, flash)
      size.setAll(POI.head); at3.copyFromFloats(0, -0.02, 0.23); Matrix.ComposeToRef(size, Quaternion.Identity(), at3, part); part.multiplyToRef(frame, part); stage.crowd('poi-head').add(part, 1, 1, 1, flash)
      return
    }
    const { song } = stage, petals = one.flower > 0 && !song.still ? POI.petals : 1, tone = this.tone(one)
    this.heads(one, petals).forEach((at, i) => {
      const to = sub(at, one.ring), far = long(to) || 0.01
      // The cord is made along z: from there to where the ball is.
      way3.copyFromFloats(to[0] / far, to[1] / far, to[2] / far); Quaternion.FromUnitVectorsToRef(AHEAD, way3, turn)
      if (!i) { size.copyFromFloats(1, 1, far); at3.copyFromFloats(...one.ring); Matrix.ComposeToRef(size, turn, at3, part); stage.crowd('poi-cord').add(part, 1, 1, 1, flash); size.setAll(POI.head); at3.copyFromFloats(...at); Matrix.ComposeToRef(size, turn, at3, part); stage.crowd('poi-head').add(part, 1, 1, 1, 0.25) }
      const own = petals > 1 ? toneOf(i * 12 / petals + Math.floor(stage.now)) : tone, big = 0.075 + 0.03 * one.flare + 0.035 * song.low * song.on
      stage.party.draw('fire', at, big, own, [one.poi.v[0], one.poi.v[1], one.poi.v[2]], i * 0.37 + 0.1); stage.party.draw('core', at, big * 2.2, own, [0, 0, 0], 0.4)
    })
    if (ready) stage.fx.air.draw('star', stage.fx.local([one.ring[0], one.ring[1] + 0.05, one.ring[2]]), 0.02, [1, 0.6, 0.2], 1, null, false, stage.now * 2)
  }
  drawAll() { /* with the hand */ }
  clear() { this.swung.clear() }
}

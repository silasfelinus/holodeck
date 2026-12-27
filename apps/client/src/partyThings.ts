// The party items that go off (Conductor resonance-worlds/t-031): a confetti cannon, a fish
// that blows bubbles, and a disco in a box. What they leave in the air is partyFx.ts; the
// bubbles and the floor keep to packages/toys/bubbles.ts and dancefloor.ts.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { BUBBLES, Bubbles } from '../../../packages/toys/bubbles.ts'
import type { Bubble } from '../../../packages/toys/bubbles.ts'
import { DanceFloor, FLOOR, Mirrors } from '../../../packages/toys/dancefloor.ts'
import { FISH, POPPER } from '../../../packages/toys/shapes.ts'
import type { Pad } from '../../../packages/toys/springs.ts'
import { pitchOf, toneOf } from '../../../packages/toys/song.ts'
import { add, unit } from '../../../packages/toys/world.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { Rgb } from './toyFx'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

const part = new Matrix(), size = Vector3.One(), at3 = Vector3.Zero(), turn = Quaternion.Identity(), FLAT = Quaternion.Identity()
const random = (low: number, high: number) => low + Math.random() * (high - low)
const PAPER: readonly Rgb[] = [[1, 0.24, 0.42], [1, 0.62, 0.14], [1, 0.88, 0.24], [0.28, 0.86, 0.42], [0.20, 0.74, 1], [0.46, 0.42, 1], [0.95, 0.42, 0.95], [1, 0.97, 0.9]]
const paper = () => PAPER[Math.floor(Math.random() * PAPER.length)]!

/** Confetti out of a mouth: `many` pieces, this fast, and one in nine of them a twirl. */
export function burst({ party, floor, song }: Stage, from: Vec3, way: Vec3, many: number, speed: number, spread = 0.42) {
  for (let i = Math.round(many * (song.still ? 0.35 : 1)); i > 0; i--) {
    const v = speed * random(0.35, 1.1), go: Vec3 = [way[0] * v + random(-1, 1) * speed * spread, way[1] * v + random(-0.7, 1) * speed * spread, way[2] * v + random(-1, 1) * speed * spread]
    if (i % 9) party.fly('paper', from, go, paper(), random(0.014, 0.024), random(6, 10), random(1.9, 2.9), random(1.5, 2.3), floor)
    else party.fly('twirl', from, go, paper(), 0.018, random(7, 10), 2.1, 1.7, floor)
  }
}

export class PartyPopper implements Play {
  /** Volleys so far, and when the last moment of the song was. */
  pops = 0
  private moment = -9
  private rain = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.rain > 0 }
  fire(grip: Grip) {
    const { stage } = this, { party, fx } = stage, from = out(POPPER.muzzle, grip.frame), saved = stage.now - this.moment < 2.5, way = unit(grip.way), tone = paper()
    this.pops++; if (saved) this.moment = -9
    burst(stage, from, way, saved ? 170 : 80, saved ? 7.5 : 6)
    for (let i = 0; i < 10; i++) party.fly('spark', from, [way[0] * 4 + random(-2, 2), way[1] * 4 + random(-1, 2), way[2] * 4 + random(-2, 2)], [1, 0.85, 0.5], 0.012, random(0.2, 0.45), 2, 4, stage.floor)
    fx.air.ring(fx.local(from), tone, 0.34, 0.2, way); fx.air.puff(fx.local(from), [0.98, 0.94, 0.9], 0.09, 0.5, [way[0], way[1] + 0.4, way[2]])
    if (saved) fx.word('POP!', add(from, way, 0.5), 0.22)
    stage.sound.pop(from, saved ? 1 : 0.4); stage.sound.ring(from, pitchOf(stage.note(), 1), 0.6); stage.haptic(grip.side, saved ? 1 : 0.6)
  }
  special(grip: Grip) {
    const { stage } = this, from = out(POPPER.muzzle, grip.frame)
    this.rain = 5; burst(stage, from, [grip.way[0] * 0.3, 1, grip.way[2] * 0.3], 120, 7); stage.sound.pop(from, 1); stage.haptic(grip.side, 1); stage.fx.word('POP!', add(from, [0, 0.4, 0]), 0.3)
    return true
  }
  step(seconds: number) {
    const { stage } = this, { song, party } = stage
    if (song.moment) this.moment = stage.now
    if (this.rain <= 0 || !stage.feet) return
    this.rain -= seconds
    const n = (song.still ? 30 : 90 + 60 * song.big * song.on) * seconds, [x, y, z] = stage.feet
    for (let i = Math.floor(n) + Number(Math.random() < n % 1); i > 0; i--) { const a = Math.random() * 6.2832, r = 5.5 * Math.sqrt(Math.random()); party.fly(i % 7 ? 'paper' : 'twirl', [x + Math.sin(a) * r, y + random(3.2, 4.4), z + Math.cos(a) * r], [random(-0.4, 0.4), random(-0.4, 0), random(-0.4, 0.4)], paper(), random(0.015, 0.026), random(8, 11), 2.4, random(1.4, 2.1), stage.floor) }
  }
  draw(frame: Matrix, kick: number, _warm: number, ready: boolean, tone: number) {
    const { stage } = this
    Matrix.ScalingToRef(1 + 0.12 * kick, 1 + 0.12 * kick, 1 - 0.14 * kick, part); part.multiplyToRef(frame, part); stage.crowd('confetti').add(part, 1, 1, 1, tone)
    if (ready || stage.now - this.moment < 2.5) stage.fx.air.draw('star', stage.fx.local(out([0, 0.18, 0.08], frame)), 0.03 + 0.01 * Math.sin(stage.now * 9), [1, 0.85, 0.3], 1, null, false, stage.now * 2)
  }
  drawAll() { /* it is all paper by now */ }
  clear() { this.rain = 0 }
}

export class PartyBubbles implements Play {
  readonly bubbles = new Bubbles((Date.now() & 0xffff) + 7)
  popped = 0
  private gulp = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.bubbles.list.length > 0 }
  fire(grip: Grip) { this.blow(grip, false); this.gulp = 1 }
  special(grip: Grip) { this.blow(grip, true); this.gulp = 2.2; this.stage.haptic(grip.side, 1); return true }
  private blow(grip: Grip, whale: boolean) {
    const { stage } = this, from = out(FISH.muzzle, grip.frame), note = stage.note(), bubble = this.bubbles.blow(from, grip.way, note, whale, grip.carried)
    // A wall right in front of its lips: it starts on this side of it.
    const wall = stage.world.trace([grip.at.x, grip.at.y, grip.at.z], bubble.at, Math.min(0.1, bubble.radius)); if (wall) bubble.at = add(wall.point, wall.normal, 0.02)
    stage.sound.blub(from, whale ? 0 : note / 12); if (whale) stage.sound.note(from, 90, 0.7, 0.3, 'sine', 2.2); stage.haptic(grip.side, 0.15)
  }
  step(seconds: number) {
    const { stage } = this, { party } = stage
    this.gulp = Math.max(0, this.gulp - seconds * 7)
    if (!this.bubbles.list.length) return
    for (const { bubble, touched } of this.bubbles.step(seconds, stage.world, stage.touches(), stage.finger)) {
      const tone = toneOf(bubble.note)
      for (let i = bubble.whale ? 40 : 12; i > 0; i--) { const a = Math.random() * 6.2832, y = random(-1, 1), r = Math.sqrt(1 - y * y), w: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r]; party.fly('glitter', add(bubble.at, w, bubble.radius), [w[0] * 0.7, w[1] * 0.7, w[2] * 0.7], i % 3 ? tone : [0.9, 1, 1], bubble.whale ? 0.05 : 0.03, random(0.3, 0.7), 2.5, 1.6, stage.floor) }
      if (!touched && !bubble.whale) { stage.sound.blub(bubble.at, 1); continue }
      this.popped++; stage.sound.burst(bubble.at, pitchOf(bubble.note, bubble.octave), bubble.whale)
      const by = stage.touches().find(one => Math.hypot(one.at[0] - bubble.at[0], one.at[1] - bubble.at[1], one.at[2] - bubble.at[2]) < bubble.radius + one.reach + 0.1); if (by) stage.haptic(by.side, bubble.whale ? 1 : 0.5)
      if (bubble.whale) for (let i = 0; i < BUBBLES.inside; i++) { const a = i / BUBBLES.inside * 6.2832; const small = this.bubbles.blow(bubble.at, [Math.sin(a), random(-0.2, 0.6), Math.cos(a)], stage.note()); small.v = [small.v[0] * 0.5, small.v[1] * 0.5, small.v[2] * 0.5] }
    }
  }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, tone: number) {
    const { stage } = this, g = Math.min(1.4, this.gulp)
    // It fills its cheeks.
    Matrix.ScalingToRef(1 + 0.10 * g, 1 + 0.07 * g, 1 - 0.05 * g, part); part.multiplyToRef(frame, part); stage.crowd('bubble-fish').add(part, 1, 1, 1, tone)
    if (ready) stage.fx.air.draw('star', stage.fx.local(out([0, 0.24, -0.02], frame)), 0.024 + 0.008 * Math.sin(stage.now * 9), [0.5, 0.9, 1], 1, null, false, stage.now * 2)
  }
  private lit({ note }: Bubble) { const { song } = this.stage; return song.on * song.notes[note]! }
  drawAll() {
    const { party, song } = this.stage
    for (const bubble of this.bubbles.list) party.draw('bubble', bubble.at, bubble.radius * Math.min(1, 0.35 + bubble.age * 4) * (1 + (song.still ? 0 : 0.07 * song.low * song.on)), toneOf(bubble.note), [bubble.squash, 0.25 + 0.75 * this.lit(bubble), bubble.seed], 1, bubble.age)
  }
  clear() { this.bubbles.clear() }
}

type Night = { floor: DanceFloor; mirrors: Mirrors; seen: number; next: number }
export class PartyFloor implements Play {
  readonly nights = new Map<number, Night>()
  /** Squares that feet have played. */
  played = 0
  private tick = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.nights.size > 0 }
  fire(grip: Grip) { this.stage.toss(grip.side, 4.5, false) }
  special(grip: Grip) { this.stage.sound.charged(null); this.stage.toss(grip.side, 4.5, true); return true }
  step(seconds: number) {
    const { stage } = this, { song } = stage
    this.tick++
    for (const [id, night] of this.nights) {
      // Taken up again, it is gone at once.
      if (night.seen < this.tick - 2) { this.nights.delete(id); continue }
      const { floor, mirrors } = night, stepped = floor.step(seconds, stage.world, song, stage.feet)
      mirrors.step(floor.ball, song.still ? 0 : floor.turn, stage.world)
      if (stepped) { this.played++; const at: Vec3 = [floor.at[0] + stepped.x, stepped.y ?? floor.at[1], floor.at[2] + stepped.z]; stage.sound.ring(at, pitchOf(stepped.note), 0.6); stage.fx.air.ring(stage.fx.local(add(at, [0, 0.03, 0])), toneOf(stepped.note), 0.7, 0.4) }
      // A big night: confetti from its four corners when the song drops, and now and then without one.
      if (floor.big && floor.open && (song.moment || (night.next -= seconds) < 0)) { night.next = song.on > 0.3 ? 40 : 14; const r = FLOOR.square * FLOOR.across / 2; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) burst(stage, add(floor.at, [x * r * 0.8, 0.1, z * r * 0.8]), [-x * 0.18, 1, -z * 0.18], 45, 6.5, 0.22); stage.sound.pop(floor.at, 0.8) }
    }
  }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, tone: number, pad: Pad | null = null, open = 0) {
    const { stage } = this
    if (!pad) {
      // In a hand, by its handle, a little smaller.
      size.setAll(0.8); at3.copyFromFloats(0, -0.044, 0.126); Matrix.ComposeToRef(size, FLAT, at3, part); part.multiplyToRef(frame, part); stage.crowd('dancefloor').add(part, 1, 1, 1, tone)
      if (ready) stage.fx.air.draw('star', stage.fx.local(out([0, 0.14, 0.1], frame)), 0.03, [0.8, 0.5, 1], 1, null, false, stage.now * 2)
      return
    }
    let night = this.nights.get(pad.id)
    if (!night) { this.nights.set(pad.id, night = { floor: new DanceFloor(pad.at, stage.world, pad.mega), mirrors: new Mirrors(), seen: this.tick, next: 3 }); stage.sound.unfold(pad.at) }
    night.seen = this.tick
    size.setAll(1); at3.copyFromFloats(...pad.at); Matrix.ComposeToRef(size, FLAT, at3, part); stage.crowd('dancefloor').add(part, 1, 1, 1, tone)
    void open
  }
  drawAll() {
    const { stage } = this, { party, song } = stage, squares = stage.crowd('square')
    for (const { floor, mirrors } of this.nights.values()) {
      for (const square of floor.squares) {
        const k = floor.out(square)
        if (!k || square.y === null || square.y === undefined) continue
        const grown = k < 1 ? k * (1 + 0.5 * Math.sin(k * Math.PI)) : 1, l = 0.14 + 0.84 * square.level
        // Under the box it stands on, and pressed a little by whoever stands there.
        size.copyFromFloats(grown, 1, grown); at3.copyFromFloats(floor.at[0] + square.x, square.y + 0.05 - 0.02 * square.heat + 0.25 * Math.sin(k * Math.PI) * Number(k < 1), floor.at[2] + square.z); Quaternion.RotationYawPitchRollToRef(0, 0, (1 - k) * 2.6, turn)
        Matrix.ComposeToRef(size, turn, at3, part); const pale = 0.35 * square.heat; squares.add(part, (square.rgb[0] * (1 - pale) + pale) * l, (square.rgb[1] * (1 - pale) + pale) * l, (square.rgb[2] * (1 - pale) + pale) * l, 0)
      }
      const up = Math.min(1, Math.max(0, floor.age - 0.5) / 0.9), rise = up * up * (3 - 2 * up), ball: Vec3 = [floor.ball[0], floor.at[1] + 0.2 + (floor.ball[1] - floor.at[1] - 0.2) * rise + 0.03 * Math.sin(floor.age * 1.3), floor.ball[2]]
      size.setAll(FLOOR.ballSize * (0.2 + 0.8 * rise)); at3.copyFromFloats(...ball); Quaternion.RotationYawPitchRollToRef(floor.turn, 0, 0, turn); Matrix.ComposeToRef(size, turn, at3, part); stage.crowd('disco').add(part)
      if (rise < 1) continue
      const lit = Math.min(1, (floor.age - 1.4) * 1.2) * (0.55 + 0.35 * (song.soft || song.still ? 0.3 : song.big) * song.on)
      mirrors.spots.forEach((spot, i) => {
        if (!spot.at) return
        const tone = toneOf(spot.tone), far = Math.hypot(spot.at[0] - ball[0], spot.at[1] - ball[1], spot.at[2] - ball[2])
        party.draw('spot', spot.at, 0.10 + 0.035 * far, tone, spot.normal, lit)
        if (i % (floor.big ? 3 : 6) === 0 && !song.still) party.draw('beam', ball, 0.05 + 0.03 * far, tone, [spot.at[0] - ball[0], spot.at[1] - ball[1], spot.at[2] - ball[2]], (floor.big ? 0.30 : 0.16) * lit)
      })
      party.draw('core', ball, 0.5, [0.8, 0.8, 1], [0, 0, 0], 0.28 * lit)
    }
  }
  clear() { this.nights.clear() }
}

// The horde on its feet: how each of them moves, what flies when one is hit, and what is
// left of it. The rules are packages/toys/horde.ts. Nobody is hurt: teeth are flattened
// and peel off the floor, a jack goes up on its own spring, and gas goes where gas goes.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { FOES, Horde, middle } from '../../../packages/toys/horde.ts'
import type { Foe, FoeKind, HordeEvent } from '../../../packages/toys/horde.ts'
import type { ItemId } from '../../../packages/toys/items.ts'
import { JAW } from '../../../packages/toys/shapes.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { Rgb, Word } from './toyFx'
import type { Stage } from './toyStage'

type Gone = { kind: FoeKind; at: Vec3; yaw: number; age: number; way: Vec3; seed: number; /** Done by light: a heap, and two eyes. */ ash: boolean }
const COLORS: Readonly<Record<FoeKind, Rgb>> = { teeth: [0.86, 0.2, 0.28], jack: [0.4, 0.3, 0.7], gasbag: [0.62, 0.8, 0.2], boss: [0.86, 0.2, 0.28] }
/** Seconds that what is left of one lies about. */
const LEFT: Readonly<Record<FoeKind, number>> = { teeth: 1.5, jack: 1.3, gasbag: 1.5, boss: 2.4 }
const CRATE = 0.86
const body = new Matrix(), part = new Matrix(), bit = new Matrix(), size = Vector3.One(), at = Vector3.Zero(), turn = Quaternion.Identity(), tilt = Quaternion.Identity()

export class ToyHorde {
  readonly rules = new Horde()
  /** The weapon that this is being tried on: only its shots count. */
  weapon: ItemId = 'superball'
  /** What the last one came to, while it is still worth saying. */
  private readonly gone: Gone[] = []
  constructor(private readonly stage: Stage) {}
  get busy() { return this.rules.on || this.gone.length > 0 }
  hurt(by: ItemId, target: number, power: number, way: Vec3, trick: number): readonly HordeEvent[] {
    const { rules } = this, before = rules.score, events = rules.hit(target, power, way, trick)
    if (by !== this.weapon) rules.score = before
    this.tell(events, way, trick, by === this.weapon, by)
    return events
  }
  tell(events: readonly HordeEvent[], way: Vec3 = [0, 0, 1], trick = 1, counts = true, by: ItemId | null = null) {
    const { fx, sound } = this.stage
    for (const event of events) {
      if (event.kind === 'wave') sound.wave(event.wave, event.wave % 4 === 0)
      else if (event.kind === 'heart') sound.heart()
      else if (event.kind === 'arrives') { const p = middle(event.foe); fx.poof(p, COLORS[event.foe.kind], FOES[event.foe.kind].radius); if (event.foe.kind === 'boss') { fx.word('REFUND!', [p[0], p[1] + 1.3, p[2]], 0.8); sound.chomp(p) } }
      else if (event.kind === 'ouch') { sound.bonk(event.at, 0.5); if (Math.random() < 0.4) fx.word('BONK!', this.above(event.at, 0.3), 0.18) }
      else if (event.kind === 'bitten') {
        const p = middle(event.foe)
        sound.bitten(); fx.word('CHOMP!', p, 0.3); fx.air.boom(fx.local(p), 0.4, [1, 0.3, 0.3], false)
        this.stage.haptic('left', 1); this.stage.haptic('right', 1)
      } else if (event.kind === 'done') {
        const { foe, combo } = event, p = fx.local(event.at), tone = COLORS[foe.kind], big = FOES[foe.kind].radius
        sound.done(event.at, foe.kind, combo)
        this.gone.push({ kind: foe.kind, at: [...foe.at], yaw: foe.yaw, age: 0, way, seed: Math.random(), ash: by === 'laser' && foe.kind !== 'boss' })
        if (this.gone.length > 16) this.gone.shift()
        const word: Word = by === 'laser' && Math.random() < 0.6 ? 'CRISPY!' : trick >= 4 ? 'TRIPLE!' : trick === 3 ? 'DOUBLE!' : foe.kind === 'gasbag' ? 'PFFFT!' : foe.kind === 'jack' ? 'SPROING!' : foe.kind === 'boss' ? 'RECALLED!' : Math.random() < 0.5 ? 'SPLAT!' : 'CRUNCH!'
        fx.word(word, this.above(event.at, big + 0.25), foe.kind === 'boss' ? 0.9 : 0.24 + 0.03 * Math.min(6, combo) + (trick > 2 ? 0.08 : 0))
        fx.air.boom(p, foe.kind === 'boss' ? 2.4 : 0.35 + big, tone, false)
        if (foe.kind !== 'gasbag') fx.air.spray('ball', p, foe.kind === 'boss' ? 16 : 6, [0.96, 0.92, 0.8], 5, 0.03 + big * 0.05, 1.3, [0, 0.7, 0], { drag: 0.3 })
        if (!counts) continue
        fx.air.pillar([p[0], Math.max(0, p[1] - big), p[2]], combo % 5 === 0 ? [[1, 0.8, 0.2], [1, 0.3, 0.6], [0.3, 0.9, 1]] : [])
      }
    }
  }
  private above([x, y, z]: Vec3, up: number): Vec3 { return [x, y + up, z] }
  /** Called off, or lost: everybody who was still coming goes back where they came from. */
  scatter() { for (const foe of this.rules.foes) this.stage.fx.poof(middle(foe), COLORS[foe.kind], FOES[foe.kind].radius) }

  draw(seconds: number) {
    for (const foe of this.rules.foes) this.one(foe)
    for (let i = this.gone.length - 1; i >= 0; i--) { const one = this.gone[i]!; if ((one.age += seconds) > LEFT[one.kind]) this.gone.splice(i, 1); else this.rest(one) }
  }
  private frame([x, y, z]: Vec3, yaw: number, wide: number, high: number, lean = 0, roll = 0) {
    Quaternion.RotationYawPitchRollToRef(yaw, lean, roll, turn); size.copyFromFloats(wide, high, wide); at.copyFromFloats(x, y, z)
    Matrix.ComposeToRef(size, turn, at, body)
  }
  /** A pair of jaws, this far open; `body` is their frame, with their feet at nothing. */
  private jaws(open: number, tone: Rgb, flash: number, boss: boolean, shut = 1) {
    const { stage } = this
    bit.copyFrom(Matrix.TranslationToRef(0, 0.53, 0, part)).multiplyToRef(body, bit); stage.crowd('lower').add(bit, ...tone, flash)
    // The upper half is hinged at the back.
    Matrix.RotationXToRef(-open, part); part.setTranslationFromFloats(0, 0.53 + 0.17 * shut - 0.3 * Math.sin(open) * 0.4, 0); part.multiplyToRef(body, bit)
    stage.crowd('upper').add(bit, ...tone, flash)
    if (boss) stage.crowd('brow').add(bit, 1, 1, 1, flash)
  }
  private one(foe: Foe) {
    const { stage } = this, grown = Math.min(1, foe.age * 3.2), pop = grown < 1 ? grown * (1 + 0.5 * Math.sin(grown * Math.PI)) : 1, flash = foe.sore > 0.72 ? 0.9 : 0, shake = foe.sore * Math.sin(foe.age * 60) * 0.12
    if (foe.kind === 'teeth' || foe.kind === 'boss') {
      const boss = foe.kind === 'boss', scale = boss ? JAW.boss : JAW.teeth, up = Math.sin(foe.hop * Math.PI), flat = foe.hop < 0.12 ? 1 - foe.hop / 0.12 : 0
      this.frame([foe.at[0], foe.at[1] + up * (boss ? 0.35 : 0.2), foe.at[2]], foe.yaw + shake, scale * pop * (1 + 0.16 * flat), scale * pop * (1 - 0.24 * flat + 0.1 * up), -0.14 * up, shake)
      this.jaws(boss ? 0.2 + 0.28 * Math.abs(Math.sin(foe.age * 3.3)) : 0.08 + 0.42 * Math.abs(Math.sin(foe.age * 13 + foe.id)), boss ? [1, 0.92, 0.9] : foe.id % 3 ? [1, 1, 1] : [0.82, 0.95, 1.05], flash, boss)
    } else if (foe.kind === 'jack') {
      const up = Math.abs(Math.sin(foe.hop * Math.PI)), rock = Math.sin(foe.hop * Math.PI * 2) * 0.12
      this.frame([foe.at[0], foe.at[1] + up * 0.09, foe.at[2]], foe.yaw, CRATE * pop, CRATE * pop, 0, rock + shake)
      stage.crowd('crate').add(body, 1, 1, 1, flash)
      this.neck(0.3 + 0.2 * Math.sin(foe.age * 5 + foe.id), Math.sin(foe.age * 3.1) * 0.25, flash, 1)
    } else {
      const breathe = 1 + 0.05 * Math.sin(foe.age * 5 + foe.id)
      this.frame(foe.at, foe.yaw + shake, pop * breathe, pop / breathe, 0.1 * Math.sin(foe.age * 1.7), 0.14 * Math.sin(foe.age * 1.3 + foe.id))
      stage.crowd('gasbag').add(body, 1, 1, 1, flash)
    }
  }
  /** A jack's spring this long, and the head on it, leaning this far; `body` is the crate's frame. */
  private neck(length: number, lean: number, flash: number, wide: number) {
    const { stage } = this
    Quaternion.RotationYawPitchRollToRef(0, 0.12, lean, tilt); size.copyFromFloats(wide, length, wide); at.copyFromFloats(0, 0.5, 0)
    Matrix.ComposeToRef(size, tilt, at, part); part.multiplyToRef(body, bit); stage.crowd('spring').add(bit, 1, 1, 1, flash)
    const over = new Vector3(0, length, 0).applyRotationQuaternionInPlace(tilt); over.y += 0.5
    Matrix.ComposeToRef(Vector3.OneReadOnly, tilt, over, part); part.multiplyToRef(body, bit); stage.crowd('head').add(bit, 1, 1, 1, flash)
  }
  /** What is left of one: flat on the floor, gone up, or off round the room. */
  private rest({ kind, at: [x, y, z], yaw, age, way, seed, ash }: Gone) {
    if (ash) {
      // The heap comes down first, and the eyes look round for the rest of it, blink twice, and drop.
      const { stage } = this, big = FOES[kind].radius * 2.6, ground = kind === 'gasbag' ? Math.max(stage.world.under(x, z, y), y - age * age * 9) : y, end = Math.max(0, age - LEFT[kind] + 0.3) / 0.3, open = (age > 0.5 && age < 0.58) || (age > 0.8 && age < 0.88) ? 0.12 : 1
      this.frame([x, ground, z], yaw, big * (1 - end * 0.6), big * Math.min(1, age * 7) * (1 - end)); stage.crowd('ash').add(body, 1, 1, 1, age < 0.05 ? 1 : 0)
      this.frame([x, ground + big * 0.2 * (1 - open) - big * 0.2 * end, z], yaw + Math.sin(age * 5) * 0.4, big, big * open); stage.crowd('ash-eyes').add(body, 1, 1, 1, 0)
      if (Math.random() < 0.15) stage.fx.air.puff(stage.fx.local([x, ground + 0.15, z]), [0.4, 0.37, 0.46], 0.05, 0.5)
      return
    }
    const { stage } = this, left = 1 - age / LEFT[kind], shrink = Math.min(1, left * 5)
    if (kind === 'teeth' || kind === 'boss') {
      const scale = kind === 'boss' ? JAW.boss : JAW.teeth, hit = Math.min(1, age * 14), high = 1 - 0.93 * hit, wide = 1 + 0.75 * hit * (1 + 0.12 * Math.sin(age * 40) * Math.exp(-age * 9)), peel = Math.max(0, age - LEFT[kind] * 0.72) * 2.2
      this.frame([x, y + 0.012 + peel, z], yaw + seed + peel * 3, scale * wide * shrink, scale * high * shrink, peel * 0.6, peel)
      this.jaws(0, [1, 1, 1], age < 0.06 ? 1 : 0, kind === 'boss', 1 - 0.8 * hit)
    } else if (kind === 'jack') {
      const up = Math.sin(Math.min(1, age * 1.5) * Math.PI * 0.5), sway = Math.sin(age * 26) * 0.4 * Math.exp(-age * 2.4)
      this.frame([x, y, z], yaw, CRATE * (1 + 0.35 * up) * shrink, CRATE * (1 - 0.8 * up) * shrink)
      stage.crowd('crate').add(body, 1, 1, 1, age < 0.06 ? 1 : 0)
      this.frame([x, y - 0.3, z], yaw, CRATE * shrink, CRATE * shrink)
      this.neck(0.4 + 2 * up, sway, 0, 1 - 0.3 * up)
    } else {
      // Loops, smaller and smaller, until there is only a sad bit of rubber.
      const fly = age * 9, r = 0.35 + age * 0.8, p: Vec3 = [x + way[0] * age * 1.6 + Math.sin(fly + seed * 6) * r, y + 0.2 + Math.sin(fly * 1.7) * 0.4 + age * 0.9, z + way[2] * age * 1.6 + Math.cos(fly + seed * 6) * r], thin = Math.max(0.12, left)
      this.frame(p, fly * 2, thin * 0.8, thin, fly * 1.3, fly)
      stage.crowd('gasbag').add(body, 1, 1, 1, 0)
      if (Math.random() < 0.5) stage.fx.air.puff(stage.fx.local(p), [0.72, 0.85, 0.3], 0.07 * left + 0.03, 0.4)
    }
  }
  clear() { this.gone.length = 0 }
}

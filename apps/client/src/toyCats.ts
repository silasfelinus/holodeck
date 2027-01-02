// The cat bazooka in the hand, and its cats wherever they have got to. The next one is
// already looking out of the barrel. The rules, by which nothing can happen to a cat, are
// packages/toys/cats.ts.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { COATS, Cats } from '../../../packages/toys/cats.ts'
import type { Cat } from '../../../packages/toys/cats.ts'
import { BAZOOKA, CAT } from '../../../packages/toys/shapes.ts'
import { overPad } from '../../../packages/toys/springs.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { rgb } from './toyFx'
import type { Rgb } from './toyFx'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

const TONES = COATS.map(rgb)
/** A little larger than life. */
const BIG = 1.35
const body = new Matrix(), part = new Matrix(), limb = new Matrix(), size = Vector3.One(), at = Vector3.Zero(), turn = Quaternion.Identity(), roll = Quaternion.Identity(), middle = Vector3.Zero()

export class ToyCats implements Play {
  readonly cats = new Cats((Date.now() & 0xffff) + 3)
  private peek = 1
  private floor = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.cats.out > 0 }
  fire(grip: Grip) {
    const { fx, sound } = this.stage, from = out(BAZOOKA.muzzle, grip.frame), cat = this.cats.fire(from, [grip.way[0], grip.way[1] + 0.09, grip.way[2]], grip.carried)
    if (!cat) { sound.empty(from); return }
    this.peek = 0
    sound.pomf(from); sound.meow(from, 1 + cat.id * 0.05); this.stage.haptic(grip.side, 0.8)
    const mouth = fx.local(from)
    fx.air.ring(mouth, [1, 0.95, 0.85], 0.5, 0.25, grip.way)
    for (let i = 0; i < 4; i++) fx.air.puff(mouth, [0.95, 0.9, 0.84], 0.07, 0.45, [grip.way[0] * (1 + i * 0.6), 0.3 + grip.way[1], grip.way[2] * (1 + i * 0.6)])
  }
  /** Everybody who is in, at once. */
  special(grip: Grip) {
    const many = this.cats.in, { fx, sound } = this.stage, from = out(BAZOOKA.muzzle, grip.frame)
    if (!many) return false
    const side: Vec3 = [grip.way[2], 0, -grip.way[0]]
    for (let i = 0; i < many; i++) { const a = many > 1 ? (i / (many - 1) - 0.5) * 0.95 : 0, up = 0.12 + (i % 3) * 0.1; this.cats.fire(from, [grip.way[0] + side[0] * a, grip.way[1] + up, grip.way[2] + side[2] * a], grip.carried, true); sound.meow(from, 0.8 + i * 0.09, i * 0.06) }
    this.peek = 0
    sound.pomf(from); sound.bigLaunch(from); this.stage.haptic(grip.side, 1)
    fx.word('MEOW!', from, 0.42); fx.air.boom(fx.local(from), 0.6, [1, 0.8, 0.3], false)
    return true
  }
  step(seconds: number) {
    const { stage } = this, { fx, sound } = stage, home = stage.home('cat')
    this.peek = Math.min(1, this.peek + seconds * 2.4); this.floor = stage.floor
    for (const event of this.cats.step(seconds, stage.world, stage.targets(), home, this.floor)) {
      const p = fx.local(event.at), { cat } = event
      const pad = event.kind === 'feet' ? stage.pads.find(one => overPad(one, event.at[0], event.at[2])) : null
      // On all four feet onto a trampoline: again.
      if (pad) { cat.does = 'fly'; cat.since = 0; cat.at[1] += 0.2; cat.v = [Math.sin(cat.yaw) * 2, 7.4, Math.cos(cat.yaw) * 2]; pad.press = 0.7; sound.sproing(event.at, 0.4); sound.meow(event.at, 1.3) }
      else if (event.kind === 'feet') { sound.paws(event.at); fx.air.puff(p, [0.85, 0.8, 0.75], 0.07, 0.35) }
      else if (event.kind === 'bounce') { sound.paws(event.at); fx.air.ring(p, TONES[cat.id]!, 0.3, 0.2) }
      else if (event.kind === 'meow') sound.meow(event.at, 1 + cat.id * 0.05)
      else if (event.kind === 'home') { sound.plop(event.at); fx.air.ring(p, [1, 0.95, 0.8], 0.25, 0.2) }
      else if (event.kind === 'off') sound.meow(event.at, 1.25)
      else if ('target' in event) {
        stage.hurt('cat', event.target, event.power, event.way, event.kind === 'grab' ? 2 : 1, event.at)
        if (event.kind === 'grab') { sound.meow(event.at, 0.75); fx.word('MEOW!', [event.at[0], event.at[1] + 0.35, event.at[2]], 0.24) }
        else sound.scratch(event.at)
        for (let i = 0; i < 3; i++) fx.air.spray('streak', p, 1, [1, 1, 0.9], 3, 0.02, 0.18, [event.way[2], 0.4, -event.way[0]], { long: 0.09 })
      }
    }
  }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, tone: number) {
    const { stage } = this
    stage.crowd('cat').add(frame, 1, 1, 1, tone)
    const next = this.cats.list.find(cat => cat.does === 'in')
    if (next) {
      // Head out, having a look about.
      const up = this.peek * this.peek * (3 - 2 * this.peek), small = 0.78, look = Math.sin(stage.now * 1.3 + next.id) * 0.35 * up
      size.setAll(small); Quaternion.RotationYawPitchRollToRef(look, 0.06 * Math.sin(stage.now * 2.1), 0, turn); at.copyFromFloats(0, BAZOOKA.muzzle[1] - 0.225 * small, BAZOOKA.muzzle[2] - 0.13 * small - 0.02 - (1 - up) * 0.2)
      Matrix.ComposeToRef(size, turn, at, part); part.multiplyToRef(frame, part)
      const [r, g, b] = TONES[next.id]!
      stage.crowd('cat-coat').add(part, r, g, b, tone); stage.crowd('cat-face').add(part, 1, 1, 1, tone)
    }
    if (ready) stage.fx.air.draw('star', stage.fx.local(out([0, 0.255, -0.02], frame)), 0.03 + 0.01 * Math.sin(stage.now * 9), [1, 0.8, 0.3], 1, null, false, stage.now * 2)
  }
  drawAll() { for (const cat of this.cats.list) if (cat.does !== 'in') this.one(cat) }
  private one(cat: Cat) {
    const { stage } = this, tone = TONES[cat.id]!, pace = cat.out * 11, grown = Math.min(1, 0.45 + cat.out * 5) * BIG
    let long = 1, high = 1, legs = 0, spread = 0, lift = 0, tail = Math.sin(cat.out * 3 + cat.id) * 0.25
    if (cat.does === 'fly') { long = 1.12; spread = 0.75; tail = Math.sin(cat.out * 16) * 0.5 }
    else if (cat.does === 'land') { const k = Math.min(1, cat.since / 0.28); high = 0.6 + 0.4 * Math.sin(k * Math.PI / 2); long = 1.25 - 0.25 * k; spread = 0.5 * (1 - k) }
    else if (cat.does === 'walk') { legs = Math.sin(pace) * 0.5; lift = Math.abs(Math.sin(pace)) * 0.012 }
    else if (cat.does === 'ride') { legs = Math.sin(cat.since * 40) * 0.6; lift = Math.abs(Math.sin(cat.since * 20)) * 0.05 }
    else if (cat.does === 'hop') { long = 1.15; spread = 0.6 }
    const flash = cat.star && cat.does !== 'walk' ? 0.14 + 0.1 * Math.sin(cat.out * 25) : 0
    // It turns over round its own middle, and stands on nothing.
    Quaternion.RotationYawPitchRollToRef(cat.yaw, cat.does === 'hop' ? -0.5 : 0, 0, turn); Quaternion.RotationYawPitchRollToRef(0, cat.does === 'fly' ? -cat.roll : 0, 0, roll); turn.multiplyInPlace(roll)
    const w = grown / Math.sqrt(long * high)
    size.copyFromFloats(w, grown * high, grown * long); middle.copyFromFloats(0, -0.17 * grown, 0).applyRotationQuaternionInPlace(turn)
    const flying = cat.does === 'fly'
    at.copyFromFloats(cat.at[0] + (flying ? middle.x : 0), cat.at[1] + lift + (flying ? middle.y : 0), cat.at[2] + (flying ? middle.z : 0))
    Matrix.ComposeToRef(size, turn, at, body)
    stage.crowd('cat-coat').add(body, ...tone, flash); stage.crowd('cat-face').add(body, 1, 1, 1, flash)
    this.limbs('cat-left', legs + spread, tone, flash); this.limbs('cat-right', -legs + spread * 0.6, tone, flash)
    Matrix.RotationYawPitchRollToRef(tail, cat.does === 'fly' ? -0.7 : 0.1 * Math.sin(cat.out * 2.3), 0, limb); limb.setTranslationFromFloats(...CAT.tail)
    limb.multiplyToRef(body, part); stage.crowd('cat-tail').add(part, ...tone, flash)
    if (cat.star && flying && Math.random() < 0.6) stage.fx.air.spray('star', stage.fx.local(cat.at), 1, tone, 0.6, 0.03, 0.4, null, { falls: 1, spin: 4 })
  }
  private limbs(name: 'cat-left' | 'cat-right', swing: number, tone: Rgb, flash: number) {
    Matrix.RotationXToRef(swing, limb); limb.setTranslationFromFloats(...CAT.hips)
    limb.multiplyToRef(body, part); this.stage.crowd(name).add(part, ...tone, flash)
  }
  solids() { return this.cats.solids() }
  clear() { for (const cat of this.cats.list) if (cat.does !== 'in') this.stage.fx.poof(cat.at, TONES[cat.id]!, 0.14); this.cats.clear() }
}

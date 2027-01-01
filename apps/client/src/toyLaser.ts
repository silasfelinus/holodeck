// The laser gun in the hand. Light is there at once, so all there is to draw is where it
// has just been: a line that fades, sparks where it turned, and whoever was in the way.
// The rules are packages/toys/laser.ts.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { DISCO, Disco, shine } from '../../../packages/toys/laser.ts'
import type { Beam } from '../../../packages/toys/laser.ts'
import { RAY } from '../../../packages/toys/shapes.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { Rgb } from './toyFx'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

const TONES: readonly Rgb[] = [[0.36, 1, 0.62], [1, 0.35, 0.75], [0.35, 0.8, 1], [1, 0.82, 0.25]]
/** Seconds a line is still seen. */
const FADES = 0.13
const part = new Matrix(), size = Vector3.One(), at = Vector3.Zero(), turn = Quaternion.Identity()

export class ToyLaser implements Play {
  private readonly lines: { from: Vec3; to: Vec3; age: number; tone: Rgb; wide: number }[] = []
  private readonly discos: Disco[] = []
  private hum = 0
  private shots = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.lines.length > 0 || this.discos.length > 0 }
  fire(grip: Grip) {
    const { stage } = this, from = out(RAY.muzzle, grip.frame), tone = TONES[this.shots++ % 2]!
    this.hum = 1
    const beam = shine(from, grip.way, stage.world, stage.targets())
    this.show(beam, tone, 0.02 + 0.012 * grip.warm)
    const impact = beam.turns[0]
    if (impact) stage.arRayImpact?.(impact.at, impact.normal)
    stage.sound.zap(from, grip.warm); stage.haptic(grip.side, 0.3)
    const mouth = stage.fx.local(from)
    stage.fx.air.glow(mouth, tone, 0.16, 0.1); stage.fx.air.ring(mouth, tone, 0.14, 0.13, grip.way)
  }
  special(grip: Grip) {
    const from = out(RAY.muzzle, grip.frame), { fx, sound } = this.stage
    this.discos.push(new Disco(from, grip.way, Math.floor(Math.random() * 1e6)))
    if (this.discos.length > 2) this.discos.shift()
    sound.disco(from); this.stage.haptic(grip.side, 1); fx.word('ZZZAP!', [from[0], from[1] + 0.2, from[2]], 0.2); fx.air.boom(fx.local(from), 0.35, [1, 0.6, 0.95], false)
    return true
  }
  private show(beam: Beam, tone: Rgb, wide: number) {
    const { stage } = this, { fx } = stage
    for (const { from, to } of beam.legs) this.lines.push({ from, to, age: 0, tone, wide })
    while (this.lines.length > 80) this.lines.shift()
    for (const { at: spot, normal } of beam.turns) { const p = fx.local(spot); fx.air.spray('streak', p, 3, tone, 4, 0.016, 0.2, normal, { long: 0.05 }); fx.air.ring(p, tone, 0.16, 0.18, normal) }
    for (const hit of beam.hits) { stage.hurt('laser', hit.target, 1, hit.way, hit.trick, hit.at); fx.air.smack(fx.local(hit.at), tone, 16) }
    if (beam.turns.length) stage.sound.ping(beam.turns[0]!.at)
  }
  step(seconds: number) {
    const { stage } = this
    this.hum = Math.max(0, this.hum - seconds * 5)
    for (let i = this.lines.length - 1; i >= 0; i--) if ((this.lines[i]!.age += seconds) > FADES) this.lines.splice(i, 1)
    for (let i = this.discos.length - 1; i >= 0; i--) {
      const disco = this.discos[i]!
      for (const beam of disco.step(seconds, stage.world, stage.targets())) { this.show(beam, TONES[Math.floor(Math.random() * TONES.length)]!, 0.024); stage.sound.zap(disco.at, 0.5 + Math.random() * 0.5) }
      if (!disco.over) continue
      this.discos.splice(i, 1); const p = stage.fx.local(disco.at)
      stage.fx.word('POP!', disco.at, 0.35); stage.fx.air.boom(p, 0.7, [0.8, 0.9, 1], false); stage.fx.air.spray('ball', p, 10, [0.85, 0.93, 1], 5, 0.04, 1.1, [0, 0.6, 0]); stage.sound.hiss(disco.at, 0.3, 5000, 400, 0.5)
    }
  }
  draw(frame: Matrix, kick: number, warm: number, ready: boolean, tone: number) {
    const { stage } = this
    stage.crowd('laser').add(frame, 1 + warm * 0.2, 1, 1, tone)
    // The rings breathe, and jump to the front with a shot.
    const wide = 1 + 0.12 * this.hum + 0.05 * Math.sin(stage.now * (6 + 20 * warm)), slip = this.hum * 0.03
    Matrix.ScalingToRef(wide, wide, 1, part); part.setTranslationFromFloats(0, RAY.muzzle[1] * (1 - wide), slip)
    part.multiplyToRef(frame, part); stage.crowd('laser-rings').add(part, 1, 1 - 0.4 * warm, 1, tone)
    if (ready) stage.fx.air.draw('star', stage.fx.local(out([0, 0.16, -0.03], frame)), 0.03 + 0.01 * Math.sin(stage.now * 9), [1, 0.6, 0.95], 1, null, false, stage.now * 2)
    void kick
  }
  drawAll() {
    const { fx } = this.stage
    for (const { from, to, age, tone, wide } of this.lines) {
      const k = 1 - age / FADES, a = fx.local(from), way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], b: Vec3 = [a[0] + way[0], a[1] + way[1], a[2] + way[2]], back: Vec3 = [-way[0], -way[1], -way[2]]
      // Drawn from both ends, since a streak is thin where it begins.
      fx.air.draw('streak', a, wide * k, tone, 1.5 * k, way); fx.air.draw('streak', b, wide * k, tone, 1.5 * k, back)
    }
    for (const disco of this.discos) {
      const grown = Math.min(1, disco.age * 4) * DISCO.wide, end = DISCO.seconds - disco.age, shake = end < 0.7 ? 1 + 0.12 * Math.sin(disco.age * 70) : 1
      size.setAll(grown * shake); at.copyFromFloats(...disco.at); Quaternion.RotationYawPitchRollToRef(disco.turn, 0, 0, turn)
      Matrix.ComposeToRef(size, turn, at, part); this.stage.crowd('disco').add(part, 1, 1, 1, end < 0.7 && Math.sin(disco.age * 40) > 0 ? 0.5 : 0)
      for (let i = 0; i < 5; i++) { const a = disco.turn + i * 1.257, p = fx.local(disco.at); fx.air.draw('streak', p, 0.1, TONES[i % 4]!, 0.35, [Math.sin(a) * 1.6, Math.cos(a * 1.7) * 0.8, Math.cos(a) * 1.6]) }
    }
  }
  clear() { this.lines.length = this.discos.length = 0 }
}

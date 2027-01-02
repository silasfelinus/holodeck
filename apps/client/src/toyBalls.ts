// The superball launcher in the hand: a trigger that never tires, a crank that spins
// with it, and balls that ring a note higher and hit harder with every wall. Its special
// is one ball the size of a table. The balls themselves are packages/toys/balls.ts.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { Balls, HUES } from '../../../packages/toys/balls.ts'
import type { Ball } from '../../../packages/toys/balls.ts'
import { SUPERBALL } from '../../../packages/toys/shapes.ts'
import { long } from '../../../packages/toys/world.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { rgb } from './toyFx'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

const TONES = HUES.map(rgb), MID = SUPERBALL.muzzle[1], BEGINS = 0.1
const part = new Matrix(), spin = new Matrix(), size = Vector3.One(), at = Vector3.Zero(), way = Vector3.Zero(), turn = Quaternion.Identity(), over = Vector3.Zero()

export class ToyBalls implements Play {
  readonly balls = new Balls((Date.now() & 0xffff) + 1)
  private crank = 0
  private swell = 0
  constructor(private readonly stage: Stage) {}
  get busy() { return this.balls.list.length > 0 }
  fire(grip: Grip) {
    const { fx, sound } = this.stage, from = out([0, MID, 0.3], grip.frame), ball = this.balls.shoot(from, grip.way, [grip.carried[0] * 0.5, grip.carried[1] * 0.5, grip.carried[2] * 0.5]), tone = TONES[ball.hue]!
    // A wall right in front of the barrel: it starts on this side of it.
    this.tuck(ball, grip)
    this.crank += 1.9; this.swell = 1
    sound.launch(from, grip.warm); this.stage.haptic(grip.side, 0.35)
    const mouth = fx.local(out(SUPERBALL.muzzle, grip.frame))
    fx.air.ring(mouth, tone, 0.16, 0.16, grip.way); fx.air.spray('star', mouth, 2, tone, 3, 0.025, 0.25, grip.way, { falls: 1, spin: 4 })
  }
  special(grip: Grip) {
    const { fx, sound } = this.stage, from = out([0, MID, 0.45], grip.frame), ball = this.balls.shoot(from, grip.way, grip.carried, true), mouth = fx.local(from)
    this.tuck(ball, grip)
    this.swell = 2.6; this.crank += 9
    sound.bigLaunch(from); this.stage.haptic(grip.side, 1)
    fx.word('KA-BOING!', from, 0.3); fx.air.boom(mouth, 0.5, TONES[ball.hue]!, false)
    for (let i = 0; i < 5; i++) fx.air.puff(mouth, [0.95, 0.9, 0.85], 0.13, 0.7, [grip.way[0] * (1 + i), 0.5 + grip.way[1] * (1 + i), grip.way[2] * (1 + i)])
    return true
  }
  private tuck(ball: Ball, { at: hand }: Grip) {
    const wall = this.stage.world.trace([hand.x, hand.y, hand.z], ball.at, Math.min(0.2, ball.radius))
    if (wall) ball.at = [wall.point[0] + wall.normal[0] * 0.01, wall.point[1] + wall.normal[1] * 0.01, wall.point[2] + wall.normal[2] * 0.01]
  }
  step(seconds: number) {
    const { stage } = this, { fx, sound } = stage
    this.swell = Math.max(0, this.swell - seconds * 9)
    for (const event of this.balls.step(seconds, stage.world, stage.targets())) {
      const p = fx.local(event.at)
      if (event.kind === 'bounce') {
        const { ball, normal, speed } = event, tone = TONES[ball.hue]!, hard = Math.min(1, speed / 18)
        sound.bounce(event.at, ball.bounces, ball.big, hard)
        if (ball.big) { fx.air.ring(p, tone, 2.4, 0.4, normal); fx.word('BOING!', event.at, 0.4); for (let i = 0; i < 6; i++) { const a = i * 1.05; fx.air.puff([p[0] + Math.sin(a) * 0.4 * (1 - Math.abs(normal[0])), p[1] + 0.05 + Math.cos(a) * 0.4 * (1 - Math.abs(normal[1])), p[2] + Math.sin(a) * 0.4 * (1 - Math.abs(normal[2]))], [0.8, 0.74, 0.7], 0.2, 0.5) } }
        else if (hard > 0.25) { fx.air.ring(p, tone, 0.2 + 0.05 * ball.bounces, 0.2, normal); if (ball.bounces >= 2) fx.air.spray('streak', p, 2 + Math.min(5, ball.bounces), tone, 4, 0.02, 0.22, normal, { long: 0.05 }); if (ball.bounces >= 3 && Math.random() < 0.2) fx.word('BOING!', event.at, 0.11 + 0.012 * ball.bounces) }
      } else if (event.kind === 'hit') {
        stage.hurt('superball', event.target, event.power, event.way, Math.min(6, event.ball.big ? 1 : 1 + event.ball.bounces), event.at)
        fx.air.smack(p, TONES[event.ball.hue]!, 14 + event.power * 5)
      } else if (event.big) { fx.air.boom(p, 1.4, TONES[event.hue]!, false); fx.word('POP!', event.at, 0.5); sound.hiss(event.at, 0.4, 3000, 200, 0.6); sound.note(event.at, 260, 0.3, 0.4, 'square', 0.3) }
      else { fx.air.puff(p, TONES[event.hue]!, 0.05, 0.3); sound.note(event.at, 880, 0.05, 0.1, 'square', 0.5) }
    }
  }
  draw(frame: Matrix, kick: number, warm: number, ready: boolean, tone: number) {
    const { stage } = this, flash = tone, swell = Math.min(1.6, this.swell)
    stage.crowd('superball').add(frame, 1, 1, 1, flash)
    // The barrel swells as one goes through, and shortens as it kicks.
    const wide = 1 + swell * 0.2, short = 1 - kick * 0.16 + swell * 0.05
    Matrix.ScalingToRef(wide, wide, short, part); part.setTranslationFromFloats(0, MID * (1 - wide), BEGINS * (1 - short))
    part.multiplyToRef(frame, part)
    stage.crowd('superball-barrel').add(part, 1 + warm * 0.25, 1 + warm * 0.12, 1, flash)
    Matrix.RotationXToRef(this.crank, spin); spin.setTranslationFromFloats(...SUPERBALL.axle)
    spin.multiplyToRef(frame, part); stage.crowd('superball-crank').add(part, 1, 1, 1, flash)
    if (ready) { const knob = stage.fx.local(out([0, 0.295, 0.01], frame)), beat = 0.5 + 0.5 * Math.sin(stage.now * 9); stage.fx.air.draw('glow', knob, 0.06 + 0.04 * beat, [1, 0.8, 0.3], 0.9); stage.fx.air.draw('star', knob, 0.026 + 0.012 * beat, [1, 0.75, 0.2], 1, null, false, stage.now * 2) }
  }
  drawAll() {
    const { fx } = this.stage, crowd = this.stage.crowd('rubber')
    for (const ball of this.balls.list) {
      const tone = TONES[ball.hue]!, fast = long(ball.v), flat = ball.squash
      // Flat against what it hit, and drawn out along its way when it is fast.
      const axis: Vec3 = flat > 0.05 ? ball.against : [ball.v[0] / (fast || 1), ball.v[1] / (fast || 1), ball.v[2] / (fast || 1)], along = flat > 0.05 ? 1 - 0.55 * flat : 1 + Math.min(0.5, fast * 0.016), across = 1 / Math.sqrt(along), wobble = ball.big ? 1 + 0.05 * Math.sin(ball.age * 21) : 1
      way.copyFromFloats(...axis); over.copyFromFloats(0, 1, 0); if (Math.abs(way.y) > 0.95) over.copyFromFloats(1, 0, 0)
      Quaternion.FromLookDirectionLHToRef(way, over, turn)
      const r = ball.radius * Math.min(1, 0.4 + ball.age * 6)
      size.copyFromFloats(r * across * wobble, r * across / wobble, r * along); at.copyFromFloats(...ball.at)
      Matrix.ComposeToRef(size, turn, at, part)
      crowd.add(part, tone[0], tone[1], tone[2], 0)
      if (fast > 5) { const p = fx.local(ball.at), k = ball.big ? 0.05 : 0.03 + 0.004 * ball.bounces; fx.air.draw('streak', [p[0] - ball.v[0] * k, p[1] - ball.v[1] * k, p[2] - ball.v[2] * k], ball.radius * 0.9, tone, 0.5 + 0.06 * ball.bounces, [ball.v[0] * k, ball.v[1] * k, ball.v[2] * k]) }
    }
  }
  solids() { return this.balls.solids() }
  clear() { this.balls.clear() }
}

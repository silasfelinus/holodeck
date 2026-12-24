// The trampoline: a third of its size and on edge in a hand, thrown down by the trigger,
// and open where it comes to rest. Who bounces on it, and how high, is toyBox.ts and
// packages/toys/springs.ts; here is how it looks and gives.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { CANVAS } from '../../../packages/toys/shapes.ts'
import type { Pad } from '../../../packages/toys/springs.ts'
import type { Grip, Play, Stage } from './toyStage'

/** How large it is in a hand. */
const FOLDED = 0.22
const part = new Matrix(), mat = new Matrix(), size = Vector3.One(), at = Vector3.Zero(), turn = Quaternion.Identity(), EDGE = Quaternion.RotationYawPitchRoll(0, Math.PI / 2, 0)

export class ToySprings implements Play {
  readonly busy = false
  constructor(private readonly stage: Stage) {}
  fire(grip: Grip) { this.stage.toss(grip.side, 6.5, false) }
  special(grip: Grip) { const { sound, fx } = this.stage; sound.charged(null); fx.word('SPROING!', [grip.at.x, grip.at.y + 0.2, grip.at.z], 0.24); this.stage.toss(grip.side, 6.5, true); return true }
  step(seconds: number) { for (const pad of this.stage.pads) pad.press = Math.max(0, pad.press - seconds * 2.6) }
  draw(frame: Matrix, _kick: number, _warm: number, ready: boolean, tone: number, pad: Pad | null = null, open = 0) {
    const { stage } = this
    if (!pad) {
      size.setAll(FOLDED); at.copyFromFloats(0, 0.06, 0.16); at.z -= CANVAS * FOLDED
      Matrix.ComposeToRef(size, EDGE, at, part); part.multiplyToRef(frame, part)
      stage.crowd('trampoline').add(part, 1, 1, 1, tone)
      Matrix.TranslationToRef(0, CANVAS, 0, mat); mat.multiplyToRef(part, mat); stage.crowd('trampoline-mat').add(mat, 1, 1, 1, tone)
      if (ready) stage.fx.air.draw('star', stage.fx.local([frame.m[12]!, frame.m[13]! + 0.34, frame.m[14]!]), 0.03 + 0.01 * Math.sin(stage.now * 9), [1, 0.8, 0.3], 1, null, false, stage.now * 2)
      return
    }
    // It springs open too far and comes back, and shivers when somebody has just left.
    const wide = FOLDED + (1 - FOLDED) * (open < 1 ? open * (1 + 0.55 * Math.sin(open * Math.PI)) : 1), shiver = pad.press * Math.sin(pad.press * 34)
    size.copyFromFloats(wide, wide * (1 - 0.05 * Math.abs(shiver)), wide); at.copyFromFloats(...pad.at); Quaternion.RotationYawPitchRollToRef(pad.id, 0, 0, turn)
    Matrix.ComposeToRef(size, turn, at, part)
    stage.crowd('trampoline').add(part, 1, 1, 1, tone)
    Matrix.ScalingToRef(1, 1 + shiver * 3.4, 1, mat); mat.setTranslationFromFloats(0, CANVAS, 0); mat.multiplyToRef(part, mat)
    stage.crowd('trampoline-mat').add(mat, 1, 1, 1, pad.mega ? 0.3 + 0.25 * Math.sin(stage.now * 12) : tone)
    if (pad.mega && Math.random() < 0.25) stage.fx.air.spray('star', stage.fx.local([pad.at[0] + (Math.random() - 0.5) * 1.4, pad.at[1] + CANVAS, pad.at[2] + (Math.random() - 0.5) * 1.4]), 1, [1, 0.8, 0.3], 1.4, 0.035, 0.5, [0, 1, 0], { falls: 1 })
  }
  drawAll() {}
  clear() {}
}

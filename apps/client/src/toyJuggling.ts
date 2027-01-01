import { Matrix } from '@babylonjs/core'
import { JUGGLING, type JugglingId } from '../../../packages/toys/jugglingKit.ts'
import type { Pad } from '../../../packages/toys/springs.ts'
import type { Grip, Play, Stage } from './toyStage'

const position = new Matrix()

/** Renders a held prop at its grip; loose props are already located at their centre. */
export class ToyJuggling implements Play {
  readonly busy = false
  constructor(private readonly stage: Stage, private readonly id: JugglingId) {}
  fire(grip: Grip) { this.stage.toss(grip.side, 0.85, false) }
  special() { return false }
  step() {}
  draw(frame: Matrix, _kick: number, _warm: number, _ready: boolean, tone: number, loose?: Pad | null) {
    if (loose === undefined) {
      const [x, y, z] = JUGGLING[this.id].gripToCenter
      Matrix.TranslationToRef(x, y, z, position)
      position.multiplyToRef(frame, position)
    }
    this.stage.crowd(this.id).add(loose === undefined ? position : frame, 1, 1, 1, tone)
  }
  drawAll() {}
  clear() {}
}

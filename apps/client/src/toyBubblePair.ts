import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { BUBBLE_NOZZLE, BUBBLE_VENT } from '../../../packages/toys/bubbleShapes.ts'
import { BubbleToys } from '../../../packages/toys/bubbleToys.ts'
import { toneOf } from '../../../packages/toys/song.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { Grip, Play, Stage } from './toyStage'
import { out } from './toyStage'

export class BubbleMachine implements Play {
  readonly toys = new BubbleToys(Date.now() & 0xffff)
  private readonly frame = new Matrix()
  private readonly pos = Vector3.Zero()
  private readonly size = Vector3.One()
  private readonly turn = Quaternion.Identity()
  constructor(private readonly stage: Stage, private readonly still: boolean) {}
  get gentle() { return this.still || this.stage.song.still }
  get busy() { return !!this.toys.placed || this.toys.bubbles.list.length > 0 }
  fire() {}
  special() { return false }
  draw() {}
  clear() { this.toys.clear() }
  step(dt: number) {
    if (!this.busy) return
    const { stage, toys } = this, { placed } = toys
    let nozzle: Vec3 | null = null
    if (placed && stage.feet && Math.hypot(stage.feet[0] - placed.at[0], stage.feet[1] - placed.at[1], stage.feet[2] - placed.at[2]) < 22) {
      this.pos.copyFromFloats(...placed.at)
      Quaternion.RotationYawPitchRollToRef(placed.yaw, 0, 0, this.turn)
      Matrix.ComposeToRef(this.size, this.turn, this.pos, this.frame)
      stage.crowd('bubble-machine').add(this.frame)
      nozzle = out(BUBBLE_VENT, this.frame)
      if (placed.on) stage.party.draw('core', out([0, 0.19, 0.17], this.frame), 0.031, [0.54, 1, 0.68], [0, 0, 0], 0.75)
    }
    toys.step(dt, this.gentle, stage.world, nozzle, () => stage.note(), toys.bubbles.list.length ? stage.touches() : [])
  }
  drawAll() {
    for (const bubble of this.toys.bubbles.list) this.stage.party.draw('bubble', bubble.at,
      bubble.radius * Math.min(1, 0.45 + bubble.age * 3.6), toneOf(bubble.note),
      [bubble.squash, 0.65, bubble.seed], Math.min(1, (bubble.lives - bubble.age) * 2), bubble.age)
  }
}
export class BubbleGun implements Play {
  constructor(private readonly stage: Stage, private readonly machine: BubbleMachine) {}
  get busy() { return false }
  step() {}
  clear() {}
  special() { return false }
  drawAll() {}
  fire(grip: Grip) {
    const { stage } = this
    this.machine.toys.blow(out(BUBBLE_NOZZLE, grip.frame), grip.way, stage.note(), this.machine.gentle, stage.world, [grip.at.x, grip.at.y, grip.at.z])
  }
  draw(frame: Matrix, _kick: number, _warm: number, _ready: boolean, tone: number) {
    this.stage.crowd('bubble-gun').add(frame, 1, 1, 1, tone)
  }
}

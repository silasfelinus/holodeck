// Joins an obstacle-machine run to the studio: who has Debbie, and what to draw.
import { machinesIn } from '../../../packages/hidden-worlds/stunt-layout.ts'
import type { Piece } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { MachineRun } from '../../../packages/hidden-worlds/machine-run.ts'
import type { MachineCue, MachineInput } from '../../../packages/hidden-worlds/machine-run.ts'
import { MachineTally } from '../../../packages/hidden-worlds/machine-score.ts'
import type { DebbieMess } from '../../../packages/hidden-worlds/debbie-mess.ts'
import { machinePose } from '../../../packages/hidden-worlds/machine-pose.ts'
import type { Pose, V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { drawBalls } from './stuntMachines.ts'
import type { MachineLook } from './stuntMachines.ts'

type Walker = { position: V3; yaw: number; reset: () => void }

export class MachineStage {
  run = new MachineRun([])
  private seconds = 0
  private readonly heard: (cues: readonly MachineCue[]) => void
  readonly tally = new MachineTally()
  private readonly mess: DebbieMess
  constructor(mess: DebbieMess, heard: (cues: readonly MachineCue[]) => void) { this.mess = mess; this.heard = heard }

  mount(pieces: readonly Piece[]) { this.run = new MachineRun(machinesIn(pieces)); this.tally.reset() }
  reset() { this.run.reset(); this.tally.reset() }
  get active() { return this.run.parts.length > 0 }

  /** What the use button would do right now, if anything. */
  offer(walker: Pick<Walker, 'position'>): 'in' | 'out' | undefined {
    return this.run.canClimbOut ? 'out' : this.run.ballNear(walker.position) ? 'in' : undefined
  }
  climb(walker: Pick<Walker, 'position' | 'yaw'>): boolean {
    return this.run.body ? this.run.climbOut() : this.run.climbIn(walker.position, walker.yaw)
  }

  /**
   * One frame of play. Returns Debbie's pose while a machine has her; otherwise
   * the floor controller keeps her, and is only nudged out of solid parts.
   */
  step(input: MachineInput, dt: number, walker: Walker): { position: V3; yaw: number; pose: Pose } | undefined {
    if (!this.active) return
    this.seconds += dt
    const { run } = this
    if (!run.body) walker.position = run.walk(walker.position, walker.yaw, dt)
    run.step(input, dt)
    this.tally.take(run)
    for (const { coat, amount } of run.splashed()) this.mess.add(coat, amount)
    const cues = run.hear()
    if (cues.length) this.heard(cues)
    const up = run.standing
    if (up) {
      run.release()
      walker.reset()
      walker.position = up.position; walker.yaw = up.yaw
    }
    return run.body && machinePose(run.body, this.seconds)
  }

  draw(looks: ReadonlyMap<string, MachineLook>, dt: number, reduced: boolean) {
    drawBalls(looks, this.run.idle, this.run.body, dt)
    for (const part of this.run.parts) looks.get(part.id)?.draw(part.state, this.seconds, reduced)
  }
}

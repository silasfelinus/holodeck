import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { BUTTERFLY_PERCH } from '../../../packages/toys/butterflyShapes.ts'
import { ButterflyFlight } from '../../../packages/toys/butterflyFlight.ts'
import { SIDES } from '../../../packages/toys/items.ts'
import type { Side } from '../../../packages/toys/items.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

/** The held shape is a dock; the colorful bot is either on it or in the air, never both. */
export class ToyButterfly implements Play {
  private readonly flights = new Map<Side, ButterflyFlight>()
  private readonly docks = new Map<Side, Vec3>()
  private readonly down = new Map<Side, boolean>()
  private readonly at = Vector3.Zero()
  private readonly size = Vector3.One()
  private readonly rotation = Quaternion.Identity()
  private readonly pose = new Matrix()
  private readonly part = new Matrix()
  private readonly wing = new Matrix()
  private readonly perch = Matrix.Translation(...BUTTERFLY_PERCH)
  private readonly perched = new Matrix()
  constructor(private readonly stage: Stage, private readonly still: boolean) {}
  get busy() { return this.flights.size > 0 }
  state() { return SIDES.map(side => this.flights.get(side)?.returning ? 'returning' : this.flights.has(side) ? 'flying' : 'rest') }
  fire({ side, frame, way }: Grip) {
    const flying = this.flights.get(side)
    if (flying) flying.recall()
    else this.flights.set(side, new ButterflyFlight(out(BUTTERFLY_PERCH, frame), way))
    this.stage.haptic(side, 0.12)
  }
  hold(grip: Grip, _: number, on: boolean, pressed = on) {
    const { side, frame } = grip
    this.docks.set(side, out(BUTTERFLY_PERCH, frame))
    if (on && this.down.get(side) === false) this.fire(grip)
    this.down.set(side, pressed)
    if (!this.flights.has(side)) {
      this.perch.multiplyToRef(frame, this.perched)
      this.drawBot(this.perched, 0.09)
    }
  }
  special({ side }: Grip) {
    const flying = this.flights.get(side)
    if (!flying) return false
    flying.recall()
    return true
  }
  rest(side: Side) {
    this.flights.delete(side); this.docks.delete(side); this.down.delete(side)
  }
  clear() { for (const side of SIDES) this.rest(side) }
  step(seconds: number) {
    for (const [side, flight] of this.flights) {
      const at = this.docks.get(side)
      if (!at || !flight.step(seconds, at, this.stage.world, this.still)) this.flights.delete(side)
    }
  }
  draw(frame: Matrix, _kick: number, _warm: number, _ready: boolean, _tone: number, _pad?: unknown, loose?: number) {
    this.stage.crowd('butterfly-dock').add(frame)
    if (loose !== undefined) {
      this.perch.multiplyToRef(frame, this.perched)
      this.drawBot(this.perched, 0.09)
    }
  }
  drawAll() {
    for (const flight of this.flights.values()) {
      this.at.copyFromFloats(...flight.at)
      const flap = this.still ? 0.12 : 0.12 + 0.50 * Math.sin(flight.age * 17)
      Quaternion.RotationYawPitchRollToRef(Math.atan2(flight.way[0], flight.way[2]), 0.07, this.still ? 0 : Math.sin(flight.age * 4) * 0.10, this.rotation)
      Matrix.ComposeToRef(this.size, this.rotation, this.at, this.pose)
      this.drawBot(this.pose, flap)
    }
  }
  private drawBot(pose: Matrix, flap: number) {
    this.stage.crowd('butterfly-body').add(pose)
    Matrix.RotationZToRef(-flap, this.part)
    this.part.multiplyToRef(pose, this.wing)
    this.stage.crowd('butterfly-left').add(this.wing)
    Matrix.RotationZToRef(flap, this.part)
    this.part.multiplyToRef(pose, this.wing)
    this.stage.crowd('butterfly-right').add(this.wing)
  }
}

import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { BoomerangFlight } from '../../../packages/toys/boomerangFlight.ts'
import type { Side } from '../../../packages/toys/items.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { Grip, Play, Stage } from './toyStage'

import { boomerangGrip } from './toyBoomerangGrip'

export class ToyBoomerang implements Play {
  private flight: { side: Side; path: BoomerangFlight } | null = null
  private hand: Vec3 | null = null
  private side: Side = 'right'
  private readonly heldOffset = { left: boomerangGrip('left'), right: boomerangGrip('right') }
  private readonly down = new Map<Side, boolean>()
  private readonly xyz = Vector3.Zero()
  private readonly size = Vector3.One()
  private readonly rotation = Quaternion.Identity()
  private readonly pose = new Matrix()
  throws = 0
  catches = 0
  constructor(private readonly stage: Stage, private readonly still: boolean) {}
  get busy() { return this.flight !== null }
  state() { return { phase: this.flight?.path.status ?? 'held', side: this.flight?.side ?? null, throws: this.throws, catches: this.catches } }
  fire(grip: Grip) {
    if (this.flight) {
      if (this.flight.side === grip.side) this.flight.path.recall()
      return
    }
    const at: Vec3 = [grip.at.x, grip.at.y, grip.at.z]
    if (!at.every(Number.isFinite)) return
    this.hand = at
    this.flight = { side: grip.side, path: new BoomerangFlight(at, grip.way, grip.carried, grip.side) }
    this.throws++
    this.stage.haptic(grip.side, 0.14)
  }
  special() { return false }
  hold(grip: Grip, _: number, on: boolean, pressed = on) {
    this.side = grip.side
    if (this.flight?.side === grip.side) this.hand = [grip.at.x, grip.at.y, grip.at.z]
    if (on && this.down.get(grip.side) === false) this.fire(grip)
    this.down.set(grip.side, pressed)
  }
  rest(side: Side) {
    this.down.delete(side)
    if (this.flight?.side === side) { this.flight = null; this.hand = null }
  }
  clear() { this.flight = null; this.hand = null; this.down.clear() }
  step(seconds: number) {
    const flight = this.flight
    if (!flight || !this.hand) return
    const from = flight.path.at
    const status = flight.path.step(seconds, this.hand, this.stage.world)
    if (status === 'flying' || status === 'returning') this.stage.practiceSweep?.(from, flight.path.at, .08)
    if (status === 'caught' || status === 'recovered') {
      this.flight = null; this.hand = null
      if (status === 'caught') {
        this.catches++
        this.stage.haptic(flight.side, 0.64)
        this.stage.sound.thud(flight.path.at, 0.38)
      }
    }
  }
  draw(frame: Matrix) {
    if (this.flight) return
    this.heldOffset[this.side].multiplyToRef(frame, this.pose)
    this.stage.crowd('boomerang').add(this.pose)
  }
  drawAll() {
    const flight = this.flight
    if (!flight) return
    const { age, at } = flight.path
    this.xyz.copyFromFloats(...at)
    const handed = flight.side === 'left' ? 1 : -1
    Quaternion.RotationYawPitchRollToRef(age * (this.still ? 5 : 13) * handed, 0.17, this.still ? 0.13 : Math.sin(age * 6) * 0.18, this.rotation)
    Matrix.ComposeToRef(this.size, this.rotation, this.xyz, this.pose)
    this.stage.crowd('boomerang').add(this.pose)
  }
}

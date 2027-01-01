// AR practice is scoreless. The browser rehearsal still owns its scored target mode.
import { PlungerPop, type PopView } from './plunger-pop.ts'
import { ArToyWorld } from './ar-toy-world.ts'
import type { Vec3 } from '../toys/world.ts'
import type { RoomModel } from './room-model.ts'

export class ArPlungerPractice {
  private readonly game = new PlungerPop(false)
  private floor: number | undefined
  private room?: RoomModel
  private wall?: string
  private readonly world: ArToyWorld
  constructor(world: ArToyWorld) { this.world = world }
  private local([x,y,z]: Vec3): Vec3 { return [x,y-this.floor!,z] }
  private stage([x,y,z]: Vec3): Vec3 { return [x,y+this.floor!,z] }
  private bind() {
    const { room, wall } = this.world.plungerSurfaces()
    this.room = room
    this.wall = wall
    return { room, confirmedWallIds: wall ? [wall] : [] }
  }
  equip(view: PopView) {
    this.drop()
    this.floor = this.world.floor
    return this.floor !== undefined && this.game.equip({ eye: this.local(view.eye), face: view.face }, this.bind())
  }
  private sync() {
    const floor = this.world.floor
    if (!this.game.equipped || floor === undefined || this.floor !== floor) {
      this.drop()
      return false
    }
    const { room, wall } = this.world.plungerSurfaces()
    if (room !== this.room || wall !== this.wall) this.game.updateRoom(this.bind())
    return true
  }
  shoot(from: Vec3, direction: Vec3) { return this.sync() ? this.game.shoot(this.local(from), direction) : null }
  step(seconds: number, practiceSweep?: (from: Vec3, to: Vec3, radius: number) => void) {
    return this.sync() ? this.game.step(seconds, practiceSweep && ((from,to,radius) =>
      practiceSweep(this.stage(from),this.stage(to),radius))) : []
  }
  clearShots() { this.game.clearShots() }
  drop() { this.game.drop(); this.floor = this.room = this.wall = undefined }
  snapshot() {
    const active = this.sync()
    const panel = active ? this.game.practicePanel : null
    return {
      active,
      panel: panel && { ...panel, center: this.stage(panel.center), label: 'Virtual practice panel' },
      shots: this.game.snapshot().shots.map(shot => ({ ...shot, at: this.stage(shot.at) })),
    }
  }
}

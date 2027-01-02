import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import { ArPlungerPractice } from '../../../packages/hidden-worlds/ar-plunger-practice.ts'
import type { ArToyWorld } from '../../../packages/hidden-worlds/ar-toy-world.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { out, type Grip, type Play, type Stage } from './toyStage'

type Frame = { world: ArToyWorld; eye: Vec3; face: Vec3 }
export class ToyPlunger implements Play {
  private game?: ArPlungerPractice
  private world?: ArToyWorld
  private readonly part = new Matrix()
  private readonly position = new Vector3()
  private readonly size = new Vector3()
  private readonly rotation = new Quaternion()
  constructor(private readonly stage: Stage & { practiceSweep?(a:Vec3,b:Vec3,r:number):void }, private readonly frame: () => Frame | undefined) {}
  state() { const view=this.game?.snapshot(); return { active: !!view?.active, panel: !!view?.panel, shots: view?.shots.length ?? 0, roomHits:view?.shots.filter(s=>s.stuck?.kind==='confirmed-wall').length??0, virtualHits:view?.shots.filter(s=>s.stuck?.kind==='virtual-panel' && s.stuck.surfaceId.startsWith('virtual-practice-')).length??0 } }
  get busy() { return !!this.game?.snapshot().active }
  arm() {
    const frame = this.frame()
    if (!frame) { this.clear(); return }
    if (frame.world === this.world && this.game?.snapshot().active) return
    this.clear()
    this.world = frame.world
    this.game = new ArPlungerPractice(frame.world)
    this.game.equip(frame)
  }
  fire(grip: Grip) {
    this.arm()
    const at = out([0,.052,.16],grip.frame)
    if (this.game?.shoot(at,grip.way) != null) {
      this.stage.sound.poof(at)
      this.stage.haptic(grip.side,.15)
    }
  }
  special() { return false }
  rest() { this.clear() }
  clearShots() { this.game?.clearShots() }
  clear() { this.game?.drop(); this.world = this.game = undefined }
  step(seconds:number) {
    if (!this.frame()) { this.clear(); return }
    this.game?.step(seconds,(a,b,r) => this.stage.practiceSweep?.(a,b,r))
  }
  draw(frame:Matrix) {
    this.arm()
    this.stage.crowd('plunger-launcher').add(frame,1,1,1,0)
  }
  drawAll() {
    const state=this.game?.snapshot()
    if (!state) return
    const {panel,shots}=state
    if (panel) {
      this.pose(panel.center,[-panel.normal[0],0,-panel.normal[2]],[panel.width,panel.height,1])
      this.stage.crowd('plunger-panel').add(this.part,1,1,1,0)
    }
    for (const shot of shots) {
      const n=shot.stuck?.normal
      this.pose(shot.at,n?[-n[0],-n[1],-n[2]]:shot.direction,[1,1,1])
      this.stage.crowd('plunger-cup').add(this.part,1,1,1,0)
    }
  }
  private pose(at:Vec3,way:Vec3,size:Vec3) {
    this.position.set(...at); this.size.set(...size)
    Quaternion.RotationYawPitchRollToRef(Math.atan2(way[0],way[2]),-Math.atan2(way[1],Math.hypot(way[0],way[2])),0,this.rotation)
    Matrix.ComposeToRef(this.size,this.rotation,this.position,this.part)
  }
}

import { Color3, DynamicTexture, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { PickingInfo, Ray, Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import { cinemaScreenPose } from './cinemaLayout'

/** Local exit above the private room's cinema wall. Never part of the room snapshot. */
export class ReturnToHubSign {
  private readonly panel
  private readonly material
  private readonly texture
  private spawn?: Pose

  constructor(private readonly scene: Scene, private readonly activate: () => void) {
    this.panel = MeshBuilder.CreatePlane('return-to-hub-sign', { width: 1.34, height: 0.33 }, scene)
    this.panel.setEnabled(false)
    this.material = new StandardMaterial('hub-exit-sign', scene)
    this.material.disableLighting = true
    this.material.diffuseColor = Color3.Black()
    this.texture = new DynamicTexture('hub-exit-label', { width: 640, height: 160 }, scene, true)
    const ctx = this.texture.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#10283c'
    ctx.fillRect(0, 0, 640, 160)
    ctx.strokeStyle = '#60f4d3'
    ctx.lineWidth = 6
    ctx.strokeRect(4, 4, 632, 152)
    ctx.fillStyle = '#edfff9'
    ctx.font = 'bold 59px sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText('← Return to Hub', 320, 83, 595)
    this.texture.update()
    this.material.emissiveTexture = this.texture
    this.panel.material = this.material
  }

  update(spawn?: Pose) {
    if (this.spawn === spawn) return
    this.spawn = spawn
    this.panel.setEnabled(!!spawn)
    if (!spawn) return
    const screen = cinemaScreenPose(spawn)
    const [x, y, z, w] = screen.rotation
    const q = new Quaternion(-x, -y, z, w)
    const up = new Vector3(0, 1.48, 0).applyRotationQuaternion(q)
    this.panel.position.set(screen.position[0], screen.position[1], -screen.position[2])
    this.panel.position.addInPlace(up)
    this.panel.rotationQuaternion = q
  }

  pick(hit?: PickingInfo | null): boolean {
    if (!this.panel.isEnabled() || !hit?.hit || hit.pickedMesh !== this.panel) return false
    this.activate()
    return true
  }

  pickRay(ray: Ray): boolean {
    return this.panel.isEnabled() && this.pick(this.scene.pickWithRay(ray, mesh => mesh === this.panel))
  }

  dispose() { this.texture.dispose(); this.material.dispose(); this.panel.dispose() }
}

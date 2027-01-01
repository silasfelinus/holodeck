import { Color3, MeshBuilder, Vector3, type LinesMesh, type Scene } from '@babylonjs/core'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { RoomSurface } from '../../../packages/hidden-worlds/room-model.ts'
import { AR_LAYER } from './arControl.ts'

const LIMIT = 10, LIFE = 6, OPACITY = .56
/** Non-pickable cartoon line overlays. They own no wall mesh, geometry capture, or gameplay state. */
export class ArWallMarks {
  private frame?: RoomSurface
  private scale = 1
  private opacity = 0
  private still = false
  private marks: { mesh: LinesMesh; remaining: number }[] = []
  constructor(private scene: Scene, private canvas: HTMLCanvasElement) {}

  track(frame: RoomSurface | undefined, seconds: number, scale: number) {
    if (frame !== this.frame || scale !== this.scale || !frame) this.clear()
    this.frame = frame
    this.scale = scale
    if (!frame) return
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const mark = this.marks[i]!
      mark.remaining -= Math.max(0, Math.min(.25, seconds))
      if (mark.remaining <= 0) { mark.mesh.dispose(); this.marks.splice(i, 1) }
    }
    this.paint()
  }

  show(lines: Vec3[][] | undefined) {
    if (!lines || !this.frame || this.opacity <= 0) return
    const points = lines.map(path => path.map(p => Vector3.FromArray(p)))
    const mesh = MeshBuilder.CreateLineSystem('AR cartoon crack (visual only)', { lines: points }, this.scene)
    mesh.color = Color3.FromHexString('#c48ad2')
    mesh.layerMask = AR_LAYER
    mesh.isPickable = false
    this.marks.push({ mesh, remaining: LIFE })
    if (this.marks.length > LIMIT) this.marks.shift()!.mesh.dispose()
    this.paint()
  }

  policy(opacity: number, motion: number) {
    this.opacity = opacity
    this.still = motion < 1
    this.paint()
  }

  clear() {
    for (const { mesh } of this.marks) mesh.dispose()
    this.marks = []
    delete this.canvas.dataset.arSurfaceMarks
  }

  private paint() {
    if (this.marks.length) this.canvas.dataset.arSurfaceMarks = String(this.marks.length)
    else delete this.canvas.dataset.arSurfaceMarks
    for (const { mesh, remaining } of this.marks) {
      mesh.alpha = OPACITY * this.opacity * (this.still ? 1 : Math.min(1, remaining))
      mesh.setEnabled(mesh.alpha > 0)
    }
  }
}

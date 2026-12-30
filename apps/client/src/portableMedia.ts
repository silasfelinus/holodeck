import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Camera, Scene, WebXRInputSource } from '@babylonjs/core'
import { captionLines } from './cinemaLayout'
import type { CinemaFrame } from './cinemaScreen'
import { POCKET_HEIGHT, POCKET_WIDTH, PortableMediaMount, portablePicture } from './portableMediaPlan'

/** Viewer-local only. It is never a shared room object and never owns a media element. */
export class PortableMedia {
  private readonly root: TransformNode
  private readonly shell: StandardMaterial
  private readonly panel: StandardMaterial
  private readonly mount = new PortableMediaMount()
  private texture?: DynamicTexture
  private frame?: CinemaFrame
  private holder?: WebXRInputSource
  private lastPaint = -Infinity
  private lastTime = -1
  private painted?: CinemaFrame

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement) {
    this.root = new TransformNode('private-portable-player', scene)
    const body = MeshBuilder.CreateBox('portable-player-shell', { width: .29, height: .177, depth: .02 }, scene)
    const glass = MeshBuilder.CreatePlane('portable-player-glass', { width: .269, height: .1513 }, scene)
    body.parent = glass.parent = this.root
    glass.position.z = .011
    body.isPickable = glass.isPickable = false
    this.shell = new StandardMaterial('portable-player-shell', scene)
    this.shell.diffuseColor = Color3.FromHexString('#202a38')
    this.shell.emissiveColor = Color3.FromHexString('#101722')
    this.panel = new StandardMaterial('portable-player-picture', scene)
    this.panel.disableLighting = true
    this.panel.diffuseColor = this.panel.specularColor = this.panel.emissiveColor = Color3.Black()
    this.panel.backFaceCulling = false
    body.material = this.shell; glass.material = this.panel
    this.root.setEnabled(false)
  }

  get status() { return this.mount.status }
  private offer(camera: Camera) {
    const forward = camera.getForwardRay().direction
    const right = Vector3.Cross(Vector3.Up(), forward)
    if (right.lengthSquared() > .01) right.normalize()
    this.root.position.copyFrom(camera.globalPosition.add(forward.scale(.74)).add(right.scale(.30)).add(new Vector3(0, -.21, 0)))
    this.root.lookAt(camera.globalPosition)
  }

  toggle(camera: Camera | null) {
    if (this.status === 'away') { this.putAway(); return true }
    if (!camera || !this.frame || !this.mount.open()) return false
    this.offer(camera)
    return true
  }

  grab(controller: WebXRInputSource) {
    const grip = controller.grip
    if (this.status !== 'away' || !grip || !this.root.isEnabled() || this.holder ||
        Vector3.DistanceSquared(grip.absolutePosition, this.root.position) > .26 * .26) return false
    this.holder = controller
    return true
  }

  release(controller?: WebXRInputSource) {
    if (this.holder && (!controller || this.holder === controller)) this.putAway()
  }

  private clearPicture() {
    this.panel.emissiveTexture = null
    this.texture?.dispose()
    this.texture = undefined
    this.painted = undefined
    this.lastPaint = -Infinity
    this.lastTime = -1
    this.root.setEnabled(false)
    delete this.canvas.dataset.portablePlayer
  }

  putAway() { this.mount.close(); this.holder = undefined; this.clearPicture() }

  update(frame: CinemaFrame | undefined, scope: string | undefined, camera: Camera | null, immersive: boolean, now: number) {
    const picture = frame && portablePicture(frame)
    this.frame = picture ? frame : undefined
    if (this.mount.update(scope && picture && camera ? scope : undefined)) this.putAway()
    if (!frame || !picture || !camera || this.status !== 'away') return
    if (!immersive && this.holder) { this.putAway(); return }
    if (this.holder) {
      const grip = this.holder.grip
      if (!grip) { this.putAway(); return }
      this.root.position.copyFrom(grip.absolutePosition.add(new Vector3(0, .07, 0)))
      this.root.lookAt(camera.globalPosition)
    } else if (!immersive) this.offer(camera)
    const previous = this.painted
    const time = frame.source instanceof HTMLVideoElement ? frame.source.currentTime : -1
    const changed = !previous || previous.source !== frame.source || previous.revision !== frame.revision ||
      previous.fit !== frame.fit || previous.zoom !== frame.zoom ||
      previous.stereo?.layout !== frame.stereo?.layout || previous.stereo?.swap !== frame.stereo?.swap ||
      previous.caption !== frame.caption
    if (this.root.isEnabled()) this.canvas.dataset.portablePlayer = picture.stereoFallback ? 'one-eye' : this.holder ? 'held' : 'mirror'
    if (!changed && (now - this.lastPaint < 1000 / 20 || (time === this.lastTime && previous.bitmap === frame.bitmap))) return
    if (!this.texture) {
      this.texture = new DynamicTexture('portable-player-frame', { width: POCKET_WIDTH, height: POCKET_HEIGHT }, this.scene, false)
      this.panel.emissiveTexture = this.texture
    }
    try {
      const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D, from = picture.source, to = picture.target
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, POCKET_WIDTH, POCKET_HEIGHT)
      ctx.drawImage(frame.bitmap ?? frame.source, from.x, from.y, from.width, from.height, to.x, to.y, to.width, to.height)
      if (frame.caption) {
        ctx.font = '600 16px sans-serif'
        const lines = captionLines(frame.caption, line => ctx.measureText(line).width, POCKET_WIDTH - 28, 2)
        const y = POCKET_HEIGHT - 10 - lines.length * 18
        ctx.fillStyle = '#000c'; ctx.fillRect(8, y, POCKET_WIDTH - 16, lines.length * 18 + 4)
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'
        lines.forEach((line, i) => ctx.fillText(line, POCKET_WIDTH / 2, y + 16 + i * 18, POCKET_WIDTH - 20))
      }
      this.texture.update()
      this.painted = frame; this.lastTime = time; this.lastPaint = now
      this.root.setEnabled(true)
      this.canvas.dataset.portablePlayer = picture.stereoFallback ? 'one-eye' : this.holder ? 'held' : 'mirror'
    } catch { this.putAway() }
  }

  dispose() { this.putAway(); this.root.dispose(); this.shell.dispose(); this.panel.dispose() }
}

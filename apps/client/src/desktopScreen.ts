// Virtual PC desktop (t-096): the desktop picture on the media station's
// screen, and the pointer and keyboard that drive it. The picture is a plane
// just in front of the cinema screen, shown only while a desktop is running.
// Flat: click the picture to use it (mouse, wheel and keyboard go to the PC
// until you click elsewhere). VR: point a controller at it; trigger is the
// left button, A on the right controller is the right button, and the tablet
// types. Local only: nothing here is written to the room.
import { Color3, DynamicTexture, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Mesh, PickingInfo, Ray, Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import { DESKTOP_KEYS } from '../../../packages/scene-protocol/desktop'
import type { DesktopButton } from '../../../packages/scene-protocol/desktop'
import type { DesktopClient } from './desktopClient'
import { DESKTOP_SCREEN, desktopPicturePose, desktopPictureSize, desktopPoint } from './desktopLayout'
import { pagePoint } from './posterWall'

export type DesktopPointerSource = { ray: Ray; trigger: boolean; secondary: boolean }

export class DesktopScreen {
  private mesh: Mesh
  private surface: StandardMaterial
  private texture?: DynamicTexture
  private size = { width: 0, height: 0 }
  private spawn?: Pose
  private shown = false
  private focused = false
  private mouse = new Set<DesktopButton>()
  private keys = new Set<string>()
  private xrLeft = false
  private xrRight = false
  private removers: (() => void)[] = []

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly client: DesktopClient,
      private readonly onFocus: (focused: boolean) => void) {
    this.mesh = MeshBuilder.CreatePlane('desktop-picture', { width: DESKTOP_SCREEN.width, height: DESKTOP_SCREEN.height }, scene)
    this.mesh.checkCollisions = false
    this.surface = new StandardMaterial('desktop-picture-surface', scene)
    this.surface.disableLighting = true
    this.surface.emissiveColor = Color3.Black(); this.surface.diffuseColor = Color3.Black(); this.surface.specularColor = Color3.Black()
    this.surface.backFaceCulling = false
    this.mesh.material = this.surface
    this.mesh.setEnabled(false)
    const listen = <K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, handler as EventListener, options)
      this.removers.push(() => target.removeEventListener(type, handler as EventListener, options))
    }
    listen(canvas, 'pointerdown', event => this.pointerDown(event))
    listen(canvas, 'pointermove', event => { if (this.focused) { const at = this.pointAt(event); if (at) this.client.move(at.x, at.y) } })
    listen(window, 'pointerup', event => this.pointerUp(event))
    listen(canvas, 'wheel', event => {
      if (!this.focused || !this.pointAt(event)) return
      event.preventDefault()
      const dy = Math.sign(event.deltaY), dx = Math.sign(event.deltaX)
      // Wheel away from you scrolls up: positive for Windows, negative deltaY in the browser.
      if (dx || dy) this.client.input({ type: 'wheel', dx: dx || 0, dy: dy ? -dy : 0 })
    }, { passive: false })
    listen(canvas, 'contextmenu', event => { if (this.focused) event.preventDefault() })
    listen(window, 'keydown', event => this.key(event, true), { capture: true })
    listen(window, 'keyup', event => this.key(event, false), { capture: true })
    listen(window, 'blur', () => this.blur())
  }

  /** Whether the desktop picture is on the screen right now. */
  get showing() { return this.shown }

  /** Per frame: place the picture and draw the newest decoded frame. */
  update(spawn: Pose | undefined, room: string | undefined) {
    const picture = this.client.takePicture()
    if (!spawn || !room || !this.client.running) {
      picture?.close()
      if (this.shown) this.hide()
      return
    }
    if (picture) {
      try { this.draw(picture) } finally { picture.close() }
    }
    if (!this.texture) return
    if (!this.shown || spawn !== this.spawn) {
      const pose = desktopPicturePose(spawn)
      this.mesh.position.copyFromFloats(pose.position[0], pose.position[1], -pose.position[2])
      const [x, y, z, w] = pose.rotation
      this.mesh.rotationQuaternion = new Quaternion(-x, -y, z, w)
      this.mesh.setEnabled(true)
      this.spawn = spawn; this.shown = true
    }
    // For the browser smoke and for support: what is showing, and where its centre falls on the page.
    this.canvas.dataset.desktop = JSON.stringify({ width: this.size.width, height: this.size.height, pictures: this.client.pictures,
      control: this.client.control, focused: this.focused, centre: pagePoint(this.scene, this.canvas, this.mesh.computeWorldMatrix(true), Vector3.Zero()) })
  }

  private draw(picture: VideoFrame) {
    const width = picture.displayWidth, height = picture.displayHeight
    if (!width || !height) return
    if (!this.texture || width !== this.size.width || height !== this.size.height) {
      this.texture?.dispose()
      this.texture = new DynamicTexture('desktop-picture-frame', { width, height }, this.scene, false)
      this.surface.emissiveTexture = this.texture
      this.size = { width, height }
      const [w, h] = desktopPictureSize(width, height)
      this.mesh.scaling.copyFromFloats(w / DESKTOP_SCREEN.width, h / DESKTOP_SCREEN.height, 1)
    }
    const context = this.texture.getContext() as unknown as CanvasRenderingContext2D
    context.drawImage(picture, 0, 0, width, height)
    this.texture.update()
  }

  private hide() {
    this.blur()
    this.xrRelease()
    this.mesh.setEnabled(false)
    this.shown = false
    this.spawn = undefined
    this.texture?.dispose()
    this.texture = undefined
    this.surface.emissiveTexture = null
    this.size = { width: 0, height: 0 }
    delete this.canvas.dataset.desktop
  }

  /** A pick that landed on the picture is used up here, so it never places a room object behind it. */
  pick(info: PickingInfo | null | undefined): boolean {
    return this.shown && !!info?.hit && info.pickedMesh === this.mesh
  }

  private fraction(info: PickingInfo | null) {
    if (!this.shown || !info?.hit || info.pickedMesh !== this.mesh) return null
    const uv = info.getTextureCoordinates()
    return uv ? desktopPoint(uv.x, uv.y) : null
  }

  private pointAt(event: MouseEvent) {
    const bounds = this.canvas.getBoundingClientRect()
    return this.fraction(this.scene.pick(event.clientX - bounds.left, event.clientY - bounds.top))
  }

  private pointerDown(event: PointerEvent) {
    if (event.pointerType === 'xr') return
    const at = this.pointAt(event)
    if (!at || !this.client.control) { if (this.focused) this.blur(); return }
    if (!this.focused) { this.focused = true; this.onFocus(true) }
    const button = (['left', 'middle', 'right'] as const)[event.button]
    if (!button) return
    this.mouse.add(button)
    this.client.input({ type: 'button', button, down: true, ...at })
  }

  private pointerUp(event: PointerEvent) {
    const button = (['left', 'middle', 'right'] as const)[event.button]
    if (!button || !this.mouse.delete(button)) return
    this.client.input({ type: 'button', button, down: false, ...(this.pointAt(event) ?? this.client.pointer) })
  }

  private key(event: KeyboardEvent, down: boolean) {
    if (!this.focused) return
    const known = Object.hasOwn(DESKTOP_KEYS, event.code)
    if (!known && !(down && event.key.length === 1)) return
    event.preventDefault(); event.stopPropagation()
    if (!known) { this.client.input({ type: 'text', text: event.key }); return }
    if (down) this.keys.add(event.code)
    else if (!this.keys.delete(event.code)) return
    this.client.input({ type: 'key', code: event.code, down })
  }

  /** Give the keyboard and mouse back to the room, letting go of anything held on the PC. */
  blur() {
    for (const code of this.keys) this.client.input({ type: 'key', code, down: false })
    for (const button of this.mouse) this.client.input({ type: 'button', button, down: false, ...this.client.pointer })
    this.keys.clear(); this.mouse.clear()
    if (!this.focused) return
    this.focused = false
    this.onFocus(false)
  }

  /**
   * VR, once per frame: the first controller pointing at the picture moves the
   * PC's pointer; its trigger is the left button and `secondary` the right.
   * Returns true while a controller is on the picture.
   */
  xrPoint(sources: readonly DesktopPointerSource[], openKeyboard?: () => void): boolean {
    if (!this.shown || !this.client.control) { this.xrRelease(); return false }
    for (const source of sources) {
      const at = this.fraction(this.scene.pickWithRay(source.ray, mesh => mesh === this.mesh))
      if (!at) continue
      this.client.move(at.x, at.y)
      if (source.trigger !== this.xrLeft) {
        this.xrLeft = source.trigger
        this.client.cancelEditFocus()
        const sent = this.client.input({ type: 'button', button: 'left', down: source.trigger, ...at })
        if (!source.trigger && sent && openKeyboard) this.client.requestEditFocus(openKeyboard)
      }
      if (source.secondary !== this.xrRight) { this.xrRight = source.secondary; this.client.input({ type: 'button', button: 'right', down: source.secondary, ...at }) }
      return true
    }
    this.xrRelease()
    return false
  }

  private xrRelease() {
    if (this.xrLeft) this.client.input({ type: 'button', button: 'left', down: false, ...this.client.pointer })
    if (this.xrRight) this.client.input({ type: 'button', button: 'right', down: false, ...this.client.pointer })
    this.xrLeft = this.xrRight = false
  }

  dispose() {
    this.hide()
    for (const remove of this.removers) remove()
    this.mesh.dispose()
    this.surface.dispose(false, false)
  }
}

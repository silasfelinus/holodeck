// Shows a video in 3D (roadmap t-030): side by side or top and bottom on the
// cinema screen, or wrapped around the viewer as 180° / 360° video, each eye
// seeing only its own picture.
//
// How each eye gets its own picture: every eye mesh carries one camera layer
// bit, and just before Babylon draws a camera it adds that camera's eye bit to
// the camera's layer mask (the XR rig's right camera gets the right bit, every
// other camera, including the flat desktop view, the left). The mask is put
// back after that camera is drawn, so Babylon's utility layer (laser
// pointers, teleport ring) and mirrors are untouched. With multiview
// rendering both eyes share one camera and see the left picture: a 2D
// fallback, never a broken one.
//
// Immersive video hides the room: while it shows, cameras draw only the eye's
// sphere plus "overlay" meshes (hands, tablet, help card, captions), so the
// headset renders a sphere instead of a full room on top of it. Each eye's
// sphere is centred on that eye, which keeps 3D at infinity correct as the
// viewer leans.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData, VideoTexture } from '@babylonjs/core'
import type { Camera, Node, Observer, Scene } from '@babylonjs/core'
import { captionLines } from './cinemaLayout'
import { canMirrorStereo, equirectMesh, eyeAspect, eyeRect, isFlatVideo, isImmersive, remapUv, screenSize, yawOf } from './stereoVideo'
import type { Eye, StereoMode } from './stereoVideo'

export const LEFT_EYE_LAYER = 0x10000000
export const RIGHT_EYE_LAYER = 0x20000000
/** Meshes that stay visible inside 180°/360° video: hands, tablet, help card, captions. */
export const OVERLAY_LAYER = 0x40000000
const ROOM_LAYERS = 0x0fffffff

type EyePair = { left: Mesh; right: Mesh; base: { left: number[]; right: number[] } }
/** `room`: the largest it may be, where it is not the cinema screen. */
export type StereoPlacement = { position: Vector3; rotation: Quaternion; room?: { width: number; height: number } }

const CAPTION_W = 1024, CAPTION_H = 168

export class StereoVideoView {
  private material: StandardMaterial
  private texture?: VideoTexture | DynamicTexture
  private source?: HTMLVideoElement | HTMLImageElement
  private sourceSize = ''
  private uploadedAt = -1
  private screen: EyePair
  private mirror?: Pick<EyePair, 'left' | 'right'>
  private mirrorCaption?: Mesh
  private spheres = new Map<'180' | '360', EyePair>()
  private shown?: EyePair
  private uvKey = ''
  private mode?: StereoMode
  private yaw = 0
  private recenterWanted = true
  private captionMesh: Mesh
  private captionTexture: DynamicTexture
  private captionText = ''
  private lastTag = -Infinity
  private before: Observer<Camera>
  private after: Observer<Camera>
  private tick: Observer<Scene>
  private masks = new Map<Camera, number>()
  constructor(private readonly scene: Scene, private readonly overlayRoots: () => Node[] = () => []) {
    this.material = new StandardMaterial('stereo-video-surface', scene)
    // Unlit, black base: the video's own colours, as on the flat cinema screen.
    this.material.disableLighting = true
    this.material.emissiveColor = Color3.Black()
    this.material.diffuseColor = Color3.Black()
    this.material.specularColor = Color3.Black()
    this.material.backFaceCulling = false
    this.screen = this.pair('stereo-screen', () => {
      const plane = MeshBuilder.CreatePlane('stereo-screen', { width: 1, height: 1, updatable: true }, scene)
      return plane
    })
    this.captionTexture = new DynamicTexture('stereo-caption', { width: CAPTION_W, height: CAPTION_H }, scene, false)
    this.captionTexture.hasAlpha = true
    const captionSurface = new StandardMaterial('stereo-caption-surface', scene)
    captionSurface.disableLighting = true
    captionSurface.emissiveColor = Color3.Black()
    captionSurface.diffuseColor = Color3.Black()
    captionSurface.specularColor = Color3.Black()
    captionSurface.emissiveTexture = this.captionTexture
    captionSurface.opacityTexture = this.captionTexture
    captionSurface.backFaceCulling = false
    this.captionMesh = MeshBuilder.CreatePlane('stereo-caption', { width: 2.4, height: 2.4 * CAPTION_H / CAPTION_W }, scene)
    this.captionMesh.material = captionSurface
    this.captionMesh.isPickable = false
    this.captionMesh.layerMask = ROOM_LAYERS | OVERLAY_LAYER
    this.captionMesh.setEnabled(false)
    this.before = scene.onBeforeCameraRenderObservable.add(camera => this.beforeCamera(camera))
    this.after = scene.onAfterCameraRenderObservable.add(camera => this.afterCamera(camera))
    // Upload a new video frame only when the film has moved on: a 24 fps film
    // costs 24 uploads a second, not one per headset frame (72 on Quest 2).
    this.tick = scene.onBeforeRenderObservable.add(() => {
      const video = this.source
      if (!this.shown || !(this.texture instanceof VideoTexture) || !(video instanceof HTMLVideoElement) || !this.texture.getInternalTexture() || video.readyState < 2) return
      if (video.currentTime === this.uploadedAt && this.uploadedAt >= 0) return
      this.uploadedAt = video.currentTime
      this.texture.updateTexture(true)
    })
  }
  private pair(name: string, make: () => Mesh): EyePair {
    const left = make(), right = make()
    left.name = name + '-left'; right.name = name + '-right'
    for (const [mesh, layer] of [[left, LEFT_EYE_LAYER], [right, RIGHT_EYE_LAYER]] as const) {
      mesh.layerMask = layer
      mesh.isPickable = false
      mesh.material = this.material
      mesh.alwaysSelectAsActiveMesh = true
      mesh.setEnabled(false)
    }
    const uv = (mesh: Mesh) => Array.from(mesh.getVerticesData(VertexBuffer.UVKind) ?? [])
    return { left, right, base: { left: uv(left), right: uv(right) } }
  }
  private sphere(projection: '180' | '360') {
    let pair = this.spheres.get(projection)
    if (!pair) {
      pair = this.pair('stereo-' + projection, () => {
        const mesh = new Mesh('stereo-sphere', this.scene)
        const data = equirectMesh(projection)
        const vertex = new VertexData()
        vertex.positions = data.positions; vertex.uvs = data.uvs; vertex.indices = data.indices
        vertex.applyToMesh(mesh, true)
        // Stays put while the eye moves inside it, so no culling surprises.
        mesh.infiniteDistance = false
        return mesh
      })
      this.spheres.set(projection, pair)
    }
    return pair
  }
  /** True while a 3D or immersive picture is on show. */
  get showing() { return !!this.shown }
  get surfaces() { return this.shown ? this.mirror?.left.isEnabled() ? 2 : 1 : 0 }
  get immersive() { return !!this.shown && isImmersive(this.mode) }
  /** Turn the 180°/360° picture to face where the viewer is looking now. */
  recenter() { this.recenterWanted = true }

  update(source: HTMLVideoElement | HTMLImageElement | undefined, mode: StereoMode | undefined, screen: StereoPlacement | undefined, caption?: string, mirror?: StereoPlacement) {
    if (!source || !mode || isFlatVideo(mode)) { this.hide(); return }
    const video = source instanceof HTMLVideoElement
    const width = video ? source.videoWidth : source.naturalWidth
    const height = video ? source.videoHeight : source.naturalHeight
    if (!width || !height || (video ? source.readyState < 2 : !source.complete || mode.layout !== 'sbs' || isImmersive(mode))) { this.hide(); return }
    if (!isImmersive(mode) && !screen) { this.hide(); return }
    if (video) this.ensureTexture(source)
    else this.ensureStill(source, width, height)
    const wasImmersive = this.immersive
    const pair = isImmersive(mode) ? this.sphere(mode.projection as '180' | '360') : this.screen
    if (pair !== this.shown) {
      this.shown?.left.setEnabled(false); this.shown?.right.setEnabled(false)
      this.shown = pair; this.uvKey = ''
      pair.left.setEnabled(true); pair.right.setEnabled(true)
    }
    this.mode = mode
    if (isImmersive(mode) && !wasImmersive) this.recenterWanted = true
    const key = mode.layout + (mode.swap ? ':swap' : '')
    if (key !== this.uvKey) {
      for (const eye of ['left', 'right'] as Eye[])
        pair[eye].updateVerticesData(VertexBuffer.UVKind, remapUv(pair.base[eye], eyeRect(mode.layout, eye, mode.swap)))
      this.uvKey = key
    }
    if (isImmersive(mode)) {
      for (const eye of ['left', 'right'] as Eye[]) {
        pair[eye].rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0, 0)
        pair[eye].scaling.setAll(1)
      }
      this.tagOverlay()
    }
    const aspect = video ? eyeAspect(width, height, mode.layout) : width / (2 * height)
    if (!isImmersive(mode) && screen) this.placeScreen(pair, screen, aspect)
    const extra = canMirrorStereo(mode) && screen ? mirror : undefined
    if (extra) {
      // Clones share the corresponding eye's geometry and UV buffer. Both
      // eyes and both places all sample the one material/decoded frame.
      this.mirror ??= {
        left: this.screen.left.clone('stereo-mirror-left', null, true),
        right: this.screen.right.clone('stereo-mirror-right', null, true),
      }
      this.mirror.left.layerMask = LEFT_EYE_LAYER
      this.mirror.right.layerMask = RIGHT_EYE_LAYER
      this.placeScreen(this.mirror, extra, aspect)
      this.mirror.left.setEnabled(true); this.mirror.right.setEnabled(true)
    } else this.hideMirror()
    this.placeCaption(caption ?? '', mode, screen)
    if (extra && caption) {
      this.mirrorCaption ??= this.captionMesh.clone('stereo-mirror-caption', null, true)
      this.placeStationaryCaption(this.mirrorCaption, extra)
      this.mirrorCaption.setEnabled(true)
    } else this.mirrorCaption?.setEnabled(false)
  }
  private placeScreen(pair: Pick<EyePair, 'left' | 'right'>, screen: StereoPlacement, aspect: number) {
    const size = screenSize(aspect, screen.room?.width, screen.room?.height)
    for (const mesh of [pair.left, pair.right]) {
      mesh.position.copyFrom(screen.position)
      mesh.rotationQuaternion ??= Quaternion.Identity()
      mesh.rotationQuaternion.copyFrom(screen.rotation)
      mesh.scaling.set(size.width, size.height, 1)
    }
  }
  private hideMirror() {
    this.mirror?.left.setEnabled(false); this.mirror?.right.setEnabled(false)
    this.mirrorCaption?.setEnabled(false)
  }
  private ensureTexture(video: HTMLVideoElement) {
    const size = video.videoWidth + 'x' + video.videoHeight
    if (this.texture && this.source === video && this.sourceSize === size) return
    this.releaseTexture()
    // Babylon would reset the element's CORS mode to anonymous; the media
    // element needs its credentialed mode, so keep it as it was.
    const cors = video.crossOrigin
    this.texture = new VideoTexture('stereo-video', video, this.scene, false, false, Texture.BILINEAR_SAMPLINGMODE,
      { autoPlay: false, autoUpdateTexture: false, independentVideoSource: true })
    video.crossOrigin = cors
    this.texture.wrapU = Texture.CLAMP_ADDRESSMODE
    this.texture.wrapV = Texture.CLAMP_ADDRESSMODE
    this.material.emissiveTexture = this.texture
    this.source = video; this.sourceSize = size; this.uploadedAt = -1
  }
  private ensureStill(source: HTMLImageElement, width: number, height: number) {
    const size = width + 'x' + height
    if (this.texture && this.source === source && this.sourceSize === size) return
    this.releaseTexture()
    const texture = new DynamicTexture('stereo-photo', { width, height }, this.scene, false, Texture.BILINEAR_SAMPLINGMODE)
    texture.getContext().drawImage(source, 0, 0, width, height)
    texture.update()
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    this.material.emissiveTexture = this.texture = texture
    this.source = source; this.sourceSize = size
  }
  private placeCaption(text: string, mode: StereoMode, screen: StereoPlacement | undefined) {
    if (!text) { this.captionMesh.setEnabled(false); return }
    if (text !== this.captionText) {
      const ctx = this.captionTexture.getContext() as unknown as CanvasRenderingContext2D
      ctx.clearRect(0, 0, CAPTION_W, CAPTION_H)
      ctx.font = '600 40px sans-serif'
      const lines = captionLines(text, line => ctx.measureText(line).width, CAPTION_W - 80).slice(-3)
      const width = Math.min(CAPTION_W - 20, Math.max(...lines.map(line => ctx.measureText(line).width)) + 40)
      const height = lines.length * 48 + 16
      ctx.fillStyle = 'rgba(0,0,0,0.75)'
      ctx.fillRect((CAPTION_W - width) / 2, CAPTION_H - height, width, height)
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
      lines.forEach((line, i) => ctx.fillText(line, CAPTION_W / 2, CAPTION_H - height + 8 + i * 48, CAPTION_W - 40))
      this.captionTexture.update()
      this.captionText = text
    }
    if (isImmersive(mode)) {
      // Fixed in the world below the picture's centre, where subtitles sit in a 180° film.
      const distance = 2.6
      const camera = this.scene.activeCamera
      const eye = camera?.globalPosition
      this.captionMesh.position.set((eye?.x ?? 0) + Math.sin(this.yaw) * distance, (eye?.y ?? 1.6) - 0.75, (eye?.z ?? 0) + Math.cos(this.yaw) * distance)
      this.captionMesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0.28, 0)
      this.captionMesh.scaling.setAll(1)
    } else if (screen) this.placeStationaryCaption(this.captionMesh, screen)
    this.captionMesh.setEnabled(true)
  }
  private placeStationaryCaption(mesh: Mesh, screen: StereoPlacement) {
    // Both eyes see the same caption texture at each stationary screen.
    mesh.rotationQuaternion ??= Quaternion.Identity()
    mesh.rotationQuaternion.copyFrom(screen.rotation)
    const toward = (this.scene.activeCamera?.globalPosition ?? screen.position).subtract(screen.position)
    toward.y = 0
    const length = toward.length()
    mesh.position.set(screen.position.x, screen.position.y - (screen.room ? screen.room.height * 0.36 : 0.8), screen.position.z)
    if (length > 0.01) mesh.position.addInPlace(toward.scaleInPlace(0.04 / length))
    mesh.scaling.setAll(screen.room ? screen.room.width / 4 : 1)
  }
  /** Mark hands, tablet and help meshes so they stay visible inside immersive video. */
  private tagOverlay() {
    const now = performance.now()
    if (now - this.lastTag < 500) return
    this.lastTag = now
    const roots = this.overlayRoots().filter(Boolean)
    if (!roots.length) return
    for (const mesh of this.scene.meshes) {
      if (mesh.layerMask & OVERLAY_LAYER || mesh.layerMask & (LEFT_EYE_LAYER | RIGHT_EYE_LAYER)) continue
      if (roots.some(root => mesh === root || mesh.isDescendantOf(root))) mesh.layerMask |= OVERLAY_LAYER
    }
  }
  private beforeCamera(camera: Camera) {
    if (!this.shown) return
    const eye = camera.isRightCamera ? RIGHT_EYE_LAYER : LEFT_EYE_LAYER
    this.masks.set(camera, camera.layerMask)
    const immersive = isImmersive(this.mode)
    camera.layerMask = immersive ? eye | OVERLAY_LAYER : (camera.layerMask & ~(LEFT_EYE_LAYER | RIGHT_EYE_LAYER)) | eye
    if (!immersive) return
    const at = camera.globalPosition
    if (this.recenterWanted && !camera.isRightCamera) {
      const forward = camera.getDirection(FORWARD)
      this.yaw = yawOf(forward.x, forward.z)
      this.recenterWanted = false
      for (const mesh of [this.shown.left, this.shown.right]) mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0, 0)
    }
    const mesh = camera.isRightCamera ? this.shown.right : this.shown.left
    mesh.position.copyFrom(at)
    mesh.computeWorldMatrix(true)
  }
  private afterCamera(camera: Camera) {
    const mask = this.masks.get(camera)
    if (mask === undefined) return
    camera.layerMask = mask
    this.masks.delete(camera)
  }
  private releaseTexture() {
    const texture = this.texture
    if (!texture) return
    // Babylon 9.39 leaves this listener attached for independent video sources.
    // Detach it without opting into Babylon's disposal path that pauses playback.
    const resize = (texture as unknown as { _resizeInternalTexture?: EventListener })._resizeInternalTexture
    if (resize && texture instanceof VideoTexture) texture.video.removeEventListener('resize', resize)
    this.material.emissiveTexture = null
    texture.dispose()
    this.texture = undefined; this.source = undefined; this.sourceSize = ''
  }
  hide() {
    if (this.shown) { this.shown.left.setEnabled(false); this.shown.right.setEnabled(false) }
    this.shown = undefined; this.mode = undefined; this.uvKey = ''
    this.captionMesh.setEnabled(false)
    this.hideMirror()
    this.releaseTexture()
  }
  dispose() {
    this.hide()
    this.scene.onBeforeCameraRenderObservable.remove(this.before)
    this.scene.onAfterCameraRenderObservable.remove(this.after)
    this.scene.onBeforeRenderObservable.remove(this.tick)
    for (const pair of [this.screen, ...this.spheres.values()]) { pair.left.dispose(); pair.right.dispose() }
    this.mirror?.left.dispose(); this.mirror?.right.dispose(); this.mirrorCaption?.dispose()
    this.captionMesh.dispose(false, true)
    this.material.dispose()
  }
}
const FORWARD = new Vector3(0, 0, 1)

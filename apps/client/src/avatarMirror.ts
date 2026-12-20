// A full-length dressing mirror in the room: you see your own rigged avatar
// in the look the avatar maker is showing (live, before you save), and the
// sisters behind you. Your body is drawn only into the mirror, never into
// your own view, and the reflection is skipped when the mirror is off screen
// or more than seven metres away. Without the rigged body the mirror still
// reflects the room.
import { Color3, MeshBuilder, MirrorTexture, Plane, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Camera, Mesh, Scene } from '@babylonjs/core'
import { MIRROR, bodyForViewer, mirrorYaw } from './avatarMirrorLayout.ts'
import type { VrmBody, VrmKit } from './vrmBody.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

export class AvatarMirror {
  readonly glass: Mesh
  private readonly frame: Mesh
  private readonly texture: MirrorTexture
  private body: VrmBody | null = null
  private kit: VrmKit | null = null
  private look: PlayerAppearance | null = null
  private near: boolean | null = null
  private allowed = new Set<AbstractMesh>()
  private readonly reflected: () => Iterable<AbstractMesh>
  constructor(scene: Scene, reflected: () => Iterable<AbstractMesh>) {
    const yaw = mirrorYaw()
    const [x, y, z] = MIRROR.base
    this.glass = MeshBuilder.CreatePlane('avatar-mirror-glass', { width: MIRROR.width, height: MIRROR.height }, scene)
    this.glass.position.set(x, y + MIRROR.height / 2, z)
    this.glass.rotation.y = yaw
    this.glass.isPickable = false
    this.frame = MeshBuilder.CreateBox('avatar-mirror-frame', { width: MIRROR.width + 0.12, height: MIRROR.height + 0.12, depth: 0.06 }, scene)
    this.frame.position.copyFrom(this.glass.position)
    this.frame.rotation.y = yaw
    // Push the frame just behind the glass (the glass faces its local -z).
    this.frame.locallyTranslate(new Vector3(0, 0, 0.04))
    this.frame.isPickable = false
    const trim = new StandardMaterial('avatar-mirror-trim', scene)
    trim.diffuseColor = Color3.FromHexString('#c9a24a')
    trim.specularColor = new Color3(0.2, 0.2, 0.2)
    this.frame.material = trim
    this.glass.computeWorldMatrix(true)
    const normal = Vector3.TransformNormal(new Vector3(0, 0, -1), this.glass.getWorldMatrix()).normalize()
    this.texture = new MirrorTexture('avatar-mirror', MIRROR.resolution, scene, true)
    this.texture.mirrorPlane = Plane.FromPositionAndNormal(this.glass.position, normal.scale(-1))
    this.reflected = reflected
    // The set is rebuilt once a frame in tick(), not per mesh per pass.
    this.texture.renderListPredicate = mesh => this.allowed.has(mesh)
    const glassMaterial = new StandardMaterial('avatar-mirror-surface', scene)
    glassMaterial.diffuseColor = new Color3(0, 0, 0)
    glassMaterial.specularColor = new Color3(0, 0, 0)
    glassMaterial.reflectionTexture = this.texture
    this.texture.level = 0.95
    this.glass.material = glassMaterial
    // Your own body: visible only while the mirror (and any other offscreen pass) draws.
    scene.onBeforeRenderTargetsRenderObservable.add(() => this.body?.setVisible(true))
    scene.onAfterRenderTargetsRenderObservable.add(() => this.body?.setVisible(false))
  }
  useKit(kit: VrmKit) {
    this.kit = kit
    this.body?.dispose()
    this.body = kit.instantiate('mirror-self')
    this.body.setVisible(false)
    if (this.look) this.body.paint(this.look)
  }
  /** The look to wear: the maker's current preview of your own avatar. */
  wear(look: PlayerAppearance | null) {
    this.look = look
    if (look) this.body?.paint(look)
  }
  tick(seconds: number, camera: Camera | null) {
    if (!camera) return
    if (!this.body || !this.kit) { this.allowed = new Set(this.reflected()); return }
    const head = camera.globalPosition
    const near = Vector3.Distance(head, this.glass.position) <= MIRROR.reach
    if (near !== this.near) { this.near = near; this.texture.refreshRate = near ? 1 : 0 }
    if (!near) return
    this.allowed = new Set([...this.body.meshes, ...this.reflected()])
    const forward = camera.getDirection(Vector3.Forward())
    const pose = bodyForViewer(head, forward, this.kit.eyes)
    this.body.place(pose.position.x, pose.position.y, pose.position.z, pose.yaw, pose.scale)
    this.body.look(pose.pitch, 0)
    this.body.breathe(seconds)
  }
}

// The characters of Animator Studio that stand in this room (Conductor holodeck/t-177): each breathes,
// waves when somebody comes up, and looks at whoever is near. Their models come from Kind Robots
// through the room service, so one whose maker took it out is simply not there.
import { Color3, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core'
import type { AbstractMesh, AnimationGroup, AssetContainer, PBRMaterial, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import type { SceneObject, Snapshot } from '../../../packages/scene-protocol/index.ts'
import { parseBuiltReference } from '../../../packages/scene-protocol/built-character.ts'

/** Farther than this nobody sees one move, and farther than that nobody sees one. */
const STILL = 16, GONE = 60
const GREET = 3.2, FORGET = 7, NEAR = 6
const LIFT = .3
type Move = 'idle' | 'wave'

/** The hall lights plain materials, and they are cheaper on a headset. */
function dress(container: AssetContainer, scene: Scene) {
  for (const mesh of container.meshes) {
    mesh.isPickable = false; mesh.checkCollisions = false; mesh.hasVertexAlpha = false
    const from = mesh.material as PBRMaterial | null
    if (!from) continue
    const look = new StandardMaterial('built-' + from.name, scene)
    look.diffuseColor = from.albedoColor.toGammaSpace()
    look.emissiveColor = look.diffuseColor.scale(LIFT)
    look.specularColor = new Color3(.05, .05, .05)
    look.backFaceCulling = from.backFaceCulling
    look.twoSidedLighting = !from.backFaceCulling
    look.alpha = from.alpha
    if (from.albedoTexture) look.diffuseTexture = from.albedoTexture
    // glTF keeps painted points in linear light; the hall's materials do not.
    const colors = mesh.getVerticesData(VertexBuffer.ColorKind)
    if (colors) {
      const points = mesh.getTotalVertices(), each = colors.length / points
      mesh.setVerticesData(VertexBuffer.ColorKind, Float32Array.from({ length: points * 4 }, (_, i) => i % 4 === 3 ? 1 : colors[(i >> 2) * each + i % 4]! ** (1 / 2.2)))
    }
    mesh.material = look
    container.materials.push(look)
  }
}

class Figure {
  private readonly container: AssetContainer
  private readonly top: TransformNode
  private readonly head: TransformNode
  private readonly clips: Record<Move, AnimationGroup>
  private readonly spot: AbstractMesh
  private move: Move = 'idle'
  private waving = 0
  private met = false
  private awake = true
  private regard = 0

  private constructor(container: AssetContainer, spot: AbstractMesh, top: TransformNode, head: TransformNode, clips: Record<Move, AnimationGroup>) {
    this.container = container; this.spot = spot; this.top = top; this.head = head; this.clips = clips
    top.parent = spot
    for (const name of ['idle', 'wave'] as const) { clips[name].start(true); clips[name].setWeightForAllAnimatables(name === 'idle' ? 1 : 0) }
    // Two side by side should not breathe in step.
    clips.idle.goToFrame(clips.idle.from + Math.random() * (clips.idle.to - clips.idle.from))
  }
  static async load(bytes: Uint8Array, scene: Scene, spot: AbstractMesh, wanted: () => boolean) {
    const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: 'built-character.glb', pluginOptions: { gltf: { useSRGBBuffers: false } } })
    const top = container.rootNodes[0] as TransformNode | undefined
    const head = container.transformNodes.find(node => node.name === 'Head')
    const [idle, wave] = ['idle', 'wave'].map(name => container.animationGroups.find(group => group.name === name))
    if (!wanted() || !top || !head || !idle || !wave) { container.dispose(); return null }
    for (const group of container.animationGroups) group.stop()
    dress(container, scene)
    container.addAllToScene()
    for (const mesh of container.meshes) if (mesh.skeleton) mesh.alwaysSelectAsActiveMesh = true
    return new Figure(container, spot, top, head, { idle, wave })
  }

  /** Once a frame, before the clips. */
  step(seconds: number, eye: Vector3) {
    const here = this.spot.getAbsolutePosition(), away = Math.hypot(eye.x - here.x, eye.z - here.z)
    this.top.setEnabled(away < GONE)
    if ((away < STILL) !== this.awake) {
      this.awake = !this.awake
      for (const clip of Object.values(this.clips)) if (this.awake) clip.play(true); else clip.pause()
    }
    if (!this.awake) return
    const ahead = Vector3.TransformCoordinates(eye, this.spot.getWorldMatrix().clone().invert()).z > 0
    if (away > FORGET) this.met = false
    else if (!this.met && ahead && away < GREET) {
      this.met = true; this.move = 'wave'
      this.waving = (this.clips.wave.to - this.clips.wave.from) / 60
      this.clips.wave.goToFrame(this.clips.wave.from)
    }
    if (this.move === 'wave' && (this.waving -= seconds) < .4) this.move = 'idle'
    const wave = this.clips.wave.animatables[0]?.weight ?? 0, goal = this.move === 'wave' ? 1 : 0
    const now = Math.max(0, Math.min(1, wave + Math.sign(goal - wave) * seconds / .35))
    if (now !== wave) { this.clips.wave.setWeightForAllAnimatables(now); this.clips.idle.setWeightForAllAnimatables(1 - now) }
    this.regard += ((ahead && away > .3 && away < NEAR ? 1 : 0) - this.regard) * Math.min(1, seconds * 3)
  }

  /** The clips write the head every frame, so this comes after them: as far round as a neck goes. */
  look(eye: Vector3) {
    const turn = this.head.rotationQuaternion
    if (!this.awake || !turn || this.regard < .01) return
    const inside = (this.head.parent as TransformNode).computeWorldMatrix(true).clone().invert()
    const toward = Vector3.TransformCoordinates(eye, inside).subtractInPlace(this.head.position).normalize()
    const yaw = Math.max(-.9, Math.min(.9, Math.atan2(toward.x, toward.z))), pitch = Math.max(-.35, Math.min(.35, Math.asin(toward.y)))
    const goal = Quaternion.RotationAxis(Vector3.Up(), yaw).multiply(Quaternion.RotationAxis(Vector3.Right(), -pitch))
    Quaternion.SlerpToRef(turn, goal, this.regard * .8, turn)
  }

  dispose() {
    for (const group of this.container.animationGroups) group.stop()
    this.top.parent = null
    this.container.dispose()
  }
}

type Standing = { asset: string; spot: AbstractMesh; figure: Figure | null }

export class BuiltCast {
  private readonly scene: Scene
  private readonly read: (objectId: string, revision: number) => Promise<Uint8Array>
  private readonly changed: () => void
  private readonly standing = new Map<string, Standing>()
  constructor(scene: Scene, read: (objectId: string, revision: number) => Promise<Uint8Array>, changed: () => void) {
    this.scene = scene; this.read = read; this.changed = changed
    scene.onAfterAnimationsObservable.add(() => {
      const eye = scene.activeCamera?.globalPosition
      if (eye) for (const { figure } of this.standing.values()) figure?.look(eye)
    })
  }
  /** How many are here to be seen. */
  get shown() { return [...this.standing.values()].filter(({ figure }) => figure).length }

  /** The room as it is now. Who was here already moves; nobody is fetched twice. */
  show(snapshot: Snapshot | null) {
    const wanted = new Map((snapshot?.scene.objects ?? []).filter(o => parseBuiltReference(o.asset)).map(o => [o.id, o]))
    for (const [id, one] of this.standing) if (wanted.get(id)?.asset?.id !== one.asset) { one.figure?.dispose(); one.spot.dispose(); this.standing.delete(id) }
    for (const [id, object] of wanted) {
      const one = this.standing.get(id) ?? this.enter(object, snapshot!.revision)
      one.spot.position.set(...object.transform.position)
      one.spot.rotationQuaternion = new Quaternion(...object.transform.rotation)
      one.spot.scaling.set(...object.transform.scale)
    }
    this.changed()
  }
  private enter(object: SceneObject, revision: number) {
    // Something to point at and to stand on: the figure itself is never picked, point by point, every frame.
    const spot = MeshBuilder.CreateCapsule('built-spot-' + object.id, { height: 1.7, radius: .28 }, this.scene)
    spot.bakeTransformIntoVertices(spot.getWorldMatrix().clone().setTranslationFromFloats(0, .85, 0))
    spot.visibility = 0; spot.metadata = { roomObjectId: object.id }
    const one: Standing = { asset: object.asset!.id, spot, figure: null }
    this.standing.set(object.id, one)
    const wanted = () => this.standing.get(object.id) === one && !spot.isDisposed()
    void this.read(object.id, revision).then(bytes => wanted() ? Figure.load(bytes, this.scene, spot, wanted) : null).then(figure => {
      one.figure = figure
      if (figure) this.changed(); else if (wanted()) spot.isPickable = false
    }).catch(() => { spot.isPickable = false })
    return one
  }
  update(milliseconds: number) {
    const eye = this.scene.activeCamera?.globalPosition
    if (eye) for (const { figure } of this.standing.values()) figure?.step(Math.min(milliseconds, 100) / 1000, eye)
  }
}

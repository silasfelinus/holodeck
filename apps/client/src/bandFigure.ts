// One of the women of Monstrique, as Holodeck draws her: her own model on a rig the dances know,
// with what she holds. What she does is packages/choreography/band.ts; this stands her where she
// belongs, and keeps her alive between songs. The file is checked by roomSet.ts before it is opened.
import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core'
import type { AssetContainer, PBRMaterial, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { B, STAND_MIC, buildOf, freshHands, propPlace } from '../../../packages/choreography/index.ts'
import type { Build, DanceRig, Member, Performer } from '../../../packages/choreography/index.ts'
import type { Look } from '../../../packages/velvet-crypt/plan.ts'
import { danceRig } from './sisterModels'

const UP = Vector3.Up()

/** Parts of one color each, welded into one mesh that one material draws. */
function welded(name: string, parts: [Mesh, string][], look: StandardMaterial, parent: TransformNode): Mesh {
  for (const [part, hex] of parts) {
    const { r, g, b } = Color3.FromHexString(hex), count = part.getTotalVertices(), paint = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) paint.set([r, g, b, 1], i * 4)
    part.setVerticesData(VertexBuffer.ColorKind, paint)
  }
  const mesh = Mesh.MergeMeshes(parts.map(([part]) => part), true, true)!
  mesh.name = name; mesh.parent = parent; mesh.material = look; mesh.isPickable = false; mesh.hasVertexAlpha = false; mesh.alwaysSelectAsActiveMesh = true
  return mesh
}
const STEEL = '#c9c6d6', DARK = '#17141f'
/** A microphone of the old kind, standing on its handle: its head at the top, `handle` metres below the middle of it. */
function microphone(scene: Scene, handle: number): [Mesh, string][] {
  const head = MeshBuilder.CreateSphere('mic-head', { diameterX: 0.054, diameterY: 0.072, diameterZ: 0.054, segments: 10 }, scene), parts: [Mesh, string][] = [[head, STEEL]]
  head.position.y = 0.012
  for (const y of [-0.008, 0.012, 0.032]) { const ring = MeshBuilder.CreateTorus('mic-ring', { diameter: 0.055 - Math.abs(y - 0.012) * 0.35, thickness: 0.006, tessellation: 18 }, scene); ring.position.y = y; parts.push([ring, '#8f86a8']) }
  const neck = MeshBuilder.CreateCylinder('mic-neck', { diameterTop: 0.036, diameterBottom: 0.024, height: 0.03, tessellation: 14 }, scene); neck.position.y = -0.035; parts.push([neck, '#e0ac4b'])
  const body = MeshBuilder.CreateCylinder('mic-body', { diameterTop: 0.026, diameterBottom: 0.02, height: handle - 0.05, tessellation: 14 }, scene); body.position.y = -(handle + 0.05) / 2; parts.push([body, DARK])
  return parts
}

/** What their microphones are made of. */
export function micMetal(name: string, scene: Scene): StandardMaterial {
  const metal = new StandardMaterial(name, scene)
  metal.specularColor = new Color3(0.5, 0.48, 0.55); metal.specularPower = 40; metal.emissiveColor = new Color3(0.3, 0.3, 0.3); metal.backFaceCulling = false
  return metal
}
/** One on its stand, as high as whoever has this build wants it; she stands at the parent's origin and looks along its z. */
export function standingMic(name: string, scene: Scene, build: Build, metal: StandardMaterial, parent: TransformNode): Mesh {
  const { at, along } = STAND_MIC.prop(build, freshHands()), parts = microphone(scene, 0.14), tilt = Quaternion.FromUnitVectorsToRef(UP, new Vector3(...along), new Quaternion())
  for (const [part] of parts) { part.bakeCurrentTransformIntoVertices(); part.rotationQuaternion = tilt.clone(); part.position.set(...at) }
  const end = new Vector3(...at).add(new Vector3(...along).scale(-0.14)), high = end.y - 0.02
  const pole = MeshBuilder.CreateCylinder('mic-pole', { diameter: 0.022, height: high, tessellation: 10 }, scene); pole.position.set(end.x, high / 2 + 0.01, end.z)
  const sleeve = MeshBuilder.CreateCylinder('mic-sleeve', { diameter: 0.032, height: 0.07, tessellation: 12 }, scene); sleeve.position.set(end.x, high * 0.58, end.z)
  const foot = MeshBuilder.CreateCylinder('mic-foot', { diameterTop: 0.24, diameterBottom: 0.28, height: 0.025, tessellation: 28 }, scene); foot.position.set(end.x, 0.013, end.z)
  const joint = MeshBuilder.CreateSphere('mic-joint', { diameter: 0.036, segments: 6 }, scene); joint.position.copyFrom(end)
  return welded(name, [...parts, [pole, STEEL], [sleeve, '#e0ac4b'], [foot, STEEL], [joint, DARK]], metal, parent)
}

export class BandFigure {
  readonly root: TransformNode
  /** What she needs to know of her own body, for her Performer. */
  readonly build: Build
  private readonly space: TransformNode
  private readonly bones: TransformNode[]
  private readonly rig: DanceRig
  private readonly look: StandardMaterial
  private readonly metal: StandardMaterial
  private prop: Mesh | null = null
  private clock = Math.random() * 20
  private regard = 0
  private readonly eyes = new Vector3()

  private constructor(readonly who: Member, private readonly scene: Scene, private readonly container: AssetContainer, rig: { solve: DanceRig; nodes: TransformNode[] }, { lips, front, lift }: Look, parent: TransformNode) {
    this.rig = rig.solve; this.bones = rig.nodes
    this.build = buildOf(this.rig, lips, front)
    this.root = new TransformNode('band-' + who, scene); this.root.parent = parent
    this.space = container.rootNodes[0] as TransformNode
    this.look = new StandardMaterial('band-' + who, scene)
    this.look.specularColor = new Color3(0.05, 0.05, 0.05); this.look.specularPower = 20; this.look.emissiveColor = new Color3(lift, lift, lift)
    this.metal = micMetal('band-' + who + '-prop', scene)
    for (const mesh of container.meshes) {
      mesh.isPickable = false; mesh.checkCollisions = false
      // Her arms leave the box she was made in.
      mesh.alwaysSelectAsActiveMesh = true
      const from = mesh.material as PBRMaterial | null
      if (!from) continue
      if (from.albedoTexture) { this.look.diffuseTexture = from.albedoTexture; from.albedoTexture.anisotropicFilteringLevel = 4 }
      mesh.material = this.look
    }
    for (const old of container.materials) old.dispose(false, false)
    container.materials.length = 0
    container.animationGroups.forEach(group => group.stop())
    container.addAllToScene()
    this.space.parent = this.root
  }

  /** Null when the file is not a woman the dances can move. */
  static async open(scene: Scene, who: Member, look: Look, data: ArrayBuffer, parent: TransformNode): Promise<BandFigure | null> {
    const container = await LoadAssetContainerAsync(new Uint8Array(data), scene, { pluginExtension: '.glb', name: 'band-' + who, pluginOptions: { gltf: { useSRGBBuffers: false } } })
    const rig = danceRig(container)
    if (!rig || !container.rootNodes.length) { container.dispose(); return null }
    return new BandFigure(who, scene, container, rig, look, parent)
  }

  /** On her mark, looking this way. */
  stand(at: readonly [number, number, number], yaw: number) { this.root.position.copyFromFloats(...at); this.root.rotation.y = yaw }

  /** Puts what she plays in her hands. It lives in her own file's space, where her bones are. */
  give(performer: Performer) {
    this.prop?.dispose(); this.prop = null
    const { job } = performer
    if (!job) return
    if (job.id === 'hand-mic') { this.prop = welded('band-mic-' + this.who, microphone(this.scene, 0.2), this.metal, this.space); this.prop.rotationQuaternion = Quaternion.Identity() }
    if (job.id === 'stand-mic') this.prop = standingMic('band-mic-' + this.who, this.scene, this.build, this.metal, this.space)
  }

  /** Once a frame, after the band has moved. `much` is how much of this is dancing; between songs she breathes, and looks at whoever is there. */
  show(performer: Performer, much: number, seconds: number, eyes?: Vector3) {
    this.clock += seconds
    const { pose } = performer, still = 1 - much, t = this.clock, breath = Math.sin(t * 1.7)
    pose[B.py]! -= 0.004 * still * (1 + breath); pose[B.cPitch]! += 0.012 * still * breath; pose[B.px]! += 0.014 * still * Math.sin(t * 0.43); pose[B.pRoll]! -= 0.02 * still * Math.sin(t * 0.43)
    pose[B.hYaw]! += 0.1 * still * Math.sin(t * 0.31 + 1); pose[B.hRoll]! += 0.03 * still * Math.sin(t * 0.37)
    if (eyes) {
      const at = Vector3.TransformCoordinatesToRef(eyes, this.root.getWorldMatrix().clone().invert(), this.eyes), far = Math.hypot(at.x, at.z)
      this.regard += ((at.z > 0.3 && far < 9 ? 1 : 0) - this.regard) * Math.min(1, seconds * 1.5)
      // Her left is her own file's +x, and this space's -x.
      const look = this.regard * (0.75 * still + 0.22 * much)
      pose[B.hYaw]! += Math.max(-0.7, Math.min(0.7, Math.atan2(-at.x, at.z) - pose[B.cYaw]! * 0.5)) * look
      pose[B.hPitch]! -= Math.max(-0.35, Math.min(0.3, Math.atan2(at.y - this.build.skull, Math.max(0.5, far)))) * look
    }
    this.rig.solve(pose, performer.hands, this.build.narrow)
    for (let i = 0; i < this.bones.length; i++) this.bones[i]!.rotationQuaternion!.set(...this.rig.turns[i]!)
    this.bones[0]!.position.set(...this.rig.hips)
    if (this.prop?.rotationQuaternion && performer.job) {
      const { at, along } = propPlace(performer.job, this.build, performer.hands, pose, this.rig)
      this.prop.position.set(...at); Quaternion.FromUnitVectorsToRef(UP, new Vector3(...along), this.prop.rotationQuaternion)
    }
  }
  /** Where her weight is on the floor, in the stage's metres. */
  over(out: Vector3) { const [x, , z] = this.rig.places[0]!, s = Math.sin(this.root.rotation.y), c = Math.cos(this.root.rotation.y); return out.copyFromFloats(this.root.position.x - x * c + z * s, this.root.position.y, this.root.position.z + x * s + z * c) }

  dispose() { this.prop?.dispose(); this.look.diffuseTexture?.dispose(); this.look.dispose(); this.metal.dispose(); this.container.dispose(); this.root.dispose() }
}

// Rigged avatar bodies in the room: one pixiv VRoid humanoid (tools/avatar-
// provision.mjs fetches it into the client build) instanced for the player's
// mirror reflection, other players and the companion sisters. Each instance
// gets its own skeleton and painted materials, so a saved look's skin, hair,
// outfit and accent colors land on her real hair, skin, top, shorts and
// shoes. The T-pose is relaxed into a standing pose; head look and breathing
// are small bone rotations. Missing file = null kit, and callers keep the
// procedural fallback bodies.
import { Color3, Quaternion, TransformNode } from '@babylonjs/core'
import type { AbstractMesh, AssetContainer, PBRMaterial, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { bodyHeights, humanBones, paintChannel, qaxis, qinv, qmul, qnorm, readGlbJson, standingPose, worldTransforms } from '../../../packages/avatar-kit/index.ts'
import type { Gltf, PaintChannel, Quat } from '../../../packages/avatar-kit/index.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

export const AVATAR_BASE_URL = '/avatars/holodeck-base.vrm'
const toBabylon = (q: Quat) => new Quaternion(q[0], q[1], q[2], q[3])

export class VrmKit {
  readonly eyes: number
  readonly top: number
  private serial = 0
  private readonly scene: Scene
  private readonly container: AssetContainer
  private readonly gltf: Gltf
  private readonly bones: Map<string, number>
  private readonly pose: Map<number, Quat>
  // Model-space rest rotations of the head and chest and of their parents, so a
  // look or a breath is one quaternion product per frame, not a pose solve.
  private readonly joints: { head: [Quat, Quat]; chest: [Quat, Quat]; chestNode: number }
  private constructor(scene: Scene, container: AssetContainer, gltf: Gltf) {
    this.scene = scene; this.container = container; this.gltf = gltf
    this.bones = humanBones(gltf)
    this.pose = standingPose(gltf, this.bones)
    const heights = bodyHeights(gltf, this.pose, this.bones)
    this.eyes = heights.eyes; this.top = heights.top
    const world = worldTransforms(gltf, this.pose)
    const pair = (node: number): [Quat, Quat] => [world.rot[world.parent.get(node)!]!, world.rot[node]!]
    const chestNode = this.bones.get('chest') ?? this.bones.get('spine')!
    this.joints = { head: pair(this.bones.get('head')!), chest: pair(chestNode), chestNode }
  }
  /** Null when the body has not been provisioned on this host, or fails to load. */
  static async load(scene: Scene, url = AVATAR_BASE_URL): Promise<VrmKit | null> {
    try {
      const response = await fetch(url, { cache: 'force-cache' })
      if (!response.ok) return null
      const bytes = new Uint8Array(await response.arrayBuffer())
      const gltf = readGlbJson(bytes)
      const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: 'holodeck-base.vrm' })
      return new VrmKit(scene, container, gltf)
    } catch (error) {
      console.warn('Avatar body unavailable; using the simple bodies', error)
      return null
    }
  }
  private turn([parent, rest]: [Quat, Quat], delta: Quat) { return qnorm(qmul(qinv(parent), qmul(delta, rest))) }
  /** Same bounds as the kit's headLook: pitch ±0.7 rad, yaw ±1.1 rad. */
  headRotation(pitch: number, yaw: number) {
    const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))
    return this.turn(this.joints.head, qmul(qaxis([0, 1, 0], clamp(yaw, 1.1)), qaxis([1, 0, 0], clamp(pitch, 0.7))))
  }
  breathRotation(phase: number) { return this.turn(this.joints.chest, qaxis([1, 0, 0], -0.018 * Math.sin(phase))) }
  instantiate(label: string): VrmBody {
    const tag = '#' + label + '-' + ++this.serial
    const entries = this.container.instantiateModelsToScene(name => name + tag, true, { doNotInstantiate: true })
    const root = new TransformNode('vrm-body' + tag, this.scene)
    const nodes = new Map<string, TransformNode>()
    const meshes: AbstractMesh[] = []
    for (const top of entries.rootNodes) {
      top.parent = root
      for (const node of [top, ...top.getDescendants(false)]) {
        if (node instanceof TransformNode) nodes.set(node.name.endsWith(tag) ? node.name.slice(0, -tag.length) : node.name, node)
        if ('isPickable' in node) {
          const mesh = node as AbstractMesh
          mesh.isPickable = false; mesh.checkCollisions = false; mesh.alwaysSelectAsActiveMesh = false
          meshes.push(mesh)
        }
      }
    }
    const byIndex = (index: number) => nodes.get(this.gltf.nodes[index]?.name ?? '')
    for (const [index, rotation] of this.pose) {
      const node = byIndex(index)
      if (node) node.rotationQuaternion = toBabylon(rotation)
    }
    const head = byIndex(this.bones.get('head')!)
    const chest = byIndex(this.joints.chestNode)
    return new VrmBody(this, root, meshes, head, chest, entries.skeletons, entries.animationGroups)
  }
}

export class VrmBody {
  readonly root: TransformNode
  readonly meshes: AbstractMesh[]
  private readonly kit: VrmKit
  private readonly head?: TransformNode
  private readonly chest?: TransformNode
  private readonly owned: { dispose(): void }[]
  private paintKey = ''
  private phase = Math.random() * 6
  constructor(kit: VrmKit, root: TransformNode, meshes: AbstractMesh[], head: TransformNode | undefined, chest: TransformNode | undefined,
    ...owned: { dispose(): void }[][]) {
    this.kit = kit; this.root = root; this.meshes = meshes; this.head = head; this.chest = chest
    this.owned = owned.flat()
  }
  /** Paint the saved look onto her skin, hair, top and shorts/shoes. */
  paint(look: PlayerAppearance) {
    const key = JSON.stringify(look)
    if (key === this.paintKey) return
    this.paintKey = key
    const seen = new Set<unknown>()
    for (const mesh of this.meshes) {
      const material = mesh.material as PBRMaterial | null
      if (!material || seen.has(material)) continue
      seen.add(material)
      const channel: PaintChannel | null = paintChannel(material.name)
      if (channel && 'albedoColor' in material) material.albedoColor = Color3.FromHexString(look[channel]).toLinearSpace()
    }
  }
  /** Feet position, facing (Babylon yaw, radians) and uniform scale. */
  place(x: number, y: number, z: number, yaw: number, scale = 1) {
    this.root.position.set(x, y, z)
    this.root.rotation.y = yaw
    this.root.scaling.setAll(scale)
  }
  /** Bounded head turn; pitch positive looks down, yaw positive turns to her left. */
  look(pitch: number, yaw: number) {
    if (this.head) this.head.rotationQuaternion = toBabylon(this.kit.headRotation(pitch, yaw))
  }
  /** Idle breathing; call once a frame with the frame time in seconds. */
  breathe(seconds: number) {
    this.phase += seconds * 1.6
    if (this.chest) this.chest.rotationQuaternion = toBabylon(this.kit.breathRotation(this.phase))
  }
  setVisible(visible: boolean) { for (const mesh of this.meshes) mesh.isVisible = visible }
  dispose() {
    for (const item of this.owned) item.dispose()
    for (const mesh of this.meshes) { mesh.material?.dispose(); mesh.dispose() }
    this.root.dispose()
  }
}

// The sisters' own models: face, hair, outfit, clips and face shapes in one
// file each, made by tools/sisters-set and kept with Kind Robots, each checked
// against its digest. If one never arrives, the procedural figure
// (rigBody.ts) stands in her place.
import { AnimationGroup, Color3, MorphTarget, PBRMaterial, Quaternion, RawTexture, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core'
import type { AssetContainer, BaseTexture, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { B, DANCE_BONES, DanceRig } from '../../../packages/choreography/index.ts'
import type { Pose } from '../../../packages/choreography/index.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { dyePixels, dyesFor } from './sisterDye.ts'
import { FACE_SHAPES, mouthAt, mouthSteps, mouthTime } from './mouthShapes.ts'
import type { FaceShape, MouthStep } from './mouthShapes.ts'
import { fetchRoomSet } from './roomSet.ts'

export const SISTERS_SET = 'atomic-sisters'
/** Farther than this from the camera she holds still, to spare a headset. */
const AWAKE = 16
const CLIPS = ['idle', 'speak', 'listen'] as const
type Clip = (typeof CLIPS)[number]
type Clips = Record<Clip, AnimationGroup>

/** Both files, once per page; a sister whose file did not come is simply missing. */
let files: ReturnType<typeof fetchRoomSet> | null = null
async function sisterFile(slug: CompanionSlug): Promise<ArrayBuffer | null> {
  files ??= fetchRoomSet(SISTERS_SET)
  return (await files)?.get(slug + '.glb') ?? null
}

/** The hall lights plain materials, so hers become plain too: cheaper on a headset, and lit like the room. */
function dress(container: AssetContainer, slug: CompanionSlug, scene: Scene) {
  const made = new Map<string, StandardMaterial>()
  for (const mesh of container.meshes) {
    mesh.isPickable = false; mesh.checkCollisions = false
    if (!mesh.material) continue
    const from = mesh.material as PBRMaterial
    let look = made.get(from.name)
    if (!look) {
      look = new StandardMaterial('companion-' + slug + '-' + from.name, scene)
      const shine = from.name === 'hair' || from.name === 'boots' ? .12 : .03
      look.specularColor = new Color3(shine, shine, shine)
      look.specularPower = 24
      // Glow is multiplied by the picture: a lift for the hall's soft light, not a shine.
      look.emissiveColor = new Color3(.34, .34, .34)
      look.backFaceCulling = from.backFaceCulling
      look.twoSidedLighting = !from.backFaceCulling
      if (from.albedoTexture) look.diffuseTexture = from.albedoTexture
      made.set(from.name, look)
    }
    // glTF keeps painted vertices in linear light; the hall's materials do not.
    const colors = mesh.getVerticesData(VertexBuffer.ColorKind)
    if (colors) mesh.setVerticesData(VertexBuffer.ColorKind, Array.from(colors, (value, i) => i % 4 === 3 ? 1 : value ** (1 / 2.2)))
    mesh.hasVertexAlpha = false
    mesh.material = look
  }
  for (const old of container.materials) old.dispose(false, false)
  container.materials.length = 0
  return made
}

/** Her bones as she was rigged, for the dances. */
function danceRig(container: AssetContainer): { solve: DanceRig; nodes: TransformNode[] } | null {
  const nodes = DANCE_BONES.map(name => container.transformNodes.find(node => node.name === name))
  if (!nodes.every(node => !!node?.rotationQuaternion)) return null
  const bones = nodes as TransformNode[], unit = (bones[0]!.parent as TransformNode | null)?.scaling.x ?? 1
  const solve = DanceRig.read(bones.map(node => ({ name: node.name, parent: node.parent?.name ?? null,
    position: node.position.asArray() as [number, number, number], rotation: node.rotationQuaternion!.asArray() as [number, number, number, number] })), unit)
  return solve && { solve, nodes: bones }
}

export class SisterModel {
  readonly root: TransformNode
  private readonly scene: Scene
  private readonly shapes = new Map<FaceShape, MorphTarget[]>()
  private readonly level = new Map<FaceShape, number>()
  private readonly clips: Clips
  private readonly weight: Record<Clip, number> = { idle: 1, speak: 0, listen: 0 }
  private readonly head: TransformNode
  private readonly slug: CompanionSlug
  /** Each material with the picture it was painted with. */
  private readonly painted: Map<string, { look: StandardMaterial; picture: BaseTexture }>
  private dressing = 0
  private clip: Clip = 'idle'
  private awake = true
  /** How much of her attention the nearest person has, 0 to 1. */
  private regard = 0
  private readonly top: TransformNode
  private readonly front: Vector3
  private clock = 0
  private blinkAt = 1 + Math.random() * 2
  private line: { steps: MouthStep[]; from: number } | null = null
  /** The bones a dance moves, on the rig she already has; null if hers lacks one. */
  private readonly rig: { solve: DanceRig; nodes: TransformNode[] } | null
  private dancing: { pose: Pose; much: number } | null = null
  /** How much of her is free to dance: nothing while she talks with someone. */
  private free = 1
  private readonly bone = new Quaternion()

  private constructor(slug: CompanionSlug, scene: Scene, container: AssetContainer, root: TransformNode, clips: Clips, top: TransformNode, head: TransformNode, materials: Map<string, StandardMaterial>) {
    this.slug = slug
    this.painted = new Map([...materials].flatMap(([name, look]) => look.diffuseTexture ? [[name, { look, picture: look.diffuseTexture }]] : []))
    this.scene = scene; this.root = root; this.clips = clips; this.top = top; this.head = head
    // Which way the head bone faces, read while she still stands as she was rigged.
    const rest = head.rotationQuaternion?.clone() ?? Quaternion.Identity()
    for (let bone = head.parent as TransformNode | null; bone && bone !== top; bone = bone.parent as TransformNode | null) {
      if (bone.rotationQuaternion) bone.rotationQuaternion.multiplyToRef(rest, rest)
    }
    this.front = new Vector3(0, 0, 1).applyRotationQuaternion(rest.conjugate())
    this.rig = danceRig(container)
    for (const mesh of container.meshes) {
      const manager = mesh.morphTargetManager
      if (!manager) continue
      // A fixed count, so a changing face never builds a new shader.
      manager.optimizeInfluencers = false
      for (let i = 0; i < manager.numTargets; i++) {
        const target = manager.getTarget(i), name = target.name as FaceShape
        if (FACE_SHAPES.includes(name)) this.shapes.set(name, [...this.shapes.get(name) ?? [], target])
      }
    }
    for (const name of CLIPS) { clips[name].start(true); clips[name].setWeightForAllAnimatables(this.weight[name]) }
    // Two sisters side by side should not breathe in step.
    clips.idle.goToFrame(clips.idle.from + Math.random() * (clips.idle.to - clips.idle.from))
  }

  static async load(scene: Scene, slug: CompanionSlug): Promise<SisterModel | null> {
    const glb = await sisterFile(slug)
    if (!glb) return null
    let container: AssetContainer | null = null
    try {
      const found = container = await LoadAssetContainerAsync(new Uint8Array(glb), scene, { pluginExtension: '.glb', name: slug + '.glb', pluginOptions: { gltf: { useSRGBBuffers: false } } })
      const top = found.rootNodes[0] as TransformNode | undefined
      const head = found.transformNodes.find(node => node.name === 'Head')
      const [idle, speak, listen] = CLIPS.map(name => found.animationGroups.find(group => group.name === name))
      if (!top || !head || !idle || !speak || !listen) { found.dispose(); return null }
      const materials = dress(found, slug, scene)
      found.addAllToScene()
      const root = new TransformNode('companion-' + slug + '-model', scene)
      top.parent = root
      return new SisterModel(slug, scene, found, root, { idle, speak, listen }, top, head, materials)
    } catch {
      container?.dispose()
      return null
    }
  }

  /** Her outfit and hair in a saved look's colours; her skin and the cut of her clothes are her own. */
  async wear(look: PlayerAppearance) {
    const turn = ++this.dressing, dyes = dyesFor(this.slug, look)
    for (const [name, { look: material, picture }] of this.painted) {
      let next = picture
      const wanted = dyes.get(name)
      if (wanted) {
        try {
          const read = await picture.readPixels()
          if (turn !== this.dressing) return
          if (!read) continue
          const { width, height } = picture.getSize()
          const pixels = new Uint8Array(new Uint8Array(read.buffer, read.byteOffset, width * height * 4))
          // A band at a time, so that a headset keeps drawing.
          for (let row = 0; row < height; row += 64) {
            dyePixels(pixels, wanted, row * width, Math.min(height, row + 64) * width)
            await new Promise(resolve => setTimeout(resolve))
            if (turn !== this.dressing) return
          }
          next = RawTexture.CreateRGBATexture(pixels, width, height, this.scene, true, false)
          next.anisotropicFilteringLevel = picture.anisotropicFilteringLevel
        } catch { continue }
      }
      const old = material.diffuseTexture
      material.diffuseTexture = next
      if (old && old !== picture && old !== next) old.dispose()
    }
  }

  /** What she is doing now; the clips fade into one another. */
  act(clip: Clip) { this.clip = clip; if (clip !== 'speak') this.line = null }
  /** The line the voice starts on, or the letter it has reached in it. */
  say(text: string, char = 0) {
    if (char && this.line) this.line.from = this.clock - mouthTime(this.line.steps, char)
    else this.line = { steps: mouthSteps(text), from: this.clock }
  }

  /** The pose she is to dance, and how much of her movement it is; null leaves her to her clips. */
  dance(pose: Pose | null, much: number) { this.dancing = pose && this.rig && much > 0 ? { pose, much } : null }
  private get danced() { return this.dancing ? this.dancing.much * this.free : 0 }

  /** Once a frame. */
  step(milliseconds: number) {
    const camera = this.scene.activeCamera
    if (!camera) return
    const eye = camera.globalPosition, here = this.root.getAbsolutePosition()
    const away = Math.hypot(eye.x - here.x, eye.z - here.z)
    if ((away <= AWAKE) !== this.awake) {
      this.awake = !this.awake
      for (const name of CLIPS) if (this.awake) this.clips[name].play(true); else this.clips[name].pause()
    }
    if (!this.awake) return
    const seconds = Math.min(milliseconds, 100) / 1000
    this.clock += seconds
    for (const name of CLIPS) {
      const goal = name === this.clip ? 1 : 0
      if (this.weight[name] === goal) continue
      this.weight[name] = Math.max(0, Math.min(1, this.weight[name] + Math.sign(goal - this.weight[name]) * seconds / .45))
      this.clips[name].setWeightForAllAnimatables(this.weight[name])
    }
    this.free = Math.max(0, Math.min(1, this.free + (this.clip === 'idle' ? seconds : -seconds) / .6))
    const local = Vector3.TransformCoordinates(eye, this.root.getWorldMatrix().clone().invert())
    const met = local.z > 0 && away > .25 && away < 7 ? 1 : 0
    this.regard += (met - this.regard) * Math.min(1, seconds * 3)
    this.face(seconds)
  }

  /**
   * She looks at whoever is near, as far as a neck goes. The clips rewrite her
   * bones every frame, so this comes after them, from the head they left. So
   * does her dancing, which takes the bones over as far as she is dancing.
   */
  look() {
    const much = this.awake ? this.danced : 0
    if (much && this.rig && this.dancing) {
      const { solve, nodes } = this.rig
      solve.solve(this.dancing.pose)
      for (let i = 0; i < nodes.length; i++) {
        const own = nodes[i]!.rotationQuaternion!
        Quaternion.SlerpToRef(own, this.bone.set(...solve.turns[i]!), much, own)
      }
      const [x, y, z] = solve.hips, hips = nodes[0]!.position
      hips.set(hips.x + (x - hips.x) * much, hips.y + (y - hips.y) * much, hips.z + (z - hips.z) * much)
    }
    const eye = this.scene.activeCamera?.globalPosition, turn = this.head.rotationQuaternion
    if (!this.awake || !eye || !turn || !this.regard) return
    const above = Quaternion.Identity()
    for (let bone = this.head.parent as TransformNode | null; bone && bone !== this.top; bone = bone.parent as TransformNode | null) {
      if (bone.rotationQuaternion) bone.rotationQuaternion.multiplyToRef(above, above)
    }
    const now = above.multiply(turn), inside = this.top.getWorldMatrix().clone().invert()
    const facing = this.front.applyRotationQuaternion(now)
    const toward = Vector3.TransformCoordinates(eye, inside).subtractInPlace(Vector3.TransformCoordinates(this.head.getAbsolutePosition(), inside)).normalize()
    // Never past her own shoulders, whatever the clip has done.
    const yaw = Math.max(-1, Math.min(1, Math.atan2(toward.x, toward.z))), pitch = Math.max(-.4, Math.min(.4, Math.asin(toward.y)))
    const goal = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const whole = Quaternion.FromUnitVectorsToRef(facing.normalize(), goal, new Quaternion())
    const part = Quaternion.Slerp(Quaternion.Identity(), whole, this.regard * (.85 - .5 * much))
    this.head.rotationQuaternion = above.conjugate().multiply(part.multiply(now)).normalize()
  }

  private face(seconds: number) {
    const want: Partial<Record<FaceShape, number>> = { smile: this.clip === 'idle' ? .3 : .16, browUp: this.clip === 'listen' ? .35 : 0 }
    const much = this.danced
    if (much && this.dancing) {
      want.smile! += (Math.max(0, Math.min(1, this.dancing.pose[B.smile]!)) * .8 - want.smile!) * much
      want.browUp! += (Math.max(0, Math.min(1, this.dancing.pose[B.brow]!)) * .7 - want.browUp!) * much
    }
    if (this.line) want[mouthAt(this.line.steps, this.clock - this.line.from)] = .75
    if (this.clock > this.blinkAt + .16) this.blinkAt = this.clock + 2 + Math.random() * 3.5
    // Her eyelids rest a little down; wide open reads as startled.
    const lids = this.clock > this.blinkAt ? 1 : .28
    for (const [name, targets] of this.shapes) {
      const blink = name === 'blinkLeft' || name === 'blinkRight'
      const goal = blink ? lids : want[name] ?? 0, now = this.level.get(name) ?? 0
      const next = now + (goal - now) * Math.min(1, seconds * (blink ? 30 : 16))
      if (Math.abs(next - now) < 1e-4) continue
      this.level.set(name, next)
      for (const target of targets) target.influence = next
    }
  }
}

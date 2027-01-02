// The sisters' own models: face, outfit, clips, face and body shapes in one
// file each, with wigs, makeup, freckles and ink as files of their own to put
// on her. All made by tools/sisters-set and kept with Kind Robots, each checked
// against its digest. If one never arrives, the procedural figure
// (rigBody.ts) stands in her place.
import { AnimationGroup, BoundingInfo, Color3, Matrix, MorphTarget, PBRMaterial, Quaternion, RawTexture, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core'
import type { AbstractMesh, AssetContainer, BaseTexture, Mesh, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { B, DANCE_BONES, DanceRig, buildOf } from '../../../packages/choreography/index.ts'
import type { Build, Held, Pose } from '../../../packages/choreography/index.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { clothOf, dyePixels, dyesFor } from './sisterDye.ts'
import type { Dye } from './sisterDye.ts'
import { drawPattern } from '../../../packages/costumes/index.ts'
import type { Body, Outfit, Wall } from '../../../packages/costumes/index.ts'
import { Bones, SisterCostume, SuitLight, gloved, measured } from './sisterCostume.ts'
import { layOver, studioFor } from './sisterStudio.ts'
import type { Studio } from './sisterStudio.ts'
import { FACE_SHAPES, mouthAt, mouthSteps, mouthTime } from './mouthShapes.ts'
import type { FaceShape, MouthStep } from './mouthShapes.ts'
import { lazyRoomSet } from './roomSet.ts'

export const SISTERS_SET = 'sister-studio'
/** Farther than this from the camera she holds still, to spare a headset. */
const AWAKE = 16
const CLIPS = ['idle', 'speak', 'listen'] as const
type Clip = (typeof CLIPS)[number]
type Clips = Record<Clip, AnimationGroup>

/** Her own file at once; wigs, makeup and ink only when somebody wears them. */
const sisterFile = lazyRoomSet(SISTERS_SET)
const open = (data: ArrayBuffer, scene: Scene, name: string) =>
  LoadAssetContainerAsync(new Uint8Array(data), scene, { pluginExtension: '.glb', name, pluginOptions: { gltf: { useSRGBBuffers: false } } })

/** A clear picture's pixels, to lay over another of the same size. */
const layers = new Map<string, Promise<ImageData | null>>()
function layer(name: string, size: number) {
  const key = name + '@' + size
  let found = layers.get(key)
  if (!found) {
    found = (async () => {
      const data = await sisterFile(name)
      if (!data) return null
      const picture = await createImageBitmap(new Blob([data], { type: 'image/webp' }))
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d', { willReadFrequently: true })
      context?.drawImage(picture, 0, 0, size, size)
      picture.close()
      return context?.getImageData(0, 0, size, size) ?? null
    })().catch(() => null)
    layers.set(key, found)
  }
  return found
}

/** One part whose shape follows the body sliders: worked out once per change, so standing there costs nothing extra. */
class Shaped {
  private readonly mesh: Mesh
  private readonly at: Float32Array
  private readonly facing: Float32Array
  private readonly moves: { name: string; at: Float32Array; facing: Float32Array | null }[] = []
  constructor(mesh: Mesh) {
    const manager = mesh.morphTargetManager!
    this.mesh = mesh
    this.at = Float32Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!)
    this.facing = Float32Array.from(mesh.getVerticesData(VertexBuffer.NormalKind)!)
    for (let i = 0; i < manager.numTargets; i++) {
      const target = manager.getTarget(i), at = target.getPositions(), facing = target.getNormals()
      // Babylon keeps where each point ends up; what is wanted here is how far it goes.
      if (at) this.moves.push({ name: target.name, at: Float32Array.from(at, (v, j) => v - this.at[j]!), facing: facing && Float32Array.from(facing, (v, j) => v - this.facing[j]!) })
    }
    mesh.morphTargetManager = null
    manager.dispose()
  }
  set(shape: Record<string, number>) {
    const at = this.at.slice(), facing = this.facing.slice()
    for (const move of this.moves) {
      const share = shape[move.name] ?? 0
      if (!share) continue
      for (let i = 0; i < at.length; i++) at[i] = at[i]! + move.at[i]! * share
      if (move.facing) for (let i = 0; i < facing.length; i++) facing[i] = facing[i]! + move.facing[i]! * share
    }
    for (let i = 0; i < facing.length; i += 3) {
      const long = Math.hypot(facing[i]!, facing[i + 1]!, facing[i + 2]!) || 1
      facing[i] = facing[i]! / long; facing[i + 1] = facing[i + 1]! / long; facing[i + 2] = facing[i + 2]! / long
    }
    this.mesh.setVerticesData(VertexBuffer.PositionKind, at, true)
    this.mesh.setVerticesData(VertexBuffer.NormalKind, facing, true)
    // New points forget the size her bones give them: without this her body is a centimetre wide to whatever decides what is in
    // view, and is gone as soon as her feet are. With room to spare for arms that go up and out.
    this.mesh.refreshBoundingInfo({ applySkeleton: true })
    const { minimum, maximum } = this.mesh.getBoundingInfo(), room = maximum.subtract(minimum).scaleInPlace(.3)
    this.mesh.setBoundingInfo(new BoundingInfo(minimum.subtract(room), maximum.add(room)))
  }
}

/** Glow is multiplied by the picture: a lift for the hall's soft light, not a shine. */
const LIFT = .34
function paint(look: StandardMaterial, hex: string) {
  look.diffuseColor = Color3.FromHexString(hex)
  look.emissiveColor = look.diffuseColor.scale(LIFT)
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
      const shine = from.name === 'hair' || from.name === 'buzz' || from.name === 'boots' ? .12 : .03
      look.specularColor = new Color3(shine, shine, shine)
      look.specularPower = 24
      look.emissiveColor = new Color3(LIFT, LIFT, LIFT)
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
export function danceRig(container: AssetContainer): { solve: DanceRig; nodes: TransformNode[] } | null {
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
  /** Each material with the picture it was painted with, and what has been done to it since. */
  private readonly painted: Map<string, { look: StandardMaterial; picture: BaseTexture; done: string }>
  private readonly materials: Map<string, StandardMaterial>
  private readonly parts: Map<string, AbstractMesh>
  private readonly shaped: Shaped[] = []
  private readonly seats: Map<string, TransformNode>
  private wig: { style: string; container: AssetContainer; mesh: AbstractMesh } | null = null
  private worn = ''
  private built = ''
  private dressing = 0
  private previewContainer: AssetContainer | null = null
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
  private dancing: { pose: Pose; much: number; held: readonly Held[] | undefined } | null = null
  /** How much of her is free to dance: nothing while she talks with someone. */
  private free = 1
  private readonly bone = new Quaternion()
  /** Her bones as she was made, to cut a costume on. */
  private readonly bones: Bones
  /** What a world has given her to wear, over the look she has saved. */
  private costume: { outfit: Outfit; key: string; worn: SisterCostume | null; body: Body | null } | null = null
  private suitLight: SuitLight | null = null

  private constructor(slug: CompanionSlug, scene: Scene, container: AssetContainer, root: TransformNode, clips: Clips, top: TransformNode, head: TransformNode, materials: Map<string, StandardMaterial>) {
    this.slug = slug
    this.painted = new Map([...materials].flatMap(([name, look]) => look.diffuseTexture ? [[name, { look, picture: look.diffuseTexture, done: '' }]] : []))
    this.materials = materials
    this.parts = new Map(container.meshes.map(mesh => [mesh.name, mesh]))
    this.seats = new Map(container.transformNodes.filter(node => node.name.startsWith('wig-')).map(node => [node.name.slice(4), node]))
    this.scene = scene; this.root = root; this.clips = clips; this.top = top; this.head = head
    this.bones = new Bones(top, container.transformNodes)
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
      if (!FACE_SHAPES.includes(manager.getTarget(0).name as FaceShape)) { this.shaped.push(new Shaped(mesh as Mesh)); continue }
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

  static async load(scene: Scene, slug: CompanionSlug, preview?: ArrayBuffer): Promise<SisterModel | null> {
    const glb = preview ?? await sisterFile(slug + '.glb')
    if (!glb) return null
    let container: AssetContainer | null = null
    try {
      const found = container = await open(glb, scene, slug + '.glb')
      const top = found.rootNodes[0] as TransformNode | undefined
      const head = found.transformNodes.find(node => node.name === 'Head')
      const [idle, speak, listen] = CLIPS.map(name => found.animationGroups.find(group => group.name === name))
      if (!top || !head || !idle || !speak || !listen) { found.dispose(); return null }
      const materials = dress(found, slug, scene)
      found.addAllToScene()
      const root = new TransformNode('companion-' + slug + '-model', scene)
      top.parent = root
      const model = new SisterModel(slug, scene, found, root, { idle, speak, listen }, top, head, materials)
      if (preview) model.previewContainer = found
      return model
    } catch {
      container?.dispose()
      return null
    }
  }

  disposePreview() {
    if (!this.previewContainer) return
    for (const material of this.materials.values()) material.dispose(false, true)
    this.previewContainer.dispose()
    this.previewContainer = null
    this.root.dispose()
  }

  /**
   * Put a saved look on her: shape, hair, makeup, ink, jewelry and colours.
   * Only what changed is redone, and a newer call takes over from an older one.
   * Resolves true once she wears all of this look. An outfit is a world's own
   * costume, in place of her saved clothes; her shape, hair and face stay hers.
   */
  async wear(saved: PlayerAppearance, outfit: Outfit | null = null): Promise<boolean> {
    const look = outfit ? { ...saved, outfit: outfit.suit, gloves: outfit.trim } : saved
    const turn = ++this.dressing, studio = studioFor(this.slug, look), dyes = dyesFor(this.slug, look)
    const current = () => turn === this.dressing
    this.root.scaling.setAll(studio.size)
    const shape = JSON.stringify(studio.shape)
    if (shape !== this.built) { this.built = shape; for (const part of this.shaped) part.set(studio.shape) }
    this.parts.get('jewelry')?.setEnabled(studio.jewelry)
    this.parts.get('shade')?.setEnabled(!!studio.eyeshadow)
    this.parts.get('buzz')?.setEnabled(studio.cropped)
    const shade = this.materials.get('shade'), buzz = this.materials.get('buzz')
    if (shade && studio.eyeshadow) paint(shade, studio.eyeshadow)
    if (buzz) paint(buzz, look.hair)
    if (!await this.style(studio, current)) return false
    this.fit(outfit, JSON.stringify([shape, studio.wig]))
    for (const name of this.painted.keys()) {
      const over = name === 'face' || name === 'tattoo' ? studio.over[name] : []
      const own = name === 'hair' ? 'dyes' in studio.hair ? studio.hair.dyes : [] : dyes.get(name) ?? []
      if (!await this.repaint(name, own, over, current, name === 'suit' ? outfit : null)) return false
    }
    this.worn = JSON.stringify(saved)
    return true
  }
  /** The look she has fully on, as JSON; empty until the first. */
  wearing() { return this.worn }

  /** Puts a costume's pieces on her, cut to how she is now, or takes them off. */
  private fit(outfit: Outfit | null, key: string) {
    if ((this.costume?.outfit ?? null) === outfit && (!outfit || this.costume!.key === key)) return
    this.costume?.worn?.dispose(); this.costume = null
    const skin = this.parts.get('body') as Mesh | undefined, names = skin?.skeleton?.bones.map(bone => bone.name) ?? []
    if (outfit) {
      const seat = this.wig && this.seats.get(this.wig.style), sits = seat ? { mesh: this.wig!.mesh, seat: Matrix.Compose(seat.scaling, seat.rotationQuaternion ?? Quaternion.Identity(), seat.position).multiply(this.bones.rest[this.bones.index('Head')]!) } : null
      const body = measured(this.bones, [this.parts.get('suit'), this.parts.get('boots'), skin], this.parts.get('buzz'), sits)
      this.costume = { outfit, key, body, worn: body && new SisterCostume(this.scene, this.top, this.bones, outfit, body) }
    }
    if (skin) gloved(skin, this.costume?.body ?? null, names, outfit?.gloves)
  }
  /** For the browser smoke and support: whether a costume is on her, and what is wrong with how it is drawn if anything is. */
  dressedAs(): string { const { outfit, worn } = this.costume ?? {}, wrong = worn?.broken(); return !worn ? 'her own' : wrong ? 'broken ' + wrong : outfit!.name }
  /** What the music does to the light of her costume; 1 at rest. */
  glow(much: number) { this.costume?.worn?.glow(much); if (this.suitLight) this.suitLight.much = much }
  /** After her bones have moved: the cloth goes along. `wall` is something flat to keep it behind. */
  drape(milliseconds: number, wall: Wall | null = null) {
    if (this.awake) this.costume?.worn?.update(Math.min(milliseconds, 100) / 1000, this.root.getAbsolutePosition().y, wall)
  }

  /** Take off one wig and put on another. A wig that cannot be had leaves her own cropped hair, never a gap. */
  private async style(studio: Studio, current: () => boolean): Promise<boolean> {
    if (studio.wig !== (this.wig?.style ?? null)) {
      const seat = studio.wig ? this.seats.get(studio.wig) : undefined
      let next: typeof this.wig = null
      if (studio.wig && seat) {
        const data = await sisterFile(`hair-${studio.wig}.glb`)
        if (!current()) return false
        if (data) {
          try {
            const container = await open(data, this.scene, studio.wig)
            const mesh = container.meshes.find(found => found.getTotalVertices() > 0)
            if (!current() || !mesh) { container.dispose(); if (!current()) return false }
            else next = { style: studio.wig, container, mesh }
          } catch { /* cropped below */ }
        }
      }
      this.takeOff()
      if (next) {
        const looks = dress(next.container, this.slug, this.scene)
        next.container.addAllToScene()
        // Out of its own file's root and onto her head, which already faces the right way.
        next.mesh.parent = seat!
        next.mesh.position.setAll(0); next.mesh.rotationQuaternion = Quaternion.Identity(); next.mesh.scaling.setAll(1)
        this.wig = next
        const look = looks.get('hair')
        if (look?.diffuseTexture) { this.materials.set('hair', look); this.painted.set('hair', { look, picture: look.diffuseTexture, done: '' }) }
      } else if (studio.wig) this.parts.get('buzz')?.setEnabled(true)
    }
    const hair = this.materials.get('hair')
    if (hair) paint(hair, 'tint' in studio.hair ? studio.hair.tint : '#ffffff')
    return true
  }
  private takeOff() {
    const painted = this.painted.get('hair')
    if (painted && painted.look.diffuseTexture !== painted.picture) painted.look.diffuseTexture?.dispose()
    painted?.picture.dispose()
    painted?.look.dispose()
    this.painted.delete('hair'); this.materials.delete('hair')
    this.wig?.mesh.dispose()
    this.wig?.container.dispose()
    this.wig = null
  }

  /** One material's picture again from the original, dyed and with its layers on. */
  private async repaint(name: string, dyes: readonly Dye[], over: readonly string[], current: () => boolean, outfit: Outfit | null = null): Promise<boolean> {
    const painted = this.painted.get(name)!, { look, picture } = painted, body = this.costume?.body, pattern = body && outfit?.pattern, key = dyes.length || over.length || pattern ? JSON.stringify([dyes, over, pattern ? outfit!.name : '']) : ''
    if (painted.done === key) return true
    let next = picture
    if (key) {
      try {
        const { width, height } = picture.getSize()
        const clear = (await Promise.all(over.map(file => layer(file, width)))).filter(found => found !== null)
        const read = await picture.readPixels()
        if (!current()) return false
        if (!read) return true
        const pixels = new Uint8Array(new Uint8Array(read.buffer, read.byteOffset, width * height * 4))
        // A band at a time, so that a headset keeps drawing.
        for (let row = 0; row < height; row += 64) {
          const from = row * width, to = Math.min(height, row + 64) * width
          if (dyes.length) dyePixels(pixels, pattern ? dyes.filter(dye => !dye.cloth) : dyes, from, to)
          for (const found of clear) layOver(pixels, found.data, from, to)
          await new Promise(resolve => setTimeout(resolve))
          if (!current()) return false
        }
        if (pattern) {
          const mesh = this.parts.get(name)!, cloth = { positions: mesh.getVerticesData(VertexBuffer.PositionKind)!, uvs: mesh.getVerticesData(VertexBuffer.UVKind)!, indices: mesh.getIndices()! }
          for (const _ of drawPattern(pixels, width, height, cloth, body, pattern, clothOf(this.slug, name))) { await new Promise(resolve => setTimeout(resolve)); if (!current()) return false }
        }
        next = RawTexture.CreateRGBATexture(pixels, width, height, this.scene, true, false)
        next.anisotropicFilteringLevel = picture.anisotropicFilteringLevel
      } catch { return true }
    }
    const old = look.diffuseTexture
    look.diffuseTexture = next
    painted.done = key
    if (name === 'suit') { if (pattern) this.suitLight ??= new SuitLight(look); if (this.suitLight) this.suitLight.isOn = !!pattern }
    if (old && old !== picture && old !== next) old.dispose()
    return true
  }

  /** How high she reaches, hair included, in metres above her feet. */
  tall(): number {
    const foot = this.root.getAbsolutePosition().y
    this.root.computeWorldMatrix(true)
    const head = this.head.computeWorldMatrix(true).getTranslation().y - foot
    if (!this.wig) return head + .3 * this.root.scaling.y
    this.wig.mesh.computeWorldMatrix(true)
    return Math.max(head + .25, this.wig.mesh.getBoundingInfo().boundingBox.maximumWorld.y - foot)
  }
  /** Everything of hers that is drawn. */
  drawn(): AbstractMesh[] { return this.root.getChildMeshes(false).filter(mesh => mesh.isEnabled()) }

  /** What she is doing now; the clips fade into one another. */
  act(clip: Clip) { this.clip = clip; if (clip !== 'speak') this.line = null }
  /** The line the voice starts on, or the letter it has reached in it. */
  say(text: string, char = 0) {
    if (char && this.line) this.line.from = this.clock - mouthTime(this.line.steps, char)
    else this.line = { steps: mouthSteps(text), from: this.clock }
  }

  /** The pose she is to dance, how much of her movement it is, and what her hands are kept on; null leaves her to her clips. */
  dance(pose: Pose | null, much: number, held?: readonly Held[]) { this.dancing = pose && this.rig && much > 0 ? { pose, much, held } : null }
  build() { return { leg: this.rig?.solve.size ?? 1, size: this.root.scaling.y } }
  /** What somebody who plays something has to know of her body; null while nothing can move it. */
  frame(): Build | null { return this.rig ? buildOf(this.rig.solve) : null }
  private get danced() { return this.dancing ? this.dancing.much * this.free : 0 }

  /** Once a frame. She holds still for anybody further off than `awake`. */
  step(milliseconds: number, awake = AWAKE) {
    const camera = this.scene.activeCamera
    if (!camera) return
    const eye = camera.globalPosition, here = this.root.getAbsolutePosition()
    const away = Math.hypot(eye.x - here.x, eye.z - here.z)
    if ((away <= awake) !== this.awake) {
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
      solve.solve(this.dancing.pose, this.dancing.held)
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

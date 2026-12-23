// Shows what stands round the Infinite Gallery's screens (t-032 Phase 3): the
// frames, the Wall of Wonders' studio, the Dreamscape's lanterns, the rings
// of light to stand in and the lit border of a chosen screen. The shapes come
// from gallery-core (kit.ts, frames.ts, stage.ts); here each whole set is one
// mesh with its light worked into its colours, so all of it together costs a
// headset no more draw calls than the plain boxes and rings it replaced.
import { Constants, Material, Mesh, StandardMaterial, Color3, VertexData } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import type { KitMesh } from '../../../packages/gallery-core/kit.ts'
import { rgb } from '../../../packages/gallery-core/kit.ts'
import { buildFrames, buildOutline, surroundings } from '../../../packages/gallery-core/frames.ts'
import type { FrameSetting } from '../../../packages/gallery-core/frames.ts'
import { markerBeacon, markerRing } from '../../../packages/gallery-core/stage.ts'
import type { Stage } from '../../../packages/gallery-core/stage.ts'
import type { Perch } from '../../../packages/gallery-core/dreamscape.ts'
import type { GalleryEnvironment, SurfacePose } from '../../../packages/gallery-core/screens.ts'

const OUTLINE = rgb('#ffd23f')
/** How much of what lies under it a mirroring floor lets through. */
const CLEAR = 0.3

export class GalleryDressing {
  readonly #scene: Scene
  readonly #root: TransformNode
  readonly #solid: StandardMaterial
  readonly #light: StandardMaterial
  readonly #deck: StandardMaterial
  readonly #meshes = new Map<string, Mesh>()
  #ringOf = ''

  constructor(scene: Scene, root: TransformNode) {
    this.#scene = scene; this.#root = root
    const unlit = (name: string) => {
      const m = new StandardMaterial('gallery-dressing-' + name, scene)
      m.disableLighting = true; m.fogEnabled = false
      m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.White()
      return m
    }
    this.#solid = unlit('solid')
    this.#light = unlit('light')
    this.#light.alphaMode = Constants.ALPHA_ADD; this.#light.disableDepthWrite = true; this.#light.backFaceCulling = false
    this.#light.transparencyMode = Material.MATERIAL_ALPHABLEND
    this.#deck = unlit('deck')
  }

  /** One mesh by name, made again from new data; nothing at all when there is none. */
  #put(name: string, data: KitMesh | null, material: StandardMaterial): Mesh | undefined {
    if (!data?.indices.length) { this.#meshes.get(name)?.dispose(); this.#meshes.delete(name); return undefined }
    let mesh = this.#meshes.get(name)
    if (!mesh) {
      mesh = new Mesh('gallery-' + name, this.#scene)
      mesh.parent = this.#root; mesh.material = material
      mesh.isPickable = false; mesh.checkCollisions = false; mesh.applyFog = false
      mesh.hasVertexAlpha = material === this.#light
      this.#meshes.set(name, mesh)
    }
    const v = new VertexData()
    v.positions = data.positions; v.colors = data.colors; v.indices = data.indices
    v.applyToMesh(mesh)
    return mesh
  }

  /** Frames round every picture that can be seen, and what the floating ones hang from. */
  frames(poses: readonly SurfacePose[], setting: FrameSetting, mounts: boolean) { this.#put('frames', buildFrames(poses, setting, mounts), this.#solid) }
  /** The lit border of the screen whose controls are open. */
  outline(pose: SurfacePose | null, setting: FrameSetting) { this.#put('outline', pose && buildOutline(pose, setting, OUTLINE), this.#solid) }

  /** What stands round the screens; null for nothing. `mirrored`: the floor lets the screens' reflections show through. */
  stage(stage: Stage | null, mirrored: boolean) {
    this.#put('stage', stage && stage.solid, this.#solid)
    this.#put('stage-light', stage && stage.glow, this.#light)
    this.#put('deck', stage && stage.deck, this.#deck)
    this.#deck.alpha = mirrored ? 1 - CLEAR : 1
    const block = this.#put('stage-block', stage && stage.block, this.#solid)
    // Bumped into, never drawn.
    if (block) { block.visibility = 0; block.checkCollisions = true }
  }

  /** Rings of light at each spot, and a light over every one but the one being stood in: two draw calls, however many there are. */
  markers(perches: readonly Perch[], current: number, kind: 'petals' | 'inlay', radius: number, environment: GalleryEnvironment) {
    const color = environment === 'void' ? rgb('#ffdca3') : surroundings(environment).accent, of = [kind, radius, ...color].join()
    if (of !== this.#ringOf || !this.#meshes.has('spots')) {
      this.#ringOf = of
      for (const [name, data] of [['spots', markerRing(kind, radius, color)], ['spot-lights', markerBeacon(color)]] as const) this.#put(name, data, this.#solid)!.alwaysSelectAsActiveMesh = true
    }
    const place = (name: string, list: readonly Perch[], up: number) => {
      const mesh = this.#meshes.get(name)!, matrices = new Float32Array(Math.max(1, list.length) * 16)
      list.forEach(({ position: [x, y, z] }, i) => { matrices[i * 16] = matrices[i * 16 + 5] = matrices[i * 16 + 10] = matrices[i * 16 + 15] = 1; matrices[i * 16 + 12] = x; matrices[i * 16 + 13] = y + up; matrices[i * 16 + 14] = z })
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, true)
      mesh.setEnabled(list.length > 0)
    }
    place('spots', perches, kind === 'inlay' ? 0.015 : 0)
    place('spot-lights', perches.filter((_, i) => i !== current), 1.15)
  }

  dispose() {
    for (const mesh of this.#meshes.values()) mesh.dispose()
    this.#meshes.clear()
    for (const m of [this.#solid, this.#light, this.#deck]) m.dispose()
  }
}

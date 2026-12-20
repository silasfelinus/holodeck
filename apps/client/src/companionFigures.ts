// Serendipity and Sabrina standing in the room, wearing their saved looks.
// With the avatar body provisioned they are rigged VRoid humanoids (vrmBody)
// whose hair, skin, top and shorts/shoes take the saved colors, breathing and
// turning their heads toward a nearby viewer; without it, a simple procedural
// body. Colors come only from Kind Robots' saved looks. Signed out: Serendipity in her default look, no
// Sabrina. Non-pickable and non-colliding, so they never block a doorway or
// a placement ray. Quest 2 budget: 6 meshes and 5 materials per sister.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Scene } from '@babylonjs/core'
import type { VrmBody, VrmKit } from './vrmBody.ts'
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_SPOTS, companionCast } from './companionCast.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

type Figure = { root: TransformNode; meshes: Mesh[]; materials: StandardMaterial[]; label: DynamicTexture; key: string; body?: VrmBody }

export class CompanionFigures {
  private readonly scene: Scene
  private readonly figures = new Map<CompanionSlug, Figure>()
  private kit: VrmKit | null = null
  private cast: readonly CompanionAccount[] | null = null
  constructor(scene: Scene) { this.scene = scene }
  /** Which sisters are standing, for tests and the browser smoke. */
  present(): CompanionSlug[] { return [...this.figures.keys()] }
  /** Whether they wear the rigged body (true) or the simple fallback. */
  rigged() { return this.kit !== null }
  /** Every visible mesh, for the mirror's render list. */
  meshes(): AbstractMesh[] { return [...this.figures.values()].flatMap(f => f.body ? f.body.meshes : f.meshes) }
  /** Swap in the rigged body once it has loaded. */
  useKit(kit: VrmKit) {
    this.kit = kit
    for (const figure of this.figures.values()) this.dispose(figure)
    this.figures.clear()
    this.update(this.cast)
  }
  /** Breathe, and look at a viewer within six metres in front of her. */
  tick(seconds: number, viewer: Vector3 | undefined) {
    for (const figure of this.figures.values()) {
      if (!figure.body) continue
      figure.body.breathe(seconds)
      let pitch = 0, yaw = 0
      if (viewer) {
        const local = Vector3.TransformCoordinates(viewer, figure.root.getWorldMatrix().clone().invert())
        const ahead = Math.hypot(local.x, local.z)
        if (ahead < 6 && local.z > 0.2) {
          // The rig's own left is Babylon -x (the glTF root mirrors x).
          yaw = Math.atan2(-local.x, local.z)
          pitch = Math.atan2((this.kit?.eyes ?? 1.45) - local.y, ahead) * 0.8
        }
      }
      figure.body.look(pitch, yaw)
    }
  }
  update(list: readonly CompanionAccount[] | null) {
    this.cast = list
    const cast = companionCast(list)
    const wanted = new Set(cast.map(c => c.slug))
    for (const [slug, figure] of this.figures) if (!wanted.has(slug)) { this.dispose(figure); this.figures.delete(slug) }
    for (const { slug, appearance } of cast) {
      const key = JSON.stringify(appearance)
      const existing = this.figures.get(slug)
      if (existing?.key === key) continue
      if (existing?.body) { existing.body.paint(appearance); existing.key = key; continue }
      if (existing) this.dispose(existing)
      this.figures.set(slug, this.build(slug, appearance, key))
    }
  }
  private build(slug: CompanionSlug, look: PlayerAppearance, key: string): Figure {
    const scene = this.scene
    const root = new TransformNode('companion-' + slug, scene)
    root.position.copyFromFloats(...COMPANION_SPOTS[slug])
    root.rotation.y = Math.PI // face the spawn
    const paint = (channel: string, hex: string) => {
      const material = new StandardMaterial('companion-' + slug + '-' + channel, scene)
      material.diffuseColor = Color3.FromHexString(hex)
      material.specularColor = new Color3(0.08, 0.08, 0.08)
      return material
    }
    if (this.kit) return this.buildRigged(slug, look, key, root)
    const skin = paint('skin', look.skin), hair = paint('hair', look.hair)
    const outfit = paint('outfit', look.outfit), gloves = paint('gloves', look.gloves)
    const meshes: Mesh[] = []
    const add = (mesh: Mesh, material: StandardMaterial, x: number, y: number, z: number) => {
      mesh.parent = root
      mesh.position.set(x, y, z)
      mesh.material = material
      mesh.isPickable = false
      mesh.checkCollisions = false
      meshes.push(mesh)
      return mesh
    }
    // A standing figure: long coat, head, hair cap, two hands. Slightly
    // taller than a seated player's fallback so the sisters read as people.
    const coat = add(MeshBuilder.CreateCapsule('companion-coat-' + slug, { height: 1.32, radius: 0.24, tessellation: 12, subdivisions: 1 }, scene), outfit, 0, 0.82, 0)
    coat.scaling.set(1, 1, 0.7)
    add(MeshBuilder.CreateSphere('companion-head-' + slug, { diameter: 0.34, segments: 10 }, scene), skin, 0, 1.66, 0)
    const cap = add(MeshBuilder.CreateSphere('companion-hair-' + slug, { diameterX: 0.38, diameterY: 0.3, diameterZ: 0.38, segments: 8, slice: 0.55 }, scene), hair, 0, 1.72, 0.015)
    cap.rotation.x = Math.PI
    for (const side of [-1, 1]) add(MeshBuilder.CreateBox('companion-hand-' + slug + side, { width: 0.1, height: 0.13, depth: 0.08 }, scene), gloves, side * 0.33, 0.8, 0.02)
    const { label, card } = this.nameCard(slug, look, root, 2.08, add)
    return { root, meshes, materials: [skin, hair, outfit, gloves, card], label, key }
  }
  private nameCard(slug: CompanionSlug, look: PlayerAppearance, root: TransformNode, height: number, add: (mesh: Mesh, material: StandardMaterial, x: number, y: number, z: number) => Mesh) {
    const scene = this.scene
    // Name card above her head, readable from the spawn.
    const label = new DynamicTexture('companion-label-' + slug, { width: 512, height: 128 }, scene, true)
    const ctx = label.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#0b1424'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = look.outfit
    ctx.fillRect(0, 0, 512, 10)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4f7fb'
    ctx.font = 'bold 56px sans-serif'
    ctx.fillText(COMPANION_NAMES[slug], 256, 70, 490)
    label.update(true)
    const card = new StandardMaterial('companion-' + slug + '-label', scene)
    card.diffuseTexture = label
    card.emissiveColor = new Color3(1, 1, 1)
    card.disableLighting = true
    card.backFaceCulling = false
    const plate = add(MeshBuilder.CreatePlane('companion-label-' + slug, { width: 0.9, height: 0.225 }, scene), card, 0, height, 0)
    plate.billboardMode = Mesh.BILLBOARDMODE_Y
    return { label, card }
  }
  private buildRigged(slug: CompanionSlug, look: PlayerAppearance, key: string, root: TransformNode): Figure {
    const body = this.kit!.instantiate(slug)
    body.root.parent = root
    body.paint(look)
    const meshes: Mesh[] = []
    const add = (mesh: Mesh, material: StandardMaterial, x: number, y: number, z: number) => {
      mesh.parent = root; mesh.position.set(x, y, z); mesh.material = material
      mesh.isPickable = false; mesh.checkCollisions = false; meshes.push(mesh)
      return mesh
    }
    const { label, card } = this.nameCard(slug, look, root, this.kit!.top + 0.28, add)
    return { root, meshes, materials: [card], label, key, body }
  }
  private dispose(figure: Figure) {
    figure.body?.dispose()
    for (const mesh of figure.meshes) mesh.dispose()
    for (const material of figure.materials) material.dispose()
    figure.label.dispose()
    figure.root.dispose()
  }
}

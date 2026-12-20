// Serendipity and Sabrina standing in the room, wearing their saved looks.
// A placeholder procedural body (the same proportions as a player avatar's
// fallback body) until the rigged sisters land; colors come only from Kind
// Robots' saved looks. Signed out: Serendipity in her default look, no
// Sabrina. Non-pickable and non-colliding, so they never block a doorway or
// a placement ray. Quest 2 budget: 6 meshes and 5 materials per sister.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { COMPANION_DEFAULTS, COMPANION_NAMES, COMPANION_SLUGS } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

/** Babylon world metres, between the spawn and the hub dais, facing the spawn. */
export const COMPANION_SPOTS: Record<CompanionSlug, [number, number, number]> = {
  serendipity: [-1.3, 0, -3.4],
  sabrina: [1.3, 0, -3.4],
}

/** Which sisters stand in the room, in which look. Null means signed out. */
export function companionCast(list: readonly CompanionAccount[] | null): { slug: CompanionSlug; appearance: PlayerAppearance }[] {
  if (!list) return [{ slug: 'serendipity', appearance: { ...COMPANION_DEFAULTS.serendipity } }]
  return COMPANION_SLUGS.flatMap(slug => {
    const found = list.find(c => c.slug === slug)
    return found ? [{ slug, appearance: { ...found.appearance } }] : []
  })
}

type Figure = { root: TransformNode; meshes: Mesh[]; materials: StandardMaterial[]; label: DynamicTexture; key: string }

export class CompanionFigures {
  private readonly scene: Scene
  private readonly figures = new Map<CompanionSlug, Figure>()
  constructor(scene: Scene) { this.scene = scene }
  /** Which sisters are standing, for tests and the browser smoke. */
  present(): CompanionSlug[] { return [...this.figures.keys()] }
  update(list: readonly CompanionAccount[] | null) {
    const cast = companionCast(list)
    const wanted = new Set(cast.map(c => c.slug))
    for (const [slug, figure] of this.figures) if (!wanted.has(slug)) { this.dispose(figure); this.figures.delete(slug) }
    for (const { slug, appearance } of cast) {
      const key = JSON.stringify(appearance)
      const existing = this.figures.get(slug)
      if (existing?.key === key) continue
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
    const plate = add(MeshBuilder.CreatePlane('companion-label-' + slug, { width: 0.9, height: 0.225 }, scene), card, 0, 2.08, 0)
    plate.billboardMode = Mesh.BILLBOARDMODE_Y
    return { root, meshes, materials: [skin, hair, outfit, gloves, card], label, key }
  }
  private dispose(figure: Figure) {
    for (const mesh of figure.meshes) mesh.dispose()
    for (const material of figure.materials) material.dispose()
    figure.label.dispose()
    figure.root.dispose()
  }
}

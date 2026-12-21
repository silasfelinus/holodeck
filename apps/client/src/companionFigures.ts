// Original skinned companion preview. Each sister uses an independent instance
// of the same humanoid rig, with her saved wardrobe palette and distinct hair.
// The catalog-approved portrait rig will replace this preview in t-082.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Skeleton, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_SPOTS, companionCast } from './companionCast.ts'
import { buildRigBody } from './rigBody.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

type Figure = { root: TransformNode; meshes: Mesh[]; materials: StandardMaterial[]; label: DynamicTexture; key: string; skeleton: Skeleton; idle: () => void }

export class CompanionFigures {
  private readonly scene: Scene
  private readonly figures = new Map<CompanionSlug, Figure>()
  private talking: CompanionSlug | null = null
  constructor(scene: Scene) { this.scene = scene }
  /** The sister now speaking a reply nods along; null stops her. */
  speaking(slug: CompanionSlug | null) { this.talking = slug }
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
    root.rotation.y = Math.PI
    const body = buildRigBody(scene, 'companion-' + slug + '-body', slug, look)
    body.root.parent = root
    const { skeleton, bones } = body
    const meshes: Mesh[] = [...body.meshes], materials: StandardMaterial[] = [...body.materials]
    // Small resting pose. These are true bone transforms, not detached limbs.
    bones[4]!.setRotation(new Vector3(0,slug === 'sabrina' ? -.075 : .075,0))
    let phase = 0
    const idle = () => {
      phase = (phase + Math.min(scene.getEngine().getDeltaTime(), 50) / 1000) % (Math.PI * 2 * 10)
      const breath = Math.sin(phase * 1.5)
      bones[2]!.setRotation(new Vector3(breath * .012, 0, 0))
      bones[6]!.setRotation(new Vector3(0, 0, .09 + breath * .018))
      bones[12]!.setRotation(new Vector3(0, 0, -.09 - breath * .018))
      const nod = this.talking === slug ? Math.sin(phase * 6.5) * .045 : 0
      bones[4]!.setRotation(new Vector3(nod, (slug === 'sabrina' ? -.075 : .075) + Math.sin(phase * .6) * .035, 0))
    }
    scene.registerBeforeRender(idle)
    const label = new DynamicTexture('companion-label-' + slug, { width: 512, height: 128 }, scene, true)
    const ctx = label.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#0b1424'; ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = look.outfit; ctx.fillRect(0, 0, 512, 10)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4f7fb'; ctx.font = 'bold 56px sans-serif'
    ctx.fillText(COMPANION_NAMES[slug], 256, 70, 490); label.update(true)
    const card = new StandardMaterial('companion-' + slug + '-label', scene)
    card.diffuseTexture = label; card.emissiveColor = new Color3(1,1,1)
    card.disableLighting = true; card.backFaceCulling = false
    const plate = MeshBuilder.CreatePlane('companion-label-' + slug, { width: .9, height: .225 }, scene)
    plate.parent = root; plate.position.set(0, look.pieces?.headwear === 'top-hat' ? 2.25 : 2.08, 0); plate.material = card
    plate.isPickable = false; plate.checkCollisions = false; plate.billboardMode = Mesh.BILLBOARDMODE_Y
    meshes.push(plate); materials.push(card)
    return { root, meshes, materials, label, key, skeleton, idle }
  }
  private dispose(figure: Figure) {
    this.scene.unregisterBeforeRender(figure.idle)
    for (const mesh of figure.meshes) mesh.dispose()
    figure.skeleton.dispose()
    for (const material of figure.materials) material.dispose()
    figure.label.dispose()
    figure.root.dispose()
  }
}

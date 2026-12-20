// Original skinned companion preview. Each sister uses an independent instance
// of the same humanoid rig, with her saved wardrobe palette and distinct hair.
// The catalog-approved portrait rig will replace this preview in t-082.
import { Bone, Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Skeleton, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_SPOTS, companionCast } from './companionCast.ts'
import { buildCompanionMesh, companionJoints } from './companionMesh.ts'
import type { Channel } from './companionMesh.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

type Figure = { root: TransformNode; meshes: Mesh[]; materials: StandardMaterial[]; label: DynamicTexture; key: string; skeleton: Skeleton; idle: () => void }

export class CompanionFigures {
  private readonly scene: Scene
  private readonly figures = new Map<CompanionSlug, Figure>()
  constructor(scene: Scene) { this.scene = scene }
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
    const palette: Record<Channel, string> = {
      skin: look.skin, hair: look.hair, outfit: look.outfit, gloves: look.gloves,
      accent: slug === 'sabrina' ? '#e8bf79' : '#49dbc8', white: '#f6eee5', dark: '#25222e', lip: slug === 'sabrina' ? '#a72e46' : '#a96567',
      bottom: '#25222e', footwear: look.gloves, headwear: look.outfit,
    }
    const skeleton = new Skeleton('companion-rig-' + slug, 'companion-rig-' + slug, scene)
    const bones: Bone[] = []
    for (const joint of companionJoints) {
      const parent = joint.parent < 0 ? null : bones[joint.parent]!
      const offset = joint.parent < 0 ? Vector3.Zero() : Vector3.FromArray(companionJoints[joint.parent]!.at)
      const local = Vector3.FromArray(joint.at).subtract(offset)
      bones.push(new Bone(joint.name, skeleton, parent, Matrix.Translation(local.x,local.y,local.z)))
    }
    const meshes: Mesh[] = [], materials: StandardMaterial[] = []
    for (const [channel, geometry] of Object.entries(buildCompanionMesh(slug, look.pieces))) {
      if (!geometry.positions.length) continue
      const material = new StandardMaterial('companion-' + slug + '-' + channel, scene)
      material.diffuseColor = Color3.FromHexString(palette[channel as Channel])
      material.specularColor = new Color3(.08,.08,.08)
      material.backFaceCulling = false
      const mesh = new Mesh('companion-mesh-' + slug + '-' + channel, scene)
      mesh.parent = root
      const data = new VertexData(), normals: number[] = []
      VertexData.ComputeNormals(geometry.positions, geometry.indices, normals)
      data.positions = geometry.positions; data.indices = geometry.indices; data.normals = normals
      data.applyToMesh(mesh)
      mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, geometry.joints, false, 4)
      mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, geometry.weights, false, 4)
      mesh.numBoneInfluencers = 4
      mesh.skeleton = skeleton
      mesh.material = material; mesh.isPickable = false; mesh.checkCollisions = false
      meshes.push(mesh); materials.push(material)
    }
    // Small resting pose. These are true bone transforms, not detached limbs.
    bones[5]!.setRotation(new Vector3(0,0,-.06))
    bones[11]!.setRotation(new Vector3(0,0,.06))
    bones[4]!.setRotation(new Vector3(0,slug === 'sabrina' ? -.075 : .075,0))
    let phase = 0
    const idle = () => {
      phase = (phase + Math.min(scene.getEngine().getDeltaTime(), 50) / 1000) % (Math.PI * 2 * 10)
      const breath = Math.sin(phase * 1.5)
      bones[2]!.setRotation(new Vector3(breath * .012, 0, 0))
      bones[6]!.setRotation(new Vector3(0, 0, .09 + breath * .018))
      bones[12]!.setRotation(new Vector3(0, 0, -.09 - breath * .018))
      bones[4]!.setRotation(new Vector3(0, (slug === 'sabrina' ? -.075 : .075) + Math.sin(phase * .6) * .035, 0))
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

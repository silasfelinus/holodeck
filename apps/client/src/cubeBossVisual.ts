import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core'
import type { Mesh, Scene } from '@babylonjs/core'
import { bossPlates, BOSS_PLATES } from '../../../packages/cube-world/bossVisual'

// One fixed set of non-pickable decorations. The gameplay mesh and hit ID
// remain owned by CubeArena; these never alter its bounds or ray routing.
export class CubeBossVisual {
  private root: TransformNode
  private plates: Mesh[] = []
  private material: StandardMaterial
  constructor(scene: Scene, parent: TransformNode) {
    this.root = new TransformNode('boss-armor-visual', scene)
    this.root.parent = parent
    this.material = new StandardMaterial('boss-armor-amethyst', scene)
    this.material.diffuseColor = Color3.FromHexString('#b95dee')
    this.material.specularColor = Color3.Black()
    for (let i = 0; i < BOSS_PLATES; i++) {
      const plate = MeshBuilder.CreateBox('boss-armor-' + i, { size: 0.30 }, scene)
      plate.parent = this.root
      plate.material = this.material
      plate.isPickable = false
      this.plates.push(plate)
    }
    this.hide()
  }
  show(mesh: Mesh, hp: number, maxHp: number, reduced: boolean) {
    this.root.position.copyFrom(mesh.position)
    this.root.scaling.copyFrom(mesh.scaling)
    this.root.rotation.copyFrom(mesh.rotation)
    this.material.emissiveColor = this.material.diffuseColor.scale(reduced ? 0.08 : 0.35)
    const layout = bossPlates(hp, maxHp)
    this.root.setEnabled(true)
    for (let i = 0; i < this.plates.length; i++) {
      const plate = this.plates[i]!
      const pose = layout[i]!
      plate.position.set(pose.x * 0.47, pose.y * 0.47, pose.z * 0.47)
      plate.setEnabled(pose.visible)
    }
  }
  hide() { this.root.setEnabled(false) }
  dispose() {
    this.root.dispose()
    this.material.dispose()
    this.plates = []
  }
}

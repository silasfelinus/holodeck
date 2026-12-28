// One ordinary Resonance Rack effect with a bounded mesh pool. The named recipe
// can travel to any world; its placement is local and does not move with the head.
import { Color3, Mesh, StandardMaterial, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Camera, Scene } from '@babylonjs/core'
import { noteColor, RAINBOW, WORLD_PALETTES } from '../../../packages/resonance/color.ts'
import { paletteFor } from '../../../packages/resonance/profiles.ts'
import { recipeEffect, recipeIndices, RECIPE_VERTEX_COUNT, writeRecipeVertices } from '../../../packages/resonance/composer.ts'
import type { EffectRecipe, RecipeLayer } from '../../../packages/resonance/composer.ts'
import type { EffectFrame, EffectRack } from '../../../packages/resonance/effects.ts'

type Plane = { mesh: Mesh; material: StandardMaterial; positions: Float32Array; layer: RecipeLayer }
type Anchor = { x: number; y: number; z: number; rightX: number; rightZ: number; yaw: number }

export class StudioConstellation {
  private planes: Plane[] = []
  private release: (() => void) | null = null
  private source: EffectRecipe | null = null
  private key = ''
  private world = ''
  private anchor: Anchor | null = null
  private time = 0
  private paletteKey = ''
  constructor(private readonly scene: Scene, private readonly rack: EffectRack) {}

  use(recipe: EffectRecipe | null, world: string, camera: Camera | null) {
    if (world === this.world && recipe === this.source) return
    if (recipe && !camera) return
    const key = recipe ? JSON.stringify(recipe) : ''
    if (world === this.world && key === this.key) { this.source = recipe; return }
    if (world !== this.world || !recipe) this.anchor = null
    this.clear()
    this.world = world; this.source = recipe; this.key = key
    if (!recipe || !camera) return
    if (!this.anchor) {
      const here = camera.globalPosition, ahead = camera.getForwardRay(1).direction
      const length = Math.hypot(ahead.x, ahead.z)
      const dx = length > 0.001 ? ahead.x / length : 0, dz = length > 0.001 ? ahead.z / length : 1
      this.anchor = { x: here.x + dx * 7, y: here.y + 0.9, z: here.z + dz * 7, rightX: dz, rightZ: -dx, yaw: Math.atan2(dx, dz) }
    }
    const anchor = this.anchor
    recipe.layers.forEach((layer, i) => {
      const mesh = new Mesh('studio-constellation-' + i, this.scene), data = new VertexData()
      const positions = new Float32Array(RECIPE_VERTEX_COUNT * 3)
      writeRecipeVertices(positions, layer, 0, 0)
      data.positions = positions; data.indices = recipeIndices()
      data.applyToMesh(mesh, true)
      const material = new StandardMaterial(mesh.name, this.scene)
      material.disableLighting = true; material.backFaceCulling = false
      material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black()
      material.emissiveColor = new Color3(0.32, 0.32, 0.32)
      mesh.material = material; mesh.isPickable = false; mesh.checkCollisions = false
      mesh.alwaysSelectAsActiveMesh = true
      const offset = (i - (recipe.layers.length - 1) / 2) * 2.8
      mesh.position.set(anchor.x + anchor.rightX * offset, anchor.y, anchor.z + anchor.rightZ * offset)
      mesh.rotation.y = anchor.yaw
      mesh.setEnabled(false)
      this.planes.push({ mesh, material, positions, layer })
    })
    this.release = this.rack.mount(recipeEffect(recipe), frame => this.draw(frame))
  }

  private draw(frame: EffectFrame) {
    const { profile, values, deltaMs } = frame, settings = profile.settings
    const showing = profile.reacting && !profile.reduced && settings.music && settings.particles > 0
    if (showing) this.time = (this.time + Math.min(deltaMs, 100) / 1000 * settings.movement) % 628.3185307179587
    const colorKey = this.world + ':' + settings.palette
    if (this.paletteKey !== colorKey) {
      const own = WORLD_PALETTES[this.world as keyof typeof WORLD_PALETTES] ?? RAINBOW, palette = paletteFor(settings, own)
      this.planes.forEach(({ material }, i) => {
        const [r, g, b] = noteColor(2 + i * 4, palette)
        // A constant, modest colour. Music never turns exposure or opacity up.
        material.emissiveColor.set(r * 0.48, g * 0.48, b * 0.48)
      })
      this.paletteKey = colorKey
    }
    this.planes.forEach(({ mesh, positions, layer }, i) => {
      mesh.setEnabled(showing)
      if (!showing) return
      writeRecipeVertices(positions, layer, (values['layer' + i] ?? 0) * frame.sound.active, this.time, settings.particles)
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions)
    })
  }

  get layerCount() { return this.planes.length }

  private clear() {
    this.release?.(); this.release = null
    for (const { mesh, material } of this.planes) { mesh.dispose(); material.dispose() }
    this.planes = []; this.time = 0; this.paletteKey = ''
  }
  dispose() { this.clear(); this.anchor = null; this.source = null; this.key = '' }
}

// Builds the styled media station around the in-room cinema screen from
// mediaStationLayout parts: Babylon primitives merged into one mesh per
// material, unpickable and without collisions, so a station costs at most
// four draw calls on Quest 2. Local only; nothing is sent to the room.
import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import { stationLayout } from './mediaStationLayout'
import type { StationMaterial, StationPart, StationStyle } from './mediaStationLayout'

// Parts are built unparented in station-local coordinates; MergeMeshes bakes
// their transforms, and only the merged mesh is parented to the station root.
function partMesh(part: StationPart, scene: Scene) {
  const [a, b, c] = part.size
  const mesh = part.shape === 'box' ? MeshBuilder.CreateBox('station-part', { width: a, height: b, depth: c }, scene)
    : part.shape === 'cylinder' ? MeshBuilder.CreateCylinder('station-part', { diameterTop: a, height: b, diameterBottom: c, tessellation: 24 }, scene)
      : MeshBuilder.CreateSphere('station-part', { diameterX: a, diameterY: b, diameterZ: c, segments: 10 }, scene)
  mesh.position.copyFromFloats(...part.position)
  if (part.rotation) mesh.rotation.copyFromFloats(...part.rotation)
  return mesh
}

export class MediaStation {
  private root: TransformNode
  private meshes: Mesh[] = []
  private materials: StandardMaterial[] = []
  private built?: { style: StationStyle; height: number }
  private glow?: { material: StandardMaterial; base: Color3 }
  private pulse = 0
  style: StationStyle

  constructor(private readonly scene: Scene, style: StationStyle) {
    this.style = style
    this.root = new TransformNode('media-station', scene)
    this.root.setEnabled(false)
  }

  setStyle(style: StationStyle) { this.style = style }

  /** Place the station at the cinema screen pose; rebuilds only when the style or eye height changes. */
  place(screen: Pose) {
    const height = Math.round(screen.position[1] * 100) / 100
    if (this.built?.style !== this.style || this.built.height !== height) this.build(height)
    this.root.position.copyFromFloats(screen.position[0], screen.position[1], -screen.position[2])
    const [x, y, z, w] = screen.rotation
    if (this.root.rotationQuaternion) this.root.rotationQuaternion.copyFromFloats(-x, -y, z, w)
    else this.root.rotationQuaternion = new Quaternion(-x, -y, z, w)
    this.root.setEnabled(this.meshes.length > 0)
  }

  hide() { this.root.setEnabled(false) }

  /** Brighten the station's glowing frame with the music, 0 (at rest) to 1 (t-105). */
  setPulse(level: number) {
    this.pulse = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0))
    if (this.glow) this.glow.base.scaleToRef(1 + 0.9 * this.pulse, this.glow.material.emissiveColor)
  }

  get partCount() { return this.meshes.length }

  private build(height: number) {
    this.clear()
    const layout = stationLayout(this.style, height)
    this.built = { style: this.style, height }
    const groups = new Map<StationMaterial, Mesh[]>()
    for (const part of layout.parts) {
      const list = groups.get(part.material) ?? []
      list.push(partMesh(part, this.scene))
      groups.set(part.material, list)
    }
    for (const [name, list] of groups) {
      const material = new StandardMaterial('media-station-' + name, this.scene)
      const color = Color3.FromHexString(layout.colors[name])
      material.specularColor = Color3.Black()
      if (name === 'glow') {
        material.disableLighting = true; material.emissiveColor = color.clone(); material.diffuseColor = Color3.Black()
        this.glow = { material, base: color }
        this.setPulse(this.pulse)
      }
      else { material.diffuseColor = color; material.emissiveColor = color.scale(0.22) }
      this.materials.push(material)
      const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false)
      if (!merged) { list.forEach(mesh => mesh.dispose()); continue }
      merged.name = 'media-station-' + name
      merged.parent = this.root
      merged.material = material
      merged.isPickable = false
      merged.checkCollisions = false
      this.meshes.push(merged)
    }
  }

  private clear() {
    this.meshes.forEach(mesh => mesh.dispose())
    this.materials.forEach(material => material.dispose())
    this.meshes = []; this.materials = []; this.built = undefined; this.glow = undefined
  }

  dispose() { this.clear(); this.root.dispose() }
}

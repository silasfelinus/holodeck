// Private 3D playback: one model from the authorized media catalog shown in
// the local scene for this viewer only. Bytes come through the same bounded,
// bearer-authorized range reads as photo thumbnails; nothing is shared with
// the room and nothing is kept after close.
import { Vector3 } from '@babylonjs/core'
import type { AbstractMesh, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { clipLabel, modelExtension, modelScale, readModelBytes, startingClip } from './modelFormat'
import type { ModelAccess, ModelSource } from './modelFormat'

// The less common loaders are fetched only when a model of that kind is opened.
async function registerLoader(ext: string) {
  if (ext === '.obj') await import('@babylonjs/loaders/OBJ')
  else if (ext === '.stl') await import('@babylonjs/loaders/STL')
  else if (ext === '.fbx') await import('@babylonjs/loaders/FBX')
}

export class ModelViewer {
  private scene: Scene
  private anchor: Vector3
  private container?: AssetContainer
  private epoch = 0
  private clip = 0
  shown?: { source: ModelSource; triangles: number; meshes: number; scale: number; size: [number, number, number]
    /** The animation now playing, for a model that has any. */
    clip?: { name: string; index: number; count: number } }

  constructor(scene: Scene, anchor: Vector3) {
    this.scene = scene
    this.anchor = anchor.clone()
  }

  /**
   * Load and show one model in place of any previous one, standing on `at`
   * (default: the viewer's fixed spot). False when it cannot be read or parsed here.
   */
  async open(access: ModelAccess, source: ModelSource, fetcher: typeof fetch = fetch, at?: Vector3) {
    const epoch = ++this.epoch
    this.close(false)
    const ext = modelExtension(source.name)
    if (!ext) return false
    try {
      await registerLoader(ext)
      const bytes = await readModelBytes(access, source, fetcher)
      if (!bytes || epoch !== this.epoch || this.scene.isDisposed) return false
      const container = await LoadAssetContainerAsync(bytes, this.scene, { pluginExtension: ext, name: 'media-model' + ext })
      if (epoch !== this.epoch || this.scene.isDisposed) { container.dispose(); return false }
      const roots = container.meshes.filter(mesh => !mesh.parent)
      if (!roots.length) { container.dispose(); return false }
      container.addAllToScene()
      for (const mesh of container.meshes) { mesh.isPickable = false; mesh.checkCollisions = false; if (mesh.skeleton) mesh.alwaysSelectAsActiveMesh = true }
      const { min, max } = this.bounds(roots)
      const scale = modelScale(max.subtract(min))
      if (scale === undefined) { container.dispose(); return false }
      const centre = min.add(max).scale(0.5)
      const anchor = at ?? this.anchor
      for (const root of roots) {
        root.scaling.scaleInPlace(scale)
        root.position.addInPlace(new Vector3(anchor.x - centre.x * scale, anchor.y - min.y * scale, anchor.z - centre.z * scale))
      }
      const triangles = container.meshes.reduce((sum, mesh) => sum + Math.floor((mesh.getTotalIndices() || mesh.getTotalVertices()) / 3), 0)
      this.container = container
      const size = max.subtract(min).scale(scale)
      this.shown = { source, triangles, meshes: container.meshes.length, scale, size: [size.x, size.y, size.z] }
      this.play(startingClip(container.animationGroups.map(group => group.name)))
      return true
    } catch {
      if (epoch === this.epoch) this.close(false)
      return false
    }
  }

  /** The next animation of an animal or character; false when it has none. */
  nextClip() { return this.play(this.clip + 1) }

  private play(index: number) {
    const groups = this.container?.animationGroups ?? []
    if (!groups.length || !this.shown) return false
    for (const group of groups) group.stop()
    this.clip = index % groups.length
    const group = groups[this.clip]!
    // From the resting pose, so a bone the last clip moved is not left behind.
    for (const skeleton of this.container!.skeletons) skeleton.returnToRest()
    group.start(true)
    this.shown.clip = { name: clipLabel(group.name), index: this.clip, count: groups.length }
    return true
  }

  close(advance = true) {
    if (advance) this.epoch++
    for (const group of this.container?.animationGroups ?? []) group.stop()
    this.container?.dispose()
    this.container = undefined
    this.shown = undefined
  }

  private bounds(roots: AbstractMesh[]) {
    let min = new Vector3(Infinity, Infinity, Infinity)
    let max = new Vector3(-Infinity, -Infinity, -Infinity)
    for (const root of roots) {
      root.computeWorldMatrix(true)
      const box = root.getHierarchyBoundingVectors(true)
      min = Vector3.Minimize(min, box.min)
      max = Vector3.Maximize(max, box.max)
    }
    return { min, max }
  }
}

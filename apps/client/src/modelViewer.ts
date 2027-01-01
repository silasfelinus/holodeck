// Private 3D playback: one model from the authorized media catalog shown in
// the local scene for this viewer only. Bytes come through the same bounded,
// bearer-authorized range reads as photo thumbnails; nothing is shared with
// the room and nothing is kept after close.
import { Vector3 } from '@babylonjs/core'
import type { AbstractMesh, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { clipLabel, modelExtension, modelMoveChoices, modelScale, readModelBytes } from './modelFormat'
import type { ModelAccess, ModelSource } from './modelFormat'
import { verifiedFamiliarBytes, type FamiliarGrant, type FamiliarPlayback } from './privateFamiliar.ts'
import { AR_LAYER } from './arControl.ts'
import { guestId } from '../../../packages/media-catalog/guest-media.ts'
import { MAX_PUBLIC_GLB, publicGlb } from '../../../packages/media-catalog/public-glb.ts'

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
  private clip?: number
  private previous?: number
  private moves?: ReturnType<typeof modelMoveChoices>
  private position?: Vector3
  shown?: { source: ModelSource; triangles: number; meshes: number; scale: number; size: [number, number, number]
    /** The animation now playing, for a model that has any. */
    clip?: { name: string; index: number; count: number }; dance?: { active: boolean } }

  constructor(scene: Scene, anchor: Vector3) {
    this.scene = scene
    this.anchor = anchor.clone()
  }

  /**
   * Load and show one model in place of any previous one, standing on `at`
   * (default: the viewer's fixed spot). False when it cannot be read or parsed here.
   */
  async open(access: ModelAccess, source: ModelSource, fetcher: typeof fetch = fetch, at?: Vector3) {
    return this.openBytes(source, () => readModelBytes(access, source, fetcher), at, true)
  }

  /** Playback adapter for a resolver-approved, owner-local Familiar only. */
  familiarPlayback(fetcher: typeof fetch = fetch): FamiliarPlayback {
    return {
      open: (grant, at, ar, signal) => this.openBytes(grant.source, async () => {
        const bytes = await readModelBytes(grant.access,grant.source,fetcher,signal)
        return bytes && !signal.aborted && await verifiedFamiliarBytes(bytes,grant.sha256) ? bytes : undefined
      }, Vector3.FromArray(at), true, { grant, ar, signal }),
      close: () => this.close(),
    }
  }

  /** No private origin, credential, URL, storage write or room command accepts a guest model. */
  async openPublic(id: string, title: string, sha256: string, at?: Vector3) {
    if (!guestId.test(id) || !/^[a-f0-9]{64}$/.test(sha256)) return false
    return this.openBytes({ library: 'public-preview', item: id, name: title + '.glb', bytes: 0 }, async () => {
      const res = await fetch('/guest-media/files/' + id, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })
      const size = Number(res.headers.get('Content-Length'))
      if (!res.ok || res.headers.get('Content-Type') !== 'model/gltf-binary' || !Number.isSafeInteger(size) || size < 32 || size > MAX_PUBLIC_GLB || !res.body) return undefined
      const reader = res.body.getReader(), bytes = new Uint8Array(size)
      let offset = 0
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (value.length > size - offset) return undefined
          bytes.set(value, offset); offset += value.length
        }
      } finally { await reader.cancel().catch(() => {}) }
      if (offset !== size || !publicGlb(bytes)) return undefined
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') === sha256 ? bytes : undefined
    }, at)
  }

  turnPublic() {
    if (this.shown?.source.library !== 'public-preview' || !this.position) return
    for (const mesh of this.container?.meshes ?? []) if (!mesh.parent) mesh.rotateAround(this.position, Vector3.Up(), Math.PI / 6)
  }

  private async openBytes(source: ModelSource, read: () => Promise<Uint8Array | undefined>, at?: Vector3, privateView = false, familiar?: {grant: FamiliarGrant; ar: boolean; signal: AbortSignal}) {
    const epoch = ++this.epoch
    this.close(false)
    const ext = modelExtension(source.name)
    if (!ext) return false
    try {
      await registerLoader(ext)
      const bytes = await read()
      if (!bytes || epoch !== this.epoch || this.scene.isDisposed || familiar?.signal.aborted) return false
      const container = await LoadAssetContainerAsync(bytes, this.scene, { pluginExtension: ext, name: 'media-model' + ext })
      if (epoch !== this.epoch || this.scene.isDisposed || familiar?.signal.aborted) { container.dispose(); return false }
      const matches = familiar ? container.animationGroups.filter(g=>g.name === familiar.grant.clip && g.to > g.from && g.targetedAnimations.length) : []
      if (familiar && (!container.skeletons.length || matches.length !== 1)) { container.dispose(); return false }
      const roots = container.meshes.filter(mesh => !mesh.parent)
      if (!roots.length) { container.dispose(); return false }
      this.container = container
      for (const group of container.animationGroups) group.stop()
      container.addAllToScene()
      for (const mesh of container.meshes) { mesh.isPickable = false; mesh.checkCollisions = false; if (mesh.skeleton) mesh.alwaysSelectAsActiveMesh = true }
      if (familiar?.ar) for (const mesh of container.meshes) mesh.layerMask = AR_LAYER
      const { min, max } = this.bounds(roots)
      const scale = modelScale(max.subtract(min))
      if (scale === undefined) { this.close(false); return false }
      const centre = min.add(max).scale(0.5)
      const anchor = at ?? this.anchor
      this.position = anchor.clone()
      for (const root of roots) {
        root.scaling.scaleInPlace(scale)
        root.position.addInPlace(new Vector3(anchor.x - centre.x * scale, anchor.y - min.y * scale, anchor.z - centre.z * scale))
      }
      const triangles = container.meshes.reduce((sum, mesh) => sum + Math.floor((mesh.getTotalIndices() || mesh.getTotalVertices()) / 3), 0)
      const size = max.subtract(min).scale(scale)
      this.shown = { source, triangles, meshes: container.meshes.length, scale, size: [size.x, size.y, size.z] }
      this.moves = modelMoveChoices(container.animationGroups.map(group => group.name), privateView)
      if (this.moves.dance !== undefined) this.shown.dance = { active: false }
      this.play(familiar ? container.animationGroups.indexOf(matches[0]!) : this.moves.initial)
      return true
    } catch {
      if (epoch === this.epoch) this.close(false)
      return false
    }
  }

  /** The next ordinary animation. The private dance must be chosen directly. */
  nextClip() {
    const regular = this.moves?.regular ?? []
    if (!regular.length) return false
    return this.play(regular[(regular.indexOf(this.previous ?? -1) + 1) % regular.length])
  }

  toggleDance() {
    const dance = this.moves?.dance
    if (dance === undefined) return false
    return this.play(this.clip === dance ? this.previous : dance)
  }

  private play(index?: number) {
    if (!this.container || !this.shown || !this.moves) return false
    const groups = this.container.animationGroups
    const group = index === undefined ? undefined : groups[index]
    for (const item of groups) item.stop()
    for (const skeleton of this.container.skeletons) skeleton.returnToRest()
    this.clip = index
    if (group && index !== this.moves.dance) this.previous = index
    group?.start(true)
    this.shown.clip = group && index !== undefined
      ? { name: clipLabel(group.name), index, count: this.moves.regular.length } : undefined
    if (this.shown.dance) this.shown.dance.active = index === this.moves.dance
    return true
  }

  close(advance = true) {
    if (advance) this.epoch++
    for (const group of this.container?.animationGroups ?? []) group.stop()
    this.container?.dispose()
    this.container = undefined
    this.moves = undefined
    this.clip = this.previous = undefined
    this.shown = undefined
    this.position = undefined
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

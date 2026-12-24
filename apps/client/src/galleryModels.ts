// Fetches the Infinite Gallery's approved models (t-032). They come from the
// same read-only list as the hub's throne, already cut to a headset's size,
// and only their bare triangles are kept: gallery-core paints them and merges
// them into the scenery. No list, no approval or a damaged file leaves the
// shapes made in code where they are.
import { Vector3, VertexBuffer } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import { CATALOG_PROP_BASE, catalogBytes, catalogEntries } from './catalogProp'
import { keepModel, model, pieceOf, prepareModel } from '../../../packages/gallery-core/models.ts'
import type { Piece, RawModel } from '../../../packages/gallery-core/models.ts'

/** Every triangle in the file, where the file itself puts it. */
async function triangles(bytes: Uint8Array, name: string, scene: Scene): Promise<RawModel> {
  const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: name + '.glb' })
  try {
    const positions: number[] = [], normals: number[] = [], indices: number[] = [], p = new Vector3()
    for (const mesh of container.meshes) {
      const at = mesh.getVerticesData(VertexBuffer.PositionKind), way = mesh.getVerticesData(VertexBuffer.NormalKind), order = mesh.getIndices()
      if (!at || !way || !order) continue
      const world = mesh.computeWorldMatrix(true), base = positions.length / 3
      for (let i = 0; i < at.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(at[i]!, at[i + 1]!, at[i + 2]!, world, p); positions.push(p.x, p.y, p.z)
        Vector3.TransformNormalFromFloatsToRef(way[i]!, way[i + 1]!, way[i + 2]!, world, p); p.normalize(); normals.push(p.x, p.y, p.z)
      }
      for (const i of order) indices.push(base + i)
    }
    return { positions, normals, indices }
  } finally { container.dispose() }
}

/** Reads the pieces not here yet, one after another. How many arrived. */
export async function loadGalleryModels(scene: Scene, fetcher: typeof fetch = fetch): Promise<number> {
  let arrived = 0
  try {
    const list = await fetcher(CATALOG_PROP_BASE, { credentials: 'omit' })
    if (!list.ok) return 0
    const wanted = new Map<Piece, ReturnType<typeof catalogEntries>[number]>()
    // The newest approval of a piece comes first and wins; one without a headset copy is left out.
    for (const entry of catalogEntries(await list.json())) { const piece = pieceOf(entry); if (piece && entry.runtimeTriangles && !model(piece) && !wanted.has(piece)) wanted.set(piece, entry) }
    for (const [piece, entry] of wanted) {
      try {
        const bytes = await catalogBytes(entry, fetcher)
        if (!bytes || scene.isDisposed) continue
        const ready = prepareModel(piece, await triangles(bytes, piece, scene))
        if (ready) { keepModel(piece, ready); arrived++ }
      } catch { /* this piece keeps its code-made shape */ }
    }
  } catch { /* no catalog here */ }
  return arrived
}

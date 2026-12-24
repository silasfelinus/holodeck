import { Color3, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { pieceOf } from '../../../packages/gallery-core/models.ts'

// The first generated Kind Robots prop in a Holodeck room (roadmap t-085).
// Kind Robots publishes approved, public meshes at /api/art/meshes; the local
// dev server proxies that read-only catalog to /kr-mesh so the room loads it
// same-origin. A missing proxy, a refused list or a digest mismatch leaves the
// room exactly as it was: the prop is decoration, never a dependency.

export const CATALOG_PROP_BASE = '/kr-mesh'
const MAX_PROP_BYTES = 16 * 1024 * 1024
const PROP_HEIGHT = 1.05
const RUNTIME_TRIANGLE_BUDGET = 10_000

function validFile(bytes: unknown, sha256: unknown) {
  return (
    Number.isSafeInteger(bytes) &&
    (bytes as number) > 0 &&
    (bytes as number) <= MAX_PROP_BYTES &&
    typeof sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(sha256)
  )
}

export interface CatalogPropEntry {
  id: number
  /** What it was asked for as, when Kind Robots knows. */
  key: string | null
  title: string
  bytes: number
  sha256: string
  url: string
  runtimeTriangles: number | null
}

/** Every approved entry this page can load, in the catalog's own order. */
export function catalogEntries(value: unknown): CatalogPropEntry[] {
  const data = (value as { data?: unknown } | null)?.data, entries: CatalogPropEntry[] = []
  if (!Array.isArray(data)) return entries
  for (const raw of data) {
    const entry = raw as Partial<CatalogPropEntry> | null
    if (
      entry &&
      Number.isSafeInteger(entry.id) &&
      (entry.id as number) > 0 &&
      typeof entry.title === 'string' &&
      entry.title.length > 0 &&
      entry.title.length <= 80 &&
      validFile(entry.bytes, entry.sha256)
    ) {
      // Prefer the reviewed headset-budget version (<=10k triangles) when the
      // catalog records one; otherwise the approved original.
      const runtime = (raw as { runtime?: { bytes?: unknown; sha256?: unknown; triangles?: unknown } | null }).runtime
      const base = CATALOG_PROP_BASE + '/' + entry.id
      if (
        runtime &&
        validFile(runtime.bytes, runtime.sha256) &&
        Number.isSafeInteger(runtime.triangles) &&
        (runtime.triangles as number) > 0 &&
        (runtime.triangles as number) <= RUNTIME_TRIANGLE_BUDGET
      ) {
        entries.push({
          id: entry.id as number,
          key: typeof entry.key === 'string' ? entry.key : null,
          title: entry.title,
          bytes: runtime.bytes as number,
          sha256: runtime.sha256 as string,
          url: base + '/runtime',
          runtimeTriangles: runtime.triangles as number,
        })
        continue
      }
      entries.push({
        id: entry.id as number,
        key: typeof entry.key === 'string' ? entry.key : null,
        title: entry.title,
        bytes: entry.bytes as number,
        sha256: entry.sha256 as string,
        url: base + '/model',
        runtimeTriangles: null,
      })
    }
  }
  return entries
}

/** The hub's piece: the newest approved one that was not made for the Infinite Gallery. */
export function pickCatalogProp(value: unknown): CatalogPropEntry | null {
  return catalogEntries(value).find((entry) => !pieceOf(entry)) ?? null
}

async function sha256Hex(bytes: ArrayBuffer) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The file itself, or null when it is not byte for byte what was approved. */
export async function catalogBytes(entry: CatalogPropEntry, fetcher: typeof fetch = fetch): Promise<Uint8Array | null> {
  const response = await fetcher(entry.url, { credentials: 'omit' })
  if (!response.ok) return null
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength !== entry.bytes) return null
  return (await sha256Hex(bytes)) === entry.sha256 ? new Uint8Array(bytes) : null
}

export interface PlacedCatalogProp {
  entry: CatalogPropEntry
  meshes: AbstractMesh[]
}

export async function placeCatalogProp(
  scene: Scene,
  position: Vector3,
  fetcher: typeof fetch = fetch,
): Promise<PlacedCatalogProp | null> {
  try {
    const list = await fetcher(CATALOG_PROP_BASE, { credentials: 'omit' })
    if (!list.ok) return null
    const entry = pickCatalogProp(await list.json())
    if (!entry) return null
    const bytes = await catalogBytes(entry, fetcher)
    if (!bytes || scene.isDisposed) return null

    const container = await LoadAssetContainerAsync(bytes, scene, {
      pluginExtension: '.glb',
      name: 'catalog-prop-' + entry.id + '.glb',
    })
    // Hunyuan's shape-only output carries no materials: give it a calm tint.
    const surface = new StandardMaterial('catalog-prop-' + entry.id, scene)
    surface.diffuseColor = Color3.FromHexString('#c9b79a')
    surface.specularColor = new Color3(0.08, 0.08, 0.08)
    surface.backFaceCulling = false
    container.materials.push(surface)

    const root = container.meshes.find((mesh) => !mesh.parent)
    if (!root) {
      container.dispose()
      return null
    }
    for (const mesh of container.meshes) {
      if (mesh.getTotalVertices() > 0) mesh.material = surface
      mesh.isPickable = false
      mesh.checkCollisions = false
    }
    container.addAllToScene()

    root.computeWorldMatrix(true)
    const { min, max } = root.getHierarchyBoundingVectors(true)
    const size = max.subtract(min)
    if (!(size.y > 0)) {
      container.dispose()
      return null
    }
    const scale = PROP_HEIGHT / size.y
    root.scaling.scaleInPlace(scale)
    const centre = min.add(max).scale(0.5)
    root.position.addInPlace(
      new Vector3(
        position.x - centre.x * scale,
        position.y - min.y * scale,
        position.z - centre.z * scale,
      ),
    )
    root.metadata = {
      catalogProp: { id: entry.id, title: entry.title, sha256: entry.sha256, runtimeTriangles: entry.runtimeTriangles },
    }
    return { entry, meshes: container.meshes }
  } catch {
    return null
  }
}

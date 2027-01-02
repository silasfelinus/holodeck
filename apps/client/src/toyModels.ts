// Real models for what comes out of the top hat (Conductor holodeck/t-245): approved, public
// pieces from Kind Robots' catalog, read the way the hub's throne and the gallery's trees are
// (catalogProp.ts). They are drawn in the toys' own paint with a pen line round them, and wear
// their own picture where they have one. Until one has come, or if it never does, the shape
// made in code is there. Nothing is asked for before something has come out of a hat.
import { Vector3, VertexBuffer } from '@babylonjs/core'
import type { BaseTexture, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { BASE, prepareModel, whaleColor } from '../../../packages/gallery-core/models.ts'
import type { Piece } from '../../../packages/gallery-core/models.ts'
import type { Lump } from '../../../packages/toys/clay.ts'
import { SURPRISES } from '../../../packages/toys/hatSurprises.ts'
import type { SurpriseId } from '../../../packages/toys/hatSurprises.ts'
import { CATALOG_PROP_BASE, catalogBytes, catalogEntries } from './catalogProp'
import type { CatalogPropEntry } from './catalogProp'
import type { ToyPaint, Worn } from './toyClay'

/** Which entry of the list this one wears: the newest approved for it by name, or the one it was given. */
export function modelFor(id: SurpriseId, list: readonly CatalogPropEntry[]): CatalogPropEntry | null {
  const own = list.find(entry => entry.key === 'hat-' + id && entry.runtimeTriangles), { model } = SURPRISES[id]
  return own ?? list.find(entry => entry.id === model?.id && entry.sha256 === model.sha256) ?? null
}
type Raw = { positions: number[]; normals: number[]; uvs: number[]; indices: number[]; picture: BaseTexture | null }
async function read(bytes: Uint8Array, name: string, scene: Scene): Promise<Raw> {
  const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: name + '.glb' }), raw: Raw = { positions: [], normals: [], uvs: [], indices: [], picture: null }, p = new Vector3()
  try {
    for (const mesh of container.meshes) {
      const at = mesh.getVerticesData(VertexBuffer.PositionKind), way = mesh.getVerticesData(VertexBuffer.NormalKind), order = mesh.getIndices(), uv = mesh.getVerticesData(VertexBuffer.UVKind)
      if (!at || !way || !order) continue
      const world = mesh.computeWorldMatrix(true), base = raw.positions.length / 3
      for (let i = 0; i < at.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(at[i]!, at[i + 1]!, at[i + 2]!, world, p); raw.positions.push(p.x, p.y, p.z)
        Vector3.TransformNormalFromFloatsToRef(way[i]!, way[i + 1]!, way[i + 2]!, world, p); p.normalize(); raw.normals.push(p.x, p.y, p.z)
        raw.uvs.push(uv?.[i / 3 * 2] ?? 0, uv?.[i / 3 * 2 + 1] ?? 0)
      }
      for (const i of order) raw.indices.push(base + i)
      const picture = (mesh.material as { albedoTexture?: BaseTexture | null } | null)?.albedoTexture
      if (picture && uv) { raw.picture = picture; const i = container.textures.indexOf(picture); if (i >= 0) container.textures.splice(i, 1); (mesh.material as { albedoTexture?: BaseTexture | null }).albedoTexture = null }
    }
  } finally { container.dispose() }
  return raw
}
/** Turned to look ahead, as tall as it should be and about its own middle, wound as the toys are. Null for what is no model. */
export function fitted(raw: Pick<Raw, 'positions' | 'normals' | 'indices'>, tall: number, radius: number, turn: number): Pick<Lump, 'positions' | 'normals' | 'indices'> | null {
  const many = raw.positions.length
  if (!many || raw.normals.length !== many || !raw.positions.every(Number.isFinite) || !raw.normals.every(Number.isFinite) || raw.indices.some(i => !(i >= 0 && i < many / 3))) return null
  const c = Math.cos(turn), s = Math.sin(turn), spin = (list: readonly number[]) => { const out = [...list]; for (let i = 0; i < out.length; i += 3) { const x = out[i]!, z = out[i + 2]!; out[i] = x * c + z * s; out[i + 2] = z * c - x * s } return out }
  const positions = spin(raw.positions), normals = spin(raw.normals), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  positions.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3]!, v); high[i % 3] = Math.max(high[i % 3]!, v) })
  const size = high[1]! - low[1]!
  if (!(size > 1e-6)) return null
  const k = tall / size, mid = [(low[0]! + high[0]!) / 2, low[1]!, (low[2]! + high[2]!) / 2]
  for (let i = 0; i < many; i++) positions[i] = (positions[i]! - mid[i % 3]!) * k - (i % 3 === 1 ? radius : 0)
  const indices = [...raw.indices]
  for (let i = 0; i < indices.length; i += 3) {
    const [p, q, r] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], d = (a: number, b: number, j: number) => positions[b + j]! - positions[a + j]!
    const n = [d(p, q, 1) * d(p, r, 2) - d(p, q, 2) * d(p, r, 1), d(p, q, 2) * d(p, r, 0) - d(p, q, 0) * d(p, r, 2), d(p, q, 0) * d(p, r, 1) - d(p, q, 1) * d(p, r, 0)]
    if ([0, 1, 2].reduce((sum, j) => sum + n[j]! * (normals[p + j]! + normals[q + j]! + normals[r + j]!), 0) > 0) { indices[i + 1] = r / 3; indices[i + 2] = q / 3 }
  }
  return { positions, normals, indices }
}
/** Two that came without a picture are painted here: the whale in its gallery colors, and the bear, his ball and his tub. */
function painted(id: SurpriseId, raw: Raw): Lump | null {
  const ready = prepareModel({ whale: 'gallery-whale', bear: 'gallery-sculpture-bear' }[id as 'whale'] as Piece, raw)
  if (!ready) return null
  const { tall, radius, model } = SURPRISES[id], colors: number[] = [], positions = Array.from(ready.positions), normals = Array.from(ready.normals), put = (r: number, g: number, b: number, look = 0) => colors.push(r, g, b, look)
  for (let v = 0; v < ready.part.length; v++) {
    const x = positions[v * 3]!, y = positions[v * 3 + 1]!, z = positions[v * 3 + 2]!, lit = 0.62 + 0.45 * ready.open[v]!
    if (id === 'whale') { const [r, g, b] = whaleColor(x, normals[v * 3 + 1]!, ready.open[v]!); put(Math.min(1, r * 1.5), Math.min(1, g * 1.5), Math.min(1, b * 1.45), 0.5); continue }
    if (ready.part[v] !== BASE) { const belly = z > 0.07 && y > 0.42 && y < 0.66 && Math.abs(x) < 0.1, paint = belly ? [0.93, 0.78, 0.58] : [0.66, 0.42, 0.24]; put(paint[0]! * lit, paint[1]! * lit, paint[2]! * lit); continue }
    const star = Math.floor((Math.atan2(x, z) / Math.PI + 1) * 4) % 2
    if (y < 0.1) put(star ? 0.95 : 0.85, star ? 0.82 : 0.2, star ? 0.35 : 0.26, 0.5); else put(star ? 0.98 : 0.2, star ? 0.95 : 0.72, star ? 0.88 : 0.76, 0.5)
  }
  const whole = fitted({ positions, normals, indices: Array.from(ready.indices) }, tall, radius, model?.turn ?? 0)
  return whole && { ...whole, colors }
}

export class ToyModels {
  private list: Promise<CatalogPropEntry[]> | null = null
  private readonly asked = new Set<SurpriseId>()
  private readonly got = new Map<SurpriseId, Worn>()
  constructor(private readonly scene: Scene, private readonly paint: ToyPaint, private readonly fetcher: typeof fetch = (...all) => fetch(...all)) {}
  /** What this one wears, if it has come. Asks for it the first time. */
  of(id: SurpriseId): Worn | null {
    if (!this.asked.has(id)) { this.asked.add(id); void this.ask(id).catch(() => { /* the shape in code stays */ }) }
    return this.got.get(id) ?? null
  }
  private async ask(id: SurpriseId) {
    const { scene } = this
    this.list ??= this.fetcher(CATALOG_PROP_BASE, { credentials: 'omit' }).then(async answer => answer.ok ? catalogEntries(await answer.json()) : []).catch(() => [])
    const entry = modelFor(id, await this.list), bytes = entry && await catalogBytes(entry, this.fetcher)
    if (!bytes || scene.isDisposed) return
    const raw = await read(bytes, 'hat-' + id, scene), { tall, radius, model } = SURPRISES[id]
    if (scene.isDisposed) { raw.picture?.dispose(); return }
    if (!raw.picture && (id === 'whale' || id === 'bear') && entry.id === model?.id) { const lump = painted(id, raw); if (lump) this.got.set(id, { lump }); return }
    const whole = fitted(raw, tall, radius, entry.id === model?.id ? model.turn : 0)
    if (!whole) { raw.picture?.dispose(); return }
    const flat = [1, 3, 5].map(i => parseInt(SURPRISES[id].color.slice(i, i + 2), 16) / 255), colors = Array.from({ length: whole.positions.length / 3 * 4 }, (_, i) => i % 4 === 3 ? 0 : raw.picture ? 1 : flat[i % 4]!)
    this.got.set(id, { lump: { ...whole, colors }, ...raw.picture && { uvs: raw.uvs, skin: this.paint.skin(raw.picture) } })
  }
}

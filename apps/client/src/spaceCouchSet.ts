// The Space Couch living room as modelled and lit in Blender
// (tools/space-couch-set makes it; nothing generated is kept here). It comes
// from Kind Robots, each file checked against its digest. Until it has arrived,
// or if it never does, the room built in code (packages/space-couch/room.ts)
// is the room: same places, same sizes.
import { Color3, StandardMaterial, Texture, VertexBuffer } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { fetchRoomSet } from './roomSet'

const PARTS = ['walls', 'floor', 'things', 'couch', 'lid'] as const
export type CouchPart = (typeof PARTS)[number]
export type CouchShape = { positions: number[]; normals: number[]; uvs: number[]; uvs2: number[] | null; indices: number[] }
export type CouchSet = { shapes: Record<CouchPart, CouchShape>; looks: Record<CouchPart, StandardMaterial> }

/** Blender's picture is right-handed, the game's is not: the files hold x the other way round. */
function shape(mesh: { getVerticesData(kind: string): ArrayLike<number> | null; getIndices(): ArrayLike<number> | null }): CouchShape | null {
  const get = (kind: string) => { const data = mesh.getVerticesData(kind); return data ? Array.from(data) : null }
  const positions = get(VertexBuffer.PositionKind), normals = get(VertexBuffer.NormalKind), uvs = get(VertexBuffer.UVKind), indices = mesh.getIndices()
  if (!positions || !normals || !uvs || !indices) return null
  for (let i = 0; i < positions.length; i += 3) { positions[i] = -positions[i]!; normals[i] = -normals[i]! }
  return { positions, normals, uvs, uvs2: get(VertexBuffer.UV2Kind), indices: Array.from(indices) }
}

export async function loadCouchSet(scene: Scene): Promise<CouchSet | null> {
  const files = await fetchRoomSet('space-couch'), glb = files?.get('space-couch.glb')
  if (!files || !glb) return null
  const pictures = new Map<string, Texture>()
  try {
    const container = await LoadAssetContainerAsync(new Uint8Array(glb), scene, { pluginExtension: '.glb', name: 'space-couch.glb' })
    const shapes = Object.fromEntries(PARTS.map(part => [part, shape(container.meshes.find(mesh => mesh.name === part)!)])) as Record<CouchPart, CouchShape>
    container.dispose()
    if (PARTS.some(part => !shapes[part])) return null
    await Promise.all(['paper', 'oak', 'light', 'things', 'couch'].map(name => new Promise<void>((done, fail) => {
      const url = URL.createObjectURL(new Blob([files.get('space-couch-' + name + '.webp')!], { type: 'image/webp' }))
      // glTF counts a picture from its top; so do these.
      const texture = new Texture(url, scene, { invertY: false, mimeType: 'image/webp', onLoad: () => { URL.revokeObjectURL(url); done() }, onError: () => { URL.revokeObjectURL(url); fail(new Error(name)) } })
      texture.anisotropicFilteringLevel = name === 'light' ? 1 : 8
      pictures.set(name, texture)
    })))
    const look = (name: CouchPart, picture: string, lit = false) => {
      const m = new StandardMaterial('space-couch-set-' + name, scene)
      m.disableLighting = true; m.fogEnabled = false
      m.specularColor = Color3.Black(); m.emissiveColor = Color3.White()
      // The picture as the surface's colour, not its glow, so that the cold can tint it.
      m.diffuseTexture = pictures.get(picture)!
      if (lit) { const light = pictures.get('light')!; light.coordinatesIndex = 1; light.level = 2; m.lightmapTexture = light; m.useLightmapAsShadowmap = true }
      return m
    }
    const couch = look('couch', 'couch')
    return { shapes, looks: { walls: look('walls', 'paper', true), floor: look('floor', 'oak', true), things: look('things', 'things'), couch, lid: couch } }
  } catch {
    for (const picture of pictures.values()) picture.dispose()
    return null
  }
}

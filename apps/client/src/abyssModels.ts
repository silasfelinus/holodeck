// The six pieces as they were made for the sanctuary, in the light of the sea. They are
// fetched with Kind Robots' other sets (roomSet.ts) once somebody is on the way; until they
// are here, and from far off, the plain shapes in packages/abyssal/shapes.ts stand in.
import { Mesh, Texture, VertexData } from '@babylonjs/core'
import type { Scene, ShaderMaterial } from '@babylonjs/core'
import { readModel } from '../../../packages/abyssal/model.ts'
import type { ModelPart } from '../../../packages/abyssal/model.ts'
import { BELL, CLAM, CORAL, chimes } from '../../../packages/abyssal/shapes.ts'
import type { PieceId, Vec3 } from '../../../packages/abyssal/plan.ts'
import type { AbyssPaint } from './abyssShaders'
import { fetchRoomSet } from './roomSet'
import { CONSOLE_SCALE } from './abyssConsole'

/** How many parts of one piece can glow by themselves. */
export const SLOTS = 6
const PEARL: Vec3 = [1, 0.9, 0.78], TEAL: Vec3 = [0.36, 0.95, 0.9], VIOLET: Vec3 = [0.72, 0.52, 1]
type Recipe = { file: string; scale: number; /** How far it is let down, or lifted. */ lift: number; /** What turns by itself. */ moving: readonly string[]; /** What glows: its own colour, how much at rest, and which note lights it. */ glows: Readonly<Record<string, { tone: Vec3; rest: number; note?: number }>> }
export const RECIPES: Readonly<Record<PieceId, Recipe>> = {
  // `art` is not a part of the file, but laid into it here: the light round the cover (abyssConsole.ts).
  console: { file: 'seashell-console', scale: CONSOLE_SCALE, lift: 0, moving: [], glows: { 'knob-left': { tone: TEAL, rest: 0.55 }, 'knob-middle': { tone: PEARL, rest: 0.6 }, 'knob-right': { tone: VIOLET, rest: 0.55 }, art: { tone: [0.5, 0.95, 1], rest: 0.5 }, console: { tone: [0.7, 0.8, 1], rest: 0.04 } } },
  clam: { file: 'giant-clam', scale: CLAM.scale, lift: 0, moving: ['shell-upper'], glows: { mantle: { tone: [0.35, 0.8, 0.95], rest: 0.4, note: 4 }, pearl: { tone: PEARL, rest: 0.75, note: 4 } } },
  conch: { file: 'conch-horn', scale: 2, lift: 1.02, moving: [], glows: { horn: { tone: [1, 0.72, 0.6], rest: 0.05, note: 9 } } },
  chimes: { file: 'singing-coral', scale: CORAL.scale, lift: 0, moving: [], glows: Object.fromEntries(chimes().map(({ note }, i) => ['tube-' + (i + 1), { tone: i % 2 ? VIOLET : TEAL, rest: 0.3, note }])) },
  bell: { file: 'sunken-bell', scale: BELL.scale, lift: 0, moving: ['bell', 'clapper'], glows: { bell: { tone: [1, 0.74, 0.36], rest: 0.03, note: 2 } } },
  lantern: { file: 'pearl-lantern', scale: 1.15, lift: -0.17, moving: [], glows: { pearl: { tone: PEARL, rest: 0.95 } } },
}

export type Standing = { still: Mesh; moving: ReadonlyMap<string, Mesh>; paint: ShaderMaterial; /** Per slot: at rest, and its note or -1. */ rest: number[]; notes: number[]; picture: Texture }

/** Parts laid together in one mesh, each vertex with its slot. */
function lay(scene: Scene, name: string, list: readonly { part: ModelPart; slot: number; at: Vec3 }[], paint: ShaderMaterial): Mesh {
  const count = list.reduce((n, { part }) => n + part.positions.length / 3, 0), positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), uvs = new Float32Array(count * 2), slots = new Float32Array(count), indices = new Uint32Array(list.reduce((n, { part }) => n + part.indices.length, 0))
  let v = 0, i = 0
  for (const { part, slot, at } of list) {
    for (let k = 0; k < part.positions.length; k++) positions[v * 3 + k] = part.positions[k]! + at[k % 3]!
    normals.set(part.normals, v * 3); uvs.set(part.uvs, v * 2); slots.fill(slot, v, v + part.positions.length / 3)
    for (const index of part.indices) indices[i++] = index + v
    v += part.positions.length / 3
  }
  const mesh = new Mesh(name, scene), data = new VertexData(); data.positions = positions; data.normals = normals; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh); mesh.setVerticesData('slot', slots, false, 1)
  mesh.material = paint; mesh.isPickable = false; mesh.metadata = { seenFrom: 60 }
  return mesh
}
/** The round face for an album cover, a finger's breadth out of the hollow. */
function plate(at: Vec3, radius: number): ModelPart {
  // As far back as the hollow itself leans.
  const lean = 0.55, out: Vec3 = [0, Math.cos(lean), Math.sin(lean)], along: Vec3 = [0, Math.sin(lean), -Math.cos(lean)], sides = 28, positions = [...at], normals = [...out], uvs = [0.5, 0.5], indices: number[] = []
  for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, x = Math.cos(a) * radius, y = Math.sin(a) * radius; positions.push(at[0] + x, at[1] + along[1] * y, at[2] + along[2] * y); normals.push(...out); uvs.push(0.5, 0.5); if (k) indices.push(0, k + 1, k) }
  for (let k = 0; k < positions.length; k += 3) { positions[k + 1]! += out[1] * 0.012; positions[k + 2]! += out[2] * 0.012 }
  return { at: [0, 0, 0], positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}
const picture = (scene: Scene, bytes: Uint8Array, type: string) => new Promise<Texture | null>(done => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type })), texture: Texture = new Texture(url, scene, { invertY: false, onLoad: () => { URL.revokeObjectURL(url); done(texture) }, onError: () => { URL.revokeObjectURL(url); texture.dispose(); done(null) } })
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE; texture.anisotropicFilteringLevel = 4
})

/** Every piece that arrived whole. One that did not is not in it. */
export async function fetchPieces(scene: Scene, paint: AbyssPaint, gone: () => boolean): Promise<Map<PieceId, Standing>> {
  const all = new Map<PieceId, Standing>(), files = await fetchRoomSet('abyssal-symphony')
  if (!files) return all
  await Promise.all((Object.keys(RECIPES) as PieceId[]).map(async id => {
    const { file, moving, glows } = RECIPES[id], data = files.get(file + '.glb'), model = data && readModel(data)
    if (!model || gone() || moving.some(name => !model.parts.has(name))) return
    const colours = await picture(scene, model.picture, model.type)
    if (!colours) return
    if (gone()) { colours.dispose(); return }
    const parts = new Map(model.parts), art = model.points.get('art'); if (id === 'console' && art) parts.set('art', plate(art, 0.121))
    const names = Object.keys(glows), slot = (name: string) => names.indexOf(name), own = paint.piece(id, colours), padded = <T>(list: T[], fill: T) => [...list, ...Array<T>(SLOTS - list.length).fill(fill)]
    own.setArray3('tones', padded(names.map(n => glows[n]!.tone), [1, 1, 1] as Vec3).flat())
    const still = lay(scene, 'abyss-model-' + id, [...parts].filter(([name]) => !moving.includes(name)).map(([name, part]) => ({ part, slot: slot(name), at: part.at })), own)
    all.set(id, { still, paint: own, picture: colours, rest: padded(names.map(n => glows[n]!.rest), 0), notes: padded(names.map(n => glows[n]!.note ?? -1), -1),
      moving: new Map(moving.map(name => { const part = parts.get(name)!, mesh = lay(scene, 'abyss-model-' + id + '-' + name, [{ part, slot: slot(name), at: [0, 0, 0] }], own); mesh.position.set(...part.at); mesh.parent = still; return [name, mesh] })) })
  }))
  return all
}

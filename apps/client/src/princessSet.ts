// The finished pieces of Space Princess VR, fetched whole and made ready to be worn by the
// bridge (princessBridge.ts). packages/space-princess/pieces.ts reads them and says where the
// estuary's own things stand; docs/space-princess.md says where they come from.
import { Texture, VertexData } from '@babylonjs/core'
import type { Mesh, Scene } from '@babylonjs/core'
import { CATS, FACES, PIECES, SET, SKY, readPiece } from '../../../packages/space-princess/pieces.ts'
import type { Piece, PieceName } from '../../../packages/space-princess/pieces.ts'
import { pilotFile, readPilot } from '../../../packages/space-princess/pilots.ts'
import type { Pilot, PilotId } from '../../../packages/space-princess/pilots.ts'
import { CREW } from '../../../packages/space-princess/plan.ts'
import type { Shape } from '../../../packages/space-princess/shapes.ts'
import { fetchRoomSet } from './roomSet'

export type Finished = { shapes: Map<PieceName, Piece>; /** A pilot's picture is her portrait, or what her model wears. */ pictures: Map<PieceName | typeof FACES[number] | 'sky' | 'cats', Texture>; /** The crew in the round and their cats: all of them, or null from a set that is older than they are. */ crew: { pilots: Map<PilotId, Pilot>; cats: Piece } | null; dispose: () => void }

/** A picture that is ready to be drawn with, or null. */
const pictured = (scene: Scene, bytes: BlobPart, type: string, turned: boolean) => new Promise<Texture | null>(done => {
  const url = URL.createObjectURL(new Blob([bytes], { type })), end = (t: Texture | null) => { URL.revokeObjectURL(url); done(t) }
  const texture: Texture = new Texture(url, scene, { noMipmap: false, invertY: turned, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, onLoad: () => end(texture), onError: () => { texture.dispose(); end(null) } }); texture.anisotropicFilteringLevel = 4
})
/** All of it, or null: then the bridge stays as it is built in code. */
export async function finishedSet(scene: Scene, files = fetchRoomSet(SET)): Promise<Finished | null> {
  const got = await files.catch(() => null), pictures: Finished['pictures'] = new Map(), shapes: Finished['shapes'] = new Map(), dispose = () => { for (const t of pictures.values()) t.dispose(); pictures.clear() }; if (!got) return null
  for (const name of PIECES) { const file = got.get(name + '.glb'), piece = file && readPiece(file); if (!piece) return null; shapes.set(name, piece); await new Promise(next => setTimeout(next)) }
  const sky = got.get(SKY.file); if (!sky) return null
  const pilots = new Map<PilotId, Pilot>(), purr = got.get(CATS), cats = purr ? readPiece(purr) : null; if (cats) for (const { id } of CREW) { const file = got.get(pilotFile(id)), pilot = file && readPilot(file); if (pilot) pilots.set(id, pilot); await new Promise(next => setTimeout(next)) }
  const crew = cats && pilots.size === CREW.length ? { pilots, cats } : null
  // Four at a time: a headset decodes them while somebody is walking about.
  const jobs: (() => Promise<void>)[] = [async () => { const t = await pictured(scene, sky, 'image/webp', false); if (t) { t.wrapV = Texture.CLAMP_ADDRESSMODE; pictures.set('sky', t) } }, ...PIECES.map(name => async () => { const { picture, type } = shapes.get(name)!, t = await pictured(scene, picture as BlobPart, type, false); if (t) { t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; pictures.set(name, t) } })]
  const worn = (name: PilotId | 'cats', p: Piece) => jobs.push(async () => { const t = await pictured(scene, p.picture as BlobPart, p.type, false); if (t) { t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; pictures.set(name, t) } }); if (crew) { for (const [id, p] of pilots) worn(id, p); worn('cats', crew.cats) }
  for (const name of FACES) { if (crew && name !== 'lilt') continue; const file = got.get('crew-' + name + '.webp'); if (file) jobs.push(async () => { const t = await pictured(scene, file, 'image/webp', true); if (t) { t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; pictures.set(name, t) } }) }
  await Promise.all([0, 1, 2, 3].map(async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job() }))
  if (pictures.size !== PIECES.length + FACES.length + 1 + (crew ? 1 : 0) || scene.isDisposed) { dispose(); return null } return { shapes, pictures, crew, dispose }
}
export function dressMesh(mesh: Mesh, p: Piece) { const data = new VertexData(); data.positions = p.positions; data.normals = p.normals; data.uvs = p.uvs; data.colors = p.ways; data.indices = p.indices; data.applyToMesh(mesh) }

/** The dome that the sky is painted on, from overhead to a little under the water's edge, with its stars in front. */
export function heavenShape(radius: number, stars: number, dice: (n: number) => number): Shape {
  const o: Shape = { positions: [], normals: [], uvs: [], colors: [], indices: [] }, around = 48, up = 14, tall = 90 - SKY.low, rad = Math.PI / 180
  const corner = (az: number, el: number, color: readonly number[]) => { const a = az * rad, e = el * rad; o.positions.push(Math.sin(a) * Math.cos(e) * radius, Math.sin(e) * radius, Math.cos(a) * Math.cos(e) * radius); o.normals.push(0, 1, 0); o.uvs.push(az / 360 + 0.5, (90 - el) / tall); o.colors.push(...color); return o.positions.length / 3 - 1 }
  // Its picture's two ends meet behind the captain.
  for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) corner(i / around * 360 - 180, 90 - tall * j / up, [0, 0, 0, 0])
  for (let j = 0; j < up; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i, b = a + around + 1; o.indices.push(a, a + 1, b, a + 1, b + 1, b) }
  for (let i = 0; i < stars; i++) { const az = dice(i + 2000) * 356 - 178, el = Math.asin(0.16 + dice(i + 3000) * 0.80) / rad, big = 0.16 + 0.50 * dice(i + 4000) ** 9, wide = big / Math.cos(el * rad), bright = (0.30 + 0.70 * dice(i + 5000) ** 3) * Math.min(1, (el - 8) / 14), at = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => corner(az + x! * wide, el + y! * big, [x!, y!, dice(i + 6000), Math.max(0.02, bright)])) as [number, number, number, number]; o.indices.push(at[0], at[1], at[2], at[0], at[2], at[3]) }
  return o
}

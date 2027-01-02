// The laboratory's own small shapes, and the room itself: modelled in Blender when its set has
// arrived, and a plain tower of the same plan until then, or if it never does.
import { Mesh, RawTexture, Texture, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Scene, ShaderMaterial, BaseTexture } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { BOOK, CAULDRON, LAB, PLAN, SOLID, alcoveAt, along, boardTop, walkable } from '../../../packages/alchemy-lab/plan.ts'
import { AR_LAYER } from './arControl'
import { fetchRoomSet } from './roomSet'

export type Shape = { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] }
export const ROOM_PARTS = ['wedge', 'shelves', 'things'] as const
export type RoomPart = (typeof ROOM_PARTS)[number]
export type RoomSet = { shapes: Record<RoomPart, Shape>; bakes: Record<RoomPart, BaseTexture>; glows: BaseTexture; made: boolean }
type RGBA = readonly [number, number, number, number]
const empty = (): Shape => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] })

export function meshOf(scene: Scene, name: string, shape: Shape, material: ShaderMaterial): Mesh {
  const mesh = new Mesh('alchemy-lab-' + name, scene), data = new VertexData(); data.positions = shape.positions; data.indices = shape.indices
  if (shape.normals.length) data.normals = shape.normals; if (shape.uvs.length) data.uvs = shape.uvs; if (shape.colors.length) data.colors = shape.colors
  data.applyToMesh(mesh); mesh.hasVertexAlpha = false; mesh.material = material; mesh.isPickable = false; mesh.layerMask |= AR_LAYER; mesh.doNotSyncBoundingInfo = true; mesh.alwaysSelectAsActiveMesh = true; return mesh
}
/** A profile turned round the upright axis; each point has the color of the stretch above it. */
export function turned(out: Shape, profile: readonly (readonly [number, number, RGBA])[], around: number) {
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0, color] = profile[i]!, [r1, y1] = profile[i + 1]!, dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, first = out.positions.length / 3
    for (let k = 0; k <= around; k++) { const a = k / around * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); for (const [r, y] of [[r0, y0], [r1, y1]] as const) { out.positions.push(s * r, y, c * r); out.normals.push(s * dy / l, -dr / l, c * dy / l); out.uvs.push(k / around, y); out.colors.push(...color) } }
    for (let k = 0; k < around; k++) { const a = first + k * 2; if (r0 > 1e-5) out.indices.push(a, a + 1, a + 2); if (r1 > 1e-5) out.indices.push(a + 1, a + 3, a + 2); if (r0 <= 1e-5 && r1 <= 1e-5) break }
  }
  return out
}
const WOOD: RGBA = [0.34, 0.17, 0.085, 0], DARK: RGBA = [0.21, 0.10, 0.055, 0], BRASS: RGBA = [0.80, 0.56, 0.22, 1]
/** A globe's foot: turned walnut with a brass collar that holds the glass. It stands on the board by its middle. */
export const footShape = (around: number) => turned(empty(), [[0, 0, DARK], [0.076, 0, DARK], [0.074, 0.016, WOOD], [0.060, 0.026, WOOD], [0.050, 0.036, DARK], [0.045, 0.046, WOOD], [0.052, 0.056, BRASS], [0.050, 0.070, BRASS], [0.043, 0.0735, BRASS], [0.040, 0.066, BRASS]].map(([r, y, c]) => [r, y, c] as [number, number, RGBA]), around)
/** Half a ball by its edge: x and y go round, z is how far out. The shader turns it to the eye. */
export function domeShape(around: number, rings: number): Shape {
  const out = empty(); out.positions.push(0, 1, 0)
  for (let j = 1; j <= rings; j++) for (let k = 0; k < around; k++) { const a = k / around * Math.PI * 2; out.positions.push(Math.cos(a), Math.sin(a), Math.sqrt(j / rings) * (j === rings ? 1.02 : 1)) }
  for (let k = 0; k < around; k++) { const n = (k + 1) % around; out.indices.push(0, 1 + n, 1 + k); for (let j = 1; j < rings; j++) { const a = 1 + (j - 1) * around, b = a + around; out.indices.push(a + k, a + n, b + k, a + n, b + n, b + k) } }
  return out
}
/** A flat board that looks along -z, with a little body behind it when `deep`. Words read from its own left. */
export function boardShape(w: number, h: number, deep = 0, y = 0): Shape {
  const out = empty(), face = (p: number[][], n: number[], uv: number[][]) => { const f = out.positions.length / 3; p.forEach((v, i) => { out.positions.push(...v); out.normals.push(...n); out.uvs.push(...uv[i]!) }); out.indices.push(f, f + 2, f + 1, f, f + 3, f + 2) }
  const x = w / 2, a = y, b = y + h, none = [[0.004, 0.004], [0.004, 0.004], [0.004, 0.004], [0.004, 0.004]]
  face([[-x, a, 0], [-x, b, 0], [x, b, 0], [x, a, 0]], [0, 0, -1], [[0, 1], [0, 0], [1, 0], [1, 1]])
  if (deep) { face([[-x, b, 0], [-x, b, deep], [x, b, deep], [x, b, 0]], [0, 1, 0], none); face([[-x, a, deep], [-x, b, deep], [-x, b, 0], [-x, a, 0]], [-1, 0, 0], none); face([[x, a, 0], [x, b, 0], [x, b, deep], [x, a, deep]], [1, 0, 0], none) }
  return out
}
export function shardShape(): Shape { const out = empty(), p = [[0, 0.5, 0], [-0.42, -0.4, 0.06], [0.45, -0.28, -0.05], [0.02, -0.05, 0.14]]; for (const [a, b, c] of [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]] as const) { const u = p[b]!.map((v, i) => v - p[a]![i]!), v = p[c]!.map((q, i) => q - p[a]![i]!), n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...n), f = out.positions.length / 3; for (const k of [a, b, c]) { out.positions.push(...p[k]!); out.normals.push(...n.map(q => q / l)); out.uvs.push(0, 0); out.colors.push(0.3, 0.3, 0.3, 0.6) } out.indices.push(f, f + 1, f + 2, f, f + 2, f + 1) } return out }
export function squareShape(): Shape { return { positions: [-0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, 0], normals: [], uvs: [0, 1, 0, 0, 1, 0, 1, 1], colors: [], indices: [0, 2, 1, 0, 3, 2] } }
export function discShape(radius: number, around: number, rings: number): Shape { const out = empty(); out.positions.push(0, 0, 0); for (let j = 1; j <= rings; j++) for (let k = 0; k < around; k++) { const a = k / around * Math.PI * 2; out.positions.push(Math.sin(a) * radius * j / rings, 0, Math.cos(a) * radius * j / rings) } for (let k = 0; k < around; k++) { const n = (k + 1) % around; out.indices.push(0, 1 + n, 1 + k); for (let j = 1; j < rings; j++) { const a = 1 + (j - 1) * around, b = a + around; out.indices.push(a + k, a + n, b + k, a + n, b + n, b + k) } } return out }

// ---- What feet know of it
/** The floor wherever somebody can stand, in small squares. */
export function floorShape(): Shape { const out = empty(), s = 0.12, n = Math.ceil(LAB.corner / s); for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = i * s, z = j * s; if (!walkable(x + s / 2, z + s / 2, 0.16)) continue; const f = out.positions.length / 3; out.positions.push(x, 0, z, x, 0, z + s, x + s, 0, z + s, x + s, 0, z); out.indices.push(f, f + 2, f + 1, f, f + 3, f + 2) } return out }
/** Upright faces round everything that stops somebody. */
export function solidShape(): Shape {
  const out = empty(), wall = (a: readonly [number, number], b: readonly [number, number], high: number) => { const f = out.positions.length / 3; out.positions.push(a[0], 0, a[1], a[0], high, a[1], b[0], high, b[1], b[0], 0, b[1]); out.indices.push(f, f + 1, f + 2, f, f + 2, f + 3, f, f + 2, f + 1, f, f + 3, f + 2) }
  for (let side = 0; side < PLAN.sides; side++) { const deep = alcoveAt(side) === null ? 0 : PLAN.shelf.depth, a = along(side, LAB.apothem - deep, -PLAN.side / 2, 0), b = along(side, LAB.apothem - deep, PLAN.side / 2, 0); wall([a[0], a[2]], [b[0], b[2]], 3) }
  for (const s of SOLID) for (let k = 0; k < 10; k++) { const p = (i: number) => [s.x + Math.sin(i / 10 * Math.PI * 2) * s.radius, s.z + Math.cos(i / 10 * Math.PI * 2) * s.radius] as const; wall(p(k), p(k + 1), s.top) }
  return out
}

// ---- The room
/** One picture for everything in the plain room: `uv` says how light and which color. */
const TONES: readonly [number, number, number][] = [[0.17, 0.095, 0.065], [0.34, 0.20, 0.12], [0.20, 0.17, 0.18], [0.09, 0.08, 0.09], [0.62, 0.44, 0.18], [0.80, 0.72, 0.52]]
type Tone = 'wall' | 'board' | 'stone' | 'iron' | 'brass' | 'leaf'
const toneAt = (tone: Tone, light: number) => [(['wall', 'board', 'stone', 'iron', 'brass', 'leaf'].indexOf(tone) + 0.5) / 8, 1 - Math.max(0.02, Math.min(0.98, light))]
function slab(out: Shape, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tone: Tone, light: number) {
  const put = (p: number[][], k: number) => { const f = out.positions.length / 3; for (const v of p) { out.positions.push(...v); out.normals.push(0, 1, 0); out.uvs.push(...toneAt(tone, light * k)) } out.indices.push(f, f + 2, f + 1, f, f + 3, f + 2) }
  put([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], 1); put([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], 1.25); put([[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]], 0.45); put([[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], 0.7); put([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], 0.7)
}
export function plainRoom(scene: Scene): RoomSet {
  const A = LAB.apothem, H = PLAN.side / 2 + 0.01, wedge = empty(), shelves = empty(), things = empty(), { shelf } = PLAN, depth = shelf.depth
  const flat = (out: Shape, p: number[][], tone: Tone, light: number[]) => { const f = out.positions.length / 3; p.forEach((v, i) => { out.positions.push(...v); out.normals.push(0, 1, 0); out.uvs.push(...toneAt(tone, light[i]!)) }); for (let i = 2; i < p.length; i++) out.indices.push(f, f + i, f + i - 1) }
  flat(wedge, [[-H, 0, A], [-H, PLAN.wall, A], [H, PLAN.wall, A], [H, 0, A]], 'wall', [0.5, 0.75, 0.75, 0.5]); flat(wedge, [[0, 0, 0], [-H, 0, A], [H, 0, A]], 'stone', [0.95, 0.5, 0.5]); flat(wedge, [[-H, PLAN.wall, A], [0, PLAN.crown, 0], [H, PLAN.wall, A]], 'wall', [0.7, 0.35, 0.7])
  for (let row = 0; row < 5; row++) slab(shelves, -0.82, 0.82, boardTop(row) - shelf.thick, boardTop(row), A - depth, A, 'board', 0.75 + 0.05 * row); for (const s of [-1, 1]) slab(shelves, s * 0.82 - 0.02, s * 0.82 + 0.02, 0, 2, A - depth, A, 'board', 0.6); slab(shelves, -0.84, 0.84, 1.865, 2.02, A - depth - 0.004, A, 'board', 0.8)
  // The pot, the lectern, the bench and the door.
  turned(things, [[CAULDRON.hearth, 0, WOOD], [CAULDRON.hearth, CAULDRON.step, WOOD], [CAULDRON.body * 0.6, CAULDRON.step, WOOD], [CAULDRON.body, 0.36, WOOD], [CAULDRON.body * 0.96, 0.62, WOOD], [CAULDRON.rim, CAULDRON.top - 0.05, WOOD], [CAULDRON.rim + 0.02, CAULDRON.top, WOOD], [CAULDRON.inner, CAULDRON.top, WOOD], [CAULDRON.inner, CAULDRON.brew - 0.05, WOOD]], 28); for (let i = 0; i < things.uvs.length; i += 2) { const y = things.positions[i / 2 * 3 + 1]!; [things.uvs[i], things.uvs[i + 1]] = toneAt(y < 0.1 ? 'stone' : 'iron', 0.4 + y * 0.6) as [number, number] }
  const round = (a0: number, a1: number, r0: number, r1: number, y: number, tone: Tone, light: number) => { for (let i = 0; i < 12; i++) { const p = (a: number, r: number, h: number) => [PLAN.station[0]! + Math.sin(a) * r, h, PLAN.station[2]! + Math.cos(a) * r], a = a0 + (a1 - a0) * i / 12, b = a0 + (a1 - a0) * (i + 1) / 12; flat(things, [p(a, r0, y), p(a, r1, y), p(b, r1, y), p(b, r0, y)], tone, [light, light, light, light]); flat(things, [p(b, r0, y - 0.05), p(a, r0, y - 0.05), p(a, r0, y), p(b, r0, y)], tone, [light * 0.6, light * 0.6, light * 0.8, light * 0.8]) } }
  const { bench } = PLAN; round(bench.from, bench.to, bench.near, bench.far, bench.top, 'board', 0.95); round(bench.from, bench.to, (bench.front + bench.behind) / 2, bench.far, bench.top + bench.riser, 'board', 1)
  const s = Math.sin(BOOK.yaw), c = Math.cos(BOOK.yaw), lie = (px: number, up: number, off: number) => { const y = up * Math.sin(BOOK.lean) + off * Math.cos(BOOK.lean), z = up * Math.cos(BOOK.lean) - off * Math.sin(BOOK.lean); return [BOOK.at[0] + c * px + s * z, BOOK.at[1] + y, BOOK.at[2] - s * px + c * z] }, w = BOOK.width / 2 + 0.05, h = BOOK.height / 2 + 0.05
  for (const off of [-0.004, -0.06]) flat(things, [lie(-w, -h, off), lie(-w, h, off), lie(w, h, off), lie(w, -h, off)], 'board', [0.7, 0.7, 0.7, 0.7]); flat(things, [lie(-w, -h, -0.06), lie(-w, -h, -0.004), lie(w, -h, -0.004), lie(w, -h, -0.06)], 'board', [0.5, 0.6, 0.6, 0.5]); slab(things, BOOK.at[0] - 0.05, BOOK.at[0] + 0.05, 0, BOOK.at[1] - 0.1, BOOK.at[2] - 0.05, BOOK.at[2] + 0.05, 'board', 0.6)
  flat(things, [[0.48, 0, -A + 0.01], [0.48, 2, -A + 0.01], [-0.48, 2, -A + 0.01], [-0.48, 0, -A + 0.01]], 'board', [0.6, 0.8, 0.8, 0.6]); flat(things, [[-0.38, 1, -A + 0.02], [-0.32, 1, -A + 0.02], [-0.32, 0.94, -A + 0.02], [-0.38, 0.94, -A + 0.02]].reverse(), 'brass', [1, 1, 1, 1])
  const px = new Uint8Array(8 * 32 * 4), gl = new Uint8Array([40, 60, 60, 255]); for (let y = 0; y < 32; y++) for (let x = 0; x < 8; x++) { const tone = TONES[Math.min(x, 5)]!, k = (1 - (y + 0.5) / 32) * 1.5; for (let i = 0; i < 3; i++) px[(y * 8 + x) * 4 + i] = Math.min(255, tone[i]! * k * 255 * 1.35); px[(y * 8 + x) * 4 + 3] = 255 }
  const paper = new RawTexture(px, 8, 32, 5, scene, false, false, Texture.BILINEAR_SAMPLINGMODE), glows = new RawTexture(gl, 1, 1, 5, scene, false, false, Texture.NEAREST_SAMPLINGMODE); paper.wrapU = paper.wrapV = Texture.CLAMP_ADDRESSMODE; paper.name = 'alchemy-lab-plain'
  return { shapes: { wedge, shelves, things }, bakes: { wedge: paper, shelves: paper, things: paper }, glows, made: false }
}

/** Blender's picture is right-handed, the game's is not: the files hold x the other way round. */
function shapeOf(mesh: { getVerticesData(kind: string): ArrayLike<number> | null; getIndices(): ArrayLike<number> | null } | undefined): Shape | null {
  const get = (kind: string) => { const data = mesh?.getVerticesData(kind); return data ? Array.from(data) : null }, positions = get(VertexBuffer.PositionKind), uvs = get(VertexBuffer.UVKind), indices = mesh?.getIndices()
  if (!positions || !uvs || !indices) return null
  for (let i = 0; i < positions.length; i += 3) positions[i] = -positions[i]!
  return { positions, normals: [], uvs, colors: [], indices: Array.from(indices) }
}
const unpacked = (scene: Scene, name: string, data: ArrayBuffer) => new Promise<BaseTexture>((done, fail) => {
  const url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }))
  // glTF counts a picture from its top; so do these.
  const texture = new Texture(url, scene, { invertY: false, mimeType: 'image/webp', onLoad: () => { URL.revokeObjectURL(url); done(texture) }, onError: () => { URL.revokeObjectURL(url); fail(new Error(name)) } })
})
/** The room as it was modelled and lit in Blender (tools/alchemy-set), or null when it did not come whole. */
export async function loadRoom(scene: Scene, fetcher?: typeof fetch, unpack = unpacked): Promise<RoomSet | null> {
  const files = await fetchRoomSet('alchemy-lab', fetcher), glb = files?.get('alchemy-room.glb'); if (!files || !glb) return null
  const pictures: BaseTexture[] = []
  try {
    const container = await LoadAssetContainerAsync(new Uint8Array(glb), scene, { pluginExtension: '.glb', name: 'alchemy-room.glb' }), shapes = Object.fromEntries(ROOM_PARTS.map(part => [part, shapeOf(container.meshes.find(m => m.name === part))])) as Record<RoomPart, Shape>; container.dispose()
    if (ROOM_PARTS.some(part => !shapes[part])) return null
    const [wedge, shelves, things, glows] = await Promise.all([...ROOM_PARTS, 'glow'].map(async name => { const texture = await unpack(scene, name, files.get('alchemy-' + name + '.webp')!); texture.anisotropicFilteringLevel = name === 'glow' ? 1 : 4; pictures.push(texture); return texture }))
    return { shapes, bakes: { wedge: wedge!, shelves: shelves!, things: things! }, glows: glows!, made: true }
  } catch { for (const picture of pictures) picture.dispose(); return null }
}
/** The same files for the tower and for the shelves on somebody's own wall. What did not come is asked for again the next time. */
const coming = new WeakMap<Scene, Promise<RoomSet | null>>()
export function roomOf(scene: Scene): Promise<RoomSet | null> { let set = coming.get(scene); if (!set) { coming.set(scene, set = loadRoom(scene).catch(() => null)); void set.then(made => { if (!made) coming.delete(scene) }) } return set }

/** One collection's shelves as a piece of furniture: without the tower's own wall, which goes on over the top of them and past both sides. */
export function cabinetOf(shelves: Shape): Shape {
  const out = empty(), behind = LAB.apothem - 0.045, half = PLAN.side / 2 - 0.058; type Corner = { p: number[]; uv: number[] }
  const cut = (shape: Corner[], over: (c: Corner) => number) => shape.flatMap((a, i) => { const b = shape[(i + 1) % shape.length]!, da = over(a), db = over(b), k = da / (da - db), mid = (x: number[], y: number[]) => x.map((v, n) => v + (y[n]! - v) * k); return [...da <= 0 ? [a] : [], ...(da <= 0) !== (db <= 0) ? [{ p: mid(a.p, b.p), uv: mid(a.uv, b.uv) }] : []] })
  const corner = (i: number): Corner => ({ p: shelves.positions.slice(i * 3, i * 3 + 3), uv: shelves.uvs.slice(i * 2, i * 2 + 2) }), kept = new Map<number, number>(), put = (c: Corner, from = -1) => { const was = kept.get(from); if (was !== undefined) return was; const at = out.positions.length / 3; out.positions.push(...c.p); out.uvs.push(...c.uv); if (from >= 0) kept.set(from, at); return at }
  for (let i = 0; i < shelves.indices.length; i += 3) {
    const from = shelves.indices.slice(i, i + 3), three = from.map(corner); let left = cut(three, c => c.p[1]! - 2.032); if (three.every(c => c.p[2]! > behind)) { left = cut(left, c => c.p[0]! - half); left = cut(left, c => -c.p[0]! - half) }
    const whole = left.length === 3 && left.every((c, n) => c === three[n]), ids = left.map((c, n) => put(c, whole ? from[n] : -1)); for (let n = 2; n < ids.length; n++) out.indices.push(ids[0]!, ids[n - 1]!, ids[n]!)
  }
  return out
}

// ---- What stands on somebody's own table
const IRON: RGBA = [0.175, 0.16, 0.18, 0.55], WORN: RGBA = [0.20, 0.18, 0.19, 0.75], SOOT: RGBA = [0.05, 0.045, 0.05, 0.1], GILT: RGBA = [0.80, 0.56, 0.22, 1], WAX: RGBA = [0.90, 0.80, 0.60, 0.05], MOSS: RGBA = [0.20, 0.34, 0.11, 0], CAP: RGBA = [0.62, 0.13, 0.10, 0.1], LEATHER: RGBA = [0.30, 0.10, 0.075, 0.12], PAPER_: RGBA = [0.78, 0.69, 0.50, 0], OAK: RGBA = [0.36, 0.20, 0.10, 0.05]
type Spin = readonly (readonly [number, number, RGBA])[]
/** Something turned, set down somewhere else and leaning a little. */
function set(out: Shape, profile: Spin, around: number, at: readonly [number, number, number], lean = 0, toward = 0) {
  const one = turned(empty(), profile, around), first = out.positions.length / 3, [s, c, st, ct] = [Math.sin(lean), Math.cos(lean), Math.sin(toward), Math.cos(toward)]
  const tip = (x: number, y: number, z: number) => { const along = x * st + z * ct, over = along * c + y * s; return [x + (over - along) * st, y * c - along * s, z + (over - along) * ct] as const }
  for (let i = 0; i < one.positions.length; i += 3) { const p = tip(one.positions[i]!, one.positions[i + 1]!, one.positions[i + 2]!), n = tip(one.normals[i]!, one.normals[i + 1]!, one.normals[i + 2]!); out.positions.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); out.normals.push(...n) }
  out.uvs.push(...one.uvs); out.colors.push(...one.colors); out.indices.push(...one.indices.map(k => k + first))
}
const ball = (r: number, color: RGBA, flat = 1, rows = 5): Spin => Array.from({ length: rows + 1 }, (_, i) => { const a = Math.PI * i / rows; return [Math.max(0, Math.sin(a) * r), -Math.cos(a) * r * flat, color] as const })
/** A ring of round bar. `up` stands it on its edge. */
function hoop(out: Shape, at: readonly [number, number, number], big: number, thin: number, color: RGBA, yaw: number, from = 0, to = Math.PI * 2) {
  const n = 18, m = 7, first = out.positions.length / 3, s = Math.sin(yaw), c = Math.cos(yaw)
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = from + (to - from) * i / n, b = j / m * Math.PI * 2, r = big + Math.cos(b) * thin, x = Math.cos(a) * r, y = Math.sin(a) * r, z = Math.sin(b) * thin, nx = Math.cos(a) * Math.cos(b), ny = Math.sin(a) * Math.cos(b), nz = Math.sin(b); out.positions.push(at[0] + c * x + s * z, at[1] + y, at[2] - s * x + c * z); out.normals.push(c * nx + s * nz, ny, -s * nx + c * nz); out.uvs.push(0, 0); out.colors.push(...color) }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = first + i * (m + 1) + j, b = a + m + 1; out.indices.push(a, a + 1, b, a + 1, b + 1, b) }
}
/** Where candles hang about the cauldron at home, and how large their flames are. */
export const HOME_CANDLES: readonly (readonly [number, number, number, number])[] = [[-0.40, 0.66, 0.36, 0.034], [0.34, 0.80, 0.42, 0.038], [0.02, 0.94, 0.58, 0.032]]
/** The small cauldron: hammered iron on three feet with a brass rim, rings to carry it by, a little moss, and candles that need nothing to stand on. */
export function cauldronShape({ rim, inner, body, top, brew }: { rim: number; inner: number; body: number; top: number; brew: number }): Shape {
  const out = empty(), r = body
  turned(out, [[0, 0.028, SOOT], [r * 0.52, 0.03, SOOT], [r * 0.80, 0.055, IRON], [r * 0.96, 0.10, IRON], [r, 0.135, IRON], [r * 0.975, 0.168, WORN], [r * 0.985, 0.174, WORN], [r * 0.985, 0.190, WORN], [r * 0.93, 0.196, IRON], [r * 0.86, 0.213, IRON], [rim, 0.226, GILT], [rim + 0.012, 0.236, GILT], [rim + 0.008, top - 0.002, GILT], [rim - 0.014, top - 0.002, GILT], [rim - 0.018, top - 0.008, WORN], [inner + 0.006, top - 0.022, IRON], [inner, brew + 0.01, SOOT], [inner, brew - 0.03, SOOT]], 36)
  // Hammered: every few degrees the iron is a little further in.
  for (let i = 0; i < out.positions.length; i += 3) { const x = out.positions[i]!, y = out.positions[i + 1]!, z = out.positions[i + 2]!; if (y > 0.05 && y < 0.165) { const a = Math.atan2(x, z), k = 1 - 0.011 * (0.5 + 0.5 * Math.sin(a * 13 + y * 60)); out.positions[i] = x * k; out.positions[i + 2] = z * k } }
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.5; set(out, [[0, 0, IRON], [0.022, 0.002, IRON], [0.026, 0.014, IRON], [0.017, 0.03, IRON], [0.028, 0.07, IRON], [0, 0.085, IRON]], 9, [Math.sin(a) * r * 0.66, 0, Math.cos(a) * r * 0.66], -0.14, a) }
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; set(out, ball(0.0075, GILT, 1, 4), 6, [Math.sin(a) * r * 0.988, 0.182, Math.cos(a) * r * 0.988]) }
  for (const side of [-1, 1]) { set(out, ball(0.02, GILT, 1, 5), 9, [side * (r + 0.004), 0.155, 0]); hoop(out, [side * (r + 0.018), 0.118, 0], 0.034, 0.006, WORN, Math.PI / 2) }
  // Moss comes out from under the belly, and a few toadstools with it.
  for (const [a, size, far] of [[0.92, 0.05, 0.74], [1.2, 0.036, 0.82], [0.64, 0.034, 0.80], [1.42, 0.024, 0.86], [3.6, 0.046, 0.75], [3.92, 0.034, 0.83], [3.34, 0.026, 0.84], [5.2, 0.04, 0.76], [5.46, 0.024, 0.86]] as const) set(out, ball(size, MOSS, 0.62, 6), 12, [Math.sin(a) * r * far, size * 0.36, Math.cos(a) * r * far])
  for (const [a, size, far] of [[1.02, 0.062, 1.0], [1.34, 0.044, 1.04], [3.76, 0.054, 1.0], [5.32, 0.042, 1.0]] as const) set(out, [[0, 0, WAX], [size * 0.18, 0, WAX], [size * 0.13, size * 0.3, WAX], [size * 0.14, size * 0.62, WAX], [size * 0.46, size * 0.6, CAP], [size * 0.48, size * 0.68, CAP], [size * 0.40, size * 0.88, CAP], [size * 0.22, size * 1.0, CAP], [0, size * 1.04, CAP]], 14, [Math.sin(a) * r * far, 0, Math.cos(a) * r * far], 0.2, a)
  for (const [x, y, z, size] of HOME_CANDLES) { const h = size * 2.6; set(out, [[0, -h - 0.012, GILT], [size * 0.9, -h - 0.006, GILT], [size * 1.05, -h + 0.004, GILT], [size * 0.55, -h + 0.002, WAX], [size * 0.52, -size * 0.35, WAX], [size * 0.42, -size * 0.22, WAX], [0, -size * 0.28, WAX]], 12, [x, y, z]) }
  return out
}
/** A round board with a brass edge, for where there is no table. */
export const trayShape = (radius: number) => turned(empty(), [[0, -0.05, OAK], [radius * 0.5, -0.045, OAK], [radius * 0.94, -0.03, OAK], [radius, -0.026, GILT], [radius + 0.004, -0.012, GILT], [radius, 0, GILT], [radius - 0.02, 0, OAK], [0, 0, OAK]], 40)
/** What holds the open book together: a leather cover with brass corners and the leaves below the ones that show. It lies behind z = 0. */
export function bindingShape(w: number, h: number): Shape {
  const out = empty(), box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGBA) => {
    const p = (x: number, y: number, z: number) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0], faces: [number[], number[][]][] = [[[0, 0, -1], [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)]], [[0, 0, 1], [p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), p(0, 0, 1)]], [[-1, 0, 0], [p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), p(0, 0, 0)]], [[1, 0, 0], [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)]], [[0, 1, 0], [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)]], [[0, -1, 0], [p(0, 0, 1), p(0, 0, 0), p(1, 0, 0), p(1, 0, 1)]]]
    for (const [n, q] of faces) { const f = out.positions.length / 3; for (const v of q) { out.positions.push(...v); out.normals.push(...n); out.uvs.push(0, 0); out.colors.push(...color) } out.indices.push(f, f + 2, f + 1, f, f + 3, f + 2) }
  }
  const x = w / 2, y = h / 2; box(-x - 0.022, x + 0.022, -y - 0.022, y + 0.022, 0.024, 0.036, LEATHER); box(-x - 0.004, x + 0.004, -y - 0.004, y + 0.004, 0.002, 0.024, PAPER_); box(-0.02, 0.02, -y - 0.022, y + 0.022, 0.036, 0.05, LEATHER)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const cx = sx * (x + 0.004), cy = sy * (y + 0.004); box(cx - 0.022, cx + 0.022, cy - 0.022, cy + 0.022, 0.022, 0.039, GILT) }
  return out
}

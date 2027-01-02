// The finished pieces, in the look Silas chose for this game (Conductor, TECHNICOLOR-SUBLIME.md):
// made by tools/space-princess-set, kept with Kind Robots' public files. This reads just as much
// of a .glb as those have in them: one mesh in the bridge's own axes, and one picture. Anything
// else, and the place stands as shapes.ts builds it.
export type Piece = {
  positions: Float32Array; normals: Float32Array; /** From the picture's top left. */ uvs: Float32Array; indices: Uint32Array
  /** For each corner, out of 1: how far along its owner it is, how much of it takes every color once free, how much it glows, how much it sways. */
  ways: Float32Array
  picture: Uint8Array; type: string
}
/** The set's name, and everything in it. The place wears all of it or none. */
export const SET = 'space-princess'
export const PIECES = ['bridge', 'deck', 'seat', 'posts', 'bow', 'stern', 'tail', 'arch', 'span', 'tower', 'reef-a', 'reef-b', 'reef-c', 'reef-far', 'kelp', 'buoy', 'moon', 'leviathan', 'picket', 'picket-far', 'harness', 'collar', 'pod', 'seahorse', 'seahorse-head', 'seahorse-jaw', 'petal-wing', 'prism-lance', 'halo-fin', 'comet-crown'] as const
export type PieceName = typeof PIECES[number]
/** The crew, each as `crew-` and a name: cut out, and painted in the light of this bridge. */
export const FACES = ['azure', 'maribel', 'solenne', 'vivi', 'lilt'] as const
/** Each pilot's co-pilot, on the end of her console; comes with the pilots in the round (pilots.ts), or not at all. */
export const CATS = 'cats.glb'
/** All round, from straight up to this many degrees under the horizon; its middle is ahead. */
export const SKY = { file: 'sky.webp', low: -12 } as const
/** How big the finished ones are drawn, against the sizes the flight's own rules go by. */
export const SIZES = { picket: 0.62, pod: 0.84, station: 0.62, stationCollar: 2.0 } as const
/** More corners than any piece has. */
const MOST = 40_000

type Gltf = { accessors: { bufferView: number; componentType: number; count: number; type: string }[]; bufferViews: { byteOffset?: number; byteLength: number }[]; images: { bufferView: number; mimeType: string }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; extras?: unknown }

/** A file's own list of what is in it, and a way to read each. Throws at anything that is not one of these. */
export function opened(data: ArrayBuffer) {
  const head = new DataView(data), long = head.getUint32(12, true); if (head.getUint32(0, true) !== 0x46546c67 || head.getUint32(8, true) !== data.byteLength) throw Error('Not one of these')
  const book = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, long))) as Gltf, start = 28 + long, { attributes: has, indices } = book.meshes[0]!.primitives[0]!
  const read = (index: number, type: string, wide: number, whole = false): Float32Array => {
    const a = book.accessors[index]!, at = start + (book.bufferViews[a.bufferView]!.byteOffset ?? 0), n = a.count * wide, k = a.componentType; if (a.type !== type || a.count > MOST * 3) throw Error('Not one of these')
    // Copied out, so that nothing leans on where the file happens to put it.
    const part = (bytes: number) => data.slice(at, at + n * bytes); if (k === 5126) return new Float32Array(part(4)); if (k === 5121) return Float32Array.from(new Uint8Array(part(1)), v => whole ? v : v / 255); if (k === 5123) return Float32Array.from(new Uint16Array(part(2))); if (k === 5125) return Float32Array.from(new Uint32Array(part(4))); throw Error('Not one of these')
  }
  return { book, has, indices, read, start }
}
export function readPiece(data: ArrayBuffer): Piece | null {
  try {
    const { book, has, indices, read, start } = opened(data)
    const positions = read(has.POSITION!, 'VEC3', 3), normals = read(has.NORMAL!, 'VEC3', 3), uvs = read(has.TEXCOORD_0!, 'VEC2', 2), ways = read(has.COLOR_0!, 'VEC4', 4), order = Uint32Array.from(read(indices, 'SCALAR', 1)), n = positions.length / 3
    if (!n || normals.length !== n * 3 || uvs.length !== n * 2 || ways.length !== n * 4 || order.length % 3 || order.some(i => i >= n) || !positions.every(Number.isFinite)) return null
    const image = book.images[0]!, view = book.bufferViews[image.bufferView]!, at = start + (view.byteOffset ?? 0); if (!/^image\/(webp|png|jpeg)$/.test(image.mimeType)) return null
    return { positions, normals, uvs, ways, indices: order, picture: new Uint8Array(data.slice(at, at + view.byteLength)), type: image.mimeType }
  } catch { return null }
}

/** Where the estuary's own things stand, in the flight's units: `turn` is round the upright axis, and small for whatever has its light painted on. */
export type Place = { at: readonly [number, number, number]; turn: number; size: number; kind: number }
const LEVEL = -3.1, TAU = Math.PI * 2
const some = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
/** Everything that stands in the water, by what it is. The way through is kept clear; `path` says where it goes. */
export function estuary(path: (z: number) => { x: number; z: number }) {
  const arches: Place[] = [[19.3, 0.10, 1.0], [39, -0.22, 1.12], [64, 0.20, 1.0], [91, -0.12, 1.14]].map(([z, turn, size]) => ({ at: [path(z!).x, 0, z!], turn: turn!, size: size!, kind: 0 }))
  // Roads that go on and on, for far away: to either side, and one right across the end.
  const spans: Place[] = [{ at: [-92, -1.5, 74], turn: 0.95, size: 1.5, kind: 0 }, { at: [104, -1.5, 112], turn: -0.75, size: 1.9, kind: 0 }, { at: [-26, -2, 236], turn: 0.12, size: 2.7, kind: 0 }]
  const reef: Place[] = [], kelp: Place[] = [], buoys: Place[] = []
  for (let i = 0; i < 104; i++) {
    const z = -16 + some(i) * 176, side = i % 2 ? 1 : -1, off = 10.5 + some(i + 40) ** 2 * 44, x = path(z).x + side * off; if (z > 112 && Math.abs(x) < 17) continue
    // No rock in the foot of a road.
    if (arches.some(a => Math.abs(z - a.at[2]) < 7 && Math.abs(Math.abs(x - a.at[0]) - 15.5) < 5.5)) continue
    reef.push({ at: [x, LEVEL + 0.1, z], turn: (some(i + 80) - 0.5) * 1.1, size: 0.75 + some(i + 120) * (off > 20 ? 1.9 : 0.95), kind: i % 3 })
  }
  for (let i = 0; i < 15; i++) { const z = -4 + some(i + 300) * 128, side = some(i + 320) < 0.5 ? -1 : 1, x = path(z).x + side * (9.5 + some(i + 340) * 14); for (let k = 0; k < 3; k++) kelp.push({ at: [x + (some(i * 3 + k + 400) - 0.5) * 3.4, LEVEL - 1.6 - some(i * 3 + k + 420) * 2.4, z + (some(i * 3 + k + 440) - 0.5) * 3.4], turn: some(i * 3 + k + 460) * TAU, size: 0.5 + some(i * 3 + k + 480) * 0.42, kind: 0 }) }
  for (let z = 4; z < 134; z += 6.5) for (const side of [-1, 1]) buoys.push({ at: [path(z).x + side * 6.4, LEVEL + 0.15, z], turn: z, size: 0.5, kind: 0 })
  return { arches, spans, reef, kelp, buoys }
}
/** Where the moon is, and how wide it looks: degrees round, up, and across its middle. */
export const MOON = { az: -31, el: 21, wide: 13, far: 860 } as const
/** The squadron's other ships keep the captain company: in the flight's units, from the captain. */
export const WING = [{ name: 'petal-wing', at: [-9.6, 2.9, 15.5] }, { name: 'prism-lance', at: [9.4, 4.0, 19] }, { name: 'halo-fin', at: [-14.5, 5.6, 24] }, { name: 'comet-crown', at: [13.2, 1.4, 12.5] }] as const

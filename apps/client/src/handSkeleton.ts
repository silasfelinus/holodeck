// A hand as twenty-five joints, wherever it comes from: the headset's own hand
// tracking, or a controller, whose hand is this same model holding it. Matrices
// are written the way Babylon and the shader both read them (sixteen numbers,
// the place in the last four), in the scene's left-handed metres. A joint looks
// along its bone (+z), its +y comes out of the back of the hand. Pure, unit
// tested; handSkins.ts draws it.
import { HAND_JOINTS } from './handJoints.ts'
import type { HandCurl } from './handPose.ts'

export type HandSide = 'left' | 'right'
export const JOINTS = HAND_JOINTS.length
/** The joint each one hangs on; the wrist hangs on nothing. */
export const PARENTS: readonly number[] = HAND_JOINTS.map((name, i) => name === 'wrist' ? -1 : name.endsWith('-metacarpal') ? 0 : i - 1)
export const jointIndex = (name: string) => HAND_JOINTS.indexOf(name)
export const INDEX_TIP = jointIndex('index-finger-tip'), THUMB_TIP = jointIndex('thumb-tip')

export function multiply(out: Float32Array, o: number, a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) {
  // Column vectors: first b, then a.
  const m = scratch
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c * 4 + r] = a[i + r]! * b[j + c * 4]! + a[i + 4 + r]! * b[j + c * 4 + 1]! + a[i + 8 + r]! * b[j + c * 4 + 2]! + a[i + 12 + r]! * b[j + c * 4 + 3]!
  out.set(m, o)
}
const scratch = new Float32Array(16)
/** Undoes a turn and a move (nothing else is ever in a joint). */
export function undo(out: Float32Array, o: number, a: ArrayLike<number>, i: number) {
  const x = a[i + 12]!, y = a[i + 13]!, z = a[i + 14]!
  const m = [a[i]!, a[i + 4]!, a[i + 8]!, 0, a[i + 1]!, a[i + 5]!, a[i + 9]!, 0, a[i + 2]!, a[i + 6]!, a[i + 10]!, 0, 0, 0, 0, 1]
  for (let r = 0; r < 3; r++) m[12 + r] = -(m[r]! * x + m[4 + r]! * y + m[8 + r]! * z)
  out.set(m, o)
}
/** WebXR and glTF are right-handed, the scene is not: z is turned round, in the way a joint faces and in where it is. */
export function otherHanded(m: Float32Array, o = 0) { for (const k of [2, 6, 14, 8, 9, 11]) m[o + k] = -m[o + k]! }

/** The model in one hand's file, in the scene's own handedness. */
export type HandModel = {
  /** Three corners a triangle, none shared: position, normal, four joints and how much each counts. */
  positions: Float32Array; normals: Float32Array; joints: Float32Array; weights: Float32Array
  /** How far each corner is from its triangle's edges, for the drawn mesh; and in w how much it belongs to a pinching fingertip. */
  edges: Float32Array
  /** How far each corner is past the wrist, up the arm, in metres: the hand fades out there. */
  cuff: Float32Array
  /** From the model's space into each joint's, ready to be put wherever that joint is now. */
  bind: Float32Array
  /** The joints as modelled, seen from the wrist. */
  rest: Float32Array
}

type Accessor = { bufferView: number; byteOffset?: number; componentType: number; count: number; type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4' }
type Gltf = {
  accessors: Accessor[]; bufferViews: { byteOffset?: number; byteLength: number }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
  skins: { joints: number[]; inverseBindMatrices: number }[]; nodes: { name?: string }[]
}
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as const
const KINDS: Record<number, Float32ArrayConstructor | Uint16ArrayConstructor | Uint8ArrayConstructor> = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array }

/** Reads the WebXR project's own hand model (generic-hand); null when the file is not one. */
export function readHand(data: ArrayBuffer): HandModel | null {
  try {
    const head = new DataView(data), text = head.getUint32(12, true)
    if (head.getUint32(0, true) !== 0x46546c67) return null
    const file = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, text))) as Gltf, start = 28 + text
    const read = (index: number) => {
      const a = file.accessors[index]!, view = file.bufferViews[a.bufferView]!, Kind = KINDS[a.componentType]!, at = start + (view.byteOffset ?? 0) + (a.byteOffset ?? 0)
      return new Kind(data.slice(at, at + a.count * WIDE[a.type] * Kind.BYTES_PER_ELEMENT))
    }
    const { attributes, indices } = file.meshes[0]!.primitives[0]!, skin = file.skins[0]!
    const P = read(attributes.POSITION!), N = read(attributes.NORMAL!), J = read(attributes.JOINTS_0!), W = read(attributes.WEIGHTS_0!), I = read(indices), inverse = read(skin.inverseBindMatrices)
    const slots = skin.joints.map(node => jointIndex(file.nodes[node]!.name ?? ''))
    if (slots.length !== JOINTS || new Set(slots).size !== JOINTS || slots.includes(-1)) return null
    const bind = new Float32Array(JOINTS * 16), modelled = new Float32Array(JOINTS * 16), rest = new Float32Array(JOINTS * 16)
    slots.forEach((joint, i) => { bind.set(inverse.subarray(i * 16, i * 16 + 16), joint * 16); otherHanded(bind, joint * 16) })
    for (let j = 0; j < JOINTS; j++) undo(modelled, j * 16, bind, j * 16)
    for (let j = 0; j < JOINTS; j++) multiply(rest, j * 16, bind, 0, modelled, j * 16)
    const n = I.length, positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), joints = new Float32Array(n * 4), weights = new Float32Array(n * 4)
    const pinching = new Set(['thumb-tip', 'thumb-phalanx-distal', 'index-finger-tip', 'index-finger-phalanx-distal'].map(jointIndex))
    const edges = new Float32Array(n * 4), cuff = new Float32Array(n)
    for (let k = 0; k < n; k++) {
      const v = I[k]!
      for (let c = 0; c < 3; c++) { const s = c === 2 ? -1 : 1; positions[k * 3 + c] = P[v * 3 + c]! * s; normals[k * 3 + c] = N[v * 3 + c]! * s }
      for (let c = 0; c < 4; c++) { const joint = slots[J[v * 4 + c]!]!, weight = W[v * 4 + c]!; joints[k * 4 + c] = joint; weights[k * 4 + c] = weight; if (pinching.has(joint)) edges[k * 4 + 3]! += weight }
    }
    for (let k = 0; k < n; k++) cuff[k] = -(bind[2]! * positions[k * 3]! + bind[6]! * positions[k * 3 + 1]! + bind[10]! * positions[k * 3 + 2]! + bind[14]!)
    const hidden = diagonals(positions)
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) edges[k * 4 + c] = (k % 3 === c ? 1 : 0) + (hidden[k - k % 3 + c] ? 1 : 0)
    return { positions, normals, joints, weights, edges, cuff, bind, rest }
  } catch { return null }
}

/**
 * The model's four-sided faces were cut in two for the file. This finds each
 * cut again, so that the drawn mesh shows the faces and not the cuts: one
 * mark for each corner, true when the edge across from it is a cut.
 */
export function diagonals(positions: Float32Array): Uint8Array {
  const corners = positions.length / 3, ids = new Map<string, number>(), id = new Int32Array(corners)
  for (let k = 0; k < corners; k++) {
    const key = [0, 1, 2].map(c => Math.round(positions[k * 3 + c]! * 1e6)).join()
    if (!ids.has(key)) ids.set(key, k)
    id[k] = ids.get(key)!
  }
  const across = new Map<string, number[]>()
  for (let k = 0; k < corners; k++) {
    const t = k - k % 3, a = id[t + (k + 1) % 3]!, b = id[t + (k + 2) % 3]!, key = Math.min(a, b) + ',' + Math.max(a, b)
    across.set(key, [...across.get(key) ?? [], k])
  }
  const at = (k: number) => [positions[k * 3]!, positions[k * 3 + 1]!, positions[k * 3 + 2]!] as const
  /** How far from square the corner at b is, between a and c. */
  const askew = (a: number, b: number, c: number) => {
    const [p, q, r] = [at(a), at(b), at(c)], u = p.map((x, i) => x - q[i]!), v = r.map((x, i) => x - q[i]!)
    const dot = u.reduce((s, x, i) => s + x * v[i]!, 0), long = Math.hypot(...u) * Math.hypot(...v)
    return long > 0 ? Math.abs(dot / long) : 1
  }
  const pairs: { ends: [number, number]; score: number }[] = []
  for (const ends of across.values()) {
    if (ends.length !== 2) continue
    const [p, q] = ends as [number, number], t = p - p % 3, a = t + (p + 1) % 3, b = t + (p + 2) % 3
    pairs.push({ ends: [p, q], score: askew(a, p, b) + askew(a, q, b) + askew(p, a, q) + askew(p, b, q) })
  }
  const hidden = new Uint8Array(corners), paired = new Uint8Array(corners / 3)
  for (const { ends: [p, q], score } of pairs.sort((a, b) => a.score - b.score)) {
    const s = Math.floor(p / 3), t = Math.floor(q / 3)
    if (score > 2.2 || paired[s] || paired[t]) continue
    paired[s] = paired[t] = 1; hidden[p] = hidden[q] = 1
  }
  return hidden
}

/** How far each joint of a finger bends (radians) while the hand rests round a controller, and when it closes. */
const BEND = { index: { rest: [0.12, 0.3, 0.14], shut: [0.62, 0.95, 0.5] }, grip: { rest: [0.42, 0.62, 0.32], shut: [0.95, 1.35, 0.75] } } as const
/** The wrist, as seen from the middle of the palm that a controller's grip is in. */
const PALM = [0, 0.012, -0.068] as const
/** How much of its real size the model has at a hand size of 100%: the glove was that much smaller than a hand. */
export const HELD_SCALE = 0.9

const held = new Float32Array(16)
/** Bends a joint toward the palm: a turn about its own x that takes +z toward -y. */
function bent(out: Float32Array, o: number, from: Float32Array, i: number, by: number) {
  const c = Math.cos(by), s = Math.sin(by)
  held.set([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1])
  multiply(out, o, from, i, held, 0)
}
/**
 * The hand round a controller: the model's joints with the fingers bent as the
 * trigger, grip and thumb say (handPose.ts), seen from the controller's grip.
 */
export function heldHand(out: Float32Array, model: Pick<HandModel, 'rest'>, curl: HandCurl) {
  const local = heldLocal, amount = { index: (curl.index - 0.18) / 1.15, grip: (curl.grip - 0.18) / 1.2, thumb: (curl.thumb - 0.1) / 0.6 }
  for (let j = 0; j < JOINTS; j++) {
    const name = HAND_JOINTS[j]!, parent = PARENTS[j]!
    if (parent < 0) { out.set([HELD_SCALE, 0, 0, 0, 0, HELD_SCALE, 0, 0, 0, 0, HELD_SCALE, 0, ...PALM, 1], 0); continue }
    // Where the model has this joint, seen from the one it hangs on.
    undo(local, 0, model.rest, parent * 16)
    multiply(local, 0, local, 0, model.rest, j * 16)
    const part = name.endsWith('-proximal') ? 0 : name.endsWith('-intermediate') ? 1 : name.endsWith('-distal') ? 2 : null
    let by = 0
    if (name.startsWith('thumb')) by = part === 0 ? 0.1 + amount.thumb * 0.3 : part === 2 ? 0.15 + amount.thumb * 0.5 : 0
    else if (part !== null) { const bend = name.startsWith('index') ? BEND.index : BEND.grip, much = name.startsWith('index') ? amount.index : amount.grip; by = bend.rest[part]! + (bend.shut[part]! - bend.rest[part]!) * much }
    if (by) bent(local, 0, local, 0, by)
    multiply(out, j * 16, out, parent * 16, local, 0)
  }
}
const heldLocal = new Float32Array(16)

/** What the shader is given: for every joint, three rows that carry the model's points to where they are now. */
export function skinRows(out: number[] | Float32Array, joints: Float32Array, bind: Float32Array) {
  for (let j = 0; j < JOINTS; j++) {
    multiply(skinned, 0, joints, j * 16, bind, j * 16)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[j * 12 + r * 4 + c] = skinned[c * 4 + r]!
  }
}
const skinned = new Float32Array(16)

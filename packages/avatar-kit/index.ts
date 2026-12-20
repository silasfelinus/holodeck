// Rigged humanoid avatar kit: reads a VRM (glTF + VRMC_vrm humanoid map),
// relaxes its T-pose into a standing pose, and says which materials each
// saved-look color paints. Pure data and math in the file's own glTF space
// (right-handed, metres, Y up), so it runs in Node tests and the Babylon
// client applies the resulting local rotations to the loaded nodes as they
// are (Babylon's glTF root converts handedness above them).
export type Quat = [number, number, number, number]
export type Vec = [number, number, number]
export type GltfNode = { name?: string; children?: number[]; translation?: Vec; rotation?: Quat; scale?: Vec; mesh?: number; skin?: number }
export type Gltf = {
  nodes: GltfNode[]; materials?: { name?: string }[]
  extensions?: { VRMC_vrm?: { humanoid?: { humanBones?: Record<string, { node: number }> } }; VRM?: { humanoid?: { humanBones?: { bone: string; node: number }[] } } }
}

/** The glTF JSON chunk of a GLB/VRM file. */
export function readGlbJson(bytes: Uint8Array): Gltf {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw Error('Not a GLB file')
  const length = view.getUint32(12, true)
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + length > bytes.byteLength) throw Error('GLB has no JSON chunk')
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
}

/** Humanoid bone name to node index, for VRM 1.0 and VRM 0.x. */
export function humanBones(gltf: Gltf): Map<string, number> {
  const out = new Map<string, number>()
  const v1 = gltf.extensions?.VRMC_vrm?.humanoid?.humanBones
  if (v1) for (const [bone, ref] of Object.entries(v1)) out.set(bone, ref.node)
  else for (const ref of gltf.extensions?.VRM?.humanoid?.humanBones ?? []) out.set(ref.bone, ref.node)
  for (const [bone, node] of out) if (!Number.isSafeInteger(node) || !gltf.nodes[node]) throw Error('Bad humanoid bone ' + bone)
  for (const bone of REQUIRED) if (!out.has(bone)) throw Error('Missing humanoid bone ' + bone)
  return out
}
const REQUIRED = ['hips', 'spine', 'head', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand']

// --- quaternion math (x, y, z, w) ---
export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const qinv = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]
export function qnorm(q: Quat): Quat { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
export function qrot(q: Quat, v: Vec): Vec {
  const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q))
  return [r[0], r[1], r[2]]
}
export function qaxis(axis: Vec, angle: number): Quat {
  const l = Math.hypot(...axis) || 1, s = Math.sin(angle / 2)
  return [axis[0] / l * s, axis[1] / l * s, axis[2] / l * s, Math.cos(angle / 2)]
}
/** Shortest rotation taking unit direction a onto unit direction b. */
export function qbetween(a: Vec, b: Vec): Quat {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const c: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  if (d < -0.999999) return qaxis(Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], Math.PI)
  return qnorm([c[0], c[1], c[2], 1 + d])
}
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (v: Vec): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }

/** Model-space rotation and position of every node, with optional local rotation overrides. */
export function worldTransforms(gltf: Gltf, overrides: Map<number, Quat> = new Map()) {
  const parent = new Map<number, number>()
  gltf.nodes.forEach((node, i) => node.children?.forEach(child => parent.set(child, i)))
  const rot: Quat[] = [], pos: Vec[] = [], done: boolean[] = []
  const visit = (i: number) => {
    if (done[i]) return
    const node = gltf.nodes[i]!, p = parent.get(i)
    const local = overrides.get(i) ?? node.rotation ?? [0, 0, 0, 1]
    const t = node.translation ?? [0, 0, 0]
    if (p === undefined) { rot[i] = qnorm(local); pos[i] = t }
    else {
      visit(p)
      const s = gltf.nodes[p]!.scale ?? [1, 1, 1]
      const offset = qrot(rot[p]!, [t[0] * s[0], t[1] * s[1], t[2] * s[2]])
      rot[i] = qnorm(qmul(rot[p]!, local))
      pos[i] = [pos[p]![0] + offset[0], pos[p]![1] + offset[1], pos[p]![2] + offset[2]]
    }
    done[i] = true
  }
  gltf.nodes.forEach((_, i) => visit(i))
  return { rot, pos, parent }
}

/** A relaxed standing pose from the VRM T-pose: arms down beside the body, elbows softly bent. Local rotations by node index. */
export function standingPose(gltf: Gltf, bones = humanBones(gltf)): Map<number, Quat> {
  const pose = new Map<number, Quat>()
  for (const side of ['left', 'right'] as const) {
    const upper = bones.get(side + 'UpperArm')!, lower = bones.get(side + 'LowerArm')!, hand = bones.get(side + 'Hand')!
    let world = worldTransforms(gltf, pose)
    const outward = Math.sign(world.pos[upper]![0] - world.pos[bones.get('hips')!]![0]) || (side === 'left' ? 1 : -1)
    // Upper arm: from pointing sideways to hanging down, a hand's width out from the hip.
    const aim = (from: number, to: number, target: Vec) => {
      const current = unit(sub(world.pos[to]!, world.pos[from]!))
      const delta = qbetween(current, unit(target))
      const p = world.parent.get(from)
      const parentRot = p === undefined ? [0, 0, 0, 1] as Quat : world.rot[p]!
      pose.set(from, qnorm(qmul(qinv(parentRot), qmul(delta, world.rot[from]!))))
      world = worldTransforms(gltf, pose)
    }
    aim(upper, lower, [outward * 0.17, -1, 0.02])
    aim(lower, hand, [outward * 0.08, -1, 0.22])
  }
  return pose
}

/** Local head rotation for a model-space look (pitch: positive looks down; yaw: positive turns toward the model's own left). */
export function headLook(gltf: Gltf, pose: Map<number, Quat>, pitch: number, yaw: number, bones = humanBones(gltf)): Quat {
  const head = bones.get('head')!
  const world = worldTransforms(gltf, pose)
  const p = world.parent.get(head)!
  const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))
  const delta = qmul(qaxis([0, 1, 0], clamp(yaw, 1.1)), qaxis([1, 0, 0], clamp(pitch, 0.7)))
  return qnorm(qmul(qinv(world.rot[p]!), qmul(delta, world.rot[head]!)))
}

/** Breathing: a small chest rise as a local rotation for the chest (or spine) node. */
export function breath(gltf: Gltf, pose: Map<number, Quat>, phase: number, bones = humanBones(gltf)): { node: number; rotation: Quat } {
  const node = bones.get('chest') ?? bones.get('spine')!
  const world = worldTransforms(gltf, pose)
  const p = world.parent.get(node)!
  const delta = qaxis([1, 0, 0], -0.018 * Math.sin(phase))
  return { node, rotation: qnorm(qmul(qinv(world.rot[p]!), qmul(delta, world.rot[node]!))) }
}

/** Height of the eyes (head node plus a small offset) and of the whole body, in model metres. */
export function bodyHeights(gltf: Gltf, pose: Map<number, Quat>, bones = humanBones(gltf)) {
  const world = worldTransforms(gltf, pose)
  const head = world.pos[bones.get('head')!]![1]
  return { eyes: head + 0.07, top: head + 0.2 }
}

/** Which saved-look color paints a material. Named by the VRoid convention (Body_00_SKIN, Hair_00_HAIR, Tops_01_CLOTH…). */
export type PaintChannel = 'skin' | 'hair' | 'outfit' | 'gloves'
export function paintChannel(material: string): PaintChannel | null {
  if (/_SKIN\b/i.test(material)) return 'skin'
  if (/_HAIR\b/i.test(material)) return 'hair'
  if (/(Tops|Onepiece)_\d+_CLOTH/i.test(material)) return 'outfit'
  if (/(Bottoms|Shoes)_\d+_CLOTH/i.test(material)) return 'gloves'
  return null
}
/** Materials whose painted color should come from a neutral (grey) texture, so a tint reads as the color itself. */
export const NEUTRALIZE = /(_HAIR|Bottoms_\d+_CLOTH|Shoes_\d+_CLOTH)\b/i

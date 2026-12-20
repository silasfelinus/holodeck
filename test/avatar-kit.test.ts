import assert from 'node:assert/strict'
import test from 'node:test'
import { bodyHeights, headLook, humanBones, paintChannel, qrot, readGlbJson, standingPose, worldTransforms } from '../packages/avatar-kit/index.ts'
import type { Gltf, Quat } from '../packages/avatar-kit/index.ts'
import { MIRROR, bodyForViewer, mirrorYaw } from '../apps/client/src/avatarMirrorLayout.ts'
import { COMPANION_SPOTS } from '../apps/client/src/companionCast.ts'
import { HUB_SPAWN } from '../apps/client/src/launchHubLayout.ts'
// @ts-expect-error plain JavaScript tool
import { decodePng, encodePng, neutralize, prepareBase } from '../tools/avatar-provision.mjs'

// A synthetic VRM 1.0 T-pose: hips with a tilted rest rotation (as real VRoid files have), arms along ±x.
const tilt: Quat = [0.1176, 0, 0, 0.9931]
function rig(): Gltf {
  const nodes = [
    { name: 'Hips', translation: [0, 0.9, 0], rotation: tilt, children: [1, 6] },
    { name: 'Spine', translation: [0, 0.1, 0], rotation: [-0.1176, 0, 0, 0.9931], children: [2] },
    { name: 'Chest', translation: [0, 0.15, 0], children: [3, 7, 11] },
    { name: 'Neck', translation: [0, 0.2, 0], children: [4] },
    { name: 'Head', translation: [0, 0.08, 0], rotation: [0.468, 0.530, 0.468, 0.530], children: [5] },
    { name: 'HeadTop', translation: [0, 0.2, 0] },
    { name: 'LegPlaceholder', translation: [0.08, -0.04, 0] },
    { name: 'LeftUpperArm', translation: [0.1, 0.12, 0], children: [8] },
    { name: 'LeftLowerArm', translation: [0.22, 0, 0], children: [9] },
    { name: 'LeftHand', translation: [0.21, 0, 0], children: [10] },
    { name: 'LeftTip', translation: [0.08, 0, 0] },
    { name: 'RightUpperArm', translation: [-0.1, 0.12, 0], children: [12] },
    { name: 'RightLowerArm', translation: [-0.22, 0, 0], children: [13] },
    { name: 'RightHand', translation: [-0.21, 0, 0] },
  ] as Gltf['nodes']
  const bone = (node: number) => ({ node })
  return { nodes, extensions: { VRMC_vrm: { humanoid: { humanBones: {
    hips: bone(0), spine: bone(1), chest: bone(2), neck: bone(3), head: bone(4),
    leftUpperArm: bone(7), leftLowerArm: bone(8), leftHand: bone(9),
    rightUpperArm: bone(11), rightLowerArm: bone(12), rightHand: bone(13),
  } } } } }
}

test('standing pose lowers both arms beside the hips from the T-pose', () => {
  const gltf = rig(), bones = humanBones(gltf), pose = standingPose(gltf, bones)
  const rest = worldTransforms(gltf), posed = worldTransforms(gltf, pose)
  for (const side of ['left', 'right'] as const) {
    const shoulder = posed.pos[bones.get(side + 'UpperArm')!]!, hand = posed.pos[bones.get(side + 'Hand')!]!
    assert.ok(Math.abs(rest.pos[bones.get(side + 'Hand')!]![1] - shoulder[1]) < 1e-6, 'T-pose hand is level with the shoulder')
    assert.ok(shoulder[1] - hand[1] > 0.38, side + ' hand hangs well below the shoulder')
    assert.ok(Math.abs(hand[0]) < Math.abs(shoulder[0]) + 0.12, side + ' hand stays beside the body')
    assert.equal(Math.sign(hand[0]), Math.sign(shoulder[0]), side + ' hand stays on its own side')
  }
  // Only the arm joints change; the head and spine keep their rest rotation.
  assert.deepEqual([...pose.keys()].sort((a, b) => a - b), [7, 8, 11, 12])
  assert.ok(bodyHeights(gltf, pose, bones).eyes > 1.3)
})

test('head look turns the face down for positive pitch and is bounded', () => {
  const gltf = rig(), pose = standingPose(gltf)
  const face = (q: Quat) => {
    const local = new Map(pose).set(4, q)
    return qrot(worldTransforms(gltf, local).rot[4]!, qrot(qinvOf(worldTransforms(gltf, pose).rot[4]!), [0, 0, 1]))
  }
  assert.ok(face(headLook(gltf, pose, 0.4, 0))[1] < -0.3, 'looks down')
  assert.ok(face(headLook(gltf, pose, -0.4, 0))[1] > 0.3, 'looks up')
  const far = face(headLook(gltf, pose, 0, 3)), limit = face(headLook(gltf, pose, 0, 1.1))
  assert.ok(Math.abs(far[0] - limit[0]) < 1e-6, 'yaw is clamped')
})
const qinvOf = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]

test('humanoid maps read VRM 0.x too, and a missing arm bone is refused', () => {
  const gltf = rig()
  const v0: Gltf = { nodes: gltf.nodes, extensions: { VRM: { humanoid: { humanBones: Object.entries(gltf.extensions!.VRMC_vrm!.humanoid!.humanBones!).map(([bone, ref]) => ({ bone, node: ref.node })) } } } }
  assert.equal(humanBones(v0).get('leftHand'), 9)
  const broken = rig(); delete broken.extensions!.VRMC_vrm!.humanoid!.humanBones!.rightHand
  assert.throws(() => humanBones(broken), /rightHand/)
})

test('saved-look colors paint the VRoid materials', () => {
  assert.equal(paintChannel('Body_00_SKIN'), 'skin')
  assert.equal(paintChannel('Face_00_SKIN#sabrina-2'), 'skin')
  assert.equal(paintChannel('Hair_00_HAIR'), 'hair')
  assert.equal(paintChannel('Tops_01_CLOTH'), 'outfit')
  assert.equal(paintChannel('Shoes_01_CLOTH'), 'gloves')
  assert.equal(paintChannel('Bottoms_01_CLOTH'), 'gloves')
  assert.equal(paintChannel('EyeIris_00_EYE'), null)
})

function glb(json: object, bin: Buffer) {
  const pad = (b: Buffer, fill: number) => b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - b.length % 4, fill)]) : b
  const text = pad(Buffer.from(JSON.stringify(json)), 0x20), data = pad(bin, 0)
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + data.length, 8)
  const chunk = (n: number, k: number) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(k, 4); return b }
  return Buffer.concat([head, chunk(text.length, 0x4e4f534a), text, chunk(data.length, 0x004e4942), data])
}

test('provisioning makes hair paintable grey, keeps other bytes and realigns the buffer', () => {
  const brown = { width: 4, height: 2, rgba: new Uint8Array(32).map((_, i) => [120, 80, 50, 255][i % 4]!) }
  const png = encodePng(brown)
  assert.deepEqual(decodePng(png).rgba, brown.rgba, 'PNG round trip')
  const grey = neutralize(brown)
  assert.equal(grey.rgba[0], grey.rgba[1]); assert.ok(grey.rgba[0]! > 190, 'average shade is light so a tint reads true')
  const other = Buffer.from([1, 2, 3])
  const source = glb({
    asset: { version: '2.0' }, buffers: [{ byteLength: 3 + 1 + png.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 3 }, { buffer: 0, byteOffset: 4, byteLength: png.length }],
    images: [{ bufferView: 1, mimeType: 'image/png' }], textures: [{ source: 0 }],
    materials: [{ name: 'Hair_00_HAIR', emissiveFactor: [0.7, 0.2, 0], pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    nodes: [],
  }, Buffer.concat([other, Buffer.alloc(1), png]))
  const out = prepareBase(source)
  const json = readGlbJson(new Uint8Array(out)) as unknown as { bufferViews: { byteOffset: number; byteLength: number }[]; materials: { emissiveFactor: number[] }[] }
  assert.deepEqual(json.materials[0]!.emissiveFactor, [0, 0, 0])
  for (const view of json.bufferViews) assert.equal(view.byteOffset % 4, 0)
  const jsonLength = out.readUInt32LE(12), bin = out.subarray(28 + jsonLength)
  assert.deepEqual([...bin.subarray(0, 3)], [1, 2, 3])
  const image = decodePng(bin.subarray(json.bufferViews[1]!.byteOffset, json.bufferViews[1]!.byteOffset + json.bufferViews[1]!.byteLength))
  assert.equal(image.rgba[0], image.rgba[1])
})

test('mirror and sisters stand just ahead of the spawn, facing it', () => {
  const [sx, , sz] = HUB_SPAWN.position
  for (const spot of Object.values(COMPANION_SPOTS)) assert.ok(spot[2] > sz && spot[2] - sz < 4)
  assert.ok(MIRROR.base[2] > sz && Math.abs(MIRROR.base[0] - sx) < 4)
  const yaw = mirrorYaw(), normal = [-Math.sin(yaw), -Math.cos(yaw)]
  const toSpawn = [sx - MIRROR.base[0], sz - MIRROR.base[2]], length = Math.hypot(toSpawn[0]!, toSpawn[1]!)
  assert.ok(normal[0]! * toSpawn[0]! / length + normal[1]! * toSpawn[1]! / length > 0.99, 'glass faces the spawn')
})

test('reflected body stands under the viewer, sized to their eye height, facing their gaze', () => {
  const standing = bodyForViewer({ x: 1, y: 1.65, z: -5 }, { x: 0, y: -0.2, z: 1 }, 1.46)
  assert.deepEqual(standing.position, { x: 1, y: 0, z: -5 })
  assert.ok(Math.abs(standing.scale - 1.65 / 1.46) < 1e-9)
  assert.ok(standing.pitch > 0.19 && standing.pitch < 0.21)
  assert.equal(standing.yaw, 0)
  const seated = bodyForViewer({ x: 0, y: 1.0, z: 0 }, { x: 1, y: 0, z: 0 }, 1.46)
  assert.equal(seated.scale, 0.85)
  assert.ok(seated.position.y === 0 && Math.abs(seated.yaw - Math.PI / 2) < 1e-9)
})

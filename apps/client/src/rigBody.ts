// One skinned body on the shared 17-joint costume rig (companionMesh): its
// skeleton, one mesh per paint channel, and the saved look's colors and
// costume pieces. Used by the sisters and by players (other people in the
// room, and your own reflection in the dressing mirror).
import { Bone, Color3, Matrix, Mesh, Skeleton, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { buildCompanionMesh, companionJoints } from './companionMesh.ts'
import type { Channel } from './companionMesh.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

export type RigKind = 'serendipity' | 'sabrina' | 'player'
/** Eye height of the rig in metres (the eye ovals in companionMesh). */
export const RIG_EYES = 1.704
export const RIG_HEAD = 4

export function rigPalette(kind: RigKind, look: PlayerAppearance): Record<Channel, string> {
  return {
    skin: look.skin, hair: look.hair, outfit: look.outfit, gloves: look.gloves,
    accent: kind === 'sabrina' ? '#e8bf79' : kind === 'serendipity' ? '#49dbc8' : '#d8c49a',
    white: '#f6eee5', dark: '#25222e', lip: kind === 'sabrina' ? '#a72e46' : '#a96567',
    bottom: '#25222e', footwear: look.gloves, headwear: look.outfit,
  }
}

export type RigBody = { root: TransformNode; meshes: Mesh[]; materials: StandardMaterial[]; skeleton: Skeleton; bones: Bone[]; dispose(): void }

export function buildRigBody(scene: Scene, name: string, kind: RigKind, look: PlayerAppearance): RigBody {
  const root = new TransformNode(name, scene)
  const palette = rigPalette(kind, look)
  const skeleton = new Skeleton(name + '-rig', name + '-rig', scene)
  const bones: Bone[] = []
  for (const joint of companionJoints) {
    const parent = joint.parent < 0 ? null : bones[joint.parent]!
    const offset = joint.parent < 0 ? Vector3.Zero() : Vector3.FromArray(companionJoints[joint.parent]!.at)
    const local = Vector3.FromArray(joint.at).subtract(offset)
    bones.push(new Bone(joint.name, skeleton, parent, Matrix.Translation(local.x, local.y, local.z)))
  }
  const meshes: Mesh[] = [], materials: StandardMaterial[] = []
  for (const [channel, geometry] of Object.entries(buildCompanionMesh(kind, look.pieces))) {
    if (!geometry.positions.length) continue
    const material = new StandardMaterial(name + '-' + channel, scene)
    material.diffuseColor = Color3.FromHexString(palette[channel as Channel])
    material.specularColor = new Color3(.08, .08, .08)
    material.backFaceCulling = false
    const mesh = new Mesh(name + '-mesh-' + channel, scene)
    mesh.parent = root
    const data = new VertexData(), normals: number[] = []
    VertexData.ComputeNormals(geometry.positions, geometry.indices, normals)
    data.positions = geometry.positions; data.indices = geometry.indices; data.normals = normals
    data.applyToMesh(mesh)
    mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, geometry.joints, false, 4)
    mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, geometry.weights, false, 4)
    mesh.numBoneInfluencers = 4
    mesh.skeleton = skeleton
    mesh.material = material; mesh.isPickable = false; mesh.checkCollisions = false
    meshes.push(mesh); materials.push(material)
  }
  // Arms eased in from the bind pose.
  bones[5]!.setRotation(new Vector3(0, 0, -.06))
  bones[11]!.setRotation(new Vector3(0, 0, .06))
  return {
    root, meshes, materials, skeleton, bones,
    dispose() {
      for (const mesh of meshes) mesh.dispose()
      skeleton.dispose()
      for (const material of materials) material.dispose()
      root.dispose()
    },
  }
}

/** Head bone rotation for a look: pitch positive looks down, yaw positive turns right (Babylon). Bounded like a neck. */
export function lookHead(body: RigBody, pitch: number, yaw: number) {
  const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))
  body.bones[RIG_HEAD]!.setRotation(new Vector3(clamp(pitch, .6), clamp(yaw, .9), 0))
}

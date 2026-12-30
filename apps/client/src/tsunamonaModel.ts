import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import { Quaternion } from '@babylonjs/core/Maths/math.vector'
import type { Animation } from '@babylonjs/core/Animations/animation'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { BeachHearing } from '../../../packages/sunset/hearing.ts'

type Dance = BeachHearing['now']['dance']
export function tsunamonaFrames(dance: Dance, music: number, reduced: boolean) {
  const beat = ((dance.beats % 4) + 4) % 4
  const pose = Math.min(47, beat * 12)
  const figure = music < 0.08 ? 0 : dance.sure < 0.4 || dance.lively < 0.5 ? 1 : 2
  const phrase = figure === 2 ? (dance.figure % 2) * Math.min(1, Math.max(0, dance.turn)) + (dance.before % 2) * (1 - Math.min(1, Math.max(0, dance.turn))) : 0
  return { pose, figure, phrase, motion: reduced ? 0.38 : 1 }
}

function isSelfContained(bytes: Uint8Array): boolean {
  try {
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const length = d.getUint32(12, true)
    if (d.getUint32(0, true) !== 0x46546c67 || d.getUint32(4, true) !== 2 ||
        d.getUint32(8, true) !== bytes.length || d.getUint32(16, true) !== 0x4e4f534a ||
        length > bytes.length - 20) return false
    const g = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
    // This prototype is untextured and uses only one embedded buffer. Do not let the loader fetch.
    return g.buffers?.length === 1 && !Object.hasOwn(g.buffers[0], 'uri') &&
      !g.images?.length && !g.extensionsUsed?.length && !g.extensionsRequired?.length
  } catch { return false }
}

/** Caller must supply authorized bytes. No URL, fetch, persistence or catalog grant here. */
export async function loadTsunamona(bytes: Uint8Array, parent: TransformNode) {
  if (bytes.byteLength > 1024 * 1024 || bytes.byteLength < 20 || parent.isDisposed() || !isSelfContained(bytes)) return null
  const scene = parent.getScene()
  const set = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: 'tsunamona.glb' })
  const root = set.meshes.find(mesh => !mesh.parent)
  const clip = set.animationGroups[0]
  type Track = { animation: Animation; target: TransformNode }
  const tracks = (clip?.targetedAnimations ?? []).filter(track => track.animation.targetProperty === 'rotationQuaternion') as Track[]
  if (parent.isDisposed() || !root || set.skeletons.length !== 1 || tracks.length !== 11 ||
      tracks.some(({ animation, target }) => !target.rotationQuaternion || (animation.getKeys().at(-1)!.frame - animation.getKeys()[0]!.frame) / animation.framePerSecond < 7.9)) {
    set.dispose()
    return null
  }
  for (const mesh of set.meshes) {
    mesh.isPickable = false
    mesh.checkCollisions = false
  }
  set.addAllToScene()
  clip!.stop()
  root.parent = parent
  const poseA = Quaternion.Identity(), poseB = Quaternion.Identity()
  return {
    step(dance: Dance, music: number, reduced: boolean) {
      const { pose, figure, phrase, motion } = tsunamonaFrames(dance, music, reduced)
      for (const { animation, target } of tracks) {
        const base = animation.getKeys()[0]!.frame
        const at = (offset: number) => base + offset * animation.framePerSecond / 24
        const frame = at(pose + 48 * figure)
        poseA.copyFrom(animation.evaluate(frame))
        if (phrase > 0) {
          poseB.copyFrom(animation.evaluate(at(pose + 144)))
          Quaternion.SlerpToRef(poseA, poseB, phrase, poseA)
        }
        Quaternion.SlerpToRef(animation.evaluate(at(pose)), poseA, motion, target.rotationQuaternion!)
      }
    },
    dispose() { root.parent = null; set.removeAllFromScene(); set.dispose() },
  }
}

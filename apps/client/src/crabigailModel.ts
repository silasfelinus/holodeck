import '@babylonjs/loaders/glTF'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Animation } from '@babylonjs/core/Animations/animation'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { readModelBytes } from './modelFormat'
import type { ModelAccess, ModelSource } from './modelFormat'
import type { BeachHearing } from '../../../packages/sunset/hearing.ts'

export type CrabigailGrant = Readonly<{ access: ModelAccess; item: ModelSource }>
const SHA256 = 'cced371a52525e7d29332d692e11da1c5b6b4fd05669902f66e9508b2124e149'
const BYTES = 4302140
const ID = /^[a-zA-Z0-9_-]{1,128}$/
const CLIPS = ['Crabigail Idle', 'Crabigail Hula', 'Crabigail Phrase Flourish']
type Dance = BeachHearing['now']['dance']

/** No filename discovery or unattended download; caller supplies a current catalog grant. */
export async function readCrabigail(grant: CrabigailGrant, fetcher: typeof fetch) {
  const { access, item } = grant
  if (!access.bearer || item.bytes !== BYTES || !item.name.toLowerCase().endsWith('.glb') ||
      !ID.test(item.library) || !ID.test(item.item)) return null
  try {
    const origin = new URL(access.origin)
    if (origin.origin !== access.origin ||
      !(origin.protocol === 'https:' || (origin.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))) return null
    const bytes = await readModelBytes(access, item, fetcher)
    if (!bytes) return null
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') === SHA256 ? bytes : null
  } catch { return null }
}

function contained(bytes: Uint8Array) {
  try {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const length = v.getUint32(12, true)
    if (v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2 ||
      v.getUint32(8, true) !== BYTES || v.getUint32(16, true) !== 0x4e4f534a || length > bytes.length - 20) return false
    const glb = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
    return glb.buffers?.length === 1 && !Object.hasOwn(glb.buffers[0], 'uri') &&
      glb.images?.length === 1 && !Object.hasOwn(glb.images[0], 'uri') &&
      Number.isSafeInteger(glb.images[0].bufferView) && glb.images[0].mimeType === 'image/jpeg' &&
      !glb.extensionsUsed?.length && !glb.extensionsRequired?.length
  } catch { return false }
}

const unit = (x: number) => Math.max(0, Math.min(1, x))
type Track = { target: TransformNode; property: 'rotationQuaternion' | 'position'; tracks: Animation[] }
export async function loadCrabigail(bytes: Uint8Array, parent: TransformNode) {
  if (bytes.length !== BYTES || parent.isDisposed() || !contained(bytes)) return null
  const set = await LoadAssetContainerAsync(bytes, parent.getScene(), { pluginExtension: '.glb', name: 'crabigail.glb' })
  const roots = set.meshes.filter(mesh => !mesh.parent)
  const groups = CLIPS.map(name => set.animationGroups.find(group => group.name === name))
  const exact = groups.every(group => group?.targetedAnimations.length === 99)
  if (parent.isDisposed() || roots.length !== 1 || set.skeletons.length !== 1 || !exact ||
      set.meshes.reduce((sum, mesh) => sum + mesh.getTotalIndices() / 3, 0) !== 7814) { set.dispose(); return null }
  const bound: Track[] = []
  for (const first of groups[0]!.targetedAnimations) {
    const property = first.animation.targetProperty
    const target = first.target as TransformNode
    if (property !== 'rotationQuaternion' && !(property === 'position' && target.name === 'Shell')) continue
    const tracks = groups.map(group => group!.targetedAnimations.find(track => track.target === target && track.animation.targetProperty === property)?.animation)
    if ((property === 'rotationQuaternion' && !target.rotationQuaternion) || tracks.some(track => {
      const keys = track?.getKeys()
      return !track || !keys?.length || (keys.at(-1)!.frame - keys[0]!.frame) / track.framePerSecond < 7.9
    })) { set.dispose(); return null }
    bound.push({ target, property, tracks: tracks as Animation[] })
  }
  if (bound.length !== 34) { set.dispose(); return null }
  for (const mesh of set.meshes) { mesh.isPickable = false; mesh.checkCollisions = false }
  for (const group of set.animationGroups) group.stop()
  roots[0]!.parent = parent
  set.addAllToScene()
  const q1 = Quaternion.Identity(), q2 = Quaternion.Identity(), v1 = Vector3.Zero(), v2 = Vector3.Zero()
  return {
    step(dance: Dance, music: number, reduced: boolean) {
      const phase = ((dance.beats % 8) + 8) % 8 / 16
      const hula = unit((music - .04) * 2.7) * (.22 + .78 * unit(dance.sure)) * (.5 + .5 * unit(dance.lively)) * (reduced ? .32 : 1)
      const phrase = dance.before !== dance.figure ? Math.sin(Math.PI * unit(dance.turn)) * (reduced ? .34 : 1) : 0
      const sample = (a: Animation) => {
        const keys = a.getKeys()
        return a.evaluate(keys[0]!.frame + phase * (keys.at(-1)!.frame - keys[0]!.frame))
      }
      for (const { target, property, tracks: [idle, beat, flourish] } of bound) {
        if (property === 'rotationQuaternion') {
          Quaternion.SlerpToRef(sample(beat!), sample(flourish!), phrase, q1)
          q2.copyFrom(sample(idle!))
          Quaternion.SlerpToRef(q2, q1, hula, target.rotationQuaternion!)
        } else {
          Vector3.LerpToRef(sample(beat!), sample(flourish!), phrase, v1)
          v2.copyFrom(sample(idle!))
          Vector3.LerpToRef(v2, v1, hula, target.position)
        }
      }
    },
    dispose() { roots[0]!.parent = null; set.removeAllFromScene(); set.dispose() },
  }
}

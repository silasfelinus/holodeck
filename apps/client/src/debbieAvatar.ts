import { Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { AnimationGroup, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { HERO_HEIGHT } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { Motion, V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { DEBBIE_FLOOR_CLIPS, DebbieMotion, debbiePelvisOffset } from '../../../packages/hidden-worlds/debbie-motion.ts'

// Accept only the exact reviewed, self-contained game asset, bundled or local.
// User-selected bytes are read locally; nothing is uploaded or added to room state.
export const DEBBIE_BYTES = 7_220_084
const DEBBIE_SHA256 = '78411ad363e9d8078f3b9f705947834d6e06748891ffc9134965c854b3f111c8'
const DEBBIE_HEIGHT = 1.903
const requiredClips = DEBBIE_FLOOR_CLIPS

export async function debbieBytes(file: Blob): Promise<Uint8Array<ArrayBuffer>> {
  if (file.size !== DEBBIE_BYTES) throw new Error('Use Debbie-Animated.glb from the Debbie rig pack.')
  const bytes = await file.arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const sha = [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('')
  if (sha !== DEBBIE_SHA256) throw new Error('Use the original Debbie-Animated.glb from the Debbie rig pack.')
  return new Uint8Array(bytes)
}

const DEBBIE_BUNDLE = new URL('./assets/debbie-78411ad3.glb', document.baseURI)

async function bundledDebbie(signal: AbortSignal): Promise<Blob> {
  const response = await fetch(DEBBIE_BUNDLE, { credentials: 'omit', signal, redirect: 'error' })
  if (!response.ok || !response.body) throw new Error('The bundled Debbie game asset is unavailable.')
  const reader = response.body.getReader()
  const bytes = new Uint8Array(DEBBIE_BYTES)
  let offset = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (offset + value.length > bytes.length) throw new Error('The bundled asset exceeded its pinned size.')
      bytes.set(value, offset)
      offset += value.length
    }
  } finally {
    if (offset !== bytes.length) await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  if (offset !== DEBBIE_BYTES) throw new Error('The bundled Debbie game asset is incomplete.')
  return new Blob([bytes])
}

/** Match the controller's authoritative time, position and stage scale. */
export class DebbieAvatar {
  private current?: AnimationGroup
  private readonly timing = new DebbieMotion()
  private readonly bones: TransformNode[]
  private from?: Map<TransformNode,{ rotation: Quaternion | null; height: number }>
  private lastPosition?: Vector3
  private speed = 0
  private constructor(private bank: AssetContainer, private anchor: TransformNode) {
    this.bones = [...new Set(bank.animationGroups.flatMap(group =>
      group.targetedAnimations.map(({target}) => target).filter((target): target is TransformNode => target instanceof TransformNode)))]
  }
  static async load(file: File | undefined, scene: Scene, isCurrent: () => boolean, signal: AbortSignal) {
    const bytes = await debbieBytes(file ?? await bundledDebbie(signal))
    if (!isCurrent()) return
    const bank = await LoadAssetContainerAsync(bytes, scene, {
      pluginExtension: '.glb',
      pluginOptions: { gltf: { animationStartMode: 0 } },
    })
    if (!isCurrent()) { bank.dispose(); return }
    if (!bank.skeletons.length || !requiredClips.every(n => bank.animationGroups.some(g => g.name === n))) {
      bank.dispose()
      throw new Error('The Debbie rig could not be loaded.')
    }
    // Discard every room-length translation. Grounded pelvis compression is
    // cosmetic and local to the model; collision, jumps and yaw stay in gameplay.
    for (const group of bank.animationGroups) {
      for (const { target, animation } of group.targetedAnimations) {
        if (animation.targetProperty !== 'position' || !(target instanceof TransformNode)) continue
        const position = target.position.clone()
        const keys = animation.getKeys()
        const first = keys[0]?.value?.y
        const pelvis = /(?:^|:)hips$/i.test(target.name)
        animation.setKeys(keys.map(({ frame, value }) => ({
          frame,
          value: new Vector3(position.x,position.y+(pelvis ? debbiePelvisOffset(group.name,value.y-first) : 0),position.z),
        })))
      }
    }
    bank.addAllToScene()
    const anchor = new TransformNode('Debbie free-play avatar', scene)
    for (const node of bank.rootNodes) node.parent = anchor
    anchor.scaling.setAll(HERO_HEIGHT / DEBBIE_HEIGHT)
    anchor.setEnabled(false)
    return new DebbieAvatar(bank, anchor)
  }
  draw(motion: Motion, position: V3, yaw: number, dt: number) {
    const previous = this.lastPosition
    if (previous && dt > 0) {
      const horizontal = Math.hypot(previous.x-position[0],previous.z-position[2])
      const observed = horizontal < .16 ? horizontal/dt : 0
      this.speed += (Math.min(observed,1.25)-this.speed)*Math.min(1,dt*18)
    }
    const playback = this.timing.step(motion,this.speed,dt)
    if (!playback) { this.hide(); return }
    if (previous) previous.copyFromFloats(...position)
    else this.lastPosition = Vector3.FromArray(position)
    this.anchor.setEnabled(true)
    this.anchor.position.copyFromFloats(...position)
    // The glTF loader already performs the model's handedness conversion.
    this.anchor.rotation.y = yaw
    if (playback.changed) {
      this.from = this.current ? new Map(this.bones.map(node =>
        [node,{rotation:node.rotationQuaternion?.clone() ?? null,height:node.position.y}])) : undefined
      this.current?.stop()
      this.current = this.bank.animationGroups.find(g => g.name === playback.clip)
      this.current?.start(true)
      this.current?.pause()
    }
    const group = this.current!
    group.goToFrame(group.from + (group.to - group.from) * playback.phase)
    if (this.from && playback.blend < 1) {
      for (const [node,previousPose] of this.from) {
        const rotation = node.rotationQuaternion
        if (rotation && previousPose.rotation) Quaternion.SlerpToRef(previousPose.rotation,rotation,playback.blend,rotation)
        node.position.y = previousPose.height + (node.position.y-previousPose.height)*playback.blend
      }
    } else this.from = undefined
    return playback.clip
  }
  hide() {
    this.anchor.setEnabled(false)
    this.current?.stop()
    this.current = undefined
    this.from = undefined
    this.lastPosition = undefined
    this.speed = 0
    this.timing.reset()
  }
  dispose() {
    this.hide()
    this.bank.dispose()
    this.anchor.dispose()
  }
}

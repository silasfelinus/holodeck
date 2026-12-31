import { TransformNode, Vector3 } from '@babylonjs/core'
import type { AnimationGroup, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { CLIPS, HERO_HEIGHT } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { Motion, V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'

// Accept only the exact reviewed, self-contained game asset, bundled or local.
// User-selected bytes are read locally; nothing is uploaded or added to room state.
export const DEBBIE_BYTES = 7_220_084
const DEBBIE_SHA256 = '78411ad363e9d8078f3b9f705947834d6e06748891ffc9134965c854b3f111c8'
const DEBBIE_HEIGHT = 1.903
const requiredClips = ['Idle', 'Run', 'Slide', 'RunningJump', 'Backflip'] as const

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

type Clip = typeof requiredClips[number]
type Playback = { name: Clip; loop?: boolean; still?: number }
const floor: Partial<Record<Motion, Playback>> = {
  idle: { name: 'Idle', loop: true },
  idleStretch: { name: 'Idle', loop: true },
  run: { name: 'Run', loop: true },
  turn: { name: 'Run', loop: true },
  skid: { name: 'Slide' },
  slide: { name: 'Slide' },
  crouch: { name: 'Slide', still: .44 },
  jump: { name: 'RunningJump' },
  doubleJump: { name: 'RunningJump' },
  chainJump: { name: 'RunningJump' },
  tripleJump: { name: 'Backflip' },
  wallBounce: { name: 'RunningJump' },
  flip: { name: 'Backflip' },
  backflip: { name: 'Backflip' },
  fall: { name: 'RunningJump', still: .55 },
  land: { name: 'RunningJump', still: .74 },
}

/** Match the controller's authoritative time, position and stage scale. */
export class DebbieAvatar {
  private current?: AnimationGroup
  private motion?: Motion
  private elapsed = 0
  private constructor(private bank: AssetContainer, private anchor: TransformNode) {}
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
    // Discard baked translations, which include room-length movement in Slide.
    // Controller/physics own every axis. Keep the imported joint rotations.
    for (const group of bank.animationGroups) {
      for (const { target, animation } of group.targetedAnimations) {
        if (animation.targetProperty !== 'position' || !(target instanceof TransformNode)) continue
        const position = target.position.clone()
        animation.setKeys(animation.getKeys().map(({ frame }) => ({ frame, value: position.clone() })))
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
    const playback = floor[motion]
    if (!playback) { this.hide(); return }
    this.anchor.setEnabled(true)
    this.anchor.position.copyFromFloats(...position)
    // The glTF loader already performs the model's handedness conversion.
    this.anchor.rotation.y = yaw
    if (this.motion !== motion) {
      this.current?.stop()
      this.current = this.bank.animationGroups.find(g => g.name === playback.name)
      this.current?.start(true)
      this.current?.pause()
      this.motion = motion
      this.elapsed = 0
    } else this.elapsed += dt
    const group = this.current!
    const progress = playback.still ?? (playback.loop ? (this.elapsed / CLIPS[motion].seconds) % 1
      : Math.min(1, this.elapsed / CLIPS[motion].seconds))
    group.goToFrame(group.from + (group.to - group.from) * progress)
    return playback.name
  }
  hide() {
    this.anchor.setEnabled(false)
    this.current?.stop()
    this.current = this.motion = undefined
  }
  dispose() {
    this.hide()
    this.bank.dispose()
    this.anchor.dispose()
  }
}

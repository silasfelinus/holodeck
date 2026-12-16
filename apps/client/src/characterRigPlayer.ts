import { CharacterAnimator } from '../../../packages/scene-protocol/character.ts'
import type { SceneObject } from '../../../packages/scene-protocol/index.ts'

// Compatible with Babylon AnimationGroup and MorphTarget. The loader supplies
// only the channels of this authorized model instance, never the whole scene.
type Clip = { name: string; start(loop?: boolean): unknown; stop(): unknown }
type Morph = { name: string; influence: number }

function resolve<T extends { name: string }>(channels: readonly T[], names: string[], kind: string) {
  const resolved = new Map<string, T>()
  for (const name of new Set(names)) {
    const matches = channels.filter(channel => channel.name === name)
    if (matches.length !== 1) throw new Error('Missing or ambiguous rig ' + kind + ': ' + name)
    resolved.set(name, matches[0]!)
  }
  return resolved
}

// A per-model controller. No loading, authority, network calls or wall clock.
// The caller owns the model instance, audio clock and scene revision lifetime.
export class CharacterRigPlayer {
  private animator: CharacterAnimator
  private clips: Map<string, Clip>
  private morphs: Map<string, Morph>
  private active?: Clip
  private looping = false
  private disposed = false
  private newMotion = false
  constructor(object: SceneObject, manifest: unknown, clips: readonly Clip[], morphs: readonly Morph[]) {
    this.animator = new CharacterAnimator(object, manifest)
    this.clips = resolve(clips, Object.values(this.animator.rig.clips), 'clip')
    this.morphs = resolve(morphs, Object.values(this.animator.rig.morphs), 'morph')
    // Validate all channels before mutating any. Imported groups must not
    // animate the viseme morphs independently of this audio-clock player.
    for (const clip of this.clips.values()) clip.stop()
    this.tick(0, false)
  }
  accept(motion: unknown): boolean {
    if (this.disposed || !this.animator.accept(motion)) return false
    this.newMotion = true
    return true
  }
  tick(elapsedMs: number, audioPlaying: boolean): void {
    if (this.disposed) return
    const sample = this.animator.sample(elapsedMs, audioPlaying)
    const clip = this.clips.get(sample.clip)!
    const loop = sample.state !== 'gesture'
    if (clip !== this.active || loop !== this.looping || (!loop && this.newMotion)) {
      this.active?.stop()
      clip.start(loop)
      this.active = clip
      this.looping = loop
    }
    this.newMotion = false
    for (const [name, morph] of this.morphs) morph.influence = Number(name === sample.morph)
  }
  interrupt(): void {
    if (this.disposed) return
    this.animator.interrupt()
    this.tick(0, false)
  }
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.animator.interrupt()
    this.active?.stop()
    this.active = undefined
    for (const morph of this.morphs.values()) morph.influence = 0
  }
}

// Shared, bounded rig metadata and motion sampling. No model URLs or AI commands.
import type { SceneObject, AssetRef } from './index.ts'

export const CHARACTER_STATES = ['idle', 'listen', 'think', 'speak', 'walk', 'gesture'] as const
export const VISEMES = ['sil', 'aa', 'ee', 'ih', 'oh', 'ou', 'mbp', 'fv'] as const
export type CharacterState = typeof CHARACTER_STATES[number]
export type Viseme = typeof VISEMES[number]
export type CharacterRig = {
  schemaVersion: 1; characterId: number; asset: AssetRef
  clips: Record<CharacterState, string>; morphs: Record<Viseme, string>
}
export type CharacterMotion = {
  schemaVersion: 1; characterId: number; asset: AssetRef; sequence: number
  state: CharacterState; durationMs: number; cues: { atMs: number; viseme: Viseme }[]
}
const MAX_MOTION_MS = 60_000
const MAX_CUES = 900

function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) {
    throw new Error('Invalid character metadata fields')
  }
  return value as Record<string, unknown>
}
function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error('Invalid character metadata number')
  }
  return value
}
function name(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_. -]{0,79}$/.test(value) || value.trim() !== value) {
    throw new Error('Invalid rig channel name')
  }
  return value
}
function asset(value: unknown): AssetRef {
  const row = exact(value, ['id', 'revision'])
  if (typeof row.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(row.id)) throw new Error('Invalid asset ID')
  return { id: row.id, revision: integer(row.revision, 1) }
}
function record<K extends string>(value: unknown, keys: readonly K[]): Record<K, string> {
  const row = exact(value, keys)
  return Object.fromEntries(keys.map(k => [k, name(row[k])])) as Record<K, string>
}
export function parseCharacterRig(value: unknown): CharacterRig {
  const row = exact(value, ['schemaVersion', 'characterId', 'asset', 'clips', 'morphs'])
  if (row.schemaVersion !== 1) throw new Error('Unsupported character rig version')
  const morphs = record(row.morphs, VISEMES)
  if (new Set(Object.values(morphs)).size !== VISEMES.length) throw new Error('Duplicate rig morph channel')
  return { schemaVersion: 1, characterId: integer(row.characterId, 1), asset: asset(row.asset),
    clips: record(row.clips, CHARACTER_STATES), morphs }
}
export function bindCharacterRig(object: SceneObject, value: unknown): CharacterRig {
  // The room store must already have authorized both the Character and asset.
  // Binding never grants catalog access, resolves names or invents identities.
  const rig = parseCharacterRig(value)
  if (object.kind !== 'character' || object.characterId !== rig.characterId || !object.asset ||
      object.asset.id !== rig.asset.id || object.asset.revision !== rig.asset.revision) {
    throw new Error('Rig does not match authorized scene character and asset revision')
  }
  return rig
}
export function parseCharacterMotion(value: unknown): CharacterMotion {
  const row = exact(value, ['schemaVersion', 'characterId', 'asset', 'sequence', 'state', 'durationMs', 'cues'])
  if (row.schemaVersion !== 1 || !CHARACTER_STATES.includes(row.state as CharacterState)) throw new Error('Invalid character state')
  const state = row.state as CharacterState
  const durationMs = integer(row.durationMs, 1, MAX_MOTION_MS)
  if (!Array.isArray(row.cues) || row.cues.length > MAX_CUES || (state !== 'speak' && row.cues.length !== 0)) {
    throw new Error('Invalid character cue list')
  }
  let previous = -1
  const cues = row.cues.map(value => {
    const cue = exact(value, ['atMs', 'viseme'])
    const atMs = integer(cue.atMs, 0, durationMs - 1)
    if (atMs <= previous || !VISEMES.includes(cue.viseme as Viseme)) throw new Error('Invalid viseme timeline')
    previous = atMs
    return { atMs, viseme: cue.viseme as Viseme }
  })
  return { schemaVersion: 1, characterId: integer(row.characterId, 1), asset: asset(row.asset),
    sequence: integer(row.sequence, 1), state, durationMs, cues }
}

export class CharacterAnimator {
  readonly rig: CharacterRig
  private motion: CharacterMotion | null = null
  private sequence = 0
  constructor(object: SceneObject, manifest: unknown) {
    this.rig = bindCharacterRig(object, manifest)
  }
  accept(value: unknown): boolean {
    const motion = parseCharacterMotion(value)
    if (motion.characterId !== this.rig.characterId || motion.asset.id !== this.rig.asset.id ||
        motion.asset.revision !== this.rig.asset.revision) throw new Error('Motion targets a different rig')
    if (motion.sequence <= this.sequence) return false
    this.sequence = motion.sequence
    this.motion = motion
    return true
  }
  interrupt(): void { this.motion = null }
  // Caller supplies elapsed audio-clock milliseconds (not a server wall clock).
  // No autonomous turn creation: a finite motion expires to neutral idle.
  sample(elapsedMs: number, audioPlaying: boolean): { clip: string; morph: string; state: CharacterState } {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new Error('Invalid animation clock')
    const motion = this.motion
    if (!motion || elapsedMs >= motion.durationMs) return this.neutral()
    let viseme: Viseme = 'sil'
    if (motion.state === 'speak' && audioPlaying) {
      for (const cue of motion.cues) {
        if (cue.atMs > elapsedMs) break
        viseme = cue.viseme
      }
    }
    const state = motion.state === 'speak' && !audioPlaying ? 'listen' : motion.state
    return { state, clip: this.rig.clips[state], morph: this.rig.morphs[viseme] }
  }
  private neutral() { return { state: 'idle' as const, clip: this.rig.clips.idle, morph: this.rig.morphs.sil } }
}

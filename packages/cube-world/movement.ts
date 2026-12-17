// Optional, unranked movement prompts. Never require locomotion or modify
// combat scores, enemy positions, hitboxes, or camera movement.
export type CueKind = 'left' | 'right' | 'lower'
export type Cue = { id: number; kind: CueKind }
export type Offset = { x: number; y: number; z: number }
export const CUE_INTERVAL = 600
export const CUE_DURATION = 150
export function movementCue(tick: number): Cue | null {
  if (!Number.isSafeInteger(tick) || tick < CUE_INTERVAL ||
      tick % CUE_INTERVAL >= CUE_DURATION) return null
  const id = Math.floor(tick / CUE_INTERVAL)
  const kinds: CueKind[] = ['left', 'right', 'lower']
  return { id, kind: kinds[(id - 1) % kinds.length]! }
}
export function movementReached(kind: CueKind, delta: Offset): boolean {
  if (![delta.x, delta.y, delta.z].every(Number.isFinite)) return false
  // Small optional lean or head lowering; reject implausible tracking jumps.
  if (Math.abs(delta.x) > 0.45 || Math.abs(delta.y) > 0.45 || Math.abs(delta.z) > 0.25) return false
  return kind === 'left' ? delta.x <= -0.15 :
    kind === 'right' ? delta.x >= 0.15 : delta.y <= -0.12
}
export const cueText = (kind: CueKind) => kind === 'lower' ? 'OPTIONAL: LOWER HEAD SLIGHTLY' :
  kind === 'left' ? 'OPTIONAL: LEAN LEFT' : 'OPTIONAL: LEAN RIGHT'

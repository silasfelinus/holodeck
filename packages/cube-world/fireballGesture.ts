// Local toy input only. The adapter supplies arena-local metres and monotonic ms.
// Never infer a cast from ordinary hand movement or a held button on equip.
export type CastVector = { x: number; y: number; z: number }
export type CastSample = {
  at: number; tracked: boolean; grip: boolean; trigger: boolean
  position: CastVector; aim: CastVector
}
export type CastIntent = { direction: CastVector; source: 'gesture' | 'button' }
type Arm = { at: number; origin: CastVector }
export type CastInput = {
  at: number; grip: boolean; trigger: boolean; neutral: boolean
  arm: Arm | null; lastCast: number
}
export const CAST_COOLDOWN_MS = 350
export const CAST_WINDOW_MS = 450
const MIN_GESTURE_MS = 70
const MIN_FORWARD_METRES = 0.12
const MAX_STEP_METRES = 0.40
const MAX_GAP_MS = 120
const finite = (v: CastVector) => [v.x, v.y, v.z].every(Number.isFinite)
export function newCastInput(): CastInput {
  return { at: -1, grip: false, trigger: false, neutral: false, arm: null, lastCast: -Infinity }
}
function direction(v: CastVector): CastVector | null {
  if (!finite(v) || Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) > 1) return null
  const length = Math.hypot(v.x, v.y, v.z)
  if (length < 0.1 || v.z / length < 0.25) return null
  return { x: v.x / length, y: v.y / length, z: v.z / length }
}
export function readCastInput(s: CastInput, sample: CastSample): { state: CastInput; cast: CastIntent | null } {
  const { at, grip, trigger, tracked, position, aim } = sample
  if (!Number.isFinite(at) || at < 0 || at <= s.at) {
    return { state: { ...s, neutral: false, arm: null }, cast: null }
  }
  const next: CastInput = { ...s, at, grip, trigger }
  // Tracking loss, a large sample gap or out-of-range coordinates requires
  // releasing both buttons before rearming. No queued casts on reconnect.
  if (!tracked || !finite(position) || Math.max(Math.abs(position.x), Math.abs(position.y), Math.abs(position.z)) > 4 ||
      (s.at >= 0 && at - s.at > MAX_GAP_MS)) {
    return { state: { ...next, neutral: false, arm: null }, cast: null }
  }
  if (!s.neutral) return { state: { ...next, neutral: !grip && !trigger, arm: null }, cast: null }
  const cooldown = at - s.lastCast >= CAST_COOLDOWN_MS
  const d = direction(aim)
  if (trigger && !s.trigger) {
    const cast: CastIntent | null = cooldown && d ? { direction: d, source: 'button' } : null
    return { state: { ...next, arm: null, lastCast: cast ? at : s.lastCast }, cast }
  }
  if (!grip || trigger) return { state: { ...next, arm: null }, cast: null }
  if (!s.grip) return { state: { ...next, arm: cooldown ? { at, origin: { ...position } } : null }, cast: null }
  if (!s.arm) return { state: next, cast: null }
  const elapsed = at - s.arm.at
  const dx = position.x - s.arm.origin.x, dy = position.y - s.arm.origin.y, dz = position.z - s.arm.origin.z
  // Tiny deliberate forward motion in the comfort frame; reject swipes,
  // teleport-like jumps and excessive reach instead of rewarding them.
  if (elapsed > CAST_WINDOW_MS || Math.hypot(dx, dy, dz) > MAX_STEP_METRES) {
    return { state: { ...next, arm: null }, cast: null }
  }
  if (elapsed >= MIN_GESTURE_MS && dz >= MIN_FORWARD_METRES &&
      Math.hypot(dx, dy) <= dz && cooldown && d) {
    return { state: { ...next, arm: null, lastCast: at }, cast: { direction: d, source: 'gesture' } }
  }
  return { state: next, cast: null }
}
// Presentation only; neither mode changes projectile rules, target hits or score.
export function fireballEffects(reduced: boolean) {
  return reduced
    ? { trail: false, burstParticles: 0, handGlow: 0.2, flash: false }
    : { trail: true, burstParticles: 12, handGlow: 0.65, flash: false }
}

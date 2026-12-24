// Fit and walking: this headset's own corrections for how the hand and tablet
// meshes sit on its controllers, and how the thumbstick moves you. Pure and
// unit tested; saved in this browser on every change (owner direction
// 2026-12-20). Nothing here is room, account or shared state.

export type FitAxis = 'pitch' | 'yaw' | 'roll'
export type FitTarget = 'hands' | 'tablet'
/** Degrees, each in (-180, 180]. */
export type FitAngles = { pitch: number; yaw: number; roll: number }
/** Which thumbstick walks. The other one keeps teleport and snap turn; `off` leaves teleport on both. */
export type WalkStick = 'left' | 'right' | 'off'
export type WalkSpeed = 'slow' | 'normal' | 'fast'
/** How big the gloves are drawn, in percent of the modelled size. */
export type HandSize = typeof HAND_SIZES[number]
/** How hands are drawn: the model with its mesh in light, the same model smooth, rounded bones, or the glove (a bare hand has the mesh then). */
export type HandLook = typeof HAND_LOOKS[number]
export type XrFit = { hands: FitAngles; tablet: FitAngles; walk: WalkStick; speed: WalkSpeed; handSize: HandSize; handLook: HandLook }

export const FIT_AXES = ['pitch', 'yaw', 'roll'] as const satisfies readonly FitAxis[]
export const FIT_STEPS = [-15, -5, 5, 15] as const
export type FitStep = typeof FIT_STEPS[number]
/** Glove sizes the tablet cycles through. 120% is the default (owner direction 2026-12-21: slightly larger hands). */
export const HAND_SIZES = [100, 110, 120, 130, 140] as const
/** The mesh is the default (owner direction 2026-12-23: "a visual representation of a mesh"). */
export const HAND_LOOKS = ['mesh', 'smooth', 'bones', 'glove'] as const
/** Metres a second: an easy stroll, a walk, a brisk walk. */
export const WALK_SPEEDS: Readonly<Record<WalkSpeed, number>> = { slow: 1.2, normal: 2, fast: 3.2 }

// A WebXR grip space runs its Z axis along the handle (thumb end first) and
// its X axis through the palm. The glove is modelled with its fingers along
// +Z and its palm facing down, so by default it is turned to lie along a held
// controller: fingers forward, thumb on top, palms facing each other. Written
// for the right hand; the left hand mirrors yaw and roll.
export const DEFAULT_FIT: XrFit = {
  hands: { pitch: 90, yaw: 90, roll: 0 },
  tablet: { pitch: 0, yaw: 0, roll: 0 },
  walk: 'left',
  speed: 'normal',
  handSize: 120,
  handLook: 'mesh',
}

const wrap = (degrees: number) => {
  const turned = ((degrees % 360) + 360) % 360
  return turned > 180 ? turned - 360 : turned
}
function angles(raw: unknown, fallback: FitAngles): FitAngles {
  const row = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const one = (axis: FitAxis) => {
    const value = row[axis]
    return typeof value === 'number' && Number.isFinite(value) ? wrap(Math.round(value)) : fallback[axis]
  }
  return { pitch: one('pitch'), yaw: one('yaw'), roll: one('roll') }
}

/** Anything saved or typed becomes a complete, in-range fit; unknown parts keep their defaults. */
export function parseFit(raw: unknown): XrFit {
  const row = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  return {
    hands: angles(row.hands, DEFAULT_FIT.hands),
    tablet: angles(row.tablet, DEFAULT_FIT.tablet),
    walk: row.walk === 'left' || row.walk === 'right' || row.walk === 'off' ? row.walk : DEFAULT_FIT.walk,
    speed: row.speed === 'slow' || row.speed === 'normal' || row.speed === 'fast' ? row.speed : DEFAULT_FIT.speed,
    // A fit saved before hand sizes existed takes the new default size.
    handSize: (HAND_SIZES as readonly unknown[]).includes(row.handSize) ? row.handSize as HandSize : DEFAULT_FIT.handSize,
    handLook: (HAND_LOOKS as readonly unknown[]).includes(row.handLook) ? row.handLook as HandLook : DEFAULT_FIT.handLook,
  }
}

export function turnFit(fit: XrFit, target: FitTarget, axis: FitAxis, degrees: number): XrFit {
  return { ...fit, [target]: { ...fit[target], [axis]: wrap(fit[target][axis] + degrees) } }
}
export function resetFit(fit: XrFit, target: FitTarget): XrFit {
  return { ...fit, [target]: { ...DEFAULT_FIT[target] } }
}
export function nextWalkStick(walk: WalkStick): WalkStick { return walk === 'left' ? 'right' : walk === 'right' ? 'off' : 'left' }
export function nextHandSize(size: HandSize): HandSize { return HAND_SIZES[(HAND_SIZES.indexOf(size) + 1) % HAND_SIZES.length]! }
export function nextHandLook(look: HandLook): HandLook { return HAND_LOOKS[(HAND_LOOKS.indexOf(look) + 1) % HAND_LOOKS.length]! }
export function nextWalkSpeed(speed: WalkSpeed): WalkSpeed { return speed === 'slow' ? 'normal' : speed === 'normal' ? 'fast' : 'slow' }
/** The one hand that teleports and snap turns, or undefined for both. */
export function teleportHand(walk: WalkStick): 'left' | 'right' | undefined {
  return walk === 'left' ? 'right' : walk === 'right' ? 'left' : undefined
}
export function fitLabel(value: FitAngles) { return value.pitch + ',' + value.yaw + ',' + value.roll }

/**
 * The rotation for a mesh, as a quaternion [x, y, z, w]: roll about Z first,
 * then pitch about X, then yaw about Y (Babylon's yaw-pitch-roll order).
 * `mirror` gives the left hand the mirror image of the right hand's turn.
 */
export function fitQuaternion(value: FitAngles, mirror = false): [number, number, number, number] {
  const rad = Math.PI / 180, side = mirror ? -1 : 1
  const yaw = value.yaw * side * rad / 2, pitch = value.pitch * rad / 2, roll = value.roll * side * rad / 2
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), sr = Math.sin(roll), cr = Math.cos(roll)
  return [
    cy * sp * cr + sy * cp * sr,
    sy * cp * cr - cy * sp * sr,
    cy * cp * sr - sy * sp * cr,
    cy * cp * cr + sy * sp * sr,
  ]
}

type Store = Pick<Storage, 'getItem' | 'setItem'>
const KEY = 'holodeck.xr-fit.v1'
/** This browser's saved fit. A blocked or full store only means the session's choice is not kept. */
export class FitStore {
  private store: Store | undefined
  constructor(store: Store | undefined) { this.store = store }
  load(): XrFit {
    try { return parseFit(JSON.parse(this.store?.getItem(KEY) ?? 'null')) } catch { return parseFit(null) }
  }
  save(fit: XrFit): boolean {
    try { this.store?.setItem(KEY, JSON.stringify(parseFit(fit))); return !!this.store } catch { return false }
  }
}

const DEADZONE = 0.2
/**
 * One frame of thumbstick walking on the floor plane, in Babylon world metres.
 * `axes` is the xr-standard thumbstick (x right, y back); `heading` is the
 * way the head faces, flattened: [x, z]. Pushing forward walks where you
 * look, sideways strafes. A small dead zone ignores a resting stick, and a
 * long frame never moves further than a tenth of a second would.
 */
export function walkStep(axes: { x: number; y: number }, heading: readonly [number, number], metresPerSecond: number, seconds: number): { x: number; z: number } {
  const still = { x: 0, z: 0 }
  if (![axes.x, axes.y, heading[0], heading[1], metresPerSecond, seconds].every(Number.isFinite) || seconds <= 0 || metresPerSecond <= 0) return still
  const push = Math.min(1, Math.hypot(axes.x, axes.y))
  const facing = Math.hypot(heading[0], heading[1])
  if (push < DEADZONE || facing < 1e-4) return still
  const amount = (push - DEADZONE) / (1 - DEADZONE) * metresPerSecond * Math.min(seconds, 0.1)
  const fx = heading[0] / facing, fz = heading[1] / facing
  // Unit stick direction: forward is -y; right of (fx, fz) on the floor is (fz, -fx).
  const forward = -axes.y / Math.hypot(axes.x, axes.y), right = axes.x / Math.hypot(axes.x, axes.y)
  return { x: (fx * forward + fz * right) * amount, z: (fz * forward - fx * right) * amount }
}

/** Take the step if nothing is in the way; otherwise slide along whichever axis is clear. */
export function slideStep(step: { x: number; z: number }, blocked: (x: number, z: number) => boolean): { x: number; z: number } {
  if (!step.x && !step.z) return { x: 0, z: 0 }
  if (!blocked(step.x, step.z)) return step
  const first = Math.abs(step.x) >= Math.abs(step.z) ? { x: step.x, z: 0 } : { x: 0, z: step.z }
  const second = first.x ? { x: 0, z: step.z } : { x: step.x, z: 0 }
  for (const option of [first, second]) if ((option.x || option.z) && !blocked(option.x, option.z)) return option
  return { x: 0, z: 0 }
}

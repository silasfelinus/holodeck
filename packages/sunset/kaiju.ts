import { MONSTERS, canStand, ground } from './plan.ts'
import type { MonsterId, Vec3 } from './plan.ts'

export const KAIJU = ['tsunamona', 'pompadorsal', 'crabigail', 'kickline'] as const satisfies readonly MonsterId[]
export const KAIJU_NAMES: Record<MonsterId, string> = { tsunamona: 'Tsunamona', pompadorsal: 'Pompadorsal', crabigail: 'Crabigail', kickline: 'Kickline' }
// Off the drain path, with an unobstructed view out to sea. The stand is not a teleport.
export const KAIJU_STAND = { x: -2, z: 15.6, radius: 6, width: 3.8, height: 1.9 } as const
export const KAIJU_BOARD: Vec3 = [-4.6, ground(-4.6, 13.5) + 1.65, 13.5]
export const nearKaiju = (at: Vec3) => at.every(Number.isFinite) && canStand(at[0], at[2]) &&
  Math.hypot(at[0] - KAIJU_STAND.x, at[2] - KAIJU_STAND.z) <= KAIJU_STAND.radius &&
  at[1] > -0.5 && at[1] < 3.8

export type KaijuMove = 'left' | 'right' | 'sway' | 'dip'
export type KaijuPose = { id: MonsterId; left: number; right: number; lean: number; bob: number; yaw: number }
type Side = 'left' | 'right'
const clamp = (x: number) => Math.max(-1, Math.min(1, x))
const isRole = (id: string): id is MonsterId => KAIJU.includes(id as MonsterId) && Object.hasOwn(MONSTERS, id)
export function kaijuKey(u: number, v: number, spar = false): MonsterId | 'release' | 'brawl' | 'reset' | null {
  if (!Number.isFinite(u + v) || u < 0.035 || u > 0.965 || v < 0.02 || v > 0.97) return null
  if (v >= 0.66 && v <= 0.9) return spar && u > 0.33 && u < 0.66 ? 'reset' : u < (spar ? 0.33 : 0.48) ? 'brawl' : 'release'
  if (v < 0.3 || v > 0.58) return null
  return KAIJU[Math.min(3, Math.floor(u * 4))] ?? null
}

export class KaijuDance {
  role: MonsterId | null = null
  private base: { at: Vec3; yaw: number } | null = null
  private pulse: { move: KaijuMove; at: number } | null = null
  private smooth: KaijuPose | null = null
  select(id: string, at: Vec3, yaw: number) {
    if (!isRole(id) || !nearKaiju(at) || !Number.isFinite(yaw)) return false
    this.role = id; this.base = { at: [...at], yaw }; this.pulse = this.smooth = null
    return true
  }
  release() { this.role = null; this.base = this.pulse = this.smooth = null }
  move(move: KaijuMove, now: number) { if (this.role && Number.isFinite(now)) this.pulse = { move, at: now } }
  step(at: Vec3, yaw: number, hands: readonly { side: Side; at: Vec3 }[], gentle: boolean, now: number, dt: number): KaijuPose | null {
    if (!this.base || !this.role) return null
    if (!nearKaiju(at) || !Number.isFinite(yaw + now + dt)) { this.release(); return null }
    const { at: start, yaw: face } = this.base, turn = Math.atan2(Math.sin(yaw - face), Math.cos(yaw - face))
    const side = (which: Side) => {
      const h = hands.slice(0, 2).find(h => h.side === which)?.at
      return h?.every(Number.isFinite) ? clamp((h[1] - at[1] + 0.44) / 0.54) : 0
    }
    const p = this.pulse, elapsed = p ? now - p.at : Infinity
    const amp = elapsed >= 0 && elapsed < 0.85 ? Math.sin(Math.PI * (0.1 + elapsed / 0.94)) : 0
    const sideStep = (at[0] - start[0]) * Math.cos(face) - (at[2] - start[2]) * Math.sin(face)
    const demand = { left: clamp(side('left') + (p?.move === 'left' ? amp : 0)), right: clamp(side('right') + (p?.move === 'right' ? amp : 0)),
      lean: clamp(sideStep * 1.8 + (p?.move === 'sway' ? amp && amp * Math.sin(elapsed * 14) : 0)), bob: clamp((at[1] - start[1]) * 3 - (p?.move === 'dip' ? amp : 0)), yaw: clamp(turn / 0.9) }
    const pose = this.smooth ??= { id: this.role, left: 0, right: 0, lean: 0, bob: 0, yaw: 0 }
    const dt_ = Math.max(0, Math.min(0.1, dt)), blend = 1 - Math.exp(-dt_ * (gentle ? 5 : 10))
    for (const key of ['left', 'right', 'lean', 'bob', 'yaw'] as const) pose[key] += (demand[key] * (gentle ? 0.55 : 1) - pose[key]) * blend
    return pose
  }
}


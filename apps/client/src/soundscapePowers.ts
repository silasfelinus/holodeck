// Soundscape locomotion keeps each world's own collision and swim simulation.
import type { Move } from '../../../packages/superfamous/moves.ts'

export const SOUNDSCAPES = ['abyssal', 'faerie', 'neon', 'sunset'] as const
export const soundscapeZone = (zone: string) => (SOUNDSCAPES as readonly string[]).includes(zone)
export function soundscapePace(zone: string, move: Move, gentle: boolean, blocked: boolean) {
  return !blocked && soundscapeZone(zone) && move === 'speed' ? gentle ? 1.2 : 1.7 : 1
}

/** A held jump never fires on entering a world, switching tools, or regaining focus. */
export class SoundscapeJump {
  private zone = ''
  private held = true
  step(zone: string, ready: boolean, held: boolean) {
    if (zone !== this.zone || !ready) {
      this.zone = zone; this.held = true
      return false
    }
    const jump = held && !this.held
    this.held = held
    return jump
  }
}

/** Taking a held grip back from a panel never starts a jet. Release first. */
export class SoundscapeJet {
  private zone = ''
  private armed = false
  reset() { this.zone = ''; this.armed = false }
  step(zone: string, ready: boolean, down: boolean, amount: number) {
    if (!ready || zone !== this.zone) {
      this.zone = zone; this.armed = false
      return 0
    }
    if (!down) this.armed = true
    return this.armed && down && Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 0
  }
}

/** A grip held on a prop/Tablet, or aimed too near horizontal, isn't thrust. */
export function jetNozzle(down: number, blocked: boolean) {
  return blocked || !Number.isFinite(down) ? 0 : Math.min(1, Math.max(0, (-down - 0.35) / 0.55))
}

/** Slow near the ceiling, then hold height; the world still checks overhead geometry. */
export function jetClimb(height: number, gentle: boolean, throttle: number) {
  const limit = gentle ? 1.2 : 2.8
  const climb = gentle ? 1.15 : 2.8
  return Math.min(climb * throttle, Math.max(0, (limit - height) * 2.5))
}

/** Up/down thrust brakes at the local height budget and settles gently at the floor. */
export function flightClimb(height: number, gentle: boolean, demand: number) {
  const cap = gentle ? 1.5 : 3.8, rate = gentle ? 1.25 : 2.6
  if (!Number.isFinite(demand)) return 0
  return Math.max(-Math.max(0, height) * 3, Math.min(Math.max(0, cap - height) * 3, Math.max(-1, Math.min(1, demand)) * rate))
}

export type FlightVector = readonly [number, number, number]
/** Free-hand directions combine without doubling acceleration or opposing hand drift. */
export function flightVector(hands: readonly FlightVector[]): FlightVector | null {
  if (!hands.length) return null
  const sum = [0, 0, 0]
  for (const v of hands.slice(0, 2)) {
    const n = Math.hypot(...v)
    if (Number.isFinite(n) && n > 0.001) for (let i = 0; i < 3; i++) sum[i]! += v[i]! / n
  }
  const strength = Math.hypot(...sum)
  if (strength < 0.1) return null
  const pace = Math.min(1.35, strength)
  return [sum[0]! / strength * pace, sum[1]! / strength * pace, sum[2]! / strength * pace]
}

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

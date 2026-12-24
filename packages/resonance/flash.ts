// The photosensitivity limit (Conductor holodeck t-105, resonance-worlds
// t-002). It sits inside the engine, so no world can go round it.
import { unit } from './spectrum.ts'

/** At most this many full-field flashes in any second, whatever the intensity. */
export const MAX_FLASHES_PER_SECOND = 3
/** Beat level counted as a flash when it rises through it. */
export const FLASH_LEVEL = 0.45
/** The largest brightness swing any full-field effect may make, at full strength. */
export const MAX_BRIGHTNESS_SWING = 0.2

/**
 * Hard photosensitivity limit: a beat that would be the fourth flash inside
 * one second is held below the flash level until the second has passed.
 */
export class FlashGuard {
  private flashes: number[] = []
  private above = false
  private held = false
  limit(beat: number, nowMs: number): number {
    const value = unit(beat)
    while (this.flashes.length && nowMs - this.flashes[0]! >= 1000) this.flashes.shift()
    if (value < FLASH_LEVEL) { this.above = false; this.held = false; return value }
    if (this.above) return this.held ? FLASH_LEVEL * 0.9 : value
    this.above = true
    if (this.flashes.length >= MAX_FLASHES_PER_SECOND) { this.held = true; return FLASH_LEVEL * 0.9 }
    this.flashes.push(nowMs)
    this.held = false
    return value
  }
  reset() { this.flashes = []; this.above = this.held = false }
}

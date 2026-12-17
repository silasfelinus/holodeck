// Local-only listening gain. Never modify authoritative room media state.
export const DEFAULT_ROOM_VOLUME = 0.5
export function roomVolume(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_ROOM_VOLUME
}
export function voiceLevelActive(level: unknown, timestamp: number, now: number): boolean {
  return typeof level === 'number' && Number.isFinite(level) && level >= 0.015 &&
    level <= 1 && Number.isFinite(timestamp) && Number.isFinite(now) &&
    now - timestamp >= 0 && now - timestamp <= 500
}
export class RoomAudioMix {
  private holdUntil = -Infinity
  private nextSample = -Infinity
  private ducked = false
  reset() { this.holdUntil = -Infinity; this.nextSample = -Infinity; this.ducked = false }
  update(volume: number, enabled: boolean, active: boolean, now: number) {
    if (!enabled || !Number.isFinite(now)) this.reset()
    else if (now >= this.nextSample) {
      this.nextSample = now + 100
      if (active) this.holdUntil = now + 650
      this.ducked = now < this.holdUntil
    }
    return { gain: roomVolume(volume) * (this.ducked ? 0.25 : 1), ducked: this.ducked }
  }
}

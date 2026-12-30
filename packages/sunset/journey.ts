import { ISOTOPES, mixLight } from './isotopes.ts'
import type { Light } from './isotopes.ts'

export type SongClock = { key: string; position: number; duration: number; running: boolean }
type Chapter = 'Sunset' | 'Bloom' | 'Afterglow'
const usable = (song: SongClock | null): song is SongClock => !!song && !!song.key && Number.isFinite(song.position) && Number.isFinite(song.duration) && song.duration > 0 && song.position >= 0 && song.position < song.duration
const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
const colors = [ISOTOPES.strontium, ISOTOPES.radium, ISOTOPES.cobalt] as const

/** Opt-in, local visuals only. No access to a player or camera. */
export class LastSong {
  private key = ''
  private progress = 0
  private shown = 0
  private opacity = 0
  private paused = false
  get active() { return !!this.key }
  get chapter(): Chapter { return this.progress < 0.34 ? 'Sunset' : this.progress < 0.72 ? 'Bloom' : 'Afterglow' }
  get status() { return this.paused ? this.chapter + ' · Paused' : this.chapter }
  select(song: SongClock | null) {
    if (this.active) { this.stop(); return }
    if (!usable(song) || !song.running) return
    this.key = song.key; this.shown = this.progress = song.position / song.duration; this.paused = false
  }
  stop(immediate = false) { this.key = ''; this.paused = false; if (immediate) this.opacity = 0 }
  step(song: SongClock | null, dt: number) {
    if (this.active) {
      if (!usable(song) || song.key !== this.key) this.stop()
      else { this.paused = !song.running; this.progress = song.position / song.duration }
    }
    // Seek or repeat may jump the clock; the painted colors still ease across.
    const travel = this.progress - this.shown, limit = Math.max(0, Math.min(0.1, dt)) * 0.65
    this.shown += Math.sign(travel) * Math.min(Math.abs(travel), limit)
    const target = this.active ? 1 : 0
    const amount = Math.max(0, Math.min(0.1, dt)) / 1.35
    this.opacity += Math.sign(target - this.opacity) * Math.min(Math.abs(target - this.opacity), amount)
  }
  light(base: Light, reduced: boolean): Light {
    const p = this.shown
    if (this.opacity <= 0) return base
    const tint = p < 0.55 ? mixLight(colors[0], colors[1], smooth((p - 0.12) / 0.43)) : mixLight(colors[1], colors[2], smooth((p - 0.55) / 0.36))
    const strength = this.opacity * smooth((1 - p) / 0.14) * (reduced ? 0.16 : 0.60)
    return mixLight(base, tint, strength)
  }
}

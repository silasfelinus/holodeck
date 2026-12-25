// What the music worlds hear and see while their speed is tested (Conductor
// resonance-worlds t-025): a song made of plain sums, the same on every device and
// every day, and a pair of hands that never tire. Nobody hears the song: it goes to
// the engine's ears and not to a speaker. Pure.
import type { BodySample, V3 } from './motion.ts'

export const SONG_BPM = 124
const BEAT = 60 / SONG_BPM
/** Four beats that rise, while a step settles, and then eight bars of everything at once, which go round. */
export const SONG = { rise: 4 * BEAT, seconds: 36 * BEAT } as const
/** A minor, F, C, G: with the tune over them nearly every note a world has a colour for. */
const CHORDS = [[57, 60, 64, 71], [53, 57, 60, 67], [48, 55, 64, 71], [55, 59, 62, 66]] as const
const TUNE = [76, 79, 83, 81, 78, 74, 76, 71, 84, 81, 77, 79, 74, 78, 83, 86] as const
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

export function speedSong(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(SONG.seconds * rate)), TAU = Math.PI * 2
  /** One sound: `wave` gets the seconds since it began. */
  const play = (at: number, long: number, wave: (t: number) => number) => { const from = Math.round(at * rate), n = Math.min(out.length - from, Math.round(long * rate)); for (let i = 0; i < n; i++) out[from + i]! += wave(i / rate) }
  let seed = 12345
  const noise = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1 }
  for (let beat = 0; beat < 36; beat++) {
    const at = beat * BEAT, full = beat >= 4, chord = CHORDS[(Math.floor(beat / 4) + 3) % 4]!, loud = full ? 1 : 0.25 + 0.15 * beat
    for (const note of chord) { const f = hz(note) * TAU; play(at, BEAT, t => 0.045 * loud * (Math.sin(f * t) + 0.4 * Math.sin(2 * f * t) + 0.2 * Math.sin(3 * f * t)) * Math.min(1, t * 60, (BEAT - t) * 60)) }
    for (let k = 0; k < 2; k++) { const f = hz(TUNE[(beat * 2 + k) % TUNE.length]!) * TAU; play(at + k * BEAT / 2, BEAT / 2, t => 0.09 * loud * (Math.sin(f * t) + 0.3 * Math.sin(2 * f * t)) * Math.exp(-t * 6) * Math.min(1, t * 300)) }
    for (let k = 0; k < (full ? 4 : 2); k++) play(at + k * BEAT / (full ? 4 : 2), 0.05, t => 0.10 * loud * noise() * Math.exp(-t * 70))
    if (!full) continue
    play(at, 0.32, t => 0.62 * Math.sin(TAU * (48 * t + 3.4 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 9))
    if (beat % 2) play(at, 0.18, t => 0.24 * noise() * Math.exp(-t * 22))
    const low = hz(chord[0] - 24) * TAU; play(at + BEAT / 2, BEAT / 2, t => 0.26 * Math.sin(low * t) * Math.min(1, t * 90, (BEAT / 2 - t) * 60))
  }
  return out
}

/** Somebody who has the time of their life, `seconds` in: one hand draws circles, the other sweeps, and every four seconds both come together and fly apart. */
export function speedBody(seconds: number, eyes: V3, yaw: number, floor: number | null): BodySample {
  const s = Math.sin(yaw), c = Math.cos(yaw), put = (right: number, up: number, ahead: number): V3 => [eyes[0] + right * c + ahead * s, eyes[1] + up, eyes[2] - right * s + ahead * c], way: V3 = [s, 0, c]
  const t = seconds % 4, a = seconds * Math.PI * 2 * 1.1
  if (t > 2.6) {
    // In for eight tenths, out in two.
    const wide = t < 3.4 ? 0.8 - 0.72 * (t - 2.6) / 0.8 : Math.min(1.2, 0.08 + 5.6 * (t - 3.4))
    return { eyes, yaw, floor, left: { at: put(-wide / 2, -0.3, 0.45), way }, right: { at: put(wide / 2, -0.3, 0.45), way } }
  }
  return { eyes, yaw, floor, left: { at: put(-0.45 + 0.35 * Math.sin(a * 0.8), -0.15 + 0.2 * Math.sin(a * 0.4), 0.45), way }, right: { at: put(0.35 + 0.24 * Math.cos(a), -0.1 + 0.24 * Math.sin(a), 0.5), way } }
}

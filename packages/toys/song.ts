// What an item knows of the music (Conductor resonance-worlds/t-031): a few numbers out of
// the Resonance Engine, with the visitor's own settings already in them, so that a sparkler
// in the city and one in the sea answer the same song in the same way. With nothing
// playing they rest, and every item has something of its own to do. Pure numbers.
import { PITCH_HUES, hsv } from '../resonance/color.ts'
import type { Rgb } from '../resonance/color.ts'
import { inTune } from '../resonance/skyShow.ts'

export type PartySong = {
  /** 0 with no music, 1 while there is some. */
  on: number
  /** 0 to 1 each, eased. */
  low: number; mid: number; high: number
  /** How big the music is just now. */
  big: number
  /** Turns once in a beat; with no tempo known, about twice in three seconds. It only ever goes on. */
  beats: number
  /** Beats in a minute, while they are known. */
  bpm: number | null
  /** What the harmony is made of, C first. */
  harmony: ArrayLike<number> | null
  /** How strongly each of the twelve notes sounds, C first; each starts up three times a second at most. */
  notes: ArrayLike<number>
  /** On the one frame in which the song drops, or moves on to another part. */
  moment: boolean
  /** Reduced flashing, and reduced effects. */
  soft: boolean; still: boolean
}
export const NO_NOTES = new Float32Array(12)
export const quiet = (): PartySong => ({ on: 0, low: 0, mid: 0, high: 0, big: 0, beats: 0, bpm: null, harmony: null, notes: NO_NOTES, moment: false, soft: false, still: false })
/** With no tempo to go by, in beats a second. */
export const IDLE = 0.7
/** A note of the chart in its own colour: C is red, as in the worlds. */
export const toneOf = (note: number): Rgb => hsv(PITCH_HUES[((Math.round(note) % 12) + 12) % 12]!, 0.78, 1)
/** Hertz, for a note of the twelve this many octaves over middle C. */
export const pitchOf = (note: number, octave = 0) => 261.626 * 2 ** (note / 12 + octave)
/** The next note that fits what is playing. */
export const fits = (song: PartySong, turn: number) => inTune(song.on > 0.2 ? song.harmony : null, turn)
/** The seven bands of a rainbow, red first: how loud the notes of each one are. */
export function bandsOf(notes: ArrayLike<number>, into: Float32Array): Float32Array {
  into.fill(0)
  for (let note = 0; note < 12; note++) { const band = Math.floor(note * 7 / 12); into[band] = Math.max(into[band]!, notes[note]!) }
  return into
}
/** The note that stands for a band when it is struck. */
export const noteOfBand = (band: number) => [0, 2, 4, 5, 7, 9, 11][band]!

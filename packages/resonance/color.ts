// The colour of music (Conductor resonance-worlds t-002). One table gives each
// of the twelve notes a hue; a world's palette bends that circle towards its
// own colours without ever reordering it, so the notes keep their relationships.
import { PITCHES, strongest } from './pitch.ts'
import { ease, unit } from './spectrum.ts'

/** Hue in degrees of each note, C first: the rainbow in semitone steps. Another chart replaces it here and nowhere else. */
export const PITCH_HUES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const

export type Palette = {
  /** The hue this world leans to, in degrees. */
  center: number
  /** 0 leaves the rainbow as it is; up to 0.9 gathers every note's hue round the centre. */
  pull: number
  /** 0..1 each. */
  saturation: number
  value: number
}
export const RAINBOW: Palette = { center: 0, pull: 0, saturation: 0.7, value: 1 }

export type Rgb = [number, number, number]
const turn = (degrees: number) => ((degrees % 360) + 360) % 360

/** A hue as a world shows it. Monotone round the circle for any pull below 1, so no two notes swap places. */
export function worldHue(hue: number, palette: Palette): number {
  const pull = Math.max(0, Math.min(0.9, Number.isFinite(palette.pull) ? palette.pull : 0))
  return turn(hue - pull * (180 / Math.PI) * Math.sin((hue - palette.center) * Math.PI / 180))
}
export function hsv(hue: number, saturation: number, value: number): Rgb {
  const h = turn(hue) / 60, c = value * saturation, x = c * (1 - Math.abs(h % 2 - 1)), m = value - c
  const [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x]
  return [r! + m, g! + m, b! + m]
}
/** One note's colour; `octave` (0 low to 1 high) makes higher notes lighter. */
export function noteColor(pitch: number, palette: Palette = RAINBOW, octave = 0.5): Rgb {
  const height = unit(octave)
  return hsv(worldHue(PITCH_HUES[((Math.round(pitch) % PITCHES) + PITCHES) % PITCHES]!, palette), unit(palette.saturation) * (1.15 - 0.3 * height), unit(palette.value) * (0.85 + 0.15 * height))
}
/** The colours of a chord, strongest first, with each one's share; notes under a third of the strongest are left out. */
export function chordColors(chroma: ArrayLike<number>, palette: Palette = RAINBOW, count = 3): { pitch: number; share: number; color: Rgb }[] {
  const best = strongest(chroma)
  if (best === null) return []
  const list = Array.from({ length: PITCHES }, (_, pitch) => ({ pitch, share: Math.max(0, chroma[pitch]!) }))
    .filter(n => n.share >= chroma[best]! / 3).sort((a, b) => b.share - a.share || a.pitch - b.pitch).slice(0, count)
  const sum = list.reduce((total, n) => total + n.share, 0)
  return list.map(n => ({ pitch: n.pitch, share: n.share / sum, color: noteColor(n.pitch, palette) }))
}

/** A hue that travels the short way round, slowly enough never to flash. */
export class HueEase {
  /** Degrees. */
  hue = 0
  /** 0 with no note to follow, 1 when sure of one. */
  amount = 0
  update(target: number | null, sure: number, deltaMs: number, ms = 900) {
    if (target !== null) {
      // With no colour showing yet there is nothing to travel from.
      if (this.amount < 0.02) this.hue = turn(target)
      const way = ((target - this.hue) % 360 + 540) % 360 - 180
      this.hue = turn(this.hue + way * (1 - Math.exp(-Math.max(0, deltaMs) / ms)))
    }
    this.amount = ease(this.amount, target === null ? 0 : unit(sure), deltaMs, 700)
  }
}

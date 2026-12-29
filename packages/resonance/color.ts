// The colour of music (Conductor resonance-worlds t-002). One table gives each
// of the twelve notes a hue; a world's palette bends that circle towards its
// own colours without ever reordering it, so the notes keep their relationships.
import { PITCHES, strongest } from './pitch.ts'
import { ease, unit } from './spectrum.ts'

/** Hue in degrees of each note, C first: the rainbow in semitone steps. Another chart replaces it here and nowhere else. */
export const PITCH_HUES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const

export type Palette = {
  /** The hue this world leans to, in degrees; its own light when no note sounds. */
  center: number
  /** 0 leaves the rainbow as it is; up to 0.9 gathers every note's hue round the centre. */
  pull: number
  /** 0..1 each. */
  saturation: number
  value: number
  /** How much deeper the hues far from the centre are, 0..1: accents glow in the shade of the world's own colour. */
  shade?: number
}
export const RAINBOW: Palette = { center: 210, pull: 0, saturation: 0.7, value: 1 }
/**
 * One palette for each world. The notes stay in the chart's order all the way
 * round, so a fifth is as far from its root in the sea as in the woods; what
 * changes is where most of the colours gather. Tuned so that no two
 * neighbouring notes look alike (test/resonance-color.test.ts).
 */
export const WORLD_PALETTES = {
  /** Plain: every note its own hue in the chart. The rooms and their skies. */
  rainbow: RAINBOW,
  /** Mostly teals, blues and violets; coral, gold and rose for the rest. */
  abyssal: { center: 205, pull: 0.5, saturation: 0.84, value: 1, shade: 0.1 },
  /** Honey, leaf and moss, with petals of rose and a dusk blue. */
  faerie: { center: 55, pull: 0.32, saturation: 0.72, value: 1, shade: 0.34 },
  /** Hot pinks and violets against acid green and ice. */
  neon: { center: 302, pull: 0.5, saturation: 0.92, value: 1 },
  /** Footlights: amber, crimson and velvet, with a cool spotlight. */
  theatre: { center: 33, pull: 0.5, saturation: 0.8, value: 1, shade: 0.22 },
  /** Tangerine and hot pink, with turquoise, and the green that is on no fruit. */
  sunset: { center: 336, pull: 0.28, saturation: 0.86, value: 1 },
} as const satisfies Record<string, Palette>
export type PaletteId = keyof typeof WORLD_PALETTES
export const WORLD_PALETTE_LABELS: Record<PaletteId, string> = {
  rainbow: 'Rainbow', abyssal: 'Deep water', faerie: 'Enchanted wood', neon: 'Neon', theatre: 'Footlights', sunset: 'Fallout',
}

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
const pitchClass = (pitch: number) => ((Math.round(pitch) % PITCHES) + PITCHES) % PITCHES
/** A hue of the chart in a world's own light. */
function worldColor(hue: number, palette: Palette, saturation = 1, value = 1): Rgb {
  const shown = worldHue(hue, palette)
  const away = (1 - Math.cos((shown - palette.center) * Math.PI / 180)) / 2
  return hsv(shown, unit(unit(palette.saturation) * saturation), unit(unit(palette.value) * value * (1 - unit(palette.shade ?? 0) * away)))
}
/** One note's colour. `octave` (0 low to 1 high) makes low notes deep and high ones bright. */
export function noteColor(pitch: number, palette: Palette = RAINBOW, octave = 0.5): Rgb {
  const height = unit(octave)
  return worldColor(PITCH_HUES[pitchClass(pitch)]!, palette, 1.2 - 0.4 * height, 0.72 + 0.28 * Math.min(1, height * 1.4))
}
/** How big a note's mark is beside a middle one: low notes are broad, high ones fine. */
export const noteSize = (octave: number) => 2 ** (1 - 2 * unit(octave))
/** What a world shows with no note sounding. `aside` steps to a neighbouring colour of it, in degrees of the chart. */
export const restColor = (palette: Palette = RAINBOW, aside = 0): Rgb => worldColor(palette.center + aside, palette)

/**
 * A note's shape, for anybody who cannot tell its colour. `turn` is its place
 * on a clock, C at the top and a semitone an hour; `points` with `round` is a
 * figure of its own: two to seven round lobes from C to F, the same number of
 * sharp points from F sharp to B.
 */
export function noteShape(pitch: number): { turn: number; points: number; round: boolean } {
  const p = pitchClass(pitch)
  return { turn: p * 30, points: 2 + p % 6, round: p < 6 }
}

// Colours are blended in OKLab, where halfway looks halfway.
const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const encoded = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
/** Lightness (0..1), green to red, and blue to yellow. */
export function toLab([red, green, blue]: Readonly<Rgb>): Rgb {
  const r = linear(red), g = linear(green), b = linear(blue)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
/** Back again; a colour no screen can show is paled until one can. */
function fromLab([light, a, b]: Readonly<Rgb>): Rgb {
  for (let keep = 1; ; keep -= 0.05) {
    const l = (light + 0.3963377774 * a * keep + 0.2158037573 * b * keep) ** 3
    const m = (light - 0.1055613458 * a * keep - 0.0638541728 * b * keep) ** 3
    const s = (light - 0.0894841775 * a * keep - 1.291485548 * b * keep) ** 3
    const rgb: Rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    if (keep <= 0 || rgb.every(v => v >= -0.001 && v <= 1.001)) return [encoded(unit(rgb[0])), encoded(unit(rgb[1])), encoded(unit(rgb[2]))]
  }
}
/** How different two colours look; about 0.02 is the least anybody sees side by side. */
export function colorGap(a: Readonly<Rgb>, b: Readonly<Rgb>): number {
  const x = toLab(a), y = toLab(b)
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}
/** Light from 0 to 1, as the flash limits measure it. */
export const luminance = ([r, g, b]: Readonly<Rgb>) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
/**
 * Several colours as one, leaning to those with the larger shares. Colours far
 * apart on the circle would end up grey, so the mix keeps most of their
 * strength, and only a true clash goes pale.
 */
export function mixColors(list: readonly { color: Readonly<Rgb>; share: number }[]): Rgb | null {
  let sum = 0, light = 0, a = 0, b = 0, strong = 0
  for (const { color, share } of list) {
    const weight = Math.max(0, share) ** 2
    if (!(weight > 0)) continue
    const lab = toLab(color)
    sum += weight; light += weight * lab[0]; a += weight * lab[1]; b += weight * lab[2]; strong += weight * Math.hypot(lab[1], lab[2])
  }
  if (!sum) return null
  const left = Math.hypot(a, b)
  const lift = left > 1e-6 ? Math.min(strong, left * 3) / left : 1
  return fromLab([light / sum, a * lift / sum, b * lift / sum])
}
/** Degrees; 0 for a grey. */
export function hueOf([r, g, b]: Readonly<Rgb>): number {
  const most = Math.max(r, g, b), span = most - Math.min(r, g, b)
  if (span < 1e-6) return 0
  return turn(60 * (most === r ? (g - b) / span : most === g ? 2 + (b - r) / span : 4 + (r - g) / span))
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

/** The fastest any colour that fills the view may travel round the circle, in degrees a second. */
export const HUE_SPEED = 150
/** One step from a hue towards another, the short way round. Wherever the target jumps to, the colour only glides. */
export function glideHue(from: number, to: number, deltaMs: number, ms: number): number {
  const delta = Math.max(0, deltaMs), way = ((to - from) % 360 + 540) % 360 - 180, most = HUE_SPEED * delta / 1000
  return turn(from + Math.max(-most, Math.min(most, way * (1 - Math.exp(-delta / ms)))))
}

/** The hue of a note as it leads, and how much of it to show. */
export class HueEase {
  /** Degrees. */
  hue = 0
  /** 0 with no note to follow, 1 when sure of one. */
  amount = 0
  update(target: number | null, sure: number, deltaMs: number, ms = 900) {
    if (target !== null) {
      // With no colour showing yet there is nothing to travel from.
      if (this.amount < 0.02) this.hue = turn(target)
      this.hue = glideHue(this.hue, target, deltaMs, ms)
    }
    this.amount = ease(this.amount, target === null ? 0 : unit(sure), deltaMs, 700)
  }
}

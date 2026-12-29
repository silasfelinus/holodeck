// How somebody's theatre screens hang (Conductor resonance-worlds t-020), and what a world says
// of the places for them: data alone, so that profiles.ts can hold it. screens.ts works it out.
import type { GalleryEnvironment } from '../gallery-core/screens.ts'

export type Vec3 = [number, number, number]
export const SCREEN_SHAPES = ['one', 'three', 'round'] as const
export type ScreenShape = typeof SCREEN_SHAPES[number]
export const SCREEN_SHAPE_LABELS: Readonly<Record<ScreenShape, string>> = { one: 'One', three: 'Three', round: 'All round' }
/** What follows a music video when it ends. */
export const SCREEN_AFTERS = ['next', 'shuffle', 'stop'] as const
export type ScreenAfter = typeof SCREEN_AFTERS[number]
export const SCREEN_AFTER_LABELS: Readonly<Record<ScreenAfter, string>> = { next: 'the next one', shuffle: 'a surprise', stop: 'nothing' }

/** How somebody's screens hang. It goes with their profile, and no preset changes it. */
export type ScreenSettings = {
  screenShape: ScreenShape
  /** 0 to 1: from the smallest to the largest that the spot has room for. */
  screenSize: number
  /** One of the world's spots by its id, or `here:` and a place of their own (hereSpot). Empty: the world's first. */
  screenSpot: string
  /** How far the lights of the place go down while something plays, 0 to 1. */
  screenDark: number
  screenAfter: ScreenAfter
}
export const DEFAULT_SCREENS: Readonly<ScreenSettings> = { screenShape: 'one', screenSize: 0.6, screenSpot: '', screenDark: 0.6, screenAfter: 'next' }

/** A place for the big screen. */
export type ScreenSpot = {
  id: string; label: string
  /** The middle of the picture, and the eyes it is hung for: it faces them squarely. */
  at: Vec3; eyes: Vec3
  /** How wide it is at its largest. */
  widest: number
  shapes: readonly ScreenShape[]
  /** For screens all round: the middle of the ring, at the height of the pictures, and how far off they hang. */
  ring?: { middle: Vec3; radius: number }
}
/** What a world says of its screens. */
export type WorldScreens = { spots: readonly ScreenSpot[]; /** Whose frames they have (gallery-core's frames.ts). */ frame: GalleryEnvironment; /** Fixed projection location for flat prints and playback. */ fixedSpot?: string }

/** The names of the two amounts. */
export const SCREEN_LABELS = { screenSize: 'Size', screenDark: 'Lights down' } as const

export const HERE = /^here:([a-z][a-z0-9-]{1,31}):(-?\d{1,3}(?:\.\d)?),(-?\d{1,3}(?:\.\d)?),(-?\d{1,3}(?:\.\d)?),(-?\d(?:\.\d{1,2})?)$/
const SPOT = /^[a-z][a-z0-9-]{0,31}$/
export const isScreenSpot = (value: unknown): value is string => typeof value === 'string' && (value === '' || SPOT.test(value) || HERE.test(value))

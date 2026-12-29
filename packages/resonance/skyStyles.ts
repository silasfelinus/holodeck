// How each world shows its sky (Conductor resonance-worlds t-030). The acts are the same
// everywhere (skyShow.ts); what they look like, where they hang and what they draw is a
// world's own. A world that wants something else changes its row here and nothing more.
import { FIGURES } from './skyFigures.ts'
import type { Figure } from './skyFigures.ts'
import type { V3 } from './motion.ts'
import type { SkyAct } from './skyShow.ts'

/** What the veils are made of: light through water, northern lights, a graph of bars, pleated cloth, fallout. */
export const VEILS = ['water', 'aurora', 'bars', 'drape', 'rain'] as const
/** What a spark is: a soft pearl, a petal of light, a pixel, a star, a heart with a hoop round it. */
export const SPARK_LOOKS = ['pearl', 'petal', 'pixel', 'star', 'atom'] as const
export type SkyStyle = {
  id: string
  /** The middle of it over the world's own floor, how far out it hangs, and between which heights. */
  middle: V3; radius: number; low: number; high: number
  /** Which way the veils hang, in radians from north, and how far round they go. */
  facing: number; round: number
  veil: typeof VEILS[number]; spark: typeof SPARK_LOOKS[number]
  /** Metres across half a bloom, how sparks go once it comes apart (up is above 0), and how far comets fall. */
  bloom: number; rises: number; comets: number
  /** What is left of each colour after a metre of this air or water, as a loss. */
  haze: V3
  /** How strong all of it is. */
  strength: number
  /** What blooms draw, one after another. */
  figures: readonly Figure[]
  words: Readonly<Record<SkyAct, string>>
}
export const SKY_STYLES = {
  abyssal: {
    id: 'abyssal', middle: [0, 0, 4], radius: 44, low: 9, high: 31, facing: 0, round: 4.4, veil: 'water', spark: 'pearl', bloom: 6.4, rises: 0.9, comets: -0.4, haze: [0.012, 0.005, 0.003], strength: 1.5,
    figures: [FIGURES.jellyfish, FIGURES.starfish, FIGURES.seahorse, FIGURES.ray],
    words: { veils: 'Curtains of light hang down from the waves', rings: 'Rings run out under the surface', blooms: 'Pearls burst into jellyfish, starfish, seahorses and rays overhead', stars: 'Lights glimmer high in the water', line: 'The tune swims by as a ribbon of light', comets: 'Something quick and bright darts past' },
  },
  faerie: {
    id: 'faerie', middle: [0, 0, 0], radius: 44, low: 17, high: 50, facing: 0, round: 5.6, veil: 'aurora', spark: 'petal', bloom: 6.8, rises: 0.35, comets: 1, haze: [0.003, 0.002, 0.004], strength: 1.35,
    figures: [FIGURES.butterfly, FIGURES.flower, FIGURES.dandelion, FIGURES.toadstool],
    words: { veils: 'Northern lights over the treetops', rings: 'The night ripples like a pond', blooms: 'Seeds of light open into flowers and butterflies', stars: 'Stars come out, each for one note', line: 'The tune is written across the stars', comets: 'A star falls' },
  },
  neon: {
    id: 'neon', middle: [0, 0, 0], radius: 46, low: 12, high: 36, facing: 0, round: 3.6, veil: 'bars', spark: 'pixel', bloom: 7.4, rises: -1.6, comets: 0, haze: [0.002, 0.003, 0.002], strength: 1,
    figures: [FIGURES.cat, FIGURES.paw, FIGURES.heart, FIGURES.bolt],
    words: { veils: 'A graph of the song stands over the skyline', rings: 'Rings of light run over the roofs', blooms: 'Pixel fireworks draw cats, paws, hearts and lightning', stars: 'Drones blink over the city', line: 'The tune runs along the sky like a signal', comets: 'A light bike cuts across' },
  },
  theatre: {
    id: 'theatre', middle: [0, 0, 0], radius: 48, low: 14, high: 38, facing: 0, round: 5.6, veil: 'drape', spark: 'star', bloom: 7.4, rises: -0.8, comets: 0.8, haze: [0.002, 0.004, 0.004], strength: 0.9,
    figures: [FIGURES.star, FIGURES.moon, FIGURES.mask, FIGURES.note],
    words: { veils: 'Velvet light hangs in pleats from the sky', rings: 'Spotlights open in rings', blooms: 'Gold fireworks draw stars, moons, masks and notes', stars: 'Paper stars turn on their strings', line: 'The tune unrolls like a streamer', comets: 'A paper comet on its wire' },
  },
  sunset: {
    id: 'sunset', middle: [0, 0, 14], radius: 62, low: 30, high: 62, facing: 0, round: 3.8, veil: 'rain', spark: 'atom', bloom: 8.6, rises: -0.9, comets: 0.9, haze: [0.001, 0.003, 0.003], strength: 0.7,
    figures: [FIGURES.atom, FIGURES.crab, FIGURES.palm, FIGURES.squid],
    words: { veils: 'Fallout comes down in shining curtains over the sea', rings: 'The test range rings like a bell', blooms: 'Rockets burst into atoms, crabs, palms and squid', stars: 'Hot flakes hang in the air, each for one note', line: 'The tune trails by like a banner behind a plane', comets: 'Something from the range comes down' },
  },
} as const satisfies Record<string, SkyStyle>

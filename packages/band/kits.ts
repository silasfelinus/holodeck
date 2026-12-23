// Drum kits and step patterns (owner direction 2026-12-21: "Drum kit should
// equally have programmable kit sounds"). Every kit is a set of synthesis
// settings for the client's Web Audio drum voices, so no sample file is
// shipped, fetched or committed. Each voice can be retuned per song.

export const DRUM_VOICES = ['kick', 'snare', 'hat', 'open-hat', 'clap', 'low-tom', 'high-tom', 'crash', 'mid-tom', 'ride'] as const
export type DrumVoice = typeof DRUM_VOICES[number]
export const DRUM_LABELS: Record<DrumVoice, string> = {
  kick: 'Kick', snare: 'Snare', hat: 'Hi-hat', 'open-hat': 'Open hat', clap: 'Clap', 'low-tom': 'Low tom', 'high-tom': 'High tom', crash: 'Crash', 'mid-tom': 'Mid tom', ride: 'Ride',
}
/** Added on 2026-12-23 with the real kit's third tom and ride: songs saved before then have no rows for them. New voices go last, because loops keep a voice by its place in the list. */
export const LATER_VOICES: readonly DrumVoice[] = ['mid-tom', 'ride']

/** Synthesis settings for one drum voice. */
export type VoiceSound = {
  /** Base pitch in hertz (body of a kick or tom, ring of a snare). */
  pitch: number
  /** Seconds to fade to silence. */
  decay: number
  /** 0 = all tone, 1 = all noise. */
  noise: number
  /** Brightness of the noise, 0 dark to 1 bright. */
  tone: number
  level: number
}
/** A song's own adjustments over its kit: pitch and decay multiply, level replaces. */
export type VoiceTweak = { tune: number; decay: number; level: number }

const kit = (sounds: Record<DrumVoice, VoiceSound>) => sounds
export const KITS = {
  studio: {
    label: 'Studio', sounds: kit({
      kick: { pitch: 58, decay: 0.42, noise: 0.05, tone: 0.2, level: 1 },
      snare: { pitch: 190, decay: 0.2, noise: 0.7, tone: 0.6, level: 0.8 },
      hat: { pitch: 8000, decay: 0.05, noise: 1, tone: 0.9, level: 0.35 },
      'open-hat': { pitch: 8000, decay: 0.3, noise: 1, tone: 0.85, level: 0.3 },
      clap: { pitch: 1200, decay: 0.18, noise: 1, tone: 0.55, level: 0.6 },
      'low-tom': { pitch: 100, decay: 0.35, noise: 0.15, tone: 0.3, level: 0.75 },
      'high-tom': { pitch: 160, decay: 0.28, noise: 0.15, tone: 0.3, level: 0.7 },
      crash: { pitch: 6000, decay: 1.3, noise: 1, tone: 0.75, level: 0.35 },
      'mid-tom': { pitch: 128, decay: 0.31, noise: 0.15, tone: 0.3, level: 0.72 },
      ride: { pitch: 5200, decay: 0.9, noise: 1, tone: 0.6, level: 0.3 },
    }),
  },
  '808': {
    label: 'Boom box', sounds: kit({
      kick: { pitch: 46, decay: 0.9, noise: 0, tone: 0.1, level: 1 },
      snare: { pitch: 230, decay: 0.16, noise: 0.55, tone: 0.5, level: 0.7 },
      hat: { pitch: 9500, decay: 0.035, noise: 1, tone: 1, level: 0.3 },
      'open-hat': { pitch: 9500, decay: 0.22, noise: 1, tone: 0.95, level: 0.26 },
      clap: { pitch: 1100, decay: 0.24, noise: 1, tone: 0.6, level: 0.65 },
      'low-tom': { pitch: 82, decay: 0.5, noise: 0, tone: 0.2, level: 0.7 },
      'high-tom': { pitch: 130, decay: 0.4, noise: 0, tone: 0.2, level: 0.65 },
      crash: { pitch: 7000, decay: 1, noise: 1, tone: 0.8, level: 0.28 },
      'mid-tom': { pitch: 104, decay: 0.45, noise: 0, tone: 0.2, level: 0.68 },
      ride: { pitch: 6400, decay: 0.7, noise: 1, tone: 0.65, level: 0.24 },
    }),
  },
  electro: {
    label: 'Electro', sounds: kit({
      kick: { pitch: 64, decay: 0.25, noise: 0.1, tone: 0.5, level: 1 },
      snare: { pitch: 260, decay: 0.12, noise: 0.85, tone: 0.85, level: 0.75 },
      hat: { pitch: 11000, decay: 0.025, noise: 1, tone: 1, level: 0.32 },
      'open-hat': { pitch: 11000, decay: 0.16, noise: 1, tone: 1, level: 0.28 },
      clap: { pitch: 1500, decay: 0.14, noise: 1, tone: 0.8, level: 0.6 },
      'low-tom': { pitch: 120, decay: 0.2, noise: 0.05, tone: 0.6, level: 0.7 },
      'high-tom': { pitch: 200, decay: 0.16, noise: 0.05, tone: 0.6, level: 0.65 },
      crash: { pitch: 8000, decay: 0.7, noise: 1, tone: 1, level: 0.3 },
      'mid-tom': { pitch: 155, decay: 0.18, noise: 0.05, tone: 0.6, level: 0.68 },
      ride: { pitch: 7600, decay: 0.5, noise: 1, tone: 0.8, level: 0.26 },
    }),
  },
  lofi: {
    label: 'Lo-fi', sounds: kit({
      kick: { pitch: 54, decay: 0.32, noise: 0.15, tone: 0.05, level: 0.95 },
      snare: { pitch: 170, decay: 0.24, noise: 0.6, tone: 0.3, level: 0.7 },
      hat: { pitch: 5500, decay: 0.06, noise: 1, tone: 0.45, level: 0.3 },
      'open-hat': { pitch: 5500, decay: 0.28, noise: 1, tone: 0.4, level: 0.25 },
      clap: { pitch: 900, decay: 0.2, noise: 1, tone: 0.3, level: 0.55 },
      'low-tom': { pitch: 92, decay: 0.3, noise: 0.2, tone: 0.1, level: 0.65 },
      'high-tom': { pitch: 140, decay: 0.25, noise: 0.2, tone: 0.1, level: 0.6 },
      crash: { pitch: 4500, decay: 1.1, noise: 1, tone: 0.4, level: 0.28 },
      'mid-tom': { pitch: 114, decay: 0.27, noise: 0.2, tone: 0.1, level: 0.62 },
      ride: { pitch: 4000, decay: 0.8, noise: 1, tone: 0.35, level: 0.24 },
    }),
  },
  hand: {
    label: 'Hand drums', sounds: kit({
      kick: { pitch: 75, decay: 0.3, noise: 0.1, tone: 0.3, level: 0.9 },
      snare: { pitch: 320, decay: 0.1, noise: 0.35, tone: 0.5, level: 0.7 },
      hat: { pitch: 6500, decay: 0.04, noise: 0.95, tone: 0.6, level: 0.3 },
      'open-hat': { pitch: 4200, decay: 0.12, noise: 0.9, tone: 0.5, level: 0.3 },
      clap: { pitch: 1300, decay: 0.1, noise: 1, tone: 0.5, level: 0.55 },
      'low-tom': { pitch: 150, decay: 0.22, noise: 0.1, tone: 0.4, level: 0.75 },
      'high-tom': { pitch: 240, decay: 0.16, noise: 0.1, tone: 0.4, level: 0.7 },
      crash: { pitch: 3200, decay: 0.5, noise: 0.95, tone: 0.5, level: 0.3 },
      'mid-tom': { pitch: 190, decay: 0.19, noise: 0.1, tone: 0.4, level: 0.72 },
      ride: { pitch: 3600, decay: 0.4, noise: 1, tone: 0.45, level: 0.26 },
    }),
  },
} as const
export type KitId = keyof typeof KITS
export const KIT_IDS = Object.keys(KITS) as KitId[]

export const NEUTRAL_TWEAK: VoiceTweak = { tune: 1, decay: 1, level: 1 }
export const TWEAK_LIMITS = { tune: [0.5, 2], decay: [0.25, 3], level: [0, 1.5] } as const

/** The sound a voice makes in this kit with a song's tweak applied. */
export function voiceSound(kitId: KitId, voice: DrumVoice, tweak: VoiceTweak = NEUTRAL_TWEAK): VoiceSound {
  const base = (KITS[kitId] ?? KITS.studio).sounds[voice]
  return { ...base, pitch: base.pitch * tweak.tune, decay: base.decay * tweak.decay, level: base.level * tweak.level }
}

/** x = full hit, o = soft hit, . = rest; one character a sixteenth, sixteen to a 4/4 bar. */
const grid = (rows: Partial<Record<DrumVoice, string>>) => rows
export const DRUM_PATTERNS = {
  rock: { label: 'Rock', rows: grid({ kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }) },
  'four-floor': { label: 'Four on the floor', rows: grid({ kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.', 'open-hat': '..............x.' }) },
  boom: { label: 'Boom bap', rows: grid({ kick: 'x......x.x......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xo' }) },
  bossa: { label: 'Bossa', rows: grid({ kick: 'x..x..x.x..x..x.', 'high-tom': '..x..x....x..x..', hat: 'xoxoxoxoxoxoxoxo' }) },
  'half-time': { label: 'Half time', rows: grid({ kick: 'x.........x.....', snare: '........x.......', hat: 'x...x...x...x...' }) },
  disco: { label: 'Disco', rows: grid({ kick: 'x...x...x...x...', snare: '....x.......x...', 'open-hat': '..x...x...x...x.', hat: 'x...x...x...x...' }) },
  shuffle: { label: 'Shuffle', rows: grid({ kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x..ox..ox..ox..o' }) },
  island: { label: 'Island', rows: grid({ kick: 'x.......x.......', snare: '........x.......', 'low-tom': '......x.......x.', hat: '..x...x...x...x.' }) },
} as const
export type DrumPatternId = keyof typeof DRUM_PATTERNS
export const DRUM_PATTERN_IDS = Object.keys(DRUM_PATTERNS) as DrumPatternId[]

/** Step velocities 0..1 for every voice over `steps` steps, the 16-step preset repeated or cut to fit. */
export function patternSteps(id: DrumPatternId, steps: number): Record<DrumVoice, number[]> {
  const rows = (DRUM_PATTERNS[id] ?? DRUM_PATTERNS.rock).rows as Partial<Record<DrumVoice, string>>
  const out = {} as Record<DrumVoice, number[]>
  for (const voice of DRUM_VOICES) {
    const row = rows[voice] ?? ''
    out[voice] = Array.from({ length: steps }, (_, i) => {
      const ch = row[i % 16] ?? '.'
      return ch === 'x' ? 1 : ch === 'o' ? 0.55 : 0
    })
  }
  return out
}

/** One press on a grid cell: off to full, full to soft, soft to off. */
export const cycleCell = (velocity: number) => velocity >= 0.9 ? 0.55 : velocity > 0 ? 0 : 1

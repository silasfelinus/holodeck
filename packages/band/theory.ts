// Keys, chords and preset progressions for the band's programmable parts
// (owner direction 2026-12-21: a ukulele "set for key and preset
// progressions"). Pure MIDI arithmetic; the client turns notes into sound.

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const
export type KeyMode = 'major' | 'minor'
export type MusicKey = { root: number; mode: KeyMode }

export const SCALES: Record<KeyMode, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12
export const noteName = (midi: number) => NOTE_NAMES[pitchClass(midi)] + String(Math.floor(midi / 12) - 1)
export const keyName = (key: MusicKey) => NOTE_NAMES[pitchClass(key.root)] + (key.mode === 'minor' ? ' minor' : ' major')

/** Scale degree (1 to 7, wrapping) to a MIDI note in octave `octave` (C4 = 60). */
export function degreeNote(key: MusicKey, degree: number, octave = 4): number {
  const scale = SCALES[key.mode]
  const index = degree - 1
  const wrap = Math.floor(index / 7)
  return 12 * (octave + 1) + pitchClass(key.root) + scale[((index % 7) + 7) % 7]! + 12 * wrap
}

export type ChordQuality = 'major' | 'minor' | 'diminished' | 'augmented'
export type Chord = { degree: number; root: number; notes: number[]; quality: ChordQuality; name: string }

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

/** The diatonic triad on a scale degree, stacked in thirds inside the key; `seventh` adds the seventh. */
export function degreeChord(key: MusicKey, degree: number, octave = 4, seventh = false): Chord {
  const notes = [degreeNote(key, degree, octave), degreeNote(key, degree + 2, octave), degreeNote(key, degree + 4, octave)]
  if (seventh) notes.push(degreeNote(key, degree + 6, octave))
  const third = notes[1]! - notes[0]!, fifth = notes[2]! - notes[0]!
  const quality: ChordQuality = third === 4 ? (fifth === 8 ? 'augmented' : 'major') : (fifth === 6 ? 'diminished' : 'minor')
  const suffix = quality === 'minor' ? 'm' : quality === 'diminished' ? 'dim' : quality === 'augmented' ? '+' : ''
  const seventhSuffix = seventh ? (notes[3]! - notes[0]! === 11 ? 'maj7' : '7') : ''
  return { degree, root: notes[0]!, notes, quality, name: NOTE_NAMES[pitchClass(notes[0]!)] + suffix + seventhSuffix }
}

/** Roman numeral for a degree in this key: upper case for major chords. */
export function romanNumeral(key: MusicKey, degree: number): string {
  const chord = degreeChord(key, degree)
  const roman = ROMAN[(degree - 1) % 7]!
  if (chord.quality === 'minor') return roman.toLowerCase()
  if (chord.quality === 'diminished') return roman.toLowerCase() + '°'
  return roman
}

/** One chord a bar. Original arrangements of common patterns; no song is copied. */
export const PROGRESSIONS = [
  { id: 'pop', label: 'Pop', degrees: [1, 5, 6, 4] },
  { id: 'doo-wop', label: 'Doo-wop', degrees: [1, 6, 4, 5] },
  { id: 'heartfelt', label: 'Heartfelt', degrees: [6, 4, 1, 5] },
  { id: 'rock', label: 'Rock', degrees: [1, 4, 5, 4] },
  { id: 'jazz', label: 'Jazz turn', degrees: [2, 5, 1, 1] },
  { id: 'blues', label: '12-bar blues', degrees: [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5] },
  { id: 'canon', label: 'Canon', degrees: [1, 5, 6, 3, 4, 1, 4, 5] },
  { id: 'island', label: 'Island', degrees: [1, 4, 1, 5] },
  { id: 'epic', label: 'Epic', degrees: [1, 6, 7, 1] },
] as const
export type ProgressionId = typeof PROGRESSIONS[number]['id']
export const PROGRESSION_IDS = PROGRESSIONS.map(p => p.id) as readonly ProgressionId[]

export function progression(id: ProgressionId) {
  return PROGRESSIONS.find(p => p.id === id) ?? PROGRESSIONS[0]
}

/** The chord for bar `bar` (0-based, wrapping) of a progression. */
export function chordAtBar(key: MusicKey, id: ProgressionId, bar: number, octave = 4): Chord {
  const degrees = progression(id).degrees
  const degree = degrees[((bar % degrees.length) + degrees.length) % degrees.length]!
  // The blues plays every chord as a dominant seventh; the jazz turn uses the key's own sevenths.
  if (id === 'blues') {
    const triad = degreeChord(key, degree, octave)
    return { ...triad, notes: [...triad.notes, triad.root + 10], name: triad.name + '7' }
  }
  return degreeChord(key, degree, octave, id === 'jazz' && degree !== 1)
}

/** Five notes of the key's pentatonic scale from `low` upward: the sax lanes. */
export function pentatonic(key: MusicKey, low: number): number[] {
  const steps = key.mode === 'major' ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10]
  const base = low + ((pitchClass(key.root) - pitchClass(low)) + 12) % 12
  return steps.map(step => base + step)
}

/**
 * Ukulele fingering (strings G4 C4 E4 A4, re-entrant tuning): the frets
 * that sound a chord with root and third present, fewest and closest frets
 * first. Searches the first five frets, so every key has an open-position shape.
 */
export const UKE_STRINGS = [67, 60, 64, 69] as const
export function ukeShape(chord: Pick<Chord, 'notes'>): { frets: number[]; notes: number[] } {
  const classes = new Set(chord.notes.map(pitchClass))
  const root = pitchClass(chord.notes[0]!), third = pitchClass(chord.notes[1]!)
  let best: { frets: number[]; cost: number } | null = null
  const frets = [0, 0, 0, 0]
  const search = (string: number) => {
    if (string === 4) {
      const sounding = frets.map((fret, i) => pitchClass(UKE_STRINGS[i]! + fret))
      if (!sounding.includes(root) || !sounding.includes(third)) return
      const covered = new Set(sounding).size
      const fretted = frets.filter(f => f > 0)
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0
      if (span > 4) return
      const cost = frets.reduce((a, b) => a + b, 0) + span * 2 + (classes.size - Math.min(covered, classes.size)) * 3
      if (!best || cost < best.cost) best = { frets: [...frets], cost }
      return
    }
    for (let fret = 0; fret <= 5; fret++) {
      if (!classes.has(pitchClass(UKE_STRINGS[string]! + fret))) continue
      frets[string] = fret
      search(string + 1)
    }
  }
  search(0)
  const found = best as { frets: number[]; cost: number } | null
  const shape = found ? found.frets : [0, 0, 0, 0]
  return { frets: shape, notes: shape.map((fret, i) => UKE_STRINGS[i]! + fret) }
}

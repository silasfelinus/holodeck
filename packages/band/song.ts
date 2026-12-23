// A band song: tempo, key, progression and the instruments on stage, each
// played live or set to auto (owner direction 2026-12-21: "save load songs,
// add remove instrument"). Plain JSON, strictly parsed on load, small enough
// to keep per account. No audio is ever part of a song: loops store the notes
// that were played, not recordings.
import { clampBpm, clampSwing } from './clock.ts'
import type { Transport } from './clock.ts'
import { DRUM_PATTERN_IDS, DRUM_VOICES, KIT_IDS, LATER_VOICES, NEUTRAL_TWEAK, TWEAK_LIMITS, patternSteps } from './kits.ts'
import type { DrumPatternId, DrumVoice, KitId, VoiceTweak } from './kits.ts'
import { PROGRESSION_IDS } from './theory.ts'
import type { MusicKey, ProgressionId } from './theory.ts'

export const SONG_VERSION = 1
export const MAX_INSTRUMENTS = 10
export const MAX_SONG_NAME = 40
export const MAX_LOOP_LAYERS = 4
export const MAX_LOOP_EVENTS = 512

export const INSTRUMENT_KINDS = ['drums', 'keys', 'synth', 'mic', 'looper', 'uke', 'sax', 'accordion'] as const
export type InstrumentKind = typeof INSTRUMENT_KINDS[number]
export const INSTRUMENT_LABELS: Record<InstrumentKind, string> = {
  drums: 'Drums', keys: 'Keyboard', synth: 'Synth', mic: 'Microphone', looper: 'Looper', uke: 'Ukulele', sax: 'Saxophone', accordion: 'Accordion',
}
/** Instruments that can play on their own; the mic is a live voice, and the looper plays back what it recorded. */
export const AUTO_KINDS: ReadonlySet<InstrumentKind> = new Set(['drums', 'keys', 'synth', 'uke', 'sax', 'accordion'])
/** Lead instruments with a play-along trainer (owner direction 2026-12-21: sax hero, then "accordion hero"). */
export const TRAINER_KINDS = ['sax', 'accordion'] as const
export type TrainerKind = typeof TRAINER_KINDS[number]
export type PlayMode = 'live' | 'auto'

export const KEYS_SOUNDS = ['piano', 'electric', 'organ'] as const
export const KEYS_STYLES = ['stabs', 'pads', 'arpeggio', 'skank'] as const
export const SYNTH_STYLES = ['bass', 'arp-up', 'arp-down', 'pulse', 'pad'] as const
export const SYNTH_WAVES = ['sawtooth', 'square', 'triangle', 'sine'] as const
export const UKE_STRUMS = ['down', 'island', 'calypso', 'pick', 'chunk'] as const
export const SAX_STYLES = ['melody', 'long', 'riff'] as const
export const ACCORDION_STYLES = ['oompah', 'melody', 'chords'] as const
export const MIC_EFFECTS = ['clean', 'robot', 'deep', 'chipmunk', 'echo', 'radio'] as const

export type SynthPatch = {
  wave: typeof SYNTH_WAVES[number]
  /** Filter cutoff in hertz. */
  cutoff: number
  /** Filter resonance (Q). */
  resonance: number
  attack: number
  decay: number
  sustain: number
  release: number
  /** Second oscillator detune in cents; 0 is one oscillator. */
  detune: number
}
export const PATCH_LIMITS: Record<Exclude<keyof SynthPatch, 'wave'>, readonly [number, number]> = {
  cutoff: [120, 9000], resonance: [0.1, 18], attack: [0, 2], decay: [0.02, 2], sustain: [0, 1], release: [0.02, 3], detune: [0, 40],
}
export const SYNTH_PRESETS = {
  bass: { label: 'Fat bass', patch: { wave: 'sawtooth', cutoff: 700, resonance: 6, attack: 0.005, decay: 0.25, sustain: 0.4, release: 0.12, detune: 8 } },
  lead: { label: 'Bright lead', patch: { wave: 'square', cutoff: 3200, resonance: 3, attack: 0.01, decay: 0.3, sustain: 0.6, release: 0.2, detune: 12 } },
  pad: { label: 'Soft pad', patch: { wave: 'sawtooth', cutoff: 1400, resonance: 1, attack: 0.6, decay: 0.8, sustain: 0.7, release: 1.4, detune: 18 } },
  pluck: { label: 'Pluck', patch: { wave: 'triangle', cutoff: 2600, resonance: 4, attack: 0.002, decay: 0.18, sustain: 0, release: 0.15, detune: 0 } },
  glass: { label: 'Glass', patch: { wave: 'sine', cutoff: 6000, resonance: 0.5, attack: 0.02, decay: 0.6, sustain: 0.3, release: 0.9, detune: 5 } },
} as const satisfies Record<string, { label: string; patch: SynthPatch }>
export type SynthPresetId = keyof typeof SYNTH_PRESETS

export type LoopEvent = {
  /** Step inside the loop, 0-based. */
  step: number
  /** The instrument that was played, by id. */
  part: string
  /** MIDI note, or a drum voice index for drums. */
  note: number
  velocity: number
  /** Length in steps. */
  length: number
}
export type LoopLayer = { id: string; muted: boolean; events: LoopEvent[] }

type Base = { id: string; mode: PlayMode; volume: number; muted: boolean }
export type DrumsPart = Base & { kind: 'drums'; kit: KitId; pattern: DrumPatternId; steps: Record<DrumVoice, number[]>; tweaks: Record<DrumVoice, VoiceTweak> }
export type KeysPart = Base & { kind: 'keys'; sound: typeof KEYS_SOUNDS[number]; style: typeof KEYS_STYLES[number]; octave: number }
export type SynthPart = Base & { kind: 'synth'; preset: SynthPresetId | 'custom'; patch: SynthPatch; style: typeof SYNTH_STYLES[number]; octave: number }
export type MicPart = Base & { kind: 'mic'; effect: typeof MIC_EFFECTS[number] }
export type LooperPart = Base & { kind: 'looper'; bars: 1 | 2 | 4; layers: LoopLayer[] }
export type UkePart = Base & { kind: 'uke'; strum: typeof UKE_STRUMS[number] }
export type SaxPart = Base & { kind: 'sax'; style: typeof SAX_STYLES[number] }
export type AccordionPart = Base & { kind: 'accordion'; style: typeof ACCORDION_STYLES[number] }
export type Instrument = DrumsPart | KeysPart | SynthPart | MicPart | LooperPart | UkePart | SaxPart | AccordionPart

export type Song = {
  version: 1
  name: string
  transport: Transport
  key: MusicKey
  progression: ProgressionId
  instruments: Instrument[]
}

const drumTweaks = () => Object.fromEntries(DRUM_VOICES.map(v => [v, { ...NEUTRAL_TWEAK }])) as Record<DrumVoice, VoiceTweak>

/** A new instrument of a kind, with sensible starting settings; ids are unique within the song. */
export function newInstrument(kind: InstrumentKind, existing: readonly Instrument[], transport: Transport): Instrument {
  let n = 1
  while (existing.some(i => i.id === kind + '-' + n)) n++
  const base = { id: kind + '-' + n, mode: (AUTO_KINDS.has(kind) ? 'auto' : 'live') as PlayMode, volume: 0.8, muted: false }
  switch (kind) {
    case 'drums': return { ...base, kind, kit: 'studio', pattern: 'rock', steps: patternSteps('rock', transport.beatsPerBar * 4), tweaks: drumTweaks() }
    case 'keys': return { ...base, kind, sound: 'piano', style: 'stabs', octave: 4 }
    case 'synth': return { ...base, kind, preset: 'bass', patch: { ...SYNTH_PRESETS.bass.patch }, style: 'bass', octave: 2 }
    case 'mic': return { ...base, kind, effect: 'clean' }
    case 'looper': return { ...base, kind, bars: 2, layers: [] }
    case 'uke': return { ...base, kind, strum: 'island' }
    case 'sax': return { ...base, kind, mode: 'live', style: 'melody' }
    case 'accordion': return { ...base, kind, mode: 'live', style: 'oompah' }
  }
}

export function defaultSong(): Song {
  const transport: Transport = { bpm: 100, beatsPerBar: 4, swing: 0 }
  const instruments: Instrument[] = []
  for (const kind of INSTRUMENT_KINDS) instruments.push(newInstrument(kind, instruments, transport))
  return { version: SONG_VERSION, name: 'New song', transport, key: { root: 0, mode: 'major' }, progression: 'pop', instruments }
}

export function addInstrument(song: Song, kind: InstrumentKind): Song {
  if (song.instruments.length >= MAX_INSTRUMENTS) return song
  return { ...song, instruments: [...song.instruments, newInstrument(kind, song.instruments, song.transport)] }
}
export function removeInstrument(song: Song, id: string): Song {
  return { ...song, instruments: song.instruments.filter(i => i.id !== id) }
}
export function updateInstrument<T extends Instrument>(song: Song, id: string, change: (part: T) => T): Song {
  return { ...song, instruments: song.instruments.map(i => i.id === id ? change(i as T) : i) }
}

/** Drum rows follow the bar length when the meter changes: cut, or repeat the first beats. */
export function fitDrumSteps(steps: Record<DrumVoice, number[]>, length: number): Record<DrumVoice, number[]> {
  const out = {} as Record<DrumVoice, number[]>
  for (const voice of DRUM_VOICES) {
    const row = steps[voice] ?? []
    out[voice] = Array.from({ length }, (_, i) => row.length ? row[i % row.length] ?? 0 : 0)
  }
  return out
}
export function setMeter(song: Song, beatsPerBar: 3 | 4): Song {
  const transport = { ...song.transport, beatsPerBar }
  return {
    ...song, transport,
    instruments: song.instruments.map(i => i.kind === 'drums' ? { ...i, steps: fitDrumSteps(i.steps, beatsPerBar * 4) } : i),
  }
}

// ---- Strict parsing, for songs loaded from storage ----

class SongError extends Error {}
function record(value: unknown, keys: readonly string[], what: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SongError(what)
  const row = value as Record<string, unknown>
  if (Object.keys(row).some(k => !keys.includes(k)) || keys.some(k => !Object.hasOwn(row, k))) throw new SongError(what)
  return row
}
function num(value: unknown, min: number, max: number, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new SongError(what)
  return value
}
function oneOf<T extends string>(value: unknown, options: readonly T[], what: string): T {
  if (typeof value !== 'string' || !options.includes(value as T)) throw new SongError(what)
  return value as T
}
function bool(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') throw new SongError(what)
  return value
}
/** A drum table saved before a voice existed gets that voice silent and untouched, so older songs still open. */
function withLaterVoices(table: unknown, empty: () => unknown): unknown {
  if (!table || typeof table !== 'object' || Array.isArray(table)) return table
  return { ...Object.fromEntries(LATER_VOICES.map(voice => [voice, empty()])), ...table }
}
const ID = /^(drums|keys|synth|mic|looper|uke|sax|accordion)-\d{1,2}$/

function parseInstrument(value: unknown, stepsInBar: number): Instrument {
  const kind = oneOf((value as { kind?: unknown } | null)?.kind, INSTRUMENT_KINDS, 'instrument kind')
  const common = ['id', 'kind', 'mode', 'volume', 'muted']
  const extra: Record<InstrumentKind, string[]> = {
    drums: ['kit', 'pattern', 'steps', 'tweaks'], keys: ['sound', 'style', 'octave'], synth: ['preset', 'patch', 'style', 'octave'],
    mic: ['effect'], looper: ['bars', 'layers'], uke: ['strum'], sax: ['style'], accordion: ['style'],
  }
  const row = record(value, [...common, ...extra[kind]], 'instrument fields')
  if (typeof row.id !== 'string' || !ID.test(row.id) || !row.id.startsWith(kind + '-')) throw new SongError('instrument id')
  const base = { id: row.id, mode: oneOf(row.mode, ['live', 'auto'] as const, 'mode'), volume: num(row.volume, 0, 1, 'volume'), muted: bool(row.muted, 'muted') }
  if (base.mode === 'auto' && !AUTO_KINDS.has(kind)) throw new SongError('auto mode')
  switch (kind) {
    case 'drums': {
      const stepsRow = record(withLaterVoices(row.steps, () => Array.from({ length: stepsInBar }, () => 0)), DRUM_VOICES, 'drum steps')
      const tweaksRow = record(withLaterVoices(row.tweaks, () => ({ ...NEUTRAL_TWEAK })), DRUM_VOICES, 'drum tweaks')
      const steps = {} as Record<DrumVoice, number[]>, tweaks = {} as Record<DrumVoice, VoiceTweak>
      for (const voice of DRUM_VOICES) {
        const cells = stepsRow[voice]
        if (!Array.isArray(cells) || cells.length !== stepsInBar) throw new SongError('drum row length')
        steps[voice] = cells.map(c => num(c, 0, 1, 'drum velocity'))
        const t = record(tweaksRow[voice], ['tune', 'decay', 'level'], 'drum tweak')
        tweaks[voice] = { tune: num(t.tune, ...TWEAK_LIMITS.tune, 'tune'), decay: num(t.decay, ...TWEAK_LIMITS.decay, 'decay'), level: num(t.level, ...TWEAK_LIMITS.level, 'level') }
      }
      const pattern = oneOf(row.pattern, DRUM_PATTERN_IDS, 'pattern')
      return { ...base, kind, kit: oneOf(row.kit, KIT_IDS, 'kit'), pattern, steps, tweaks }
    }
    case 'keys': return { ...base, kind, sound: oneOf(row.sound, KEYS_SOUNDS, 'keys sound'), style: oneOf(row.style, KEYS_STYLES, 'keys style'), octave: num(row.octave, 2, 6, 'octave') }
    case 'synth': {
      const p = record(row.patch, ['wave', 'cutoff', 'resonance', 'attack', 'decay', 'sustain', 'release', 'detune'], 'synth patch')
      const patch = { wave: oneOf(p.wave, SYNTH_WAVES, 'wave') } as SynthPatch
      for (const [name, [min, max]] of Object.entries(PATCH_LIMITS) as [Exclude<keyof SynthPatch, 'wave'>, readonly [number, number]][]) patch[name] = num(p[name], min, max, name)
      return { ...base, kind, preset: oneOf(row.preset, [...Object.keys(SYNTH_PRESETS), 'custom'] as (SynthPresetId | 'custom')[], 'preset'), patch,
        style: oneOf(row.style, SYNTH_STYLES, 'synth style'), octave: num(row.octave, 1, 6, 'octave') }
    }
    case 'mic': return { ...base, kind, effect: oneOf(row.effect, MIC_EFFECTS, 'effect') }
    case 'looper': {
      const bars = num(row.bars, 1, 4, 'loop bars')
      if (bars !== 1 && bars !== 2 && bars !== 4) throw new SongError('loop bars')
      if (!Array.isArray(row.layers) || row.layers.length > MAX_LOOP_LAYERS) throw new SongError('loop layers')
      let total = 0
      const layers = row.layers.map(layer => {
        const l = record(layer, ['id', 'muted', 'events'], 'loop layer')
        if (typeof l.id !== 'string' || !/^layer-\d{1,3}$/.test(l.id) || !Array.isArray(l.events)) throw new SongError('loop layer')
        total += l.events.length
        if (total > MAX_LOOP_EVENTS) throw new SongError('loop events')
        return { id: l.id, muted: bool(l.muted, 'layer muted'), events: l.events.map(e => {
          const ev = record(e, ['step', 'part', 'note', 'velocity', 'length'], 'loop event')
          if (typeof ev.part !== 'string' || !ID.test(ev.part)) throw new SongError('loop part')
          const step = num(ev.step, 0, bars * stepsInBar - 1, 'loop step')
          if (!Number.isInteger(step)) throw new SongError('loop step')
          return { step, part: ev.part, note: num(ev.note, 0, 127, 'loop note'), velocity: num(ev.velocity, 0, 1, 'loop velocity'), length: num(ev.length, 1, 64, 'loop length') }
        }) }
      })
      return { ...base, kind, bars, layers }
    }
    case 'uke': return { ...base, kind, strum: oneOf(row.strum, UKE_STRUMS, 'strum') }
    case 'sax': return { ...base, kind, style: oneOf(row.style, SAX_STYLES, 'sax style') }
    case 'accordion': return { ...base, kind, style: oneOf(row.style, ACCORDION_STYLES, 'accordion style') }
  }
}

/** A song from untrusted JSON, or an error naming the first bad field. */
export function parseSong(value: unknown): Song {
  const row = record(value, ['version', 'name', 'transport', 'key', 'progression', 'instruments'], 'song fields')
  if (row.version !== SONG_VERSION) throw new SongError('song version')
  if (typeof row.name !== 'string' || !row.name.trim() || row.name.length > MAX_SONG_NAME || /[\u0000-\u001f]/.test(row.name)) throw new SongError('song name')
  const t = record(row.transport, ['bpm', 'beatsPerBar', 'swing'], 'transport')
  const bpm = num(t.bpm, 50, 200, 'bpm'), swing = num(t.swing, 0, 0.5, 'swing')
  if (t.beatsPerBar !== 3 && t.beatsPerBar !== 4) throw new SongError('meter')
  const transport: Transport = { bpm: clampBpm(bpm), beatsPerBar: t.beatsPerBar, swing: clampSwing(swing) }
  const k = record(row.key, ['root', 'mode'], 'key')
  const root = num(k.root, 0, 11, 'key root')
  if (!Number.isInteger(root)) throw new SongError('key root')
  const key: MusicKey = { root, mode: oneOf(k.mode, ['major', 'minor'] as const, 'key mode') }
  if (!Array.isArray(row.instruments) || row.instruments.length > MAX_INSTRUMENTS) throw new SongError('instruments')
  const instruments = row.instruments.map(i => parseInstrument(i, transport.beatsPerBar * 4))
  if (new Set(instruments.map(i => i.id)).size !== instruments.length) throw new SongError('duplicate instrument')
  return { version: SONG_VERSION, name: row.name.trim(), transport, key, progression: oneOf(row.progression, PROGRESSION_IDS, 'progression'), instruments }
}

export function isSongError(error: unknown): boolean { return error instanceof SongError }

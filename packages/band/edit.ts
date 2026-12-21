// Every change the programming screen can make to a song, as a short action
// string (the button's id), applied by one pure function. Owner direction
// 2026-12-21: "Add one interaction screen to handle the programmable bits ...
// save load songs, add remove instrument, etc." Unknown or malformed actions
// change nothing.
import { MAX_BPM, MIN_BPM, MAX_SWING, clampBpm, clampSwing } from './clock.ts'
import { DRUM_PATTERN_IDS, DRUM_VOICES, KIT_IDS, TWEAK_LIMITS, cycleCell, patternSteps } from './kits.ts'
import type { DrumVoice } from './kits.ts'
import { PROGRESSION_IDS } from './theory.ts'
import type { ProgressionId } from './theory.ts'
import {
  ACCORDION_STYLES, AUTO_KINDS, INSTRUMENT_KINDS, KEYS_SOUNDS, KEYS_STYLES, MIC_EFFECTS, PATCH_LIMITS, SAX_STYLES, SYNTH_PRESETS,
  SYNTH_STYLES, SYNTH_WAVES, UKE_STRUMS, addInstrument, removeInstrument, setMeter, updateInstrument,
} from './song.ts'
import type { Instrument, InstrumentKind, LooperPart, Song, SynthPatch, SynthPresetId } from './song.ts'

const clamp = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, v))
const round = (v: number, places = 3) => Math.round(v * 10 ** places) / 10 ** places
const has = <T extends string>(list: readonly T[], value: string | undefined): value is T => value !== undefined && list.includes(value as T)

/** Patch steps: cutoff moves in musical ratios, times and levels in even steps. */
function nudgePatch(patch: SynthPatch, param: string, up: boolean): SynthPatch {
  if (!(param in PATCH_LIMITS)) return patch
  const name = param as Exclude<keyof SynthPatch, 'wave'>
  const value = patch[name]
  const next = name === 'cutoff' ? value * (up ? 1.25 : 0.8)
    : name === 'resonance' ? value + (up ? 1 : -1)
    : name === 'detune' ? value + (up ? 4 : -4)
    : name === 'sustain' ? value + (up ? 0.1 : -0.1)
    : Math.max(0.005, value * (up ? 1.5 : 1 / 1.5))
  return { ...patch, [name]: round(clamp(next, PATCH_LIMITS[name])) }
}

const NAME_WORDS = [
  ['Neon', 'Velvet', 'Cosmic', 'Kind', 'Midnight', 'Sunny', 'Rainbow', 'Fern', 'Glass', 'Electric', 'Lucky', 'Salty'],
  ['Robots', 'Mermaids', 'Fireflies', 'Groove', 'Lagoon', 'Parade', 'Sisters', 'Comet', 'Jam', 'Waltz', 'Boogie', 'Tide'],
]
/** A fresh song name without a keyboard: two words, picked by a counter so it is repeatable. */
export function songName(counter: number): string {
  const a = NAME_WORDS[0]!, b = NAME_WORDS[1]!
  const n = Math.abs(Math.floor(counter))
  return a[n % a.length]! + ' ' + b[Math.floor(n / a.length) % b.length]!
}

export function editSong(song: Song, action: string): Song {
  const [verb, id, arg, arg2, arg3] = action.split(':')
  const part = song.instruments.find(i => i.id === id)
  const change = <T extends Instrument>(fn: (p: T) => T) => part ? updateInstrument<T>(song, part.id, fn) : song
  switch (verb) {
    case 'bpm': {
      const delta = Number(id)
      if (!Number.isFinite(delta) || Math.abs(delta) > 20) return song
      return { ...song, transport: { ...song.transport, bpm: clampBpm(Math.min(MAX_BPM, Math.max(MIN_BPM, song.transport.bpm + delta))) } }
    }
    case 'swing': return { ...song, transport: { ...song.transport, swing: clampSwing(Math.min(MAX_SWING, song.transport.swing + (id === '+' ? 0.1 : -0.1))) } }
    case 'meter': return id === '3' || id === '4' ? setMeter(song, Number(id) as 3 | 4) : song
    case 'key': {
      const delta = id === '+' ? 1 : id === '-' ? -1 : 0
      return delta ? { ...song, key: { ...song.key, root: (song.key.root + delta + 12) % 12 } } : song
    }
    case 'mode': return id === 'major' || id === 'minor' ? { ...song, key: { ...song.key, mode: id } } : song
    case 'prog': return has(PROGRESSION_IDS as readonly ProgressionId[], id) ? { ...song, progression: id } : song
    case 'rename': return { ...song, name: songName(Number(id) || 0) }
    case 'add': return has(INSTRUMENT_KINDS as readonly InstrumentKind[], id) ? addInstrument(song, id) : song
    case 'remove': return part ? removeInstrument(song, part.id) : song
    case 'auto': return part && AUTO_KINDS.has(part.kind) ? change(p => ({ ...p, mode: p.mode === 'auto' ? 'live' : 'auto' })) : song
    case 'mute': return change(p => ({ ...p, muted: !p.muted }))
    case 'vol': return arg === '+' || arg === '-' ? change(p => ({ ...p, volume: round(clamp(p.volume + (arg === '+' ? 0.1 : -0.1), [0, 1]), 2) })) : song
  }
  if (!part) return song
  switch (verb) {
    case 'kit': return part.kind === 'drums' && has(KIT_IDS, arg) ? change<typeof part>(p => ({ ...p, kit: arg })) : song
    case 'pattern': return part.kind === 'drums' && has(DRUM_PATTERN_IDS, arg)
      ? change<typeof part>(p => ({ ...p, pattern: arg, steps: patternSteps(arg, song.transport.beatsPerBar * 4) })) : song
    case 'clear': return part.kind === 'drums'
      ? change<typeof part>(p => ({ ...p, steps: Object.fromEntries(DRUM_VOICES.map(v => [v, p.steps[v].map(() => 0)])) as typeof p.steps })) : song
    case 'cell': {
      if (part.kind !== 'drums' || !has(DRUM_VOICES, arg)) return song
      const step = Number(arg2)
      if (!Number.isInteger(step) || step < 0 || step >= part.steps[arg as DrumVoice].length) return song
      return change<typeof part>(p => ({ ...p, steps: { ...p.steps, [arg]: p.steps[arg as DrumVoice].map((v, i) => i === step ? cycleCell(v) : v) } }))
    }
    case 'tweak': {
      if (part.kind !== 'drums' || !has(DRUM_VOICES, arg) || !(arg2 === 'tune' || arg2 === 'decay' || arg2 === 'level') || !(arg3 === '+' || arg3 === '-')) return song
      const voice = arg as DrumVoice, key = arg2
      return change<typeof part>(p => {
        const value = p.tweaks[voice][key]
        const next = key === 'level' ? value + (arg3 === '+' ? 0.1 : -0.1) : value * (arg3 === '+' ? 1.12 : 1 / 1.12)
        return { ...p, tweaks: { ...p.tweaks, [voice]: { ...p.tweaks[voice], [key]: round(clamp(next, TWEAK_LIMITS[key])) } } }
      })
    }
    case 'keys-sound': return part.kind === 'keys' && has(KEYS_SOUNDS, arg) ? change<typeof part>(p => ({ ...p, sound: arg })) : song
    case 'keys-style': return part.kind === 'keys' && has(KEYS_STYLES, arg) ? change<typeof part>(p => ({ ...p, style: arg })) : song
    case 'octave': {
      if (part.kind !== 'keys' && part.kind !== 'synth') return song
      const limits: [number, number] = part.kind === 'keys' ? [2, 6] : [1, 6]
      return change<typeof part>(p => ({ ...p, octave: clamp(p.octave + (arg === '+' ? 1 : arg === '-' ? -1 : 0), limits) }))
    }
    case 'synth-preset': return part.kind === 'synth' && has(Object.keys(SYNTH_PRESETS) as SynthPresetId[], arg)
      ? change<typeof part>(p => ({ ...p, preset: arg, patch: { ...SYNTH_PRESETS[arg].patch } })) : song
    case 'synth-style': return part.kind === 'synth' && has(SYNTH_STYLES, arg) ? change<typeof part>(p => ({ ...p, style: arg })) : song
    case 'synth-wave': return part.kind === 'synth' && has(SYNTH_WAVES, arg) ? change<typeof part>(p => ({ ...p, preset: 'custom', patch: { ...p.patch, wave: arg } })) : song
    case 'patch': return part.kind === 'synth' && arg && (arg2 === '+' || arg2 === '-')
      ? change<typeof part>(p => { const patch = nudgePatch(p.patch, arg, arg2 === '+'); return patch === p.patch ? p : { ...p, preset: 'custom', patch } }) : song
    case 'uke-strum': return part.kind === 'uke' && has(UKE_STRUMS, arg) ? change<typeof part>(p => ({ ...p, strum: arg })) : song
    case 'sax-style': return part.kind === 'sax' && has(SAX_STYLES, arg) ? change<typeof part>(p => ({ ...p, style: arg })) : song
    case 'accordion-style': return part.kind === 'accordion' && has(ACCORDION_STYLES, arg) ? change<typeof part>(p => ({ ...p, style: arg })) : song
    case 'mic-effect': return part.kind === 'mic' && has(MIC_EFFECTS, arg) ? change<typeof part>(p => ({ ...p, effect: arg })) : song
    case 'loop-bars': {
      if (part.kind !== 'looper' || !(arg === '1' || arg === '2' || arg === '4')) return song
      const bars = Number(arg) as LooperPart['bars']
      const span = bars * song.transport.beatsPerBar * 4
      // Shorter loops keep what fits.
      return change<LooperPart>(p => ({ ...p, bars, layers: p.layers.map(l => ({ ...l, events: l.events.filter(e => e.step < span) })) }))
    }
    case 'loop-mute': return part.kind === 'looper'
      ? change<LooperPart>(p => ({ ...p, layers: p.layers.map(l => l.id === arg ? { ...l, muted: !l.muted } : l) })) : song
    case 'loop-clear': return part.kind === 'looper'
      ? change<LooperPart>(p => ({ ...p, layers: arg === 'all' ? [] : p.layers.filter(l => l.id !== arg) })) : song
  }
  return song
}

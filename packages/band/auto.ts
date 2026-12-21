// What each instrument plays on its own when it is set to auto, step by step,
// from the song's key, progression and the part's style. One function for
// every instrument, driven by the one beat clock, so everything lands
// together. Pure: the client turns these events into Web Audio notes.
import { STEPS_PER_BEAT } from './clock.ts'
import { DRUM_VOICES } from './kits.ts'
import type { DrumVoice } from './kits.ts'
import { chartNoteAt, laneNotes, makeChart } from './trainer.ts'
import type { Chart } from './trainer.ts'
import { chordAtBar, ukeShape } from './theory.ts'
import type { Instrument, Song } from './song.ts'

export type BandEvent = {
  part: string
  /** MIDI notes to sound together (empty for drums). */
  notes: number[]
  /** Drum voice, for drums. */
  voice?: DrumVoice
  velocity: number
  /** Length in steps. */
  length: number
  /** Strum direction for the ukulele: the client spreads the strings a few milliseconds apart. */
  strum?: 'down' | 'up'
}

export type BarPosition = { bar: number; inBar: number; beat: number; sub: number; stepsInBar: number }
export function barPosition(song: Pick<Song, 'transport'>, step: number): BarPosition {
  const stepsInBar = song.transport.beatsPerBar * STEPS_PER_BEAT
  const bar = Math.floor(step / stepsInBar)
  const inBar = step - bar * stepsInBar
  return { bar, inBar, beat: Math.floor(inBar / STEPS_PER_BEAT), sub: inBar % STEPS_PER_BEAT, stepsInBar }
}

/** Ukulele strums in eighths, D down, U up, - rest; 3/4 uses the first six. */
export const UKE_PATTERNS = {
  down: 'D-D-D-D-', island: 'D-DU-UDU', calypso: 'D-DU-UD-', pick: '12302321', chunk: 'D-UDxUDU',
} as const

const chartCache = new Map<string, Chart>()
function saxChart(song: Song, seed = 7): Chart {
  const id = [song.key.root, song.key.mode, song.progression, song.transport.beatsPerBar, seed].join(':')
  let chart = chartCache.get(id)
  if (!chart) { chart = makeChart(song.key, song.progression, song.transport, 'medium', seed); chartCache.set(id, chart) }
  return chart
}

export function autoEvents(song: Song, part: Instrument, step: number): BandEvent[] {
  if (part.mode !== 'auto' || part.muted) return []
  const p = barPosition(song, step)
  const id = part.id
  switch (part.kind) {
    case 'drums': {
      const out: BandEvent[] = []
      for (const voice of DRUM_VOICES) {
        const velocity = part.steps[voice][p.inBar] ?? 0
        if (velocity > 0) out.push({ part: id, notes: [], voice, velocity, length: 1 })
      }
      return out
    }
    case 'keys': {
      const chord = chordAtBar(song.key, song.progression, p.bar, part.octave)
      switch (part.style) {
        case 'pads': return p.inBar === 0 ? [{ part: id, notes: chord.notes, velocity: 0.55, length: p.stepsInBar }] : []
        case 'stabs': return p.sub === 0 && p.beat % 2 === 0 ? [{ part: id, notes: chord.notes, velocity: 0.75, length: 3 }] : []
        case 'skank': return p.sub === 2 ? [{ part: id, notes: chord.notes.map(n => n + 12), velocity: 0.6, length: 1 }] : []
        case 'arpeggio': {
          if (p.inBar % 2) return []
          const i = p.inBar / 2
          const note = chord.notes[i % chord.notes.length]! + (Math.floor(i / chord.notes.length) % 2 ? 12 : 0)
          return [{ part: id, notes: [note], velocity: 0.6, length: 2 }]
        }
      }
      return []
    }
    case 'synth': {
      const chord = chordAtBar(song.key, song.progression, p.bar, part.octave)
      const root = chord.root, fifth = chord.notes[2]!
      switch (part.style) {
        case 'bass': {
          const hits: Record<number, [number, number]> = { 0: [root, 3], 6: [root, 2], 8: [fifth, 3], 14: [root + 12, 1] }
          if (p.stepsInBar === 12) delete hits[14]
          const hit = hits[p.inBar]
          return hit ? [{ part: id, notes: [hit[0]], velocity: 0.85, length: hit[1] }] : []
        }
        case 'pulse': return p.inBar % 2 === 0 ? [{ part: id, notes: [root], velocity: p.sub === 0 ? 0.8 : 0.6, length: 1 }] : []
        case 'pad': return p.inBar === 0 ? [{ part: id, notes: chord.notes.map(n => n + 12), velocity: 0.45, length: p.stepsInBar }] : []
        case 'arp-up': case 'arp-down': {
          const ladder = [...chord.notes, ...chord.notes.map(n => n + 12)]
          if (part.style === 'arp-down') ladder.reverse()
          return [{ part: id, notes: [ladder[p.inBar % ladder.length]! + 12], velocity: p.sub === 0 ? 0.7 : 0.5, length: 1 }]
        }
      }
      return []
    }
    case 'uke': {
      if (p.sub % 2) return []
      const slot = UKE_PATTERNS[part.strum][p.inBar / 2]
      if (!slot || slot === '-') return []
      const shape = ukeShape(chordAtBar(song.key, song.progression, p.bar))
      if (/\d/.test(slot)) return [{ part: id, notes: [shape.notes[Number(slot)]!], velocity: 0.7, length: 2 }]
      if (slot === 'x') return [{ part: id, notes: shape.notes, velocity: 0.35, length: 1, strum: 'down' }]
      return [{ part: id, notes: shape.notes, velocity: slot === 'D' ? 0.75 : 0.55, length: 2, strum: slot === 'D' ? 'down' : 'up' }]
    }
    case 'sax': {
      const lanes = laneNotes(song.key)
      if (part.style === 'long') {
        if (p.inBar !== 0) return []
        const chord = chordAtBar(song.key, song.progression, p.bar)
        const note = lanes.find(n => chord.notes.some(c => (c - n) % 12 === 0)) ?? lanes[0]!
        return [{ part: id, notes: [note], velocity: 0.6, length: p.stepsInBar - 1 }]
      }
      if (part.style === 'riff') {
        const riff = [0, -1, 2, 3, -1, 2, -1, 1]
        const lane = p.sub % 2 ? -1 : riff[(p.inBar / 2) % riff.length]!
        return lane >= 0 && p.bar % 2 === 1 ? [{ part: id, notes: [lanes[lane]!], velocity: 0.65, length: 2 }] : []
      }
      const note = chartNoteAt(saxChart(song), step)
      return note ? [{ part: id, notes: [lanes[note.lane]!], velocity: 0.65, length: note.length }] : []
    }
    case 'accordion': {
      const chord = chordAtBar(song.key, song.progression, p.bar)
      if (part.style === 'melody') {
        const note = chartNoteAt(saxChart(song, 11), step)
        return note ? [{ part: id, notes: [laneNotes(song.key, 'accordion')[note.lane]!], velocity: 0.6, length: note.length }] : []
      }
      if (p.sub !== 0) return []
      const bass = chord.root - 12
      if (part.style === 'chords') return p.beat === 0 ? [{ part: id, notes: [bass, ...chord.notes], velocity: 0.55, length: p.stepsInBar - 1 }] : []
      // Oom-pah: bass on the strong beats, a short chord between; in 3/4 the waltz bass-chord-chord.
      const strong = p.stepsInBar === 12 ? p.beat === 0 : p.beat % 2 === 0
      if (strong) return [{ part: id, notes: [p.beat === 2 ? chord.notes[2]! - 12 : bass], velocity: 0.7, length: 2 }]
      return [{ part: id, notes: chord.notes, velocity: 0.5, length: 2 }]
    }
    case 'mic': case 'looper': return []
  }
}

/** Every auto event for a step, across the whole band. */
export function bandStep(song: Song, step: number): BandEvent[] {
  return song.instruments.flatMap(part => autoEvents(song, part, step))
}

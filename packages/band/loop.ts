// The looping kit (owner direction 2026-12-21: "Looping electronics kit").
// A layer records what is played live on any instrument for one, two or four
// bars, starting on a bar line, snapped to the sixteenth-note grid, then
// plays it back on every pass with the band. Loops keep the notes that were
// played, never a recording of sound, so the microphone is never looped and
// a saved song holds no audio.
import { STEPS_PER_BEAT } from './clock.ts'
import { MAX_LOOP_EVENTS, MAX_LOOP_LAYERS, updateInstrument } from './song.ts'
import type { LoopEvent, LooperPart, Song } from './song.ts'

export const loopSpan = (song: Pick<Song, 'transport'>, looper: Pick<LooperPart, 'bars'>) => looper.bars * song.transport.beatsPerBar * STEPS_PER_BEAT

export type LoopRecording = { looper: string; startStep: number; span: number; events: LoopEvent[] }

/** A recording that starts on the bar line at `startStep` (from clock.nextBarStep). */
export function startRecording(song: Song, looperId: string, startStep: number): LoopRecording | null {
  const looper = song.instruments.find(i => i.id === looperId)
  if (!looper || looper.kind !== 'looper' || looper.layers.length >= MAX_LOOP_LAYERS) return null
  return { looper: looperId, startStep, span: loopSpan(song, looper), events: [] }
}

/** A note played at fractional step `position`; lands on the nearest sixteenth inside the loop, or is left out. */
export function recordNote(rec: LoopRecording, position: number, part: string, note: number, velocity: number, length = 1): LoopRecording {
  const step = Math.round(position) - rec.startStep
  if (step < 0 || step >= rec.span || rec.events.length >= MAX_LOOP_EVENTS) return rec
  if (rec.events.some(e => e.step === step && e.part === part && e.note === note)) return rec
  const event: LoopEvent = { step, part, note, velocity: Math.round(Math.min(1, Math.max(0.05, velocity)) * 100) / 100, length: Math.max(1, Math.min(64, Math.round(length))) }
  return { ...rec, events: [...rec.events, event] }
}

/** Lengthens the last note of a part that started at `startPosition`: a held key let go. */
export function holdNote(rec: LoopRecording, startPosition: number, part: string, note: number, endPosition: number): LoopRecording {
  const step = Math.round(startPosition) - rec.startStep
  const length = Math.max(1, Math.min(64, Math.round(endPosition - startPosition)))
  return { ...rec, events: rec.events.map(e => e.step === step && e.part === part && e.note === note ? { ...e, length } : e) }
}

export const recordingDone = (rec: LoopRecording, position: number) => position >= rec.startStep + rec.span

/** The finished layer joins the looper; an empty pass adds nothing. */
export function finishRecording(song: Song, rec: LoopRecording): Song {
  if (!rec.events.length) return song
  return updateInstrument<LooperPart>(song, rec.looper, looper => {
    if (looper.layers.length >= MAX_LOOP_LAYERS) return looper
    let n = 1
    while (looper.layers.some(l => l.id === 'layer-' + n)) n++
    const room = MAX_LOOP_EVENTS - looper.layers.reduce((sum, l) => sum + l.events.length, 0)
    const events = [...rec.events].sort((a, b) => a.step - b.step).slice(0, Math.max(0, room))
    return events.length ? { ...looper, layers: [...looper.layers, { id: 'layer-' + n, muted: false, events }] } : looper
  })
}

/** Every looped note due on a band step, from every looper and unmuted layer. */
export function loopEventsAt(song: Song, step: number): LoopEvent[] {
  const out: LoopEvent[] = []
  for (const looper of song.instruments) {
    if (looper.kind !== 'looper' || looper.muted) continue
    const span = loopSpan(song, looper)
    const at = ((step % span) + span) % span
    for (const layer of looper.layers) {
      if (layer.muted) continue
      for (const event of layer.events) {
        if (event.step !== at || !song.instruments.some(i => i.id === event.part)) continue
        // The looper's own volume scales everything it plays back.
        out.push(looper.volume === 1 ? event : { ...event, velocity: event.velocity * looper.volume })
      }
    }
  }
  return out
}

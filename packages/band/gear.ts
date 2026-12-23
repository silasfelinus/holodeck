// The real drum kit and keyboard as they play the Band Stage (owner direction
// 2026-12-23: "allowing for training in sync with playing for reals"). Both
// speak MIDI over USB; the ukulele is heard (listen.ts). This reads their messages, says which pad or key each
// one is, and carries them between a page on the computer they are plugged
// into and the headset, with the moment each was struck. Notes only: no sound
// is ever recorded or sent. Pure, unit tested.
import type { DrumPart } from './rig.ts'

export type GearKind = 'drums' | 'keys' | 'uke'
/** One thing a real instrument did. `at` is milliseconds on the clock of whoever read it. */
export type GearEvent = { from: GearKind; at: number } & (
  { type: 'on'; note: number; velocity: number } | { type: 'off'; note: number }
  /** A strum of the ukulele, and how strongly each of the twelve notes rings in it (listen.ts). */
  | { type: 'strum'; velocity: number; notes: number[] }
)

/**
 * The notes a Roland TD-17 sends as it leaves the factory (Roland support,
 * "TD-17KV2: Default MIDI Note Map"), which other V-Drums and General MIDI
 * kits mostly share.
 */
export const KIT_NOTES: Readonly<Record<number, { part: DrumPart; zone: 'head' | 'rim' | 'edge'; open?: boolean }>> = {
  36: { part: 'kick', zone: 'head' }, 35: { part: 'kick', zone: 'head' },
  38: { part: 'snare', zone: 'head' }, 40: { part: 'snare', zone: 'rim' }, 37: { part: 'snare', zone: 'rim' },
  48: { part: 'tom-1', zone: 'head' }, 50: { part: 'tom-1', zone: 'rim' },
  45: { part: 'tom-2', zone: 'head' }, 47: { part: 'tom-2', zone: 'rim' },
  43: { part: 'tom-3', zone: 'head' }, 58: { part: 'tom-3', zone: 'rim' }, 41: { part: 'tom-3', zone: 'head' },
  42: { part: 'hat', zone: 'head' }, 22: { part: 'hat', zone: 'edge' }, 46: { part: 'hat', zone: 'head', open: true }, 26: { part: 'hat', zone: 'edge', open: true },
  44: { part: 'hat-pedal', zone: 'head' },
  49: { part: 'crash', zone: 'head' }, 55: { part: 'crash', zone: 'edge' }, 57: { part: 'crash', zone: 'head' }, 52: { part: 'crash', zone: 'edge' },
  51: { part: 'ride', zone: 'head' }, 59: { part: 'ride', zone: 'edge' }, 53: { part: 'ride', zone: 'head' },
}

/** What an instrument plugged in under this name is; undefined for one this stage has no use for. */
export function kindOfPort(name: string, manufacturer = ''): GearKind | undefined {
  const text = (name + ' ' + manufacturer).toLowerCase()
  // A Yamaha MX shows several ports; only its first carries the keys.
  if (/\bmx ?(49|61|88)|yamaha mx/.test(text)) return /(-|port ?)[2-9]\b/.test(name.toLowerCase()) ? undefined : 'keys'
  if (/td-?\d+|v-?drums|drum/.test(text)) return 'drums'
  if (/through|thru|virtual|iac|loop/.test(text)) return undefined
  return 'keys'
}

/** A MIDI message as something played, or undefined for clocks, sensing and everything else. */
export function readMidi(data: ArrayLike<number>, from: GearKind, at: number): GearEvent | undefined {
  const status = (data[0] ?? 0) & 0xf0, a = data[1] ?? -1, b = data[2] ?? -1
  if (a < 0 || a > 127 || b < 0 || b > 127) return undefined
  if (status === 0x90 && b > 0) return { from, at, type: 'on', note: a, velocity: b / 127 }
  // A pad's note off only says a tenth of a second has passed.
  if ((status === 0x80 || status === 0x90) && from === 'keys') return { from, at, type: 'off', note: a }
  return undefined
}

// ---- Between the computer and the headset ----

export type GearHas = Record<GearKind, boolean>
/** What the instruments' page sends. */
export type GearSend = { type: 'gear'; events: GearEvent[] } | { type: 'has'; has: GearHas } | { type: 'pong'; sent: number; here: number }
/** What the headset sends. */
export type StageSend = { type: 'ping'; sent: number }
/** What the room service tells either of them about the other. */
export type RelaySays = { type: 'there'; there: boolean }
export const MAX_GEAR_EVENTS = 64

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const share = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1
const note = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 127
function row(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) throw Error('Invalid gear message')
  return value as Record<string, unknown>
}
function parseEvent(value: unknown): GearEvent {
  const type = (value as { type?: unknown } | null)?.type
  const e = row(value, type === 'strum' ? ['from', 'at', 'type', 'velocity', 'notes'] : type === 'on' ? ['from', 'at', 'type', 'note', 'velocity'] : ['from', 'at', 'type', 'note'])
  if (!finite(e.at)) throw Error('Invalid gear message')
  if (type === 'strum' && e.from === 'uke' && share(e.velocity) && Array.isArray(e.notes) && e.notes.length === 12 && e.notes.every(share)) return { from: e.from, at: e.at, type, velocity: e.velocity, notes: [...e.notes] }
  if (e.from !== 'drums' && e.from !== 'keys') throw Error('Invalid gear message')
  if (type === 'on' && note(e.note) && share(e.velocity)) return { from: e.from, at: e.at, type, note: e.note, velocity: e.velocity }
  if (type === 'off' && note(e.note)) return { from: e.from, at: e.at, type, note: e.note }
  throw Error('Invalid gear message')
}
export function parseGearSend(value: unknown): GearSend {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'gear') {
    const m = row(value, ['type', 'events'])
    if (!Array.isArray(m.events) || !m.events.length || m.events.length > MAX_GEAR_EVENTS) throw Error('Invalid gear message')
    return { type, events: m.events.map(parseEvent) }
  }
  if (type === 'has') {
    const has = row(row(value, ['type', 'has']).has, ['drums', 'keys', 'uke'])
    if (typeof has.drums !== 'boolean' || typeof has.keys !== 'boolean' || typeof has.uke !== 'boolean') throw Error('Invalid gear message')
    return { type, has: { drums: has.drums, keys: has.keys, uke: has.uke } }
  }
  const m = row(value, ['type', 'sent', 'here'])
  if (type !== 'pong' || !finite(m.sent) || !finite(m.here)) throw Error('Invalid gear message')
  return { type, sent: m.sent, here: m.here }
}
export function parseStageSend(value: unknown): StageSend {
  const m = row(value, ['type', 'sent'])
  if (m.type !== 'ping' || !finite(m.sent)) throw Error('Invalid gear message')
  return { type: 'ping', sent: m.sent }
}

/**
 * How far the instruments' clock is from this one, from the quickest of the
 * last few round trips, so a note that waited on the wifi is still scored by
 * when it was struck.
 */
export class ClockGap {
  private readonly trips: { gap: number; trip: number }[] = []
  add(sent: number, there: number, back: number) {
    const trip = back - sent
    if (trip < 0 || trip > 2000) return
    this.trips.push({ gap: there - (sent + back) / 2, trip })
    if (this.trips.length > 12) this.trips.shift()
  }
  private get best() { return this.trips.reduce<{ gap: number; trip: number } | undefined>((best, t) => !best || t.trip < best.trip ? t : best, undefined) }
  get known() { return this.trips.length > 0 }
  /** The quickest round trip in milliseconds. */
  get trip() { return this.best?.trip }
  /** One of their moments on this clock. */
  here(there: number) { return there - (this.best?.gap ?? 0) }
  clear() { this.trips.length = 0 }
}

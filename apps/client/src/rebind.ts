// Which key or button does what, where somebody has changed it (Conductor holodeck; the owner on
// 2026-12-24, asked whether buttons should be changeable everywhere: "Yes"). The table in
// controls.ts keeps saying what every control is as standard, and everything that answers keys
// goes on answering those. A change is a trade between two keys, or two buttons, of one place:
// what is pressed is turned into the standard one it stands for before anything hears it
// (padPlay.ts), and the maps show it the other way round. As it is always a trade, nothing is
// ever on two keys, and nothing is ever on none. Pure but for the storage it is given.
import { PAD_BUTTONS, PLACES, keyName, placeMap } from './controls.ts'
import type { PadPart, Place, PlaceId, Row } from './controls.ts'

export type Device = 'keys' | 'pad'
export const REBIND_KEY = 'holodeck.controls.v1'
type Kept = Pick<Storage, 'getItem' | 'setItem'>
type Moves = Map<PlaceId, Map<string, string>>

/** Keys that may be given something to do: those on the drawing, but for the ones a browser or a computer keeps for itself. */
export const KEYS: ReadonlySet<string> = new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter => 'Key' + letter).concat([...'0123456789'].map(digit => 'Digit' + digit),
  ['Minus', 'Equal', 'Backspace', 'Tab', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Enter', 'ShiftLeft', 'ShiftRight', 'Comma', 'Period', 'Slash', 'Space', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']))
export const STICKS: ReadonlySet<string> = new Set(['ls', 'rs'])
/** Whether one may take the place of the other: a stick is no button. */
export const trades = (device: Device, a: string, b: string) => device === 'keys' ? KEYS.has(a) && KEYS.has(b) : STICKS.has(a) ? STICKS.has(b) : a in PAD_BUTTONS && b in PAD_BUTTONS

/** What is the same thing in every place, under whatever name: a change to one goes along to the others. */
const FAMILY: Readonly<Record<string, string>> = { walk: 'walk', step: 'walk', fly: 'walk', lean: 'walk', look: 'look', turn: 'look', tablet: 'tablet', away: 'tablet', controls: 'controls', leave: 'leave', 'toy-special': 'toy-special', 'toy-drop': 'toy-drop' }
/** The keys and the gamepad have no place of their own for a toy: they go by getting about (controls.ts). */
const home = (place: PlaceId): PlaceId => place === 'toys' ? 'walk' : place
const partsOf = (row: Row, device: Device): readonly string[] => row[device] ?? []
const rowOf = (place: PlaceId, device: Device, standard: string) => placeMap(home(place)).rows.find(row => partsOf(row, device).includes(standard))

export type Moved = { from: string; to: string
  /** What was there before, and now has the old one. */
  other: { row: Row; standard: string } | null
  /** In how many more places it went along. */
  along: number }

export class Bindings {
  /** Goes up with every change, for whoever draws them. */
  version = 0
  private readonly moves: Readonly<Record<Device, Moves>>
  private readonly store: Kept | undefined
  constructor(store?: Kept) {
    this.store = store
    let kept: unknown
    try { kept = JSON.parse(store?.getItem(REBIND_KEY) ?? 'null') } catch { /* the standard ones */ }
    this.moves = parseMoves(kept)
  }

  /** WizBattle has settings of its own for its keys, and a game on a screen gets every key there is. */
  can(place: PlaceId, device: Device) { return device === 'pad' || (place !== 'wizbattle' && place !== 'screen') }
  /** The key or button that does what the standard one is for. */
  at(place: PlaceId, device: Device, standard: string): string { return (this.can(place, device) && this.moves[device].get(home(place))?.get(standard)) || standard }
  /** The standard one that a key or button stands for. */
  means(place: PlaceId, device: Device, pressed: string): string {
    if (this.can(place, device)) for (const [standard, now] of this.moves[device].get(home(place)) ?? []) if (now === pressed) return standard
    return pressed
  }
  /** A place as it is played now, for the maps. */
  map(place: Place): Place {
    if (!this.changed(place.id, 'keys') && !this.changed(place.id, 'pad')) return place
    return { ...place, rows: place.rows.map(row => ({ ...row, ...(row.keys ? { keys: row.keys.map(key => this.at(place.id, 'keys', key)) } : {}), ...(row.pad ? { pad: row.pad.map(part => this.at(place.id, 'pad', part) as PadPart) } : {}) })) }
  }
  changed(place: PlaceId, device: Device) { return this.can(place, device) && !!this.moves[device].get(home(place))?.size }
  /** Whether anything is changed, wherever it is. */
  any(device: Device) { return this.moves[device].size > 0 }
  /** Whether a key or button does anything there now. */
  row(place: PlaceId, device: Device, pressed: string): Row | undefined { return rowOf(place, device, this.means(place, device, pressed)) }

  /** Puts what the standard key or button is for on another one. Null where that cannot be. */
  move(place: PlaceId, device: Device, standard: string, to: string): Moved | null {
    const row = rowOf(place, device, standard), from = this.at(place, device, standard)
    if (!row || !this.can(place, device) || !trades(device, standard, to)) return null
    if (from === to) return { from, to, other: null, along: 0 }
    const before = this.means(place, device, to), other = rowOf(place, device, before)
    this.trade(home(place), device, standard, to)
    let along = 0
    const family = FAMILY[row.act]
    if (family) for (const { id, rows } of PLACES) {
      if (id === home(place) || id !== home(id) || !this.can(id, device) || this.at(id, device, standard) !== from) continue
      if (!rows.some(row => FAMILY[row.act] === family && partsOf(row, device).includes(standard))) continue
      // Nothing of another place's own is moved out of the way for it; walking and looking round change places wherever they are.
      const there = this.row(id, device, to)
      if (there && (!FAMILY[there.act] || FAMILY[there.act] !== FAMILY[other?.act ?? ''])) continue
      this.trade(id, device, standard, to); along++
    }
    this.save()
    return { from, to, other: other ? { row: other, standard: before } : null, along }
  }
  private trade(place: PlaceId, device: Device, standard: string, to: string) {
    const moves = new Map(this.moves[device].get(place)), from = moves.get(standard) ?? standard, before = this.means(place, device, to)
    for (const [what, now] of [[before, from], [standard, to]] as const) if (what === now) moves.delete(what); else moves.set(what, now)
    if (moves.size) this.moves[device].set(place, moves); else this.moves[device].delete(place)
  }
  /** Back to the standard ones: in one place, or in all of them. */
  reset(place: PlaceId | null, device: Device) {
    if (place) this.moves[device].delete(home(place)); else this.moves[device].clear()
    this.save()
  }
  private save() {
    this.version++
    const plain = (device: Device) => Object.fromEntries([...this.moves[device]].map(([place, moves]) => [place, Object.fromEntries(moves)]))
    try { this.store?.setItem(REBIND_KEY, JSON.stringify({ keys: plain('keys'), pad: plain('pad') })) } catch { /* for this visit */ }
  }
  /** Words that name keys, with the ones that somebody uses. "A" and "I" are left as the words they are. */
  words(place: PlaceId, text: string): string {
    if (!this.changed(place, 'keys')) return text
    const now = (code: string) => keyName(this.at(place, 'keys', code))
    return text.replace(/\b(?:WASD|Space|Shift|Enter|[B-HJ-Z])\b/g, name => name === 'WASD' ? 'WASD'.replace(/./g, letter => now('Key' + letter)) : name === 'Shift' ? now('ShiftLeft') : now(name.length === 1 ? 'Key' + name : name))
  }
}

/** Whatever was kept, by hand or by an older page, comes out as trades that hold: each place's changes are the same keys in another order, or are left out. */
export function parseMoves(kept: unknown): Record<Device, Moves> {
  const out: Record<Device, Moves> = { keys: new Map(), pad: new Map() }, row = (raw: unknown) => raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  for (const device of ['keys', 'pad'] as const) for (const { id } of PLACES) {
    if (id !== home(id)) continue
    const moves = Object.entries(row(row(row(kept)[device])[id])).filter((pair): pair is [string, string] => typeof pair[1] === 'string' && pair[0] !== pair[1])
    const from = new Set(moves.map(([standard]) => standard)), to = new Set(moves.map(([, now]) => now))
    if (moves.length && to.size === moves.length && [...to].every(now => from.has(now)) && moves.every(([standard, now]) => trades(device, standard, now))) out[device].set(id, new Map(moves))
  }
  return out
}

/** The ones of whoever is here: kept on this device. */
export const bindings = new Bindings((() => { try { return typeof window === 'undefined' ? undefined : window.localStorage } catch { return undefined } })())

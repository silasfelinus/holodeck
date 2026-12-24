// The leaderboard of each weapon: the ten best hordes on this device, under three
// letters, as arcades have it. The letters are the ones used in the city's games.
import { ITEM_ORDER } from './items.ts'
import type { ItemId } from './items.ts'

export const TOY_SCORES_KEY = 'holodeck.toy-scores.v1', CITY_SCORES_KEY = 'holodeck.superfamous-scores.v1'
export const BOARD_SIZE = 10
/** For a height the score is centimetres, and the wave how many bounces it took. */
export type Row = { who: string; score: number; wave: number }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
export const isWho = (who: unknown): who is string => typeof who === 'string' && /^[A-Z0-9]{3}$/.test(who)
export const isRow = (row: unknown): row is Row => { const { who, score, wave } = (row ?? {}) as Partial<Row>; return isWho(who) && Number.isSafeInteger(score) && score! > 0 && score! < 1e8 && Number.isSafeInteger(wave) && wave! > 0 && wave! < 1000 }
export const ranked = (rows: readonly Row[]) => [...rows].sort((a, b) => b.score - a.score).slice(0, BOARD_SIZE)

/** The boards as a room tells them, or null where that is not what it told. */
export function boardsOf(told: unknown): Record<ItemId, Row[]> | null {
  const boards = (told as { boards?: Record<string, unknown> } | null)?.boards
  return boards && typeof boards === 'object' ? Object.fromEntries(ITEM_ORDER.map(id => { const rows = boards[id]; return [id, Array.isArray(rows) ? ranked(rows.filter(isRow)) : []] })) as Record<ItemId, Row[]> : null
}

export class ToyScores {
  who = 'CAT'
  private readonly book = new Map<ItemId, Row[]>()
  private readonly store: Store | undefined
  constructor(store?: Store) {
    this.store = store
    const read = (key: string) => { try { return JSON.parse(store?.getItem(key) ?? '{}') as Record<string, unknown> | null } catch { return null } }
    const own = read(TOY_SCORES_KEY), city = read(CITY_SCORES_KEY)
    if (isWho(own?.who)) this.who = own.who; else if (isWho(city?.who)) this.who = city.who
    for (const id of ITEM_ORDER) { const rows = (own?.boards as Record<string, unknown> | undefined)?.[id]; this.book.set(id, Array.isArray(rows) ? ranked(rows.filter(isRow).map(({ who, score, wave }) => ({ who, score, wave }))) : []) }
  }
  best(id: ItemId): readonly Row[] { return this.book.get(id) ?? [] }
  /** Its place from 1, or null when ten others were better. */
  add(id: ItemId, score: number, wave: number): number | null {
    const row = { who: this.who, score: Math.round(score), wave }
    if (!isRow(row)) return null
    const rows = ranked([...this.best(id), row]), place = rows.indexOf(row)
    this.book.set(id, rows); this.save()
    return place < 0 ? null : place + 1
  }
  /** Turns one of the three letters on; the row made last goes along with it. */
  letter(at: number, last?: { id: ItemId; place: number }) {
    if (!(at in [0, 1, 2])) return
    const next = LETTERS[(LETTERS.indexOf(this.who[at]!) + 1) % LETTERS.length]!
    this.who = this.who.slice(0, at) + next + this.who.slice(at + 1)
    const row = last && this.book.get(last.id)?.[last.place - 1]
    if (row) row.who = this.who
    this.save()
  }
  private save() { try { this.store?.setItem(TOY_SCORES_KEY, JSON.stringify({ who: this.who, boards: Object.fromEntries(this.book) })) } catch { /* kept for this visit */ } }
}

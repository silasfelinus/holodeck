// The items that do something (Conductor holodeck/t-158; the owner on 2026-12-24: "Our
// assets tab needs to start with actual generatable items. These are special ones that
// have in game abilities"). This list is what the tablet's Assets tab shows, in this
// order. A new item is an entry here, a shape in the client's toyShapes.ts and
// what its trigger does in toyBox.ts; holding, dropping, throwing, the horde and its
// leaderboard then come with it.

export type ItemId = 'superball'
export type Item = {
  name: string
  /** One line for the tablet: what it is. */
  line: string
  color: string
  /** Has a horde to try it on, and a leaderboard. */
  weapon: boolean
  /** Seconds from one shot to the next while the trigger is held. */
  every: number
  special: { name: string; line: string }
}
export const ITEMS: Readonly<Record<ItemId, Item>> = {
  superball: { name: 'Superball launcher', line: 'Every bounce hits harder.', color: '#ff4fa3', weapon: true, every: 0.17, special: { name: 'The Big One', line: 'One huge ball that flattens the lot.' } },
}
export const ITEM_ORDER = Object.keys(ITEMS) as ItemId[]
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.hasOwn(ITEMS, id)

/** What fills a weapon's special: a little by waiting, more by hitting. */
export const SPECIAL = { waits: 14, hit: 0.07, kill: 0.12 }

export type Side = 'left' | 'right'
export const SIDES = ['left', 'right'] as const

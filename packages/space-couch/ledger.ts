// What a couch owns between trips (t-139): credits, minerals, upgrades, who
// thinks what of it. Kept on this device only; a Kind Robots save is never
// touched, and credits are never money. Pure.
import { clamp } from './sculpt.ts'

export const MINERALS = {
  springsteel: { name: 'Springsteel', tone: '#9fc4dc', worth: 6 },
  velvetite: { name: 'Velvetite', tone: '#d2447f', worth: 9 },
  lumenite: { name: 'Lumenite', tone: '#ffd75e', worth: 14 },
  lint: { name: 'Lint of unknown origin', tone: '#9de0b1', worth: 22 },
  /** Only ever out of a comet's tail. */
  ice: { name: 'Comet ice', tone: '#c9f2ff', worth: 18 },
} as const
export type Mineral = keyof typeof MINERALS
export const MINERAL_IDS = Object.keys(MINERALS) as Mineral[]
export type Cargo = Record<Mineral, number>
export type Side = 'pirates' | 'bastards' | 'refugees'

export type Cost = { credits: number } & Partial<Cargo>
export type Upgrade = { id: UpgradeId; name: string; levels: readonly { cost: Cost; does: string }[] }
export type UpgradeId = 'autopilot' | 'springs' | 'remote' | 'cling' | 'ottoman' | 'wrap' | 'cushion' | 'screen' | 'disco' | 'blasters' | 'bubble' | 'wax'
export const UPGRADES: readonly Upgrade[] = [
  { id: 'autopilot', name: 'Autopilot', levels: [{ cost: { credits: 40 }, does: 'NEXT STOP flies you there by itself.' }] },
  { id: 'springs', name: 'Faster springs', levels: [{ cost: { credits: 60, springsteel: 2 }, does: 'A third faster.' }, { cost: { credits: 120, springsteel: 5 }, does: 'Two thirds faster.' }, { cost: { credits: 240, springsteel: 8, lumenite: 2 }, does: 'Twice as fast. Hold your drink.' }] },
  { id: 'remote', name: 'Longer remote', levels: [{ cost: { credits: 50, lumenite: 1 }, does: 'Minerals show on the armrest map.' }, { cost: { credits: 140, lumenite: 3 }, does: 'So do shy creatures.' }] },
  { id: 'cling', name: 'Static cling', levels: [{ cost: { credits: 45, velvetite: 1 }, does: 'Mines twice as fast, from further off.' }, { cost: { credits: 130, velvetite: 4 }, does: 'And one more of everything.' }] },
  { id: 'ottoman', name: 'Cargo ottoman', levels: [{ cost: { credits: 50, velvetite: 2 }, does: 'Room for 16.' }, { cost: { credits: 140, velvetite: 5, springsteel: 3 }, does: 'Room for 30.' }, { cost: { credits: 300, velvetite: 8, springsteel: 8 }, does: 'Room for 60. It is mostly ottoman now.' }] },
  { id: 'blasters', name: 'Armrest blasters', levels: [{ cost: { credits: 80, springsteel: 4 }, does: 'Half as fast again, one on each arm.' }, { cost: { credits: 190, springsteel: 6, lumenite: 2 }, does: 'And twice as rude.' }] },
  { id: 'bubble', name: 'Thicker bubble', levels: [{ cost: { credits: 70, velvetite: 2 }, does: 'Takes three more hits.' }, { cost: { credits: 160, velvetite: 4, lumenite: 2 }, does: 'And three more.' }] },
  { id: 'wrap', name: 'Bubble wrap', levels: [{ cost: { credits: 110, lumenite: 2 }, does: 'Pirates bounce off. It is very satisfying.' }] },
  { id: 'cushion', name: 'The other cushion', levels: [{ cost: { credits: 90, velvetite: 3 }, does: 'Inspectors never look under it.' }] },
  { id: 'screen', name: 'Better TV', levels: [{ cost: { credits: 100, lumenite: 2 }, does: 'A screen half as big again, back home.' }, { cost: { credits: 260, lumenite: 4, lint: 1 }, does: 'And one on an arm, so you can play out here.' }] },
  { id: 'wax', name: 'Comet wax', levels: [{ cost: { credits: 80, ice: 4 }, does: 'The push out of a comet\'s tail lasts twice as long.' }] },
  { id: 'disco', name: 'Disco bubble', levels: [{ cost: { credits: 35 }, does: 'No use whatsoever.' }] },
]
export const upgrade = (id: string) => UPGRADES.find(u => u.id === id)

export type Ledger = {
  credits: number
  cargo: Cargo
  levels: Readonly<Record<UpgradeId, number>>
  /** -5 to 5. */
  standing: Readonly<Record<Side, number>>
  /** Creatures in the field guide. */
  scans: readonly string[]
  quests: { done: readonly string[]; active: string | null; count: number }
  /** Things done that somebody remembers. */
  flags: readonly string[]
  /** The bounty board: which one is up, what was taken from it and how far that has got, and how many are done. */
  bounty: { board: number; taken: number | null; stage: number; crates: number; done: number }
  /** Lost furniture that is home, and what has come out from between the cushions. */
  house: readonly string[]
  crumbs: readonly string[]
  /** There is something between the cushions now. */
  rummage: boolean
}
const NONE: Cargo = { springsteel: 0, velvetite: 0, lumenite: 0, lint: 0, ice: 0 }
export const NEW_LEDGER: Ledger = {
  credits: 25, cargo: NONE, levels: { autopilot: 0, springs: 0, remote: 0, cling: 0, ottoman: 0, wrap: 0, cushion: 0, screen: 0, disco: 0, blasters: 0, bubble: 0, wax: 0 },
  standing: { pirates: 0, bastards: 0, refugees: 0 }, scans: [], quests: { done: [], active: null, count: 0 }, flags: [], bounty: { board: 0, taken: null, stage: 0, crates: 0, done: 0 }, house: [], crumbs: [], rummage: false,
}

/** Whatever was stored, made safe: an old, odd or edited note never stops anyone playing. */
export function readLedger(stored: string | null | undefined): Ledger {
  let raw: Record<string, unknown> = {}
  try { const value: unknown = JSON.parse(stored ?? ''); if (value && typeof value === 'object') raw = value as Record<string, unknown> } catch { /* a new couch */ }
  const part = (key: string) => (raw[key] && typeof raw[key] === 'object' ? raw[key] : {}) as Record<string, unknown>
  const whole = (value: unknown, low: number, high: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? clamp(Math.round(value), low, high) : fallback
  const words = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === 'string' && x.length < 40))].slice(0, 200) : []
  const cargo = part('cargo'), levels = part('levels'), standing = part('standing'), quests = part('quests'), bounty = part('bounty')
  return {
    credits: whole(raw.credits, 0, 1e6, NEW_LEDGER.credits),
    cargo: Object.fromEntries(MINERAL_IDS.map(id => [id, whole(cargo[id], 0, 99, 0)])) as Cargo,
    levels: Object.fromEntries(UPGRADES.map(u => [u.id, whole(levels[u.id], 0, u.levels.length, 0)])) as Ledger['levels'],
    standing: { pirates: whole(standing.pirates, -5, 5, 0), bastards: whole(standing.bastards, -5, 5, 0), refugees: whole(standing.refugees, -5, 5, 0) },
    scans: words(raw.scans), flags: words(raw.flags),
    quests: { done: words(quests.done), active: typeof quests.active === 'string' ? quests.active : null, count: whole(quests.count, 0, 99, 0) },
    bounty: { board: whole(bounty.board, 0, 1e6, 0), taken: typeof bounty.taken === 'number' ? whole(bounty.taken, 0, 3, 0) : null, stage: whole(bounty.stage, 0, 1, 0), crates: whole(bounty.crates, 0, 60, 0), done: whole(bounty.done, 0, 1e6, 0) },
    house: words(raw.house), crumbs: words(raw.crumbs), rummage: raw.rummage === true,
  }
}
export const writeLedger = (ledger: Ledger) => JSON.stringify({ v: 1, ...ledger })

/** Everything in the hold, somebody else's crates included. */
export const carried = (ledger: Ledger) => MINERAL_IDS.reduce((n, id) => n + ledger.cargo[id], ledger.bounty.crates)
export const room = (ledger: Ledger) => [8, 16, 30, 60][ledger.levels.ottoman]! + (ledger.house.includes('fridge') ? 6 : 0)
export const speedOf = (ledger: Ledger) => [1, 1.33, 1.66, 2][ledger.levels.springs]!
/** Shots a second from each arm, what each is worth, and how many hits the bubble takes. */
export const armsOf = (ledger: Ledger) => ({ rate: ledger.levels.blasters ? 6 : 4, power: ledger.levels.blasters > 1 ? 2 : 1, shield: 9 + 3 * ledger.levels.bubble })
export const has = (ledger: Ledger, flag: string) => ledger.flags.includes(flag)
/** Adds or takes away, never below nothing and never more than fits. */
export function give(ledger: Ledger, what: Partial<Cargo> & { credits?: number }): Ledger {
  const cargo = { ...ledger.cargo }
  let free = room(ledger) - carried(ledger)
  for (const id of MINERAL_IDS) { const n = what[id] ?? 0, take = n > 0 ? Math.min(n, Math.max(0, free)) : Math.max(n, -cargo[id]); cargo[id] += take; free -= take }
  return { ...ledger, credits: Math.max(0, ledger.credits + (what.credits ?? 0)), cargo }
}
export function feel(ledger: Ledger, by: Partial<Record<Side, number>>): Ledger {
  const standing = { ...ledger.standing }
  for (const side of Object.keys(by) as Side[]) standing[side] = clamp(standing[side] + by[side]!, -5, 5)
  return { ...ledger, standing }
}
export const affords = (ledger: Ledger, cost: Partial<Cargo> & { credits?: number }) => ledger.credits >= (cost.credits ?? 0) && MINERAL_IDS.every(id => ledger.cargo[id] >= (cost[id] ?? 0))
export const nextLevel = (ledger: Ledger, id: UpgradeId) => upgrade(id)!.levels[ledger.levels[id]]
export function buy(ledger: Ledger, id: UpgradeId): Ledger {
  const level = nextLevel(ledger, id)
  if (!level || !affords(ledger, level.cost)) return ledger
  const minus = Object.fromEntries(Object.entries(level.cost).map(([key, n]) => [key, -n]))
  return { ...give(ledger, minus), levels: { ...ledger.levels, [id]: ledger.levels[id] + 1 } }
}
export function costWords(cost: Partial<Cargo> & { credits?: number }) {
  return [cost.credits ? cost.credits + ' cr' : '', ...MINERAL_IDS.filter(id => cost[id]).map(id => cost[id] + ' ' + (id === 'lint' ? 'lint' : MINERALS[id].name.toLowerCase()))].filter(Boolean).join(', ')
}
/** Everything in the hold, sold. Lint is always worth more than it should be. */
export const holdWorth = (ledger: Ledger) => MINERAL_IDS.reduce((n, id) => n + ledger.cargo[id] * MINERALS[id].worth, 0)
export const sellHold = (ledger: Ledger): Ledger => ({ ...ledger, credits: ledger.credits + holdWorth(ledger), cargo: NONE })

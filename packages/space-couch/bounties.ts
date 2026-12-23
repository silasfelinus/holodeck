// The bounty board (owner direction 2026-12-22): fetch something, move crates
// from one port to another, or go and see to somebody's fighters with a gun on
// each arm of the couch. A board of offers is made from its number alone, so it
// stays the same until one of them is done. Pure.
import { IONE, PLACES, place } from './finds.ts'
import type { PlaceId } from './finds.ts'
import { RAIDS } from './raids.ts'
import type { ArenaId } from './skirmish.ts'
import type { Squadron } from './dogfight.ts'
import { WORLDS } from './places.ts'
import type { Ledger } from './ledger.ts'
import { carried, room } from './ledger.ts'
import { seeded } from './sculpt.ts'
import type { Vec3 } from './sculpt.ts'

type Common = { title: string; ask: string; pay: number; to: PlaceId }
export type Bounty = Common & (
  | { kind: 'fetch'; thing: string; at: Vec3 }
  | { kind: 'haul'; from: PlaceId; crates: number; what: string }
  | { kind: 'hunt'; at: Vec3; squadron: Squadron }
  | { kind: 'raid'; arena: ArenaId }
)
const THINGS: readonly [thing: string, title: string, ask: string][] = [
  ['toaster', 'A runaway toaster', '"It left on a Tuesday. It is not dangerous. It is just very warm and does not know anybody."'],
  ['lamp', 'One lava lamp, sentimental', '"It was my mother\'s. She is fine, she just wants it back."'],
  ['gnome', 'A gnome at large', '"He was on the lawn for forty years. Now he sends postcards. Bring him in gently."'],
  ['cake', 'The wedding cake', '"Four tiers. It was never delivered. The marriage has lasted regardless, but they would like to know the flavour."'],
  ['suitcase', 'A suitcase that hums', '"Do not open it. Do not hum back."'],
  ['duck', 'A very large duck', '"Rubber. Eleven feet. It belongs to a bath we are not going to discuss."'],
]
const GOODS = ['pond water', 'spare cushions', 'jam', 'library books', 'assorted elbows', 'left boots', 'quiet', 'birthday candles', 'soup, dehydrated', 'soup, already wet']
const GANGS: readonly (Squadron & { title: string; ask: string })[] = [
  { fighters: [3, 3], boss: false, title: 'The Recliner Gang', ask: '"Recliners with rockets on, in threes. They lean back and shoot at the shuttles. Make them sit up straight."' },
  { fighters: [4, 4, 5], boss: false, title: 'The Ottoman Empire', ask: '"Small, fast, no backs to them at all. Three waves. They think they are an empire. They are footstools."' },
  { fighters: [4, 5, 3], boss: true, title: 'The Chesterfield', ask: '"Buttoned leather, nine guns, never paid for a drink. It brings friends. I would like it to stop."' },
]
const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Somewhere empty: clear of every world, of Ione, and of every port. */
function spot(random: () => number, near: number, far: number): Vec3 {
  for (let i = 0; i < 200; i++) {
    const a = random() * 2 * Math.PI, r = near + (far - near) * random(), at: Vec3 = [Math.sin(a) * r, 2 + random() * 9, Math.cos(a) * r]
    if (WORLDS.every(w => gap(w.at, at) > w.radius + 16) && IONE.bodies.every(b => gap(b.at, at) > b.radius + 20) && PLACES.every(p => gap(p.at, at) > p.reach + 14)) return at
  }
  return [40, 14, -150]
}
const pickOf = <T,>(random: () => number, list: readonly T[]) => list[Math.floor(random() * list.length)]!

/** What is pinned up now. The work grows with how much of it you have done. */
export function offers(board: number, done: number): readonly Bounty[] {
  const random = seeded(9001 + board * 37), ports = PLACES.map(p => p.id), other = (not: PlaceId) => pickOf(random, ports.filter(id => id !== not))
  const [thing, title, ask] = THINGS[(board + Math.floor(random() * 2)) % THINGS.length]!, fetchTo = pickOf(random, ports), lost = spot(random, 60, 230)
  const from = pickOf(random, ports), to = other(from), what = pickOf(random, GOODS), crates = [4, 6, 12, 24][Math.min(3, Math.floor(done / 2 + random() * 1.6))]!, far = gap(place(from)!.at, place(to)!.at)
  const gang = GANGS[Math.min(GANGS.length - 1, Math.floor(done / 2.5 + random() * 1.3))]!, lair = spot(random, 70, 200)
  const arena = (['oasis', 'zoo', 'velvet', 'casino'] as const)[Math.floor(board / 2) % 4]!, story = RAIDS[arena]
  const all: Bounty[] = [
    { kind: 'fetch', title, ask, thing, at: lost, to: fetchTo, pay: Math.round((35 + gap(lost, place(fetchTo)!.at) * 0.12) / 5) * 5 },
    { kind: 'haul', title: crates + ' crates of ' + what, ask: '"From ' + place(from)!.name + ' to ' + place(to)!.name + '. ' + (crates > 8 ? 'You will want a bigger ottoman. ' : '') + 'This way up is only a suggestion."', from, to, crates, what, pay: Math.round(crates * (5 + far * 0.022) / 5) * 5 + 20 },
    { kind: 'hunt', title: gang.title, ask: gang.ask, at: lair, to: 'serendipity', squadron: { fighters: gang.fighters, boss: gang.boss }, pay: gang.boss ? 260 : 25 + 12 * gang.fighters.reduce((n, x) => n + x, 0) },
    { kind: 'raid', title: story.title, ask: story.ask, to: story.where, arena, pay: story.pay + 40 },
  ]
  // Three pins to a board: a different kind is missing from each.
  return all.filter((_, i) => i !== [3, 0, 1, 2][board % 4])
}
/** What is on the board for this couch: with a piano aboard, everything pays a tenth more. */
export const pinned = (ledger: Ledger): readonly Bounty[] => offers(ledger.bounty.board, ledger.bounty.done).map(o => ledger.house.includes('piano') ? { ...o, pay: Math.round(o.pay * 1.1) } : o)
export const bountyOf = (ledger: Ledger): Bounty | null => ledger.bounty.taken === null ? null : pinned(ledger)[ledger.bounty.taken] ?? null
/** One line on what is left to do. */
export function bountyTodo(ledger: Ledger): string {
  const b = bountyOf(ledger)
  if (!b) return ''
  if (b.kind === 'hunt') return 'Find them and see them off'
  if (b.kind === 'raid') return 'Help out at ' + place(b.to)!.name + (b.arena === 'casino' ? ', at the tables' : '')
  if (b.kind === 'haul') return ledger.bounty.stage ? 'Take the crates to ' + place(b.to)!.name : 'Load up at ' + place(b.from)!.name
  return ledger.bounty.stage ? 'Bring it to ' + place(b.to)!.name : 'Find it and hold on to hook it'
}
export function bountyTarget(ledger: Ledger): { at: Vec3; reach: number; berth?: Vec3 } | null {
  const b = bountyOf(ledger)
  if (!b) return null
  if (b.kind === 'haul') return place(ledger.bounty.stage ? b.to : b.from)!
  if (b.kind === 'raid' || (b.kind === 'fetch' && ledger.bounty.stage)) return place(b.to)!
  return { at: b.at, reach: b.kind === 'hunt' ? 24 : 11 }
}
export const take = (ledger: Ledger, index: number): Ledger => ({ ...ledger, bounty: { ...ledger.bounty, taken: index, stage: 0, crates: 0 } })
export const drop = (ledger: Ledger): Ledger => ({ ...ledger, bounty: { ...ledger.bounty, taken: null, stage: 0, crates: 0 } })
export const picked = (ledger: Ledger): Ledger => { const b = bountyOf(ledger); return { ...ledger, bounty: { ...ledger.bounty, stage: 1, crates: b?.kind === 'haul' ? b.crates : 0 } } }
/** Paid, and a fresh board goes up. */
export const paid = (ledger: Ledger): Ledger => { const b = bountyOf(ledger); return b ? { ...ledger, credits: ledger.credits + b.pay, bounty: { board: ledger.bounty.board + 1, taken: null, stage: 0, crates: 0, done: ledger.bounty.done + 1 } } : ledger }
export const freeRoom = (ledger: Ledger) => room(ledger) - carried(ledger)

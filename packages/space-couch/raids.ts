// What the planetary missions are about (owner direction 2026-12-22). The
// rules of the shooting are skirmish.ts; who and where is arenas.ts. Pure.
import type { ArenaId } from './skirmish.ts'
import type { PlaceId } from './finds.ts'

export type RaidStory = { title: string; ask: string; where: PlaceId; foes: string; boss: string; pay: number; thanks: string; lost: string }
export const RAIDS: Readonly<Record<ArenaId, RaidStory>> = {
  oasis: {
    title: 'Pool party crashers', where: 'oasis', foes: 'raiders', boss: 'The Commodore', pay: 130,
    ask: 'Water raiders have a tanker on the back beach and a hose in the stream. "Everything is set to nap," says the bartender, and hands you one that hums. "Keep your head down behind the sandbags."',
    thanks: 'The tanker leaves empty. The stream finds its own way back by teatime, and forty raiders wake up sunburnt under hotel towels.',
    lost: 'You had a short nap in the sand. Marjoram carried you out and has said it was mostly the legs. They are still at the stream.',
  },
  zoo: {
    title: 'After closing', where: 'zoo', foes: 'poachers', boss: 'The Collector', pay: 150,
    ask: 'Poachers came over the hedge with a list and one very large cage. "I am on it," says the heron, "under Novelty Lamps." The planters are good cover. Mind the begonias.',
    thanks: 'The cage goes home with the poachers in it. The animals vote to put up a plaque. It is a near thing, but it passes.',
    lost: 'You had a short nap in the begonias. The giraffe walked you to the gate, and only told you one anecdote. The poachers are still in there.',
  },
  velvet: {
    title: 'The old owners', where: 'velvet', foes: 'necks', boss: 'Mr Lapel', pay: 170,
    ask: 'The old owners want the house back and have sent necks. "The sofas are paid for," says Madam Ovo, locking the bar, "so do hide behind them. Nobody here is going back on a contract."',
    thanks: 'The necks are put out on the step in a neat row with a blanket each. The band has not stopped playing once. Madam Ovo tears up your bill, and then the old owners\'.',
    lost: 'You had a short nap on a very good sofa. Somebody has put a cushion under your head. The necks are still in the long room.',
  },
  casino: {
    title: 'The loan sharks', where: 'serendipity', foes: 'sharks', boss: 'Uncle Fin', pay: 200,
    ask: 'Real ones, in suits. They lend at the tables and collect at the airlocks, and tonight they have the lower terrace. "I can feel them walking about," says Ione. "They have very small, very hard shoes."',
    thanks: 'Every IOU in the drawer goes into the fire, and the fire is lovely. Under the carpet, the shoulder comes down about an inch, which is Ione breathing out.',
    lost: 'You had a short nap under a card table. Bix filed you under Guests and rolled you to the door. The sharks are still on the terrace.',
  },
}
/** After the first time, they come back; it pays less, because by then you like it. */
export const raidPay = (id: ArenaId, done: boolean) => done ? Math.round(RAIDS[id].pay * 0.4 / 5) * 5 : RAIDS[id].pay
export const raidAt = (where: PlaceId | null): ArenaId | null => (Object.keys(RAIDS) as ArenaId[]).find(id => RAIDS[id].where === where) ?? null

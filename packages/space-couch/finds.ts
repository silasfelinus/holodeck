// What is out there to be found (t-139): minerals to mine, places to stop,
// and shy creatures to scan for the field guide. The creatures are Space
// Couch's own species (Kind Robots utils/gameOfCaptains/alienSpecies.ts).
// Pure.
import { BELT, WORLDS } from './places.ts'
import { seeded } from './sculpt.ts'
import type { Vec3 } from './sculpt.ts'
import type { Mineral } from './ledger.ts'

export const beside = (id: string, off: Vec3): Vec3 => { const w = WORLDS.find(x => x.id === id)!.at; return [w[0] + off[0], w[1] + off[1], w[2] + off[2]] }

/**
 * Ione, one of the planet-sized blue people, with a casino on one shoulder and
 * the Serendipity bar beside it: one place, not two. `at` is under the chin;
 * turned by `yaw`, the shoulder runs along +x. The bodies are what a couch
 * slides round.
 */
export const IONE = {
  at: [-89, 0, -11] as Vec3, yaw: 0.295, head: [0, 13, 0] as Vec3, look: -0.9, bar: 24, casino: 14.5,
  bodies: [{ at: [-89, 13, -11] as Vec3, radius: 10.6 }, { at: [-66, -8, -18] as Vec3, radius: 5.5 }, { at: [-75, 1.5, -15.3] as Vec3, radius: 5.6 }, { at: [-88, -14, -11] as Vec3, radius: 14 }],
}
export type PlaceId = 'serendipity' | 'camp' | 'oasis' | 'zoo' | 'velvet' | 'zero'
export type Place = { id: PlaceId; name: string; at: Vec3; reach: number; /** Where a couch looks best from: the autopilot stops here, facing the place. */ berth: Vec3 }
export const PLACES: readonly Place[] = [
  { id: 'serendipity', name: 'Serendipity', at: [-66, 2.5, -18], reach: 12.5, berth: [-59.4, 2, -25.4] },
  { id: 'camp', name: 'the camp', at: beside('pluto', [15, -4, 13]), reach: 15.5, berth: beside('pluto', [18.4, -5, 24.4]) },
  // Three more ports, each in the open between two orbits. `at` is over the middle of the place.
  { id: 'oasis', name: 'the Mirage', at: [62, 6, 44], reach: 16, berth: [54.5, 5.5, 33.5] },
  { id: 'zoo', name: 'the Zoo', at: [-58, -3, 62], reach: 16, berth: [-47, -3.5, 54.5] },
  { id: 'velvet', name: 'the Velvet Nebula', at: [150, 5, -72], reach: 16, berth: [137, 4.5, -72] },
]
export const place = (id: string) => PLACES.find(p => p.id === id)
/** Where to stop for something at `at`. */
export const stopFor = (it: { at: Vec3; reach: number; berth?: Vec3 }) => it.berth ? { at: it.berth, reach: 3.2 } : { at: it.at, reach: it.reach }

export type Deposit = { id: string; at: Vec3; mineral: Exclude<Mineral, 'ice'>; amount: number; turn: number }
const random = seeded(139)
const belt = (i: number, n: number): Vec3 => { const a = (i + 0.2 + 0.6 * random()) / n * 2 * Math.PI, r = BELT.inner + 4 + random() * (BELT.outer - BELT.inner - 8); return [Math.sin(a) * r, 1 + random() * 5, Math.cos(a) * r] }
const seam = (mineral: Deposit['mineral'], at: Vec3, amount: number, i: number): Deposit => ({ id: mineral + '-' + i, at, mineral, amount, turn: random() * 6.28 })
/** Springsteel in the belt, velvetite near warm worlds, lumenite round cold ones, lint where nobody would look. */
export const DEPOSITS: readonly Deposit[] = [
  ...Array.from({ length: 12 }, (_, i) => seam('springsteel', belt(i, 12), 2, i)),
  ...([['mercury', [7, 3, 4]], ['venus', [9, -4, -9]], ['mars', [-9, 4, -7]], ['mars', [2, -7, -10]], ['earth', [11, 5, -12]], ['jupiter', [24, 8, 6]], ['jupiter', [-8, -17, 16]]] as const).map(([id, off], i) => seam('velvetite', beside(id, [...off]), 2, i)),
  ...([['saturn', [-20, 9, 14]], ['saturn', [17, -6, 20]], ['uranus', [6, 12, 9]], ['uranus', [-3, -11, 12]], ['neptune', [-4, 10, -11]], ['pluto', [-6, 3, 5]]] as const).map(([id, off], i) => seam('lumenite', beside(id, [...off]), 1, i)),
  ...([['moon', [-3, -3.4, -4]], ['pluto', [2, -5, -4]], ['neptune', [9, -9, 6]]] as const).map(([id, off], i) => seam('lint', beside(id, [...off]), 1, i)),
]
export const MINE_REACH = 10

export type Creature = { id: string; name: string; at: Vec3; pays: number; note: string; /** Vox's hint, for anyone who asks. */ hint: string }
export const CREATURES: readonly Creature[] = [
  { id: 'jellyferret', name: 'Jellyferret', at: beside('jupiter', [6, 15.5, 7]), pays: 20, note: 'Steals loose buttons with anonymous tentacles. It has one of yours.', hint: 'Something is wearing Jupiter as a hat, or the other way about.' },
  { id: 'lantern-crab', name: 'Cancer Lantern Crab', at: beside('moon', [-2.6, 0.6, -3.4]), pays: 15, note: 'Carries a constellation in its shell. Adopts lost stars, and is not strict about lost.', hint: 'Look at the side of the Moon that never looks at you.' },
  { id: 'moth-moose', name: 'Moth Moose', at: beside('mercury', [-4, 4.5, 6]), pays: 20, note: 'Follows lamps through doorways far too small. This lamp is the sun.', hint: 'It likes a bright light. The brightest, if it can get it.' },
  { id: 'rain-otter', name: 'Aquarius Rain Otter', at: beside('uranus', [1, -9.5, -3]), pays: 25, note: 'Offers you an umbrella. Then it makes it rain.', hint: 'Under Uranus. Bring a coat. I am quite serious.' },
  { id: 'pangolin', name: 'Gecko Pangolin', at: beside('saturn', [15, -2.4, -9]), pays: 25, note: 'Asleep upside down on the underside of the rings, as if they were a ceiling. They are now.', hint: 'Everybody looks at the top of the rings.' },
  { id: 'snail-fox', name: 'Snail Fox', at: beside('pluto', [-2, 1.6, -5.4]), pays: 30, note: 'Outruns arguments by hiding in yesterday. You scan it slightly before you see it.', hint: 'Go to the last place there is. Then go round the back.' },
  { id: 'mane-moth', name: 'Leo Mane-Moth', at: [-95, 17, 1.5], pays: 20, note: 'Roars only when everyone is asleep. You heard nothing. You were asleep.', hint: 'It nests behind Ione\'s ear. Do not tell the casino.' },
  { id: 'ibis', name: 'Libra Balancing Ibis', at: beside('neptune', [2, 11, 3]), pays: 25, note: 'Wears an eggshell on each foot and has built two nests, so that neither egg feels neglected.', hint: 'On top of Neptune, being fair about something.' },
]
export const creature = (id: string) => CREATURES.find(c => c.id === id)
export const SCAN_REACH = 11

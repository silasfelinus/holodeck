// Who you meet out there (t-138). The people, creatures and places are Space
// Couch's own (Kind Robots utils/gameOfCaptains and utils/playbookKit); these
// short scenes are new, written for flying past rather than for the game's
// voyages, and touch no save. Each gives three ways to answer, in the game's
// spirit: with them, at a distance, or cheerfully without permission. Some of
// them come along afterwards. Pure; spaceCouchRoom.ts draws them.
import { BELT, WORLDS } from './places.ts'
import type { Vec3 } from './sculpt.ts'

/** What stays with the couch once an encounter is over. */
export type Keepsake = 'buoy' | 'cocoa' | 'passenger' | 'koi' | 'cake' | 'stamp'
export type Choice = { label: string; reply: string; keep?: Keepsake; race?: true }
export type Encounter = { id: string; title: string; at: Vec3; /** How near counts as arriving, metres. */ reach: number; text: string; choices: readonly [Choice, Choice, Choice] }

const near = (id: string, off: Vec3): Vec3 => { const w = WORLDS.find(x => x.id === id)!.at; return [w[0] + off[0], w[1] + off[1], w[2] + off[2]] }

export const ENCOUNTERS: readonly Encounter[] = [
  {
    id: 'lighthouse', title: 'A lighthouse that follows you', at: near('moon', [27, 7, 17]), reach: 13,
    text: 'A navigation buoy on four long legs has stopped exactly when you stopped. It has done this before. It is trying not to look eager.',
    choices: [
      { label: 'Invite it along', reply: 'The lamp goes from amber to gold. It falls in behind you at a respectful distance, and will stay there.', keep: 'buoy' },
      { label: 'Wave and wait', reply: 'It waves a leg back. After a while it lights the way ahead of you instead, and hums.' },
      { label: 'Try to lose it', reply: 'You take a sharp left. So does it. It appears to believe this is the game.', keep: 'buoy' },
    ],
  },
  {
    id: 'sanctuary', title: 'Serendipity Sanctuary', at: near('venus', [-13, 5, 3]), reach: 15,
    text: 'A small bar on an orbital ring, neon on, door open. Barkeep Vox keeps a tab on everyone, including the building. "You brought your own seating. Good."',
    choices: [
      { label: 'Order something hot', reply: 'Cocoa arrives by tray, by drone, by apology. It is on your side table now, steaming.', keep: 'cocoa' },
      { label: 'Ask for the news', reply: '"The Census is out past the belt, somebody lost a courier by Jupiter, and there is another couch about. Not a better one."' },
      { label: 'Put it on the tab', reply: 'Vox writes: one couch, parked badly. The tab is now longer than the bar.' },
    ],
  },
  {
    id: 'auditor', title: 'The Galactic Auditor', at: near('mars', [11, 3, 8]), reach: 14,
    text: 'A pearl-black robe behind a very small desk. "Purpose of voyage? Weight of cushions? Every rescue must be repaid. You have not made one yet. That is also a form."',
    choices: [
      { label: 'Fill in the form', reply: 'Form 9-C is stamped APPROVED, LOOSELY. The stamp is now on your armrest and does not come off.', keep: 'stamp' },
      { label: 'Read it back to them', reply: 'By clause four they are blushing. By clause nine they have waved you through and closed the desk.' },
      { label: 'Fly under the barrier', reply: 'You are fined one button. The button is under the middle cushion. Everyone knows this.' },
    ],
  },
  {
    id: 'tardigrade', title: 'Taurus, asleep', at: [BELT.inner * -0.97, 2, -BELT.inner * 0.42], reach: 17,
    text: 'What you took for a mossy asteroid breathes out. A colossal water bear with bull horns, eight feet tucked in, is asleep on its back. It sleeps under whole villages.',
    choices: [
      { label: 'Scratch its belly', reply: 'All eight feet paddle at once. Three asteroids are gently moved to a better place.' },
      { label: 'Tiptoe past', reply: 'You tiptoe a couch. It is not possible, and yet nobody wakes.' },
      { label: 'Sing to it', reply: 'It hums the bass part back without opening an eye. You feel it in the springs.' },
    ],
  },
  {
    id: 'courier', title: 'A courier, stranded', at: near('jupiter', [-19, 4, -9]), reach: 15,
    text: 'Kivo Drift sits on a scooter with no engine, holding a sealed letter and a scarf that still thinks it is moving. "Going anywhere near anywhere?"',
    choices: [
      { label: 'Offer a seat', reply: 'Kivo hops over, takes the far cushion, and is careful with the letter. You have a passenger.', keep: 'passenger' },
      { label: 'Fix the scooter', reply: 'It wanted the cushion spring you never use. Kivo salutes with the letter and is a dot, then not.' },
      { label: 'Ask what it says', reply: '"It says do not ask." Kivo thinks about it. "Honestly, a seat would be better."', keep: 'passenger' },
    ],
  },
  {
    id: 'counterfeit', title: 'The counterfeit couch', at: near('saturn', [6, 2, -29]), reach: 15,
    text: 'It is your couch, in green, with the price still on. Its captain looks at your armrest, then at theirs. "Once round Saturn. Through the hoops. Loser reupholsters."',
    choices: [
      { label: 'Race them', reply: 'Eight hoops, once round the rings. Go!', race: true },
      { label: 'Admire the stitching', reply: 'It is good stitching. You say so. They were ready for a fight and now have to sit down.' },
      { label: 'Ask for its papers', reply: 'The papers are for a chaise longue. You both agree never to discuss this.' },
    ],
  },
  {
    id: 'birthday', title: 'An android wants a birthday', at: near('uranus', [-15, 3, -5]), reach: 14,
    text: 'Mox-9 has worked it out: nobody was going to give it a birthday, so it has chosen today, a candle, and this precise spot. "The recommended number of guests is more than zero."',
    choices: [
      { label: 'Sing', reply: 'You sing. Mox-9 records it at the highest quality it has. There is cake on your table.', keep: 'cake' },
      { label: 'Ask how old it is', reply: '"One. As of now." It blows out the candle, in vacuum, by asking it nicely.', keep: 'cake' },
      { label: 'Count the seconds', reply: 'You count to ten together. It says that is the best present so far, of one.' },
    ],
  },
  {
    id: 'koi', title: 'Two koi and one mist', at: near('neptune', [15, 2, 5]), reach: 15,
    text: 'Two old gold koi, each as long as your couch, share a ribbon of mist. The guide says they dream oceans into existence. They seem to be between oceans.',
    choices: [
      { label: 'Swim with them', reply: 'They look you over, decide you are a slow red fish, and take up places either side.', keep: 'koi' },
      { label: 'Turn the lamp down', reply: 'In the dark the mist is full of small lit tides. You watch one come in.' },
      { label: 'Ask for an ocean', reply: 'A very small one lands in your cocoa mug. It has a boat in it.' },
    ],
  },
]
export function encounter(id: string) { return ENCOUNTERS.find(e => e.id === id) }

/** What has happened on this trip. Answers stay answered until the couch comes home and goes out again. */
export type Trip = { met: readonly string[]; keepsakes: readonly Keepsake[]; open: { id: string; said: number | null } | null; shy: string | null }
export const NEW_TRIP: Trip = { met: [], keepsakes: [], open: null, shy: null }

const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Someone new within reach speaks up; flying off closes the conversation without holding it against you. */
export function approach(trip: Trip, at: Vec3): Trip {
  if (trip.open) {
    const e = encounter(trip.open.id)!
    if (gap(at, e.at) <= e.reach * 1.7) return trip
    return { ...trip, open: null, shy: trip.open.said === null ? e.id : null }
  }
  const shy = trip.shy && gap(at, encounter(trip.shy)!.at) > encounter(trip.shy)!.reach * 1.4 ? null : trip.shy
  const e = ENCOUNTERS.find(x => !trip.met.includes(x.id) && x.id !== shy && gap(at, x.at) <= x.reach)
  if (e) return { ...trip, open: { id: e.id, said: null }, shy: null }
  return shy === trip.shy ? trip : { ...trip, shy }
}
export function answer(trip: Trip, choice: number): Trip {
  const e = trip.open && trip.open.said === null ? encounter(trip.open.id) : undefined, picked = e?.choices[choice]
  if (!e || !picked) return trip
  const keep = picked.keep
  return { ...trip, met: [...trip.met, e.id], keepsakes: keep && !trip.keepsakes.includes(keep) ? [...trip.keepsakes, keep] : trip.keepsakes, open: { id: e.id, said: choice } }
}
export function flyOn(trip: Trip): Trip { return trip.open ? { ...trip, open: null, shy: trip.open.said === null ? trip.open.id : null } : trip }
/** The nearest one not met yet, for the armrest's "next" button. */
export function nearest(trip: Trip, at: Vec3): Encounter | undefined {
  return ENCOUNTERS.filter(e => !trip.met.includes(e.id)).sort((a, b) => gap(at, a.at) - gap(at, b.at))[0]
}

// ----- Once round Saturn -----
const SATURN = WORLDS.find(w => w.id === 'saturn')!
export const HOOP = 4.4
/** Hoops round the rings, from the counterfeit couch's side and back to it. */
export const HOOPS: readonly { at: Vec3; yaw: number }[] = Array.from({ length: 8 }, (_, i) => {
  const a = Math.PI + 0.5 + (i / 8) * 2 * Math.PI, r = 31
  return { at: [SATURN.at[0] + Math.sin(a) * r, SATURN.at[1] + 2 + 3 * Math.sin(i * 1.7), SATURN.at[2] + Math.cos(a) * r], yaw: a + Math.PI / 2 }
})
export type Race = { hoop: number; seconds: number; rival: number; result: 'won' | 'lost' | null }
export const RACE_START: Race = { hoop: 0, seconds: 0, rival: 0, result: null }
/** Seconds the counterfeit couch takes from one hoop to the next. */
export const RIVAL_PACE = 3.5
export function raceStep(race: Race, at: Vec3, seconds: number): Race {
  if (race.result) return race
  const next = HOOPS[race.hoop]!, through = gap(at, next.at) < HOOP, hoop = race.hoop + (through ? 1 : 0), time = race.seconds + Math.max(0, Math.min(seconds, 0.1)), rival = time / RIVAL_PACE
  return { hoop, seconds: time, rival, result: hoop >= HOOPS.length ? 'won' : rival >= HOOPS.length + 0.6 ? 'lost' : null }
}
export const RACE_END = {
  won: 'You win. The green couch is reupholstered on the spot, in a slightly different green.',
  lost: 'They win, and are gracious about it for nearly a full second. Your couch stays red.',
} as const
/** Where the rival is on its lap. */
export function rivalAt(race: Race): { at: Vec3; yaw: number } {
  const k = Math.min(race.rival, HOOPS.length - 0.001) - 0.999, a = Math.PI + 0.5 + (k / 8) * 2 * Math.PI
  return { at: [SATURN.at[0] + Math.sin(a) * 31.5, SATURN.at[1] + 2 + 3 * Math.sin(k * 1.7), SATURN.at[2] + Math.cos(a) * 31.5], yaw: a + Math.PI / 2 }
}

// The Dream Theatre (Conductor resonance-worlds t-021, owner design 2026-12-24: "a fourth
// environment focused on music videos, visual albums and concerts, with floating configurable
// screens and surrounding reactive scenery"): a picture palace that came loose one evening and
// has been adrift over a sea of clouds since, dressed like the stage sets of the first films,
// with cardboard clouds, a sleepy paper moon and bulbs along every edge.
//
// Where everything stands. Pure: metres from the middle of its round floor, x east, y up, z
// north toward the stage. shapes.ts makes it, hearing.ts moves it, dreamTheatre.ts draws it.
import type { Vec3 } from '../resonance/screenSettings.ts'

export type { Vec3 }
/** On the map far to the north, between the club and nothing at all. `radius`: what is this world's. */
export const DREAM = { origin: [0, 0, 2080] as Vec3, radius: 48 }
/** The round floor, and how far onto it people go. */
export const DECK = { radius: 12, walk: 11.3 }
/** Its front, where the footlights are; the platform behind it is the scenery's. */
export const STAGE = { front: 9.4, back: 36, half: 9.6, high: 0.55 }
export const FOOTLIGHTS: readonly { note: number; at: Vec3 }[] = Array.from({ length: 12 }, (_, note) => {
  const u = (note - 5.5) / 5.5
  return { note, at: [u * 8.4, STAGE.high + 0.1, STAGE.front + 0.35 + u * u * 0.55] }
})
/** The gilded arch, in pieces that hang a hand apart, and the curtain in it. */
export const ARCH = { z: 19, half: 11.2, high: 13.4, thick: 1.5 }
export const CURTAIN = { z: 17.55, half: 10.9, top: 13.6, foot: 0.4 }
/** The chandelier is an orrery: a lamp with six worlds going round it. */
export const ORRERY: Vec3 = [0, 8.9, -1.4]
export const PLANETS: readonly { far: number; size: number; high: number; /** Turns for each turn of the whole. */ pace: number }[] = [
  { far: 1.15, size: 0.17, high: 0.25, pace: 3 }, { far: 1.75, size: 0.25, high: -0.2, pace: 2 }, { far: 2.45, size: 0.3, high: 0.15, pace: 1.5 },
  { far: 3.2, size: 0.22, high: -0.35, pace: 1 }, { far: 4.1, size: 0.52, high: 0.1, pace: 0.5 }, { far: 5.1, size: 0.42, high: -0.25, pace: 0.25 },
]
/** The moon on her ropes, asleep: `up` is how much higher the music can lift her. */
export const MOON = { at: [10.4, 11.9, 30] as Vec3, size: 7.6, up: 3 }
/** The film comes out of a small projector on a cloud of its own, over everybody's heads. */
export const PROJECTOR: Vec3 = [0, 7.3, -12.6]
/** Two gramophone horns, wide of the stage so that three screens fit between them, their mouths turned to the sofa. */
export const HORNS: readonly { at: Vec3; mouth: Vec3; yaw: number }[] = [-1, 1].map(side => ({ at: [side * 10.4, 0, 4.5], mouth: [side * 9.87, 2.3, 3.9], yaw: Math.atan2(-side * 9.87, -4.6 - 3.9) }))
/** Opera boxes that nobody has seen the back of. */
export const BOXES: readonly { at: Vec3; yaw: number; size: number }[] = ([[-17.5, 2.2, 0.5, 1], [-20, 7, 3.4, 1.15], [-15.8, 5.8, -7.5, 0.9], [17.5, 3.4, 7.6, 1], [17.8, 8.6, 0.6, 1.1], [12.8, 6.4, -13, 0.9]] as const)
  .map(([x, y, z, size]) => ({ at: [x, y, z], yaw: Math.atan2(-x, 4 - z), size }))

export type SeatId = 'sofa' | 'left' | 'right' | 'cushions' | 'rail'
/** `at`: under somebody who sits there. `sits`: how high the page's eyes are then. `out`: where they stand when they get up. `box`: how wide and deep it is, across and along the way it faces. */
export type Seat = { id: SeatId; name: string; at: Vec3; look: Vec3; sits: number; out: Vec3; box: readonly [number, number, number] }
export const SEATS: readonly Seat[] = [
  { id: 'sofa', name: 'The velvet sofa', at: [0, 0, -4.6], look: [0, 5.4, 15.5], sits: 1.16, out: [0, 0, -3], box: [3.5, 0.95, 1.25] },
  { id: 'left', name: 'The left armchair', at: [-3.7, 0, -3.5], look: [0, 5.2, 15.5], sits: 1.16, out: [-3.2, 0, -1.9], box: [1.35, 1.2, 1.2] },
  { id: 'right', name: 'The right armchair', at: [3.7, 0, -3.5], look: [0, 5.2, 15.5], sits: 1.16, out: [3.2, 0, -1.9], box: [1.35, 1.2, 1.2] },
  { id: 'cushions', name: 'The cushions', at: [0, 0, 4.9], look: [0, 12, 9.4], sits: 0.62, out: [0, 0, 3], box: [2.9, 0.4, 2] },
  { id: 'rail', name: 'By the rail', at: [8.5, 0, -2.2], look: [28, 6.2, -4.6], sits: 1.1, out: [7.1, 0, -2], box: [1.5, 0.9, 1.9] },
]
export const seatOf = (id: string) => SEATS.find(s => s.id === id)
export const facingOf = ({ at, look }: Pick<Seat, 'at' | 'look'>) => Math.atan2(look[0] - at[0], look[2] - at[2])
export const eyesIn = ({ at, sits }: Seat): Vec3 => [at[0], sits, at[2]]

/** The hi-fi: walnut, brass and glowing valves. Its front looks at the sofa. */
export const HIFI = { at: [-8.1, 0, 0.6] as Vec3, yaw: Math.atan2(-8.1, 0.6 + 4.6), width: 2.7, deep: 0.8 }
/** The doors back to Fuse Street, at the south end. */
export const DOORS = { at: [0, 0, -11.2] as Vec3, half: 1.05, high: 2.75 }
export const ARRIVAL = { feet: [0, 0, -9.3] as Vec3, look: [0, 4.2, 15] as Vec3 }
/** Whether somebody has walked through them. */
export const leaves = (x: number, z: number) => z < DOORS.at[2] && Math.abs(x) < DOORS.half + 0.4

/** What stands between somebody and a screen, as upright posts: none may be in the way from any seat. */
export const POSTS: readonly { at: readonly [number, number]; radius: number; from: number; to: number; what: string }[] = [
  ...HORNS.map(h => ({ at: [h.at[0], h.at[2]] as const, radius: 0.6, from: 0, to: 1.7, what: 'the foot of a horn' })), ...HORNS.map(h => ({ at: [h.mouth[0], h.mouth[2]] as const, radius: 0.85, from: 1.5, to: 3.1, what: 'a horn' })),
  { at: [HIFI.at[0], HIFI.at[2]], radius: 1.4, from: 0, to: 1.95, what: 'the hi-fi' },
  { at: [ORRERY[0], ORRERY[2]], radius: 5.6, from: ORRERY[1] - 1.1, to: ORRERY[1] + 1.4, what: 'the orrery' },
  { at: [0, -11.4], radius: 0.6, from: 0, to: 3.9, what: 'the doors' }, { at: [PROJECTOR[0], PROJECTOR[2]], radius: 1.4, from: 6.2, to: 8.4, what: 'the projector' },
  ...BOXES.map(({ at, size }, i) => ({ at: [at[0], at[2]] as const, radius: 1.75 * size, from: at[1] - 0.7 * size, to: at[1] + 3.3 * size, what: 'box ' + i })),
  // The arch, whose legs stand well behind every picture.
  ...[-1, 1].map(s => ({ at: [s * ARCH.half, ARCH.z] as const, radius: 1.1, from: 0, to: ARCH.high, what: 'a leg of the arch' })),
]
/** How high the floor is, for whatever hangs over it: beyond the rail there is only cloud. */
export const deckAt = (x: number, z: number) => Math.hypot(x, z) < DECK.radius + 0.4 ? 0 : Math.abs(x) < STAGE.half && z > 0 && z < STAGE.back ? STAGE.high : -6

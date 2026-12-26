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

// ----- what there is to play with, and what makes it lush (resonance-worlds t-030) -----
/** The Toy Orchestra, wound up and waiting in front of the stage, and what each of them follows. Their conductor has his back to the hall, as conductors do. */
export type PlayerId = 'bass' | 'drums' | 'squeezebox' | 'conductor' | 'cymbals' | 'fiddle' | 'trumpet'
export type Player = { id: PlayerId; name: string; at: Vec3; yaw: number; /** How tall, for whoever points at them. */ tall: number }
export const ORCHESTRA: readonly Player[] = ([
  ['bass', 'The bear with the double bass', -43, 1.42], ['drums', 'The badger with the drums', -29, 1.2], ['squeezebox', 'The frog with the squeezebox', -14.5, 1.05], ['conductor', 'The heron who conducts', 0, 1.35],
  ['cymbals', 'The hare with the cymbals', 14.5, 1.3], ['fiddle', 'The fox with the fiddle', 29, 1.2], ['trumpet', 'The toad with the trumpet', 43, 1.05],
] as const).map(([id, name, turn, tall]) => {
  const a = turn * Math.PI / 180, r = id === 'conductor' ? 8.05 : 9.1
  // All but the conductor look at the sofa.
  return { id, name, at: [Math.sin(a) * r, 0.12, -1 + Math.cos(a) * r], yaw: id === 'conductor' ? 0 : a + Math.PI, tall }
})
/** Six standards round the rim, and the arch: strings of bulbs hang from the chandelier to them and from each to the next, one string for each note. */
export const MASTS: readonly Vec3[] = [-60, 60, 118, -118, 155, -155].map(turn => { const a = turn * Math.PI / 180; return [Math.sin(a) * 12.35, 10.2, Math.cos(a) * 12.35] })
/** One string: from here to there, how far it sags, and the note that lights it. */
export const FESTOONS: readonly { from: Vec3; to: Vec3; sag: number; note: number }[] = (() => {
  const [nw, ne, se, sw, ses, sws] = MASTS as [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3], ring = (to: Vec3): Vec3 => { const far = Math.hypot(to[0], to[2] - ORRERY[2]); return [to[0] / far * 5.5, ORRERY[1] - 0.05, ORRERY[2] + (to[2] - ORRERY[2]) / far * 5.5] }
  const all: [Vec3, Vec3, number][] = [...[nw, ne, se, sw, ses, sws].map((m): [Vec3, Vec3, number] => [ring(m), m, 0.5]), [nw, [-ARCH.half - 0.9, 9.8, ARCH.z - 0.7], 0.9], [ne, [ARCH.half + 0.9, 9.8, ARCH.z - 0.7], 0.9], [nw, sw, 1.3], [ne, se, 1.3], [sw, sws, 0.7], [se, ses, 0.7]]
  return all.map(([from, to, sag], i) => ({ from, to, sag, note: i * 7 % 12 }))
})()
export function alongString({ from, to, sag }: { from: Vec3; to: Vec3; sag: number }, t: number): Vec3 { return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t] }
/** The stage hand's desk: five brass levers for what comes down from the flies. */
export const DESK = { at: [8.0, 0, 1.6] as Vec3, yaw: Math.atan2(8.0, 1.6 + 4.6), width: 1.7, deep: 0.62, high: 0.92 }
export const LEVERS = ['snow', 'petals', 'gold', 'lamps', 'encore'] as const
export type LeverId = typeof LEVERS[number]
/** The foot of each lever, on the desk's sloping top. */
export const leverAt = (i: number): Vec3 => { const x = (i - 2) * 0.3, s = Math.sin(DESK.yaw), c = Math.cos(DESK.yaw), z = -0.04; return [DESK.at[0] + x * c + z * s, DESK.high + 0.03, DESK.at[2] - x * s + z * c] }
/** Rose trees in gilt pots. */
export const TREES: readonly { at: Vec3; size: number }[] = [[-2.3, -10.7, 1], [2.3, -10.7, 1], [-6.9, -8.4, 0.85], [6.9, -8.4, 0.85], [-10.6, -3.2, 0.9], [-9.7, 5.9, 0.8]].map(([x, z, size]) => ({ at: [x!, 0, z!], size: size! }))
/** Where the paper comes from: a brass cannon at each end of the stage. */
export const CANNONS: readonly Vec3[] = [-1, 1].map(k => [k * 9.0, STAGE.high + 0.5, STAGE.front + 1.5])
/** The popcorn on the low table. */
export const POPCORN: Vec3 = [2.2, 0.78, -4.12]
/** Balloons with baskets, far out over the clouds, each with a note to itself. */
export const AIRSHIPS: readonly { at: Vec3; size: number; note: number; look: number }[] = ([
  [-27, 9, 17, 1.0, 0], [-34, 14, -4, 1.25, 1], [-24, 6.5, -21, 0.9, 2], [-8, 15, -36, 1.2, 3], [13, 8.5, -29, 0.95, 4], [30, 17, -22, 1.15, 0], [38, 12, 14, 1.1, 1], [24, 18, 30, 1.0, 2],
] as const).map(([x, y, z, size, look], i) => ({ at: [x, y, z], size, note: i * 5 % 12, look }))
/** The paper town on the clouds behind the hall, from the south-east round to the south-west. */
export const TOWN = { near: 27, far: 40, from: 1.95, to: 4.33, foot: -9 }
/** Where the big lamps stand that sweep the evening, and which way each leans. */
export const LAMPS: readonly { at: Vec3; yaw: number }[] = [[-17, -4, 21, -0.35], [17, -4, 21, 0.35], [-25, -5, -12, -2.0], [25, -5, -14, 2.0]].map(([x, y, z, yaw]) => ({ at: [x!, y!, z!], yaw: yaw! }))

/** What stands between somebody and a screen, as upright posts: none may be in the way from any seat. */
export const POSTS: readonly { at: readonly [number, number]; radius: number; from: number; to: number; what: string }[] = [
  ...HORNS.map(h => ({ at: [h.at[0], h.at[2]] as const, radius: 0.6, from: 0, to: 1.7, what: 'the foot of a horn' })), ...HORNS.map(h => ({ at: [h.mouth[0], h.mouth[2]] as const, radius: 0.85, from: 1.5, to: 3.1, what: 'a horn' })),
  { at: [HIFI.at[0], HIFI.at[2]], radius: 1.4, from: 0, to: 1.95, what: 'the hi-fi' },
  { at: [ORRERY[0], ORRERY[2]], radius: 5.6, from: ORRERY[1] - 1.1, to: ORRERY[1] + 1.4, what: 'the orrery' },
  { at: [0, -11.4], radius: 0.6, from: 0, to: 3.9, what: 'the doors' }, { at: [PROJECTOR[0], PROJECTOR[2]], radius: 1.4, from: 6.2, to: 8.4, what: 'the projector' },
  ...BOXES.map(({ at, size }, i) => ({ at: [at[0], at[2]] as const, radius: 1.75 * size, from: at[1] - 0.7 * size, to: at[1] + 3.3 * size, what: 'box ' + i })),
  ...ORCHESTRA.map(p => ({ at: [p.at[0], p.at[2]] as const, radius: 0.5, from: 0, to: p.at[1] + p.tall, what: p.name })), ...MASTS.map(m => ({ at: [m[0], m[2]] as const, radius: 0.2, from: 0, to: m[1] + 0.4, what: 'a mast' })),
  { at: [DESK.at[0], DESK.at[2]], radius: 0.95, from: 0, to: 1.65, what: 'the stage hand\'s desk' }, ...TREES.map(t => ({ at: [t.at[0], t.at[2]] as const, radius: 0.55 * t.size, from: 0, to: 1.9 * t.size, what: 'a rose tree' })),
  // Strings of bulbs, a metre at a time.
  ...FESTOONS.flatMap(f => Array.from({ length: 12 }, (_, i) => { const at = alongString(f, (i + 0.5) / 12); return { at: [at[0], at[2]] as const, radius: 0.5, from: at[1] - 0.2, to: at[1] + 0.2, what: 'a string of bulbs' } })),
  // The arch, whose legs stand well behind every picture.
  ...[-1, 1].map(s => ({ at: [s * ARCH.half, ARCH.z] as const, radius: 1.1, from: 0, to: ARCH.high, what: 'a leg of the arch' })),
]
/** How high the floor is, for whatever hangs over it: beyond the rail there is only cloud. */
export const deckAt = (x: number, z: number) => Math.hypot(x, z) < DECK.radius + 0.4 ? 0 : Math.abs(x) < STAGE.half && z > 0 && z < STAGE.back ? STAGE.high : -6

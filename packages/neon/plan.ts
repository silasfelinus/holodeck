// Where everything in Neon Neko Underground stands (Conductor resonance-worlds t-018, t-022), in
// metres from the middle of its roof: +z is toward the booth, the city and the one that lives
// behind it. Data alone.
import type { WorldScreens } from '../resonance/screenSettings.ts'
import type { Vec3 } from './blob.ts'

/** The sisters' booth, looking back over the floor. Their own dance floor lies before it (choreography's FLOOR). */
export const BOOTH = { at: [0, 0, 7.2] as Vec3, yaw: Math.PI } as const
export function boothPoint([x, y, z]: Vec3): Vec3 { const s = Math.sin(BOOTH.yaw), c = Math.cos(BOOTH.yaw); return [BOOTH.at[0] + x * c + z * s, BOOTH.at[1] + y, BOOTH.at[2] - x * s + z * c] }
/** The wall behind it. On either side of the middle hangs a curtain of light, and that is where they come from. */
export const WALL = { z: 9.4, half: 5.7, high: 3.2, curtain: [3, 3.95] } as const
/** The visitor's own decks, beside the way in, so that nothing stands between them and the view. */
export const DECKS = { at: [-4.9, 0, -5.2] as Vec3, yaw: -0.62 } as const
export const LUCKY = { at: [3.3, 0, -7.6] as Vec3, yaw: Math.PI - 0.62, high: 0.72 } as const
/** The floor that lights up: how far it reaches to either side, from where to where, and how large a tile is. */
export const TILES = { half: 3.3, from: -4.95, to: 4.95, size: 1.1 } as const
export const PODIUMS: readonly { at: Vec3; radius: number; high: number }[] = [[-6.7, 3.3], [6.7, 3.3], [-6.9, -1.4], [6.9, -1.4]].map(([x, z]) => ({ at: [x!, 0, z!], radius: 0.78, high: 0.42 }))
export const SPEAKERS: readonly Vec3[] = [[-7.3, 0, 7.9], [7.3, 0, 7.9]]
/** Two heads float over the floor, one on each side. */
export const HEADS: readonly Vec3[] = [[-5.2, 4.1, 6.4], [5.2, 4.1, 6.4]]
/** Lamps that the beams come from. */
export const LAMPS: readonly Vec3[] = [[-7.3, 3.7, 7.5], [7.3, 3.7, 7.5], [-4.6, 3.35, 9.3], [4.6, 3.35, 9.3], [-1.6, 3.35, 9.3], [1.6, 3.35, 9.3], [-8.2, 5.3, -5], [8.2, 5.3, -5]]

export type Tower = { x: number; z: number; wide: number; deep: number; high: number; yaw: number; /** Which of the six bands it shows, or -1. */ band: number }
/** Lowest in the middle: somebody leans on the roofs there. */
const FRONT = [11.8, 8.4, 13, 9.6, 7.6, 5.7, 4.9, 5.4, 4.6, 5.7, 7.2, 10.4, 8.8, 13.4, 10.6]
export const TOWERS: readonly Tower[] = [
  ...FRONT.map((high, i): Tower => ({ x: (i - 7) * 3.25, z: 19 + (i % 3) * 1.8, wide: 2.55, deep: 2.6, high, yaw: 0, band: i % 6 })),
  // And the rest of the city all round, further off and taller.
  ...Array.from({ length: 34 }, (_, i): Tower => { const a = (i + 0.5) / 34 * Math.PI * 2, any = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s) }, ahead = Math.cos(a), r = 44 + 11 * any(1); return { x: Math.sin(a) * r, z: Math.cos(a) * r + 2, wide: 3.6 + 2.8 * any(2), deep: 3.6 + 2 * any(3), high: 8 + 13 * any(4) * (ahead > 0.93 ? 0.45 : 1), yaw: a, band: -1 } }),
]
/** Behind the first row, up to its chest in the city. It is modelled looking along +z, so here it is turned about. */
export const GOD_AT: Vec3 = [0, -1.05, 29]
export const godPoint = ([x, y, z]: Vec3): Vec3 => [GOD_AT[0] - x, GOD_AT[1] + y, GOD_AT[2] - z]

// ---- What came after its owner's first visit (t-030): more to play with, and a roof with things growing on it.
/** The roof ends here, behind a low wall with a rail; beyond it is the street, a long way down. */
export const ROOF = { x: 11.4, back: -15.2, front: 12.2, high: 0.86 } as const
/** Metres along the rail from its corner at the back on the left: up the left side, along the front, down the right side, and home. */
export const RAIL = 2 * (ROOF.x * 2 + ROOF.front - ROOF.back)
export function railPoint(along: number): Vec3 {
  const deep = ROOF.front - ROOF.back, wide = ROOF.x * 2; let s = ((along % RAIL) + RAIL) % RAIL
  if (s < deep) return [-ROOF.x, ROOF.high, ROOF.back + s]
  s -= deep; if (s < wide) return [-ROOF.x + s, ROOF.high, ROOF.front]
  s -= wide; if (s < deep) return [ROOF.x, ROOF.high, ROOF.front - s]
  return [ROOF.x - (s - deep), ROOF.high, ROOF.back]
}
/** Something in its own metres, put where it stands: its front is its +z. */
export const placed = (at: Vec3, yaw: number, [x, y, z]: Vec3): Vec3 => { const s = Math.sin(yaw), c = Math.cos(yaw); return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c] }
export const unplaced = (at: Vec3, yaw: number, p: Readonly<Vec3>): Vec3 => { const s = Math.sin(yaw), c = Math.cos(yaw), x = p[0] - at[0], z = p[2] - at[2]; return [x * c - z * s, p[1] - at[1], x * s + z * c] }
/** The beat machine: eight steps of a bar across, a sound to each row, and two ears that clear it and change its beat. */
export const GRID = { at: [8.5, 0, 0.95] as Vec3, yaw: -Math.PI / 2, steps: 8, rows: 5, pitch: 0.3, low: 0.86, face: 0.12 } as const
export const PADS = GRID.steps * GRID.rows
/** The middle of a pad (0 to 39: row by row from the lowest) or of an ear (40, 41), in the machine's own metres. Whoever stands before it has step one at their left. */
export function padAt(i: number): Vec3 {
  if (i >= PADS) return [i === PADS ? 0.86 : -0.86, GRID.low + (GRID.rows - 0.5) * GRID.pitch + 0.38, GRID.face]
  return [(GRID.steps / 2 - 0.5 - i % GRID.steps) * GRID.pitch, GRID.low + Math.floor(i / GRID.steps) * GRID.pitch, GRID.face]
}
/** The paw drum: one great pad and four toes, on a top that leans toward whoever plays it. */
export const PAW = { at: [-8.3, 0, 0.95] as Vec3, yaw: Math.PI / 2, high: 0.98, lean: 0.42 } as const
export const BEANS: readonly { u: number; v: number; ru: number; rv: number }[] = [{ u: 0, v: -0.14, ru: 0.4, rv: 0.29 }, { u: 0.56, v: 0.12, ru: 0.165, rv: 0.19 }, { u: 0.21, v: 0.36, ru: 0.17, rv: 0.2 }, { u: -0.21, v: 0.36, ru: 0.17, rv: 0.2 }, { u: -0.56, v: 0.12, ru: 0.165, rv: 0.19 }]
/** On the drum's top: `u` to its side, `v` up the slope, `out` off it. In its own metres. */
export const onPaw = (u: number, v: number, out = 0): Vec3 => { const s = Math.sin(PAW.lean), c = Math.cos(PAW.lean); return [u, PAW.high + v * s + out * c, -v * c + out * s] }
/** Fog cannons round the glass, each with a button on its head. */
export const CANNONS: readonly Vec3[] = [[-4.35, 0, -2.7], [4.35, 0, -2.7], [-4.35, 0, 5.3], [4.35, 0, 5.3]]
export const CANNON_HIGH = 0.92
export type SignPicture = 'moon' | 'cloud' | 'paw' | 'crown' | 'fish' | 'boba' | 'ramen' | 'heart'
/** Neon signs along both sides, over the wall. The cloud makes it rain. */
export const SIGNS: readonly { picture: SignPicture; at: Vec3; yaw: number; size: number; note: number }[] = [
  ['moon', -1, 3.15, -5.3, 0.74, 0], ['cloud', -1, 3.0, -2.5, 0.8, 7], ['paw', -1, 3.75, 0.95, 0.78, 4], ['crown', -1, 3.2, 7.4, 0.72, 11],
  ['fish', 1, 3.1, -5.3, 0.82, 2], ['boba', 1, 3.2, -2.5, 0.76, 9], ['ramen', 1, 3.85, 0.95, 0.82, 5], ['heart', 1, 3.2, 7.4, 0.74, 10],
].map(([picture, side, y, z, size, note]) => ({ picture: picture as SignPicture, at: [(side as number) * 11.1, y as number, z as number], yaw: (side as number) * -Math.PI / 2, size: size as number, note: note as number }))
export const RAIN_SIGN = SIGNS.findIndex(s => s.picture === 'cloud')
/** Cherry trees of light in tubs; the middle of each crown is `crown` over its foot. */
export const TREES: readonly { at: Vec3; size: number; note: number; crown: number }[] = [[-9.9, -8.9, 1.1, 9], [9.9, -8.9, 1.16, 4], [-9.9, 4.7, 1, 7], [9.9, 4.7, 1.04, 0], [-6.3, -13.7, 1.12, 2], [6.5, -13.7, 1.04, 11], [-9.6, 10.5, 1.22, 5], [9.6, 10.5, 1.16, 10]].map(([x, z, size, note]) => ({ at: [x!, 0, z!], size: size!, note: note!, crown: 2.75 * size! }))
/** Paper lanterns with ears, on two strings from side to side. */
export const LANTERNS: readonly { at: Vec3; note: number }[] = [-8.3, -2.1].flatMap((z, k) => Array.from({ length: 7 }, (_, i) => { const x = (i - 3) * 2.15; return { at: [x, 4.72 - 0.62 * (1 - (x / 7.6) ** 2), z] as Vec3, note: (i * 5 + k * 2) % 12 } }))
/** Drones that carry lamps round the floor. */
export const DRONES = 5
export function droneAt(i: number, time: number): { at: Vec3; yaw: number } {
  const way = i % 2 ? -1 : 1, a = time * 0.17 * way + i / DRONES * Math.PI * 2, x = Math.sin(a), z = Math.cos(a)
  return { at: [x * (6.6 + 0.35 * i), 3.3 + 0.24 * i + 0.22 * Math.sin(time * 0.9 + i * 2), -1.2 + z * 7.4], yaw: Math.atan2(z * way, -x * way) }
}
/** A cat that is an airship, over the city. */
export function shipAt(time: number): { at: Vec3; yaw: number } { const a = time * 0.045 - 0.7, x = Math.sin(a), z = Math.cos(a); return { at: [x * 27, 23 + 0.8 * Math.sin(time * 0.31), 39 - z * 6], yaw: Math.atan2(z * 27, x * 6) } }
/** Great screens on masts over the city: where, which way they look, half as wide and half as high as they are. */
export const BOARDS: readonly { at: Vec3; yaw: number; half: readonly [number, number] }[] = [
  { at: [-19.5, 9.4, 15.6], yaw: 2.25, half: [4.6, 2.9] }, { at: [19.5, 9.4, 15.6], yaw: -2.25, half: [4.6, 2.9] },
  { at: [-25, 8.4, -5.5], yaw: 1.42, half: [5.6, 3.5] }, { at: [25, 8.4, -5.5], yaw: -1.42, half: [5.6, 3.5] }, { at: [0, 10, -28], yaw: 0, half: [6.4, 3.8] },
]
/** Lanes of traffic: along x at a depth or along z at a side, how high, and which way. */
export const LANES: readonly { along: 'x' | 'z'; at: number; high: number; way: 1 | -1 }[] = [{ along: 'x', at: 15.2, high: 5.4, way: 1 }, { along: 'x', at: 16.4, high: 8.6, way: -1 }, { along: 'x', at: 25.6, high: 12.6, way: 1 }, { along: 'x', at: 27, high: 16.4, way: -1 }, { along: 'z', at: -17, high: 5.2, way: 1 }, { along: 'z', at: -20.5, high: 13.6, way: -1 }, { along: 'z', at: 17, high: 5.8, way: -1 }, { along: 'z', at: 20.5, high: 13.2, way: 1 }, { along: 'x', at: -19, high: 4.8, way: -1 }, { along: 'x', at: -22, high: 14.8, way: 1 }]

/** Circles that somebody small walks round. */
export const ROUND: readonly (readonly [x: number, z: number, radius: number])[] = [[DECKS.at[0], DECKS.at[2], 1.75], [LUCKY.at[0], LUCKY.at[2], 0.6], ...PODIUMS.map(p => [p.at[0], p.at[2], 1.05] as const), [GRID.at[0], GRID.at[2], 1.4], [PAW.at[0], PAW.at[2], 0.95], ...CANNONS.map(c => [c[0], c[2], 0.4] as const), [-1.6, 7.2, 1.7], [1.6, 7.2, 1.7], [0, 7.2, 1.7]]
/** Where the small cat waits, beside the lucky one. */
export const BASKET: Vec3 = [2.35, 0, -7.35]

export const CLUB_SCREENS: WorldScreens = {
  frame: 'cosmic-void',
  spots: [
    { id: 'stage', label: 'Over the booth', at: [0, 5.35, 9.5], eyes: [0, 1.65, -3.5], widest: 7.4, shapes: ['one', 'three', 'round'], ring: { middle: [0, 5.6, -0.5], radius: 9.3 } },
    { id: 'city', label: 'Over the city', at: [0, 13.6, 25], eyes: [0, 1.65, -5], widest: 21, shapes: ['one', 'three'] },
  ],
}

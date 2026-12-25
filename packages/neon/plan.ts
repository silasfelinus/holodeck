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

/** Circles that somebody small walks round. */
export const ROUND: readonly (readonly [x: number, z: number, radius: number])[] = [[DECKS.at[0], DECKS.at[2], 1.75], [LUCKY.at[0], LUCKY.at[2], 0.6], ...PODIUMS.map(p => [p.at[0], p.at[2], 1.05] as const), [-1.6, 7.2, 1.7], [1.6, 7.2, 1.7], [0, 7.2, 1.7]]
/** Where the small cat waits, beside the lucky one. */
export const BASKET: Vec3 = [2.35, 0, -7.35]

export const CLUB_SCREENS: WorldScreens = {
  frame: 'cosmic-void',
  spots: [
    { id: 'stage', label: 'Over the booth', at: [0, 5.35, 9.5], eyes: [0, 1.65, -3.5], widest: 7.4, shapes: ['one', 'three', 'round'], ring: { middle: [0, 5.6, -0.5], radius: 9.3 } },
    { id: 'city', label: 'Over the city', at: [0, 13.6, 25], eyes: [0, 1.65, -5], widest: 21, shapes: ['one', 'three'] },
  ],
}

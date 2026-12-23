// The shooting gallery's ground (owner direction 2026-12-23: "something that feels
// Logan's alleyish"): a shed on the street with a counter to lean on, and behind it
// a second main street that is only the fronts of one. Cut-out people swing up in
// it. gallery.ts has its rules. The same metres as the town's plan.
import type { Builder } from './plan.ts'
import type { Vec3 } from './cast.ts'

/** `keep` is the ground it takes up. Whoever stands between the street and the counter can play. */
export const RANGE = { mid: -1.5, half: 6.4, front: 8.7, counter: 13.4, end: 32, keep: [7, -10, 35, 7.6] as const, stand: [12.2, 0, -1.5] as Vec3, /** The board with the score and the start. */ board: { at: [14.05, 3.02, -1.5] as Vec3, width: 4.6, height: 0.92 } }
/** Where somebody can swing up: the middle of their feet, and how they come. */
export type Slot = { at: Vec3; how: 'rise' | 'left' | 'right'; /** How far off it is: 0 near to 2 far. */ row: 0 | 1 | 2 }
const M = RANGE.mid
export const SLOTS: readonly Slot[] = [
  { at: [18.2, 0, M - 3.4], how: 'left', row: 0 }, { at: [18.4, 0, M + 0.2], how: 'rise', row: 0 }, { at: [18.2, 0, M + 3.6], how: 'right', row: 0 },
  { at: [23, 0, M - 4.6], how: 'left', row: 1 }, { at: [23.4, 0, M - 1.5], how: 'rise', row: 1 }, { at: [23.4, 0, M + 1.7], how: 'rise', row: 1 }, { at: [23, 0, M + 4.7], how: 'right', row: 1 },
  { at: [29, 0, M - 3.1], how: 'left', row: 2 }, { at: [29.4, 0, M + 0.4], how: 'rise', row: 2 }, { at: [29, 0, M + 3.5], how: 'right', row: 2 },
  { at: [31.3, 3.02, M - 4.2], how: 'rise', row: 2 }, { at: [31.3, 3.02, M], how: 'rise', row: 2 }, { at: [31.3, 3.02, M + 4.2], how: 'rise', row: 2 },
]
/** The bottles on the fence, for whoever has a shot to spare. */
export const BOTTLES: readonly Vec3[] = Array.from({ length: 7 }, (_, i) => [20.6, 1.02, M - 3 + i] as Vec3)

export function range(b: Builder) {
  const { mid: z, half: h, front: x0, counter, end } = RANGE, WOOD = '#8a6a4c', TRIM = '#6b2f28', wide = h * 2
  // The shed: open to the street, and open the other way over the counter.
  const deep = 6, x = x0 + deep / 2
  for (const s of [-1, 1]) { b.wall([x, 0, z + s * h], [deep, 4, 0.2], WOOD); b.wall([x0 + 0.1, 0, z + s * (h - 1.1)], [0.2, 4, 2.2], WOOD); b.part('box', [x0 - 0.05, 0, z + s * (h - 2.2)], [0.3, 3.1, 0.24], TRIM, 'plank'); b.wall([x0 + deep - 0.1, 0, z + s * (h - 0.7)], [0.2, 4, 1.4], WOOD) }
  b.part('box', [x0 + 0.1, 3.1, z], [0.24, 2.6, wide + 0.4], WOOD, 'plank'); b.part('box', [x0, 5.7, z], [0.5, 0.18, wide + 0.8], TRIM, 'plank'); b.part('box', [x0 + 0.1, 5.7, z], [0.24, 0.8, wide * 0.5], WOOD, 'plank'); b.part('box', [x0, 6.5, z], [0.5, 0.16, wide * 0.5 + 0.4], TRIM, 'plank')
  b.sign([x0 - 0.06, 5.1, z], -Math.PI / 2, 10.6, 1.5, 'FALSE FRONT ALLEY', 'board', 'HIT THE CROOKED. MISS THE STRAIGHT.')
  b.part('box', [x, 3.95, z], [deep, 0.14, wide], '#5a4236', 'plank'); b.part('box', [x, 0, z], [deep - 0.1, 0.03, wide - 0.2], '#86776c', 'plank'); b.part('box', [x0 - 1.1, 0, z], [2.2, 0.09, wide + 0.4], '#a5835f', 'plank')
  b.wall([counter + 0.3, 0, z], [0.6, 1, wide - 2.9], '#6a4c38'); b.part('box', [counter + 0.25, 1, z], [0.85, 0.07, wide - 2.6], '#a5835f', 'plank'); b.solid([counter + 0.7, 0, z], [0.2, 1.3, wide]); b.part('box', [counter + 0.72, 3.3 - 0.86, z], [0.1, 1.2, 5], '#3a2a26', 'plank')
  for (const s of [-1, 1]) { b.lantern([counter - 0.9, 3.5, z + s * 3.6], 15); b.lantern([x0 - 0.7, 3, z + s * (h - 1.2)], 12, 0.2); b.part('box', [x0 - 0.34, 3.33, z + s * (h - 1.2)], [0.8, 0.05, 0.05], '#4a4648', 'iron') }
  b.plan.folk.push({ id: 'hester', at: [counter - 0.7, 0, z + 5.1], yaw: -Math.PI / 2 - 0.5, says: ['I hold a writ and I tell no lies. Shoot the crooked, spare the straight.', 'It\'s what\'s in the hand that counts. Not the teeth.', 'That coyote owes me a conversation. He may finish his drink.'] })
  // The alley behind: planks for a road, and fronts with nothing at their backs.
  b.part('box', [(counter + end) / 2 + 0.5, 0, z], [end - counter - 0.6, 0.03, wide + 3], '#9a7450', 'plank')
  const flat = (fx: number, s: number, long: number, high: number, color: string, trim: string) => {
    const at = z + s * (h + 0.9 - (fx - counter) * 0.06)
    b.part('box', [fx, 0, at], [long, high, 0.12], color, 'plank'); b.part('box', [fx, high, at], [long + 0.3, 0.16, 0.3], trim, 'plank'); b.part('box', [fx, 0, at - s * 0.09], [1, 2.1, 0.08], '#241a1c'); b.part('box', [fx, 2.1, at - s * 0.1], [1.3, 0.14, 0.1], trim, 'plank')
    for (const k of [-1, 1]) { b.part('box', [fx + k * long * 0.32, 1.1, at - s * 0.09], [0.8, 1, 0.07], '#ffb84e', 'glow'); b.part('box', [fx + k * long * 0.32, 1.1, at - s * 0.12], [0.06, 1, 0.06], trim); b.part('box', [fx + k * long * 0.32, 1.56, at - s * 0.12], [0.8, 0.06, 0.06], trim) }
    // Held up from behind with sticks, as everybody can see.
    for (const k of [-1, 1]) b.part('box', [fx + k * long * 0.36, 0, at + s * 0.85], [0.1, high * 0.96, 0.1], '#5a4236', 'plank', { tip: -s * 0.42 })
    b.lamp([fx, 2.6, at - s * 1.4], '#ffb84e', 9)
  }
  flat(17.6, -1, 5, 3.7, '#7d5148', '#d8c094'); flat(22.9, -1, 5, 4.4, '#4d6a68', '#d8c094'); flat(28.2, -1, 5, 3.8, '#94785a', '#6b2f28'); flat(17.6, 1, 5, 4.2, '#8a7a4a', '#4a2a26'); flat(22.9, 1, 5, 3.6, '#6a5a78', '#d8c094'); flat(28.2, 1, 5, 4.5, '#8e4032', '#d8c094')
  b.part('box', [end, 0, z], [0.14, 6.6, wide + 1.4], '#8a5f45', 'plank'); b.part('box', [end, 6.6, z], [0.4, 0.18, wide + 1.8], TRIM, 'plank'); b.part('box', [end - 0.65, 2.9, z], [1.2, 0.1, wide - 0.6], '#6a4c38', 'plank'); for (let i = 0; i <= 8; i++) b.part('box', [end - 1.2, 3, z + (i / 8 - 0.5) * (wide - 0.8)], [0.07, 0.66, 0.07], '#d8c094', 'plank'); b.part('box', [end - 1.2, 3.64, z], [0.1, 0.07, wide - 0.6], '#d8c094', 'plank')
  for (const dz of [-4.2, 0, 4.2]) { b.part('box', [end - 0.08, 3, z + dz], [0.08, 2.1, 1.3], '#241a1c'); b.part('box', [end - 0.1, 5.1, z + dz], [0.12, 0.14, 1.6], TRIM, 'plank') }
  b.sign([end - 0.1, 5.95, z], -Math.PI / 2, 8, 0.95, 'PAINTED BY THE LOWEST BIDDER', 'faded'); for (const s of [-1, 1]) b.lamp([end - 1.6, 2.4, z + s * 3], '#ffb84e', 16)
  b.part('box', [20.6, 0.94, z], [0.16, 0.08, 7], '#6a4c38', 'plank'); for (const dz of [-3.3, 0, 3.3]) b.part('box', [20.6, 0, z + dz], [0.12, 0.94, 0.12], '#6a4c38', 'plank')
  for (const [bx, bz] of [[19.5, -4.9], [26, 5.2], [25.6, -5.1]] as const) { b.barrel(bx, z + bz) }
  b.solid([(counter + end) / 2 + 2, 0, z - h - 0.4], [end - counter + 3, 4, 0.3]); b.solid([(counter + end) / 2 + 2, 0, z + h + 0.4], [end - counter + 3, 4, 0.3]); b.solid([end + 0.3, 0, z], [0.6, 5, wide + 2])
}

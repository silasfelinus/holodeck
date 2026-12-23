// The Dustwater Shooting Gallery's ground (owner direction 2026-12-23, after two
// pictures of their own: "like a horror themed hogans alley"): a shed on the street
// with a counter to lean on, and behind it a yard of trapdoors, shacks and rails under
// a moon that somebody painted. gallery.ts has its rules. The town plan's metres.
import { chain, horned, limb } from './gothic.ts'
import type { Builder } from './plan.ts'
import type { Vec3 } from './cast.ts'

const M = -1.5
/** `keep` is the ground it takes up. Whoever stands between the street and the counter can play. */
export const RANGE = {
  mid: M, half: 6.4, front: 8.7, counter: 13.4, end: 32, keep: [7, -10, 35, 7.6] as const, stand: [12.2, 0, M] as Vec3,
  /** What says how it goes: in bulbs, over the gate in the middle of the yard. A shot at it begins, like the button. */
  board: { at: [25.3, 6.95, M] as Vec3, width: 6, height: 1 },
  /** The red button on the counter: the middle of its dome. */
  button: [13.42, 1.17, M - 0.62] as Vec3,
  /** A target that stands in the yard until somebody shoots it: that begins it too. */
  start: { at: [20.8, 1.25, M + 1] as Vec3, wide: 1.15 },
  /** The moon, and where what comes up in front of it stands at its highest; `eyes` are its own metres, across and up. */
  moon: { at: [35, 5.7, M] as Vec3, wide: 9.8 }, thing: { at: [34.1, 4.9, M] as Vec3, wide: 14, high: 6.56, down: 6.6, eyes: [[-0.95, 1.05], [0.95, 1.05], [-0.46, 1.75], [0.46, 1.75], [0, 1.15]] as const },
}
/** Where somebody can come up: the middle of their foot, and out of what. `row` is how far off, `size` how large they are there. */
export type Slot = { at: Vec3; how: 'hatch' | 'window' | 'rail' | 'post' | 'earth'; row: 0 | 1 | 2; size: number; /** How far a board on a rail goes to either side. */ run?: number }
const slot = (how: Slot['how'], x: number, y: number, dz: number, row: 0 | 1 | 2, size: number, run?: number): Slot => ({ how, at: [x, y, M + dz], row, size, ...(run ? { run } : {}) })
export const SLOTS: readonly Slot[] = [
  slot('hatch', 17, 0.05, 2.25, 0, 1.12), slot('hatch', 17.2, 0.05, -2.3, 0, 1.12), slot('hatch', 19.9, 0.05, 0.1, 0, 1.1), slot('hatch', 23, 0.05, 2.75, 1, 1.1), slot('hatch', 23.3, 0.05, -2.8, 1, 1.1), slot('hatch', 27.4, 0.05, 1.3, 2, 1.15),
  slot('window', 19.75, 1.1, 5, 1, 0.98), slot('window', 20.35, 1.1, -5, 1, 0.98), slot('window', 26.75, 1.1, 5.05, 2, 1.05), slot('window', 26.15, 1.1, -5.05, 2, 1.05), slot('window', 26.75, 3.5, 5.05, 2, 1), slot('window', 26.15, 3.5, -5.05, 2, 1),
  slot('rail', 21.5, 0.3, 0, 1, 1, 3.1), slot('rail', 29, 0.42, 0, 2, 1.25, 3.2),
  slot('post', 30.4, 3.1, 2.75, 2, 1.1), slot('post', 30, 3.35, -2.9, 2, 1.1),
  slot('earth', 24.4, 0, 0.5, 1, 1), slot('earth', 18.6, 0, 3.9, 0, 0.9), slot('earth', 25, 0, -4, 2, 1.1),
]
/** The bottles on the fence, for whoever has a shot to spare. */
export const BOTTLES: readonly Vec3[] = [-2.9, -2.3, -1.6, 1.5, 2.2, 2.8].map(dz => [24.3, 1.02, M + dz] as Vec3)
/** How large a trapdoor is: along the yard, and across it. */
export const HATCH = { long: 1.2, wide: 1.75, high: 0.26 }

export function range(b: Builder) {
  const { half: h, front: x0, counter, end } = RANGE, z = M, WOOD = '#5f4a44', TRIM = '#6b2f28', BLACK = '#17101a', OLD = '#4c3d3c', wide = h * 2
  // The shed: open to the street, and open the other way over the counter.
  const deep = 6, x = x0 + deep / 2
  for (const s of [-1, 1]) { b.wall([x, 0, z + s * h], [deep, 4, 0.2], WOOD); b.wall([x0 + 0.1, 0, z + s * (h - 1.1)], [0.2, 4, 2.2], WOOD); b.part('box', [x0 - 0.05, 0, z + s * (h - 2.2)], [0.3, 3.1, 0.24], TRIM, 'plank'); b.wall([x0 + deep - 0.1, 0, z + s * (h - 0.6)], [0.2, 4, 1.2], WOOD); b.part('box', [x0 + deep, 0, z + s * (h - 1.2)], [0.34, 4, 0.3], OLD, 'plank'); limb(b, [x0 + deep, 2.7, z + s * (h - 1.25)], [x0 + deep, 3.9, z + s * (h - 2.5)], 0.2, 0.2, OLD, 'plank') }
  b.part('box', [x0 + 0.1, 3.1, z], [0.24, 2.6, wide + 0.4], WOOD, 'plank'); b.part('box', [x0, 5.7, z], [0.5, 0.18, wide + 0.8], TRIM, 'plank'); for (const [dz, s] of [[-3.4, 1], [0, 1.5], [3.4, 1]] as const) { b.part('wedge', [x0 + 0.1, 5.86, z + dz], [2.9 * s, 1.8 * s, 0.24], WOOD, 'plank', { yaw: Math.PI / 2 }); b.part('tube', [x0 + 0.1, 5.8 + 1.8 * s, z + dz], [0.12, 0.9, 0.12], '#4a4648', 'iron', { top: 0.1 }) }
  horned(b, [x0 - 0.12, 6.75, z], 1.15, -Math.PI / 2)
  b.sign([x0 - 0.06, 4.95, z], -Math.PI / 2, 10.6, 1.5, 'SHOOTING GALLERY', 'board', 'THE DUSTWATER POP-UP RANGE')
  for (let i = 0; i <= 14; i++) for (const y of [4.05, 5.78]) if (y > 5 || i % 2) b.part('ball', [x0 - 0.14, y, z + (i / 14 - 0.5) * 11.2], [0.15, 0.15, 0.15], i % 3 ? '#ff5a2a' : '#ffc25a', 'glow')
  for (const s of [-1, 1]) b.lamp([x0 - 1, 4.6, z + s * 3], '#ff7a3a', 16)
  b.part('box', [x, 3.95, z], [deep, 0.14, wide], '#3e3134', 'plank'); b.part('box', [x, 0, z], [deep - 0.1, 0.03, wide - 0.2], '#6a5a55', 'plank'); b.part('box', [x0 - 1.1, 0, z], [2.2, 0.09, wide + 0.4], '#7c6654', 'plank')
  // What there is to be had, in the order it goes for you.
  ;['POP-UPS', 'MOVING CUTOUTS', 'BONUS ROUNDS', 'DARK MAGIC', 'NO REFUNDS'].forEach((text, i) => { b.part('box', [x0 - 0.04, 2.36 - i * 0.36, z - h + 1.1], [0.06, 0.31, 1.86], '#a5835f', 'plank', { tip: i % 2 ? 0.03 : -0.02 }); b.sign([x0 - 0.08, 2.515 - i * 0.36, z - h + 1.1], -Math.PI / 2, 1.8, 0.28, text, 'crate') })
  // The counter, and what somebody left on it.
  b.wall([counter + 0.3, 0, z], [0.6, 1, wide - 2.5], '#4c3a36'); b.part('box', [counter + 0.22, 1, z], [0.9, 0.08, wide - 2.3], '#8a6a4c', 'plank'); b.solid([counter + 0.7, 0, z], [0.2, 1.3, wide])
  for (let i = 0; i < 9; i++) b.part('ball', [counter + 0.68, 1.06, z + (i / 8 - 0.5) * 9.4], [0.06, 0.06, 0.06], '#ff3a22', 'glow')
  b.lantern([counter + 0.3, 1.36, z + 1.75], 13, 0); b.lantern([counter + 0.28, 1.36, z - 3.6], 12, 0); b.part('ball', [counter + 0.2, 1.08, z + 2.35], [0.24, 0.2, 0.26], '#d6ccb4'); b.part('box', [counter + 0.07, 1.08, z + 2.35], [0.1, 0.1, 0.15], '#d6ccb4'); for (const s of [-1, 1]) b.part('ball', [counter + 0.09, 1.17, z + 2.35 + s * 0.055], [0.05, 0.06, 0.06], BLACK)
  for (let i = 0; i < 6; i++) { b.part('tube', [counter + 0.12 + (i % 2) * 0.06, 1.08, z + 0.62 + i * 0.075], [0.055, 0.13, 0.055], '#9a2420'); b.part('tube', [counter + 0.12 + (i % 2) * 0.06, 1.08, z + 0.62 + i * 0.075], [0.06, 0.03, 0.06], '#c9a45a', 'iron') }
  // A rifle nobody has collected.
  const [rx, rz] = [counter + 0.2, z - 1.9]; b.part('box', [rx, 1.09, rz + 0.42], [0.05, 0.045, 0.42], '#5a3222', 'plank', { yaw: 0.12 }); b.part('box', [rx + 0.03, 1.09, rz + 0.12], [0.05, 0.07, 0.26], '#8a7a52', 'iron', { yaw: 0.12 }); b.part('tube', [rx + 0.07, 1.115 - 0.4, rz - 0.38], [0.035, 0.8, 0.035], '#4a4648', 'iron', { yaw: 0.12, tip: Math.PI / 2 })
  b.part('box', [RANGE.button[0], 1.07, RANGE.button[2]], [0.26, 0.07, 0.26], '#a08048', 'iron')
  for (const s of [-1, 1]) { b.lantern([counter - 0.9, 3.5, z + s * 3.6], 11); b.lantern([x0 - 0.7, 3, z + s * (h - 1.2)], 12, 0.2); b.part('box', [x0 - 0.34, 3.33, z + s * (h - 1.2)], [0.8, 0.05, 0.05], '#4a4648', 'iron'); b.lantern([counter + 1.5, 3.05, z + s * 3.2], 14, 0.8) }
  // Its name again on the way out, for whoever has forgotten where they are.
  b.part('box', [counter + 1.45, 2.92, z], [0.12, 0.72, 5], '#3a2a26', 'plank'); b.sign([counter + 1.37, 3.28, z], -Math.PI / 2, 4.8, 0.66, 'SHOOT THE CROOKED', 'board', 'SPARE THE STRAIGHT'); for (const s of [-1, 1]) chain(b, [counter + 1.45, 3.62, z + s * 2.2], [counter + 1.1, 4, z + s * 3], 0.03, 2)
  horned(b, [counter + 1.3, 4.35, z], 0.6, -Math.PI / 2)
  b.plan.folk.push({ id: 'hester', at: [counter - 0.7, 0, z + 5.1], yaw: -Math.PI / 2 - 0.5, says: ['I hold a writ and I tell no lies. Shoot the crooked, spare the straight.', 'Look at the eyes, then at what\'s in the hand. Never at the teeth.', 'The boards I paid for. What comes out of the ground I did not.'] })

  // The yard. What stands in it has not been let go of.
  for (const { how, at: [sx, sy, sz], row } of SLOTS) {
    if (how === 'hatch') {
      const { long, wide: w, high } = HATCH
      b.part('box', [sx + 0.2, 0, sz], [long, 0.035, w - 0.1], '#8a3208', 'glow'); for (const s of [-1, 1]) { b.part('box', [sx + 0.2 + s * long / 2, 0, sz], [0.13, high, w + 0.13], '#5b463c', 'plank'); b.part('box', [sx + 0.2, 0, sz + s * w / 2], [long, high * 0.92, 0.13], '#5b463c', 'plank') }
      for (const s of [-1, 1]) b.part('tube', [sx - 0.42, 0.13, sz + s * 0.5], [0.09, 0.07, 0.09], '#ffb84e', 'glow'); b.lamp([sx - 0.2, 0.75, sz], '#ff8a32', row === 2 ? 13 : 9)
    }
    // A shack, its window toward the counter, with only the dark inside.
    if (how === 'window' && sy < 2) {
      const s = Math.sign(sz - M), fx = sx - 0.35, tall = row === 2 ? 5.6 : 3.2, w = 3.1, face = (dy: number, high: number, dz: number, across: number, color = WOOD) => b.part('box', [fx, dy, sz + dz], [0.16, high, across], color, 'plank')
      b.part('box', [fx + 1.55, 0, sz + s * w / 2], [2.9, tall, 0.14], WOOD, 'plank'); b.part('box', [fx + 1.55, 0, sz - s * w / 2], [2.9, tall, 0.14], WOOD, 'plank'); b.part('box', [fx + 2.6, 0, sz], [0.1, tall, w], BLACK)
      for (const y of row === 2 ? [1.1, 3.5] : [1.1]) { for (const k of [-1, 1]) { face(y, 1.5, k * 1.175, 0.75); b.part('box', [fx - 0.1, y - 0.06, sz + k * 0.83], [0.14, 1.62, 0.13], TRIM, 'plank') } b.part('box', [fx - 0.16, y - 0.1, sz], [0.4, 0.1, 1.95], '#8a6a4c', 'plank'); b.part('box', [fx - 0.1, y + 1.5, sz], [0.16, 0.14, 1.9], TRIM, 'plank'); b.lamp([fx + 0.9, y + 1.2, sz], '#ff9a3c', 8); b.part('box', [fx + 1.5, y + 1.28, sz + s * 0.5], [0.12, 0.17, 0.12], '#ffb84e', 'glow') }
      face(0, 1.1, 0, w); if (row === 2) { face(2.6, 0.9, 0, w); face(5, 0.6, 0, w) } else face(2.6, 0.6, 0, w)
      b.part('wedge', [fx + 1.4, tall, sz], [w + 0.5, 1.7, 3.6], '#3d3a49', 'shingle', { yaw: Math.PI / 2, roll: s * 0.05 }); b.lantern([fx - 0.4, 2.45, sz - s * 1.45], 9, 0.25)
      // Signs of somebody else's making, in the wood.
      for (const [dy, dz, r] of [[0.55, 1, 0.5], [0.42, 0.86, -0.6], [0.7, 1.12, 0]] as const) b.part('box', [fx - 0.09, dy, sz + s * dz], [0.03, 0.3, 0.035], '#b06cff', 'glow', { tip: r })
    }
    if (how === 'rail') { const run = SLOTS.find(o => o.at[0] === sx)!.run! + 0.6; b.part('box', [sx - 0.16, 0, sz], [0.1, sy + 0.16, run * 2], '#5b463c', 'plank'); b.part('box', [sx + 0.12, 0, sz], [0.08, 0.1, run * 2], '#4a4648', 'iron'); for (const k of [-1, 1]) { b.part('box', [sx, 0, sz + k * run], [0.6, 0.62, 0.16], TRIM, 'plank'); b.part('ball', [sx - 0.1, 0.6, sz + k * run], [0.16, 0.16, 0.16], '#ff3a22', 'glow') } }
    // The two that were here before the fence. They only hold a target when it suits them.
    if (how === 'post') {
      const s = Math.sign(sz - M), top = sy + 1.9, arm = sy + 0.75
      limb(b, [sx + 0.25, 0, sz], [sx + 0.2, top, sz], 0.3, 0.2, '#3b2c2a', 'plank'); limb(b, [sx + 0.2, arm, sz - s * 2.6], [sx + 0.2, arm + 0.35, sz + s * 1.9], 0.18, 0.16, '#3b2c2a', 'plank')
      b.part('tube', [sx + 0.15, sy - 1.5, sz], [0.95, 2.4, 1.35], '#4a3a30', 'cloth', { top: 0.72 }); for (let i = 0; i < 7; i++) limb(b, [sx, sy - 1.3, sz + (i - 3) * 0.19], [sx - 0.1, sy - 2.1 - (i * 7 % 4) * 0.22, sz + (i - 3) * 0.24], 0.13, 0.02, '#4a3a30')
      for (const k of [-1, 1]) for (let i = 0; i < 5; i++) { const a = k * (0.7 + i * 0.36), y = arm + 0.14 + s * k * 0.08; limb(b, [sx + 0.1, y, sz + a], [sx + 0.05, y - 0.55 - (i * 5 % 3) * 0.28, sz + a + k * 0.1], 0.2, 0.02, '#4a3a30') }
      for (const [k, y] of [[-s, arm], [s, arm + 0.33]] as const) for (let i = 0; i < 4; i++) limb(b, [sx + 0.15, y, sz + k * (k === s ? 1.9 : 2.6)], [sx - 0.1, y - 0.35 - i * 0.12, sz + k * ((k === s ? 1.9 : 2.6) + 0.45 - i * 0.2)], 0.07, 0.01, '#a08a5a')
      b.part('ball', [sx - 0.02, top - 0.32, sz], [0.72, 0.78, 0.7], '#9a7a50', 'cloth'); for (const k of [-1, 1]) b.part('ball', [sx - 0.36, top + 0.06, sz + k * 0.15], [0.09, 0.1, 0.15], '#ff9a1e', 'glow'); for (let i = 0; i < 5; i++) b.part('box', [sx - 0.37, top - 0.17 + Math.abs(i - 2) * 0.035, sz + (i - 2) * 0.085], [0.05, 0.1, 0.045], '#ff9a1e', 'glow')
      b.part('tube', [sx, top + 0.32, sz], [1.5, 0.07, 1.5], '#2e2527', 'cloth', { roll: 0.12 }); b.part('tube', [sx + 0.05, top + 0.36, sz], [0.72, 0.75, 0.72], '#2e2527', 'cloth', { top: 0.35, roll: -0.18 }); b.lamp([sx - 1.6, sy - 0.4, sz], '#ff8a42', 9)
    }
  }
  // The gate in the middle of it, with the count over it.
  for (const s of [-1, 1]) { b.part('box', [25.5, 0, z + s * 3.6], [0.34, 7.9, 0.34], OLD, 'plank'); limb(b, [25.5, 5, z + s * 3.55], [25.5, 6.5, z + s * 2.2], 0.18, 0.18, OLD, 'plank'); b.lantern([25.3, 3.6, z + s * 3.25], 13, 0.4); b.part('box', [25.4, 3.86, z + s * 3.4], [0.07, 0.07, 0.5], '#4a4648', 'iron') }
  b.part('box', [25.45, 6.4, z], [0.16, 1.15, 6.9], '#2a1e20', 'plank'); for (const y of [6.32, 7.5]) b.part('box', [25.42, y, z], [0.3, 0.13, 7.6], TRIM, 'plank'); for (let i = 0; i <= 16; i++) for (const y of [6.32, 7.5]) b.part('ball', [25.22, y, z + (i / 16 - 0.5) * 6.6], [0.12, 0.12, 0.12], i % 2 ? '#ff5a2a' : '#ffc25a', 'glow')
  horned(b, [25.3, 8.4, z], 0.95, -Math.PI / 2); b.lamp([24.2, 6.6, z], '#ff9a4a', 9)
  b.part('box', [24.3, 0.94, z + 2.1], [0.16, 0.08, 1.9], '#6a4c38', 'plank'); b.part('box', [24.3, 0.94, z - 2.2], [0.16, 0.08, 1.9], '#6a4c38', 'plank'); for (const dz of [-3, -1.4, 1.3, 2.9]) b.part('box', [24.3, 0, z + dz], [0.12, 0.94, 0.12], '#6a4c38', 'plank')
  // Fences that lean, and what blew against them.
  for (const s of [-1, 1]) for (let i = 0; i < 30; i++) { const fx = counter + 1.4 + i * 0.62; if ((i * 7 + (s > 0 ? 3 : 0)) % 9 === 0) continue; b.part('box', [fx, -0.05, z + s * (h + 0.35)], [0.5, 1.5 + (i * 13 % 7) * 0.16, 0.08], i % 3 ? OLD : '#3e3336', 'plank', { roll: ((i * 5 % 7) - 3) * 0.035 }) }
  for (let i = 0; i < 24; i++) { const dz = (i / 23 - 0.5) * (wide + 1); b.part('box', [end, -0.05, z + dz], [0.09, 1.1 + (i * 11 % 6) * 0.17, 0.42], i % 4 ? OLD : '#3e3336', 'plank', { tip: ((i * 5 % 7) - 3) * 0.04 }) }
  b.wheel([18.4, 0.85, z + 6], 1.8, 0.25); b.wheel([22.6, 0.6, z - 6.05], 1.3, -0.2); b.barrel(16, z - 5.4); b.barrel(16.4, z + 5.3); b.skull(18.9, z - 3.6, 0.9, -1.8); b.skull(28, z - 1.6, 1, -1.3)
  for (const [rx, dz] of [[16.2, 3.8], [18.3, -4.6], [21, 3.9], [22, -4.3], [27.6, 3.4], [28, -3.6], [31, 0.8], [31, -1.9], [19.2, -1.6], [22.2, 1], [26.6, -2.2], [16.1, 0.3]] as const) b.reeds(rx, z + dz, 8, 0.4, 0.8)
  // Behind it all a moon on a frame, with the town cut out of black board in front of it.
  const { at: [mx, my, mz], wide: mw } = RANGE.moon
  b.part('tube', [mx + 0.3, my - 0.05, mz], [mw + 0.5, 0.1, mw + 0.5], '#5a1c10', 'glow', { roll: Math.PI / 2 }); b.part('tube', [mx, my - 0.05, mz], [mw, 0.1, mw], '#f0912e', 'glow', { roll: Math.PI / 2 }); for (const [dy, dz, r] of [[1.9, 1.6, 1.7], [-0.6, -2.4, 1.3], [2.6, -1.6, 0.8], [0.2, 2.9, 0.9]] as const) b.part('tube', [mx - 0.12, my + dy - 0.05, mz + dz], [r, 0.1, r], '#dc7a22', 'glow', { roll: Math.PI / 2 })
  for (const s of [-1, 1]) limb(b, [mx + 0.6, 0, mz + s * 3.2], [mx + 0.4, my, mz + s * 2.6], 0.3, 0.24, OLD, 'plank'); b.lamp([mx - 3, 5, mz], '#ff8a32', 40)
  const flat = (dz: number, y: number, w: number, high: number) => b.part('box', [33.3, y, z + dz], [0.08, high, w], BLACK), peak = (dz: number, y: number, w: number, high: number) => b.part('wedge', [33.3, y, z + dz], [w, high, 0.08], BLACK, 'plain', { yaw: Math.PI / 2 })
  flat(0, 0, 17, 2.6); for (const [dz, w, y] of [[5.4, 6, 1], [-5.6, 7, 1.3], [-0.4, 4, 0.35]] as const) peak(dz, 2.6, w, y)
  // Chapel, windmill, tank, and houses that lean.
  flat(-3.6, 2.6, 1.7, 2.6); peak(-3.6, 5.2, 1.9, 1.5); flat(-4.7, 2.6, 0.9, 3.8); peak(-4.7, 6.4, 1.1, 2.6); flat(-4.7, 9, 0.07, 0.8); flat(-4.7, 9.4, 0.5, 0.07); flat(3.4, 2.6, 0.22, 4.2); for (let i = 0; i < 4; i++) b.part('box', [33.25, 6.8 - 1.4, z + 3.4], [0.06, 2.8, 0.26], BLACK, 'plain', { tip: i * Math.PI / 4 + 0.2 })
  for (const k of [-0.7, 0.7]) flat(6 + k, 2.6, 0.14, 2.6); flat(6, 5.2, 2, 1.7); peak(6, 6.9, 2.2, 0.8); flat(2, 2.6, 1.1, 0.9); peak(2, 3.5, 1.4, 0.9); flat(-7, 2.6, 2, 2.9); peak(-7, 5.5, 2.3, 1.6); for (const [dz, y] of [[-3.6, 3.4], [2, 2.75], [-7.2, 4], [-4.7, 5.2]] as const) b.part('box', [33.24, y, z + dz], [0.06, 0.55, 0.3], '#ff7a2a', 'glow')
  b.solid([(counter + end) / 2 + 2, 0, z - h - 0.4], [end - counter + 3, 4, 0.3]); b.solid([(counter + end) / 2 + 2, 0, z + h + 0.4], [end - counter + 3, 4, 0.3]); b.solid([end + 0.3, 0, z], [0.6, 5, wide + 2])
}

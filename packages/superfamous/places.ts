// Three places at the edge of the city made for a fight (owner direction
// 2026-12-22): a cemetery whose famous dead get up, a laboratory whose accidents
// got out, and a zoo with uninvited visitors, where the animals are not to be
// hurt. They stand outside the blocks, one at the end of each avenue but the
// north one, and are apart from the city's own plan, which the Blender set is made of.
import { Builder } from './plan.ts'
import type { Lamp, Panel, Part, Solid, Vec3 } from './plan.ts'

export type PlaceId = 'graves' | 'lab' | 'zoo'
/** `cell` is a row of the places' own sheet, or an epitaph on it. */
export type PlaceSign = Panel & { cell: { sign: number } | { words: number } }
export type Place = {
  id: PlaceId; name: string; line: string
  parts: Part[]; solids: Solid[]; lamps: Lamp[]; signs: PlaceSign[]
  /** The ground it covers, x and z. */
  min: [number, number]; max: [number, number]
  /** Where a visitor comes in, feet, and what they face. */
  gate: Vec3; face: Vec3
  /** Where trouble comes from, feet. */
  spots: Vec3[]
}
export const PLACE_IDS = ['graves', 'lab', 'zoo'] as const
export const EPITAPHS = ['HE HAD NOTES', 'CANCELLED', 'TOLD YOU I WAS FAMOUS', '1.2M FOLLOWERS. 3 CAME.', 'BACK FOR THE SEQUEL', 'LOVED. MOSTLY BY HIMSELF.', 'NO PHOTOS', 'WORLD\'S OKAYEST VILLAIN'] as const
const EAST = Math.PI / 2, WEST = -Math.PI / 2, IRON = '#2a2140', GOLD = '#e8b858'

/** Two pillars, a board across them with the name on both sides, and room to walk in underneath. */
function gateway(b: Builder, signs: PlaceSign[], sign: number, at: Vec3, yaw: number, wide: number, pillar: string, board: string, look: Part['look']) {
  const [x, , z] = at, along: [number, number] = [Math.round(Math.abs(Math.cos(yaw))), Math.round(Math.abs(Math.sin(yaw)))], ox = Math.sin(yaw), oz = Math.cos(yaw)
  for (const s of [-1, 1]) {
    b.wall([x + along[0] * s * wide / 2, 0, z + along[1] * s * wide / 2], [1.3, 5.4, 1.3], pillar, look)
    b.part('ball', [x + along[0] * s * wide / 2, 7.6, z + along[1] * s * wide / 2], [1, 1, 1], '#ffd9a0', 'glow')
  }
  const long = wide + 1.6, tall = long / 4 * 0.94
  b.part('box', [x, 5.2, z], along[0] ? [long + 0.3, tall + 0.3, 0.5] : [0.5, tall + 0.3, long + 0.3], board)
  b.solid([x, 5.2, z], along[0] ? [long, tall, 0.5] : [0.5, tall, long])
  for (const s of [1, -1]) signs.push({ at: [x + ox * s * 0.3, 5.35 + tall / 2, z + oz * s * 0.3], yaw: s > 0 ? yaw : yaw + Math.PI, width: long, height: tall, cell: { sign } })
  b.lamp([x + ox * 2, 5, z + oz * 2], '#ffd9a0', 14)
}
/** Railings from here to there, along one axis. */
function railings(b: Builder, from: [number, number], to: [number, number], color: string, high = 1.7) {
  const dx = to[0] - from[0], dz = to[1] - from[1], long = Math.hypot(dx, dz), n = Math.max(1, Math.round(long / 1.6)), mid: Vec3 = [(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2], size = (h: number, w: number): Vec3 => dx ? [long, h, w] : [w, h, long]
  for (let i = 0; i <= n; i++) {
    const x = from[0] + dx * i / n, z = from[1] + dz * i / n
    // At a corner, the perpendicular span already has this post.
    if ((i === 0 || i === n) && b.plan.parts.some(p => p.shape === 'box' && Math.abs(p.at[0] - x) < 1e-6 && p.at[1] === 0 && Math.abs(p.at[2] - z) < 1e-6 && p.size[0] === 0.14 && p.size[2] === 0.14 && p.color === color)) continue
    b.part('box', [x, 0, z], [0.14, high + (i % 2 ? 0 : 0.3), 0.14], color)
  }
  // Stop each rail inside its end posts so perpendicular rails never share a top face.
  for (const y of [0.35, high - 0.25]) b.part('box', [mid[0], y, mid[2]], dx ? [long - 0.12, 0.09, 0.09] : [0.09, 0.09, long - 0.12], color)
  b.solid(mid, size(high, 0.2))
}

function graves(): Place {
  const b = new Builder(), signs: PlaceSign[] = [], spots: Vec3[] = [], [x0, x1, half] = [-139, -112, 26], mid = (x0 + x1) / 2
  b.part('box', [mid, 0, 0], [x1 - x0, 0.05, half * 2], '#3d6b4c')
  b.part('box', [mid + 1, 0, 0], [x1 - x0 - 4, 0.08, 4.4], '#a596ad'); b.part('box', [-124, 0, 0], [3.2, 0.09, 44], '#a596ad')
  for (const s of [-1, 1]) { railings(b, [x1, s * 5], [x1, s * half], IRON); railings(b, [x0, s * half], [x1, s * half], IRON) }
  gateway(b, signs, 0, [x1, 0, 0], EAST, 9, '#6a5a7c', IRON, 'brick')
  let n = 0
  for (const x of [-117.5, -121, -127.4, -131]) for (let z = -22; z <= 22; z += 4.4) {
    if (Math.abs(z) < 4 || b.rnd() < 0.12) continue
    const px = x + b.rnd(-0.4, 0.4), pz = z + b.rnd(-0.5, 0.5), roll = b.rnd(-0.09, 0.09), stone = b.pick(['#b9acc4', '#a79bb8', '#cbbccb']), kind = n % 5
    // The dead lie to the east of their stones, and come up there.
    spots.push([px + 1.5, 0, pz])
    b.part('box', [px + 1.5, 0, pz], [2.1, 0.13, 1.05], '#4a3448')
    b.solid([px, 0, pz], [0.4, 1.3, 1.1])
    if (kind === 4) { b.part('box', [px, 0, pz], [0.7, 0.7, 0.9], stone); b.part('ball', [px, 0.7, pz], [0.75, 0.95, 0.75], GOLD); b.part('box', [px + 0.3, 1.1, pz], [0.2, 0.14, 0.62], '#120626') } else {
      b.part('box', [px, 0, pz], [0.3, 1.05, 1.05], stone, 'plain', { tip: roll })
      if (kind % 2) b.part('ball', [px, 0.7, pz], [0.3, 0.7, 1.05], stone); else b.part('wedge', [px, 1.05, pz], [1.05, 0.35, 0.3], stone, 'plain', { yaw: EAST })
      signs.push({ at: [px + 0.19, 0.68, pz], yaw: EAST, width: 0.96, height: 0.48, cell: { words: n % EPITAPHS.length } })
    }
    n++
  }
  // The family vault of somebody who planned ahead: a marquee, a red carpet and a star on top.
  const vx = -135, stone = '#d8cbdc'
  b.wall([vx, 0, 0], [6, 5, 8], stone, 'brick'); b.part('box', [vx, 5, 0], [6.8, 0.5, 9], GOLD)
  b.part('wedge', [vx, 5.5, 0], [9, 1.9, 6.8], stone, 'plain', { yaw: EAST }); b.solid([vx, 5.5, 0], [5, 1.4, 6])
  for (const s of [-1, 1]) for (const t of [1.6, 3.4]) b.part('tube', [vx + 3.7, 0, s * t], [0.6, 5, 0.6], '#f1e6f0', 'plain', { top: 0.85 })
  b.part('box', [vx + 3.02, 0, 0], [0.1, 3.3, 2.1], '#120626'); b.part('box', [vx + 6, 0, 0], [6, 0.11, 1.8], '#c02a4a')
  for (let i = 0; i < 5; i++) b.part('cone', [vx + 2.2, 8.1 + Math.cos(i * 1.257) * 0.75, Math.sin(i * 1.257) * 0.75], [0.35, 1, 0.55], '#ffd23f', 'glow', { top: 0, tip: i * 1.257 })
  spots.push([vx + 4.6, 0, 0])
  for (const [x, z, s] of [[-137, -20, 1.2], [-114.5, 21, 1], [-137, 21, 1.1], [-124, -24, 0.9]] as const) {
    b.part('tube', [x, 0, z], [0.6 * s, 3.4 * s, 0.6 * s], '#3a2a40', 'plain', { top: 0.5 }); b.solid([x, 0, z], [0.5, 3, 0.5])
    for (let i = 0; i < 6; i++) { const a = i * 1.1 + x; b.part('tube', [x + Math.sin(a) * 0.75 * s, (2 + i * 0.32) * s, z + Math.cos(a) * 0.75 * s], [0.18 * s, 1.9 * s, 0.18 * s], '#3a2a40', 'plain', { yaw: a, tip: 0.9, top: 0.3 }) }
  }
  for (const [x, z] of [[-115.5, 4], [-115.5, -4], [-122, 14], [-122, -14], [-130, 5], [-130, -5]] as const) { b.part('box', [x, 0, z], [0.16, 1.7, 0.16], IRON); b.part('ball', [x, 1.6, z], [0.5, 0.6, 0.5], '#8dff9a', 'glow'); b.lamp([x, 1.9, z], '#6dff8a', 12) }
  return { id: 'graves', name: 'FAMOUS LAST WORDS', line: 'A cemetery with a waiting list', parts: b.plan.parts, solids: b.plan.solids, lamps: b.plan.lamps, signs, min: [x0, -half], max: [x1, half], gate: [-108.5, 0, 0], face: [-1, 0, 0], spots }
}

function lab(): Place {
  const b = new Builder(), signs: PlaceSign[] = [], spots: Vec3[] = [], [x0, x1, z0, z1] = [112, 137, -30, 22], mid = (x0 + x1) / 2, mz = (z0 + z1) / 2, WHITE = '#e4f0f2', SLIME = '#a4ff4a'
  b.part('box', [mid, 0, mz], [x1 - x0, 0.05, z1 - z0], '#aebfc9')
  for (let z = z0 + 4; z < z1; z += 8) b.part('box', [mid, 0, z], [x1 - x0, 0.07, 0.14], '#8fa3b0')
  // Yellow and black, for all the good it did.
  for (let i = 0; i < 17; i++) b.part('box', [x0 + 0.5, 0, z0 + 1.5 + i * 3.06], [0.9, 0.08, 1.5], i % 2 ? '#ffd23f' : '#2a2140')
  for (const [from, to] of [[z0, -5], [5, z1]] as const) railings(b, [x0, from], [x0, to], '#7a8c9c', 2)
  for (const z of [z0, z1]) railings(b, [x0, z], [x1, z], '#7a8c9c', 2)
  gateway(b, signs, 1, [x0, 0, 0], WEST, 9, '#5fd8dc', '#103a4a', 'shutter')
  // The building, and the hole that something left in it.
  const wx = x1 - 3
  for (const [a, c] of [[z0 + 2, -7.5], [0.5, z1 - 2]] as const) { b.wall([wx, 0, (a + c) / 2], [6, 10, c - a], WHITE, 'glass'); b.part('box', [wx, 10, (a + c) / 2], [6.6, 0.5, c - a + 0.6], '#5fd8dc', 'glow') }
  b.wall([wx, 6.5, -3.5], [6, 3.5, 8], WHITE); b.part('box', [wx, 10, -3.5], [6.6, 0.5, 8], '#5fd8dc', 'glow')
  b.part('box', [wx + 2.6, 0, -3.5], [0.3, 6.5, 8], SLIME, 'glow'); b.lamp([wx - 4, 3, -3.5], SLIME, 60)
  for (let i = 0; i < 12; i++) b.part('wedge', [wx - 3 + b.rnd(-0.3, 0.3), b.rnd(0, 5.8), i % 2 ? -7.6 + b.rnd(0, 0.6) : 0.6 - b.rnd(0, 0.6)], [b.rnd(0.6, 1.4), b.rnd(0.7, 1.5), 0.5], WHITE, 'plain', { yaw: b.rnd(0, 3), roll: b.rnd(-1, 1) })
  for (let i = 0; i < 7; i++) { const x = wx - 5 - b.rnd(0, 4), z = -3.5 + b.rnd(-5, 5); b.part('box', [x, 0, z], [b.rnd(0.4, 1.2), b.rnd(0.3, 0.7), b.rnd(0.4, 1)], WHITE, 'plain', { yaw: b.rnd(0, 3) }) }
  spots.push([wx - 4, 0, -3.5], [wx - 4.6, 0, -5.5], [wx - 4.6, 0, -1.5])
  // Tanks, each with somebody in it who would like a word.
  for (const [x, z, whole] of [[127.5, -24, 1], [127.5, -17, 0], [127.5, 8, 1], [127.5, 15, 0], [119, -26.5, 1], [119, 18.5, 0]] as const) {
    b.part('tube', [x, 0, z], [2.7, 0.7, 2.7], '#53687a'); b.solid([x, 0, z], [2.2, whole ? 4.6 : 1.4, 2.2])
    b.part('tube', [x, 0.7, z], [2.2, whole ? 3 : 0.7, 2.2], whole ? '#6fe05a' : SLIME, 'glow'); b.lamp([x, 2, z], SLIME, 16)
    if (whole) { b.part('tube', [x, 3.7, z], [2.7, 0.9, 2.7], '#53687a'); b.part('ball', [x, 1.2, z], [1.9, 1.8, 1.9], '#2d6a3a'); for (const s of [-1, 1]) b.part('ball', [x - 0.95, 2.1, z + s * 0.35], [0.5, 0.55, 0.5], '#ffffff', 'glow') } else b.part('tube', [x + 1.8, 0, z + 1], [4, 0.09, 3.2], SLIME, 'glow')
    spots.push([x - 2.4, 0, z + (z > 0 ? -1.6 : 1.6)])
  }
  for (const [x, z, w] of [[117, -13, 2.4], [122, 11.5, 2.2], [123.5, -10.5, 1.4], [116.5, 10, 1.4], [120.5, 2.8, 1.5]] as const) { b.wall([x, 0, z], [w, 1.2, 1.5], b.pick(['#ff9a3b', '#5c8dff', '#ffd23f']), 'shutter'); if (w > 2) b.wall([x + 0.3, 1.2, z], [1.2, 1, 1.2], '#ffffff', 'shutter') }
  for (const z of [-20.5, 11.5]) { b.part('tube', [wx - 3.3, 7.4, z], [0.6, 6, 0.6], '#53687a', 'plain', { roll: Math.PI / 2 }); b.part('tube', [wx - 6.1, 4.4, z], [0.6, 3.4, 0.6], '#53687a') }
  b.part('tube', [wx, 10.5, 14], [2.6, 8, 2.6], '#ff5a52', 'plain', { top: 0.7 }); b.part('ball', [wx, 18, 14], [2.6, 2.2, 2.6], SLIME, 'glow'); b.lamp([wx, 18, 14], SLIME, 60)
  b.part('ball', [wx, 10.4, -18], [6, 5, 6], '#5fd8dc', 'glass')
  // Last week's accident is still going on: a tear, with somebody else's desert running out of it (packages/wasteland/rift.ts).
  for (const [dx, dz, w, h] of [[0.4, 0, 3.6, 0.34], [-1.4, 0.5, 3, 0.2], [-0.6, -1.5, 2, 0.24], [-2.9, -0.3, 1.8, 0.1], [-2.2, 1.8, 1.3, 0.1]] as const) b.part('ball', [wx - 0.6 + dx, -h / 2, -3.5 + dz], [w, h, w * 0.8], '#c8743c')
  for (const s of [-1, 1]) {
    // What was meant to hold it.
    const z = -3.5 + s * 2.55
    b.part('box', [wx - 0.9, 0, z], [1, 0.5, 0.8], '#53687a', 'shutter'); b.part('tube', [wx - 0.9, 0.5, z], [0.42, 3.1, 0.42], '#c8743c', 'plate', { roll: s * 0.09 }); b.solid([wx - 0.9, 0, z], [1, 3.4, 0.8])
    for (const y of [1, 1.7, 2.4, 3.1]) b.part('ring', [wx - 0.9 - s * (y - 1) * 0.09, y, z], [0.72, 0.14, 0], y === 1.7 && s > 0 ? '#2a2140' : '#ffb14a', y === 1.7 && s > 0 ? 'plain' : 'glow')
    b.part('ball', [wx - 1.2, 3.5, z], [0.6, 0.6, 0.6], '#c46bff', 'glow'); b.part('tube', [wx - 2.4, 0.06, z + s * 0.2], [0.12, 2.6, 0.12], '#2a2140', 'plain', { roll: Math.PI / 2, yaw: s * 0.3 })
    b.part('cone', [wx - 4, 0, -3.5 + s * 2.6], [0.45, 0.8, 0.45], '#ff7a2b', 'plain', { top: 0.12 })
  }
  b.lamp([wx - 1.6, 1.8, -3.5], '#ff9a4a', 40); b.lamp([wx - 3.4, 0.7, -3.5], '#ffb060', 14)
  return { id: 'lab', name: 'ACCIDENT LABS', line: 'Origins while you wait', parts: b.plan.parts, solids: b.plan.solids, lamps: b.plan.lamps, signs, min: [x0, z0], max: [x1, z1], gate: [108.5, 0, 0], face: [1, 0, 0], spots }
}

function zoo(): Place {
  const b = new Builder(), signs: PlaceSign[] = [], spots: Vec3[] = [], [half, z0, z1] = [35, -146, -112], mz = (z0 + z1) / 2, HEDGE = '#3f9a5a', ROCK = '#a08aa0'
  b.part('box', [0, 0, mz], [half * 2, 0.05, z1 - z0], '#e6c890')
  for (const [x, z, w, d, c] of [[-23, -121, 18, 12, '#7fc46a'], [23, -121, 18, 12, '#c9dff0'], [-23, -138, 18, 12, '#d8b46a'], [23, -138, 18, 12, '#7fc46a']] as const) {
    b.part('box', [x, 0, z], [w, 0.08, d], c)
    // Every pen has lost the side that faces the middle.
    const inner = x < 0 ? x + w / 2 : x - w / 2, outer = x < 0 ? x - w / 2 : x + w / 2
    for (const s of [-1, 1]) b.wall([x, 0, z + s * d / 2], [w, 0.95, 0.7], HEDGE)
    b.wall([outer, 0, z], [0.7, 0.95, d], HEDGE)
    for (const s of [-1, 1]) b.wall([inner, 0, z + s * (d / 2 - 1.2)], [0.7, 0.95, 2.4], HEDGE)
    // Give each loose slat its own strip instead of letting three rotated boxes collide.
    for (let i = 0; i < 3; i++) b.part('box', [inner + b.rnd(-1.4, 1.4), 0, z + (i - 1) * 2.4 + b.rnd(-0.1, 0.1)], [0.16, 0.14, 1.9], '#8a5a3a', 'plain', { yaw: b.rnd(0, 3) })
  }
  b.part('tube', [27, 0, -121], [7, 0.12, 6], '#4fc4f0', 'glow'); b.part('ball', [20, -0.7, -117.5], [4, 3.2, 3], '#f2fbff'); b.solid([20, 0, -117.5], [3, 2, 2.2])
  for (const [x, z, s] of [[-29, -141, 1.3], [-18, -142, 0.9], [28, -141, 1.1]] as const) { b.part('ball', [x, -0.6 * s, z], [4 * s, 3.4 * s, 3.2 * s], ROCK, 'plain', { yaw: x }); b.solid([x, 0, z], [3 * s, 2.2 * s, 2.4 * s]) }
  for (const [x, z] of [[-12, -115], [12, -115], [-12, -143], [12, -143], [-33, -129.5], [33, -129.5]] as const) {
    b.part('tube', [x, 0, z], [0.5, 4.6, 0.5], '#a5764a', 'plain', { top: 0.7, roll: 0.05 }); b.solid([x, 0, z], [0.4, 4.4, 0.4])
    for (let i = 0; i < 7; i++) { const a = i * 0.898; b.part('box', [x + Math.sin(a) * 1.05 - 0.2, 4.45, z + Math.cos(a) * 1.05], [0.5, 0.08, 2.3], i % 2 ? '#4fb86a' : '#3f9a5a', 'plain', { yaw: a, tip: 0.35 }) }
  }
  // A fountain with a seal who balances fame, in the middle of everything.
  b.part('tube', [0, 0, mz], [5.4, 0.7, 5.4], '#f0e2d0'); b.part('tube', [0, 0.7, mz], [4.8, 0.06, 4.8], '#4fc4f0', 'glow'); b.solid([0, 0, mz], [4.6, 0.75, 4.6])
  b.part('ball', [0, 0.6, mz], [1.2, 2.2, 1.4], '#6a6f90'); b.part('ball', [0, 2.3, mz + 0.2], [0.8, 0.8, 0.9], '#6a6f90'); b.part('ball', [0, 3.05, mz + 0.4], [0.9, 0.9, 0.9], '#ff5fa2', 'glow'); b.solid([0, 0.7, mz], [1, 2.6, 1])
  // Tickets, please.
  b.wall([9, 0, -114.4], [3, 2.8, 2.4], '#ff9a5a'); b.part('box', [9, 1.2, -113.15], [2, 1, 0.1], '#120626'); b.part('cone', [9, 2.8, -114.4], [4.6, 1.3, 4.6], '#ffd23f', 'plain', { top: 0.05 })
  for (const s of [-1, 1]) railings(b, [s * 5.4, z1], [s * half, z1], '#8a5a3a', 1.5)
  for (const s of [-1, 1]) railings(b, [s * half, z0], [s * half, z1], '#8a5a3a', 1.5)
  gateway(b, signs, 2, [0, 0, z1], 0, 9.4, '#7fc46a', '#6a3a1a', 'plain')
  for (const s of [-1, 1]) { b.part('ball', [s * 4.7, 8.2, z1], [1.5, 1.4, 1.3], '#ffb04a'); for (const t of [-1, 1]) b.part('ball', [s * 4.7 + t * 0.5, 9.3, z1], [0.5, 0.5, 0.3], '#ffb04a') }
  for (const x of [-30, -20, -9, 9, 20, 30]) spots.push([x, 0, -129.5])
  spots.push([-7, 0, -141], [7, 0, -141], [-6, 0, -121], [6, 0, -121])
  for (const [x, z] of [[-7, -117], [7, -117], [-7, -140], [7, -140], [-20, -129.5], [20, -129.5]] as const) { b.part('box', [x, 0, z], [0.16, 2.6, 0.16], '#8a5a3a'); b.part('ball', [x, 2.5, z], [0.6, 0.6, 0.6], '#ffe0a0', 'glow'); b.lamp([x, 2.8, z], '#ffd9a0', 14) }
  return { id: 'zoo', name: 'THE BIOLOGICAL MENAGERIE', line: 'Some of these are staff', parts: b.plan.parts, solids: b.plan.solids, lamps: b.plan.lamps, signs, min: [-half, z0], max: [half, z1], gate: [0, 0, -108.5], face: [0, 0, -1], spots }
}

export function places(): Place[] { return [graves(), lab(), zoo()] }
/** The place somebody is in, or within `near` metres of. */
export function placeAt(list: readonly Place[], x: number, z: number, near = 0): Place | null {
  return list.find(p => x > p.min[0] - near && x < p.max[0] + near && z > p.min[1] - near && z < p.max[1] + near) ?? null
}

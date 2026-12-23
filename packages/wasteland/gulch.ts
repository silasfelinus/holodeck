// Boot Hill: the ground of the weird west shooter (owner direction 2026-12-23: "a
// weird west cover shooter"), east out of the end of the street. Three stretches,
// each shut off from the next by a barricade that comes down when it is quiet. What
// is behind a barrel is behind a barrel for everybody: shootout.ts asks this list and
// nothing else. The same metres as the town's plan.
import { chain, crypt, ruin, weeper } from './gothic.ts'
import type { Builder } from './plan.ts'
import type { Vec3 } from './cast.ts'

export type CoverKind = 'barrels' | 'crates' | 'tomb' | 'coffins' | 'rock' | 'wagon' | 'trough' | 'tonic'
/** `at` is the middle of its foot. A tonic barrel can be shot, and does not take it well. */
export type Cover = { kind: CoverKind; at: Vec3; size: Vec3; id: number }
export type Spot = { at: Vec3; /** Up out of the ground, or from behind something. */ grave?: true }
export type Stretch = { name: string; from: number; to: number; spots: readonly Spot[]; /** How many come, by who they are, and how many at once. */ gang: Readonly<Partial<Record<Foe, number>>>; atOnce: number; boss?: true }
export type Foe = 'slinger' | 'mutant' | 'ghoul' | 'bones' | 'wisp'
/** Runs along x; `mid` is its middle line and `half` the room to either side. */
export const GULCH = { mid: 39, half: 8.4, from: 14, to: 81, keep: [11, 26, 85, 53] as const, /** Walking past here begins it. */ line: 16.5, gates: [36, 57.5] as const, gap: 2.7 }

const M = GULCH.mid
const COVERS: readonly [CoverKind, number, number, Vec3][] = [
  // Yours, one after another, and theirs, facing you.
  ['barrels', 19.2, M - 2.6, [0.75, 0.98, 2.2]], ['trough', 19.4, M + 2.8, [0.8, 0.86, 2.3]], ['crates', 24.4, M + 0.4, [0.85, 1.05, 1.9]], ['tonic', 27.6, M - 3.4, [0.7, 0.95, 0.7]],
  ['rock', 29, M + 4.8, [1.2, 1.15, 2]], ['barrels', 30.4, M - 5.4, [0.75, 0.98, 1.5]], ['crates', 32, M - 0.6, [0.85, 1.05, 1.7]], ['rock', 33.4, M + 2.6, [1.1, 1.05, 1.5]], ['tonic', 32.4, M + 5.9, [0.7, 0.95, 0.7]],
  ['tomb', 39, M - 2.4, [0.42, 1.18, 1.25]], ['tomb', 39.2, M + 2.2, [0.42, 1.18, 1.25]], ['coffins', 43.2, M - 0.4, [0.8, 1.02, 2.2]], ['tomb', 45, M + 4.6, [0.42, 1.25, 1.3]], ['tonic', 47, M + 1.6, [0.7, 0.95, 0.7]],
  ['tomb', 49.4, M - 4.6, [0.42, 1.18, 1.3]], ['tomb', 50.6, M - 1.2, [0.42, 1.3, 1.35]], ['tomb', 51.2, M + 3.2, [0.42, 1.18, 1.3]], ['rock', 54, M + 0.8, [1.2, 1.1, 1.7]], ['tonic', 53.2, M - 5.2, [0.7, 0.95, 0.7]],
  ['wagon', 60.6, M - 2.8, [1, 1.12, 2.8]], ['barrels', 60.8, M + 3, [0.75, 0.98, 1.6]], ['rock', 65.2, M + 0.2, [1.1, 1.05, 2]], ['tonic', 67.4, M - 4.8, [0.7, 0.95, 0.7]], ['tonic', 68.4, M + 4.6, [0.7, 0.95, 0.7]],
  ['crates', 71, M - 5.6, [0.85, 1.05, 1.6]], ['rock', 71.4, M + 5.8, [1.1, 1.1, 1.6]], ['coffins', 73.6, M - 2.2, [0.8, 1.1, 2.4]], ['coffins', 73.8, M + 2.2, [0.8, 1.1, 2.4]],
]
export const COVER: readonly Cover[] = COVERS.map(([kind, x, z, size], id) => ({ kind, id, at: [x, 0, z], size }))
const behind = (id: number, side = 0): Spot => { const { at, size } = COVER[id]!; return { at: [at[0] + size[0] / 2 + 0.55, 0, at[2] + side] } }
const grave = (x: number, z: number): Spot => ({ at: [x, 0, M + z], grave: true })
export const STRETCHES: readonly Stretch[] = [
  { name: 'The wash', from: GULCH.line, to: GULCH.gates[0], atOnce: 3, gang: { slinger: 5, mutant: 3 }, spots: [behind(4), behind(5), behind(6, -0.3), behind(7), { at: [34.6, 0, M - 3.4] }] },
  { name: 'Boot Hill', from: GULCH.gates[0], to: GULCH.gates[1], atOnce: 4, gang: { ghoul: 5, slinger: 4, bones: 2, wisp: 1 }, spots: [grave(46.4, -3), grave(47.6, 5.4), grave(48.6, 0.4), grave(52.6, -3), grave(52.9, 5.6), behind(14), behind(15), behind(16), behind(17)] },
  { name: 'The dry well', from: GULCH.gates[1], to: GULCH.to, atOnce: 4, gang: { mutant: 4, bones: 2, slinger: 3, ghoul: 1 }, boss: true, spots: [behind(24), behind(25), behind(26), behind(27), grave(69.6, -1.6), grave(69.9, 2.6), { at: [77.5, 0, M] }] },
]
/** Where the Marshal stands, once it comes to that. */
export const MARSHAL_SPOTS: readonly Vec3[] = [[74.9, 0, M - 2.2], [75.1, 0, M + 2.2], [77.6, 0, M]]

/** What anybody can see and bump into there. */
export function gulch(b: Builder) {
  const { mid, half, from, to, gates, gap } = GULCH, stone = ['#5a4c50', '#4e4248', '#665a5a', '#453c44']
  for (const s of [-1, 1]) {
    for (let x = from + 1; x < to + 3; x += 3.6) {
      const pinch = gates.some(g => Math.abs(x - g) < 2) ? -2.4 : 0, z = mid + s * (half + 2.3 + pinch), big = b.rnd(5, 7), high = b.rnd(3.6, 6.4)
      b.part('rock', [x, -0.4, z + s * 0.6], [big, high, big * 0.95], b.pick(stone), 'rock', { yaw: b.rnd(0, 6) }); b.part('rock', [x + 1.5, -0.3, z - s * 1.5], [b.rnd(1.2, 2.2), b.rnd(0.8, 1.8), b.rnd(1, 2)], b.pick(stone), 'rock', { yaw: b.rnd(0, 6) })
    }
    b.solid([(from + to) / 2, 0, mid + s * (half + 1.2)], [to - from + 4, 5, 2])
    // Where a barricade stands the walls come in.
    for (const g of gates) { b.part('rock', [g, -0.3, mid + s * (gap + 2.8)], [4.6, b.rnd(3.4, 4.4), 6.2], b.pick(stone), 'rock', { yaw: b.rnd(0, 0.4) }); b.solid([g, 0, mid + s * (gap + 3.6)], [2.6, 4, 7]) }
    b.part('box', [from + 0.4, 0, mid + s * 3.4], [0.36, 4.6, 0.36], '#7d5a43', 'plank'); b.solid([from + 0.4, 0, mid + s * 3.4], [0.36, 4.4, 0.36]); b.part('tube', [from + 0.4, 0, mid + s * 5.6], [4.6, 3.4, 4.2], '#4e4248', 'rock', { top: 0.6 }); b.solid([from + 0.4, 0, mid + s * 6.4], [3, 4, 5]); b.lantern([from + 0.1, 3.4, mid + s * 3.1], 12, 0)
  }
  b.part('box', [from + 0.4, 4.2, mid], [0.3, 0.26, 8], '#7d5a43', 'plank'); b.part('box', [from + 0.4, 3.1, mid], [0.12, 0.95, 4.8], '#5a4236', 'plank'); b.sign([from + 0.32, 3.58, mid], -Math.PI / 2, 4.7, 0.9, 'BOOT HILL', 'board', 'POPULATION: RISING')
  for (const s of [-1, 1]) b.part('tube', [from + 0.4, 4, mid + s * 1.8], [0.05, 0.3, 0.05], '#4a4648', 'iron')
  // At the end of it, what they were all buried by.
  ruin(b, to + 1.6, mid); b.part('rock', [to + 6, -1, mid - 9], [8, 6, 9], '#4e4248', 'rock'); b.solid([to + 1.2, 0, mid], [2, 5, half * 2 + 3])
  for (const { kind, at, size } of COVER) {
    // The tonic is the client's: it goes off. Everything else stays where it is put.
    if (kind === 'tonic') continue
    cover(b, kind, at, size); b.solid(at, size)
  }
  // Graves: open ones, and their boards.
  for (const stretch of STRETCHES) for (const { at: [x, , z], grave: open } of stretch.spots) if (open) {
    b.part('box', [x, -0.02, z], [2.1, 0.05, 1], '#1c1416'); for (const s of [-1, 1]) b.part('rock', [x + b.rnd(-0.3, 0.3), -0.1, z + s * 0.75], [2.2, 0.34, 0.6], '#6d4030', 'plain'); b.part('box', [x + 1.35, 0, z], [0.1, 1.05, 0.55], '#6a5a50', 'plank', { roll: b.rnd(-0.18, 0.18) }); b.part('box', [x + 1.33, 0.62, z], [0.08, 0.14, 0.95], '#6a5a50', 'plank')
  }
  const words = ['HE DREW', 'SECOND', 'ASK HIM ABOUT THE TONIC', 'GONE TO LUNCH', 'IT WAS LOADED', 'NOT DONE']
  let n = 0
  for (let x = 38.5; x < 56; x += 3.1) for (const s of [-1, 1]) { const z = mid + s * b.rnd(6.7, 7.6); b.part('box', [x, 0, z], [0.2, b.rnd(0.7, 1.1), 0.8], '#8a7c74', 'rock', { roll: b.rnd(-0.16, 0.16) }); if (n < words.length && s > 0) b.sign([x - 0.13, 0.55, z], -Math.PI / 2, 0.72, 0.3, words[n++]!, 'stone') }
  b.tree(46, mid + 7.4, 5, '#2e2526'); b.tree(55, mid - 7, 4.2, '#2e2526'); b.skull(42, mid - 6.4, 1.2, 1.4); b.skull(63, mid + 6.6, 1.5, -1.7)
  // The well the third stretch is named for, and who used to drink there.
  b.part('tube', [77.8, 0, mid - 5], [2.2, 0.8, 2.2], '#6d6460', 'rock'); b.part('tube', [77.8, 0.8, mid - 5], [1.7, 0.03, 1.7], '#0d0a0c'); b.solid([77.8, 0, mid - 5], [2, 0.9, 2])
  for (const [x, z] of [[17, 3.6], [26, -6.2], [40.5, 6.2], [58.8, -6.4], [70, 7], [79, 4]] as const) { b.part('tube', [x, 0, mid + z], [0.11, 2.5, 0.11], '#5a4236', 'plank'); b.lantern([x, 2.71, mid + z], 26, 0) }
  // Family plots along the walls, and a few who were done in stone. Something is up in some of them.
  for (const [x, z, size, turn, glow] of [[43.4, 7.7, 1.05, -0.35, null], [49.6, 7.9, 1.3, -0.25, '#7dffa8'], [44.6, -7.8, 1.25, 0.3, '#7dffa8'], [53.6, -7.7, 1, 0.4, null], [30.4, -8, 1.1, 0.45, '#ff7a2e'], [68.2, 7.8, 1.2, -0.3, '#ff4a2a']] as const) { crypt(b, [x, 0, mid + z], -Math.PI / 2 + turn, size, glow); b.solid([x, 0, mid + z], [2.6 * size, 3, 2 * size]) }
  for (const [x, z, high, ears] of [[37.9, 6.5, 3.6, 'stag'], [37.9, -6.4, 3.3, 'hare'], [56, 7.1, 3.4, 'ram'], [63.4, -7.2, 3.8, 'hare']] as const) { weeper(b, [x, 0, mid + z], -Math.PI / 2 - Math.sign(z) * 0.35, high, ears); b.solid([x, 0, mid + z], [1.1, 3, 1.1]) }
  for (const g of gates) { const [, low] = chain(b, [g, 3.7, mid - 3.4], [g, 3.5, mid + 3.4], 0.5, 6); b.lantern([g, low - 0.35, mid], 30, 0.5) }
  // Candles, on whatever is flat.
  for (const id of [9, 10, 11, 12, 14, 15, 16, 26, 27]) { const { at, size } = COVER[id]!; for (const k of [-0.18, 0.12]) { const y = size[1] - (COVER[id]!.kind === 'tomb' ? 0.02 : 0); b.part('tube', [at[0], y, at[2] + k], [0.06, 0.12 + k * 0.2, 0.06], '#e2d3b4', 'plain'); b.plan.flames.push({ at: [at[0], y + 0.12 + k * 0.2, at[2] + k], size: 0.11 }) } b.lamp([at[0] - 0.4, size[1] + 0.35, at[2]], '#ffa04a', 6) }
  for (let x = from + 4; x < to; x += 7.3) for (const s of [-1, 1]) b.reeds(x, mid + s * 7.3, 7, 0.9, 1.1)
  // Enough to shoot by: fire on the near side, and on the far one what comes off the dead.
  for (const [x, z] of [[22, 2], [30, -1.5], [44, 3.5], [54, -1], [64, 1.5], [72, -3]] as const) b.lamp([x, 3.6, mid + z], x < 40 || x > 58 ? '#ff9a5a' : '#8affb4', 30)
  b.lamp([74, 2.4, mid], '#9affc0', 20); b.lamp([47, 1.4, mid], '#7affa0', 12); b.lamp([52, 1.4, mid + 3], '#7affa0', 10)
}

function cover(b: Builder, kind: CoverKind, [x, y, z]: Vec3, [w, h, d]: Vec3) {
  const WOOD = '#8a6244', STONE = '#8a7c74'
  if (kind === 'barrels') { const n = Math.max(2, Math.round(d / 0.74)); for (let i = 0; i < n; i++) { const at = z + ((i + 0.5) / n - 0.5) * d; b.part('tube', [x, y, at], [0.66, h * 0.5, d / n], WOOD, 'plank', { top: 1.12 }); b.part('tube', [x, y + h * 0.5, at], [0.74, h * 0.5, d / n * 1.12], WOOD, 'plank', { top: 0.89 }); for (const k of [0.14, 0.78]) b.part('tube', [x, y + h * k, at], [0.735, 0.06, d / n * 1.1], '#4a4648', 'iron') } }
  else if (kind === 'crates') { for (const s of [-1, 1]) { b.part('box', [x, y, z + s * d / 4], [w, h, d / 2 - 0.05], s > 0 ? '#a5835f' : '#94744f', 'plank'); for (const k of [0, h - 0.1]) b.part('box', [x, y + k, z + s * d / 4], [w + 0.05, 0.1, d / 2 - 0.02], '#6a4c38', 'plank') } b.part('box', [x - w / 2 - 0.02, y + h * 0.3, z - d / 4], [0.03, 0.3, 0.5], '#b4ec1e', 'plain') }
  else if (kind === 'coffins') { for (let i = 0; i < 2; i++) { const t = h / 2; b.part('box', [x + (i ? 0.05 : 0), y + i * t, z + (i ? 0.1 : -0.05)], [w * 0.95, t - 0.04, d * 0.92], i ? '#6a4a38' : '#5a3e30', 'plank'); b.part('box', [x + (i ? 0.05 : 0), y + i * t + t - 0.06, z + (i ? 0.1 : -0.05)], [w, 0.06, d * 0.96], '#7d5a43', 'plank') } b.part('box', [x - w / 2 + 0.02, y + h * 0.62, z + 0.1], [0.03, 0.26, 0.05], '#c9a45a', 'iron'); b.part('box', [x - w / 2 + 0.02, y + h * 0.72, z + 0.1], [0.03, 0.05, 0.18], '#c9a45a', 'iron') }
  else if (kind === 'tomb') { b.part('box', [x, y, z], [w, h - d / 2, d], STONE, 'rock'); b.part('tube', [x, y + h - d / 2 - w / 2, z], [d, w, d], STONE, 'rock', { roll: Math.PI / 2 }); b.part('box', [x, y, z], [w + 0.22, 0.16, d + 0.22], '#6d6460', 'rock') }
  else if (kind === 'rock') { b.part('rock', [x, y - 0.12, z], [w * 1.5, h * 1.22, d * 1.34], '#7a4a3a', 'rock'); b.part('rock', [x + 0.1, y - 0.1, z + d * 0.4], [w * 1.1, h * 0.8, d * 0.7], '#6e4034', 'rock') }
  else if (kind === 'trough') { b.part('box', [x, y + 0.12, z], [w, h - 0.12, d], '#6a4c38', 'plank'); b.part('box', [x, y + h - 0.07, z], [w - 0.14, 0.08, d - 0.14], '#b4ec1e', 'glow'); for (const s of [-1, 1]) b.part('box', [x, y, z + s * d * 0.36], [w + 0.1, 0.2, 0.16], '#5a4236', 'plank') }
  else { b.part('box', [x, y + 0.3, z], [w * 0.7, h - 0.3, d], '#8a6244', 'plank'); for (const s of [-1, 1]) { b.wheel([x - w * 0.42, 0.55, z + s * d * 0.32], 1.1, 0); b.wheel([x + w * 0.42, 0.55, z + s * d * 0.32], 1.1, 0) } b.part('canvas', [x + 0.05, y + h - 0.1, z], [w * 1.05, 0.75, d * 0.96], '#a89684', 'cloth') }
}

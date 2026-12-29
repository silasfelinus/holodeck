// The edge of the city, where the drain comes out and things grow (owner
// direction 2026-12-23: "Add farm and woods"): a farm whose haystack has outgrown
// its field, and a wood that the sewers feed. Nobody fights here. They stand
// outside the blocks, either side of the menagerie, apart from the city's own plan,
// which the Blender set is made of.
//
// Each keeps a spot for a way in to Finders Keepers, which is a game of its own and
// builds its hunts itself: `entrance` says where its poster, medals, best time and
// quick start go. The farm's stands open since 2026-12-23 (huntDoor.ts); the wood's is
// nailed shut until its hunt is built. A third stands by itself in the east, pond.ts, and a
// fourth across from it in the west, curio.ts; the fifth, observatory.ts, faces the third.
import { Builder, mix } from './plan.ts'
import type { Lamp, Look, Panel, Part, Solid, Vec3 } from './plan.ts'

export type OutskirtId = 'farm' | 'wood' | 'pond' | 'curio' | 'observatory' | 'sluice' | 'outfall'
/** What a board says, by its cell on the outskirts' own sheet. */
export type OutskirtSign = Panel & { says: 'farm' | 'wood' | 'farm-notice' | 'wood-notice' | 'hay' | 'spores' | 'pond' | 'pond-notice' | 'pond-rules' | 'curio' | 'curio-notice' | 'curio-rules' | 'observatory' | 'observatory-notice' | 'observatory-rules' | 'sluice' | 'sluice-notice' | 'outfall' | 'outfall-notice' }
/** Room kept for a way in to a hunt. Every panel is bare wall that nothing else uses; `mouth` is what will open. */
export type Entrance = {
  hunt: 'haystack-incident' | 'fairy-difficult' | 'what-the-duck' | 'curio-shop' | 'constellation-prize'
  /** Where somebody stands to read it, and what they face. */
  feet: Vec3; look: Vec3
  mouth: Panel; shut: Solid
  poster: Panel; medals: Panel; best: Panel; start: Panel
}
export type Outskirt = {
  id: OutskirtId
  /** What is seen from down the street, and what only shows from close by. */
  parts: Part[]; small: Part[]
  solids: Solid[]; lamps: Lamp[]; signs: OutskirtSign[]
  min: [number, number]; max: [number, number]
  entrance: Entrance
}

const N = 0, E = Math.PI / 2, INK = '#1d1226', BONE = '#f2e4c4', SLIME = '#a6dd18', RUST = '#a5532e', PLANK = '#8a5a3a', DARKWOOD = '#4a2f2a', STEEL = '#8a83a6', GUM = '#e0607e', BRASS = '#dba63a'
/** A mushroom's cap: in along the gills, round the rim and over the top. */
const CAP: Part['outline'] = [[0.16, 0.42], [0.94, 0.2], [1, 0.3], [0.93, 0.56], [0.66, 0.84], [0.3, 0.98], [0, 1]]
/** A log that is only bark: along the outside, over the edge and back down the inside. */
const BARK: Part['outline'] = [[0.8, 0], [1, 0], [0.96, 0.35], [1, 0.7], [0.97, 1], [0.8, 1], [0.78, 0.5], [0.8, 0]]

/** Half of something round, for spots, eyes and clumps of leaves. */
const DOME: Part['outline'] = [[1, 0], [0.74, 0.68], [0, 1]], CLUMP: Part['outline'] = [[0.3, 0.1], [0.92, 0], [1, 0.3], [0.66, 0.84], [0, 1]]

type Kit = { b: Builder; big: (make: () => void) => void; end: () => Pick<Outskirt, 'parts' | 'small' | 'solids' | 'lamps'> }
/** One builder, two heaps: whatever is made inside `big` can be seen from far off. */
export function kit(): Kit {
  const b = new Builder(), far = new Set<Part>()
  return {
    b, big(make) { const from = b.plan.parts.length; make(); for (const part of b.plan.parts.slice(from)) far.add(part) },
    end: () => ({ parts: b.plan.parts.filter(p => far.has(p)), small: b.plan.parts.filter(p => !far.has(p)), solids: b.plan.solids, lamps: b.plan.lamps }),
  }
}
/** The plank wall beside a mouth, facing north, with everything a way in needs marked out on it; and the department's notice, in a corner of its own. */
export function noticeWall(b: Builder, signs: OutskirtSign[], [x, , z]: Vec3, says: OutskirtSign['says'], wood: string): Pick<Entrance, 'poster' | 'medals' | 'best' | 'start'> {
  for (let i = 0; i < 6; i++) b.part('box', [x + b.rnd(-0.08, 0.08), 0.55 + i * 0.5, z], [6.3 + b.rnd(-0.2, 0.2), 0.47, 0.14], i % 2 ? wood : mix(wood, INK, 0.16), 'plain', { roll: b.rnd(-0.012, 0.012) })
  for (const s of [-1, 1]) b.part('box', [x + s * 2.75, 0, z - 0.16], [0.26, 3.9, 0.22], DARKWOOD, 'plain', { roll: s * 0.03 })
  b.solid([x, 0, z - 0.05], [6.3, 3.6, 0.4])
  const at = (across: number, y: number, width: number, height: number): Panel => ({ at: [x + across, y, z + 0.1], yaw: N, width, height })
  // Facing north, a reader's left is the east.
  signs.push({ ...at(-2.12, 2.78, 1.62, 1.08), says })
  return { poster: at(1.95, 2.05, 1.9, 2.6), medals: at(-0.2, 2.85, 1.9, 0.8), best: at(-0.2, 1.85, 1.9, 0.8), start: at(-2.12, 1.3, 1.5, 0.8) }
}
const nails = (b: Builder, [x, y, z]: Vec3, wide: number, wood: string) => { for (const [up, roll] of [[-0.55, 0.16], [0.5, -0.12], [0.05, 0.42]] as const) b.part('box', [x, y + up, z], [wide, 0.3, 0.12], wood, 'plain', { roll }) }
/** A crooked fence along one axis. */
function fence(b: Builder, from: [number, number], to: [number, number], wood: string) {
  const dx = to[0] - from[0], dz = to[1] - from[1], n = Math.max(1, Math.round(Math.hypot(dx, dz) / 2.6)), flat = Math.abs(dx) > Math.abs(dz)
  for (let i = 0; i <= n; i++) b.part('box', [from[0] + dx * i / n, 0, from[1] + dz * i / n], [0.2, b.rnd(1.2, 1.65), 0.2], wood, 'plain', { roll: b.rnd(-0.1, 0.1), tip: b.rnd(-0.1, 0.1) })
  for (const y of [0.45, 0.95]) for (let i = 0; i < n; i += 2) { const m = Math.min(n, i + 2), k = (i + m) / 2 / n, long = Math.hypot(dx, dz) * (m - i) / n; b.part('box', [from[0] + dx * k, y + b.rnd(-0.06, 0.06), from[1] + dz * k], flat ? [long, 0.14, 0.08] : [0.08, 0.14, long], wood, 'plain', flat ? { roll: b.rnd(-0.03, 0.03) } : { tip: b.rnd(-0.03, 0.03) }) }
  b.solid([(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2], flat ? [Math.abs(dx), 1.3, 0.24] : [0.24, 1.3, Math.abs(dz)])
}
export const eye = (b: Builder, [x, y, z]: Vec3, size: number, color: string, yaw: number, tip = 0) => {
  const s = Math.sin(yaw) * Math.cos(tip), c = Math.cos(yaw) * Math.cos(tip), u = -Math.sin(tip)
  b.part('ball', [x, y - size / 2, z], [size, size, size], BONE)
  for (const [out, wide, deep, tone, look] of [[0.44, 0.6, 0.12, color, 'glow'], [0.5, 0.3, 0.1, INK, 'plain']] as const) b.part('turned', [x + s * size * out, y + u * size * out - size * deep / 2, z + c * size * out], [size * wide, size * deep, size * wide], tone, look, { outline: DOME, yaw, tip: E + tip })
}

function farm(): Outskirt {
  const { b, big, end } = kit(), signs: OutskirtSign[] = [], [x0, x1, z0, z1] = [37, 73, -148, -111], hx = 56, hz = -134, SOIL = '#6a4434', HAY = '#e8b640'
  let entrance!: Omit<Entrance, 'hunt' | 'feet' | 'look' | 'mouth' | 'shut'>
  big(() => {
    // Dirt under the whole city, a hand below the streets: what shows between their end and the hills.
    b.part('box', [0, -0.34, 0], [440, 0.2, 440], '#45305a')
    b.part('box', [(x0 + x1) / 2 + 4, 0, (z0 + z1) / 2 - 7], [x1 - x0 + 8, 0.05, z1 - z0 + 14], SOIL, 'plain')
    // Butt into the east path at its north edge, rather than laying two coplanar tops across the bend.
    b.part('box', [42, 0, -115.65], [4, 0.09, 9.3], '#a57a52', 'stone'); b.part('box', [47, 0, -122.4], [14, 0.09, 4.2], '#a57a52', 'stone')
    // The haystack. The field it was meant for was the size of its shadow at noon.
    for (const [y, wide, high, tone, lean] of [[-0.3, 21.6, 6.2, HAY, 0], [4.4, 21, 6, '#f0c04a', 0.03], [8.9, 17.6, 5.4, HAY, -0.04], [12.8, 11.4, 5.6, '#f6cc5a', 0.09]] as const) {
      b.part('turned', [hx + lean * 9, y, hz], [wide, high, wide * 0.96], tone, 'shutter', { lumps: 0.026, roll: lean, outline: high > 6.1 ? [[0.95, 0], [1, 0.12], [0.96, 0.8], [0.7, 1]] : wide < 12 ? [[0.86, 0.1], [1, 0], [0.86, 0.3], [0.42, 0.72], [0, 1]] : [[0.84, 0.12], [1, 0], [0.99, 0.2], [0.84, 0.82], [0.5, 1]] })
      // Each load hangs over the one below it, and none of them was combed.
      const n = Math.round(wide * 1.7); if (y > 0) for (let i = 0; i < n; i++) { const a = (i + b.rnd(-0.3, 0.3)) / n * Math.PI * 2, l = b.rnd(1.4, 3.1), s = Math.sin(a), c = Math.cos(a); b.part('cone', [hx + lean * 9 + s * (wide * 0.5 + 0.3), y - l * 0.5 + 0.2 + s * wide * 0.5 * lean, hz + c * (wide * 0.48 + 0.3)], [0.8, l, 0.2], b.pick([HAY, '#ffd868', '#c8922e']), 'plain', { top: 0, yaw: a, tip: Math.PI + b.rnd(-0.75, -0.1) }) }
    }
    for (const [y, r] of [[0, 9.6], [3, 9.6], [6, 9], [9, 7.6], [12, 5.6]] as const) { b.solid([hx, y, hz], [r * 2, 3.05, r * 1.05]); b.solid([hx, y, hz], [r * 1.05, 3.05, r * 2]); b.solid([hx, y, hz], [r * 1.56, 3.05, r * 1.56]) }
    // Three props that are losing.
    for (const [a, long] of [[0.95, 10], [-1.1, 9], [2.3, 9]] as const) { const s = Math.sin(a), c = Math.cos(a); b.part('hose', [hx, 0, hz], [0.5, 0, 0.42], DARKWOOD, 'plain', { path: [[s * 14, 0, c * 13], [s * 11.6, long * 0.42, c * 11], [s * 8.6, long, c * 8.2]] }) }
    // What sticks out of it: forks, a boot that is still in use, a road sign.
    for (const [a, y, r] of [[0.5, 7.4, 8.6], [-0.75, 10.6, 6.6], [2.6, 6, 9.4]] as const) {
      const s = Math.sin(a), c = Math.cos(a), at: Vec3 = [hx + s * r, y, hz + c * r]
      b.part('hose', at, [0.17, 0, 0.17], PLANK, 'plain', { path: [[0, 0, 0], [s * 3.2, 1.7, c * 3.2]] })
      b.part('hose', at, [0.12, 0, 0.1], STEEL, 'plain', { path: [[s * -0.6 + c * 0.45, -0.1, c * -0.6 - s * 0.45], [c * 0.4, 0, -s * 0.4], [-c * 0.4, 0, s * 0.4], [s * -0.6 - c * 0.45, -0.1, c * -0.6 + s * 0.45]] })
    }
    b.part('hose', [hx - 5.4, 12.4, hz + 4.4], [0.75, 0, 0.55], '#3a6a9a', 'plain', { path: [[0, 0, 0], [-1.2, 0.9, 1], [-1.7, 2.3, 1.4]] }); b.part('ball', [hx - 7.2, 14.4, hz + 6.1], [0.8, 0.6, 1.4], '#7a2a3a')
    b.lamp([hx - 5, 6, hz + 15], '#ffb84a', 90); b.lamp([hx + 8, 9, hz + 14], '#ff8a4a', 60)
    // The barn it leans on.
    const bx = 67, bz = -120
    b.wall([bx, 0, bz], [9, 5.4, 8], '#b02a3c', 'shutter'); b.part('wedge', [bx, 5.4, bz], [10.4, 4, 9], '#4a2a4a', 'shutter', { roll: 0.05 }); b.solid([bx, 5.4, bz], [6, 2.6, 8])
    b.part('box', [bx - 0.5, 0, bz + 4.02], [3.6, 3.8, 0.14], '#7a1a2c'); for (const r of [0.82, -0.82]) b.part('box', [bx - 0.5, 1.7, bz + 4.12], [4.6, 0.3, 0.1], BONE, 'plain', { roll: r })
    for (const s of [-1, 1]) b.part('box', [bx - 0.5 + s * 1.8, 0, bz + 4.12], [0.26, 3.9, 0.12], BONE); b.part('box', [bx - 0.5, 3.8, bz + 4.12], [3.9, 0.26, 0.12], BONE)
    b.part('ball', [bx - 0.5, 5.9, bz + 4.2], [1.6, 1.6, 0.3], '#ffd060', 'glow'); b.part('drip', [bx + 2.6, 5.6, bz + 4.1], [3.4, 2.6, 0.25], SLIME, 'goo'); b.part('drip', [bx - 4.6, 5.6, bz], [5, 3, 0.25], SLIME, 'goo', { yaw: -E }); b.lamp([bx - 0.5, 4.6, bz + 7], '#ffd060', 26)
    // The silo, which holds what the haystack is fed.
    b.part('tube', [70.6, 0, -113.4], [4.4, 11.5, 4.4], STEEL, 'plate'); b.solid([70.6, 0, -113.4], [3.9, 13, 3.9]); b.part('ball', [70.6, 9.6, -113.4], [4.5, 3.8, 4.5], '#6a5f8a', 'plate')
    for (const y of [2.6, 5.4, 8.2]) b.part('ring', [70.6, y, -113.4], [4.5, 0.26, 0], RUST, 'plate'); b.part('box', [70.6, 4, -111.25], [1, 6, 0.3], SLIME, 'glow'); b.part('drip', [70.6, 4.2, -111.1], [1.5, 3, 0.3], SLIME, 'goo'); b.lamp([70.6, 4, -108.6], SLIME, 30)
    // The pump, which brings it up. Its wheel turns (cityMovers.ts).
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.part('hose', [WHEEL.at[0], 0, WHEEL.at[2]], [0.3, 0, 0.22], RUST, 'plain', { path: [[s * 1.7, 0, t * 1.7 - 0.9], [s * 0.4, WHEEL.at[1], t * 0.4 - 0.9]] })
    for (const [y, w] of [[3, 2.9], [6.4, 1.9]] as const) b.part('ring', [WHEEL.at[0], y, WHEEL.at[2] - 0.9], [w * 1.25, 0.18, 0], RUST); b.solid([WHEEL.at[0], 0, WHEEL.at[2] - 0.9], [2.4, 10.4, 2.4])
    b.part('tube', [WHEEL.at[0], 0, WHEEL.at[2] - 0.9], [0.5, 9.6, 0.5], '#6a5f8a', 'plate'); b.part('wedge', [WHEEL.at[0], WHEEL.at[1] - 0.5, WHEEL.at[2] - 2.6], [0.12, 1.5, 2], '#b02a3c')
    // The gate: two posts, and the council's own board.
    for (const s of [-1, 1]) { b.part('hose', [42 + s * 3.9, 0, z1], [0.75, 0, 0.55], DARKWOOD, 'plain', { path: [[0, 0, 0], [s * 0.2, 2.6, 0], [-s * 0.1, 6.6, 0]] }); b.solid([42 + s * 3.9, 0, z1], [0.7, 6.4, 0.7]); b.part('ball', [42 + s * 3.8, 6.4, z1], [0.9, 0.9, 0.9], '#ffb84a', 'glow') }
    b.part('box', [42, 4.4, z1], [8.6, 2.16, 0.24], DARKWOOD, 'plain', { roll: -0.03 }); b.part('drip', [39.4, 6.45, z1 + 0.12], [1.9, 0.42, 0.16], SLIME, 'goo'); b.solid([42, 4.4, z1], [8.4, 2.1, 0.3])
    for (const s of [1, -1]) signs.push({ at: [42, 5.46, z1 + s * 0.17], yaw: s > 0 ? 0 : Math.PI, width: 8.3, height: 1.94, says: 'farm' })
    b.lamp([42, 4, z1 + 4], '#ffd9a0', 22)
    // Somebody lets the council's hoarding stand. It keeps the wind off.
    b.part('box', [38.1, 1.5, -128.5], [0.2, 2.9, 7.2], DARKWOOD); for (const t of [-3, 3]) b.part('box', [37.9, 0, -128.5 + t], [0.24, 4.4, 0.24], DARKWOOD); b.solid([38, 0, -128.5], [0.4, 4.4, 7.2])
    signs.push({ at: [38.24, 2.95, -128.5], yaw: E, width: 6.8, height: 2.7, says: 'hay' }); b.lamp([41.4, 3.6, -128.5], '#ffe0a0', 14)
    // The way in to be: a timbered hole in the hay, nailed shut.
    const mz = hz + 10.35
    b.part('turned', [hx, -0.9, mz - 1.6], [4.6, 3.6, 3.6], INK, 'plain', { tip: E, outline: [[1, 0], [1, 1], [0, 1]] })
    for (const s of [-1, 1]) b.part('box', [hx + s * 1.95, 0, mz + 0.5], [0.5, 3.4, 0.6], DARKWOOD, 'plain', { roll: s * 0.04 }); b.part('box', [hx, 3.3, mz + 0.5], [5, 0.55, 0.7], DARKWOOD, 'plain', { roll: 0.03 }); b.part('box', [hx, 0, mz + 0.24], [3.5, 3.3, 0.1], '#120a18')
  })
  fence(b, [x0 + 0.6, z1], [37.9, z1], PLANK); fence(b, [46.4, z1], [67.9, z1], PLANK); fence(b, [x0 + 0.6, -124.6], [x0 + 0.6, z1], PLANK); fence(b, [x0 + 0.6, z0], [x0 + 0.6, -132.4], PLANK)
  const mz = hz + 10.35
  entrance = noticeWall(b, signs, [hx - 6.4, 0, mz + 1.5], 'farm-notice', PLANK); b.lamp([hx - 4, 3.4, mz + 5], '#ffe0a0', 20)
  // The small white fence it grew out of.
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + 0.1, s = Math.sin(a), c = Math.cos(a); if (c > 0.72) continue; b.part('box', [hx + s * 12.2, 0, hz + c * 11.6], [0.42, 1.15, 0.1], BONE, 'plain', { yaw: a, tip: 0.35 + b.rnd(0, 0.5) }) }
  // Loose straw, and bales that got away.
  for (let i = 0; i < 44; i++) { const a = b.rnd(0, 6.28), y = b.rnd(0.5, 13), r = 11 * Math.sqrt(Math.max(0.05, 1 - (y / 16.6) ** 1.7)), s = Math.sin(a), c = Math.cos(a), l = b.rnd(1.2, 2.6); b.part('cone', [hx + s * r, y - l / 2, hz + c * r * 0.96], [0.22, l, 0.22], b.pick([HAY, '#ffd868', '#b8822e']), 'plain', { top: 0, yaw: a, tip: b.rnd(0.7, 1.5) }) }
  for (const [x, z, y] of [[44.2, -126.6, 0], [45.6, -127.6, 0.5], [70.5, -127, 0.9], [61.8, -120.4, 0.2]] as const) { b.wall([x, 0, z], [1.7, 1, 1.1], HAY); for (const t of [-0.45, 0.45]) b.part('box', [x + t, 0, z], [0.1, 1.03, 1.14], RUST); b.part('box', [x, 0.02, z], [1.4, 0.06, 1.0], '#b8822e', 'plain', { yaw: y }) }
  // Eye corn. It is always knee high, and it always sees you coming.
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
    const x = 48.6 + i * 1.62 + b.rnd(-0.2, 0.2), z = -112.6 - row * 1.9, high = b.rnd(1.7, 2.7), lean = b.rnd(-0.3, 0.3)
    if (row === 1 && i === 4) continue
    b.part('hose', [x, 0, z], [0.2, 0, 0.1], '#4f8a2a', 'plain', { path: [[0, 0, 0], [lean * 0.4, high * 0.5, 0], [lean, high, 0.05]] })
    for (const s of [-1, 1]) b.part('cone', [x + s * 0.32 + lean * 0.4, high * (s > 0 ? 0.34 : 0.5), z], [0.34, 1.05, 0.08], s > 0 ? '#6aa832' : '#3f7a2a', 'plain', { top: 0, roll: -s * 0.85 })
    eye(b, [x + lean, high + 0.12, z + 0.05], 0.44, b.pick(['#c8ff3a', '#ff5a8a', '#5fe0e6']), b.rnd(-0.6, 0.2))
  }
  b.part('box', [55, 0, -113.55], [15, 0.08, 0.55], SLIME, 'goo')
  // The only member of the council still at his post.
  const sx = 55.1, sz = -114.5
  b.part('box', [sx, 0, sz], [0.16, 3.4, 0.16], PLANK); b.part('box', [sx, 2.3, sz], [2.5, 0.14, 0.14], PLANK, 'plain', { roll: 0.06 }); b.part('box', [sx, 1.35, sz], [0.86, 1.25, 0.42], '#4a5a7a'); b.part('box', [sx, 1.6, sz + 0.22], [0.12, 0.8, 0.04], GUM, 'glow')
  for (const s of [-1, 1]) { b.part('box', [sx + s * 0.85, 2.12, sz], [0.95, 0.36, 0.34], '#4a5a7a', 'plain', { roll: s * -0.12 }); b.part('ball', [sx + s * 0.3, 2.72, sz], [0.56, 0.66, 0.56], '#d8b88a', 'plain', { roll: -s * 0.3 }); b.part('ball', [sx + s * 0.34, 3, sz + 0.24], [0.14, 0.16, 0.1], INK); b.part('tube', [sx + s * 0.42, 3.3, sz], [0.5, 0.42, 0.5], INK, 'plain', { roll: -s * 0.3 }); b.part('tube', [sx + s * 0.4, 3.28, sz], [0.82, 0.06, 0.82], INK, 'plain', { roll: -s * 0.3 }) }
  b.part('box', [sx + 1.45, 1.35, sz], [0.62, 0.46, 0.18], RUST, 'plate'); b.solid([sx, 0, sz], [0.6, 3.2, 0.5])
  // Pumpkins that carve you, brain cabbages, and beans that wave.
  for (const [x, z, s] of [[41.8, -135.4, 2.7], [44.2, -138.6, 1.3], [40.4, -139.2, 1.6], [43.4, -131.6, 1]] as const) {
    const yaw = 0.5, f = [Math.sin(yaw), Math.cos(yaw)] as const, side = (k: number, y: number, out: number): Vec3 => [x + f[1] * k * s + f[0] * out * s, y * s, z - f[0] * k * s + f[1] * out * s]
    b.part('turned', [x, 0, z], [s * 1.25, s, s * 1.2], '#f07a1e', 'flesh', { lumps: 0.03, outline: [[0.3, 0], [0.8, 0.06], [1, 0.38], [0.94, 0.7], [0.6, 0.95], [0.12, 0.9]] }); b.part('hose', [x, s * 0.86, z], [s * 0.2, 0, s * 0.1], '#4f8a2a', 'plain', { path: [[0, 0, 0], [0.05 * s, 0.2 * s, 0], [0.26 * s, 0.32 * s, 0.05]] }); b.solid([x, 0, z], [s, s * 0.9, s])
    b.part('ball', side(0, 0.16, 0.42), [s * 0.7, s * 0.34, s * 0.36], '#3a0c26', 'flesh', { yaw }); for (let i = 0; i < 5; i++) for (const u of [0, 1]) b.part('cone', side(-0.26 + i * 0.13, u ? 0.36 : 0.16, 0.57 - Math.abs(i - 2) * 0.03), [s * 0.1, s * 0.15, s * 0.1], BONE, 'plain', { top: 0, roll: u ? Math.PI : 0 })
    for (const k of [-0.24, 0.24]) b.part('ball', side(k, 0.55, 0.46), [s * 0.2, s * 0.22, s * 0.16], '#ffe04a', 'glow')
  }
  for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) { const x = 60.5 + i * 1.5, z = -124.6 - row * 0.2 + i * 0.1, s = b.rnd(0.7, 0.95); if (row) continue; b.part('ball', [x, 0.05, z + 2.4], [s, s * 0.85, s], GUM, 'flesh'); for (let k = 0; k < 4; k++) { const a = k * 1.57 + i; b.part('ball', [x + Math.sin(a) * s * 0.5, -0.05, z + 2.4 + Math.cos(a) * s * 0.5], [s * 0.8, s * 0.6, s * 0.3], '#3f9a5a', 'plain', { yaw: a, tip: -0.5 }) } }
  for (let i = 0; i < 6; i++) { const x = 46.2 + b.rnd(-0.4, 0.4), z = -141 - i * 1.05, s = b.rnd(-0.5, 0.5); b.part('hose', [x, 0, z], [0.36, 0, 0.06], i % 2 ? '#a86ad0' : '#8a4ab0', 'flesh', { path: [[0, 0, 0], [s, 0.9, 0.1], [s * 0.2, 1.8, -0.1], [-s, 2.5, 0.2], [-s * 1.6, 2.4, 0.4]] }) }
  const { poster, medals, best, start } = entrance
  return {
    id: 'farm', ...end(), signs, min: [x0, z0], max: [x1, z1],
    entrance: { hunt: 'haystack-incident', feet: [hx - 3, 0, mz + 5], look: [hx - 2.2, 1.9, mz], mouth: { at: [hx, 1.65, mz + 0.34], yaw: N, width: 3.4, height: 3.3 }, shut: { min: [hx - 2.2, 0, mz - 0.4], max: [hx + 2.2, 3.4, mz + 0.95] }, poster, medals, best, start },
  }
}
/** The pump's wheel: the middle of its hub. It faces the city. */
export const WHEEL = { at: [41.4, 11, -144] as Vec3, radius: 2.5 }

/** The stream's bends, from the pipe to where it leaves; feet, x and z. */
const STREAM: readonly [number, number][] = [[-57, -112], [-57, -115.5], [-55.4, -119], [-55.8, -123], [-59, -126.4], [-64, -127], [-69, -128.6], [-72.4, -132.4], [-73, -137.6], [-76, -142], [-81, -145], [-86, -147.5]]
/** The same bends, rounded off. */
const bends = (line: readonly (readonly [number, number])[]): Vec3[] => line.flatMap(([x, z], i) => {
  const a = line[Math.max(0, i - 1)]!, c = line[i + 1], d = line[Math.min(line.length - 1, i + 2)]!
  return c ? [0, 1 / 3, 2 / 3].map(t => [0, 1].map(k => { const p = [a, [x, z], c, d].map(q => q[k]!) as [number, number, number, number]; return 0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3) })).map(([u, v]) => [u!, 0, v!] as Vec3) : [[x, 0, z] as Vec3]
})
function wood(): Outskirt {
  const { b, big, end } = kit(), signs: OutskirtSign[] = [], [x0, x1, z0, z1] = [-86, -37, -148, -111], MOSS = '#1f5246', lx = -60, lz = -136
  const mushroom = (x: number, z: number, high: number, wide: number, cap: string, glow: string, bend = 0.6, power = 40) => {
    const thick = wide * 0.2 + 0.25, flat = wide * 0.62, top = high - flat * 0.5
    b.part('hose', [x, 0, z], [thick * 1.5, 0, thick], '#e6d2c0', 'flesh', { path: [[0, -0.2, 0], [bend * 0.5, high * 0.22, 0], [bend, high * 0.5, bend * 0.3], [bend * 0.6, top, 0]] })
    const cx = x + bend * 0.6
    b.part('turned', [cx, high - flat * 0.62, z], [wide, flat, wide], cap, 'flesh', { lumps: 0.02, outline: CAP, roll: -bend * 0.05 })
    b.part('turned', [cx, high - flat * 0.62 + flat * 0.12, z], [wide * 0.9, flat * 0.2, wide * 0.9], glow, 'glow', { outline: [[0.2, 1], [1, 0.4]], roll: -bend * 0.05 })
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + x, r = wide * (i % 2 ? 0.2 : 0.35), y = high - flat * 0.62 + flat * (i % 2 ? 0.93 : 0.74), s = wide * (i % 2 ? 0.13 : 0.17); if (high < 1.2 && i > 2) break; b.part('turned', [cx + Math.sin(a) * r, y - s * 0.1, z + Math.cos(a) * r], [s, s * 0.34, s], glow, 'glow', { outline: DOME, yaw: a, tip: i % 2 ? 0.25 : 0.62 }) }
    if (high > 3) { b.solid([x + bend * 0.4, 0, z], [thick * 1.3, top, thick * 1.3]); b.solid([cx, high - flat * 0.5, z], [wide * 0.66, flat * 0.72, wide * 0.66]) }
    b.lamp([cx, high - flat * 0.9, z], glow, power)
  }
  let boards!: Pick<Entrance, 'poster' | 'medals' | 'best' | 'start'>
  const mz = lz + 5.4
  big(() => {
    b.part('box', [(x0 + x1) / 2 - 4, 0, (z0 + z1) / 2 - 7], [x1 - x0 + 8, 0.05, z1 - z0 + 14], MOSS, 'plain')
    // The Long Drain's other end.
    b.part('turned', [-57, -0.55, -111.4], [6.4, 4.4, 6.4], '#8a8296', 'stone', { tip: E, outline: [[0.82, 0], [1, 0], [1, 0.12], [0.93, 0.12], [0.93, 0.8], [1, 0.8], [1, 1], [0.8, 1], [0.8, 0.1], [0, 0.1]] }); b.solid([-57, 0, -111.8], [6.4, 5.8, 3.6])
    b.part('ball', [-57, -2.1, -111], [4.7, 4.6, 5], SLIME, 'goo'); b.lamp([-57, 2.4, -114.5], SLIME, 60); for (const s of [-1.5, 0, 1.5]) b.part('tube', [-57 + s, 0.6, -109.6], [0.26, 4.6, 0.26], RUST, 'plate')
    b.part('drip', [-57, 4.8, -113.9], [4.4, 1.7, 0.35], SLIME, 'goo', { yaw: Math.PI })
    b.part('hose', [0, 0, 0], [2.3, 0.1, 3.2], SLIME, 'goo', { path: bends(STREAM) })
    for (const i of [2, 5, 8]) b.lamp([STREAM[i]![0], 1, STREAM[i]![1]], SLIME, 22)
    mushroom(-69, -119, 11.5, 10, '#d8307e', '#ff8ac8', 1.4, 90); mushroom(-49.5, -142.5, 15, 12.5, '#2a7ac0', '#6ff0ff', -1.6, 120); mushroom(-80, -133, 9, 7.6, '#7a3ac0', '#d8a0ff', 1, 60)
    mushroom(-41.6, -128.5, 7.4, 6, '#e0702a', '#ffd060', -0.7, 46); mushroom(-68, -145, 8.4, 7, '#c02a4a', '#ff9a6a', 0.8, 50); mushroom(-49, -115.5, 5.6, 4.2, '#5a9a1e', '#d8ff5a', 0.4, 34); mushroom(-79, -115.5, 6.4, 5, '#2a9a8a', '#8affd8', -0.5, 36)
    // Trees that have been drinking.
    for (const [x, z, h, a] of [[-63.4, -115, 9, 0.4], [-74.6, -124.6, 10.5, 2.1], [-84, -122, 9, 1], [-84.5, -139.5, 11, 0.2], [-59.4, -146, 10, 4], [-40, -137.6, 9, 3], [-39.6, -119.6, 8, 5.4], [-47.6, -133.4, 7.4, 1.6]] as const) {
      const s = Math.sin(a), c = Math.cos(a), bark = b.pick(['#4a3046', '#3a3450', '#54343a']), leaf = b.pick(['#1f6a5a', '#2a5a7a', '#4a7a2a']), top: Vec3 = [s * h * 0.12, h * 0.72, c * h * 0.12]
      b.part('hose', [x, 0, z], [1.15, 0, 0.42], bark, 'flesh', { path: [[0, -0.2, 0], [c * 0.35, h * 0.16, -s * 0.35], [-c * 0.45, h * 0.34, s * 0.45], [c * 0.3, h * 0.54, -s * 0.3], top] }); b.solid([x, 0, z], [0.9, h * 0.7, 0.9])
      for (let i = 0; i < 4; i++) { const t = a + i * 1.6; b.part('hose', [x, 0, z], [0.5, 0, 0.12], bark, 'flesh', { path: [[Math.sin(t) * 0.2, 0.7, Math.cos(t) * 0.2], [Math.sin(t) * 0.9, 0.24, Math.cos(t) * 0.9], [Math.sin(t) * 2, -0.06, Math.cos(t) * 2]] }) }
      for (let i = 0; i < 3; i++) {
        const t = a + i * 2.1, out = h * (0.24 + i * 0.03), tip: Vec3 = [Math.sin(t) * out, h * (0.8 - i * 0.07), Math.cos(t) * out], w = h * (0.42 - i * 0.05)
        b.part('hose', [x, 0, z], [0.36, 0, 0.16], bark, 'plain', { path: [[0, h * (0.42 + i * 0.08), 0], [tip[0] * 0.5, h * (0.5 + i * 0.08), tip[2] * 0.5], tip] })
        b.part('turned', [x + tip[0], tip[1] - w * 0.12, z + tip[2]], [w, w * 0.46, w], i ? leaf : mix(leaf, SLIME, 0.3), 'flesh', { roll: 0.1 * i, outline: CLUMP, lumps: 0.05 })
        // Lanterns nobody hung.
        b.part('hose', [x + tip[0] * 1.15, 0, z + tip[2] * 1.15], [0.05, 0, 0.05], bark, 'plain', { path: [[0, tip[1], 0], [0, tip[1] - 1.3 - i * 0.4, 0]] }); b.part('ball', [x + tip[0] * 1.15, tip[1] - 2 - i * 0.4, z + tip[2] * 1.15], [0.55, 0.8, 0.55], ['#ffd060', '#8affd8', '#ff8ac8'][i]!, 'glow')
      }
      b.lamp([x + s, h * 0.5, z + c], '#8affd8', 18)
    }
    // Two hollow logs: one to walk through, and one that somebody has nailed shut.
    b.part('turned', [-51.2, -2.85, -124.6], [4.1, 7.8, 4.1], '#6a4a3e', 'flesh', { roll: E, lumps: 0.02, outline: BARK }); for (const s of [-1, 1]) b.solid([-51.2, 0, -124.6 + s * 1.78], [7.6, 2.4, 0.5]); b.solid([-51.2, 2.62, -124.6], [7.6, 0.4, 3])
    b.part('turned', [lx, -2.75, lz], [6.6, 10.6, 6.6], '#5a3e42', 'flesh', { tip: E, lumps: 0.025, outline: BARK }); b.solid([lx, 0, lz - 0.2], [6.2, 5.5, 10.2])
    b.part('tube', [lx, 0.05, mz - 1.4], [5, 5, 0.1], '#0e0a16', 'plain'); b.part('ball', [lx, -0.2, mz - 1.75], [5.2, 5.4, 0.5], '#0e0a16')
    for (const [x, y, z, s] of [[-62.4, 5, -133.4, 1.5], [-58, 5.1, -137, 1.9], [-61, 5.6, -139.4, 1.2]] as const) mushroom(x, z, y + s, s * 1.3, '#e0702a', '#ffd060', 0.1, 10)
    // The gate is two of the smaller ones, and a board they have grown round.
    for (const s of [-1, 1]) { mushroom(-42 + s * 4.3, z1, 7.4, 3.6, s > 0 ? '#7a3ac0' : '#d8307e', s > 0 ? '#d8a0ff' : '#ff8ac8', -s * 0.4, 24) }
    b.part('box', [-42, 3.5, z1], [8.2, 1.96, 0.24], '#3a4a3e', 'plain', { roll: 0.035 }); b.solid([-42, 3.5, z1], [8, 2, 0.3]); b.part('drip', [-43.6, 5.4, z1 + 0.12], [2.4, 0.4, 0.16], SLIME, 'goo')
    for (const s of [1, -1]) signs.push({ at: [-42, 4.48, z1 + s * 0.17], yaw: s > 0 ? 0 : Math.PI, width: 7.9, height: 1.85, says: 'wood' })
  })
  // The path, trodden by whoever comes back.
  for (const [x, z, w, d, yaw] of [[-42.4, -114, 3, 4.2, 0.1], [-43.6, -119, 2.8, 4.2, 0.35], [-45.6, -124, 5, 2.8, 0.1], [-55.8, -130.4, 4.6, 2.6, 0.3]] as const) b.part('box', [x, 0, z], [w, 0.08, d], '#4a4a42', 'stone', { yaw })
  for (const [x, z] of [[-57, -124.4], [-58.6, -125.4], [-60, -126.6]] as const) b.part('tube', [x, 0, z], [1.5, 0.34, 1.5], '#7a7286', 'stone')
  nails(b, [lx, 2.2, mz + 0.12], 5.6, '#8a5a3a')
  boards = noticeWall(b, signs, [lx + 7.6, 0, mz + 0.4], 'wood-notice', '#5a4a44'); b.lamp([lx + 6.4, 3.4, mz + 4], '#ffe0a0', 20)
  // A ring of small ones, which is where one never steps.
  for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI * 2, r = 2.7 + b.rnd(-0.15, 0.15), high = b.rnd(0.4, 0.95); mushroom(-66.6 + Math.sin(a) * r, -122.2 + Math.cos(a) * r, high, high * b.rnd(0.8, 1.15), b.pick(['#d8307e', '#2a7ac0', '#e0702a', '#7a3ac0']), b.pick(['#ff8ac8', '#6ff0ff', '#ffd060']), 0.05, 1.5) }
  b.lamp([-66.6, 1.2, -122.2], '#8affd8', 26)
  // Ferns, and what looks out of them.
  for (let i = 0; i < 26; i++) {
    const x = b.rnd(x0 + 3, x1 - 2), z = b.rnd(z0 + 2, z1 - 3), s = b.rnd(0.8, 1.7)
    if (Math.abs(x + 43) < 3.4 && z > -127 || Math.hypot(x + 56, z + 128) < 5.4 || STREAM.some(([a, c]) => Math.hypot(a - x, c - z) < 2.6) || Math.abs(z + 124.6) < 3 && x > -58) continue
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + i; b.part('cone', [x + Math.sin(a) * s * 0.4, -0.05, z + Math.cos(a) * s * 0.4], [s * 0.34, s * 1.25, s * 0.07], k % 2 ? '#2f8a5a' : '#1f6a4a', 'plain', { top: 0, yaw: a, tip: 0.75 }) }
    if (i % 5 === 0) for (const k of [-0.16, 0.16]) b.part('ball', [x + k, s * 0.5, z + 0.2], [0.15, 0.2, 0.12], '#ffe04a', 'glow')
  }
  b.part('box', [-38.1, 1.1, -133.4], [0.2, 2.3, 5.2], '#3a4a3e'); for (const t of [-2, 2]) b.part('box', [-37.9, 0, -133.4 + t], [0.22, 3.4, 0.22], DARKWOOD); b.solid([-38, 0, -133.4], [0.4, 3.4, 5.2])
  signs.push({ at: [-38.24, 2.25, -133.4], yaw: -E, width: 5, height: 1.99, says: 'spores' }); b.lamp([-41, 3, -133.4], '#ffe0a0', 10)
  const { poster, medals, best, start } = boards
  return {
    id: 'wood', ...end(), signs, min: [x0, z0], max: [x1, z1],
    entrance: { hunt: 'fairy-difficult', feet: [lx + 3.6, 0, mz + 4], look: [lx + 2.6, 1.9, mz], mouth: { at: [lx, 2.35, mz], yaw: N, width: 4.4, height: 4.4 }, shut: { min: [lx - 2.8, 0, mz - 1.2], max: [lx + 2.8, 5, mz + 0.3] }, poster, medals, best, start },
  }
}

export function outskirts(): Outskirt[] {
  const list = [farm(), wood()]
  for (const { solids, entrance } of list) solids.push(entrance.shut)
  return list
}
/** Where the lights that wander in the wood go round, how far out, and how high. */
export const WISPS: readonly { at: Vec3; radius: number; color: string }[] = [{ at: [-66, 2.2, -124], radius: 6, color: '#ffe88a' }, { at: [-53, 3, -131], radius: 7.5, color: '#8affd8' }, { at: [-73, 3.6, -136], radius: 7, color: '#ff9ad0' }]

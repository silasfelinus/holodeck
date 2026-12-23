// Everywhere the Space Couch goes (t-138): the street outside the living
// room, the clouds over it, and a small solar system. Each place is one or two
// meshes with its light baked in, so the whole trip costs a handful of draw
// calls. Ground coordinates are metres from the couch, y 0 at the living room
// floor; solar coordinates are metres from the Sun.
import { ROOM, COUCH, RUG, dayLight } from './room.ts'
import { Sculpt, dot, fbm, hex, mix, noise, seeded, smooth, sub, times, unit } from './sculpt.ts'
import type { MeshData, Rgb, Vec3 } from './sculpt.ts'
import { CLOUDS, GLOBE } from './voyage.ts'
import type { Body, Flight } from './voyage.ts'

const HAZE: Rgb = [0.74, 0.84, 0.94]
/** The bottom of the garden: the living room stands on its own step. */
const GROUND = -0.32

// ----- Home -----
const coast = (z: number) => -128 + 34 * Math.sin(z / 95) + 26 * noise([z / 38, 0, 3], 2)
function land(x: number, z: number): { color: Rgb; height: number } {
  const r = Math.hypot(x, z), shore = x - coast(z), bay = Math.hypot((x + 60) / 1.5, z - 190) - 62 - 16 * noise([x / 26, z / 26, 0], 7)
  const water = Math.min(shore, bay), n = fbm([x / 48, 0, z / 48], 3, 11)
  if (water < 0) return { color: mix(hex('#3f8f9c'), hex('#1f5277'), smooth(0, 85, -water) * 0.9 + 0.1 * n), height: -1.6 }
  if (water < 9) return { color: mix(hex('#ecd9a8'), hex('#cdb988'), n), height: -0.6 }
  const hills = smooth(120, 420, r) * smooth(10, 120, water), height = hills * (8 + 62 * n * n)
  const town = 1 - smooth(74, 96, Math.max(Math.abs(x), Math.abs(z)))
  const field = Math.floor(x / 44 + 90) * 7 + Math.floor(z / 36 + 90) * 13
  const crop = [hex('#9fb457'), hex('#c9b45a'), hex('#7fa04c'), hex('#b98f4d'), hex('#8fae5a')][((field % 5) + 5) % 5]!
  const wild = mix(hex('#3f6b3a'), hex('#5d8a47'), n), open = smooth(0.52, 0.42, n) * (1 - hills)
  return { color: mix(mix(wild, crop, open), hex('#7fae55'), town), height }
}
/** The neighbourhood, from the garden path to the edge of the haze. */
export function groundMesh(): MeshData {
  const s = new Sculpt((p, n, c) => {
    const lit = dayLight(p, n, c), far = smooth(260, 1250, Math.hypot(p[0], p[2]))
    return mix(lit, HAZE, far)
  }), random = seeded(77)
  const rings = Array.from({ length: 46 }, (_, i) => 1400 * (i / 45) ** 2.5), turns = Array.from({ length: 97 }, (_, i) => i / 96)
  s.sheet(rings, turns, (r, v) => { const x = Math.cos(v * 2 * Math.PI) * r, z = Math.sin(v * 2 * Math.PI) * r; return [x, GROUND + (r < 60 ? 0 : land(x, z).height), z] }, p => land(p[0], p[2]).color, { out: () => [0, 1, 0] })
  // Streets, a little proud of the grass so they hold still from high up.
  const street = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.max(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 12)), alongX = x1 - x0 > z1 - z0
    const us = Array.from({ length: (alongX ? n : 1) + 1 }, (_, i) => x0 + (x1 - x0) * i / (alongX ? n : 1)), vs = Array.from({ length: (alongX ? 1 : n) + 1 }, (_, i) => z0 + (z1 - z0) * i / (alongX ? 1 : n))
    s.sheet(us, vs, (x, z) => [x, GROUND + 0.16, z], [0.38, 0.39, 0.43], { flat: [0, 1, 0] })
  }
  const rows = [-66, -22, 22, 66]
  for (const v of rows) { street(-88, v - 3, 88, v + 3); street(v - 3, -88, v + 3, 88) }
  street(88, -3 + 22, 520, 3 + 22); street(19, 88, 25, 420); street(19, -420, 25, -88)
  // Our own house: outside walls, a step, a path and a fence.
  const { halfWidth: w, depth: d, height: h, wall: t } = ROOM, ox = -COUCH[0], oz = -COUCH[2], plaster = hex('#f2e2bf')
  s.within({ at: [ox, 0, oz] }, () => {
    const face = (at: Vec3, size: Vec3) => s.box(size, at, plaster, { steps: 4 })
    face([-w - t - 0.03, (h + GROUND) / 2, d / 2], [0.05, h - GROUND, d + 2 * t]); face([0, (h + GROUND) / 2, d + t + 0.03], [2 * w + 2 * t, h - GROUND, 0.05]); face([0, (h + GROUND) / 2, -t - 0.03], [2 * w + 2 * t, h - GROUND, 0.05])
    for (const [z0, z1, y0, y1] of [[-t, 3.75, GROUND, h], [6.05, d + t, GROUND, h], [3.75, 6.05, GROUND, 0.92], [3.75, 6.05, 2.28, h]] as const) face([w + t + 0.03, (y0 + y1) / 2, (z0 + z1) / 2], [0.05, y1 - y0, z1 - z0])
    s.box([2.2, 0.16, 1.2], [0, GROUND + 0.16, -t - 0.6], [0.7, 0.68, 0.66]).box([1.3, 0.05, 6], [0, GROUND + 0.05, -4], [0.8, 0.77, 0.7])
    for (let i = 0; i < 26; i++) for (const side of [-1, 1]) s.box([0.1, 0.75, 0.05], [side * 9, GROUND + 0.37, -7 + i * 0.75], [0.96, 0.95, 0.9])
    for (let i = 0; i < 24; i++) s.box([0.05, 0.75, 0.1], [-9 + i * 0.75, GROUND + 0.37, 12.2], [0.96, 0.95, 0.9])
    // Outside the window: a hedge, flowers, and a neighbour with a dog who will talk about this for years.
    for (let i = 0; i < 9; i++) s.ball([0.6, 0.42, 0.5], [7.3 + 0.2 * Math.sin(i * 2), GROUND + 0.32, 2 + i * 0.75], times(hex('#4c8a4b') as Vec3, 0.8 + 0.4 * random()), 6, 9)
    for (let i = 0; i < 26; i++) s.ball(0.07, [5.4 + random() * 1.1, GROUND + 0.25 + random() * 0.12, 2 + random() * 6], [hex('#ff8fb0'), hex('#ffd23f'), [1, 1, 1] as Rgb][i % 3]!, 3, 5)
    s.within({ at: [11.5, GROUND, 6.2], yaw: -1.6 }, () => {
      s.cylinder(0.1, 0.12, 0.8, [-0.1, 0.4, 0], hex('#33507a'), 7).cylinder(0.1, 0.12, 0.8, [0.1, 0.4, 0], hex('#33507a'), 7)
      s.box([0.44, 0.62, 0.26], [0, 1.1, 0], hex('#dba236'), { round: 0.08 }).ball(0.15, [0, 1.58, 0.02], hex('#8d5a3c'), 7, 9).ball([0.17, 0.09, 0.17], [0, 1.68, -0.01], [0.9, 0.9, 0.88], 5, 9)
      s.tube([[0.2, 1.34, 0], [0.42, 1.52, 0.16], [0.36, 1.82, 0.26]], 0.05, hex('#dba236'), 6)
      s.box([0.2, 0.2, 0.46], [0.75, 0.34, 0.1], hex('#b9834c'), { round: 0.07 }).ball(0.12, [0.75, 0.5, 0.38], hex('#b9834c'), 6, 8)
      for (const x of [-0.07, 0.07]) for (const z of [-0.08, 0.28]) s.cylinder(0.03, 0.03, 0.26, [0.75 + x, 0.13, z], hex('#8a5f36'), 5)
    })
  })
  // The other houses, cars, and trees. None of them stands in another's garden.
  const house = (x: number, z: number, yaw: number) => s.within({ at: [x, GROUND, z], yaw }, () => {
    const wide = 8 + random() * 3, deep = 7 + random() * 2, high = 2.8 + (random() < 0.35 ? 2.4 : 0), wallTone = [hex('#e9d7b5'), hex('#c9d8d8'), hex('#e3b7a0'), hex('#d5d0e2'), hex('#f1efe6'), hex('#b9cf9f')][Math.floor(random() * 6)]!, tile = [hex('#7a4038'), hex('#4c5a6b'), hex('#8c5a3a'), hex('#5e5a55')][Math.floor(random() * 4)]!
    s.box([wide, high, deep], [0, high / 2, 0], wallTone)
    for (const side of [-1, 1]) s.sheet([0, 1], [-deep / 2 - 0.4, deep / 2 + 0.4], (u, v) => [side * (wide / 2 + 0.5) * u, high + 1.9 * (1 - u), v], tile, { out: () => [0, 1, 0] })
    for (const v of [-deep / 2, deep / 2]) s.sheet([-1, 0, 1], [0, 1], (u, k) => [u * wide / 2, high + 1.7 * (1 - Math.abs(u)) * k, v], wallTone, { flat: [0, 0, Math.sign(v)] })
    for (const x1 of [-wide / 4, wide / 4]) s.box([1.3, 1.1, 0.06], [x1, 1.6, -deep / 2 - 0.02], hex('#5b7f99'))
    s.box([1, 2, 0.06], [0, 1, -deep / 2 - 0.03], tile)
  })
  const lots = [-77, -55, -33, -11, 11, 33, 55, 77], taken: Vec3[] = []
  for (const x of lots) for (const z of [-55, -33, -11, 11, 33, 55]) {
    if (Math.hypot(x, z) < 24 || random() < 0.1 || rows.some(v => Math.abs(z - v) < 9 || Math.abs(x - v) < 10)) continue
    house(x + random() * 2, z + random() * 2, random() < 0.5 ? 0 : Math.PI); taken.push([x, 0, z])
  }
  for (const [x, z, yaw] of [[17, 1, -Math.PI / 2], [-17, -1, Math.PI / 2], [2, 15.6, Math.PI]] as const) { if (z > 10) continue; house(x, z, yaw); taken.push([x, 0, z]) }
  for (let i = 0; i < 26; i++) { const row = rows[Math.floor(random() * 4)]!, along = -80 + random() * 160, across = random() < 0.5; s.within({ at: across ? [along, GROUND + 0.2, row + 1.6] : [row + 1.6, GROUND + 0.2, along], yaw: across ? Math.PI / 2 : 0 }, () => { const tone = [hex('#c73a32'), hex('#3b6fb5'), hex('#f0c43f'), [0.93, 0.93, 0.93] as Rgb, [0.25, 0.26, 0.3] as Rgb][i % 5]!; s.box([1.7, 0.7, 4], [0, 0.55, 0], tone).box([1.5, 0.55, 2], [0, 1.15, -0.2], [0.35, 0.45, 0.55]) }) }
  const tree = (x: number, y: number, z: number, size: number) => {
    const tone = times(mix(hex('#2f5a34'), hex('#4f8a45'), random()) as Vec3, 1)
    s.lathe([[0.32 * size, 0], [0.2 * size, 1.2 * size]], [x, y, z], hex('#6f4630'), 5)
    s.lathe([[1.5 * size, 1 * size], [0.7 * size, 3.4 * size], [0, 6.4 * size]], [x, y, z], tone, 6)
  }
  for (let i = 0; i < 900 && s.triangles < 44_000; i++) {
    const a = random() * 2 * Math.PI, r = 26 + 330 * random() ** 0.75, x = Math.cos(a) * r, z = Math.sin(a) * r, here = land(x, z)
    if (here.height < -0.1 || rows.some(v => Math.min(Math.abs(x - v), Math.abs(z - v)) < 5.5 && r < 125) || Math.abs(z - 22) < 6 || Math.abs(x - 22) < 6) continue
    if (taken.some(t => Math.hypot(t[0] - x, t[2] - z) < 9)) continue
    if (r > 96 && fbm([x / 48, 0, z / 48], 3, 11) < 0.47) continue
    tree(x, GROUND + here.height, z, r < 96 ? 0.6 + random() * 0.6 : 1 + random() * 1.4)
  }
  return s.mesh
}
/** Soft round cards: the deck seen from below, or the one seen from above. */
export function cloudMesh(above: boolean): MeshData {
  const s = new Sculpt(), random = seeded(above ? 6 : 5)
  for (let i = 0; i < 48; i++) {
    const a = i * 2.39996 + random(), r = (above ? 26 : 16) + 300 * random() ** 1.4, y = above ? CLOUDS.white + 4 + random() * 34 : CLOUDS.low + random() * 34
    const at: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r], size = 34 + random() * 50 + r * 0.1, eye: Vec3 = [0, above ? CLOUDS.high + 60 : 40, 0]
    for (let k = 0; k < 2; k++) s.card([at[0] + (random() - 0.5) * size * 0.7, at[1] + (random() - 0.5) * 8, at[2] + (random() - 0.5) * size * 0.7], sub(eye, at), size * (0.7 + random() * 0.5), above ? [1, 0.98, 0.95] : mix([1, 1, 1], [0.8, 0.85, 0.93], random() * 0.7), 0.62, 0.72)
  }
  return s.mesh
}
/** The koi's own weather, round the origin. */
export function mistMesh(): MeshData {
  const s = new Sculpt(), random = seeded(17)
  for (let i = 0; i < 34; i++) { const a = i / 34 * 2 * Math.PI, r = 3.1 + 0.5 * Math.sin(a * 3), at: Vec3 = [Math.cos(a) * r, 0.7 * Math.sin(a * 2), Math.sin(a) * r]; s.card(at, [random() - 0.5, 0.6 * (random() - 0.5), -1], 1.3 + random(), mix([0.45, 0.8, 1], [0.95, 0.75, 1], random()), 0.2) }
  return s.mesh
}
/** Blue over the house, paler toward the horizon and below it. */
export function skyMesh(radius = 3200): MeshData {
  return new Sculpt().ball(radius, [0, 0, 0], p => { const up = p[1] / radius; return up < 0 ? HAZE : mix(HAZE, [0.19, 0.45, 0.86], up ** 0.55) }, 20, 24).mesh
}
/** Drops of ice in the air, round the couch. */
export function flakesMesh(): MeshData {
  const s = new Sculpt(), random = seeded(31)
  for (let i = 0; i < 260; i++) { const a = random() * 2 * Math.PI, r = 1.5 + 5.5 * random(), at: Vec3 = [Math.cos(a) * r, random() * 9, Math.sin(a) * r]; s.card(at, sub([0, at[1], 0], at), 0.018 + 0.03 * random(), [1, 1, 1], 0.5 + 0.5 * random()) }
  return s.mesh
}
/** Ice where it would settle: along the couch's edges, the arms, the lampshade and the rug. */
export function frostMesh(): MeshData {
  const s = new Sculpt((_p, n, c) => times(c as Vec3, 0.8 + 0.25 * n[1])), random = seeded(8)
  const spike = (at: Vec3, size: number) => { const a = random() * 6.28, lean = random() * 0.8; s.within({ at, yaw: a, roll: lean }, () => s.lathe([[size * 0.24, 0], [size * 0.16, size * 0.5], [0, size]], [0, 0, 0], mix([0.72, 0.88, 1], [1, 1, 1], random()), 4)) }
  for (let i = 0; i < 150; i++) spike([-1.36 + 2.72 * random(), 1.03 + 0.012 * random(), -0.44 + 0.12 * random()], 0.02 + 0.05 * random())
  for (const side of [-1, 1]) for (let i = 0; i < 80; i++) { const z = -0.42 + 0.86 * random(); if (side > 0 && z > -0.21 && z < 0.37) continue; spike([side * (1.25 + (random() - 0.5) * 0.24), 0.652, z], 0.012 + 0.035 * random()) }
  for (let i = 0; i < 190; i++) { const x = -1.08 + 2.16 * random(), z = 0.1 + 0.36 * random(); spike([x, 0.5 - 0.02 * (Math.abs(((x + 1.11) % 0.74) - 0.37) / 0.37) ** 2, z], 0.008 + 0.024 * random()) }
  for (let i = 0; i < 120; i++) { const a = random() * 6.28, k = 0.93 + 0.06 * random(); spike([Math.cos(a) * RUG.x * k, 0.02, RUG.at + Math.sin(a) * RUG.z * k], 0.03 + 0.07 * random()) }
  return s.mesh
}

// ----- A small solar system -----
export type World = Body & { id: string; name: string }
const orbit = (degrees: number, radius: number, y = 0): Vec3 => { const a = degrees * Math.PI / 180; return [Math.sin(a) * radius, y, Math.cos(a) * radius] }
export const HOME: World = { id: 'earth', name: 'Home', at: orbit(180, 66), radius: 4.4 }
export const WORLDS: readonly World[] = [
  { id: 'sun', name: 'The Sun', at: [0, 0, 0], radius: 15 },
  { id: 'mercury', name: 'Mercury', at: orbit(128, 33, 1), radius: 2.4 },
  { id: 'venus', name: 'Venus', at: orbit(-146, 47, -2), radius: 4.6 },
  HOME,
  { id: 'moon', name: 'The Moon', at: [HOME.at[0] - 13, 5, HOME.at[2] + 3], radius: 1.5 },
  { id: 'mars', name: 'Mars', at: orbit(146, 90, 3), radius: 3.4 },
  { id: 'jupiter', name: 'Jupiter', at: orbit(34, 156, -4), radius: 13 },
  { id: 'saturn', name: 'Saturn', at: orbit(-42, 196, 6), radius: 10 },
  { id: 'uranus', name: 'Uranus', at: orbit(82, 226, -8), radius: 7 },
  { id: 'neptune', name: 'Neptune', at: orbit(-98, 250, 4), radius: 6.6 },
  { id: 'pluto', name: 'Pluto, still', at: orbit(168, 274, 9), radius: 1.9 },
]
export const BELT = { inner: 108, outer: 126 }
/** Solar metres to ascent metres: at this size, home is the globe the ground turned into. */
export const HOME_SCALE = GLOBE.radius / HOME.radius
/** The first view: over home, looking past the Sun. */
export const FIRST_FLIGHT: Flight = { at: [HOME.at[0], (GLOBE.radius + GLOBE.far) / HOME_SCALE, HOME.at[2]], yaw: 0, speed: 0, climb: 0, turn: 0 }

const world = (id: string) => WORLDS.find(w => w.id === id)!
const bands = (tones: readonly Rgb[], count: number, wave: number, seed: number) => (d: Vec3): Rgb => {
  const k = (d[1] + 1) / 2 * count + wave * (fbm([d[0] * 3, d[1] * 9, d[2] * 3], 3, seed) - 0.5), i = Math.floor(k), t = smooth(0.25, 0.75, k - i)
  return mix(tones[((i % tones.length) + tones.length) % tones.length]!, tones[(((i + 1) % tones.length) + tones.length) % tones.length]!, t)
}
const rocky = (low: Rgb, high: Rgb, scale: number, seed: number) => (d: Vec3): Rgb => { const n = fbm(times(d, scale), 4, seed), pit = noise(times(d, scale * 3.4), seed + 9); return times(mix(low, high, smooth(0.3, 0.7, n)) as Vec3, pit > 0.7 ? 0.76 : 1) }
/** Land and sea, with a coast under the pole where the couch went up. */
const earth = (d: Vec3): Rgb => {
  const n = fbm([d[0] * 2.3 + 1.7, d[1] * 2.3, d[2] * 2.3 + 0.4], 4, 21) + (d[1] > 0.9 ? 0.06 * (d[0] > -0.04 ? 1 : -1) : 0), ice = smooth(-0.84, -0.94, d[1])
  const ground = n > 0.53 ? mix(mix(hex('#4d8a45'), hex('#c2a566'), smooth(0.45, 0.7, noise(times(d, 4), 3))), hex('#8d7355'), smooth(0.62, 0.72, n)) : mix(hex('#123d73'), hex('#2f86a8'), smooth(0.4, 0.53, n))
  return mix(ground, [0.95, 0.97, 1], ice)
}
/** Which way is up on a leaning world. */
const lean = (d: Vec3, tilt: number): Vec3 => { const c = Math.cos(tilt), s = Math.sin(tilt); return [d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]] }

/** Every world and the belt: one mesh, lit from the Sun once and for all. */
export function solarMesh(): MeshData {
  let glow = false
  const s = new Sculpt((p, n, c) => {
    if (glow) return c
    const day = smooth(-0.28, 0.75, dot(n, unit(times(p, -1))))
    return [c[0] * (0.1 + 1.02 * day), c[1] * (0.1 + 0.98 * day), c[2] * (0.15 + 0.9 * day)]
  })
  const globe = (id: string, paint: (d: Vec3) => Rgb, rings: number, segments: number, bump?: (d: Vec3) => number) => {
    const { at, radius } = world(id)
    s.ball(radius, at, p => paint(unit(sub(p, at))), rings, segments, { bump })
  }
  glow = true
  globe('sun', d => { const n = fbm(times(d, 4.5), 4, 2); return mix([1, 0.56, 0.1], [1, 0.95, 0.62], smooth(0.3, 0.66, n)) }, 26, 40)
  glow = false
  globe('mercury', rocky(hex('#6b625c'), hex('#b3a595'), 4, 31), 22, 32, d => 0.03 * (noise(times(d, 5), 4) - 0.5))
  globe('venus', d => bands([hex('#e8c483'), hex('#d89a55'), hex('#f3dcae')], 6, 3.4, 17)(lean(d, 0.5)), 26, 40)
  globe('earth', earth, 60, 88)
  globe('moon', rocky(hex('#8f8f96'), hex('#d9d8d4'), 3.4, 44), 18, 28, d => 0.03 * (noise(times(d, 5), 9) - 0.5))
  globe('mars', d => mix(rocky(hex('#8f3d22'), hex('#d97b45'), 3, 51)(d), [0.96, 0.94, 0.92], smooth(0.9, 0.95, Math.abs(d[1]))), 26, 40)
  globe('jupiter', d => { const u = lean(d, 0.06), spot = Math.hypot((u[1] + 0.32) * 2.1, Math.atan2(u[0], -u[2]) * 0.95); return spot < 0.24 ? mix(hex('#c4472e'), hex('#e59a6e'), spot / 0.24) : bands([hex('#d9b48a'), hex('#a8623f'), hex('#efdcbc'), hex('#c98d5d'), hex('#f5e8d0')], 13, 1.5, 61)(u) }, 48, 68)
  globe('saturn', d => bands([hex('#e6cf9a'), hex('#cda566'), hex('#f3e4bd')], 11, 0.7, 71)(lean(d, 0.42)), 34, 48)
  globe('uranus', d => bands([hex('#9fe0e0'), hex('#7cc7d4'), hex('#c2f0ea')], 5, 0.6, 81)(lean(d, 1.5)), 24, 38)
  globe('neptune', d => bands([hex('#2c55c4'), hex('#3f7be0'), hex('#1f3a99')], 7, 1.6, 91)(lean(d, 0.5)), 24, 38)
  globe('pluto', d => Math.hypot(d[0] * 1.3, d[1] + 0.05 - 0.5 * Math.abs(d[0])) < 0.42 && d[2] > 0 ? hex('#f3e6d2') : rocky(hex('#8a5f48'), hex('#c9a588'), 3, 95)(d), 18, 28)
  const random = seeded(99)
  for (let i = 0; i < 210; i++) {
    const a = i / 210 * 360 + random() * 2, r = BELT.inner + (BELT.outer - BELT.inner) * random(), size = 0.35 + 1.5 * random() ** 3, seed = i
    s.ball([size, size * (0.6 + 0.4 * random()), size * (0.7 + 0.5 * random())], orbit(a, r, (random() - 0.5) * 9), rocky(hex('#6a5d55'), hex('#a08c7a'), 2, seed), 5, 7, { bump: d => 0.5 * (noise(times(d, 1.7), seed) - 0.5) })
  }
  return s.mesh
}
/** See-through things: home's weather and Saturn's and Uranus's rings. */
export function veilMesh(): MeshData {
  const s = new Sculpt()
  const { at, radius } = HOME, n = 72, m = 42
  s.sheet(Array.from({ length: m + 1 }, (_, i) => -1 + 2 * i / m), Array.from({ length: n + 1 }, (_, i) => i / n), (u, v) => {
    const lat = u * Math.PI / 2, a = v * 2 * Math.PI, r = radius * 1.022
    return [at[0] + Math.cos(lat) * Math.cos(a) * r, at[1] + Math.sin(lat) * r, at[2] + Math.cos(lat) * Math.sin(a) * r]
  }, p => { const d = unit(sub(p, at)); return times([1, 1, 1], 0.24 + 0.78 * smooth(-0.3, 0.7, dot(d, unit(times(p, -1))))) }, {
    out: p => sub(p, at),
    alpha: (u, v) => { const lat = u * Math.PI / 2, a = v * 2 * Math.PI; return 0.88 * smooth(0.5, 0.68, fbm([Math.cos(lat) * Math.cos(a) * 3.1 + 5, Math.sin(lat) * 4.4, Math.cos(lat) * Math.sin(a) * 3.1], 4, 15)) },
  })
  const ring = (id: string, tilt: number, pitch: number, inner: number, outer: number, tone: Rgb, strong: number) => {
    const w = world(id)
    s.within({ at: w.at, roll: tilt, pitch }, () => s.sheet(Array.from({ length: 13 }, (_, i) => inner + (outer - inner) * i / 12), Array.from({ length: 81 }, (_, i) => i / 80), (r, v) => [Math.cos(v * 2 * Math.PI) * r, 0, Math.sin(v * 2 * Math.PI) * r],
      p => times(tone as Vec3, 0.7 + 0.5 * noise([Math.hypot(p[0], p[2]) * 1.7, 0, 0], 6)), { flat: [0, 1, 0], alpha: r => { const k = (r - inner) / (outer - inner); return strong * (Math.abs(k - 0.62) < 0.045 ? 0.08 : 0.55 + 0.45 * noise([r * 2.3, 0, 0], 3)) * smooth(0, 0.08, k) * smooth(1, 0.9, k) } }))
  }
  ring('saturn', 0.3, -0.36, 12.5, 23, hex('#ead7ae'), 0.92)
  ring('uranus', 1.3, 0.3, 9.6, 11, hex('#cfeef0'), 0.5)
  return s.mesh
}
/** Stars all round, a river of dust, and nothing that moves. Seen at one distance from the couch. */
export function starsMesh(radius = 900): MeshData {
  const s = new Sculpt(), random = seeded(41), pole = unit([0.4, 0.82, -0.42])
  const card = (d: Vec3, size: number, tone: Rgb, alpha: number) => s.card(times(d, radius), times(d, -1), radius * size, tone, alpha)
  for (let i = 0; i < 1500; i++) {
    const y = random() * 2 - 1, a = random() * 2 * Math.PI, r = Math.sqrt(1 - y * y), d: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r]
    if (i % 3 === 0 && Math.abs(dot(d, pole)) > 0.3) continue
    card(d, 0.0026 + 0.009 * random() ** 7, random() < 0.2 ? [1, 0.8, 0.62] : random() < 0.35 ? [0.66, 0.8, 1] : [1, 1, 1], 0.45 + 0.55 * random())
  }
  const side = unit([pole[1], -pole[0], 0]), front: Vec3 = unit([pole[1] * side[2] - pole[2] * side[1], pole[2] * side[0] - pole[0] * side[2], pole[0] * side[1] - pole[1] * side[0]])
  for (let i = 0; i < 74; i++) { const a = i / 74 * 2 * Math.PI, off = (random() - 0.5) * 0.24, d = unit([0, 1, 2].map(k => side[k]! * Math.cos(a) + front[k]! * Math.sin(a) + pole[k]! * off) as Vec3); card(d, 0.2 + 0.28 * random(), mix([0.32, 0.3, 0.85], [0.95, 0.42, 0.7], random()), 0.055 + 0.075 * random()) }
  return s.mesh
}

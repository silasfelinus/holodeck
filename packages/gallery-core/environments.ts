// The places a gallery can float in (t-032 Phase 2). Each one is a panorama
// (drawn once by galleryEnvironmentShader.ts), a lighting profile, a handful
// of small procedural objects beyond the farthest screen, and optional slow
// motion of those objects. Nothing here is a model file: the meshes are built
// from arithmetic, seeded, and checked against a triangle budget. The
// surroundings never move as a whole, so the visitor always has a steady
// reference, whatever the jellyfish are doing. Pure; local metres round the
// gallery's home spot, y up.
import { DREAM_EYE, FLIGHT_RADIUS, direction } from './dreamscape.ts'
import type { GalleryEnvironment } from './screens.ts'
import { model, whaleColor } from './models.ts'

type Vec3 = [number, number, number]
type Rgb = readonly [number, number, number]
export type BuiltEnvironment = Exclude<GalleryEnvironment, 'void'>
/** lit: solid, with its shading baked into its colours. glow: added light, round soft sprites. soft: see-through round sprites. veil: see-through sheets without a texture. */
export type PropMaterial = 'lit' | 'glow' | 'soft' | 'veil'
export type PropMesh = { positions: number[]; normals: number[]; colors: number[]; uvs: number[]; indices: number[] }
/** Everything a prop may do; all of it is slow, and all of it stops when effects are off. */
export type PropMotion = {
  /** Up and down, metres, once a period. */
  bob?: { height: number; period: number }
  /** Swims round the home spot's upright once a period, seconds. */
  orbit?: number
  /** Rises this far over a period, fading in and out at the ends. */
  rise?: { height: number; period: number }
  /** Swells and narrows like a swimming bell. */
  pulse?: { amount: number; period: number }
  /** Grows and shrinks as a whole by this fraction. */
  breathe?: { amount: number; period: number }
  /** Dims to this fraction and back. */
  twinkle?: { low: number; period: number }
  phase: number
}
export type EnvironmentProp = { name: string; mesh: PropMesh; material: PropMaterial; position: Vec3; motion?: PropMotion }
export type EnvironmentSpec = {
  /** Index the panorama shader knows it by. */
  shader: number
  /** Flat colour behind everything until the panorama is ready. */
  clear: Rgb
  /**
   * The lighting profile. ambient tints everything the page lights itself
   * (gloves, visitors, frames); sky, ground and sun are baked into the solid
   * props once, so an environment adds no live lights to the headset's work.
   */
  ambient: { intensity: number; color: Rgb; ground: Rgb }
  sky: Rgb
  ground: Rgb
  sun: { direction: Vec3; color: Rgb }
  /** Frames round the screens, and the rings of light to stand in. */
  frame: Rgb
  accent: Rgb
}
export const ENVIRONMENTS: Record<BuiltEnvironment, EnvironmentSpec> = {
  'cosmic-void': {
    shader: 0, clear: [0.02, 0.015, 0.06], 
    ambient: { intensity: 0.7, color: [0.86, 0.8, 1], ground: [0.3, 0.2, 0.42] },
    sky: [0.34, 0.3, 0.5], ground: [0.16, 0.1, 0.26], sun: { direction: [0.75, -0.4, 0.3], color: [1.05, 0.86, 0.66] },
    frame: [0.1, 0.08, 0.2], accent: [1, 0.84, 0.5],
  },
  'oceanic-dream': {
    shader: 1, clear: [0.01, 0.07, 0.16], 
    ambient: { intensity: 0.75, color: [0.68, 0.92, 1], ground: [0.05, 0.2, 0.34] },
    sky: [0.5, 0.75, 0.9], ground: [0.12, 0.24, 0.4], sun: { direction: [-0.1, -0.95, 0.25], color: [0.5, 0.75, 0.8] },
    frame: [0.03, 0.14, 0.22], accent: [0.45, 0.95, 1],
  },
  'cloud-kingdom': {
    shader: 2, clear: [0.55, 0.68, 0.88], 
    ambient: { intensity: 0.95, color: [1, 0.95, 0.9], ground: [0.66, 0.56, 0.62] },
    sky: [0.62, 0.68, 0.84], ground: [0.66, 0.5, 0.52], sun: { direction: [-0.6, -0.42, -0.55], color: [0.72, 0.54, 0.36] },
    frame: [0.62, 0.5, 0.36], accent: [1, 0.72, 0.42],
  },
  psychedelia: {
    shader: 3, clear: [0.3, 0.14, 0.24],
    ambient: { intensity: 0.9, color: [1, 0.88, 0.74], ground: [0.3, 0.34, 0.5] },
    sky: [1, 0.95, 0.95], ground: [0.5, 0.42, 0.56], sun: { direction: [0, -0.3, -1], color: [0.4, 0.28, 0.12] },
    frame: [0.42, 0.2, 0.1], accent: [1, 0.8, 0.36],
  },
  bioluminescence: {
    shader: 4, clear: [0.02, 0.12, 0.18],
    ambient: { intensity: 0.75, color: [0.66, 0.92, 1], ground: [0.16, 0.12, 0.3] },
    sky: [0.92, 0.95, 1], ground: [0.8, 0.8, 0.86], sun: { direction: [0, -0.2, -1], color: [0.06, 0.14, 0.16] },
    frame: [0.03, 0.12, 0.2], accent: [0.36, 0.95, 1],
  },
  'the-void': {
    shader: 5, clear: [0.004, 0.003, 0.012],
    ambient: { intensity: 0.5, color: [0.72, 0.62, 1], ground: [0.42, 0.2, 0.72] },
    sky: [1, 1, 1], ground: [1, 1, 1], sun: { direction: [0, -1, 0], color: [0, 0, 0] },
    frame: [0.05, 0.03, 0.12], accent: [0.62, 0.42, 1],
  },
}
/** The panorama's dome: past every prop, well short of the hub. */
export const DOME_RADIUS = 150
/** Props stay between the end of flight and the dome, so nothing can be flown into. */
export const PROP_NEAR = FLIGHT_RADIUS + 2
export const PROP_FAR = 118
/** Triangles a whole environment may spend (Quest 2). */
export const ENVIRONMENT_TRIANGLES = 24_000

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
type Random = () => number
const RAD = Math.PI / 180
const between = (random: Random, a: number, b: number) => a + (b - a) * random()
const empty = (): PropMesh => ({ positions: [], normals: [], colors: [], uvs: [], indices: [] })
const unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
function vertex(m: PropMesh, p: Vec3, n: Vec3, c: Rgb, alpha = 1, u = 0.5, v = 0.5) {
  m.positions.push(...p); m.normals.push(...n); m.colors.push(c[0], c[1], c[2], alpha); m.uvs.push(u, v)
  return m.positions.length / 3 - 1
}
/** A place seen from the home spot: compass turn and height in degrees, distance in metres. */
export function place(yaw: number, elevation: number, distance: number): Vec3 {
  const d = direction(yaw * RAD, elevation * RAD)
  return [d[0] * distance, DREAM_EYE + d[1] * distance, d[2] * distance]
}

/** A round sprite facing the home spot (or `toward`), given relative to the prop's own position. */
function sprite(m: PropMesh, at: Vec3, size: number, color: Rgb, alpha: number, toward: Vec3 = [-at[0], DREAM_EYE - at[1], -at[2]], flat = 1) {
  const n = unit(toward), right = unit(Math.abs(n[1]) > 0.98 ? [1, 0, 0] : cross([0, 1, 0], n)), up = cross(n, right)
  const base = m.positions.length / 3
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
    vertex(m, [0, 1, 2].map(i => at[i]! + (right[i]! * x + up[i]! * y * flat) * size / 2) as Vec3, n, color, alpha, (x + 1) / 2, (y + 1) / 2)
  m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
}
/** Rings of points turned about the upright: profile rows are [radius, height, colour, alpha], bottom to top. */
function lathe(m: PropMesh, rows: readonly (readonly [number, number, Rgb, number?])[], segments: number, centre: Vec3 = [0, 0, 0], wobble: (turn: number, row: number) => number = () => 1) {
  const start = m.positions.length / 3
  rows.forEach(([radius, y, color, alpha = 1], row) => {
    const before = rows[Math.max(0, row - 1)]!, after = rows[Math.min(rows.length - 1, row + 1)]!
    const rise = after[1] - before[1], spread = after[0] - before[0]
    for (let s = 0; s <= segments; s++) {
      const a = s / segments * 2 * Math.PI, r = radius * wobble(s % segments, row)
      vertex(m, [centre[0] + Math.cos(a) * r, centre[1] + y, centre[2] + Math.sin(a) * r], unit([Math.cos(a) * rise, -spread, Math.sin(a) * rise]), color, alpha)
    }
  })
  const w = segments + 1
  for (let row = 0; row + 1 < rows.length; row++) for (let s = 0; s < segments; s++) {
    const a = start + row * w + s, b = a + 1, c = a + w, d = c + 1
    m.indices.push(a, c, b, b, c, d)
  }
}
function ball(m: PropMesh, radius: number, centre: Vec3, color: (height: number, turn: number) => Rgb, rings = 14, segments = 22, squash = 1) {
  const start = m.positions.length / 3
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= segments; s++) {
    const lat = (r / rings - 0.5) * Math.PI, a = s / segments * 2 * Math.PI
    const n: Vec3 = [Math.cos(lat) * Math.cos(a), Math.sin(lat), Math.cos(lat) * Math.sin(a)]
    vertex(m, [centre[0] + n[0] * radius, centre[1] + n[1] * radius * squash, centre[2] + n[2] * radius], n, color(n[1], a))
  }
  const w = segments + 1
  for (let r = 0; r < rings; r++) for (let s = 0; s < segments; s++) {
    const a = start + r * w + s
    m.indices.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
  }
}
/** A rough stone: flat faces, each with its own shade. */
function rock(m: PropMesh, random: Random, centre: Vec3, radius: number, color: Rgb) {
  const g = (1 + Math.sqrt(5)) / 2
  const corners = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as Vec3[])
    .map(c => { const u = unit(c), r = radius * between(random, 0.65, 1.2); return [u[0] * r, u[1] * r, u[2] * r] as Vec3 })
  for (const [a, b, c] of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as const) {
    const A = corners[a]!, B = corners[b]!, C = corners[c]!
    const n = unit([A[0] + B[0] + C[0], A[1] + B[1] + C[1], A[2] + B[2] + C[2]]), shade = between(random, 0.75, 1.1)
    const start = m.positions.length / 3
    for (const p of [A, B, C]) vertex(m, [p[0] + centre[0], p[1] + centre[1], p[2] + centre[2]], n, [color[0] * shade, color[1] * shade, color[2] * shade])
    m.indices.push(start, start + 1, start + 2)
  }
}

// ----- Cosmic Void: nebulae, planets and warm drifting lights -----
function cosmic(): EnvironmentProp[] {
  const random = seeded(41), props: EnvironmentProp[] = []
  for (let layer = 0; layer < 2; layer++) {
    const stars = empty()
    for (let i = 0; i < 620; i++) {
      const y = between(random, -1, 1), a = random() * 2 * Math.PI, r = Math.sqrt(1 - y * y), size = 0.28 + 1.1 * random() ** 6
      const tint: Rgb = random() < 0.2 ? [1, 0.82, 0.66] : random() < 0.35 ? [0.7, 0.82, 1] : [1, 1, 1]
      sprite(stars, [Math.cos(a) * r * 114, DREAM_EYE + y * 114, Math.sin(a) * r * 114], size, tint, between(random, 0.5, 1))
    }
    props.push({ name: 'stars-' + layer, mesh: stars, material: 'glow', position: [0, 0, 0], motion: { twinkle: { low: 0.55, period: 5 + layer * 2.3 }, phase: layer * 0.4 } })
  }
  // The mood picture's golden lights, hung among the screens' far side.
  for (let layer = 0; layer < 3; layer++) {
    const lights = empty()
    for (let i = 0; i < 22; i++) {
      const at = place(random() * 360, between(random, -45, 55), between(random, 36, 70)), size = 1.4 + 3.8 * random() ** 1.6
      sprite(lights, at, size, [1, 0.74, 0.42], 0.5)
      sprite(lights, at, size * 0.42, [1, 0.93, 0.76], 0.9)
    }
    props.push({ name: 'lights-' + layer, mesh: lights, material: 'glow', position: [0, 0, 0], motion: { twinkle: { low: 0.6, period: 9 + layer * 3 }, bob: { height: 0.5, period: 26 + layer * 7 }, phase: layer * 0.31 } })
  }
  const giant = empty()
  const bands: Rgb[] = [[0.16, 0.34, 0.5], [0.3, 0.55, 0.68], [0.2, 0.42, 0.6], [0.46, 0.68, 0.76], [0.22, 0.4, 0.62]]
  ball(giant, 10, [0, 0, 0], h => { const t = (h + 1) / 2 * 11 + Math.sin(h * 9) * 0.4, i = ((Math.floor(t) % 5) + 5) % 5; return mix(bands[i]!, bands[(i + 1) % 5]!, t - Math.floor(t)) }, 28, 36)
  props.push({ name: 'ringed-planet', mesh: giant, material: 'lit', position: place(46, 24, 92) })
  const rings = empty(), planet = place(46, 24, 92), line = unit([planet[0], planet[1] - DREAM_EYE, planet[2]])
  const across: Vec3 = unit([line[2], -0.28, -line[0]]), away = unit([line[0], line[1] + 0.42, line[2]])
  for (const [inner, outer, color, alpha] of [[13, 16, [0.9, 0.76, 0.6], 0.55], [16.5, 19.5, [0.72, 0.62, 0.78], 0.35]] as [number, number, Rgb, number][]) {
    const start = rings.positions.length / 3
    // Tipped toward the visitor so the ring reads as a ring.
    for (let s = 0; s <= 72; s++) for (const r of [inner, outer]) {
      const a = s / 72 * 2 * Math.PI
      vertex(rings, [0, 1, 2].map(i => (across[i]! * Math.cos(a) + away[i]! * Math.sin(a)) * r) as Vec3, [0, 1, 0], color, alpha * (0.75 + 0.25 * Math.sin(r * 5)))
    }
    for (let s = 0; s < 72; s++) { const a = start + s * 2; rings.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  }
  props.push({ name: 'planet-rings', mesh: rings, material: 'veil', position: planet })
  const moons: [number, number, number, number, Rgb][] = [[78, 12, 70, 3.2, [0.72, 0.52, 0.46]], [-58, 34, 84, 4.4, [0.62, 0.58, 0.74]], [-132, 16, 76, 6, [0.78, 0.5, 0.36]]]
  moons.forEach(([yaw, elevation, distance, radius, color], i) => {
    const moon = empty()
    ball(moon, radius, [0, 0, 0], (h, a) => { const k = 0.85 + 0.15 * Math.sin(h * 7 + Math.sin(a * 2) * 1.5); return [color[0] * k, color[1] * k, color[2] * k] }, 16, 24)
    props.push({ name: 'moon-' + i, mesh: moon, material: 'lit', position: place(yaw, elevation, distance) })
  })
  const belt = empty()
  for (let i = 0; i < 44; i++) rock(belt, random, place(between(random, -150, 30), -22 + between(random, -5, 5) + 7 * Math.sin(i), between(random, 48, 66)), between(random, 0.35, 1.7), [0.5, 0.42, 0.48])
  props.push({ name: 'asteroids', mesh: belt, material: 'lit', position: [0, 0, 0], motion: { bob: { height: 0.4, period: 34 }, phase: 0.1 } })
  // A comet falling past, its tail blown away from the visitor's side of the sky.
  const comet = empty(), head: Vec3 = place(-24, 38, 82), drift = unit([-0.78, 0.5, 0.25])
  for (let i = 0; i < 26; i++) {
    const t = i / 25, at: Vec3 = [drift[0] * 38 * t ** 1.3, drift[1] * 38 * t ** 1.3 + 2.5 * t * t, drift[2] * 38 * t]
    sprite(comet, at, 3 + 11 * t, mix([0.8, 0.95, 1], [0.42, 0.46, 1], t), 0.34 * (1 - t) ** 1.4, [-head[0] - at[0], DREAM_EYE - head[1] - at[1], -head[2] - at[2]])
  }
  sprite(comet, [0, 0, 0], 5.5, [0.85, 0.96, 1], 0.8, [-head[0], -head[1], -head[2]]); sprite(comet, [0, 0, 0], 2.2, [1, 1, 1], 1, [-head[0], -head[1], -head[2]])
  props.push({ name: 'comet', mesh: comet, material: 'glow', position: head, motion: { bob: { height: 1.5, period: 70 }, phase: 0 } })
  return props
}

// ----- Oceanic Dream: jellyfish, bubbles, fish and coral spires -----
function jellyfish(random: Random, bell: Rgb, glow: Rgb): PropMesh {
  const m = empty()
  const rows = Array.from({ length: 9 }, (_, i) => {
    const a = i / 8 * Math.PI / 2
    return [Math.cos(a) * 1 + (i === 0 ? 0.06 : 0), Math.sin(a) * 0.72, mix(glow, bell, i / 8), 0.5 - 0.2 * i / 8] as const
  })
  // The skirt curls in under the bell, scalloped.
  lathe(m, [[0.82, -0.12, glow, 0.85], ...rows], 28, [0, 0, 0], (s, row) => row <= 1 ? 1 + 0.035 * Math.cos(s / 28 * 2 * Math.PI * 7) : 1)
  // Ribs of light up the bell.
  const ribbon = (x: number, z: number, length: number, width: number, color: Rgb, alpha: number, sway: number) => {
    const start = m.positions.length / 3, steps = 12
    const side = unit([-z, 0, x || 0.001])
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, w = width * (width > 0.1 ? Math.sin(Math.min(1, t * 3 + 0.12) * Math.PI / 2) * (1 - 0.75 * t) : 1 - 0.8 * t) / 2, wave = Math.sin(t * 7 + sway) * 0.16 * t + Math.sin(sway) * 0.3 * t * t
      for (const s of [-1, 1]) vertex(m, [x * (1 - 0.35 * t) + side[0] * (w * s + wave), -0.08 - t * length, z * (1 - 0.35 * t) + side[2] * (w * s + wave)], unit([x, 0, z || 0.001]), mix(color, bell, t), alpha * (1 - t) ** 0.7)
    }
    for (let i = 0; i < steps; i++) { const a = start + i * 2; m.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * Math.PI; ribbon(Math.cos(a) * 0.86, Math.sin(a) * 0.86, between(random, 2.2, 3.8), 0.05, glow, 0.7, random() * 6) }
  for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * Math.PI; ribbon(Math.cos(a) * 0.24, Math.sin(a) * 0.24, between(random, 1.4, 2.2), 0.3, [1, 0.62, 0.72], 0.8, random() * 6) }
  return m
}
function scaled(m: PropMesh, k: number): PropMesh { return { ...m, positions: m.positions.map(v => v * k) } }
function oceanic(): EnvironmentProp[] {
  const random = seeded(73), props: EnvironmentProp[] = []
  const jellies: [number, number, number, number, Rgb, Rgb][] = [
    [38, 24, 42, 6.2, [0.32, 0.56, 1], [1, 0.55, 0.86]], [-46, 14, 48, 4.6, [0.6, 0.42, 1], [0.5, 0.9, 1]], [104, 6, 50, 5, [0.3, 0.75, 0.95], [1, 0.72, 0.5]],
    [-112, 28, 46, 5.4, [0.45, 0.5, 1], [1, 0.5, 0.75]], [168, 10, 54, 4.2, [0.3, 0.6, 1], [0.6, 1, 0.9]], [4, 44, 58, 3.6, [0.55, 0.5, 1], [1, 0.7, 0.9]],
  ]
  jellies.forEach(([yaw, elevation, distance, size, bell, glow], i) => props.push({
    name: 'jellyfish-' + i, mesh: scaled(jellyfish(random, bell, glow), size), material: 'veil', position: place(yaw, elevation, distance),
    motion: { bob: { height: 1.6, period: 17 + i * 2 }, pulse: { amount: 0.08, period: 5.5 + i * 0.6 }, phase: i * 0.37 },
  }))
  const snow = empty()
  for (let i = 0; i < 420; i++) sprite(snow, place(random() * 360, between(random, -60, 60), between(random, 34, 80)), between(random, 0.06, 0.24), [0.7, 0.92, 1], between(random, 0.3, 0.8))
  props.push({ name: 'marine-snow', mesh: snow, material: 'glow', position: [0, 0, 0], motion: { bob: { height: 0.7, period: 38 }, phase: 0 } })
  for (let c = 0; c < 5; c++) {
    const bubbles = empty(), at = place(-150 + c * 71, -26, between(random, 40, 54))
    for (let i = 0; i < 18; i++) {
      const p: Vec3 = [between(random, -1.6, 1.6), i * 0.8 + random(), between(random, -1.6, 1.6)]
      sprite(bubbles, p, between(random, 0.18, 0.7), [0.75, 0.95, 1], 0.75, [-at[0], 0, -at[2]])
    }
    props.push({ name: 'bubbles-' + c, mesh: bubbles, material: 'glow', position: at, motion: { rise: { height: 34, period: 46 + c * 5 }, phase: c * 0.21 } })
  }
  for (let school = 0; school < 2; school++) {
    const fish = empty(), color: Rgb = school ? [1, 0.68, 0.3] : [0.75, 0.88, 1]
    const around = 40 + school * 14, start = school * 160
    for (let i = 0; i < 46; i++) {
      const yaw = start + between(random, -16, 16), p = place(yaw, (school ? -10 : 8) + between(random, -5, 5), around + between(random, -3, 3)), l = between(random, 0.5, 0.95)
      // Swimming the way the school circles: a slim body and a tail fin.
      const ahead: Vec3 = [Math.cos(yaw * RAD), 0, -Math.sin(yaw * RAD)], out: Vec3 = [Math.sin(yaw * RAD), 0, Math.cos(yaw * RAD)]
      const base = fish.positions.length / 3
      for (const [f, u, o, shade] of [[0.5, 0, 0, 1], [0, 0.18, 0, 0.75], [0, -0.16, 0, 1.1], [0, 0, -0.1, 1], [0, 0, 0.1, 0.9], [-0.42, 0, 0, 0.9], [-0.66, 0.2, 0, 0.8], [-0.66, -0.18, 0, 0.8]] as const)
        vertex(fish, [0, 1, 2].map(k => p[k]! + (ahead[k]! * f + (k === 1 ? u : 0) + out[k]! * o) * l) as Vec3, unit([out[0] * Math.sign(o || -1), u * 3, out[2] * Math.sign(o || -1)]), [color[0] * shade, color[1] * shade, color[2] * shade])
      for (const [a, b, c] of [[0, 1, 3], [0, 3, 2], [0, 4, 1], [0, 2, 4], [5, 3, 1], [5, 2, 3], [5, 1, 4], [5, 4, 2], [5, 6, 7]] as const) fish.indices.push(base + a, base + b, base + c)
    }
    props.push({ name: 'fish-' + school, mesh: fish, material: 'lit', position: [0, 0, 0], motion: { orbit: 210 + school * 60, bob: { height: 0.8, period: 23 }, phase: 0 } })
  }
  // Coral spires climb out of the deep.
  const spires: [number, number, number, number][] = [[22, 62, 7, 42], [-28, 70, 9, 50], [74, 58, 6, 38], [-86, 64, 8, 45], [138, 66, 8, 48], [-160, 60, 6, 40]]
  const coral = empty(), lights = empty()
  for (const [yaw, distance, width, height] of spires) {
    const foot = place(yaw, 0, distance); foot[1] = -46
    const bumps = Array.from({ length: 16 * 9 }, () => between(random, 0.75, 1.25))
    lathe(coral, Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [width * (1 - t) ** 0.7 * (1 + 0.25 * Math.sin(t * 14)) + 0.15, t * height, mix([0.06, 0.16, 0.28], [0.42, 0.36, 0.56], t)] as const }), 16, foot, (s, row) => bumps[row * 16 + s]!)
    for (let i = 0; i < 26; i++) {
      const t = between(random, 0.35, 0.98), a = random() * 2 * Math.PI, r = width * (1 - t) ** 0.7 * 1.05 + 0.3
      const p: Vec3 = [foot[0] + Math.cos(a) * r, foot[1] + t * height, foot[2] + Math.sin(a) * r]
      sprite(lights, p, between(random, 0.5, 1.7), ([[1, 0.36, 0.5], [1, 0.55, 0.3], [0.7, 0.4, 1], [0.3, 0.95, 0.85]] as Rgb[])[Math.floor(random() * 4)]!, 0.6)
    }
  }
  // A whale going by, far enough off to be a slow blue shape first.
  const whale = empty(), W = 15, made = model('gallery-whale'), along = (t: number): Vec3 => [(t - 0.5) * W, Math.sin(t * Math.PI) * 0.7 + 1.6 * Math.max(0, t - 0.72) ** 1.5 * 6, 0]
  const girth = (t: number) => 2.15 * Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.04) ** 0.62) ** 0.85 + 0.12, around = 14, rows = 18, first = whale.positions.length / 3
  if (made) {
    const at = (list: Float32Array, v: number, k: number): Vec3 => [list[v * 3]! * k, list[v * 3 + 1]! * k, list[v * 3 + 2]! * k]
    for (let v = 0; v < made.part.length; v++) { const n = at(made.normals, v, 1); vertex(whale, at(made.positions, v, W * 1.12), n, whaleColor(made.positions[v * 3]!, n[1], made.open[v]!)) }
    for (const i of made.indices) whale.indices.push(i)
  } else {
    for (let r = 0; r <= rows; r++) for (let s = 0; s <= around; s++) {
      const t = r / rows, a = s / around * 2 * Math.PI, c = along(t), g = girth(t), n: Vec3 = [0, Math.sin(a), Math.cos(a)], belly = Math.max(0, -Math.sin(a) - 0.25)
      vertex(whale, [c[0], c[1] + n[1] * g * 0.86, n[2] * g], n, mix([0.16, 0.34, 0.5], [0.72, 0.84, 0.9], Math.min(1, belly * 1.8) * (t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) * 5))))
    }
    for (let r = 0; r < rows; r++) for (let s = 0; s < around; s++) { const a = first + r * (around + 1) + s, w = around + 1; whale.indices.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
    const fin = (points: Vec3[], color: Rgb) => { const b = whale.positions.length / 3; for (const p of points) vertex(whale, p, [0, 1, 0], color); for (let i = 1; i + 1 < points.length; i++) whale.indices.push(b, b + i, b + i + 1) }
    const tail = along(1)
    for (const z of [-1, 1]) {
      fin([[tail[0] - 0.7, tail[1], 0], [tail[0] + 0.5, tail[1] + 0.35, z * 1.2], [tail[0] + 2.1, tail[1] + 0.75, z * 3.1], [tail[0] + 1.35, tail[1] + 0.45, z * 1.3], [tail[0] + 0.9, tail[1] + 0.2, 0]], [0.2, 0.4, 0.56])
      fin([[-3.9, -0.7, z * 1.7], [-3, -1.6, z * 3.4], [-0.9, -2.5, z * 5], [-1.5, -1.5, z * 3.1], [-2.3, -0.8, z * 1.8]], [0.22, 0.42, 0.58])
    }
    fin([[2.4, along(0.66)[1] + 1.1, 0], [3.7, along(0.72)[1] + 1.9, 0], [3.5, along(0.72)[1] + 0.9, 0]], [0.18, 0.36, 0.52])
  }
  // It swims the way it circles: turned so that its nose leads.
  const berth = place(72, 17, 74), swim = Math.atan2(berth[0], berth[2]), cw = Math.cos(swim), sw = Math.sin(swim)
  for (const list of [whale.positions, whale.normals]) for (let v = 0; v < list.length; v += 3) { const x = -list[v]!, z = -list[v + 2]!; list[v] = x * cw + z * sw; list[v + 2] = -x * sw + z * cw }
  for (let v = 0; v < whale.positions.length; v += 3) for (let k = 0; k < 3; k++) whale.positions[v + k]! += berth[k]!
  props.push({ name: 'whale', mesh: whale, material: 'lit', position: [0, 0, 0], motion: { orbit: 420, bob: { height: 1.6, period: 44 }, phase: 0.4 } })
  props.push({ name: 'coral-spires', mesh: coral, material: 'lit', position: [0, 0, 0] })
  props.push({ name: 'coral-lights', mesh: lights, material: 'glow', position: [0, 0, 0], motion: { twinkle: { low: 0.55, period: 8 }, phase: 0 } })
  return props
}

// ----- Cloud Kingdom: floating islands, waterfalls, birds and cloud banks -----
function island(random: Random, size: number, castle: boolean): PropMesh {
  const m = empty()
  const bumps = Array.from({ length: 18 * 8 }, () => between(random, 0.78, 1.2))
  const rim = Array.from({ length: 18 }, () => between(random, 0.85, 1.12))
  const stone: Rgb = [0.62, 0.5, 0.46], earth: Rgb = [0.74, 0.58, 0.46], grass: Rgb = [0.36, 0.56, 0.24]
  lathe(m, [[0.02, -1.4, stone], [0.12, -1.16, stone], [0.3, -0.98, earth], [0.34, -0.74, stone], [0.58, -0.55, earth], [0.62, -0.36, stone], [0.88, -0.2, earth], [1, -0.02, earth]].map(([r, y, c]) => [(r as number) * size, (y as number) * size, c as Rgb] as const),
    18, [0, 0, 0], (s, row) => row === 7 ? rim[s]! : bumps[row * 18 + s]!)
  lathe(m, [[1, -0.02, grass], [0.92, 0.07, [0.44, 0.66, 0.28]], [0.6, 0.14, [0.5, 0.7, 0.32]], [0.25, 0.2, grass], [0, 0.21, grass]].map(([r, y, c]) => [(r as number) * size, (y as number) * size, c as Rgb] as const),
    18, [0, 0, 0], (s, row) => row === 0 ? rim[s]! : 1)
  for (let i = 0; i < 16; i++) {
    const a = random() * 2 * Math.PI, r = between(random, castle ? 0.5 : 0.1, 0.85) * size, h = between(random, 0.1, 0.22) * size
    ball(m, h * 0.55, [Math.cos(a) * r, 0.12 * size + h * 0.7, Math.sin(a) * r], y => mix([0.2, 0.36, 0.16], [0.46, 0.66, 0.26], (y + 1) / 2), 5, 8, 1.15)
  }
  if (castle) {
    const wall: Rgb = [0.94, 0.86, 0.76], roof: Rgb = [0.36, 0.42, 0.68], gold: Rgb = [1, 0.8, 0.44]
    for (const [x, z, r, h] of [[0, 0, 0.13, 0.75], [0.2, 0.08, 0.08, 0.5], [-0.19, 0.1, 0.085, 0.56], [0.08, -0.2, 0.075, 0.44], [-0.1, -0.18, 0.07, 0.62], [0.32, -0.08, 0.06, 0.32], [-0.33, -0.04, 0.06, 0.34]] as const) {
      const at: Vec3 = [x * size, 0.17 * size, z * size]
      lathe(m, [[r * size, 0, wall], [r * size * 0.92, h * size * 0.86, wall], [r * size * 1.12, h * size * 0.9, gold], [r * size * 1.12, h * size * 0.96, wall]], 12, at)
      lathe(m, [[r * size * 1.22, h * size * 0.96, roof], [0, h * size * 0.96 + r * size * 2.6, roof]], 12, at)
    }
  }
  return m
}
function clouds(): EnvironmentProp[] {
  const random = seeded(97), props: EnvironmentProp[] = []
  const puffs: { at: Vec3; size: number; color: Rgb; alpha: number; far: number }[] = []
  for (let bank = 0; bank < 46; bank++) {
    const yaw = random() * 360, low = random() < 0.75, elevation = low ? between(random, -30, -3) : between(random, 2, 20), distance = between(random, 60, 108), width = between(random, 9, 22)
    for (let i = 0; i < 11; i++) {
      const at = place(yaw + between(random, -1, 1) * width / distance / RAD, elevation + between(random, -0.5, 1) * width / distance / RAD * 0.4, distance + between(random, -5, 5))
      const lit = (at[1] - DREAM_EYE) / distance - Math.tan(elevation * RAD)
      puffs.push({ at, size: between(random, 0.45, 0.95) * width * 0.8, color: mix([0.8, 0.7, 0.84], [1, 0.95, 0.9], Math.min(1, Math.max(0, 0.5 + lit * 9))), alpha: low ? 0.85 : 0.6, far: distance })
    }
  }
  // Farthest first, so nearer cloud always covers farther cloud.
  puffs.sort((a, b) => Math.hypot(...b.at) - Math.hypot(...a.at))
  const bank = empty()
  for (const p of puffs) sprite(bank, p.at, p.size, p.color, p.alpha, undefined, 0.62)
  props.push({ name: 'cloud-banks', mesh: bank, material: 'soft', position: [0, 0, 0], motion: { bob: { height: 0.9, period: 58 }, phase: 0 } })
  const islands: [number, number, number, number, boolean, boolean][] = [
    [-40, 7, 58, 10, true, true], [46, 11, 66, 11, true, true], [8, -9, 74, 6, false, false], [108, 2, 62, 9, false, true], [-108, 13, 70, 10, true, false], [172, 5, 66, 8, false, true], [-72, -14, 80, 5, false, false],
  ]
  islands.forEach(([yaw, elevation, distance, size, castle, falls], i) => {
    const position = place(yaw, elevation, distance), motion: PropMotion = { bob: { height: 0.5, period: 31 + i * 4 }, phase: i * 0.23 }
    props.push({ name: 'island-' + i, mesh: island(random, size, castle), material: 'lit', position, motion })
    if (!falls) return
    // Water leaves the rim on the side facing the visitor and thins into mist.
    const water = empty(), inward = unit([-position[0], 0, -position[2]]), side: Vec3 = [inward[2], 0, -inward[0]]
    const start = water.positions.length / 3
    for (let s = 0; s <= 10; s++) for (const e of [-1, 0, 1]) {
      const t = s / 10, w = size * (0.09 + 0.05 * t), out = size * (1.02 + 0.1 * Math.sqrt(t))
      vertex(water, [inward[0] * out + side[0] * w * e, size * (0.05 - 1.9 * t), inward[2] * out + side[2] * w * e], inward, [0.9, 0.96, 1], (e ? 0.35 : 0.85) * (1 - t) ** 0.8)
    }
    for (let s = 0; s < 10; s++) for (const c of [0, 1]) { const a = start + s * 3 + c; water.indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3) }
    props.push({ name: 'waterfall-' + i, mesh: water, material: 'veil', position, motion })
  })
  // Balloons on their way between the islands.
  const cloths: [Rgb, Rgb][] = [[[0.93, 0.36, 0.3], [1, 0.88, 0.66]], [[0.2, 0.56, 0.66], [1, 0.95, 0.86]], [[0.95, 0.68, 0.24], [0.66, 0.24, 0.42]]]
  const balloons = empty()
  for (const [i, [yaw, elevation, distance, size]] of ([[18, 21, 54, 4.6], [-68, 17, 66, 4], [142, 24, 60, 4.8]] as const).entries()) {
    const m = empty(), [a, b] = cloths[i]!, gores = 16
    // Each gore keeps one colour: the shape is turned once for either, leaving the other's gores out.
    const profile = [[0.24, -1.12], [0.52, -0.72], [0.85, -0.22], [1, 0.22], [0.9, 0.62], [0.58, 0.9], [0, 1.02]] as const
    for (let g = 0; g < gores; g++) for (let r = 0; r + 1 < profile.length; r++) {
      const [r0, y0] = profile[r]!, [r1, y1] = profile[r + 1]!, t0 = g / gores * 2 * Math.PI, t1 = (g + 1) / gores * 2 * Math.PI, c = r === 3 ? b : g % 2 ? a : b, base = m.positions.length / 3
      for (const [t, q, y] of [[t0, r0, y0], [t1, r0, y0], [t1, r1, y1], [t0, r1, y1]] as const) vertex(m, [Math.cos(t) * q * size, y * size, Math.sin(t) * q * size], unit([Math.cos(t) * q, y * 0.9, Math.sin(t) * q]), c)
      m.indices.push(base, base + 2, base + 1, base, base + 3, base + 2)
    }
    const wicker: Rgb = [0.4, 0.27, 0.17]
    lathe(m, [[0.01 * size, -1.86 * size, wicker], [0.15 * size, -1.86 * size, wicker], [0.18 * size, -1.62 * size, [0.62, 0.43, 0.26]]], 8)
    for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2 + 0.4, base = m.positions.length / 3; for (const [q, y, w] of [[0.17, -1.62, 0.012], [0.24, -1.12, 0.012]] as const) for (const e of [-1, 1]) vertex(m, [Math.cos(t + e * 0.06) * q * size, y * size, Math.sin(t + e * 0.06) * q * size + w], [0, 0, 1], [0.35, 0.25, 0.2]); m.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2) }
    const at = place(yaw, elevation, distance), base = balloons.positions.length / 3
    m.positions.forEach((v, n) => balloons.positions.push(v + at[n % 3]!))
    balloons.normals.push(...m.normals); balloons.colors.push(...m.colors); balloons.uvs.push(...m.uvs); for (const n of m.indices) balloons.indices.push(base + n)
  }
  props.push({ name: 'balloons', mesh: balloons, material: 'lit', position: [0, 0, 0], motion: { bob: { height: 1.8, period: 47 }, phase: 0.2 } })
  for (let flock = 0; flock < 2; flock++) {
    const birds = empty(), start = flock * 150 - 20
    for (let i = 0; i < 9; i++) {
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, yaw = start - row * 2.6
      const p = place(yaw, 21 + flock * 7 + between(random, -1, 1), 46 + flock * 12 + side * row * 1.7), l = between(random, 0.8, 1.1)
      const ahead: Vec3 = [Math.cos(yaw * RAD), 0, -Math.sin(yaw * RAD)], out: Vec3 = [Math.sin(yaw * RAD), 0, Math.cos(yaw * RAD)], lift = between(random, 0.15, 0.5)
      const base = birds.positions.length / 3, dark: Rgb = [0.3, 0.22, 0.28]
      for (const [f, u, o] of [[0.42, 0, 0], [-0.4, 0, 0], [0.12, 0.05, 0.05], [0.1, lift, 0.75], [-0.3, lift * 0.6, 1.6], [0.1, lift, -0.75], [-0.3, lift * 0.6, -1.6], [-0.08, 0, 0], [-0.1, lift, 0.75], [-0.1, lift, -0.75]] as const)
        vertex(birds, [0, 1, 2].map(k => p[k]! + (ahead[k]! * f + (k === 1 ? u : 0) + out[k]! * o) * l) as Vec3, [0, 1, 0], dark)
      for (const [a, b, c] of [[0, 1, 2], [2, 7, 3], [3, 7, 8], [3, 8, 4], [2, 5, 7], [5, 9, 7], [5, 6, 9]] as const) birds.indices.push(base + a, base + b, base + c)
    }
    props.push({ name: 'birds-' + flock, mesh: birds, material: 'lit', position: [0, 0, 0], motion: { orbit: 150 + flock * 45, bob: { height: 1.2, period: 19 }, phase: 0 } })
  }
  return props
}

// ----- The ground the last three stand on: a storey for giants below the visitor, where their panoramas paint it -----
const GROUND = -34
const onGround = (yaw: number, distance: number, y = GROUND): Vec3 => { const p = place(yaw, 0, distance); return [p[0], y, p[2]] }
/** A round stalk along a bending line; the colour may follow the way up and how squarely the surface faces the visitor. */
function stalk(m: PropMesh, line: (t: number) => Vec3, radius: (t: number) => number, color: (t: number, facing: number) => Rgb, rows: number, segments: number) {
  const start = m.positions.length / 3
  for (let row = 0; row <= rows; row++) {
    const t = row / rows, at = line(t), toward = unit([-at[0], 0, -at[2]])
    for (let s = 0; s <= segments; s++) {
      const a = s / segments * 2 * Math.PI, n: Vec3 = [Math.cos(a), 0, Math.sin(a)], r = radius(t)
      vertex(m, [at[0] + n[0] * r, at[1], at[2] + n[2] * r], n, color(t, n[0] * toward[0] + n[2] * toward[2]))
    }
  }
  const w = segments + 1
  for (let row = 0; row < rows; row++) for (let s = 0; s < segments; s++) { const a = start + row * w + s; m.indices.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) }
}

// ----- Psychedelia: beaded rings round the sun, round-headed pillars and slow ringed balls -----
const TRIP: Rgb[] = [[0.12, 0.2, 0.62], [0.12, 0.62, 0.68], [1, 0.88, 0.6], [1, 0.52, 0.14], [0.8, 0.14, 0.34]]
const trip = (t: number): Rgb => { const k = (t - Math.floor(t)) * 5, i = Math.floor(k); return mix(TRIP[i % 5]!, TRIP[(i + 1) % 5]!, k - i) }
function psychedelic(): EnvironmentProp[] {
  const random = seeded(131), props: EnvironmentProp[] = []
  // Three rings of beads, one inside another down the line to the sun.
  for (const [i, [distance, radius, beads, hue]] of ([[62, 28, 36, 0.66], [84, 27.5, 32, 0.8], [104, 24, 28, 0.5]] as const).entries()) {
    const ring = empty(), at = place(0, 22.8, distance), out = unit([at[0], at[1] - DREAM_EYE, at[2]]), up = cross(out, [1, 0, 0])
    for (let b = 0; b < beads; b++) {
      const a = b / beads * 2 * Math.PI, size = radius * Math.PI / beads * (b % 2 ? 0.8 : 1.16)
      const centre = [0, 1, 2].map(k => ((k === 0 ? 1 : 0) * Math.cos(a) + up[k]! * Math.sin(a)) * radius) as Vec3
      ball(ring, size, centre, h => trip(hue + (b % 2) * 0.1 + h * 0.05), 5, 8)
    }
    props.push({ name: 'bead-ring-' + i, mesh: ring, material: 'lit', position: at, motion: { breathe: { amount: 0.025, period: 19 + i * 4 }, phase: i * 0.33 } })
  }
  // Pillars stand on the plain in loose groves, leaving the river's way to the sun open.
  const pillars = empty(), feet = empty()
  for (let i = 0; i < 38; i++) {
    const yaw = 16 + (i * 137.5) % 328, distance = between(random, 40, 96), foot = onGround(yaw, distance), width = between(random, 1.1, 2.7), height = between(random, 10, 30) + (i % 5 ? 0 : 14)
    const hue = random(), bands = between(random, 0.35, 0.8)
    lathe(pillars, [...[0, 0.25, 0.5, 0.75].map(t => [1.3 - 0.4 * t, t * (height - width)] as const), ...[0, 24, 46, 68, 90].map(a => [Math.cos(a * RAD), height - width + Math.sin(a * RAD) * width] as const)]
      .map(([r, y]) => [r * width, y, mix([0.1, 0.12, 0.3], trip(hue + y / height * bands), 0.3 + 0.7 * Math.min(1, y / height * 1.4))] as const), 10, foot)
    sprite(feet, [foot[0], foot[1] + 2, foot[2]], width * 7, trip(hue + 0.1), 0.32)
  }
  props.push({ name: 'pillars', mesh: pillars, material: 'lit', position: [0, 0, 0] })
  props.push({ name: 'pillar-pools', mesh: feet, material: 'glow', position: [0, 0, 0], motion: { twinkle: { low: 0.7, period: 16 }, phase: 0 } })
  // Lotuses opening along the river's banks, petals in every colour there is.
  const lotuses = empty()
  for (const [yaw, distance, size] of [[-13, 48, 5], [14, 54, 6], [-19, 72, 8], [21, 80, 9], [94, 52, 6], [-88, 56, 6.5], [178, 58, 7]] as const) {
    const foot = onGround(yaw, distance), hue = random()
    for (const [ring, count, lean, long] of [[0, 9, 0.35, 1], [1, 7, 0.85, 0.86], [2, 5, 1.25, 0.66]] as const) for (let k = 0; k < count; k++) {
      const a = (k + ring * 0.5) / count * 2 * Math.PI, out: Vec3 = [Math.cos(a), 0, Math.sin(a)], side: Vec3 = [-out[2], 0, out[0]], base = lotuses.positions.length / 3
      for (const [t, w] of [[0, 0.1], [0.45, 0.3], [1, 0.02]] as const) for (const e of [-1, 0, 1]) {
        const far = Math.cos(lean * (0.5 + t * 0.5)) * t * long * size, up = Math.sin(lean * (0.5 + t * 0.6)) * t * long * size + (e ? 0.08 * size * t : 0)
        vertex(lotuses, [foot[0] + out[0] * far + side[0] * w * e * size, foot[1] + 0.4 + up, foot[2] + out[2] * far + side[2] * w * e * size], unit([-out[0] * 0.5, 1, -out[2] * 0.5]), mix(trip(hue + ring * 0.22 + t * 0.3), [1, 0.95, 0.8], t * 0.35))
      }
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const q = base + r * 3 + c; lotuses.indices.push(q, q + 1, q + 3, q + 1, q + 4, q + 3) }
    }
    ball(lotuses, size * 0.17, [foot[0], foot[1] + size * 0.2, foot[2]], () => [1, 0.86, 0.36], 5, 8)
  }
  props.push({ name: 'lotuses', mesh: lotuses, material: 'lit', position: [0, 0, 0] })
  // Balls banded like targets, always face on to the visitor.
  for (const [i, [yaw, elevation, distance, radius]] of ([[-52, 16, 54, 6.5], [58, 24, 60, 7.5], [112, 4, 50, 5], [-104, 20, 58, 7], [158, 26, 66, 8.5], [-150, 2, 48, 4.6], [36, -20, 52, 4], [-30, -24, 56, 4.4]] as const).entries()) {
    const m = empty(), position = place(yaw, elevation, distance), toward = unit([-position[0], DREAM_EYE - position[1], -position[2]]), right = unit(cross([0, 1, 0], toward)), up = cross(toward, right), hue = i * 0.37
    // Turned so that its pole looks at the visitor and the bands run round it.
    ball(m, radius, [0, 0, 0], h => { const t = (1 - h) * 3.4, whole = Math.floor(t), part = Math.min(1, (t - whole) * 3.5); return mix(trip(hue + (whole - 1) * 0.31), trip(hue + whole * 0.31), part) }, 16, 24)
    for (const list of [m.positions, m.normals]) for (let v = 0; v < list.length; v += 3) {
      const [x, y, z] = [list[v]!, list[v + 1]!, list[v + 2]!]
      for (let k = 0; k < 3; k++) list[v + k] = right[k]! * x + toward[k]! * y + up[k]! * z
    }
    props.push({ name: 'target-' + i, mesh: m, material: 'lit', position, motion: { bob: { height: 1.4, period: 27 + i * 3 }, phase: i * 0.29 } })
  }
  for (let c = 0; c < 3; c++) {
    const bubbles = empty()
    for (let i = 0; i < 34; i++) { const p = onGround(random() * 360, between(random, 38, 76), between(random, -30, 6)); sprite(bubbles, p, between(random, 0.5, 2.1), trip(random()), 0.55) }
    props.push({ name: 'bubbles-' + c, mesh: bubbles, material: 'glow', position: [0, 0, 0], motion: { rise: { height: 26, period: 70 + c * 9 }, phase: c / 3 } })
  }
  return props
}

// ----- Bioluminescence: mushrooms as tall as houses, old trunks, spores and fireflies -----
type Glow = { stem: Rgb; root: Rgb; cap: Rgb; brim: Rgb; gills: Rgb }
const COLD: Glow = { stem: [0.3, 0.78, 1], root: [0.05, 0.12, 0.44], cap: [0.07, 0.2, 0.62], brim: [0.24, 0.72, 1], gills: [0.55, 0.98, 1] }
const WARM: Glow = { stem: [1, 0.72, 0.28], root: [0.86, 0.26, 0.06], cap: [0.2, 0.16, 0.66], brim: [0.86, 0.34, 0.88], gills: [1, 0.66, 0.42] }
function mushroom(m: PropMesh, spots: PropMesh, random: Random, foot: Vec3, height: number, radius: number, lean: Vec3, look: Glow) {
  const line = (t: number): Vec3 => [foot[0] + lean[0] * t * t, foot[1] + height * t, foot[2] + lean[2] * t * t], top = line(1), thick = radius * 0.2
  // Brightest under the cap and along the edges, as if lit from inside.
  stalk(m, line, t => thick * (1.7 - 1.2 * Math.sqrt(t) + 0.55 * t * t), (t, facing) => { const c = mix(look.root, look.stem, Math.min(1, t * 1.25)), k = 1.12 - 0.42 * Math.max(0, facing); return [c[0] * k, c[1] * k, c[2] * k] }, 9, 10)
  const deep = radius * 0.66
  lathe(m, [[thick * 0.9, 0, look.gills], [radius * 0.55, -deep * 0.06, mix(look.gills, look.stem, 0.4)], [radius * 0.94, -deep * 0.24, mix(look.brim, look.gills, 0.35)], [radius, -deep * 0.2, look.brim]], 20, top)
  lathe(m, Array.from({ length: 8 }, (_, i) => { const a = i / 7 * Math.PI / 2; return [Math.cos(a) * radius, -deep * 0.2 + Math.sin(a) * deep, mix(look.brim, look.cap, Math.min(1, i / 2.6))] as const }), 20, top)
  for (let i = 0; i < 15; i++) {
    const a = random() * 2 * Math.PI, b = between(random, 0.35, 1.35), p: Vec3 = [top[0] + Math.cos(a) * Math.cos(b) * radius * 1.02, top[1] - deep * 0.2 + Math.sin(b) * deep * 1.02, top[2] + Math.sin(a) * Math.cos(b) * radius * 1.02]
    // Only those on the side the visitor sees: the far ones would shine through the cap.
    if (p[0] * (p[0] - top[0]) + p[2] * (p[2] - top[2]) < 0) sprite(spots, p, radius * between(random, 0.05, 0.12), [0.7, 0.95, 1], 0.9)
  }
  sprite(spots, [top[0], top[1] - deep * 0.5, top[2]], radius * 3.4, look.gills, 0.2)
}
function luminous(): EnvironmentProp[] {
  const random = seeded(173), props: EnvironmentProp[] = [], spots = empty()
  // yaw, distance, height above the ground, cap radius: the tallest look down on the visitor and show their gills.
  const groves: [Glow, [number, number, number, number][]][] = [
    [COLD, [[-44, 52, 58, 10], [-58, 47, 47, 7.5], [-32, 50, 38, 6], [-50, 42, 25, 4.2], [-66, 43, 32, 5]]],
    [WARM, [[42, 50, 40, 9], [55, 46, 31, 6.4], [31, 47, 27, 5.4], [47, 40, 19, 4.2], [63, 45, 44, 6]]],
    [COLD, [[104, 54, 52, 9], [118, 48, 36, 6.2], [92, 47, 28, 5]]],
    [WARM, [[-112, 52, 44, 8.6], [-126, 46, 30, 5.6], [-100, 45, 24, 4.6]]],
    [COLD, [[172, 56, 56, 10], [-172, 48, 34, 6], [156, 47, 26, 5]]],
  ]
  groves.forEach(([look, list], i) => {
    const m = empty()
    for (const [yaw, distance, height, radius] of list) {
      const foot = onGround(yaw, distance), side = unit([foot[2], 0, -foot[0]]), k = between(random, -5, 5)
      mushroom(m, spots, random, foot, height, radius, [side[0] * k, 0, side[2] * k], look)
    }
    props.push({ name: 'mushrooms-' + i, mesh: m, material: 'lit', position: [0, 0, 0] })
  })
  props.push({ name: 'cap-lights', mesh: spots, material: 'glow', position: [0, 0, 0], motion: { twinkle: { low: 0.7, period: 14 }, phase: 0 } })
  // Ferns uncurling round the feet of the groves, their edges alight.
  const ferns = empty()
  for (let i = 0; i < 16; i++) {
    const foot = onGround(i * 137.5 % 360, between(random, 37, 46)), size = between(random, 7, 12), warm = i % 4 === 0
    for (let f = 0; f < 6; f++) {
      const a = f / 6 * 2 * Math.PI + random(), out: Vec3 = [Math.cos(a), 0, Math.sin(a)], side: Vec3 = [-out[2], 0, out[0]], base = ferns.positions.length / 3, steps = 6
      for (let k = 0; k <= steps; k++) { const t = k / steps, w = size * 0.11 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) * (k % 2 ? 1.25 : 0.8), y = size * (1.25 * t - 0.95 * t * t * t), r = size * 0.72 * t ** 1.4; for (const e of [-1, 0, 1]) vertex(ferns, [foot[0] + out[0] * r + side[0] * w * e, foot[1] + y - (e ? size * 0.03 : 0), foot[2] + out[2] * r + side[2] * w * e], [0, 1, 0], e ? warm ? [0.95, 0.5, 0.22] : [0.16, 0.85, 0.82] : warm ? [0.3, 0.1, 0.12] : [0.02, 0.2, 0.3]) }
      for (let k = 0; k < steps; k++) for (const c of [0, 1]) { const q = base + k * 3 + c; ferns.indices.push(q, q + 1, q + 3, q + 1, q + 4, q + 3) }
    }
  }
  props.push({ name: 'ferns', mesh: ferns, material: 'lit', position: [0, 0, 0] })
  // Trunks the mist has not swallowed yet, rising out of sight into the leaves.
  const trunks = empty()
  for (const [yaw, distance, width] of [[-9, 68, 2.7], [18, 70, 3], [78, 62, 3.2], [-86, 64, 3.6], [136, 66, 3], [-146, 62, 3.3], [-27, 72, 2.4]] as const) {
    const foot = onGround(yaw, distance), sway = between(random, -4, 4), turn = random() * 6
    // Dark in the middle, with the mist's light wrapped round both edges.
    stalk(trunks, t => [foot[0] + sway * Math.sin(t * 3 + turn), foot[1] + t * 126, foot[2]], t => width * (1 + 1.5 * (1 - t) ** 8 + 0.12 * Math.sin(t * 40 + turn)),
      (t, facing) => mix(mix([0.03, 0.34, 0.44], [0.008, 0.04, 0.09], Math.min(1, t * 1.5)), [0.008, 0.045, 0.1], Math.min(1, Math.max(0, facing) * 1.7)), 14, 14)
  }
  props.push({ name: 'trunks', mesh: trunks, material: 'lit', position: [0, 0, 0] })
  for (let c = 0; c < 3; c++) {
    const spores = empty()
    for (let i = 0; i < 90; i++) sprite(spores, onGround(random() * 360, between(random, 35, 72), between(random, -32, 14)), between(random, 0.12, 0.5), c === 2 ? [1, 0.7, 0.34] : [0.45, 0.92, 1], between(random, 0.5, 0.95))
    props.push({ name: 'spores-' + c, mesh: spores, material: 'glow', position: [0, 0, 0], motion: { rise: { height: 16, period: 64 + c * 11 }, phase: c / 3 } })
  }
  for (let c = 0; c < 2; c++) {
    const flies = empty()
    for (let i = 0; i < 26; i++) { const p = place(random() * 360, between(random, -30, 26), between(random, 36, 58)); sprite(flies, p, 0.9, [1, 0.72, 0.3], 0.4); sprite(flies, p, 0.3, [1, 0.94, 0.7], 1) }
    props.push({ name: 'fireflies-' + c, mesh: flies, material: 'glow', position: [0, 0, 0], motion: { twinkle: { low: 0.35, period: 9 + c * 4 }, bob: { height: 1.2, period: 21 + c * 8 }, phase: c * 0.5 } })
  }
  return props
}

// ----- The Void: a floor and a ceiling of dark, their pools of light breathing, and obelisks that never quite meet -----
function nothing(): EnvironmentProp[] {
  const random = seeded(211), props: EnvironmentProp[] = [], ceiling = 37
  const violet: Rgb = [0.42, 0.05, 0.54], blue: Rgb = [0.06, 0.1, 0.62]
  // Light lying on the two surfaces: a wide faint sheet each, over the pools the panorama paints.
  const lying = (y: number, yaw: number, distance: number, size: number, color: Rgb, alpha: number) => { const m = empty(); sprite(m, [0, 0, 0], size, color, alpha, [0, y < 0 ? 1 : -1, 0]); return { mesh: m, position: onGround(yaw, distance, y) } }
  for (const [i, [y, yaw, distance, size, color, alpha]] of ([[GROUND, 0, 66, 70, violet, 0.3], [ceiling, 0, 66, 70, violet, 0.16], [GROUND, 0, 82, 50, blue, 0.2], [ceiling, 0, 82, 50, blue, 0.14]] as const).entries())
    props.push({ name: 'light-pool-' + i, ...lying(y, yaw, distance, size, color, alpha), material: 'glow', motion: { twinkle: { low: 0.55, period: 22 }, phase: i % 2 ? 0.5 : 0 } })
  // Obelisks in pairs, one standing and one hanging; they fade into the light at one end and the dark at the other.
  const pairs = empty()
  for (const [yaw, distance, width] of [[-36, 70, 2.2], [36, 70, 2.2], [-58, 58, 1.9], [58, 58, 1.9], [-92, 54, 1.8], [92, 54, 1.8], [124, 62, 2], [-124, 62, 2], [158, 72, 2.4], [-158, 72, 2.4]] as const) for (const [y, way] of [[GROUND, 1], [ceiling, -1]] as const) {
    const foot = onGround(yaw, distance, y), length = 31, tint = mix(violet, blue, Math.min(1, Math.abs(yaw) / 150))
    const rows = Array.from({ length: 8 }, (_, i) => { const t = i / 7, k = 0.85 * (1 - t) ** 2.4 * (way > 0 ? 1 : 0.7); return [width * (1 - 0.82 * t), way * t * length, [0.004 + tint[0] * k, 0.003 + tint[1] * k, 0.012 + tint[2] * k] as Rgb, i ? 1 : 0] as const })
    lathe(pairs, way > 0 ? rows : rows.reverse(), 4, foot)
  }
  props.push({ name: 'obelisks', mesh: pairs, material: 'veil', position: [0, 0, 0] })
  // One great thin hoop between the two pools, catching the light of both along its edge.
  const hoop = empty(), centre = place(0, 3, 88), R = 21
  for (let i = 0; i <= 72; i++) for (const [q, bright] of [[R - 0.5, 0], [R, 1], [R + 0.5, 0]] as const) { const a = i / 72 * 2 * Math.PI, k = 0.25 + 0.6 * Math.abs(Math.sin(a)) ** 1.5; vertex(hoop, [Math.cos(a) * q, Math.sin(a) * q, 0], [0, 0, -1], mix(mix(violet, blue, 0.5 - 0.5 * Math.sin(a)), [1, 1, 1], bright * 0.25), bright * k) }
  for (let i = 0; i < 72; i++) for (const c of [0, 1]) { const q = i * 3 + c; hoop.indices.push(q, q + 1, q + 3, q + 1, q + 4, q + 3) }
  props.push({ name: 'hoop', mesh: hoop, material: 'veil', position: centre, motion: { breathe: { amount: 0.02, period: 26 }, phase: 0.2 } })
  // Dust on its way from one pool to the other.
  for (let c = 0; c < 4; c++) {
    const dust = empty()
    for (let i = 0; i < 70; i++) { const ahead = i < 40, p = onGround(ahead ? between(random, -26, 26) : random() * 360, between(random, 36, 74), between(random, -32, 14)); sprite(dust, p, between(random, 0.1, 0.34), random() < 0.5 ? [0.72, 0.5, 1] : [0.45, 0.55, 1], between(random, 0.3, 0.85)) }
    props.push({ name: 'dust-' + c, mesh: dust, material: 'glow', position: [0, 0, 0], motion: { rise: { height: 20, period: 96 }, phase: c / 4 } })
  }
  return props
}
const BUILDERS: Record<BuiltEnvironment, () => EnvironmentProp[]> = {
  'cosmic-void': cosmic, 'oceanic-dream': oceanic, 'cloud-kingdom': clouds, psychedelia: psychedelic, bioluminescence: luminous, 'the-void': nothing,
}

/** Sky, ground and sun, worked into a solid prop's colours. */
function bake(mesh: PropMesh, spec: EnvironmentSpec) {
  const sun = unit(spec.sun.direction)
  for (let v = 0; v * 3 < mesh.normals.length; v++) {
    const n = unit([mesh.normals[v * 3]!, mesh.normals[v * 3 + 1]!, mesh.normals[v * 3 + 2]!])
    const up = n[1] / 2 + 0.5, toward = Math.max(0, -(n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]))
    for (let i = 0; i < 3; i++) mesh.colors[v * 4 + i] = Math.min(1, mesh.colors[v * 4 + i]! * (spec.ground[i]! + (spec.sky[i]! - spec.ground[i]!) * up + spec.sun.color[i]! * toward))
  }
}
export function environmentProps(environment: BuiltEnvironment): EnvironmentProp[] {
  const props = BUILDERS[environment]()
  for (const prop of props) if (prop.material === 'lit') bake(prop.mesh, ENVIRONMENTS[environment])
  return props
}

export type PropPose = { position: Vec3; yaw: number; scale: Vec3; opacity: number }
/** Where a prop is `seconds` in. The same prop at 0 is its still pose when effects are off. */
export function propPose(prop: Pick<EnvironmentProp, 'position' | 'motion'>, seconds: number): PropPose {
  const position: Vec3 = [...prop.position], scale: Vec3 = [1, 1, 1], m = prop.motion
  let yaw = 0, opacity = 1
  if (!m) return { position, yaw, scale, opacity }
  const wave = (period: number) => Math.sin((seconds / period + m.phase) * 2 * Math.PI)
  if (m.bob) position[1] += m.bob.height * wave(m.bob.period)
  if (m.orbit) yaw += seconds / m.orbit * 2 * Math.PI
  if (m.rise) {
    const t = (seconds / m.rise.period + m.phase) % 1
    position[1] += m.rise.height * t
    opacity *= Math.min(1, t * 6, (1 - t) * 6)
  }
  if (m.pulse) { const k = m.pulse.amount * wave(m.pulse.period); scale[0] = scale[2] = 1 + k; scale[1] = 1 - k * 0.8 }
  if (m.breathe) for (let i = 0; i < 3; i++) scale[i]! *= 1 + m.breathe.amount * wave(m.breathe.period)
  if (m.twinkle) opacity *= m.twinkle.low + (1 - m.twinkle.low) * (0.5 + 0.5 * wave(m.twinkle.period))
  return { position, yaw, scale, opacity }
}

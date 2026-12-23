// The rest of the solar system's people, places, minerals and shy creatures
// (t-139), modelled in code like the ones in figures.ts: each round its own
// origin, facing -z. Pure.
import { GOLD, Glowing, eyes, person } from './figures.ts'
import { IONE } from './finds.ts'
import type { Mineral } from './ledger.ts'
import type { Craft } from './wander.ts'
import { Sculpt, clamp, hex, mix, noise, seeded, smooth, times, unit } from './sculpt.ts'
import type { MeshData, Paint, Rgb, Vec3 } from './sculpt.ts'

const STEEL = hex('#a9b3bf'), INK: Rgb = [0.09, 0.09, 0.12], WHITE: Rgb = [0.95, 0.95, 0.93]
/** A shade of a colour. */
const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k]
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** How much of a soft round lump is left at `d`, for a lump facing `to`. */
const lump = (d: Vec3, to: Vec3, wide: number, tall = wide) => { const u = unit(to); return d[2] * u[2] < 0 ? 0 : Math.exp(-(((d[0] - u[0]) / wide) ** 2) - ((d[1] - u[1]) / tall) ** 2) }

// ----- Ione -----
const SKIN = hex('#2450d6'), SHADE = hex('#152a86')
const EYE: Vec3 = [0.36, 0.1, -0.93]
function features(d: Vec3): number {
  const side: Vec3 = [Math.abs(d[0]), d[1], d[2]]
  return 0.05 * lump(side, [0.3, 0.36, -0.88], 0.26, 0.09) - 0.085 * lump(side, EYE, 0.17, 0.13) + 0.045 * lump(side, [0.5, -0.2, -0.8], 0.2, 0.17)
    + 0.1 * lump(d, [0, 0.08, -1], 0.085, 0.2) + 0.13 * lump(d, [0, -0.13, -1], 0.1, 0.075) + 0.05 * lump(side, [0.1, -0.16, -1], 0.06, 0.05)
    + 0.05 * lump(d, [0, -0.42, -0.9], 0.26, 0.1) + 0.06 * lump(d, [0, -0.76, -0.66], 0.24, 0.13) - 0.05 * smooth(-0.5, -1, d[1])
}
/** Turned and looking over the shoulder with the casino on it. The eyes are a mesh of their own, so that they can follow you. */
export function ioneMesh(): MeshData {
  const g = new Glowing(), s = g.s, random = seeded(61)
  const skin: Paint = (p, n) => { const c = mix(SHADE, SKIN, clamp(0.45 + 0.4 * n[1] + 0.35 * noise(times(p, 0.35), 3))); return mix([0.004, 0.006, 0.02], c, smooth(-27, -7, p[1])) }
  // Shoulders, arms falling away into the dark, a neck.
  s.tube([[-25, -30, 0], [-22, -9, 0], [-14, -4.6, 1], [0, -3.4, 1.6], [12, -4, 1], [24, -5.2, 0], [29.5, -10, 0], [31, -30, 0]], t => 5.1 + 1.6 * Math.exp(-(((t - 0.5) / 0.2) ** 2)), skin, 22)
  s.ball([23.5, 17, 9.5], [1, -16, 1.6], skin, 24, 40)
  s.lathe([[6.4, -6], [4.6, 0], [4.2, 4], [5, 7]], [0, 0, 1], skin, 26)
  s.within({ at: IONE.head, yaw: IONE.look }, () => {
    const face: Paint = p => { const d = unit(p), side: Vec3 = [Math.abs(d[0]), d[1], d[2]], c = mix(SHADE, SKIN, clamp(0.7 + 0.35 * noise(times(p, 0.4), 3) - 0.75 * lump(side, EYE, 0.17, 0.12))); return mix(c, hex('#7a3fd0'), 0.35 * lump(side, [0.52, -0.2, -0.8], 0.2, 0.14)) }
    s.ball([8.7, 10.6, 9.3], [0, 0, 0], face, 64, 84, { bump: features })
    const on = (x: number, y: number, out = 1.005): Vec3 => { const d = unit([x, y, -Math.sqrt(Math.max(0.01, 1 - x * x - y * y))]), k = (1 + features(d)) * out; return [d[0] * 8.7 * k, d[1] * 10.6 * k, d[2] * 9.3 * k] }
    // A mouth that is trying to be polite about it.
    const lips = hex('#5a2fae'), corner = (u: number) => -0.42 + 0.035 * (u * 2 - 1) ** 2
    s.tube(Array.from({ length: 11 }, (_, i) => on((i / 10 - 0.5) * 0.46, corner(i / 10) + 0.025 * Math.sin(Math.PI * i / 10), 1.01)), t => 0.12 + 0.36 * Math.sin(Math.PI * t), lips, 8)
    s.tube(Array.from({ length: 11 }, (_, i) => on((i / 10 - 0.5) * 0.44, corner(i / 10) - 0.045 * Math.sin(Math.PI * i / 10), 1.01)), t => 0.12 + 0.46 * Math.sin(Math.PI * t), mix(lips, SKIN, 0.3), 8)
    for (const side of [-1, 1]) {
      // Heavy lids: eleven years without a good night.
      s.within({ at: on(side * EYE[0], EYE[1], 0.93), pitch: 0.5, yaw: -side * 0.36 }, () => s.ball([1.85, 1.75, 1.75], [0, 0, 0], mix(SKIN, SHADE, 0.35), 12, 22, { from: 0.06, to: 1 }))
      s.tube(Array.from({ length: 6 }, (_, i) => on(side * (0.16 + i * 0.075), 0.37 + 0.05 * Math.sin(i / 5 * Math.PI) - 0.012 * i, 1.012)), t => 0.42 * (1 - 0.6 * t), hex('#101a52'), 6)
      s.within({ at: [side * 8.5, 0.6, 0.6], yaw: side * 0.35 }, () => { s.ball([0.9, 2.3, 1.5], [0, 0, 0], SKIN, 12, 16); s.torus(1.1, 0.3, [side * 0.5, 0, -0.2], mix(SKIN, SHADE, 0.4), 16, 6) })
      g.glow(() => s.ball(0.42, [side * 8.8, -2.5, 0.2], GOLD, 7, 10))
    }
    // A great deal of hair, with a few small lights caught in it.
    for (let i = 0; i < 74; i++) {
      const a = i * 2.39996, h = 0.98 - i / 74 * 1.35, r = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(h)) ** 2)), d: Vec3 = [Math.cos(a) * r, h, Math.sin(a) * r]
      if (d[2] < -0.25 && d[1] < 0.72) continue
      const size = 2.1 + 1.1 * random()
      s.ball(size, [d[0] * 8.9, d[1] * 10.6 + 0.5, d[2] * 9.5 + 0.6], mix(hex('#0d1442'), hex('#2a2170'), random()), 7, 10)
      if (random() < 0.3) g.glow(() => s.ball(0.15, [d[0] * (9 + size), d[1] * (10.7 + size) + 0.5, d[2] * (9.6 + size) + 0.6], [1, 0.9, 0.65], 4, 6))
    }
    g.glow(() => { for (let i = 0; i < 46; i++) { const p = on((random() - 0.5) * 1.3, 0.02 - random() * 0.32, 1.004); s.ball(0.045 + 0.05 * random(), p, [0.75, 0.88, 1], 4, 5) } })
  })
  // The casino: terraces on the slope of the shoulder, all gold rims and bulbs.
  s.within({ at: [IONE.casino, 1.1, 0.6] }, () => {
    const marble = hex('#efe6d2'), brass = hex('#c98b2f'), bulbs = (r: number, y: number, n: number) => g.glow(() => { for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; s.ball(0.085, [Math.cos(a) * r, y, Math.sin(a) * r], i % 2 ? GOLD : [1, 0.98, 0.9], 4, 6) } })
    for (const [r, y] of [[4.9, 0], [3.7, 1.5], [2.5, 3]] as const) {
      s.lathe([[r - 0.6, y - 0.75], [r, y - 0.2], [r, y], [0, y]], [0, 0, 0], p => p[1] > y - 0.03 ? marble : brass, 40)
      bulbs(r, y - 0.1, Math.round(r * 9))
      if (r < 4.5) for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI; s.cylinder(0.09, 0.09, 0.85, [Math.cos(a) * (r - 0.35), y - 1.1, Math.sin(a) * (r - 0.35)], marble, 8) }
    }
    // The roulette terrace, on the nerve.
    s.within({ at: [-3.6, 0.55, -3.4] }, () => { s.lathe([[1.2, -1], [1.9, -0.1], [1.9, 0.08], [0, 0.08]], [0, 0, 0], brass, 30); for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI; s.within({ yaw: -a }, () => s.box([0.62, 0.05, 0.36], [1.35, 0.12, 0], i === 0 ? hex('#2e9b57') : i % 2 ? hex('#b0142c') : INK)) } s.lathe([[0.7, 0.1], [0.25, 0.32], [0.1, 0.8], [0, 0.85]], [0, 0, 0], GOLD, 18) })
    s.lathe([[1.7, 3], [1.7, 4.6], [1.95, 4.7], [1.6, 5.4], [0.8, 6.1], [0.12, 6.6], [0.08, 7.6], [0, 7.6]], [0, 0, 0], p => p[1] < 4.62 ? marble : hex('#b0142c'), 28)
    g.glow(() => { for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * Math.PI; s.within({ yaw: a }, () => s.box([0.5, 0.95, 0.06], [0, 3.75, -1.7], [1, 0.82, 0.45], { round: 0.02 })) } s.ball(0.3, [0, 7.8, 0], [1, 0.9, 0.6], 8, 10) })
    // Tables, and people at them who have not looked down.
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 2 * Math.PI + 0.2, r = i % 2 ? 4.25 : 3.05, y = i % 2 ? 0 : 1.5
      s.cylinder(0.3, 0.3, 0.06, [Math.cos(a) * r, y + 0.55, Math.sin(a) * r], hex('#1f7a4a'), 12).cylinder(0.05, 0.12, 0.55, [Math.cos(a) * r, y + 0.27, Math.sin(a) * r], brass, 6)
      for (const k of [-0.13, 0.13]) { const at: Vec3 = [Math.cos(a + k) * r, y, Math.sin(a + k) * r]; s.lathe([[0.17, 0], [0.13, 0.4], [0.05, 0.62]], at, [hex('#7b3f6e'), hex('#3a6f8f'), hex('#c98b2f'), hex('#4a7d4e')][Math.floor(random() * 4)]!, 8).ball(0.1, [at[0], y + 0.7, at[2]], [hex('#b9784f'), hex('#7fa0d9'), hex('#e0b58f'), hex('#6fae6a')][Math.floor(random() * 4)]!, 6, 8) }
    }
    // Lights strung down to the bar.
    g.glow(() => { for (let i = 0; i <= 16; i++) { const t = i / 16, p = lerp([4.6, 1, -1], [7.6, 2.6, -0.4], t); s.ball(0.07, [p[0], p[1] - 0.9 * Math.sin(t * Math.PI) + 0.4, p[2]], [hex('#ff5fa2'), GOLD, hex('#4fe3d6')][i % 3]!, 4, 6) } })
  })
  return s.mesh
}
/** One of Ione's eyes, looking down -z, about its own middle. */
export function ioneEyeMesh(): MeshData {
  const g = new Glowing(), s = g.s
  // Its poles run front to back, so the iris is made of whole rings.
  s.within({ pitch: Math.PI / 2 }, () => s.ball(1.62, [0, 0, 0], p => { const off = Math.hypot(p[0], p[2]), front = Math.abs(p[1]) > 0.2; return !front || off > 0.95 ? mix(WHITE, hex('#9fb4ff'), smooth(0.9, 1.6, off)) : off > 0.42 ? mix(hex('#ffd86b'), hex('#c4691c'), smooth(0.42, 0.92, off)) : [0.02, 0.02, 0.05] }, 40, 32))
  g.glow(() => s.ball([0.2, 0.2, 0.08], [-0.36, 0.42, -1.56], [1, 1, 1], 6, 8))
  return s.mesh
}
export const IONE_EYES: readonly Vec3[] = [-1, 1].map(side => { const d = unit([side * EYE[0], EYE[1], EYE[2]]), k = (1 + features(d)) * 0.905; return [d[0] * 8.7 * k, d[1] * 10.6 * k, d[2] * 9.3 * k] })

// ----- The camp by Pluto -----
const peak = (u: number) => Math.max(0, u) ** 0.85
export function campMesh(): MeshData {
  const g = new Glowing(), s = g.s, random = seeded(17), dust = hex('#8d8177')
  s.ball([9, 3.4, 7], [0, -3.3, 0], p => shade(dust, 0.75 + 0.45 * noise(times(p, 0.7), 3)), 16, 30, { bump: d => 0.12 * noise(times(d, 3), 2) - 0.1 * smooth(0.5, 0.9, d[1]) })
  const cloth = ['#d8693c', '#3a8f9c', '#d6a24a', '#7b5aa6', '#5d9a55', '#c4587a'].map(x => hex(x))
  const tents: Vec3[] = [[-4.4, -0.4, 1.4], [-1.6, -0.15, 2.9], [1.7, -0.2, 2.6], [4.7, -0.55, 1], [-5.4, -0.9, -1.4], [4.6, -0.75, -1.8]]
  tents.forEach((at, i) => s.within({ at: [at[0], at[1] - 0.3, at[2]], yaw: (random() - 0.5) * 0.9, scale: 0.9 + 0.35 * random() }, () => {
    const c = cloth[i % cloth.length]!, patch: Paint = p => noise(times(p, 1.6), 1) > 0.62 ? cloth[(i + 2) % cloth.length]! : c
    for (const side of [-1, 1]) s.sheet([0, 0.25, 0.5, 0.75, 1], [0, 0.33, 0.66, 1], (u, v) => [side * (1.15 * (1 - u) + 0.05), 1.75 * peak(u), -1.3 + 2.6 * v], patch, { out: () => [side, 0.7, 0] }).sheet([0, 0.5, 1], [0, 0.5, 1], (u, v) => [side * (1.13 * (1 - u) + 0.03), 1.72 * peak(u), -1.29 + 2.58 * v], shade(c, 0.45), { out: () => [-side, -0.4, 0] })
    s.sheet([0, 0.5, 1], [0, 1], (u, v) => [(v * 2 - 1) * 1.15 * (1 - u), 1.75 * peak(u), 1.3], patch, { out: () => [0, 0, 1] })
    g.glow(() => s.sheet([0, 0.5, 1], [0, 1], (u, v) => [(v * 2 - 1) * 1.12 * (1 - u), 1.7 * peak(u), 1.1], [1, 0.72, 0.36], { out: () => [0, 0, -1] }))
  }))
  // Washing, and lamps on poles.
  s.tube([[-3.2, 0, -0.6], [-3.2, 1.9, -0.6]], 0.04, STEEL, 5).tube([[2.6, 0, -0.9], [2.6, 1.9, -0.9]], 0.04, STEEL, 5)
  const line = (t: number): Vec3 => [-3.2 + 5.8 * t, 1.85 - 0.45 * Math.sin(t * Math.PI), -0.6 - 0.3 * t]
  s.tube(Array.from({ length: 9 }, (_, i) => line(i / 8)), 0.012, WHITE, 4)
  for (let i = 0; i < 8; i++) { const at = line(0.09 + i * 0.117), c = cloth[(i * 5) % 6]!, w = 0.28 + 0.22 * random(); for (const face of [-1, 1]) s.sheet([0, 0.5, 1], [0, 0.5, 1], (u, v) => [at[0] + (v - 0.5) * w, at[1] - u * 0.6, at[2] + 0.06 * Math.sin(v * 5 + i) * u + face * 0.004], c, { out: () => [0, 0, face] }) }
  for (let i = 0; i < 41; i++) { const a = i / 41 * 2 * Math.PI, r = 0.62 + 0.32 * random(), x = Math.cos(a) * 8 * r, z = Math.sin(a) * 6 * r; g.glow(() => s.ball(0.075, [x, 0.35 + 0.5 * random(), z], [1, 0.76, 0.4], 5, 7)) }
  // The kitchen, and whoever is about.
  s.lathe([[0.36, 0], [0.44, 0.45], [0.4, 0.5], [0, 0.44]], [0, 0.1, 0.7], STEEL, 16); g.glow(() => s.cylinder(0.3, 0.1, 0.14, [0, 0.05, 0.7], [1, 0.5, 0.15], 10))
  const folk: [Vec3, number, string, string, string, number][] = [[[0.7, 0.05, 0.9], 0.6, '#8a5a3c', '#e9e3d4', '#2b2026', 1], [[-1.3, 0, -1.4], 0.1, '#d9a57c', '#3a6f8f', '#5a3a22', 1], [[-0.8, 0, -1.7], -0.3, '#d9a57c', '#d8693c', '#5a3a22', 0.62], [[1.9, -0.05, -1.7], -0.4, '#6d4a34', '#7b5aa6', '#e2dfe6', 1], [[2.5, -0.05, -1.5], 0.2, '#7fae8c', '#d6a24a', '#23402c', 0.7]]
  for (const [at, yaw, skin, top, hair, scale] of folk) s.within({ at, yaw, scale }, () => person(s, { skin: hex(skin), top: hex(top), legs: hex('#4a4038'), hair: hex(hair), arms: scale < 0.8 ? [[-0.4, 1.75, -0.05], [0.42, 1.7, -0.05]] : [[-0.3, 0.95, -0.12], [0.3, 0.95, -0.12]] }))
  // WAITING ROOM: the board; its words are drawn on a plane.
  s.box([2.5, 0.72, 0.06], [-0.2, 0.95, -3.4], hex('#6b4a3a')); for (const x of [-1.2, 0.8]) s.box([0.08, 1.6, 0.08], [x, 0.1, -3.36], hex('#4a3226'))
  s.within({ at: [5.6, 0.2, 4.2], yaw: 0.7, scale: 0.8 }, () => bus(g))
  return s.mesh
}

// ----- Craft that come alongside -----
function bus(g: Glowing) {
  const s = g.s, random = seeded(8), hull = hex('#c9a23c')
  s.box([2, 1.7, 4.6], [0, 0.95, 0], (p, n) => { const k = noise(times(p, 1.3), 2); return n[1] > 0.7 ? shade(hull, 0.8) : k > 0.66 ? hex('#7b8a94') : k < 0.24 ? hex('#a8552f') : hull }, { round: 0.3, steps: 6 })
  s.box([2.06, 0.1, 4.4], [0, 0.55, 0], hex('#5b6b2f')).box([1.7, 0.3, 0.2], [0, 0.32, -2.3], STEEL, { round: 0.06 })
  g.glow(() => { for (const side of [-1, 1]) s.ball([0.17, 0.17, 0.08], [side * 0.65, 0.62, -2.32], [1, 0.93, 0.7], 6, 10); s.box([1.55, 0.6, 0.03], [0, 1.28, -2.31], [1, 0.8, 0.5], { round: 0.01 }) })
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -1.45 + i * 0.98; g.glow(() => s.box([0.03, 0.5, 0.66], [side * 1.01, 1.28, z], [1, 0.78, 0.45], { round: 0.01 })); if ((i + side) % 3) s.ball([0.06, 0.16, 0.13], [side * 1.03, 1.16 + 0.08 * random(), z], [hex('#5a3a28'), hex('#8a5a3c'), hex('#3b5a46')][i % 3]!, 7, 9) }
  g.glow(() => { for (const [x, c] of [[-0.35, '#5a3a28'], [0.35, '#5a3a28']] as const) s.ball([0.15, 0.2, 0.04], [x, 1.18, -2.33], hex(c), 7, 9) })
  // Everything anyone could carry, on the roof.
  for (let i = 0; i < 11; i++) s.within({ at: [(random() - 0.5) * 1.3, 1.95 + 0.14 * random(), -1.7 + i * 0.34], yaw: random() * 3 }, () => s.box([0.55 + 0.3 * random(), 0.3 + 0.2 * random(), 0.4], [0, 0, 0], [hex('#8c5833'), hex('#3a6f8f'), hex('#7b3f6e'), hex('#4a7d4e'), hex('#b0452f')][i % 5]!, { round: 0.05 }))
  s.within({ at: [0.4, 2.5, 0.9], roll: 0.5 }, () => s.torus(0.3, 0.03, [0, 0, 0], INK, 18, 5)); s.tube([[-0.7, 1.8, 1.6], [-0.7, 3, 1.7]], 0.03, STEEL, 5)
  for (const side of [-1, 1]) { s.cylinder(0.32, 0.22, 0.7, [side * 0.6, 0.6, 2.5], INK, 12); g.glow(() => s.ball([0.2, 0.2, 0.35], [side * 0.6, 0.6, 2.75], [0.5, 0.8, 1], 6, 10)) }
}
export function craftMesh(craft: Craft): MeshData {
  const g = new Glowing(), s = g.s
  if (craft === 'shuttle') { s.within({ at: [0, -0.9, 0], scale: 1.05 }, () => bus(g)); return s.mesh }
  if (craft === 'loveseat') {
    const hide: Paint = p => mix([0.07, 0.07, 0.09], [0.2, 0.2, 0.24], noise(times(p, 4), 2))
    s.within({ at: [0, -0.6, 0], scale: 1.35 }, () => {
      s.box([1.75, 0.3, 0.9], [0, 0.28, 0], hide, { round: 0.1 }).box([1.75, 0.85, 0.28], [0, 0.72, 0.42], hide, { round: 0.13, steps: 5 })
      for (const side of [-1, 1]) s.box([0.24, 0.6, 0.95], [side * 0.92, 0.42, 0], hide, { round: 0.11 }).box([0.8, 0.18, 0.75], [side * 0.41, 0.46, -0.06], [0.15, 0.15, 0.18], { round: 0.08 }).tube([[side * 0.75, 0.12, -0.35], [side * 0.8, -0.05, -0.4]], 0.05, GOLD, 6)
      // A flag that somebody sewed themselves.
      s.tube([[0.85, 0.9, 0.45], [0.85, 2.7, 0.5]], 0.028, hex('#8c5833'), 6)
      for (const face of [-1, 1]) s.sheet(Array.from({ length: 9 }, (_, i) => i / 8), [0, 0.5, 1], (u, v) => [0.85 - u * 1.05, 2.65 - v * 0.68, 0.5 + 0.09 * Math.sin(u * 7) * u + face * 0.004], INK, { out: () => [0, 0, face] })
      s.within({ at: [0.33, 2.33, 0.43] }, () => { s.ball([0.15, 0.14, 0.03], [0, 0.03, 0], WHITE, 8, 12).box([0.14, 0.09, 0.05], [0, -0.1, 0], WHITE, { round: 0.02 }); for (const side of [-1, 1]) s.ball([0.04, 0.045, 0.02], [side * 0.06, 0.03, -0.03], INK, 5, 7).tube([[side * -0.2, -0.22, 0], [side * 0.2, -0.13, 0]], 0.02, WHITE, 5) })
      const crew = [{ x: -0.4, skin: '#c98a62', top: '#7a1f2b', hair: '#241a18', tall: 1 }, { x: 0.4, skin: '#6fa37a', top: '#2f3f5f', hair: '#c9542f', tall: 0.88 }]
      for (const c of crew) s.within({ at: [c.x, 0.05, 0.12], scale: c.tall }, () => {
        const hip = person(s, { skin: hex(c.skin), top: hex(c.top), legs: hex('#3a332c'), hair: hex(c.hair), seated: true, arms: c.x < 0 ? [[-0.42, 1.12, -0.42], [0.24, 0.72, -0.35]] : [[-0.2, 0.7, -0.35], [0.3, 0.72, -0.35]] })
        s.sheet(Array.from({ length: 17 }, (_, i) => i / 16), [0, 1], (u, v) => { const a = u * 2 * Math.PI, r = 0.13 + 0.17 * v; return [Math.sin(a) * r * 1.25, hip + 0.79 + 0.1 * v * Math.abs(Math.sin(a)), 0.01 + Math.cos(a) * r * 0.8] }, INK, { out: () => [0, 1, 0] })
        s.lathe([[0.14, 0], [0.12, 0.15], [0, 0.18]], [0, hip + 0.78, 0.01], INK, 12).box([0.075, 0.05, 0.02], [0.045, hip + 0.7, -0.125], INK)
      })
      s.tube([[-0.45, 1.15, -0.32], [-0.42, 1.7, -0.62]], 0.022, STEEL, 5).box([0.16, 0.05, 0.05], [-0.44, 1.22, -0.36], GOLD)
      s.cylinder(0.2, 0.2, 0.55, [0, 0.35, 0.82], hex('#b0452f'), 12); g.glow(() => s.ball([0.15, 0.15, 0.3], [0, 0.35, 1.2], [1, 0.6, 0.2], 6, 9))
    })
    return s.mesh
  }
  if (craft === 'cruiser') {
    const navy = hex('#1c2f5e')
    s.within({ scale: 1.15 }, () => {
      s.box([2.6, 0.95, 4.4], [0, 0, 0], p => Math.abs(p[1] + 0.02) < 0.16 ? WHITE : navy, { round: 0.38, steps: 7 })
      s.box([1.9, 0.8, 1.9], [0, 0.72, 0.35], navy, { round: 0.3, steps: 5 }).ball([0.86, 0.62, 0.7], [0, 0.72, -0.62], [0.42, 0.62, 0.75], 10, 16)
      g.glow(() => { s.box([0.8, 0.2, 0.3], [-0.45, 1.25, 0.35], [1, 0.16, 0.2], { round: 0.08 }).box([0.8, 0.2, 0.3], [0.45, 1.25, 0.35], [0.2, 0.45, 1], { round: 0.08 }); for (const side of [-1, 1]) s.ball([0.24, 0.16, 0.1], [side * 0.85, 0.05, -2.2], [1, 0.97, 0.85], 7, 10).ball([0.28, 0.28, 0.4], [side * 0.8, 0, 2.3], [0.5, 0.75, 1], 7, 10) })
      s.box([2.5, 0.24, 0.24], [0, -0.38, -2.2], STEEL, { round: 0.08 })
      // The badge: a star that has been polished more than it has been looked at.
      for (const side of [-1, 1]) s.within({ at: [side * 1.32, 0.02, -0.6], yaw: side * Math.PI / 2 }, () => { for (let i = 0; i < 5; i++) s.within({ roll: i * 1.2566 }, () => s.sheet([0, 1], [0, 1], (u, v) => [(v - 0.5) * 0.24 * (1 - u), 0.06 + u * 0.34, 0], GOLD, { out: () => [0, 0, -1] })); s.ball([0.14, 0.14, 0.04], [0, 0, 0], GOLD, 6, 12) })
      // An officer, standing in the hatch, with a clipboard.
      s.within({ at: [0, 0.62, 0.35] }, () => { const hip = person(s, { skin: hex('#d8b39a'), top: navy, legs: navy, hair: hex('#3b2a20'), arms: [[-0.16, 1.18, -0.32], [0.2, 1.12, -0.34]] }); s.lathe([[0.2, 0], [0.21, 0.05], [0.15, 0.12], [0, 0.14]], [0, hip + 0.8, -0.02], navy, 16).ball([0.035, 0.035, 0.015], [0, hip + 0.86, -0.2], GOLD, 5, 7); s.within({ at: [0.02, 1.2, -0.37], pitch: -0.5 }, () => s.box([0.26, 0.34, 0.02], [0, 0, 0], hex('#8c5833')).box([0.22, 0.28, 0.02], [0, -0.01, -0.012], WHITE)) })
    })
    return s.mesh
  }
  // A vending machine with somewhere to be.
  s.within({ scale: 1.25 }, () => {
    s.box([1.25, 2.3, 0.95], [0, 0, 0], hex('#c4203c'), { round: 0.12, steps: 5 })
    g.glow(() => { s.box([0.82, 1.35, 0.03], [-0.14, 0.2, -0.48], [0.8, 0.95, 1], { round: 0.01 }).box([1.05, 0.28, 0.03], [0, 1, -0.48], [1, 0.85, 0.35], { round: 0.01 }).box([0.14, 0.2, 0.03], [0.44, 0.35, -0.48], hex('#7fd35f'), { round: 0.01 }) })
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) s.cylinder(0.065, 0.065, 0.2, [-0.44 + i * 0.2, -0.25 + row * 0.32, -0.53], [hex('#ff8f3c'), hex('#7b5aa6'), hex('#3a8f9c'), hex('#d6a24a'), hex('#ff5fa2')][(i + row * 3) % 5]!, 9)
    s.box([0.75, 0.2, 0.06], [-0.14, -0.78, -0.48], INK, { round: 0.02 }); eyes(s, 1.32, -0.3, 0.2, 0.13)
    for (const side of [-1, 1]) { s.tube([[side * 0.62, 0.1, 0], [side * 0.95, -0.1, -0.2], [side * 1.05, 0.25, -0.45]], 0.05, STEEL, 6).ball(0.09, [side * 1.05, 0.28, -0.47], WHITE, 6, 8); s.cylinder(0.18, 0.12, 0.3, [side * 0.35, -1.3, 0], STEEL, 10); g.glow(() => s.ball([0.12, 0.35, 0.12], [side * 0.35, -1.6, 0], [1, 0.65, 0.25], 6, 8)) }
  })
  return s.mesh
}

// ----- Minerals -----
export function depositMesh(mineral: Mineral): MeshData {
  const g = new Glowing(), s = g.s, random = seeded(mineral.length * 7), rock: Paint = p => shade(hex('#7a6d66'), 0.7 + 0.5 * noise(times(p, 1.7), 3))
  if (mineral !== 'lint') s.ball([1.5, 1.05, 1.25], [0, -0.35, 0], rock, 14, 20, { bump: d => 0.28 * noise(times(d, 2.2), 2) - 0.1 })
  const out = (i: number, n: number): Vec3 => { const a = i * 2.4, h = 0.25 + 0.6 * (1 - i / n), r = Math.sqrt(1 - h * h); return [Math.cos(a) * r, h, Math.sin(a) * r] }
  if (mineral === 'springsteel') for (let i = 0; i < 6; i++) {
    const d = out(i, 6), side = unit([d[1], -d[0], 0.01]), up: Vec3 = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]], long = 0.8 + 0.6 * random(), r = 0.17 + 0.07 * random()
    s.tube(Array.from({ length: 41 }, (_, k) => { const t = k / 40, a = t * 5 * 2 * Math.PI, l = 0.85 + t * long; return [d[0] * l + (side[0] * Math.cos(a) + up[0] * Math.sin(a)) * r, d[1] * l - 0.3 + (side[1] * Math.cos(a) + up[1] * Math.sin(a)) * r, d[2] * l + (side[2] * Math.cos(a) + up[2] * Math.sin(a)) * r] }), 0.035, (_p, n) => mix(hex('#8fa9c9'), [1, 1, 1], Math.max(0, n[1]) ** 3), 5)
  }
  else if (mineral === 'velvetite') for (let i = 0; i < 9; i++) { const d = out(i, 9), r = 0.3 + 0.26 * random(); s.ball([r, r * 0.8, r], [d[0] * 1.15, d[1] * 0.95 - 0.2, d[2] * 1.05], (_p, n) => mix(hex('#8e1f6b'), hex('#ff8fd0'), (1 - Math.abs(n[1])) ** 2 * 0.75), 9, 14, { bump: q => 0.09 * Math.sin(q[0] * 9) * Math.sin(q[2] * 8) }); s.ball(0.045, [d[0] * (1.15 + r), d[1] * 0.95 - 0.2 + d[1] * r * 0.8, d[2] * (1.05 + r)], GOLD, 5, 7) }
  else if (mineral === 'lumenite') g.glow(() => { for (let i = 0; i < 9; i++) { const d = out(i, 9), base = times(d, 0.7), long = 0.7 + 0.8 * random(), w = 0.13 + 0.1 * random(); s.tube([[base[0], base[1] - 0.3, base[2]], lerp(base, times(d, 0.9 + long), 0.8).map((v, k) => k === 1 ? v - 0.3 : v) as Vec3, [d[0] * (0.9 + long), d[1] * (0.9 + long) - 0.3, d[2] * (0.9 + long)]], t => w * (t < 0.7 ? 1 : (1 - t) / 0.3 + 0.02), (p, n) => mix(hex('#1f9fae'), [0.85, 1, 1], clamp(0.35 + 0.5 * n[1] + 0.25 * noise(times(p, 5), 1))), 5) } })
  else { s.ball(1.05, [0, 0, 0], p => times([0.62, 0.62, 0.68], 0.7 + 0.5 * noise(times(p, 5), 3)), 18, 26, { bump: d => 0.3 * noise(times(d, 6), 3) - 0.1 }); s.cylinder(0.16, 0.16, 0.05, [0.3, 0.98, -0.2], hex('#c4203c'), 14).box([0.34, 0.05, 0.16], [-0.55, 0.5, -0.75], hex('#d6a24a')); s.within({ at: [-0.1, 0.35, -1.06], pitch: 1.2 }, () => s.cylinder(0.17, 0.17, 0.05, [0, 0, 0], GOLD, 14)) }
  return s.mesh
}

// ----- Shy creatures -----
const swirl = (n: number, at: (t: number) => Vec3) => Array.from({ length: n }, (_, i) => at(i / (n - 1)))
export const CREATURE_MAKERS: Readonly<Record<string, (s: Sculpt, g: Glowing) => void>> = {
  jellyferret(s, g) {
    const fur: Paint = p => mix(hex('#b98752'), hex('#f2dcb8'), clamp(0.5 - p[1] * 1.4 + 0.3 * noise(times(p, 9), 2)))
    s.tube(swirl(9, t => [0.28 * Math.sin(t * 5), 0.1 + 0.18 * Math.sin(t * 6), -0.7 + 1.9 * t]), t => 0.27 * (1 - 0.35 * t), fur, 14)
    s.ball([0.27, 0.23, 0.3], [0, 0.18, -0.85], fur, 10, 14).ball([0.13, 0.1, 0.14], [0, 0.11, -1.12], WHITE, 7, 10).ball(0.045, [0, 0.16, -1.25], INK, 5, 7); eyes(s, 0.26, -1.08, 0.11, 0.05)
    for (const x of [-1, 1]) s.ball([0.09, 0.09, 0.05], [x * 0.17, 0.38, -0.8], hex('#8a5a34'), 6, 9)
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; g.glow(() => s.tube(swirl(6, t => [Math.cos(a) * (0.2 + 0.25 * t) + 0.1 * Math.sin(t * 7 + i), -0.1 - 1.25 * t, 0.1 + Math.sin(a) * (0.45 + 0.2 * t)]), t => 0.045 * (1 - t) + 0.008, hex('#8fd8ff'), 5)) }
    s.cylinder(0.1, 0.1, 0.03, [0.35, -1.2, -0.3], hex('#c4203c'), 12)
  },
  'lantern-crab'(s, g) {
    s.ball([0.85, 0.55, 0.7], [0, 0, 0], p => mix(hex('#7a2f3a'), hex('#d8633c'), clamp(0.4 + p[1])), 12, 18, { from: -0.7, to: 0.35 })
    s.ball([0.8, 0.6, 0.66], [0, 0.1, 0.02], [0.05, 0.07, 0.2], 12, 18, { from: 0, to: 1 })
    g.glow(() => { const stars: Vec3[] = [[-0.4, 0.62, -0.1], [-0.12, 0.72, -0.18], [0.1, 0.72, 0.05], [0.42, 0.6, -0.05], [0.12, 0.6, -0.4]]; for (const p of stars) s.ball(0.055, p, [1, 0.95, 0.7], 5, 7); s.tube(stars.slice(0, 4), 0.012, [0.7, 0.8, 1], 4).tube([stars[2]!, stars[4]!], 0.012, [0.7, 0.8, 1], 4) })
    for (const x of [-1, 1]) {
      for (let i = 0; i < 3; i++) s.tube([[x * 0.7, -0.1, -0.2 + i * 0.28], [x * 1.15, 0.15, -0.25 + i * 0.36], [x * 1.4, -0.5, -0.3 + i * 0.44]], t => 0.075 - 0.045 * t, hex('#d8633c'), 6)
      s.tube([[x * 0.6, 0, -0.5], [x * 0.95, 0.2, -0.8], [x * 0.75, 0.3, -1.05]], 0.09, hex('#d8633c'), 7).ball([0.24, 0.17, 0.27], [x * 0.7, 0.34, -1.15], hex('#e8794a'), 8, 12)
      s.tube([[x * 0.18, 0.2, -0.62], [x * 0.2, 0.5, -0.72]], 0.03, hex('#d8633c'), 5)
    }
    eyes(s, 0.56, -0.72, 0.2, 0.09)
  },
  'moth-moose'(s, g) {
    const hide = hex('#7a5a43'), dusk: Paint = p => { const r = Math.hypot(p[0], p[1] - 0.8); return Math.abs((r * 3.1) % 1 - 0.5) < 0.14 ? hex('#f3d08a') : mix(hex('#a0673a'), hex('#5a3524'), clamp(r * 0.6)) }
    s.ball([0.42, 0.45, 0.8], [0, 0.4, 0.2], hide, 10, 14).ball([0.3, 0.36, 0.3], [0, 0.95, -0.5], hide, 9, 12).ball([0.2, 0.2, 0.34], [0, 0.8, -0.85], hex('#94715a'), 8, 11); eyes(s, 1.05, -0.74, 0.16, 0.06)
    for (const x of [-1, 1]) {
      for (const z of [-0.25, 0.65]) s.tube([[x * 0.22, 0.2, z], [x * 0.24, -0.35, z - 0.06], [x * 0.22, -0.8, z]], t => 0.1 - 0.05 * t, hide, 7)
      for (const face of [-1, 1]) s.sheet(swirl(9, t => [t, 0, 0]).map(p => p[0]), [0, 0.2, 0.4, 0.6, 0.8, 1], (u, v) => { const wide = Math.sin(Math.PI * (0.1 + 0.85 * u) ** 0.7) * 1.15; return [x * (0.25 + 1.8 * u), 0.85 + 0.55 * u + (v - 0.5) * wide * 1.4, 0.25 + 0.55 * u + face * 0.012] }, dusk, { out: () => [0, 0, face] })
      const horn = hex('#e6d3ac'); s.tube([[x * 0.16, 1.22, -0.45], [x * 0.5, 1.5, -0.45], [x * 0.95, 1.75, -0.5]], t => 0.055 - 0.03 * t, horn, 6); for (let i = 0; i < 4; i++) g.glow(() => s.tube([[x * (0.42 + i * 0.15), 1.46 + i * 0.08, -0.46], [x * (0.44 + i * 0.17), 1.72 + i * 0.1, -0.52]], t => 0.03 - 0.02 * t, [1, 0.88, 0.55], 5))
    }
  },
  'rain-otter'(s, g) {
    const fur: Paint = p => mix(hex('#5b4a48'), hex('#c9b8a6'), clamp(0.2 - p[2] * 0.9))
    s.lathe([[0.1, -0.6], [0.36, -0.35], [0.34, 0.2], [0.24, 0.6], [0.1, 0.75]], [0, 0, 0], fur, 16).ball([0.28, 0.25, 0.27], [0, 0.85, -0.05], fur, 10, 14).ball([0.15, 0.1, 0.11], [0, 0.78, -0.28], WHITE, 7, 10).ball(0.05, [0, 0.84, -0.38], INK, 5, 7); eyes(s, 0.94, -0.26, 0.12, 0.055)
    s.tube([[0, -0.5, 0.1], [0.1, -0.7, 0.5], [0.3, -0.6, 0.95]], t => 0.16 - 0.1 * t, hex('#5b4a48'), 8)
    for (const x of [-1, 1]) s.tube([[x * 0.28, 0.4, 0], [x * 0.42, 0.55, -0.3], [x * (x > 0 ? 0.55 : 0.2), 0.9, -0.42]], 0.07, hex('#5b4a48'), 7).ball([0.12, 0.07, 0.2], [x * 0.2, -0.62, -0.12], hex('#4a3a38'), 6, 9)
    s.tube([[0.55, 0.6, -0.42], [0.55, 1.95, -0.42]], 0.02, INK, 5); s.sheet([0, 0.33, 0.66, 1], swirl(17, t => [t, 0, 0]).map(p => p[0]), (u, v) => { const a = v * 6.283; return [0.55 + Math.cos(a) * 0.85 * u, 1.95 - 0.42 * u * u, -0.42 + Math.sin(a) * 0.85 * u] }, p => Math.floor((Math.atan2(p[2] + 0.42, p[0] - 0.55) + Math.PI) * 8 / 6.284) % 2 ? hex('#ffcf40') : hex('#3a8f9c'), { out: () => [0, 1, 0] })
    s.sheet([0, 1], swirl(17, t => [t, 0, 0]).map(p => p[0]), (u, v) => { const a = v * 6.283; return [0.55 + Math.cos(a) * 0.85 * u, 1.93 - 0.42 * u * u, -0.42 + Math.sin(a) * 0.85 * u] }, hex('#2a6a74'), { out: () => [0, -1, 0] })
    g.glow(() => { const random = seeded(5); for (let i = 0; i < 26; i++) { const x = 0.55 + (random() - 0.5) * 2.8, y = 0.2 + random() * 1.6, z = -0.42 + (random() - 0.5) * 2.4; s.tube([[x, y, z], [x, y + 0.16, z]], 0.011, [0.6, 0.85, 1], 4) } })
  },
  pangolin(s, g) {
    // Upside down, asleep, holding on.
    s.within({ at: [0, 0.4, 0], roll: Math.PI }, () => {
      const scales: Paint = p => { const u = p[2] * 5, v = Math.atan2(p[1], p[0]) * 4 + (Math.floor(u) % 2) * 0.5; return mix(hex('#3f8a55'), hex('#c9e08a'), (u - Math.floor(u)) * 0.7 * (0.6 + 0.4 * Math.abs(v - Math.round(v)) * 2)) }
      s.ball([0.5, 0.42, 0.85], [0, 0.45, 0.1], scales, 16, 22).ball([0.24, 0.2, 0.4], [0, 0.35, -0.95], hex('#8fbf6a'), 9, 12)
      s.tube(swirl(8, t => [0.6 * Math.sin(t * 2.6), 0.35 - 0.1 * t, 0.8 + 1.1 * Math.sin(t * 2.1)]), t => 0.26 * (1 - 0.8 * t), scales, 10)
      for (const x of [-1, 1]) { s.tube([[x * 0.17, 0.42, -1.12], [x * 0.21, 0.38, -1.05]], 0.022, INK, 4); for (const z of [-0.4, 0.55]) { s.tube([[x * 0.35, 0.35, z], [x * 0.7, 0.2, z - 0.1], [x * 0.75, 0.03, z - 0.15]], 0.08, hex('#8fbf6a'), 7); for (let i = -1; i < 2; i++) s.tube([[x * 0.75, 0.03, z - 0.15], [x * (0.9 + 0.04 * i), 0.01, z - 0.15 + i * 0.13]], 0.03, hex('#8fbf6a'), 5) } }
    })
    g.glow(() => { for (let i = 0; i < 3; i++) { const z = 0.13 + i * 0.05, x = 0.45 + i * 0.28, y = -0.3 - i * 0.3; s.tube([[x, y + z, -1.1], [x + z, y + z, -1.1], [x, y, -1.1], [x + z, y, -1.1]], 0.02, [0.8, 0.95, 1], 4) } })
  },
  'snail-fox'(s, g) {
    const red: Paint = p => mix(hex('#d8602a'), WHITE, smooth(0.02, -0.2, p[1]))
    s.ball([0.27, 0.25, 0.65], [0, 0, 0.05], red, 10, 14).ball([0.28, 0.25, 0.26], [0, 0.22, -0.65], red, 10, 14); s.lathe([[0.13, 0], [0.03, 0.26], [0, 0.28]], [0, 0, 0], red, 5); s.ball([0.1, 0.08, 0.2], [0, 0.13, -0.9], WHITE, 7, 9).ball(0.04, [0, 0.17, -1.09], INK, 5, 7); eyes(s, 0.3, -0.87, 0.12, 0.05)
    for (const x of [-1, 1]) { s.within({ at: [x * 0.17, 0.4, -0.62], roll: -x * 0.2 }, () => s.lathe([[0.1, 0], [0.06, 0.18], [0, 0.32]], [0, 0, 0], hex('#8a3518'), 8)); for (const z of [-0.35, 0.4]) s.tube([[x * 0.15, -0.1, z], [x * 0.16, -0.5, z - 0.05]], t => 0.07 - 0.03 * t, INK, 6) }
    s.tube([[0, 0.05, 0.6], [0.1, 0.25, 1], [0.05, 0.6, 1.25]], t => 0.08 + 0.17 * Math.sin(Math.PI * t), p => p[1] > 0.45 ? WHITE : hex('#d8602a'), 10)
    s.within({ at: [0, 0.62, 0.2] }, () => { for (const x of [-1, 1]) s.tube(swirl(26, t => { const a = t * 15, r = 0.52 * (1 - t) ** 0.8; return [x * 0.3 * t ** 0.7, Math.sin(a) * r + 0.05, Math.cos(a) * r] }), t => 0.15 * (1 - 0.7 * t), p => mix(hex('#5b3f8f'), hex('#f2c8ff'), noise(times(p, 5), 2)), 8) })
    // Where it was a moment ago.
    g.glow(() => { for (let i = 1; i < 4; i++) s.torus(0.5 + 0.06 * i, 0.012, [0, -0.45, 0.5 + i * 0.45], [0.55 - 0.1 * i, 0.4 - 0.08 * i, 0.9 - 0.16 * i], 20, 4) })
  },
  'mane-moth'(s, g) {
    const random = seeded(3)
    for (let i = 0; i < 54; i++) { const a = i * 2.39996, r = 0.35 + 0.3 * (i / 54); s.tube([[Math.cos(a) * 0.2, 0.2 + Math.sin(a) * 0.2, -0.3], [Math.cos(a) * r * 1.4, 0.2 + Math.sin(a) * r * 1.4, -0.22 + 0.4 * (i / 54)]], t => 0.09 * (1 - t) + 0.012, mix(hex('#d6872a'), hex('#8a3f1a'), random()), 5) }
    s.ball([0.27, 0.27, 0.22], [0, 0.2, -0.42], hex('#efc074'), 10, 14).ball([0.12, 0.09, 0.09], [0, 0.1, -0.62], WHITE, 6, 9).ball([0.05, 0.035, 0.03], [0, 0.17, -0.67], hex('#5a2a1a'), 5, 7); s.ball([0.22, 0.22, 0.6], [0, 0.1, 0.35], hex('#efc074'), 9, 12)
    for (const x of [-1, 1]) {
      s.tube([[x * 0.06, 0.29, -0.62], [x * 0.16, 0.29, -0.59]], 0.018, INK, 4)
      const wing: Paint = p => { const e = Math.hypot(p[0] - x * 1.25, p[1] - 0.75); return e < 0.12 ? INK : e < 0.24 ? hex('#ffe08a') : e < 0.32 ? hex('#8a3f1a') : mix(hex('#f0b04a'), hex('#c4602a'), clamp(Math.abs(p[0]) * 0.55)) }
      for (const face of [-1, 1]) for (const low of [0, 1]) s.sheet(swirl(10, t => [t, 0, 0]).map(p => p[0]), swirl(9, t => [t, 0, 0]).map(p => p[0]), (u, v) => { const w = Math.sin(Math.PI * (0.08 + 0.86 * u)) * (low ? 0.75 : 1.25); return [x * (0.15 + (low ? 1.15 : 1.85) * u), (low ? -0.15 - 0.55 * u : 0.35 + 0.5 * u) + (v - 0.5) * w, 0.15 + 0.35 * u + low * 0.1 + face * 0.01] }, wing, { out: () => [0, 0, face] })
      s.tube([[x * 0.08, 0.45, -0.45], [x * 0.3, 0.85, -0.6]], 0.02, hex('#8a3f1a'), 5); g.glow(() => s.ball(0.05, [x * 0.31, 0.87, -0.61], GOLD, 5, 7))
    }
  },
  ibis(s, g) {
    const plume: Paint = p => mix(hex('#f2ece0'), hex('#e58fa8'), clamp(p[2] * 0.9))
    s.ball([0.34, 0.36, 0.6], [0, 0.65, 0.1], plume, 12, 16, { bump: d => 0.05 * Math.sin(d[2] * 16) }); s.tube([[0, 0.8, -0.35], [0, 1.25, -0.6], [0, 1.6, -0.42], [0, 1.75, -0.5]], t => 0.11 - 0.05 * t, WHITE, 9).ball([0.15, 0.15, 0.18], [0, 1.8, -0.52], WHITE, 8, 11); s.tube([[0, 1.8, -0.65], [0, 1.72, -1], [0, 1.45, -1.25]], t => 0.055 - 0.04 * t, hex('#2b2026'), 7); eyes(s, 1.86, -0.62, 0.09, 0.042)
    for (const x of [-1, 1]) {
      s.tube([[x * 0.12, 0.4, 0.1], [x * 0.2, -0.05, 0.16], [x * 0.24, -0.5, 0.05]], 0.03, hex('#d8633c'), 6); s.ball([0.16, 0.14, 0.2], [x * 0.24, -0.55, 0], WHITE, 8, 11, { from: -1, to: 0.2 })
      s.tube([[x * 0.3, 0.75, 0], [x * 0.95, 0.95, 0], [x * 1.25, 0.75, 0.05]], t => 0.1 - 0.05 * t, WHITE, 7); for (let i = 0; i < 6; i++) s.tube([[x * (0.5 + i * 0.14), 0.88, 0.03], [x * (0.55 + i * 0.18), 0.5, 0.12]], t => 0.07 * (1 - t) + 0.01, i % 2 ? WHITE : hex('#e58fa8'), 5)
      s.tube([[x * 1.2, 0.72, 0.03], [x * 1.2, 0.35, 0.03]], 0.012, INK, 4); s.torus(0.27, 0.08, [x * 1.2, 0.28, 0.03], hex('#9b7a45'), 16, 6); g.glow(() => s.ball([0.12, 0.16, 0.12], [x * 1.2, 0.34, 0.03], hex('#bfe6ff'), 7, 10))
    }
  },
}
export function creatureMesh(id: string): MeshData {
  const g = new Glowing()
  g.s.within({ scale: 0.95 }, () => CREATURE_MAKERS[id]!(g.s, g))
  return g.s.mesh
}
/** Somewhere to put your feet up on top of what you have mined. Couch-local. */
export function ottomanMesh(): MeshData {
  const s = new Glowing().s, red = hex('#b0142c')
  s.box([0.62, 0.3, 0.5], [0, 0.24, 0], red, { round: 0.07, steps: 4 }).box([0.66, 0.12, 0.54], [0, 0.42, 0], hex('#d92340'), { round: 0.055, steps: 4 }).box([0.1, 0.09, 0.03], [0, 0.34, -0.265], GOLD, { round: 0.01 })
  for (const x of [-0.24, 0.24]) for (const z of [-0.18, 0.18]) s.cylinder(0.022, 0.032, 0.1, [x, 0.05, z], hex('#7a4a2b'), 8)
  return s.mesh
}

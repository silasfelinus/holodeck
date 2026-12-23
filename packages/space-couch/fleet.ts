// Furniture with rockets on, the blasters in the couch's own arms, the things
// people have lost, and the three outer ports (owner direction 2026-12-22).
// Each round its own origin, facing -z. Pure.
import { GOLD, Glowing, eyes, person } from './figures.ts'
import { clamp, hex, mix, noise, seeded, smooth, times } from './sculpt.ts'
import type { Sculpt, MeshData, Paint, Rgb, Vec3 } from './sculpt.ts'

const STEEL = hex('#a9b3bf'), INK: Rgb = [0.09, 0.09, 0.12], WHITE: Rgb = [0.95, 0.95, 0.93]
const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k]
const steps = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1))

// ----- The other side -----
export function reclinerMesh(): MeshData {
  const g = new Glowing(), s = g.s, hide: Paint = (p, n) => mix(hex('#4a5a2a'), hex('#8fa04a'), clamp(0.35 + 0.4 * n[1] + 0.3 * noise(times(p, 4), 2)))
  s.within({ scale: 1.35 }, () => {
    s.box([0.95, 0.34, 0.95], [0, 0, 0], hide, { round: 0.13 }).within({ at: [0, 0.42, 0.55], pitch: -0.5 }, () => s.box([0.92, 0.95, 0.24], [0, 0, 0], hide, { round: 0.11 }))
    s.within({ at: [0, 0.02, -0.72], pitch: 0.25 }, () => s.box([0.8, 0.12, 0.55], [0, 0, 0], hide, { round: 0.05 }))
    for (const x of [-1, 1]) {
      s.box([0.24, 0.42, 1], [x * 0.57, 0.14, 0], hide, { round: 0.1 })
      s.cylinder(0.075, 0.075, 0.1, [x * 0.57, 0.14, -0.5], STEEL, 10).within({ at: [x * 0.57, 0.2, -0.75], pitch: Math.PI / 2 }, () => s.cylinder(0.06, 0.045, 0.62, [0, 0, 0], STEEL, 10))
      g.glow(() => s.ball(0.06, [x * 0.57, 0.2, -1.08], [1, 0.45, 0.2], 6, 8))
      s.within({ at: [x * 0.36, -0.12, 0.7], pitch: Math.PI / 2 }, () => s.cylinder(0.14, 0.2, 0.42, [0, 0, 0], hex('#8c3a2a'), 12)); g.glow(() => s.ball([0.15, 0.15, 0.42], [x * 0.36, -0.12, 1.05], [1, 0.62, 0.22], 7, 10))
      // Fins, because somebody had fins.
      s.box([0.5, 0.05, 0.42], [x * 0.92, 0.05, 0.35], hex('#c4602a'), { round: 0.02 }).box([0.05, 0.32, 0.34], [x * 1.15, 0.16, 0.42], hex('#c4602a'), { round: 0.02 })
    }
    const hip = person(s, { skin: hex('#9a8ac9'), top: hex('#5a3f2a'), legs: INK, hair: hex('#d8d2c0'), seated: true, arms: [[-0.5, 0.42, -0.3], [0.5, 0.42, -0.3]] })
    s.box([0.27, 0.075, 0.05], [0, hip + 0.71, -0.11], INK, { round: 0.02 }); g.glow(() => { for (const x of [-1, 1]) s.box([0.09, 0.04, 0.02], [x * 0.055, hip + 0.71, -0.14], [1, 0.75, 0.3]) })
  })
  return s.mesh
}
export function chesterfieldMesh(): MeshData {
  const g = new Glowing(), s = g.s, hide: Paint = (p, n) => { const u = Math.abs((p[0] * 2.1 + p[1] * 2.1) % 1 - 0.5), v = Math.abs((p[0] * 2.1 - p[1] * 2.1 + 40) % 1 - 0.5); return mix(hex('#3a150e'), hex('#9a4a2a'), clamp(0.3 + 0.45 * n[1] + Math.min(u, v) * 0.9)) }
  s.box([5.2, 1.1, 2.2], [0, -0.2, 0], hide, { round: 0.35, steps: 7 }).box([5.4, 1.7, 0.8], [0, 0.75, 1], hide, { round: 0.38, steps: 9 })
  for (const x of [-1, 1]) {
    s.within({ at: [x * 2.75, 0.75, 0], pitch: Math.PI / 2 }, () => s.cylinder(0.55, 0.55, 2.5, [0, 0, 0], hide, 20)).box([0.8, 1.3, 2.4], [x * 2.75, 0, 0], hide, { round: 0.2 })
    s.within({ at: [x * 2.75, 0.75, -1.27], pitch: Math.PI / 2 }, () => { for (let i = 0; i < 3; i++) s.torus(0.14 + i * 0.15, 0.03, [0, 0, 0], GOLD, 20, 5) })
    s.within({ at: [x * 1.6, -0.1, 1.7], pitch: Math.PI / 2 }, () => s.cylinder(0.4, 0.6, 1, [0, 0, 0], STEEL, 16)); g.glow(() => s.ball([0.45, 0.45, 0.9], [x * 1.6, -0.1, 2.4], [1, 0.55, 0.2], 9, 14))
  }
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) s.ball(0.06, [-2.2 + i * 0.55, 0.85 + row * 0.42, 0.58], GOLD, 5, 7)
  // Nine guns, three to a cushion.
  for (let i = 0; i < 9; i++) { const x = -2 + i * 0.5; s.within({ at: [x, -0.15, -1.4], pitch: Math.PI / 2 }, () => s.cylinder(0.1, 0.075, 1, [0, 0, 0], STEEL, 10)); g.glow(() => s.ball(0.085, [x, -0.15, -1.92], [1, 0.4, 0.18], 6, 8)) }
  for (const x of [-1.3, 0, 1.3]) s.within({ at: [x, -0.3, -0.1], scale: 1.1 }, () => { const hip = person(s, { skin: x ? hex('#c9a27c') : hex('#7fae8c'), top: x ? hex('#3a2a4a') : hex('#8f1f2f'), legs: INK, hair: hex('#2a2320'), seated: true, arms: [[-0.3, 0.75, -0.4], [0.3, 0.75, -0.4]] }); s.lathe([[0.2, 0], [0.2, 0.04], [0.13, 0.05], [0.13, 0.24], [0, 0.25]], [0, hip + 0.79, 0], INK, 16) })
  for (const x of [-2.3, 2.3]) for (const z of [-0.8, 0.8]) s.lathe([[0.12, 0], [0.18, -0.12], [0.1, -0.3], [0.05, -0.42]], [x, -0.7, z], hex('#5a3a22'), 12)
  return s.mesh
}
/** One armrest blaster: it turns about its origin, and shoots along -z. */
export function blasterMesh(): MeshData {
  const g = new Glowing(), s = g.s
  s.ball(0.1, [0, 0, 0], STEEL, 9, 14).box([0.15, 0.13, 0.26], [0, 0.01, 0], hex('#8d0f24'), { round: 0.045 })
  for (const x of [-0.035, 0.035]) s.within({ at: [x, 0.015, -0.3], pitch: Math.PI / 2 }, () => s.cylinder(0.02, 0.017, 0.4, [0, 0, 0], STEEL, 9).torus(0.026, 0.008, [0, -0.17, 0], GOLD, 12, 5))
  g.glow(() => { for (const x of [-0.035, 0.035]) s.ball(0.016, [x, 0.015, -0.505], [0.5, 1, 0.9], 5, 7); s.box([0.05, 0.02, 0.12], [0, 0.08, 0.02], [0.4, 1, 0.85], { round: 0.008 }) })
  return s.mesh
}
export function shotMesh(mine: boolean): MeshData {
  const g = new Glowing(), s = g.s
  g.glow(() => mine ? s.ball([0.07, 0.07, 1.3], [0, 0, 0], [0.55, 1, 0.92], 5, 8) : s.ball([0.34, 0.34, 0.34], [0, 0, 0], p => mix([1, 0.35, 0.15], [1, 0.92, 0.6], clamp(p[1] * 2 + 0.5)), 7, 10))
  return s.mesh
}

// ----- Things people have lost -----
const THINGS: Readonly<Record<string, (s: Sculpt, g: Glowing) => void>> = {
  toaster(s, g) { s.box([1.3, 0.85, 0.75], [0, 0, 0], (_p, n) => mix(STEEL, WHITE, Math.max(0, n[1])), { round: 0.2, steps: 4 }); for (const z of [-0.15, 0.15]) { s.box([0.95, 0.04, 0.13], [0, 0.42, z], INK); s.box([0.75, 0.5, 0.1], [0, 0.5, z], hex('#c98b4b'), { round: 0.05 }) } eyes(s, 0.1, -0.4, 0.22, 0.12); for (const x of [-1, 1]) { s.tube([[x * 0.4, -0.4, 0], [x * 0.45, -0.75, -0.1], [x * 0.45, -0.95, -0.25]], 0.04, INK, 6); g.glow(() => s.ball([0.1, 0.3, 0.1], [x * 0.3, -0.62, 0.3], [1, 0.6, 0.25], 6, 8)) } },
  lamp(s, g) { s.lathe([[0.45, -1], [0.28, -0.5], [0.42, -0.35], [0.4, -0.3]], [0, 0, 0], GOLD, 20).lathe([[0.22, 0.75], [0.14, 1], [0, 1.02]], [0, 0, 0], GOLD, 16); g.glow(() => { s.lathe([[0.4, -0.32], [0.38, 0.1], [0.22, 0.76]], [0, 0, 0], p => mix(hex('#7a2fd0'), hex('#ff5fa2'), clamp(0.5 - p[1])), 20); for (const [x, y, r] of [[0.1, -0.1, 0.17], [-0.12, 0.25, 0.12], [0.04, 0.5, 0.08]] as const) s.ball([r, r * 1.3, r], [x, y, -0.25], [1, 0.75, 0.3], 7, 10) }) },
  gnome(s) { s.lathe([[0.42, -0.9], [0.46, -0.4], [0.3, 0.2], [0.1, 0.3]], [0, 0, 0], hex('#2f5fae'), 18).box([0.7, 0.1, 0.62], [0, -0.38, 0], hex('#3a2a1a'), { round: 0.03 }).ball(0.28, [0, 0.42, 0], hex('#e8b48f'), 10, 14).lathe([[0.32, 0.55], [0.2, 0.95], [0, 1.45]], [0, 0, 0], hex('#c4203c'), 18); s.ball([0.27, 0.36, 0.17], [0, 0.18, -0.2], WHITE, 9, 12).ball(0.075, [0, 0.42, -0.29], hex('#d98a6a'), 6, 8); eyes(s, 0.52, -0.24, 0.11, 0.045); for (const x of [-1, 1]) s.tube([[x * 0.35, 0.1, 0], [x * 0.6, -0.1, -0.15], [x * 0.5, -0.05, -0.42]], 0.09, hex('#2f5fae'), 7).box([0.24, 0.16, 0.42], [x * 0.2, -0.95, -0.08], INK, { round: 0.07 }); s.box([0.5, 0.34, 0.02], [0.1, -0.05, -0.52], WHITE) },
  cake(s, g) { for (let i = 0; i < 4; i++) { const r = 0.95 - i * 0.2, y = -0.8 + i * 0.4; s.cylinder(r, r, 0.38, [0, y, 0], [0.98, 0.95, 0.9], 28); for (let k = 0; k < 14 - i * 2; k++) { const a = k / (14 - i * 2) * 6.283; s.ball(0.07, [Math.cos(a) * r, y + 0.18, Math.sin(a) * r], hex('#ff9ab8'), 5, 7) } } for (const [x, c] of [[-0.1, '#20202a'], [0.1, '#f7f7f2']] as const) s.lathe([[0.08, 0], [0.05, 0.22], [0, 0.26]], [x, 0.6, 0], hex(c), 10).ball(0.05, [x, 0.9, 0], hex('#c98a62'), 6, 8); g.glow(() => s.ball(0.04, [0, 1.05, 0], GOLD, 5, 6)) },
  suitcase(s, g) { s.box([1.4, 0.95, 0.42], [0, 0, 0], p => mix(hex('#6b3f22'), hex('#a5713f'), noise(times(p, 5), 2)), { round: 0.1, steps: 4 }); for (const x of [-0.42, 0.42]) s.box([0.12, 0.99, 0.46], [x, 0, 0], hex('#3a2415'), { round: 0.02 }).box([0.14, 0.12, 0.05], [x, 0.22, -0.24], GOLD, { round: 0.015 }); s.tube([[-0.2, 0.47, 0], [-0.17, 0.62, 0], [0.17, 0.62, 0], [0.2, 0.47, 0]], 0.035, hex('#3a2415'), 7); g.glow(() => s.box([1.36, 0.035, 0.44], [0, 0.12, 0], hex('#8fffd9'))) },
  duck(s) { const y = hex('#ffcf2e'); s.ball([0.95, 0.7, 1.15], [0, -0.25, 0.1], y, 16, 22).ball(0.6, [0, 0.62, -0.5], y, 14, 18).ball([0.3, 0.12, 0.34], [0, 0.55, -1.08], hex('#ff8a2a'), 8, 12); eyes(s, 0.82, -0.98, 0.24, 0.1); s.tube([[0, 0, 1], [0, 0.3, 1.35], [0, 0.5, 1.4]], t => 0.3 * (1 - t) + 0.04, y, 9); for (const x of [-1, 1]) s.ball([0.18, 0.4, 0.62], [x * 0.88, -0.1, 0.2], shade(y, 0.93), 9, 12) },
}
export const THING_NAMES = Object.keys(THINGS)
export function thingMesh(id: string): MeshData { const g = new Glowing(); THINGS[id]!(g.s, g); return g.s.mesh }
/** Somebody else's crates, stacked where the ottoman's owner can see them. Couch-local. */
export function cratesMesh(): MeshData {
  const s = new Glowing().s, wood: Paint = p => mix(hex('#8c6236'), hex('#c49a62'), noise([p[0] * 3, p[1] * 14, p[2] * 3], 2))
  for (const [x, y, z, yaw] of [[-0.18, 0.17, 0, 0.1], [0.2, 0.17, 0.06, -0.15], [0.02, 0.5, 0.02, 0.35]] as const) s.within({ at: [x, y, z], yaw }, () => { s.box([0.33, 0.32, 0.33], [0, 0, 0], wood, { round: 0.012 }); for (const side of [-1, 1]) s.box([0.35, 0.045, 0.35], [0, side * 0.12, 0], hex('#6b4522'), { round: 0.006 }); s.box([0.13, 0.1, 0.01], [0, 0, -0.172], hex('#c4203c')) })
  return s.mesh
}

// ----- The outer ports -----
const rock = (s: Sculpt, size: Vec3, at: Vec3, tone: Rgb) => s.ball(size, at, p => shade(tone, 0.72 + 0.5 * noise(times(p, 0.6), 3)), 16, 30, { bump: d => 0.12 * noise(times(d, 3), 2) - 0.12 * smooth(0.4, 0.9, d[1]) })
export function palm(s: Sculpt, at: Vec3, tall: number, lean: number) {
  const top: Vec3 = [at[0] + lean, at[1] + tall, at[2] + lean * 0.4]
  s.tube([at, [at[0] + lean * 0.3, at[1] + tall * 0.5, at[2] + lean * 0.1], top], t => 0.2 - 0.09 * t, p => Math.floor(p[1] * 5) % 2 ? hex('#8a6a42') : hex('#6b4e2e'), 9)
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + lean, leaf = (t: number, side: number): Vec3 => { const w = 0.24 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)); return [top[0] + Math.cos(a) * 1.75 * t - Math.sin(a) * w * side, top[1] + 0.55 * t - 1.35 * t * t - 0.12 * Math.abs(side), top[2] + Math.sin(a) * 1.75 * t + Math.cos(a) * w * side] }; for (const face of [-1, 1]) s.sheet(steps(6), [-1, 0, 1], (t, v) => { const p = leaf(t, v); return [p[0], p[1] + face * 0.006, p[2]] }, face > 0 ? hex('#4f9a4a') : hex('#2f6a3a'), { out: () => [0, face, 0] }) }
  for (let i = 0; i < 3; i++) s.ball(0.13, [top[0] + Math.cos(i * 2.1) * 0.17, top[1] - 0.14, top[2] + Math.sin(i * 2.1) * 0.17], hex('#6b4522'), 6, 8)
}
function guest(s: Sculpt, at: Vec3, yaw: number, skin: string, top: string, hair: string, scale = 1) { s.within({ at, yaw, scale }, () => person(s, { skin: hex(skin), top: hex(top), legs: hex('#3a332c'), hair: hex(hair), arms: [[-0.3, 0.95, -0.1], [0.3, 0.95, -0.1]] })) }
export function oasisMesh(): MeshData {
  const g = new Glowing(), s = g.s
  rock(s, [9.5, 4, 8.5], [0, -4.1, 0], hex('#d9b27a'))
  g.glow(() => s.disc(3.1, [0, 0.03, 0], p => mix(hex('#1f9fae'), hex('#8ff5ef'), clamp(0.35 + 0.8 * noise([p[0] * 1.4, 0, p[2] * 1.4], 2))), { rings: 5, segments: 30 })); s.torus(3.15, 0.2, [0, 0, 0], hex('#efe0c0'), 40, 7)
  for (const [x, z, tall, lean] of [[-4.4, 1.5, 3.6, 0.7], [-3.6, 3, 4.3, -0.5], [3.9, 2.6, 4, 0.6], [4.9, 0.8, 3.2, -0.6], [1.3, 4.1, 3.7, 0.4], [-5.3, -1.2, 3, 0.5]] as const) palm(s, [x, -0.45, z], tall, lean)
  // Loungers, towels, a bar with a thatched hat.
  for (let i = 0; i < 6; i++) { const a = -2.7 + i * 0.42; s.within({ at: [Math.cos(a) * 4.4, -0.12, Math.sin(a) * 4.2], yaw: Math.PI / 2 - a }, () => { s.box([0.7, 0.1, 1.7], [0, 0.25, 0], WHITE, { round: 0.03 }).box([0.62, 0.04, 1.5], [0, 0.32, 0], [hex('#ff5fa2'), hex('#ffcf40'), hex('#3a8f9c')][i % 3]!, { round: 0.015 }); for (const x of [-0.28, 0.28]) s.box([0.06, 0.25, 1.5], [x, 0.1, 0], STEEL) }) }
  s.within({ at: [4.6, -0.3, -2.4], yaw: -0.7 }, () => { s.box([2.6, 1, 0.6], [0, 0.5, 0], hex('#a5713f'), { round: 0.04 }).box([2.9, 0.09, 0.85], [0, 1.03, 0], hex('#d6a24a'), { round: 0.03 }); for (const x of [-1.3, 1.3]) s.cylinder(0.07, 0.07, 2.4, [x, 1.2, 0.3], hex('#6b4522'), 8); s.lathe([[2, 2.3], [1.1, 2.9], [0, 3.4]], [0, 0, 0.2], p => shade(hex('#c9a25a'), 0.7 + 0.5 * noise([p[0] * 6, p[1], p[2] * 6], 2)), 18); g.glow(() => { for (let i = 0; i < 9; i++) s.ball(0.06, [-1.6 + i * 0.4, 2.22, -1.25], i % 2 ? GOLD : hex('#ff5fa2'), 4, 6) }); guest(s, [0, 0, 0.75], 0, '#7fae8c', '#f2ece0', '#2b2026') })
  guest(s, [-2.2, -0.1, -3.5], 0.5, '#b9784f', '#ff8f3c', '#2b2026'); guest(s, [2, -0.1, -3.7], -0.4, '#8f7fd9', '#3a8f9c', '#e9e3f2')
  s.ball([9, 6.2, 8.2], [0, 0.2, 0], [0.55, 0.85, 0.95], 5, 12, { from: 0.985, to: 1 })
  s.box([3, 0.9, 0.1], [0, 0.75, -6.4], hex('#8a5a34'), { round: 0.03 }); for (const x of [-1.2, 1.2]) s.box([0.14, 1.5, 0.12], [x, 0, -6.35], hex('#6b4522'))
  return s.mesh
}
export function zooMesh(): MeshData {
  const g = new Glowing(), s = g.s, random = seeded(12)
  rock(s, [9.5, 4, 8.5], [0, -4.1, 0], hex('#6f8f5a'))
  s.sheet(steps(16), [0, 1], (t, v) => { const a = -Math.PI / 2 + t * 6.283, r = 3.6 + v * 1.1; return [Math.cos(a) * r, 0.04 - 0.02 * r, Math.sin(a) * r * 0.9] }, hex('#e0cfa8'), { flat: [0, 1, 0] })
  // Domes, each with somebody reasonable in it.
  const domes: [number, number, number][] = [[-5, 2.2, 1.6], [5, 2, 1.6], [0, 5, 1.7], [-5.4, -2, 1.3], [5.5, -1.9, 1.3], [0, 0, 2.2]]
  domes.forEach(([x, z, r], i) => {
    s.torus(r, 0.13, [x, -0.05, z], STEEL, 28, 6)
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; s.tube(steps(13).map((t): Vec3 => { const b = Math.PI * t; return [x + Math.cos(a) * Math.cos(b) * r, -0.05 + Math.sin(b) * r * 1.05, z + Math.sin(a) * Math.cos(b) * r] }), 0.028, STEEL, 4) }
    const tone = [hex('#d98a4a'), hex('#8f7fd9'), hex('#5fae8c'), hex('#d9627f'), hex('#4f8fd0'), hex('#e0c25a')][i]!, fur: Paint = p => mix(shade(tone, 0.7), tone, noise(times(p, 4), 2))
    s.within({ at: [x, 0, z], yaw: random() * 1.2 - 0.6, scale: r / 1.6 }, () => {
      if (i % 3 === 0) { s.ball([0.45, 0.4, 0.62], [0, 0.6, 0.1], fur, 10, 14).ball([0.24, 0.24, 0.26], [0, 1.25, -0.5], fur, 8, 12).tube([[0, 0.7, -0.3], [0, 1.1, -0.48]], 0.15, fur, 8); eyes(s, 1.32, -0.72, 0.1, 0.06); for (const a of [-0.25, 0.25]) for (const b of [-0.25, 0.4]) s.tube([[a, 0.4, b], [a, 0, b]], 0.08, shade(tone, 0.6), 6) }
      else if (i % 3 === 1) { s.lathe([[0.55, 0], [0.62, 0.35], [0.4, 0.85], [0.15, 1.05], [0, 1.08]], [0, 0, 0], fur, 18); for (let k = 0; k < 3; k++) { s.tube([[(k - 1) * 0.16, 0.95, 0], [(k - 1) * 0.36, 1.45 + 0.12 * (k % 2), -0.08]], 0.035, tone, 5); s.ball(0.12, [(k - 1) * 0.36, 1.5 + 0.12 * (k % 2), -0.1], WHITE, 6, 9).ball(0.06, [(k - 1) * 0.36, 1.5 + 0.12 * (k % 2), -0.19], INK, 5, 6) } }
      else { for (let k = 0; k < 5; k++) s.ball(0.32 - k * 0.03, [Math.sin(k * 0.9) * 0.45, 0.28, -0.55 + k * 0.4], fur, 8, 12); eyes(s, 0.42, -0.83, 0.12, 0.06); for (const a of [-1, 1]) s.tube([[a * 0.1, 0.5, -0.6], [a * 0.25, 0.85, -0.7]], 0.02, INK, 4).ball(0.05, [a * 0.25, 0.87, -0.7], GOLD, 5, 6) }
    })
  })
  // The gate, and a heron with keys.
  for (const x of [-1.9, 1.9]) s.cylinder(0.22, 0.18, 2.7, [x, 1, -6], hex('#e6d8b8'), 14).ball(0.3, [x, 2.5, -6], GOLD, 8, 12)
  s.box([4.4, 0.75, 0.16], [0, 2.75, -6], hex('#2f6a4a'), { round: 0.04 })
  s.within({ at: [1.1, -0.1, -5] }, () => { s.ball([0.2, 0.3, 0.32], [0, 1, 0.05], hex('#8fa3b5'), 9, 12).tube([[0, 1.15, -0.15], [0, 1.5, -0.05], [0, 1.75, -0.22]], t => 0.08 - 0.03 * t, WHITE, 7).ball([0.09, 0.09, 0.12], [0, 1.8, -0.26], WHITE, 7, 9).tube([[0, 1.79, -0.35], [0, 1.74, -0.7]], t => 0.03 - 0.02 * t, hex('#e0a030'), 5); for (const x of [-0.08, 0.08]) s.tube([[x, 0.75, 0.05], [x, 0.35, 0.12], [x, 0, 0]], 0.022, hex('#5a4a2a'), 5); s.torus(0.09, 0.015, [0.2, 0.75, -0.2], GOLD, 12, 5) })
  guest(s, [-1.4, -0.1, -4.4], 0.4, '#d9a57c', '#c4602a', '#5a3a22'); guest(s, [-0.8, -0.1, -4.6], 0.1, '#d9a57c', '#3a6f8f', '#5a3a22', 0.65)
  g.glow(() => { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; s.ball(0.09, [Math.cos(a) * 7.1, 0.35, Math.sin(a) * 6.3], [1, 0.9, 0.6], 5, 7) } })
  return s.mesh
}
export function velvetMesh(): MeshData {
  const g = new Glowing(), s = g.s, plum = hex('#4a1838'), rose = hex('#c4325f')
  rock(s, [9, 4, 8], [0, -4.1, 0], hex('#4a3a5a'))
  // A house like a shell: scalloped, lit from inside, curtains half drawn.
  const rib = (a: number) => 1 + 0.07 * Math.cos(a * 14)
  s.within({ at: [0, 0, 1.6] }, () => {
    s.sheet(steps(12), steps(57), (u, v) => { const a = Math.PI * v, b = u * Math.PI * 0.5, r = 4.6 * rib(a) * Math.cos(b * 0.96); return [Math.cos(a) * r, Math.sin(a) * r * 1.02, Math.sin(b) * 3.2] }, (p, n) => mix(plum, rose, clamp(0.25 + 0.5 * n[1] + 0.25 * noise(times(p, 1.1), 2))), { out: p => p })
    s.sheet(steps(10), steps(57), (u, v) => { const a = Math.PI * v, b = u * Math.PI * 0.5, r = 4.45 * rib(a) * Math.cos(b * 0.96); return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * 3] }, p => mix(hex('#7a1f3f'), hex('#ff9a6a'), clamp(0.75 - p[1] * 0.16)), { out: p => times(p, -1) })
    g.glow(() => s.tube(steps(57).map((v): Vec3 => { const a = Math.PI * v, r = 4.62 * rib(a); return [Math.cos(a) * r, Math.sin(a) * r * 1.02, -0.05] }), 0.07, hex('#ff8fc0'), 6))
    s.box([8.6, 0.24, 3.2], [0, 0, 0.6], hex('#6b2438'), { round: 0.06 })
    for (const x of [-1, 1]) s.sheet(steps(17), [0, 0.5, 1], (u, v) => [x * (4 - 2.1 * u * (1 - 0.45 * v)), 3.5 - 3.35 * v - 0.4 * u, -0.05 + 0.13 * Math.sin(u * 26)], (p, n) => mix(hex('#6b0f2a'), hex('#e0425f'), clamp(0.5 - n[0] * 0.5)), { out: () => [0, 0, -1] })
    // A small stage, a singer, a band.
    s.cylinder(1.3, 1.2, 0.3, [0, 0.25, 0.9], hex('#c98b2f'), 26); guest(s, [0, 0.4, 0.75], 0, '#5f7fd0', '#ffcf40', '#ff8fc0', 1.05); s.tube([[0.25, 0.4, 0.4], [0.25, 1.75, 0.35]], 0.02, STEEL, 5).ball(0.06, [0.25, 1.8, 0.33], INK, 6, 8)
    guest(s, [-2, 0.12, 1.2], 0.35, '#8a5a3c', '#3a1f5a', '#1f1a1a'); s.within({ at: [-1.55, 0.95, 0.85], roll: -0.25 }, () => s.ball([0.3, 0.42, 0.14], [0, 0, 0], hex('#8c4a22'), 9, 12).box([0.06, 1.1, 0.05], [0, 0.85, 0], hex('#4a2a16')))
    for (const [x, tone] of [[-2.9, '#c4325f'], [2.9, '#7a3fa0']] as const) s.within({ at: [x, 0.12, 0.1], yaw: -x * 0.12 }, () => s.box([1.5, 0.4, 0.7], [0, 0.25, 0], hex(tone), { round: 0.15 }).box([1.5, 0.8, 0.25], [0, 0.6, 0.35], hex(tone), { round: 0.12 }))
    guest(s, [2.2, 0.12, 0.9], -0.4, '#7fae8c', '#e9dcc0', '#3f2a5a'); g.glow(() => { for (let i = 0; i < 9; i++) s.ball([0.13, 0.17, 0.13], [-3.6 + i * 0.9, 3 + 0.35 * Math.sin(i * 1.7) - Math.abs(i - 4) * 0.28, 0.7], i % 2 ? GOLD : hex('#ff7a9a'), 6, 9) })
  })
  // Steps, lamps, and a doorman who is mostly shoulder.
  for (let i = 0; i < 4; i++) s.box([3.4 + i * 0.5, 0.16, 0.6], [0, -0.05 - i * 0.14, -0.35 - i * 0.55], hex('#7a2f48'), { round: 0.04 })
  for (const x of [-2.6, 2.6]) { s.tube([[x, -0.4, -2.6], [x, 1.5, -2.6]], 0.05, GOLD, 7); g.glow(() => s.ball(0.24, [x, 1.7, -2.6], [1, 0.78, 0.5], 8, 12)) }
  s.within({ at: [-2.1, -0.35, -1.9], scale: 1.15 }, () => { s.ball([0.75, 0.5, 0.42], [0, 1.45, 0], hex('#20202a'), 10, 14).lathe([[0.3, 0], [0.42, 0.7], [0.5, 1.3]], [0, 0, 0], hex('#20202a'), 14).ball([0.17, 0.2, 0.18], [0, 2, -0.05], hex('#9a8ac9'), 8, 11); eyes(s, 2.05, -0.2, 0.07, 0.035); s.box([0.2, 0.09, 0.05], [0, 1.72, -0.34], rose, { round: 0.02 }) })
  return s.mesh
}

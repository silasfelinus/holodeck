// The people, creatures and things met from the Space Couch (t-138), modelled
// in code. Each stands on or around its own origin, facing -z, so turning it
// to face the couch is one yaw. Pure.
import { couchMesh } from './room.ts'
import { HOOP, HOOPS } from './encounters.ts'
import { Sculpt, dot, hex, mix, noise, seeded, times, unit } from './sculpt.ts'
import type { Light, MeshData, Paint, Rgb, Vec3 } from './sculpt.ts'

const KEY = unit([-0.4, 0.75, -0.65]), RIM = unit([0.7, 0.1, 0.6])
const lit: Light = (_p, n, c) => { const k = 0.42 + 0.14 * n[1] + 0.62 * Math.max(0, dot(n, KEY)), r = 0.22 * Math.max(0, dot(n, RIM)); return [c[0] * k + r * 0.55 * c[0], c[1] * k + r * 0.6 * c[1], c[2] * k + r * c[2]] }
/** Paints its own light: neon, lamps, candles. */
class Glowing {
  readonly s: Sculpt
  #on = false
  constructor() { this.s = new Sculpt((p, n, c) => this.#on ? c : lit(p, n, c)) }
  glow(draw: () => void) { this.#on = true; draw(); this.#on = false }
}
const GOLD = hex('#ffcf66'), STEEL = hex('#a9b3bf'), INK: Rgb = [0.09, 0.09, 0.12]

function eyes(s: Sculpt, y: number, z: number, gap: number, size: number) {
  for (const side of [-1, 1]) s.ball(size, [side * gap, y, z], [0.97, 0.97, 0.95], 6, 9).ball(size * 0.55, [side * gap, y, z - size * 0.62], INK, 5, 7)
}
type Person = { skin: Rgb; top: Rgb; legs: Rgb; hair: Rgb; seated?: boolean; arms?: readonly [Vec3, Vec3] }
/** Seated, the origin is the seat's edge of the floor; the hips are at 0.5 m. */
function person(s: Sculpt, look: Person) {
  const hip = look.seated ? 0.52 : 0.9, limb = (points: Vec3[], thick: number, tone: Rgb) => s.tube(points, t => thick * (1 - 0.25 * t), tone, 8)
  for (const side of [-1, 1]) {
    if (look.seated) limb([[side * 0.1, hip + 0.05, 0.1], [side * 0.12, hip + 0.06, -0.32], [side * 0.12, 0.08, -0.4]], 0.075, look.legs)
    else limb([[side * 0.09, hip, 0], [side * 0.11, 0.46, -0.02], [side * 0.11, 0.06, 0]], 0.08, look.legs)
    s.box([0.1, 0.08, 0.24], [side * 0.12, 0.05, look.seated ? -0.45 : -0.05], INK, { round: 0.03 })
    const hand = look.arms?.[side < 0 ? 0 : 1] ?? [side * 0.3, hip + 0.02, -0.12]
    limb([[side * 0.19, hip + 0.44, 0], [side * 0.29, hip + 0.2, 0.02], hand], 0.055, look.top)
    s.ball(0.05, hand, look.skin, 6, 8)
  }
  s.lathe([[0.15, 0], [0.17, 0.2], [0.2, 0.42], [0.11, 0.52], [0.05, 0.56]], [0, hip, 0], look.top, 16)
  s.ball([0.115, 0.14, 0.125], [0, hip + 0.68, -0.01], look.skin, 10, 14)
  s.ball([0.127, 0.13, 0.135], [0, hip + 0.73, 0.025], look.hair, 8, 14)
  eyes(s, hip + 0.7, -0.115, 0.043, 0.019)
  return hip
}
const COURIER: Person = { skin: hex('#b9784f'), top: hex('#3a6f8f'), legs: hex('#4a4038'), hair: hex('#2b2026') }
const scarf = (s: Sculpt, hip: number) => {
  s.torus(0.11, 0.045, [0, hip + 0.55, 0], hex('#ff8f3c'), 18, 7)
  s.sheet(Array.from({ length: 13 }, (_, i) => i / 12), [-1, 1], (t, v) => [0.1 + 0.75 * t, hip + 0.56 + 0.09 * Math.sin(t * 9) + v * 0.055, 0.08 + 0.3 * t], hex('#ff8f3c'), { out: () => [0, 0, -1] })
  s.sheet(Array.from({ length: 13 }, (_, i) => i / 12), [-1, 1], (t, v) => [0.1 + 0.75 * t, hip + 0.56 + 0.09 * Math.sin(t * 9) + v * 0.055, 0.082 + 0.3 * t], hex('#d96f24'), { out: () => [0, 0, 1] })
}
const letter = (s: Sculpt, at: Vec3) => s.within({ at, pitch: -0.5 }, () => s.box([0.2, 0.13, 0.01], [0, 0, 0], [0.97, 0.94, 0.86]).ball([0.018, 0.018, 0.008], [0, 0, -0.007], hex('#b0142c'), 5, 8))

export function courierMesh(): MeshData {
  const s = new Sculpt(lit)
  s.within({ at: [0, -0.4, 0], scale: 1.5 }, () => {
    letter(s, [0, 0.72, -0.34]); scarf(s, person(s, { ...COURIER, seated: true, arms: [[-0.1, 0.7, -0.33], [0.1, 0.7, -0.33]] }))
    s.box([0.3, 0.14, 0.75], [0, 0.42, 0.12], hex('#c73a32'), { round: 0.06 }).box([0.24, 0.06, 0.9], [0, 0.13, -0.3], STEEL, { round: 0.02 })
    s.tube([[0, 0.2, -0.72], [0, 0.75, -0.62], [0, 1, -0.56]], 0.035, STEEL).tube([[-0.28, 1, -0.55], [0.28, 1, -0.55]], 0.025, INK)
    for (const z of [-0.75, 0.42]) s.within({ at: [0, 0.08, z], roll: Math.PI / 2 }, () => s.torus(0.14, 0.05, [0, 0, 0], INK, 18, 7))
    s.box([0.2, 0.22, 0.3], [0, 0.22, 0.42], [0.2, 0.2, 0.22])
  })
  return s.mesh
}
/** Kivo on the far cushion: couch-local, on the left. */
export function passengerMesh(): MeshData {
  const s = new Sculpt(lit)
  s.within({ at: [-0.74, 0, 0.06], yaw: Math.PI }, () => { letter(s, [0, 0.72, -0.34]); scarf(s, person(s, { ...COURIER, seated: true, arms: [[-0.1, 0.7, -0.33], [0.1, 0.7, -0.33]] })) })
  return s.mesh
}
export function buoyMesh(): MeshData {
  const g = new Glowing(), s = g.s
  s.lathe([[0.1, -0.7], [0.75, -0.35], [0.8, 0.1], [0.62, 0.8], [0.42, 1.5], [0.42, 1.55]], [0, 0, 0], p => p[1] > 0.95 || (p[1] > -0.05 && p[1] < 0.45) ? hex('#f3efe2') : hex('#d8432f'), 24)
  s.lathe([[0.55, 1.55], [0.55, 1.63], [0, 1.63]], [0, 0, 0], STEEL, 20)
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI; s.tube([[Math.cos(a) * 0.4, 1.6, Math.sin(a) * 0.4], [Math.cos(a) * 0.34, 2.2, Math.sin(a) * 0.34]], 0.022, STEEL, 5) }
  s.lathe([[0.46, 2.2], [0.3, 2.5], [0, 2.68]], [0, 0, 0], hex('#d8432f'), 20)
  g.glow(() => s.ball([0.3, 0.3, 0.3], [0, 1.9, 0], [1, 0.86, 0.45], 10, 16))
  for (const a of [0.7, 2.2, 3.9, 5.4]) {
    const x = Math.cos(a), z = Math.sin(a)
    s.tube([[x * 0.6, -0.2, z * 0.6], [x * 1.7, 0.75, z * 1.7], [x * 2, -1.1, z * 2], [x * 2.25, -2.7, z * 2.25]], t => 0.09 - 0.045 * t, STEEL, 7).ball([0.22, 0.09, 0.22], [x * 2.25, -2.72, z * 2.25], INK, 6, 10).ball(0.13, [x * 1.7, 0.75, z * 1.7], hex('#d8432f'), 7, 10)
  }
  eyes(s, 0.62, -0.63, 0.2, 0.1)
  return s.mesh
}
export function sanctuaryMesh(): MeshData {
  const g = new Glowing(), s = g.s, violet = hex('#4a2f78')
  // The ring, with a deck laid over it and the bar on the deck.
  s.within({ at: [0, -0.6, 0], pitch: 0.18, roll: 0.12 }, () => { s.torus(6.4, 0.28, [0, 0, 0], STEEL, 64, 8); g.glow(() => s.torus(6.4, 0.07, [0, 0.29, 0], hex('#4fe3d6'), 64, 5)) })
  s.lathe([[0.4, -1.5], [3, -0.35], [3.3, -0.1], [3.3, 0], [0, 0]], [0, 0, 0], p => p[1] > -0.02 ? times(hex('#6b4a3a') as Vec3, 0.8 + 0.3 * noise([p[0] * 6, 0, p[2] * 2], 2)) : violet, 36)
  s.box([4.2, 2.5, 0.2], [0, 1.25, 1.8], violet, { steps: 4 })
  for (const x of [-1.9, 1.9]) s.cylinder(0.09, 0.09, 2.6, [x, 1.3, -0.5], hex('#c98b4b'), 12)
  s.box([4.7, 0.2, 3], [0, 2.65, 0.6], hex('#2f1d52'), { round: 0.08 })
  s.box([3.2, 1, 0.55], [0, 0.5, 0.35], hex('#8c5833'), { round: 0.05, steps: 6 }).box([3.5, 0.08, 0.75], [0, 1.04, 0.32], hex('#d6a24a'), { round: 0.03 })
  for (const x of [-1.2, -0.4, 0.4, 1.2]) s.cylinder(0.06, 0.2, 0.65, [x, 0.33, -0.55], STEEL, 10).cylinder(0.2, 0.2, 0.09, [x, 0.7, -0.55], hex('#b0142c'), 14)
  const random = seeded(4)
  for (const y of [1.35, 1.85]) { s.box([3.4, 0.05, 0.25], [0, y, 1.6], hex('#c98b4b')); g.glow(() => { for (let i = 0; i < 15; i++) s.lathe([[0.05, 0], [0.05, 0.2], [0.02, 0.27], [0.02, 0.34]], [-1.55 + i * 0.22, y + 0.03, 1.58], times([hex('#4fe3d6'), hex('#ff5fa2'), GOLD, hex('#7fd35f'), hex('#9b6bff')][Math.floor(random() * 5)]! as Vec3, 0.85), 7) }) }
  // Vox, polishing something that is already clean.
  s.within({ at: [0.35, 0.1, 0.95] }, () => { person(s, { skin: hex('#7f8fd9'), top: hex('#7b3f6e'), legs: INK, hair: hex('#e9e3f2'), arms: [[-0.12, 1.12, -0.32], [0.14, 1.16, -0.32]] }); s.box([0.17, 0.05, 0.05], [0, 1.45, -0.09], GOLD, { round: 0.015 }) })
  // The sign: a planet, a star and an open door, in tubes of light.
  g.glow(() => {
    s.within({ at: [-1.1, 3.45, 0.2], pitch: Math.PI / 2 }, () => s.torus(0.5, 0.05, [0, 0, 0], hex('#ff5fa2'), 32, 6))
    s.within({ at: [-1.1, 3.45, 0.2], pitch: Math.PI / 2 - 1.15, roll: 0.35 }, () => s.torus(0.85, 0.035, [0, 0, 0], hex('#4fe3d6'), 36, 6))
    const star: Vec3[] = Array.from({ length: 11 }, (_, i) => { const a = i / 10 * 2 * Math.PI, r = i % 2 ? 0.24 : 0.58; return [0.35 + Math.sin(a) * r, 3.45 + Math.cos(a) * r, 0.2] })
    s.tube(star, 0.04, GOLD, 6)
    s.tube([[1.35, 2.85, 0.2], [1.35, 3.95, 0.2], [2, 3.95, 0.2], [2, 2.85, 0.2]], 0.04, hex('#9b6bff'), 6)
    s.box([4.72, 0.05, 0.05], [0, 2.56, -0.92], hex('#ff5fa2'))
  })
  return s.mesh
}
export function auditorMesh(): MeshData {
  const s = new Sculpt(lit), pearl: Paint = (p, n) => mix([0.12, 0.12, 0.17], [0.55, 0.5, 0.62], Math.max(0, n[1] * 0.5 + 0.35) * (0.7 + 0.5 * noise(times(p, 5), 2)))
  s.within({ scale: 1.5 }, () => {
    s.lathe([[0.62, -0.9], [0.5, -0.2], [0.3, 0.7], [0.34, 1.0], [0.16, 1.24], [0.1, 1.3]], [0, 0, 0.55], pearl, 24)
    s.ball([0.19, 0.27, 0.17], [0, 1.52, 0.5], [0.94, 0.92, 0.88], 12, 16)
    s.lathe([[0.34, 0], [0.27, 0.18], [0.23, 0.5], [0, 0.52]], [0, 1.64, 0.56], pearl, 20)
    for (const side of [-1, 1]) s.box([0.09, 0.016, 0.02], [side * 0.075, 1.55, 0.335], INK).tube([[side * 0.3, 0.92, 0.5], [side * 0.5, 0.55, 0.2], [side * 0.22, 0.42, -0.12]], 0.09, pearl, 9)
    s.box([0.07, 0.012, 0.02], [0, 1.4, 0.345], INK)
    s.box([1.5, 0.07, 0.6], [0, 0.32, -0.1], hex('#5b3a24'), { round: 0.015 }).box([1.4, 0.7, 0.05], [0, -0.05, -0.32], hex('#6d4730'))
    for (const x of [-0.7, 0.7]) s.box([0.06, 0.75, 0.5], [x, -0.05, -0.08], hex('#5b3a24'))
    for (let i = 0; i < 9; i++) s.within({ at: [-0.52, 0.375 + i * 0.022, -0.08], yaw: Math.sin(i * 5) * 0.2 }, () => s.box([0.26, 0.018, 0.34], [0, 0, 0], [0.96, 0.94, 0.88]))
    s.cylinder(0.05, 0.05, 0.06, [0.5, 0.39, -0.12], hex('#b0142c'), 12).cylinder(0.018, 0.03, 0.12, [0.5, 0.47, -0.12], hex('#c98b4b'), 8)
    // A barrier across a road that is not there.
    s.box([0.16, 1.4, 0.16], [1.35, -0.2, -0.5], [0.85, 0.85, 0.82], { round: 0.02 })
    for (let i = 0; i < 12; i++) s.box([0.25, 0.09, 0.07], [1.2 - (i + 0.5) * 0.25, 0.36, -0.55], i % 2 ? hex('#d8432f') : [0.96, 0.95, 0.92])
  })
  return s.mesh
}
export function tardigradeMesh(): MeshData {
  const s = new Sculpt(lit), hide: Paint = p => mix(hex('#5f7a45'), hex('#a9b56a'), noise(times(p, 1.6), 5) * 0.75 + 0.25 * noise(times(p, 6), 6))
  // On its back: feet up.
  for (let i = 0; i < 5; i++) { const x = -2.5 + i * 1.25, r = [1.05, 1.5, 1.62, 1.5, 1.15][i]!; s.ball([1, r * 0.92, r], [x, 0, 0], hide, 16, 24, { bump: d => 0.03 * noise(times(d, 6), i) }) }
  s.ball([0.95, 0.85, 0.9], [3.45, 0.05, 0], hide, 14, 20).cylinder(0.42, 0.36, 0.4, [4.35, 0.05, 0], hex('#8a8f55'), 14)
  s.within({ at: [4.42, 0.05, 0], roll: Math.PI / 2 }, () => s.torus(0.3, 0.09, [0, 0, 0], hex('#6e7443'), 18, 7))
  for (const side of [-1, 1]) {
    s.tube([[3.4, 0.35, side * 0.75], [3.6, 0.5, side * 1.7], [4.1, 0.2, side * 2.2], [4.7, -0.1, side * 2.15]], t => 0.24 * (1 - t) + 0.02, hex('#efe3c8'), 9)
    s.tube([[3.95, 0.42, side * 0.52], [4.05, 0.47, side * 0.4], [4.1, 0.42, side * 0.28]], 0.03, INK, 5)
    for (let i = 0; i < 4; i++) {
      const x = -2.3 + i * 1.45, flop = 0.2 * Math.sin(i * 2.3 + side)
      s.tube([[x, 0.9, side * 0.75], [x + flop, 1.75, side * 1.15], [x + flop * 2, 2.25, side * 1.05]], t => 0.46 - 0.16 * t, hide, 12).ball(0.31, [x + flop * 2, 2.28, side * 1.05], hide, 8, 12)
      for (const c of [-1, 0, 1]) s.lathe([[0.06, 0], [0, 0.34]], [x + flop * 2 + c * 0.14, 2.5, side * 1.05], hex('#efe3c8'), 6)
    }
  }
  const random = seeded(3)
  for (let i = 0; i < 46; i++) { const a = random() * 6.28, i5 = Math.floor(random() * 5), x = -2.5 + i5 * 1.25, r = [0.98, 1.42, 1.54, 1.42, 1.08][i5]!; if (Math.sin(a) > 0.5) continue; s.ball([0.34, 0.2, 0.34], [x + random() * 0.3, Math.sin(a) * r * 0.92, Math.cos(a) * r], times(hex('#4c8a4b') as Vec3, 0.7 + 0.5 * random()), 5, 8) }
  return s.mesh
}
/** Yours, in green, with the price still on. */
export function counterfeitMesh(): MeshData {
  const s = new Sculpt(lit)
  s.within({ yaw: Math.PI }, () => {
    s.within({ at: [0, 0, 0.06], yaw: Math.PI }, () => person(s, { skin: hex('#8fc58a'), top: hex('#7a5ab0'), legs: INK, hair: hex('#f0c43f'), seated: true }))
    s.box([0.2, 0.26, 0.01], [1.28, 0.3, 0.5], [0.98, 0.96, 0.9]); for (const y of [0.24, 0.3, 0.36]) s.box([0.13, 0.018, 0.012], [1.28, y, 0.507], INK)
  })
  const couch = couchMesh(true), out = s.mesh, base = out.positions.length / 3
  for (let i = 0; i < couch.positions.length / 3; i++) {
    out.positions.push(-couch.positions[i * 3]!, couch.positions[i * 3 + 1]!, -couch.positions[i * 3 + 2]!); out.normals.push(-couch.normals[i * 3]!, couch.normals[i * 3 + 1]!, -couch.normals[i * 3 + 2]!)
    const [r, g, b] = [couch.colors[i * 4]!, couch.colors[i * 4 + 1]!, couch.colors[i * 4 + 2]!], red = r > g * 2.5 && r > b * 2
    out.colors.push(red ? r * 0.12 : r, red ? r * 0.72 : g, red ? r * 0.4 : b, 1); out.uvs.push(0, 0)
  }
  for (const i of couch.indices) out.indices.push(base + i)
  return out
}
export function moxMesh(): MeshData {
  const g = new Glowing(), s = g.s
  s.within({ scale: 1.5 }, () => {
    s.ball([0.34, 0.36, 0.32], [0, 0.45, 0.2], STEEL, 14, 20).ball([0.24, 0.21, 0.22], [0, 0.96, 0.2], STEEL, 12, 18)
    s.lathe([[0.12, 0], [0.12, 0.05]], [0, 0.78, 0.2], INK, 14)
    g.glow(() => { s.ball([0.11, 0.11, 0.07], [0, 0.98, -0.0], [0.45, 0.95, 1], 8, 14); s.ball(0.035, [0, 1.35, 0.2], hex('#ff8f3c'), 6, 8) })
    s.tube([[0, 1.15, 0.2], [0, 1.33, 0.2]], 0.012, INK, 5)
    // A paper hat, worn seriously.
    s.within({ at: [0.1, 1.13, 0.2], roll: -0.25 }, () => s.lathe([[0.14, 0], [0, 0.34]], [0, 0, 0], p => Math.floor(p[1] / 0.07) % 2 ? hex('#ff5fa2') : hex('#ffd23f'), 16))
    for (const side of [-1, 1]) s.tube([[side * 0.3, 0.6, 0.15], [side * 0.45, 0.45, -0.1], [side * 0.2, 0.42, -0.32]], 0.04, STEEL, 7)
    s.within({ at: [0, 0.4, -0.42] }, () => { s.cylinder(0.24, 0.24, 0.02, [0, 0, 0], [0.92, 0.92, 0.95], 20); cake(g) })
    for (let i = 0; i < 3; i++) s.lathe([[0.02, 0], [0.17, 0.1], [0.2, 0.26], [0.1, 0.42], [0, 0.45]], [[-0.75, 1.1, 0.4], [0.8, 0.95, 0.5], [0.62, 1.55, 0.7]][i] as Vec3, [hex('#ff7a59'), hex('#4fe3d6'), hex('#9b6bff')][i]!, 14).tube([[[-0.75, 0.8, 0.62][i]!, [1.1, 0.95, 1.55][i]!, [0.4, 0.5, 0.7][i]!], [0.05, 0.4, 0.3]], 0.005, [0.9, 0.9, 0.9], 4)
  })
  return s.mesh
}
function cake(g: Glowing) {
  g.s.lathe([[0.18, 0.01], [0.18, 0.12], [0.17, 0.135], [0, 0.135]], [0, 0, 0], p => p[1] > 0.1 ? hex('#ffd9e6') : hex('#8a5230'), 20).cylinder(0.012, 0.012, 0.11, [0, 0.19, 0], hex('#4fe3d6'), 7)
  g.glow(() => g.s.ball([0.014, 0.03, 0.014], [0, 0.275, 0], [1, 0.85, 0.4], 6, 8))
}
export function koiMesh(second = false): MeshData {
  const s = new Sculpt(lit), gold = second ? hex('#f2b233') : hex('#e8892b')
  // Swimming along -z.
  const skin: Paint = p => { const n = noise([p[0] * 2.2, p[1] * 2.2, p[2] * 1.6], second ? 4 : 1); return n > 0.6 ? [0.97, 0.94, 0.88] : mix(gold, hex('#fff0c4'), Math.max(0, -p[1]) * 1.6) }
  s.ball([0.42, 0.5, 1.5], [0, 0, 0], skin, 16, 24, { bump: d => -0.32 * Math.max(0, d[2]) ** 1.5 })
  for (const [y, size] of [[0, 1]] as const) for (const side of [-1, 1]) s.sheet(Array.from({ length: 7 }, (_, i) => i / 6), [-1, 0, 1], (t, v) => [0.12 * Math.sin(t * 3) * side, y + v * (0.12 + 0.62 * t) * size, 1.05 + t * 1.15 - Math.abs(v) * 0.18 * t], mix(gold, [1, 1, 1], 0.35), { out: () => [side, 0, 0] })
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) s.sheet(Array.from({ length: 6 }, (_, i) => i / 5), [0, 1], (t, v) => [side * (0.32 + t * 0.62), -0.15 - t * 0.28 + 0.004 * face, -0.55 + v * (0.42 - 0.2 * t) + t * 0.35], mix(gold, [1, 1, 1], 0.45), { out: () => [0, face, 0] })
    s.ball(0.07, [side * 0.3, 0.14, -1.05], INK, 6, 8).tube([[side * 0.12, -0.12, -1.4], [side * 0.3, -0.25, -1.65], [side * 0.36, -0.42, -1.6]], 0.018, gold, 5)
  }
  for (const face of [-1, 1]) s.sheet(Array.from({ length: 8 }, (_, i) => i / 7), [0, 1], (t, v) => [0.004 * face, 0.42 + v * 0.3 * Math.sin(Math.PI * Math.min(1, t + 0.15)), -0.6 + t * 1.2], mix(gold, [1, 1, 1], 0.3), { out: () => [face, 0, 0] })
  return s.mesh
}
/** What settles on the side table, the armrest or the air behind the koi. Couch-local. */
export function cakeMesh(): MeshData { const g = new Glowing(); g.s.within({ at: [-1.66, 0.51, -0.18], scale: 0.62 }, () => { g.s.cylinder(0.24, 0.24, 0.015, [0, 0, 0], [0.92, 0.92, 0.95], 20); cake(g) }); return g.s.mesh }
export function cocoaMesh(): MeshData {
  const s = new Sculpt(lit)
  s.within({ at: [-1.52, 0.502, -0.16] }, () => { s.lathe([[0.04, 0], [0.052, 0.1], [0.046, 0.1], [0.044, 0.085], [0, 0.085]], [0, 0, 0], p => p[1] > 0.082 && Math.hypot(p[0], p[2]) < 0.045 ? hex('#6b3d22') : hex('#7a4fb0'), 18).torus(0.028, 0.007, [0.06, 0.05, 0], hex('#7a4fb0'), 14, 6); for (const [x, z] of [[0.012, 0.01], [-0.015, 0.008], [0, -0.018]] as const) s.ball([0.012, 0.009, 0.012], [x, 0.09, z], [1, 0.98, 0.95], 5, 7) })
  return s.mesh
}
export function hoopsMesh(): MeshData {
  const s = new Sculpt(lit)
  for (const h of HOOPS) s.within({ at: h.at, yaw: h.yaw }, () => s.within({ pitch: Math.PI / 2 }, () => s.torus(HOOP, 0.2, [0, 0, 0], p => Math.floor((Math.atan2(p[0], p[2]) / Math.PI + 1) * 8) % 2 ? hex('#ffcf66') : [0.96, 0.95, 0.92], 40, 8)))
  return s.mesh
}
/** The next hoop, lit. Its origin is its middle. */
export function hoopGlowMesh(): MeshData { const s = new Sculpt(); s.within({ pitch: Math.PI / 2 }, () => s.torus(HOOP, 0.3, [0, 0, 0], [0.45, 1, 0.85], 40, 8)); return s.mesh }

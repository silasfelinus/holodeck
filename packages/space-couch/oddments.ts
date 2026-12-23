// The shapes behind extras.ts (owner direction 2026-12-22): lost furniture,
// what is between the cushions, the comet, and Channel Zero. Furniture stands
// on its own floor facing -z, in the same light as the couch. Pure.
import { GOLD, Glowing, INK, STEEL, eyes } from './figures.ts'
import { TAIL } from './extras.ts'
import { Sculpt, clamp, fbm, hex, mix, noise, seeded, times } from './sculpt.ts'
import type { MeshData, Paint, Rgb, Vec3 } from './sculpt.ts'

const WHITE: Rgb = [0.95, 0.95, 0.93], shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k], steps = (n: number, a = 0, b = 1) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))
const wood = (a: string, b: string): Paint => p => mix(hex(a), hex(b), noise([p[0] * 14, p[1] * 1.6, p[2] * 14], 2))
type Make = (s: Sculpt, g: Glowing) => void

const HOUSE: Readonly<Record<string, Make>> = {
  armchair(s) {
    const cloth: Paint = (p, n) => mix(hex('#8a5a14'), hex('#e8b04a'), clamp(0.35 + 0.45 * n[1] + 0.2 * noise(times(p, 9), 3)))
    s.box([0.86, 0.26, 0.8], [0, 0.27, 0], cloth, { round: 0.08 }).box([0.6, 0.18, 0.66], [0, 0.46, -0.06], cloth, { round: 0.07, puff: 0.025 })
    s.within({ at: [0, 0.72, 0.33], pitch: -0.16 }, () => { s.box([0.7, 0.86, 0.2], [0, 0.02, 0], cloth, { round: 0.09, puff: 0.02 }); for (const x of [-1, 1]) s.ball([0.12, 0.25, 0.16], [x * 0.36, 0.2, -0.1], cloth, 9, 12); for (let i = 0; i < 6; i++) s.ball(0.018, [(i % 3 - 1) * 0.19, i < 3 ? 0.22 : 0.02, -0.125], hex('#7a4a14'), 5, 7) })
    for (const x of [-1, 1]) { s.box([0.17, 0.42, 0.78], [x * 0.41, 0.44, -0.02], cloth, { round: 0.08 }); for (const z of [-0.3, 0.32]) s.cylinder(0.018, 0.03, 0.15, [x * 0.34, 0.075, z], hex('#5a3418'), 9) }
  },
  lamp(s, g) {
    s.cylinder(0.17, 0.15, 0.035, [0, 0.018, 0], GOLD, 24).tube([[0, 0.03, 0], [0, 1.38, 0]], 0.014, GOLD, 8).ball(0.03, [0, 0.75, 0], GOLD, 7, 10)
    g.glow(() => { s.sheet(steps(5), steps(29), (u, v) => { const a = v * 6.2832, r = (0.13 + 0.12 * u) * (1 + 0.03 * Math.cos(a * 14)); return [Math.cos(a) * r, 1.72 - u * 0.3, Math.sin(a) * r] }, p => mix([1, 0.92, 0.72], hex('#ff9a5a'), clamp((1.72 - p[1]) * 2.2)), { out: p => [p[0], 0, p[2]] }); s.disc(0.24, [0, 1.43, 0], [1, 0.95, 0.8], { segments: 24, up: [0, -1, 0] }).ball(0.028, [0, 1.75, 0], [1, 0.95, 0.8], 5, 8) })
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832; s.tube([[Math.cos(a) * 0.25, 1.42, Math.sin(a) * 0.25], [Math.cos(a) * 0.252, 1.36, Math.sin(a) * 0.252]], 0.005, hex('#c4602a'), 4) }
  },
  fridge(s, g) {
    const mint: Paint = (_p, n) => mix(hex('#5fae9a'), hex('#c9f2e2'), clamp(0.45 + 0.35 * n[1] - 0.3 * n[2]))
    s.box([0.72, 1.62, 0.64], [0, 0.89, 0.02], mint, { round: 0.12, steps: 4 }).box([0.68, 1.08, 0.06], [0, 0.7, -0.32], mint, { round: 0.05, steps: 3 }).box([0.68, 0.4, 0.06], [0, 1.47, -0.32], mint, { round: 0.05 })
    for (const [y, long] of [[1, 0.34], [1.42, 0.2]] as const) s.tube([[-0.26, y - long / 2, -0.35], [-0.26, y - long / 2, -0.4], [-0.26, y + long / 2, -0.4], [-0.26, y + long / 2, -0.35]], 0.014, STEEL, 7)
    s.box([0.2, 0.035, 0.01], [0.16, 1.55, -0.357], GOLD, { round: 0.004 }); for (const [x, y, c] of [[0.1, 1.1, '#c4203c'], [0.2, 0.95, '#ffcf40'], [0.02, 0.9, '#2f5fae']] as const) s.ball([0.03, 0.03, 0.012], [x, y, -0.355], hex(c), 5, 8)
    s.box([0.16, 0.2, 0.004], [0.13, 1.01, -0.351], WHITE).box([0.1, 0.012, 0.005], [0.13, 1.03, -0.354], hex('#4a5a8a')); g.glow(() => s.box([0.66, 0.012, 0.01], [0, 1.255, -0.345], [0.8, 1, 1])); for (const x of [-0.27, 0.27]) s.cylinder(0.03, 0.025, 0.09, [x, 0.045, -0.2], INK, 9)
  },
  piano(s) {
    const oak = wood('#3a1d10', '#7a4426')
    s.box([1.42, 1.08, 0.34], [0, 0.62, 0.16], oak, { round: 0.02 }).box([1.5, 0.05, 0.42], [0, 1.18, 0.14], oak, { round: 0.015 }).box([1.42, 0.1, 0.34], [0, 0.66, -0.16], oak, { round: 0.02 })
    for (const x of [-1, 1]) s.box([0.09, 0.62, 0.1], [x * 0.64, 0.32, -0.26], oak, { round: 0.02 }).box([0.08, 0.17, 0.34], [x * 0.69, 0.76, -0.16], oak, { round: 0.02 }).tube([[x * 0.45, 0.98, -0.02], [x * 0.45, 0.94, -0.1], [x * 0.45, 1, -0.1]], 0.012, GOLD, 6).cylinder(0.014, 0.014, 0.09, [x * 0.45, 1.04, -0.1], WHITE, 8)
    for (let i = 0; i < 36; i++) s.box([0.0325, 0.018, 0.17], [-0.6125 + i * 0.035, 0.725, -0.24], WHITE); for (let i = 0; i < 35; i++) if (![2, 6].includes(i % 7)) s.box([0.018, 0.024, 0.1], [-0.595 + i * 0.035, 0.74, -0.2], INK)
    s.box([0.62, 0.3, 0.015], [0, 0.97, -0.045], hex('#5a2f18'), { round: 0.005 }).box([0.21, 0.26, 0.006], [-0.11, 0.99, -0.058], WHITE).box([0.21, 0.26, 0.006], [0.11, 0.99, -0.058], WHITE); for (let i = 0; i < 6; i++) for (const x of [-0.11, 0.11]) s.box([0.17, 0.004, 0.004], [x, 0.9 + i * 0.035, -0.063], INK)
    for (const x of [-0.08, 0.08]) s.box([0.05, 0.02, 0.12], [x, 0.1, -0.06], GOLD, { round: 0.008 })
  },
  clock(s, g) {
    const oak = wood('#4a2612', '#8f5a30')
    s.box([0.46, 0.34, 0.3], [0, 0.17, 0], oak, { round: 0.015 }).box([0.32, 1, 0.22], [0, 0.84, 0], oak, { round: 0.012 }).box([0.46, 0.5, 0.28], [0, 1.58, 0], oak, { round: 0.015 })
    s.sheet(steps(17), [-1, 1], (u, z) => { const a = Math.PI * u; return [Math.cos(a) * 0.23, 1.82 + Math.sin(a) * 0.13, z * 0.14] }, oak, { out: p => [p[0], p[1] - 1.8, 0] }); s.within({ at: [0, 1.82, -0.14], pitch: -Math.PI / 2 }, () => s.disc(0.225, [0, 0, 0], oak, { segments: 24 })); s.ball(0.035, [0, 1.99, 0], GOLD, 7, 10)
    g.glow(() => s.within({ at: [0, 1.6, -0.145], pitch: -Math.PI / 2 }, () => s.disc(0.18, [0, 0, 0], [1, 0.95, 0.8], { segments: 28 }))); s.within({ at: [0, 1.6, -0.146], pitch: -Math.PI / 2 }, () => s.torus(0.185, 0.013, [0, 0, 0], GOLD, 28, 6))
    // Thirteen hours, which is part of the trouble.
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.2832; s.box([0.012, 0.028, 0.006], [Math.sin(a) * 0.145, 1.6 + Math.cos(a) * 0.145, -0.15], INK) } s.tube([[0, 1.6, -0.155], [0.055, 1.68, -0.155]], 0.007, INK, 5).tube([[0, 1.6, -0.157], [-0.11, 1.63, -0.157]], 0.005, INK, 5)
    s.box([0.2, 0.7, 0.01], [0, 0.84, -0.112], shade(hex('#8f5a30'), 0.3)); s.tube([[0, 1.15, -0.12], [0.03, 0.72, -0.12]], 0.006, GOLD, 5).ball([0.05, 0.05, 0.014], [0.032, 0.68, -0.12], GOLD, 8, 12)
  },
}
export function furnitureMesh(id: string): MeshData { const g = new Glowing(); HOUSE[id]!(g.s, g); return g.s.mesh }

const SMALL: Readonly<Record<string, Make>> = {
  coin(s) { for (const [x, y, r] of [[0, 0, 0.05], [0.055, -0.02, 0.042], [-0.045, 0.03, 0.038]] as const) s.within({ at: [x, y, x * 0.4], pitch: Math.PI / 2 - 0.3 }, () => s.cylinder(r, r, 0.009, [0, 0, 0], GOLD, 20).torus(r * 0.8, 0.003, [0, 0.005, 0], shade(GOLD, 0.7), 18, 4)) },
  crab(s) { s.ball([0.045, 0.028, 0.035], [0, 0.03, 0], hex('#e0522f'), 8, 12).lathe([[0.022, 0], [0.03, 0.045], [0.022, 0.05], [0, 0.052]], [0, 0.04, 0.01], STEEL, 12); eyes(s, 0.062, -0.035, 0.014, 0.009); for (const x of [-1, 1]) { for (const z of [-0.012, 0.008, 0.028]) s.tube([[x * 0.03, 0.02, z], [x * 0.065, 0.028, z], [x * 0.075, 0, z]], 0.004, hex('#c4402a'), 4); s.tube([[x * 0.035, 0.03, -0.02], [x * 0.06, 0.04, -0.05]], 0.007, hex('#e0522f'), 5).ball([0.018, 0.014, 0.022], [x * 0.062, 0.043, -0.062], hex('#ff6a3f'), 6, 8) } },
  sock(s) { s.tube([[0, 0.09, 0.02], [0, 0, 0.02], [0, -0.04, -0.01], [0, -0.05, -0.08]], t => 0.028 - 0.004 * t, p => Math.floor((p[1] - p[2] + 1) * 45) % 2 ? hex('#ff8fc0') : hex('#3a5fae'), 10).torus(0.028, 0.007, [0, 0.09, 0.02], WHITE, 14, 5).ball(0.026, [0, -0.05, -0.085], hex('#3a5fae'), 7, 10) },
  remote(s, g) { s.box([0.05, 0.03, 0.16], [0, 0, 0], INK, { round: 0.012 }); g.glow(() => s.cylinder(0.013, 0.011, 0.012, [0, 0.018, -0.02], [1, 0.25, 0.2], 12)) },
  fish(s) { s.ball([0.024, 0.036, 0.065], [0, 0, 0], (p, n) => mix(hex('#ff8a2a'), hex('#ffe08a'), clamp(0.3 - n[1] * 0.6)), 9, 14); s.sheet(steps(7), [-1, 0, 1], (u, v) => [0.006 * Math.sin(u * 9), v * (0.012 + 0.04 * u), 0.06 + 0.05 * u], hex('#ff6a2a'), { out: () => [1, 0, 0] }).sheet(steps(7), [-1, 0, 1], (u, v) => [0.006 * Math.sin(u * 9) - 0.001, v * (0.012 + 0.04 * u), 0.06 + 0.05 * u], hex('#ff6a2a'), { out: () => [-1, 0, 0] }); for (const x of [-1, 1]) s.ball(0.009, [x * 0.02, 0.01, -0.038], WHITE, 5, 7).ball(0.005, [x * 0.026, 0.01, -0.042], INK, 4, 6) },
  marble(s) { s.ball(0.045, [0, 0, 0], p => { const n = fbm(times(p, 40), 3, 4); return n > 0.55 ? WHITE : n > 0.45 ? hex('#4f9a4a') : hex('#1f5fa8') }, 18, 26) },
  key(s) { s.torus(0.03, 0.008, [0, 0, 0.06], GOLD, 18, 6).tube([[0, 0, 0.03], [0, 0, -0.07]], 0.007, GOLD, 7).box([0.026, 0.007, 0.012], [0.015, 0, -0.06], GOLD).box([0.02, 0.007, 0.01], [0.012, 0, -0.04], GOLD).box([0.05, 0.003, 0.03], [-0.045, -0.005, 0.085], WHITE) },
  dragon(s) { const green: Paint = (_p, n) => mix(hex('#1f6a4a'), hex('#8fe0a0'), clamp(0.4 + 0.5 * n[1])); s.tube(steps(17).map((t): Vec3 => { const a = t * 5.6; return [Math.cos(a) * (0.055 - 0.015 * t), 0.022 + 0.004 * Math.sin(t * 20), Math.sin(a) * (0.055 - 0.015 * t)] }), t => 0.008 + 0.018 * Math.sin(Math.PI * Math.min(1, t * 1.1)), green, 8).ball([0.02, 0.016, 0.028], [0.06, 0.032, -0.022], green, 7, 10); for (const x of [-1, 1]) s.tube([[0.06 + x * 0.009, 0.044, -0.01], [0.06 + x * 0.013, 0.058, 0.004]], 0.003, GOLD, 4); for (let i = 0; i < 9; i++) s.cylinder(0.014, 0.014, 0.004, [Math.cos(i * 2.4) * 0.03 * (i % 3), 0.003 + 0.002 * (i % 3), Math.sin(i * 2.4) * 0.03 * (i % 3)], hex('#c98b5a'), 10); s.box([0.012, 0.03, 0.05], [-0.02, 0.05, 0.03], hex('#3f9a6a'), { round: 0.004 }) },
  spoon(s) { s.ball([0.022, 0.006, 0.032], [0, 0, -0.06], STEEL, 7, 14).tube([[0, 0.002, -0.03], [0, 0.008, 0.02], [0, 0, 0.09]], 0.005, STEEL, 6).ball([0.01, 0.004, 0.014], [0, 0, 0.092], hex('#ff5fa2'), 5, 8) },
  letter(s) { s.box([0.14, 0.09, 0.004], [0, 0, 0], [0.97, 0.94, 0.86]).tube([[-0.068, 0.043, -0.003], [0, -0.002, -0.003], [0.068, 0.043, -0.003]], 0.0016, hex('#b8a988'), 4).ball([0.013, 0.013, 0.005], [0, 0, -0.004], hex('#b0142c'), 6, 10) },
  hand(s) { const skin = hex('#8a5a3c'); s.ball([0.036, 0.042, 0.018], [0, 0.03, 0], skin, 8, 12).tube([[0, 0.01, 0], [0, -0.05, 0]], 0.022, skin, 9).torus(0.025, 0.009, [0, -0.04, 0], WHITE, 16, 6); for (let i = 0; i < 4; i++) s.tube([[-0.026 + i * 0.017, 0.055, 0], [-0.032 + i * 0.021, 0.1 + 0.01 * Math.sin(i * 1.3), -0.004]], 0.008, skin, 6).ball(0.008, [-0.032 + i * 0.021, 0.1 + 0.01 * Math.sin(i * 1.3), -0.004], skin, 5, 6); s.tube([[0.03, 0.02, 0], [0.055, 0.05, -0.008]], 0.009, skin, 6).ball(0.009, [0.055, 0.05, -0.008], skin, 5, 6) },
  crumb(s, g) { s.ball([0.05, 0.03, 0.04], [0, 0, 0], p => mix(hex('#a5692f'), hex('#e8b46a'), noise(times(p, 60), 2)), 12, 18, { bump: d => 0.25 * noise(times(d, 4), 5) }); for (let i = 0; i < 7; i++) s.box([0.006, 0.008 + 0.003 * (i % 3), 0.006], [(i % 4 - 1.5) * 0.013, 0.036, (i % 3 - 1) * 0.013], [WHITE, hex('#c4602a'), hex('#8f7fd9')][i % 3]!); g.glow(() => { for (let i = 0; i < 5; i++) s.ball(0.0016, [(i % 3 - 1) * 0.015, 0.037, -0.017 + (i % 2) * 0.012], [1, 0.9, 0.6], 3, 4) }) },
}
export function crumbMesh(id: string): MeshData { const g = new Glowing(); SMALL[id]!(g.s, g); return g.s.mesh }

/** The comet's head, about two metres across, flying toward +z. */
export function cometMesh(): MeshData { const g = new Glowing(); g.glow(() => g.s.ball([2, 1.8, 2.3], [0, 0, 0], (p, n) => mix(hex('#3f8fc0'), [0.92, 1, 1], clamp(0.35 + 0.5 * n[2] + 0.5 * (fbm(times(p, 1.4), 3) - 0.4))), 18, 26, { bump: d => 0.22 * fbm(times(d, 2.6), 3, 7) - 0.08 })); return g.s.mesh }
/** Its tail: soft light, in the open along -z, with somewhere to sit in the middle. */
export function tailMesh(): MeshData {
  const s = new Sculpt(), random = seeded(66)
  for (let i = 0; i < 170; i++) { const t = random(), back = 2 + t * (TAIL.long + 4), a = random() * 6.2832, r = (TAIL.narrow + (TAIL.wide - TAIL.narrow) * t) * (0.55 + 0.6 * random()), k = 1 - t; s.card([Math.cos(a) * r, Math.sin(a) * r, -back], unitish(random), 2.4 + 6 * t, mix([0.35, 0.55, 1], [0.7, 1, 1], random() * 0.6 + k * 0.4), 0.05 + 0.17 * k * k, 0.7) }
  for (let i = 0; i < 120; i++) { const t = random(), a = random() * 6.2832, r = (TAIL.narrow + (TAIL.wide - TAIL.narrow) * t) * (0.35 + 0.65 * random()); s.card([Math.cos(a) * r, Math.sin(a) * r, -3 - t * TAIL.long], [Math.cos(a), Math.sin(a), 0.2], 0.12 + 0.2 * random(), WHITE, 0.95) }
  return s.mesh
}
const unitish = (random: () => number): Vec3 => [random() - 0.5, random() - 0.5, (random() - 0.5) * 0.6]
/** A planet made of what was on: a world of old sets, all of them going, under a forest of aerials. */
export function zeroMesh(): MeshData {
  const g = new Glowing(), s = g.s, random = seeded(4)
  s.ball(5.6, [0, 0, 0], p => mix(hex('#1f2430'), hex('#4a5266'), noise(times(p, 1.3), 3)), 20, 30)
  const tones = [hex('#8a5a34'), hex('#c4602a'), hex('#e9dcc0'), hex('#3a6f7a'), hex('#7a2f48'), hex('#5a6a3a')], shows = [hex('#7fe0ff'), hex('#ffd98a'), hex('#ff9ac0'), hex('#b0ff9a'), WHITE]
  for (let i = 0; i < 190; i++) {
    const y = 1 - 2 * (i + 0.5) / 190, a = i * 2.39996, r = Math.sqrt(1 - y * y), d: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r], size = 0.55 + 0.45 * random()
    s.within({ at: times(d, 5.75), yaw: Math.atan2(-d[0], -d[2]) }, () => s.within({ at: [0, 0, 0], pitch: Math.asin(clamp(y, -1, 1)) }, () => s.within({ at: [0, 0, 0], roll: (random() - 0.5) * 0.5, scale: size }, () => {
      s.box([1.3, 1.02, 0.9], [0, 0, 0], tones[i % tones.length]!, { round: 0.019 })
      const show = shows[(i * 7) % shows.length]!; g.glow(() => s.box([0.86, 0.72, 0.05], [-0.13, 0.02, -0.45], p => mix(shade(show, 0.45), show, noise([p[0] * 7, p[1] * 7, i], 5)), { steps: 3 }))
      s.cylinder(0.05, 0.05, 0.04, [0.48, 0.2, -0.45], GOLD, 7)
    })))
    if (i % 5 === 0) { const base = times(d, 6), tall = 1.6 + 1.6 * random(), top = times(d, 6 + tall), side: Vec3 = [d[2], 0, -d[0]]; s.tube([base, top], 0.03, STEEL, 4); for (let k = 0; k < 3; k++) { const m = times(d, 6 + tall * (0.65 + k * 0.17)), w = 0.6 - k * 0.14; s.tube([[m[0] - side[0] * w, m[1], m[2] - side[2] * w], [m[0] + side[0] * w, m[1], m[2] + side[2] * w]], 0.02, STEEL, 4) } g.glow(() => s.ball(0.07, top, [1, 0.3, 0.25], 4, 6)) }
  }
  return s.mesh
}
/** One old set, adrift, on. Seen from its front at -z. */
export function strayMesh(): MeshData {
  const g = new Glowing(), s = g.s
  s.box([1.5, 1.15, 1], [0, 0, 0], wood('#5a3218', '#a5693a'), { round: 0.1, steps: 3 }).box([1.02, 0.86, 0.06], [-0.16, 0.02, -0.49], INK, { round: 0.03 }); g.glow(() => s.box([0.92, 0.76, 0.04], [-0.16, 0.02, -0.51], p => { const n = noise([p[0] * 26, p[1] * 26, 3], 6); return [0.35 + 0.6 * n, 0.42 + 0.6 * n, 0.5 + 0.6 * n] }, { steps: 14 }))
  for (const y of [0.25, 0]) s.within({ at: [0.56, y, -0.52], pitch: Math.PI / 2 }, () => s.cylinder(0.08, 0.07, 0.06, [0, 0, 0], GOLD, 14)); for (let i = 0; i < 5; i++) s.box([0.2, 0.018, 0.02], [0.56, -0.2 - i * 0.05, -0.505], INK)
  for (const x of [-1, 1]) { s.tube([[x * 0.05, 0.56, 0], [x * 0.55, 1.35, 0]], 0.014, STEEL, 6).ball(0.035, [x * 0.55, 1.36, 0], STEEL, 6, 8); for (const z of [-0.32, 0.32]) s.tube([[x * 0.5, -0.55, z], [x * 0.62, -0.95, z * 1.2]], t => 0.04 - 0.02 * t, hex('#5a3218'), 7) }
  return s.mesh
}
export const HOUSE_IDS = Object.keys(HOUSE), CRUMB_IDS = Object.keys(SMALL)

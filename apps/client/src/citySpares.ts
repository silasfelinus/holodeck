// Four spare arms, drawn (packages/superfamous/arms.ts has what they do): green, long,
// with an elbow over each shoulder and nails that glow, and the gold things that people nail to
// walls for Social Climber.
import type { AbstractMesh } from '@babylonjs/core'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { ARMS, Spares } from '../../../packages/superfamous/arms.ts'
import type { Prize } from '../../../packages/superfamous/arms.ts'
import { bend } from '../../../packages/superfamous/giant.ts'
import { pointing, stretchLimb } from './cityGiant'

/** Made ten times too large and drawn that much smaller, for the sake of its corners. */
const MADE = 10
const p = (shape: Part['shape'], [x, y, z]: Vec3, [w, h, d]: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at: [x * MADE, y * MADE, z * MADE], size: [w * MADE, h * MADE, d * MADE], color, look, seed: 9, ...more })
const SKIN = '#6fc23a', DARK = '#3f7a2a', NAIL = '#ff3f9a', RAG = '#5a2f9a', GOLD = '#ffc83a'
/** Palm down on y = 0, fingers along z. */
const paw = (): Part[] => [
  p('ball', [0, 0.01, 0], [0.3, 0.15, 0.32], SKIN, 'flesh'), p('ball', [0, 0.02, -0.15], [0.19, 0.17, 0.2], SKIN, 'flesh'), p('ball', [0.05, 0.11, -0.02], [0.07, 0.05, 0.07], DARK), p('ball', [-0.07, 0.1, 0.05], [0.05, 0.04, 0.05], DARK),
  ...[-1.5, -0.5, 0.5, 1.5].flatMap(k => { const x = k * 0.085, far = 0.15 + (Math.abs(k) < 1 ? 0.035 : 0); return [p('ball', [x, 0.05, far - 0.02], [0.085, 0.1, 0.11], SKIN, 'flesh'), p('box', [x * 1.18, 0.02, far + 0.075], [0.062, 0.065, 0.16], SKIN, 'flesh', { yaw: k * 0.12, tip: 0.18 }), p('cone', [x * 1.32, 0.012, far + 0.15], [0.05, 0.12, 0.05], NAIL, 'glow', { tip: Math.PI / 2 + 0.15, top: 0.1 })] }),
  p('ball', [0.17, 0.02, 0.01], [0.1, 0.09, 0.15], SKIN, 'flesh', { yaw: 0.8 }), p('cone', [0.2, 0.02, 0.07], [0.05, 0.12, 0.05], NAIL, 'glow', { tip: Math.PI / 2, yaw: 0.7, top: 0.1 }),
]
/** Ten times as long too: the outline is in shares of it. */
const limb = (wide: number, color: string, outline: readonly (readonly [number, number])[], more: Part[] = []): Part[] => [{ shape: 'turned', at: [0, 0, 0], size: [wide * MADE, 1, wide * MADE], color, look: 'flesh', seed: 9, outline, lumps: 0.06 }, ...more]
const band = (at: number, wide: number, color: string, look: Part['look'] = 'plain'): Part => ({ shape: 'tube', at: [0, at, 0], size: [wide * MADE, 0.035, wide * MADE], color, look, seed: 9 })
/** Whatever says that somebody has arrived. */
const prize = (): Part[] => [
  p('box', [0, 0, 0], [0.44, 0.14, 0.44], '#3a2440', 'plate'), p('turned', [0, 0.14, 0], [0.62, 0.72, 0.62], GOLD, 'plate', { outline: [[0.42, 0], [0.22, 0.12], [0.2, 0.34], [0.8, 0.56], [1, 0.84], [0.96, 1]] }), p('ring', [0, 0.84, 0], [0.62, 0.05, 0], '#fff0b0', 'glow'),
  ...[-1, 1].map(s => p('ring', [s * 0.33, 0.64, 0], [0.3, 0.055, 0], GOLD, 'plate', { tip: Math.PI / 2 })), p('cone', [0, 0.9, 0], [0.3, 0.34, 0.3], NAIL, 'glow', { top: 0 }), p('ball', [0, 1.18, 0], [0.13, 0.13, 0.13], '#ffffff', 'glow'),
]
export type Grabs = Partial<Record<'left' | 'right', Vec3>>
export class CitySpares {
  private readonly upper: AbstractMesh[]
  private readonly fore: AbstractMesh[]
  private readonly paws: AbstractMesh[]
  private readonly gold: AbstractMesh
  private readonly beam: AbstractMesh
  private shown = false
  constructor(thing: (name: string, parts: readonly Part[], count: number) => AbstractMesh[]) {
    this.upper = thing('spare-upper', limb(0.34, SKIN, [[0.55, 0], [0.7, 0.06], [1, 0.3], [0.8, 0.62], [0.62, 0.9], [0.66, 1]], [band(0.02, 0.33, RAG), band(0.05, 0.36, RAG), band(0.62, 0.3, DARK)]), 4); this.fore = thing('spare-fore', limb(0.28, SKIN, [[0.78, 0], [0.86, 0.05], [1, 0.26], [0.7, 0.66], [0.5, 0.92], [0.55, 1]], [band(0.4, 0.27, DARK), band(0.9, 0.2, NAIL, 'glow'), band(0.86, 0.21, '#2a1a3a')]), 4); this.paws = thing('spare-paw', paw(), 4)
    this.gold = thing('prize', prize(), 1)[0]!
    this.beam = thing('prize-beam', [{ shape: 'tube', at: [0, 0, 0], size: [0.3, 1, 0.3], color: '#ffd23f', look: 'glow', seed: 9 }], 1)[0]!
    for (const mesh of [...this.upper, ...this.fore, ...this.paws, this.gold, this.beam]) mesh.setEnabled(false)
  }
  hide() { if (!this.shown) return; this.shown = false; for (const mesh of [...this.upper, ...this.fore, ...this.paws]) mesh.setEnabled(false) }
  /** `grabs`: what the upper two have hold of, instead of the wall. */
  show(spares: Spares, eyes: Vec3, yaw: number, grabs: Grabs) {
    this.shown = true
    const s = Math.sin(yaw), c = Math.cos(yaw)
    // Elbows go out to the sides: whoever wears them has to see where they are going.
    spares.hands.forEach((hand, i) => {
      const side = i % 2 ? 1 : -1, grab = i < 2 ? grabs[i ? 'right' : 'left'] : undefined, to = grab ?? hand.at, root = Spares.shoulder(i, eyes, yaw), long = Math.max(ARMS.reach * 0.54, Math.hypot(to[0] - root[0], to[1] - root[1], to[2] - root[2]) * 0.52)
      const elbow = bend(root, to, long, long, [c * side * 1.4 - s * (i < 2 ? 0.1 : 0.6), i < 2 ? 0.75 : 0.4, -s * side * 1.4 - c * (i < 2 ? 0.1 : 0.6)])
      stretchLimb(this.upper[i]!, root, elbow, 1 / MADE); stretchLimb(this.fore[i]!, elbow, to, 1 / MADE)
      const paw = this.paws[i]!, d: Vec3 = [to[0] - elbow[0], to[1] - elbow[1], to[2] - elbow[2]], face = grab ? [-d[0], -d[1], -d[2]] as Vec3 : hand.holds ? hand.face : [0, 1, 0] as Vec3, long2 = Math.hypot(...face) || 1, n = face.map(v => v / long2) as Vec3, into = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
      // Flat on what it holds, with the fingers going on the way the arm came.
      const along = d.map((v, k) => v - n[k]! * into + (k === 1 ? 0.02 : 0)) as Vec3
      if (!paw.isEnabled(false)) paw.setEnabled(true)
      paw.position.set(to[0], to[1], to[2]); paw.scaling.setAll(2.1 / MADE); paw.rotationQuaternion = pointing(along, n)
    })
  }
  prize(one: Prize | null, now: number) {
    for (const mesh of [this.gold, this.beam]) if (mesh.isEnabled(false) !== !!one) mesh.setEnabled(!!one)
    if (!one) return
    const left = one.fuse / one.long, shake = one.fuse < 1.6 ? Math.sin(now * 45) * 0.05 : 0
    this.gold.position.set(one.at[0] + shake, one.at[1] - 1, one.at[2]); this.gold.rotation.y = now * 1.6; this.gold.scaling.setAll(1.8 / MADE)
    this.beam.position.set(one.at[0], one.at[1] + 1.2, one.at[2]); this.beam.scaling.set(1, 26 * left, 1)
  }
}

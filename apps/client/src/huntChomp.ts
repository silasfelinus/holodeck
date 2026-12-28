// CHOMP, the Completely Harmless Object Migration Portal: an office shredder that
// has been in the job too long. It looks at whoever is nearest, at what they hold
// and, when nobody finds anything for a while, at what they are looking for. Its
// mouth stands where the rules say, and everything else hangs off that.
import { Mesh, Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import type { Stand } from '../../../packages/finders-keepers/place.ts'

const box = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const INK = '#1c1026', TEAL = '#2f9f98', DEEP = '#1f6f78', CREAM = '#fff1cf', RED = '#d8402f', GUM = '#c2405e', BRASS = '#dba63a', HAY = '#f0bd45'

/** Its mouth is the origin, and it looks along z. The jaw below hangs from the hinge at the back. */
const HINGE: Vec3 = [0, -0.1, -0.24]
const teeth = (y: number, z: number, up: number, count: number, wide: number): Shape[] => Array.from({ length: count }, (_, i) => tube([(i - (count - 1) / 2) * wide / count, y, z], up > 0 ? [0.052, 0.075, 0.006] : [0.006, 0.075, 0.052], '#fff8e6', { sides: 5, turn: [0, i * 20, (i - (count - 1) / 2) * 1.5] }))
const HEAD: Shape[] = [
  // The hood over the mouth, its lip, and what is behind the rollers.
  box([0, 0.24, -0.1], [0.62, 0.2, 0.42], TEAL), ball([0, 0.33, -0.1], [0.62, 0.22, 0.42], TEAL, { sides: 12 }), box([0, 0.135, 0.11], [0.66, 0.06, 0.06], RED), box([0, 0.0, -0.27], [0.6, 0.34, 0.08], '#4a1830'), box([0, -0.3, -0.22], [0.46, 0.4, 0.12], DEEP), ...[-1, 1].map(k => box([k * 0.305, 0.0, -0.12], [0.05, 0.3, 0.34], DEEP)),
  ...teeth(0.085, 0.1, -1, 8, 0.56), tube([0, 0.255, 0.112], [0.22, 0.012, 0.22], CREAM, { turn: [90, 0, 0], sides: 14 }), tube([0, 0.255, 0.12], [0.15, 0.012, 0.15], '#ff9a3b', { turn: [90, 0, 0], sides: 14, bare: true }), ball([0, 0.255, 0.128], [0.05, 0.05, 0.02], INK, { bare: true, sides: 8 }),
  ...[-1, 1].flatMap(k => [ball([k * 0.27, 0.21, 0.112], [0.03, 0.03, 0.02], BRASS, { sides: 7 }), tube([k * 0.13, 0.46, -0.06], [0.05, 0.13, 0.045], DEEP, { sides: 7, turn: [0, 0, k * -10] }), ring([k * 0.13, 0.41, -0.06], [0.075, 0.02, 1], '#3b2a4a', { sides: 9 })]),
]
const JAW: Shape[] = [box([0, -0.09, 0.17], [0.66, 0.1, 0.4], TEAL), box([0, -0.055, 0.375], [0.68, 0.07, 0.055], RED), box([0, -0.03, 0.16], [0.56, 0.03, 0.36], GUM), ball([0.02, 0.0, 0.24], [0.27, 0.07, 0.36], '#e8627e', { sides: 10 }), box([0.02, 0.034, 0.25], [0.012, 0.012, 0.26], '#a83458', { bare: true }), ...teeth(0.0, 0.365, 1, 7, 0.54)]
const ROLLER: Shape[] = [tube([0, 0, 0], [0.09, 0.52, 0.09], '#8a83a6', { turn: [0, 0, 90], sides: 8 }), ...Array.from({ length: 30 }, (_, i) => { const a = (i % 6) * 60 + Math.floor(i / 6) * 24, r = a * Math.PI / 180; return tube([(Math.floor(i / 6) - 2) * 0.105, Math.cos(r) * 0.06, Math.sin(r) * 0.06], [0.034, 0.055, 0.004], '#e6e2f2', { turn: [a, 0, 0], sides: 4 }) })]
/** From its waist up; stretched to stand on the floor. */
const CABINET: Shape[] = [
  box([0, 0.5, 0], [0.56, 0.96, 0.4], TEAL), box([0, 0.05, 0.0], [0.64, 0.1, 0.48], INK), ...[-1, 1].map(k => box([k * 0.285, 0.5, 0], [0.03, 0.92, 0.34], DEEP)), box([0, 0.36, 0.205], [0.4, 0.38, 0.02], CREAM), box([0, 0.49, 0.22], [0.3, 0.035, 0.012], RED, { bare: true }), ...[0, 1, 2].map(i => box([-0.02 * i, 0.42 - i * 0.05, 0.22], [0.26 - i * 0.04, 0.016, 0.012], INK, { bare: true })),
  ...[0, 1, 2].map(i => ball([0.2 - i * 0.075, 0.68, 0.205], [0.05, 0.04, 0.04], ['#ff7a45', '#ffd84f', '#7fd06a'][i]!, { sides: 8 })), box([-0.17, 0.68, 0.205], [0.15, 0.03, 0.02], INK),
]
/** What it wears at the farm and in the bath. */
const COSTUMES: Record<string, { head: Shape[]; hat: Shape[]; jaw: Shape[]; body: Shape[] }> = {
  farmhand: {
    hat: [tube([0, 0, 0], [0.72, 0.03, 0.68], HAY, { sides: 14 }), tube([0, 0.09, 0], [0.36, 0.18, 0.28], HAY, { sides: 12 }), tube([0, 0.035, 0], [0.38, 0.05, 0.365], RED, { sides: 12 }), ...[0, 1, 2, 3, 4].map(i => tube([0.3 * Math.sin(i * 1.3), 0.02, 0.3 * Math.cos(i * 1.3)], [0.008, 0.16, 0.004], '#c98524', { turn: [80, i * 74, 0], sides: 3, bare: true })), tube([0.12, 0.17, 0.02], [0.004, 0.16, 0.05], '#ff6fa0', { turn: [0, 0, 200], sides: 6 })],
    head: [tube([0.24, 0.02, 0.16], [0.008, 0.26, 0.006], HAY, { turn: [66, 34, 0], sides: 4 })],
    jaw: [box([0, -0.165, 0.2], [0.6, 0.06, 0.38], RED), tube([0, -0.25, 0.36], [0.02, 0.2, 0.32], RED, { sides: 5, turn: [-8, 0, 0] }), ...[[-0.2, -0.165], [0.02, -0.165], [0.2, -0.165], [0, -0.23]].map(([x, y]) => ball([x!, y!, 0.394 + (y! < -0.2 ? 0.05 : 0)], [0.035, 0.035, 0.014], CREAM, { sides: 7, bare: true }))],
    body: [box([-0.17, 0.16, 0.21], [0.17, 0.15, 0.02], '#5c8fd0', { turn: [0, 0, 6] }), box([-0.17, 0.235, 0.225], [0.17, 0.02, 0.015], CREAM, { turn: [0, 0, 6], bare: true })],
  },
  clerk: {
    // Behind the counter one wears a waistcoat, a bow tie, an eyeglass, and whatever has moved into the hat.
    hat: [tube([0, 0.01, 0], [0.6, 0.03, 0.58], '#5a2f66', { sides: 14 }), tube([0, 0.17, 0], [0.38, 0.3, 0.42], '#5a2f66', { sides: 13 }), tube([0, 0.05, 0], [0.4, 0.06, 0.395], '#f2bd2e', { sides: 13 }), box([0.14, 0.09, 0.17], [0.13, 0.09, 0.012], CREAM, { turn: [0, 34, 10] }), ball([-0.06, 0.34, 0.02], [0.12, 0.11, 0.12], '#3a3458', { sides: 8 }), ...[-1, 1].flatMap(k => [ball([-0.06 + k * 0.03, 0.37, 0.068], [0.04, 0.045, 0.03], '#ffe27a', { sides: 7 }), ball([-0.06 + k * 0.03, 0.37, 0.085], [0.016, 0.024, 0.012], INK, { sides: 5, bare: true }), tube([-0.06 + k * 0.04, 0.41, 0.01], [0.034, 0.04, 0.003], '#3a3458', { turn: [0, 0, k * -16], sides: 4 })])],
    head: [ring([0.125, 0.6, 0.07], [0.27, 0.022, 1], '#f2bd2e', { turn: [90, 0, 0], sides: 16 }), tube([0.29, 0.42, 0.03], [0.008, 0.32, 0.008], '#f2bd2e', { turn: [0, 0, 24], sides: 4, bare: true })],
    jaw: [...[-1, 1].map(k => tube([k * 0.09, -0.19, 0.42], [0.13, 0.15, 0.03], RED, { turn: [0, 0, k * 90], sides: 5 })), ball([0, -0.19, 0.43], [0.06, 0.06, 0.05], '#f2bd2e', { sides: 7 })],
    body: [...[-1, 1].map(k => box([k * 0.12, 0.44, 0.215], [0.2, 0.5, 0.02], '#2f6f6a', { turn: [0, 0, k * -7] })), ...[0.3, 0.42, 0.54].map(y => ball([0, y, 0.235], [0.036, 0.036, 0.016], '#f2bd2e', { sides: 7 })), box([-0.15, 0.36, 0.23], [0.12, 0.02, 0.012], CREAM, { bare: true }), ...[0, 1, 2, 3, 4].map(i => ring([-0.12 + i * 0.03, 0.33 - Math.sin(i / 4 * Math.PI) * 0.03, 0.238], [0.034, 0.007, 1], '#f2bd2e', { turn: [90, 0, 0], sides: 6, bare: true }))],
  },
  astronomer: {
    // A nightcap, a telescope it looks into from the wrong end, and pajamas, because of the hours.
    hat: [tube([0, 0.03, 0], [0.56, 0.1, 0.52], CREAM, { sides: 13 }), tube([0.02, 0.2, 0], [0.5, 0.3, 0.3], '#3f4f9a', { sides: 12 }), tube([0.13, 0.4, 0], [0.31, 0.26, 0.15], '#3f4f9a', { sides: 10, turn: [0, 0, -34] }), tube([0.3, 0.44, 0.02], [0.17, 0.3, 0.06], '#3f4f9a', { sides: 9, turn: [0, 0, -104] }), ball([0.47, 0.38, 0.03], [0.13, 0.13, 0.13], CREAM, { sides: 9 }), ...[[-0.1, 0.17, 0.215], [0.12, 0.24, 0.2], [0.0, 0.29, 0.19]].map(([x, y, z], i) => tube([x!, y!, z!], [0.07, 0.012, 0.07], '#ffe14f', { sides: 5, turn: [78, 0, i * 25], bare: true }))],
    head: [tube([0.36, 0.52, 0.12], [0.1, 0.34, 0.13], '#dba63a', { turn: [62, -10, 0], sides: 11 }), tube([0.345, 0.62, 0.29], [0.15, 0.16, 0.17], '#8a4f34', { turn: [62, -10, 0], sides: 11 }), tube([0.34, 0.655, 0.37], [0.19, 0.03, 0.19], '#dba63a', { turn: [62, -10, 0], sides: 12 }), tube([0.33, 0.3, 0.04], [0.03, 0.34, 0.03], DEEP, { sides: 6 })],
    jaw: [tube([0.0, -0.17, 0.41], [0.02, 0.1, 0.26], CREAM, { sides: 7, turn: [10, 0, 0] })],
    body: [box([0, 0.36, 0.212], [0.5, 0.66, 0.02], '#5f73c4'), ...[-0.2, -0.1, 0, 0.1, 0.2].map(x => box([x, 0.36, 0.224], [0.022, 0.64, 0.01], '#cfd8ff', { bare: true })), ...[0.2, 0.36, 0.52].map(y => ball([0, y, 0.236], [0.05, 0.05, 0.02], CREAM, { sides: 8 })), box([0.15, 0.56, 0.234], [0.13, 0.12, 0.014], '#3f4f9a'), ...[0, 1, 2].map(i => tube([0.12 + i * 0.028, 0.63, 0.24], [0.012, 0.09, 0.012], [RED, '#ffe14f', '#7fd06a'][i]!, { sides: 5, turn: [0, 0, (i - 1) * -8], bare: true }))],
  },
  bather: {
    // A shower cap, a snorkel it has never needed, and a ring in case the water turns.
    hat: [ball([0, 0.06, 0.02], [0.6, 0.4, 0.52], '#ff8fb8', { sides: 14 }), ring([0, -0.03, 0.02], [0.62, 0.07, 0.9], '#fff8e6', { sides: 16 }), ...Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, up = 0.25 + (i % 4) * 0.2, r = Math.sqrt(1 - up * up); return ball([Math.sin(a) * r * 0.29, 0.06 + up * 0.195, 0.02 + Math.cos(a) * r * 0.25], [0.075, 0.05, 0.075], '#fff8e6', { sides: 7, bare: true }) })],
    head: [tube([-0.37, 0.42, 0.0], [0.05, 0.62, 0.05], '#ffd42e', { turn: [0, 0, 5], sides: 8 }), ball([-0.4, 0.74, 0], [0.085, 0.07, 0.085], RED, { sides: 8 }), tube([-0.33, 0.1, 0.07], [0.05, 0.2, 0.05], '#ffd42e', { turn: [70, 24, 0], sides: 8 })],
    jaw: [tube([0.22, 0.03, 0.42], [0.02, 0.1, 0.03], '#fff8e6', { turn: [60, 20, 0], sides: 6 })],
    body: [...Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return ball([Math.sin(a) * 0.38, 0.62, Math.cos(a) * 0.3], [0.24, 0.2, 0.22], i % 3 ? '#fff8e6' : RED, { sides: 8 }) }), box([0.13, 0.16, 0.215], [0.2, 0.12, 0.02], '#ffd84f', { turn: [0, 0, -5] }), box([0.13, 0.17, 0.228], [0.14, 0.018, 0.01], INK, { turn: [0, 0, -5], bare: true })],
  },
}
const EYE: Shape[] = [ball([0, 0, 0], [0.19, 0.225, 0.17], '#fff8e6', { sides: 14 })]
const PUPIL: Shape[] = [ball([0, 0, 0.078], [0.085, 0.115, 0.035], '#c9502c', { sides: 10, bare: true }), ball([0, 0, 0.09], [0.05, 0.078, 0.028], INK, { sides: 9, bare: true }), ball([-0.018, 0.026, 0.103], [0.02, 0.028, 0.01], '#ffffff', { sides: 6, bare: true })]
const LID: Shape[] = [ball([0, 0.06, -0.006], [0.205, 0.2, 0.185], TEAL, { sides: 12 })]
const BROW: Shape[] = [box([0, 0, 0], [0.17, 0.035, 0.04], INK)]
/** White gloves, naturally. */
const GLOVE: Shape[] = [ball([0, 0, 0], [0.13, 0.13, 0.09], '#fff8e6', { sides: 9 }), ...[-0.042, 0, 0.042].map((x, i) => tube([x, 0.085, 0], [0.045, 0.09 + (i === 1 ? 0.02 : 0), 0.04], '#fff8e6', { sides: 7 })), tube([0.075, 0.02, 0.01], [0.04, 0.08, 0.036], '#fff8e6', { turn: [0, 0, -58], sides: 7 }), ring([0, -0.07, 0], [0.12, 0.035, 1], '#fff8e6', { sides: 10 })]
const ARM: Shape[] = [tube([0, 0.5, 0], [0.045, 1, 0.045], '#3b2a4a', { sides: 6 }), ...Array.from({ length: 7 }, (_, i) => ring([0, (i + 0.5) / 7, 0], [0.066, 0.02, 1], '#6b5a86', { sides: 7, bare: true }))]

export type Mood = 'idle' | 'hungry' | 'chew' | 'spit' | 'full' | 'sneeze' | 'shut' | 'proud' | 'sulk' | 'sick'
/** Seconds a mood lasts before it is itself again. */
const LASTS: Partial<Record<Mood, number>> = { chew: 0.85, spit: 0.8, sneeze: 1.7, shut: 0.9, proud: 2.6, sick: 1.3 }
export type ChompLook = { /** The head of whoever plays. */ eyes: Vector3; /** What they hold nearest to it. */ held: Vector3 | null; /** Something it should not be looking at. */ secret: Vector3 | null; gentle: boolean }
const ease = (now: number, to: number, rate: number, dt: number) => now + (to - now) * (1 - Math.exp(-rate * dt))

export class Chomp {
  readonly root: TransformNode
  /** Its mouth's middle, wherever that is just now. */
  readonly mouth = new Vector3()
  /** Where its words come from. */
  readonly above = new Vector3()
  mood: Mood = 'idle'
  private since = 0
  private readonly body: TransformNode
  private readonly head: TransformNode
  private readonly jaw: TransformNode
  private readonly cabinet: Mesh
  private readonly rollers: Mesh[]
  private readonly eyes: { ball: TransformNode; pupil: Mesh; lid: Mesh; brow: Mesh }[] = []
  private readonly hat: Mesh
  private readonly gloves: { hand: Mesh; arm: Mesh; at: Vector3; to: Vector3 }[] = []
  private open = 0.2
  private time = 0
  private fat = 0
  private blink = 2
  private readonly look = new Vector3(0, 0, 1)
  private high = 1
  private readonly meshes: Mesh[] = []

  constructor(scene: Scene, make: (name: string, shapes: readonly Shape[]) => Mesh, parent: TransformNode, costume: string) {
    const node = (name: string, on: TransformNode) => { const n = new TransformNode('hunt-chomp-' + name, scene); n.parent = on; return n }
    const mesh = (name: string, shapes: readonly Shape[], on: TransformNode) => { const m = make('chomp-' + name, shapes); m.parent = on; this.meshes.push(m); return m }
    this.root = node('root', parent); this.body = node('body', this.root); this.head = node('head', this.body)
    const wears = COSTUMES[costume] ?? { head: [], hat: [], jaw: [], body: [] }
    mesh('head', [...HEAD, ...wears.head], this.head)
    this.jaw = node('jaw', this.head); this.jaw.position.set(...HINGE); mesh('jaw', [...JAW, ...wears.jaw], this.jaw)
    this.rollers = [0, 1].map(i => { const m = mesh('roller-' + i, ROLLER, this.head); m.position.set(0, i ? -0.06 : 0.055, -0.12); return m })
    for (const k of [-1, 1]) {
      const eye = node('eye' + k, this.head); eye.position.set(k * 0.125, 0.6, -0.05); mesh('eye' + k, EYE, eye)
      const pupil = mesh('pupil' + k, PUPIL, eye), lid = mesh('lid' + k, LID, eye), brow = mesh('brow' + k, BROW, eye)
      brow.position.set(0, 0.16, 0.05)
      this.eyes.push({ ball: eye, pupil, lid, brow })
    }
    this.hat = mesh('hat', wears.hat.length ? wears.hat : [], this.head); this.hat.position.set(0, 0.82, -0.11)
    this.cabinet = mesh('cabinet', [...CABINET, ...wears.body], this.root)
    for (const k of [-1, 1]) { const hand = mesh('glove' + k, GLOVE, this.root), arm = mesh('arm' + k, ARM, this.root); hand.scaling.x = -k; this.gloves.push({ hand, arm, at: new Vector3(k * 0.5, -0.1, 0.2), to: new Vector3() }) }
    // Mirrored gloves would be inside out.
    this.gloves[1]!.hand.scaling.x = 1; this.gloves[0]!.hand.scaling.x = 1
  }
  get all() { return this.meshes }
  stand({ at, yaw }: Stand) {
    this.root.position.set(...at); this.root.rotation.y = yaw; this.high = at[1]
    this.cabinet.position.y = -at[1]; this.cabinet.scaling.y = Math.max(0.3, at[1] - 0.44) / 0.98
  }
  feel(mood: Mood) { this.mood = mood; this.since = 0 }
  /** 0 trim to 1 about to burst. */
  filled(share: number) { this.fat = share }

  update(dt: number, { eyes, held, secret, gentle }: ChompLook) {
    this.time += dt; this.since += dt
    const t = this.time, lasts = LASTS[this.mood]
    if (lasts && this.since > lasts) this.feel('idle')
    const s = this.since, k = gentle ? 0.35 : 1, inverse = this.root.computeWorldMatrix(true).clone().invert(), local = (v: Vector3) => Vector3.TransformCoordinates(v, inverse)
    const heldAt = held ? local(held) : null, near = heldAt ? Math.max(0, 1 - Math.max(0, heldAt.length() - 0.3) / 0.9) : 0
    // The mouth: a little open when it breathes, wide for something coming, shut tight on a hand.
    let open = 0.16 + 0.05 * Math.sin(t * 1.7) + near * 0.62, spin = 1.2 + near * 7, lean = near * 0.1, squash = 1 + 0.012 * Math.sin(t * 2.1), shake = 0
    if (this.mood === 'chew') { open = 0.05 + 0.38 * Math.abs(Math.sin(s * 17)) * (1 - s / 0.85); spin = 26; shake = 0.012; squash = 1 + 0.05 * Math.sin(s * 34) }
    if (this.mood === 'spit') { open = s < 0.18 ? 0.02 : 0.85 * (1 - (s - 0.18) / 0.62); lean = s < 0.18 ? -0.16 : 0.2 * (1 - s / 0.8); spin = -18; squash = s < 0.18 ? 0.9 : 1.06 }
    if (this.mood === 'shut') { open = 0; spin = 0; lean = -0.05 }
    if (this.mood === 'sneeze') { open = s < 1.05 ? 0.25 + s * 0.35 : 0.9 * (1 - (s - 1.05) / 0.65); lean = s < 1.05 ? -0.28 * s : 0.36 * (1 - (s - 1.05) / 0.65); squash = s < 1.05 ? 1 + s * 0.12 : 0.9; spin = 0 }
    if (this.mood === 'sick') { open = 0.04; shake = 0.01 + s * 0.02; squash = 1 + 0.05 * Math.sin(s * 40); spin = 4 }
    if (this.mood === 'proud') { open = 0.3 + 0.12 * Math.sin(s * 9); squash = 1 + 0.05 * Math.abs(Math.sin(s * 6)) }
    if (this.mood === 'full') { open = 0.03; spin = 0.4 }
    if (this.mood === 'sulk') { open = 0.03; spin = 0; lean = 0.09 }
    this.open = ease(this.open, Math.max(0, open), this.mood === 'idle' ? 9 : 26, dt)
    this.jaw.rotation.x = this.open * 0.95
    this.head.rotation.x = ease(this.head.rotation.x, lean * k - this.open * 0.1, 12, dt)
    this.head.rotation.z = Math.sin(t * 0.9) * 0.02 * k + shake * 3 * Math.sin(t * 61) * k
    this.head.position.set(shake * Math.sin(t * 83) * k, (squash - 1) * 0.5 + 0.006 * Math.sin(t * 2.1), 0)
    const wide = 1 + this.fat * 0.13 + (1 - squash) * 0.6
    this.head.scaling.set(wide, squash, 1 + this.fat * 0.06); this.cabinet.scaling.x = 1 + this.fat * 0.3 + (1 - squash) * 0.4; this.cabinet.scaling.z = 1 + this.fat * 0.34
    this.rollers[0]!.rotation.x += spin * dt; this.rollers[1]!.rotation.x -= spin * dt
    // Its eyes. Now and then it gives something away.
    const hint = secret && t % 9 > 7.2, target = hint ? local(secret) : heldAt && near > 0.12 ? heldAt : local(eyes)
    const from = new Vector3(0, 0.6, -0.05), way = target.subtract(from).normalize()
    Vector3.LerpToRef(this.look, way, 1 - Math.exp(-9 * dt), this.look)
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 3.6
    const shut = this.blink < 0.13 ? 1 : this.mood === 'shut' || this.mood === 'sick' ? 0.75 : this.mood === 'sneeze' ? Math.min(1, s * 1.3) : this.mood === 'sulk' ? 0.55 : this.mood === 'full' ? 0.62 : this.mood === 'proud' ? 0.35 : hint ? 0.1 : 0.44 - near * 0.36
    this.eyes.forEach((eye, i) => {
      const side = i ? 1 : -1, yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(this.look.x, Math.max(0.05, this.look.z)))), pitch = Math.max(-0.8, Math.min(0.8, Math.asin(Math.max(-1, Math.min(1, this.look.y)))))
      eye.pupil.rotation.set(-pitch * 0.85, yaw * 0.85, 0)
      const wideEyed = near * 0.25 + (this.mood === 'spit' ? 0.2 : 0) + (hint ? 0.12 : 0), bob = Math.sin(t * 2.3 + i * 1.4) * 0.008 * k
      eye.ball.scaling.setAll(1 + wideEyed); eye.ball.position.y = 0.6 + bob + (squash - 1) * 0.6; eye.ball.rotation.z = side * -0.12 + Math.sin(t * 1.1 + i) * 0.04 * k
      eye.lid.rotation.x = -1 + shut * 1.3
      eye.brow.position.y = 0.128 + (hint ? 0.05 : 0) + near * 0.04 - (this.mood === 'sulk' ? 0.03 : 0); eye.brow.rotation.z = side * (this.mood === 'sulk' || this.mood === 'spit' ? -0.42 : this.mood === 'sneeze' || this.mood === 'sick' ? 0.4 : 0.1 + near * 0.12)
    })
    this.hat.position.y = 0.82 + (squash - 1) * 1.1 + (this.mood === 'sneeze' && s > 1.05 ? 0.5 * Math.sin(Math.min(1, (s - 1.05) / 0.6) * Math.PI) : 0); this.hat.rotation.z = -0.13 + Math.sin(t * 1.3) * 0.02 * k; this.hat.rotation.x = -0.12
    // Its hands say the rest.
    this.gloves.forEach((g, i) => {
      const side = i ? 1 : -1, wave = Math.sin(t * 1.9 + i * 2)
      if (this.mood === 'idle' || this.mood === 'hungry') g.to.set(side * 0.46, near > 0.15 ? 0.02 : -0.24 + wave * 0.02, near > 0.15 ? 0.42 : 0.2)
      if (this.mood === 'chew') g.to.set(side * 0.38, -0.16 + 0.03 * Math.sin(s * 34), 0.3)
      if (this.mood === 'spit' || this.mood === 'shut') g.to.set(side * 0.56, 0.12, 0.34)
      if (this.mood === 'proud') g.to.set(side * 0.5, 0.42 + 0.1 * Math.abs(Math.sin(s * 6)), 0.1)
      if (this.mood === 'sneeze') g.to.set(side * (s < 1.05 ? 0.2 : 0.6), s < 1.05 ? 0.2 : 0.1, 0.38)
      if (this.mood === 'full' || this.mood === 'sick') g.to.set(side * 0.2, -0.42, 0.42 + this.fat * 0.08)
      if (this.mood === 'sulk') g.to.set(side * 0.33, -0.44, 0.24)
      Vector3.LerpToRef(g.at, g.to, 1 - Math.exp(-(this.mood === 'idle' ? 6 : 16) * dt), g.at)
      const shoulder = new Vector3(side * 0.31, -0.1, -0.1), reach = g.at.subtract(shoulder), long = Math.max(0.05, reach.length())
      g.hand.position.copyFrom(g.at); g.hand.rotation.set(0.3, side * -0.5, side * (near > 0.15 ? 0.6 : 0.95) * (this.mood === 'proud' ? 0.2 : 1) + wave * 0.06 * k)
      if (side < 0) g.hand.rotation.y += Math.PI
      g.arm.position.copyFrom(shoulder); g.arm.scaling.set(1, Math.max(0.05, long - 0.07), 1)
      g.arm.rotationQuaternion ??= new Quaternion(); Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly as Vector3, reach.scaleInPlace(1 / long), g.arm.rotationQuaternion)
    })
    Vector3.TransformCoordinatesToRef(new Vector3(0, 0, 0.05), this.root.getWorldMatrix(), this.mouth)
    Vector3.TransformCoordinatesToRef(new Vector3(0, 1.12, 0), this.root.getWorldMatrix(), this.above)
  }
}

// The body of somebody who has grown (packages/superfamous/giant.ts has why the city
// does not shrink instead): their own gloved fists as far off as a giant's arms are
// long, a chest and boots to look down on, steps that come down on the street, and
// a shadow that gets longer. Whoever is small has the hands only, and everybody else's
// are the headset's own (playerHands.ts).
import { DynamicTexture, Mesh, Quaternion, Vector3, VertexData } from '@babylonjs/core'
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { GIANT, bend } from '../../../packages/superfamous/giant.ts'
import type { Stride } from '../../../packages/superfamous/giant.ts'
import { shadeMaterial } from './cityShaders'

/** Pieces are made this many times too large and drawn that much smaller, or they would come out with as few corners as a doorknob. */
const MADE = 10
const p = (shape: Part['shape'], [x, y, z]: Vec3, [w, h, d]: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at: [x * MADE, y * MADE, z * MADE], size: [w * MADE, h * MADE, d * MADE], color, look, seed: 5, ...more })
const INKED = '#1d1226', GLOVE = '#ff3f9a', TRIM = '#b4ec1e', SLEEVE = '#5a2f9a', LEATHER = '#3a2440', DENIM = '#3f4f8a', BRASS = '#dba63a'
/** A hand, pointing along z with its thumb up and in; `s` is 1 for the right one. */
function hand(s: number, open: boolean): Part[] {
  const parts: Part[] = [
    p('ball', [0, -0.06, -0.03], [0.1, 0.12, 0.13], GLOVE), p('box', [s * 0.02, -0.052, -0.005], [0.055, 0.1, 0.07], GLOVE),
    p('turned', [0, -0.055, -0.115], [0.13, 0.08, 0.13], TRIM, 'plain', { tip: Math.PI / 2, outline: [[0.72, 0], [1, 0.25], [0.95, 1]] }), p('ball', [s * 0.05, -0.028, -0.02], [0.02, 0.05, 0.05], TRIM, 'glow'),
  ]
  for (let i = 0; i < 4; i++) {
    const y = 0.03 - i * 0.028, far = [0.99, 1.06, 1, 0.86][i]!
    if (open) parts.push(p('tube', [s * 0.012, y - 0.045 * far, 0.075 * far], [0.032, 0.09 * far, 0.032], GLOVE, 'plain', { tip: Math.PI / 2 - (1 - i) * 0.05, top: 0.8 }), p('ball', [s * 0.012, y - 0.014 + (1 - i) * 0.004, 0.12 * far], [0.028, 0.028, 0.036], GLOVE))
    // Shut: a knuckle in front, and the rest of the finger folded back into the palm.
    else parts.push(p('box', [s * 0.012, y - 0.0125, 0.045 * far], [0.05, 0.025, 0.045], GLOVE), p('ball', [s * 0.02, y - 0.0145, 0.05 * far], [0.044, 0.029, 0.04], GLOVE), p('box', [-s * 0.032, y - 0.0115, 0.03], [0.036, 0.023, 0.05], GLOVE))
  }
  parts.push(open ? p('tube', [-s * 0.05, 0.01, 0.03], [0.036, 0.075, 0.036], GLOVE, 'plain', { tip: 0.9, roll: s * 0.5, top: 0.8 }) : p('ball', [-s * 0.035, 0.026, 0.035], [0.034, 0.03, 0.075], GLOVE, 'plain', { yaw: s * 0.5 }))
  return parts
}
/** Nothing is made below the ground (shape.ts), so the chest is made this far up. */
const LIFTED = 1.4
/** From the neck down, with the eyes at `LIFTED`. A torn vest over whatever was the right size this morning. */
const chest = (): Part[] => [
  p('ball', [0, 0.8, -0.09], [0.44, 0.42, 0.27], SLEEVE, 'flesh'), p('ball', [0, 0.56, -0.09], [0.36, 0.36, 0.25], SLEEVE, 'flesh'),
  ...[-1, 1].flatMap(s => [p('box', [s * 0.15, 0.74, -0.08], [0.1, 0.42, 0.29], LEATHER, 'plate', { roll: s * 0.12 }), p('cone', [s * 0.2, 1.13, -0.09], [0.13, 0.05, 0.13], BRASS, 'plate', { top: 0.2 })]),
  p('tube', [0, 0.53, -0.09], [0.36, 0.055, 0.27], INKED, 'plate'), p('box', [0, 0.525, 0.045], [0.09, 0.07, 0.03], BRASS, 'plate'), p('ball', [0, 0.4, -0.09], [0.35, 0.2, 0.27], DENIM, 'flesh'),
]
const boot = (): Part[] => [p('ball', [0, 0, 0.1], [0.135, 0.11, 0.2], LEATHER, 'plate'), p('box', [0, 0, -0.02], [0.115, 0.1, 0.17], LEATHER, 'plate'), p('box', [0, -0.005, 0.045], [0.14, 0.035, 0.3], INKED), p('turned', [0, 0.07, -0.03], [0.15, 0.16, 0.16], LEATHER, 'plate', { outline: [[0.8, 0], [0.85, 0.6], [1, 1]] }), p('ring', [0, 0.2, -0.03], [0.165, 0.03, 0], TRIM), p('box', [0, 0.11, 0.055], [0.1, 0.025, 0.03], BRASS, 'plate')]
/** One metre of limb, made to be stretched. */
const limb = (wide: number, color: string, top = 1): Part[] => [{ shape: 'turned', at: [0, 0, 0], size: [wide, 1, wide], color, look: 'flesh', seed: 5, outline: [[0.82 * top + 0.1, 0], [1, 0.35], [0.8, 1]], lumps: 0.03 }]

export type GiantHand = { side: 'left' | 'right'; at: Vec3; way: Vec3; up: Vec3; closed: boolean }
export class GiantBody {
  private readonly hands: Record<'left' | 'right', { open: AbstractMesh; shut: AbstractMesh }>
  private readonly arms: Record<'left' | 'right', [AbstractMesh, AbstractMesh]>
  private readonly legs: [AbstractMesh, AbstractMesh][]
  private readonly boots: AbstractMesh[]
  private readonly chest: AbstractMesh
  private readonly shadow: Mesh
  private readonly texture: DynamicTexture
  private yaw = 0
  /** Which way the shadow lies: it was cast when they began to grow. */
  private cast = 0
  private was = false
  constructor(private readonly scene: Scene, root: TransformNode, thing: (name: string, parts: readonly Part[], count: number) => AbstractMesh[]) {
    const one = (name: string, parts: Part[]) => thing('giant-' + name, parts, 1)[0]!, upper = thing('giant-upper', limb(0.125, SLEEVE), 2), fore = thing('giant-fore', limb(0.11, GLOVE, 0.9), 2), thigh = thing('giant-thigh', limb(0.19, DENIM), 2), shin = thing('giant-shin', limb(0.15, DENIM, 0.9), 2)
    this.hands = { left: { open: one('left-open', hand(-1, true)), shut: one('left-fist', hand(-1, false)) }, right: { open: one('right-open', hand(1, true)), shut: one('right-fist', hand(1, false)) } }
    this.arms = { left: [upper[0]!, fore[0]!], right: [upper[1]!, fore[1]!] }
    this.legs = [[thigh[0]!, shin[0]!], [thigh[1]!, shin[1]!]]
    this.boots = thing('giant-boot', boot(), 2); this.chest = one('chest', chest())
    this.texture = new DynamicTexture('city-giant-shadow', { width: 128, height: 256 }, scene, true)
    const c = this.texture.getContext() as CanvasRenderingContext2D
    c.fillStyle = '#000'; c.fillRect(0, 0, 128, 256); c.fillStyle = '#fff'; c.filter = 'blur(2px)'
    c.beginPath(); c.ellipse(64, 30, 14, 18, 0, 0, 7); c.fill(); c.beginPath(); c.roundRect(38, 48, 52, 84, 16); c.fill()
    for (const s of [-1, 1]) { c.beginPath(); c.roundRect(64 + s * 15 - 10, 120, 20, 128, 6); c.fill(); c.beginPath(); c.moveTo(64 + s * 20, 52); c.lineTo(64 + s * 50, 94); c.lineTo(64 + s * 46, 140); c.lineTo(64 + s * 34, 138); c.lineTo(64 + s * 37, 98); c.lineTo(64 + s * 18, 74); c.fill() }
    this.texture.update(true)
    const data = new VertexData(), mesh = this.shadow = new Mesh('city-giant-shadow', scene)
    data.positions = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(mesh)
    const material = shadeMaterial(scene, 'giant-shadow'); material.setTexture('picture', this.texture)
    mesh.material = material; mesh.parent = root; mesh.isPickable = false; mesh.metadata = { seenFrom: 400 }
    for (const mesh of this.all()) mesh.setEnabled(false)
  }
  private *all() { for (const side of ['left', 'right'] as const) { yield this.hands[side].open; yield this.hands[side].shut; yield* this.arms[side] } for (const leg of this.legs) yield* leg; yield* this.boots; yield this.chest; yield this.shadow }
  hide() { if (!this.was) return; this.was = false; for (const mesh of this.all()) mesh.setEnabled(false) }
  /** Somebody small: a pair of hands, and the rest of them is not much to look at. */
  small(size: number, hands: readonly GiantHand[]) {
    this.was = true
    for (const mesh of this.all()) if (mesh.isEnabled(false) && !hands.some(h => mesh === this.hands[h.side][h.closed ? 'shut' : 'open'])) mesh.setEnabled(false)
    for (const hand of hands) { const mesh = this.hands[hand.side][hand.closed ? 'shut' : 'open']; if (!mesh.isEnabled(false)) mesh.setEnabled(true); mesh.position.set(...hand.at); mesh.scaling.setAll(size / MADE); mesh.rotationQuaternion = pointing(hand.way, hand.up) }
  }
  /** `hands` without the ones that hold something of the headset's own; `eyes` and `feet` in the city's metres. */
  show(size: number, eyes: Vec3, feet: number, look: Vec3, moving: boolean, hands: readonly GiantHand[], stride: Stride, ground: boolean) {
    if (size < GIANT.shows) { this.hide(); return }
    const facing = Math.atan2(look[0], look[2]), on = (mesh: AbstractMesh, is: boolean) => { if (mesh.isEnabled(false) !== is) mesh.setEnabled(is) }
    if (!this.was) { this.was = true; this.yaw = this.cast = facing }
    // Shoulders follow the head, a little late, and all the way when they walk.
    const turn = Math.atan2(Math.sin(facing - this.yaw), Math.cos(facing - this.yaw)), slack = moving ? 0.05 : 0.6
    if (Math.abs(turn) > slack) this.yaw += (turn - Math.sign(turn) * slack) * 0.14
    // Looking down on oneself, the neck leans out over the chest.
    const s = size, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), lean = Math.max(0, -look[1]) * 0.1, tall = (eyes[1] - feet) / s, k = Math.min(1.2, tall / 1.65)
    const at = (x: number, y: number, z: number): Vec3 => [eyes[0] + (cos * x + sin * (z - lean)) * s, eyes[1] + y * s, eyes[2] + (-sin * x + cos * (z - lean)) * s]
    const put = (mesh: AbstractMesh, to: Vec3, turn: Quaternion) => { on(mesh, true); mesh.position.set(...to); mesh.scaling.setAll(s / MADE); mesh.rotationQuaternion = turn }
    put(this.chest, at(0, -LIFTED, 0), Quaternion.RotationYawPitchRoll(this.yaw, 0, 0))
    for (const side of ['left', 'right'] as const) {
      const hand = hands.find(h => h.side === side), { open, shut } = this.hands[side], [upper, fore] = this.arms[side], out = side === 'left' ? -1 : 1
      on(open, !!hand && !hand.closed); on(shut, !!hand && hand.closed); on(upper, !!hand); on(fore, !!hand)
      if (!hand) continue
      const wrist: Vec3 = [0, 1, 2].map(i => hand.at[i]! - hand.way[i]! * 0.13 * s) as Vec3, shoulder = at(out * 0.23, -0.32, -0.09)
      put(hand.closed ? shut : open, hand.at, pointing(hand.way, hand.up))
      const elbow = bend(shoulder, wrist, 0.31 * s, 0.27 * s, [cos * out * 0.8 - sin * 0.2, -1, -sin * out * 0.8 - cos * 0.2])
      stretchLimb(upper, shoulder, elbow, s); stretchLimb(fore, wrist, elbow, s)
    }
    stride.feet.forEach((foot, i) => {
      const hip = at((i ? 1 : -1) * 0.1, -0.9 * k, -0.09), ankle: Vec3 = [foot.at[0], foot.at[1] + 0.2 * s, foot.at[2]], long = tall * s - 0.9 * k * s - 0.2 * s, knee = bend(hip, ankle, long * 0.52, long * 0.52, [sin, 0, cos])
      put(this.boots[i]!, foot.at, Quaternion.RotationYawPitchRoll(this.yaw + (i ? 0.12 : -0.12), foot.t < 1 ? Math.cos(foot.t * Math.PI) * 0.35 : 0, 0))
      stretchLimb(this.legs[i]![0], hip, knee, s); stretchLimb(this.legs[i]![1], ankle, knee, s)
    })
    on(this.shadow, ground)
    const long = tall * s * 1.25
    this.shadow.position.set(eyes[0], feet + 0.045, eyes[2]); this.shadow.rotation.y = this.cast; this.shadow.scaling.set(long * 0.5, 1, long)
  }
  dispose() { this.texture.dispose() }
}
export function stretchLimb(mesh: AbstractMesh, [x, y, z]: Vec3, to: Vec3, wide: number) {
  const dx = to[0] - x, dy = to[1] - y, dz = to[2] - z, long = Math.hypot(dx, dy, dz) || 1e-3
  if (!mesh.isEnabled(false)) mesh.setEnabled(true)
  mesh.position.set(x, y, z); mesh.scaling.set(wide, long * 1.04, wide)
  mesh.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, new Vector3(dx / long, dy / long, dz / long), mesh.rotationQuaternion ?? new Quaternion())
}
/** Turned so that its z runs along `way`, and its y as near to `up` as that allows. */
export function pointing(way: Vec3, up: Vec3): Quaternion {
  const z = new Vector3(...way).normalize(), x = Vector3.Cross(new Vector3(...up), z)
  if (x.lengthSquared() < 1e-6) x.set(1, 0, 0)
  x.normalize()
  return Quaternion.RotationQuaternionFromAxis(x, Vector3.Cross(z, x), z)
}

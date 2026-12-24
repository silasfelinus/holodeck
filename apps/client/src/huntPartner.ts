// The other half of a shared hunt: a colleague from the Department, drawn like
// everything else there. A head, a coat and two gloves go where their owner's are; a
// page has no hands to show, so its gloves hang by the coat until they carry something.
import { Mesh, Quaternion, Vector3 } from '@babylonjs/core'
import type { DynamicTexture, ShaderMaterial } from '@babylonjs/core'
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import type { Pose, Spot } from '../../../packages/finders-keepers/wire.ts'
import { TAG, paintTag } from './huntBoard'

const INK = '#1c1026', CREAM = '#fff1cf', GOLD = '#e8a92e'
/** Red and teal, as on the board: the two sets of everything the Department had left. */
export const KITS = [{ coat: '#d8402f', dark: '#8e2230', skin: '#f3b27c' }, { coat: '#2f9f98', dark: '#1f5f6f', skin: '#a7d08a' }] as const
const ball = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ball', at, size, color, ...more }), box = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'box', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'tube', at, size, color, ...more }), ring = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ring', at, size, color, ...more })
/** The eyes are the origin, and it looks along z. */
const head = (kit: number): Shape[] => {
  const { coat, dark, skin } = KITS[kit]!
  return [
    ball([0, -0.03, -0.08], [0.22, 0.28, 0.23], skin, { sides: 12 }), ...[-1, 1].map(k => ball([k * 0.112, -0.03, -0.08], [0.04, 0.075, 0.05], skin, { sides: 7 })), ball([0, -0.045, 0.045], [0.05, 0.055, 0.07], skin, { sides: 8 }),
    // Issued spectacles, one size.
    ...[-1, 1].flatMap(k => [ring([k * 0.056, 0.005, 0.036], [0.098, 0.014, 1], INK, { turn: [90, 0, 0], sides: 12, bare: true }), ball([k * 0.056, 0.005, 0.026], [0.084, 0.084, 0.022], '#fff8e6', { sides: 10, bare: true }), ball([k * 0.05, 0.0, 0.038], [0.03, 0.036, 0.014], INK, { sides: 8, bare: true })]),
    // The cap, its peak and a badge that says nothing legible.
    tube([0, 0.105, -0.08], [0.235, 0.05, 0.25], dark, { sides: 14 }), tube([0, 0.15, -0.085], [0.27, 0.05, 0.22], coat, { sides: 14 }), box([0, 0.088, 0.065], [0.19, 0.014, 0.1], INK, { turn: [12, 0, 0] }), ball([0, 0.128, 0.046], [0.045, 0.045, 0.02], GOLD, { sides: 8 }),
    ...(kit ? [box([0, -0.112, 0.026], [0.05, 0.03, 0.012], '#fff8e6', { bare: true }), tube([0.125, 0.045, -0.05], [0.012, 0.17, 0.012], GOLD, { turn: [80, 0, 0], sides: 6 }), box([0, -0.092, 0.022], [0.075, 0.012, 0.014], INK, { bare: true })]
      : [ball([-0.036, -0.09, 0.034], [0.085, 0.034, 0.034], '#5b2f2a', { sides: 8, turn: [0, 0, 14] }), ball([0.036, -0.09, 0.034], [0.085, 0.034, 0.034], '#5b2f2a', { sides: 8, turn: [0, 0, -14] })]),
  ]
}
const coat = (kit: number): Shape[] => {
  const { coat: main, dark } = KITS[kit]!
  return [
    tube([0, -0.2, -0.09], [0.1, 0.1, 0.09], KITS[kit]!.skin, { sides: 8 }), tube([0, -0.44, -0.09], [0.36, 0.4, 0.22], main, { sides: 12 }), ball([0, -0.26, -0.09], [0.36, 0.12, 0.2], main, { sides: 12 }), tube([0, -0.63, -0.09], [0.4, 0.05, 0.36], dark, { sides: 12 }),
    box([0, -0.37, 0.045], [0.055, 0.2, 0.012], INK, { turn: [-14, 0, 0] }), ...[-1, 1].map(k => box([k * 0.055, -0.26, 0.018], [0.085, 0.05, 0.02], CREAM, { turn: [-10, 0, k * 28] })), box([-0.1, -0.41, 0.045], [0.075, 0.05, 0.012], CREAM, { turn: [-12, -24, 0] }), box([-0.1, -0.402, 0.053], [0.04, 0.01, 0.008], main, { turn: [-12, -24, 0], bare: true }),
  ]
}
/** Fingers along z, as a hand holds a controller. */
const glove = (kit: number, side: -1 | 1): Shape[] => [
  ball([0, 0, 0], [0.085, 0.06, 0.1], '#fff8e6', { sides: 9 }), ...[-0.028, 0, 0.028].map(x => ball([x, -0.004, 0.058], [0.03, 0.032, 0.06], '#fff8e6', { sides: 6 })), ball([side * -0.046, 0.006, 0.02], [0.03, 0.03, 0.06], '#fff8e6', { sides: 6, turn: [0, side * 24, 0] }), tube([0, 0, -0.062], [0.075, 0.04, 0.085], KITS[kit]!.coat, { turn: [90, 0, 0], sides: 9 }),
]
type Maker = {
  mesh(name: string, shapes: readonly Shape[]): Mesh
  sheet(name: string, width: number, height: number, wide: number): { mesh: Mesh; paint: DynamicTexture; material: ShaderMaterial }
}
const HANGS: Record<'left' | 'right', Vec3> = { left: [-0.23, -0.56, 0.03], right: [0.23, -0.56, 0.03] }
/** Metres from somebody's own eyes at which a colleague's face would only be in the way. */
const TOO_NEAR = 0.42

/** Whether whoever has their head `way` from here is in the way of a look along `past`. */
function stands(past: Vector3, way: Vector3) {
  const flat = past.x * past.x + past.z * past.z, k = (past.x * way.x + past.z * way.z) / flat
  if (!(k > 0)) return false
  const up = past.y * k - way.y
  return up < 0.2 && up > -0.7 && Math.hypot(past.x * k - way.x, past.z * k - way.z) < 0.26
}

export class Partner {
  private kit = -1
  private parts: { head: Mesh; coat: Mesh; left: Mesh; right: Mesh } | null = null
  private readonly tag: ReturnType<Maker['sheet']>
  private pose: Pose | null = null
  private snap = true
  private yaw = 0
  private said = ''
  private readonly make: Maker
  constructor(make: Maker) { this.make = make; this.tag = make.sheet('tag', TAG.width, TAG.height, TAG.wide); this.tag.mesh.setEnabled(false) }
  /** Somebody is there, in this kit and by this name; or nobody. */
  be(who: { kit: number; name: string; here: boolean } | null) {
    if (!who) { this.pose = null; this.hide(); return }
    if (who.kit !== this.kit) {
      this.scrap(); this.kit = who.kit; this.snap = true
      const { make } = this, solid = (name: string, shapes: Shape[]) => { const mesh = make.mesh('colleague-' + name, shapes); mesh.rotationQuaternion = Quaternion.Identity(); mesh.setEnabled(false); return mesh }
      this.parts = { head: solid('head', head(who.kit)), coat: solid('coat', coat(who.kit)), left: solid('left', glove(who.kit, -1)), right: solid('right', glove(who.kit, 1)) }
    }
    const says = who.name + '/' + who.kit
    if (says !== this.said) { this.said = says; paintTag(this.tag.paint.getContext() as unknown as CanvasRenderingContext2D, who.name, KITS[who.kit]!.coat); this.tag.paint.update() }
    if (!who.here) { this.pose = null; this.hide() }
  }
  see(pose: Pose) { if (!this.pose) this.snap = true; this.pose = pose }
  get shown() { return !!this.pose && !!this.parts }
  /** Where their head is now, for whoever wants to look at it. */
  get at(): Vector3 | null { return this.shown ? this.parts!.head.position : null }
  private hide() { for (const mesh of Object.values(this.parts ?? {})) mesh.setEnabled(false); this.tag.mesh.setEnabled(false) }
  /** `past`: which way somebody on a page points at something further off than their colleague, who then steps out of the picture. */
  update(dt: number, eyes: Vector3, past: Vector3 | null) {
    const { pose, parts } = this
    if (!pose || !parts) return
    const k = this.snap ? 1 : 1 - Math.exp(-16 * dt), go = (mesh: Mesh, [at, turn]: Spot) => { mesh.position.addInPlace(new Vector3(...at).subtractInPlace(mesh.position).scaleInPlace(k)); Quaternion.SlerpToRef(mesh.rotationQuaternion!, new Quaternion(...turn), k, mesh.rotationQuaternion!) }
    this.snap = false
    go(parts.head, pose.head)
    // The coat turns with the head, but not at every glance.
    const ahead = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(parts.head.rotationQuaternion!), to = Math.atan2(ahead.x, ahead.z), off = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw))
    if (Math.hypot(ahead.x, ahead.z) > 0.3) this.yaw += Math.abs(off) > 0.5 ? off - Math.sign(off) * 0.5 : off * (1 - Math.exp(-2.5 * dt))
    const turned = Quaternion.RotationAxis(Vector3.UpReadOnly as Vector3, this.yaw)
    parts.coat.position.copyFrom(parts.head.position); parts.coat.rotationQuaternion!.copyFrom(turned)
    for (const side of ['left', 'right'] as const) {
      const spot = pose[side]
      go(parts[side], spot ?? [new Vector3(...HANGS[side]).applyRotationQuaternionInPlace(turned).addInPlace(parts.head.position).asArray() as Vec3, [turned.x, turned.y, turned.z, turned.w]]); parts[side].setEnabled(true)
    }
    const way = parts.head.position.subtract(eyes), near = way.length() < TOO_NEAR || (!!past && stands(past, way))
    parts.head.setEnabled(!near); parts.coat.setEnabled(!near); this.tag.mesh.setEnabled(!near)
    // Without them only a hand that is busy is left to see.
    for (const side of ['left', 'right'] as const) if (near && !pose[side]) parts[side].setEnabled(false)
    if (!near) { const tag = this.tag.mesh; tag.position.copyFrom(parts.head.position); tag.position.y += 0.31; tag.rotation.set(0, Math.atan2(way.x, way.z), 0) }
  }
  private scrap() { if (this.parts) for (const mesh of Object.values(this.parts)) mesh.dispose(); this.parts = null; this.kit = -1 }
  dispose() { this.scrap(); this.tag.mesh.dispose() }
}

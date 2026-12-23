// Two six-shooters for the wasteland's shooting: in a headset one in each hand, on
// the page one to either side of the view. They are there where there is something to
// shoot and nowhere else. Also what flies about: tracers, splinters and the plate
// that says how it goes.
import { MeshBuilder, Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { Camera, DynamicTexture, InstancedMesh, Mesh, Scene, ShaderMaterial } from '@babylonjs/core'
import { castThing } from '../../../packages/wasteland/cast.ts'
import type { Cast, Look, Part, Shape, Vec3 } from '../../../packages/wasteland/cast.ts'
import type { Side } from '../../../packages/wasteland/shootout.ts'
import { WASTE_SPACE } from './spaceLayout'
import { wasteSign } from './wasteMaterials'
import { setType, typeWidth } from './woodType'

export type WasteHand = { side: Side; /** Where the grip is, and which way it points, in the Holodeck's metres. */ at: Vector3; turn: Quaternion; way: Vector3; from: Vector3; trigger: boolean; busy: boolean }
type MeshOf = (cast: Cast, name: string) => Mesh
const SIDES = ['left', 'right'] as const
export const p = (shape: Shape, at: Vec3, size: Vec3, color: string, look: Look = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, ...more })

/** A long-barrelled thing with somebody's initials on it. It points along +z from the hand. */
const GUN: Part[] = [
  p('tube', [0, -0.076, 0.17], [0.024, 0.24, 0.024], '#5d5a62', 'iron', { tip: Math.PI / 2 }), p('box', [0, 0.056, 0.155], [0.008, 0.012, 0.23], '#4a4648', 'iron'), p('box', [0, 0.066, 0.262], [0.006, 0.014, 0.01], '#c9a45a', 'plain'),
  p('tube', [0, 0.005, 0.045], [0.046, 0.066, 0.046], '#77737c', 'iron', { tip: Math.PI / 2 }), p('box', [0, 0, 0.02], [0.03, 0.062, 0.14], '#5d5a62', 'iron'), p('box', [0, 0.05, -0.052], [0.01, 0.034, 0.014], '#4a4648', 'iron', { tip: -0.5 }),
  p('box', [0, -0.108, -0.055], [0.03, 0.125, 0.046], '#7a3a28', 'plank', { tip: 0.32 }), p('ring', [0, -0.02, 0.012], [0.05, 0.007, 0.05], '#4a4648', 'iron', { roll: Math.PI / 2 }),
]
const MUZZLE = new Vector3(0, 0.044, 0.3), FLASH: Part[] = [p('ball', [0, -0.06, 0], [0.12, 0.12, 0.12], '#fff0b4', 'glow'), ...[0, 1, 2, 3, 4].map(i => p('tube', [Math.sin(i * 1.257) * 0.07, Math.cos(i * 1.257) * 0.07 - 0.08, 0.02], [0.07, 0.16, 0.03], i % 2 ? '#ffb52e' : '#ff7a2b', 'glow', { top: 0.05, roll: -i * 1.257 })), p('tube', [0, -0.05, 0.13], [0.08, 0.26, 0.08], '#ffd45a', 'glow', { top: 0.05, tip: Math.PI / 2 })]

const CHIPS = { bone: '#eadfc4', wood: '#a5835f', slime: '#b4ec1e', fire: '#ff9a2b', dust: '#c8743c' } as const
export type Chip = keyof typeof CHIPS
type Bit = { mesh: InstancedMesh; way: Vector3; spin: Vector3; left: number; big: number }

/** Without the ink round its edges: too small for any, or stretched. */
export const bare = (cast: Cast): Cast => ({ ...cast, rims: cast.rims.map(() => 0) })
/** Splinters, and the lines that shots leave: a few of each, used again and again. */
export class Splinters {
  private readonly bits: Record<Chip, Bit[]> = { bone: [], wood: [], slime: [], fire: [], dust: [] }
  private readonly lines: { mesh: InstancedMesh; left: number }[] = []
  private readonly next: Record<string, number> = {}
  constructor(meshOf: MeshOf, root: TransformNode, private readonly still: boolean) {
    const spare = (mesh: Mesh) => { mesh.isVisible = false; mesh.metadata = { seenFrom: 90 }; return mesh }
    const like = (source: Mesh, i: number) => { const one = source.createInstance(source.name + i); one.parent = root; one.isPickable = false; one.metadata = { seenFrom: 90 }; one.setEnabled(false); return one }
    for (const kind of Object.keys(CHIPS) as Chip[]) {
      const source = spare(meshOf(bare(castThing('chip-' + kind, [p('box', [0, -0.5, 0], [1, 1, 1], CHIPS[kind], kind === 'slime' || kind === 'fire' ? 'glow' : 'plain')])), 'waste-chip-' + kind))
      for (let i = 0; i < 12; i++) this.bits[kind].push({ mesh: like(source, i), way: Vector3.Zero(), spin: Vector3.Zero(), left: 0, big: 0.05 })
    }
    const line = spare(meshOf(bare(castThing('tracer', [p('box', [0, -0.5, 0.5], [1, 1, 1], '#ffe9a0', 'glow')])), 'waste-tracer'))
    for (let i = 0; i < 4; i++) this.lines.push({ mesh: like(line, i), left: 0 })
  }
  private turn<T>(name: string, list: readonly T[]): T { const i = this.next[name] = ((this.next[name] ?? -1) + 1) % list.length; return list[i]! }
  burst(kind: Chip, at: Vec3, many: number, hard = 2.4, big = 0.07) {
    for (let i = 0; i < Math.min(12, this.still ? Math.ceil(many / 2) : many); i++) {
      const bit = this.turn(kind, this.bits[kind]), a = Math.random() * Math.PI * 2, out = hard * (0.3 + Math.random() * 0.7)
      bit.mesh.position.set(...at); bit.way.set(Math.sin(a) * out, hard * (0.4 + Math.random() * 0.9), Math.cos(a) * out); bit.spin.set(Math.random() * 12, Math.random() * 12, 0); bit.left = 0.45 + Math.random() * 0.4; bit.big = big * (0.5 + Math.random()); bit.mesh.setEnabled(true)
    }
  }
  line(from: Vector3, to: Vec3) {
    const one = this.turn('line', this.lines), way = new Vector3(...to).subtractInPlace(from), long = way.length()
    if (long < 0.3) return
    one.mesh.position.copyFrom(from); one.mesh.rotation.set(-Math.asin(way.y / long), Math.atan2(way.x, way.z), 0); one.mesh.scaling.set(0.014, 0.014, long); one.left = 0.07; one.mesh.setEnabled(true)
  }
  update(dt: number) {
    for (const list of Object.values(this.bits)) for (const bit of list) if (bit.left > 0) {
      bit.left -= dt; bit.way.y -= 9 * dt; bit.mesh.position.addInPlaceFromFloats(bit.way.x * dt, bit.way.y * dt, bit.way.z * dt)
      if (bit.mesh.position.y < 0.03) { bit.mesh.position.y = 0.03; bit.way.scaleInPlace(0.3) }
      bit.mesh.rotation.addInPlaceFromFloats(bit.spin.x * dt, bit.spin.y * dt, 0); bit.mesh.scaling.setAll(bit.big * Math.min(1, bit.left * 4)); if (bit.left <= 0) bit.mesh.setEnabled(false)
    }
    for (const one of this.lines) if (one.left > 0 && (one.left -= dt) <= 0) one.mesh.setEnabled(false)
  }
}

export class WasteGuns {
  private readonly hands: Record<Side, { root: TransformNode; kick: TransformNode; flash: Mesh; back: number; lit: number; held: boolean }>
  drawn = false
  constructor(scene: Scene, root: TransformNode, meshOf: MeshOf) {
    this.hands = Object.fromEntries(SIDES.map(side => {
      const hand = new TransformNode('waste-gun-' + side, scene), kick = new TransformNode('waste-kick-' + side, scene), gun = meshOf(castThing('gun', GUN), 'waste-six-' + side), flash = meshOf(bare(castThing('flash', FLASH)), 'waste-flash-' + side)
      hand.parent = root; kick.parent = hand; gun.parent = kick; flash.parent = kick; flash.position.copyFrom(MUZZLE); flash.setEnabled(false); gun.metadata = flash.metadata = { seenFrom: 60 }; hand.rotationQuaternion = Quaternion.Identity(); hand.setEnabled(false)
      return [side, { root: hand, kick, flash, back: 0, lit: 0, held: false }]
    })) as unknown as WasteGuns['hands']
  }
  node(side: Side) { return this.hands[side].root }
  holds(side: Side) { return this.drawn && this.hands[side].held }
  /** Where the end of the barrel is, in the town's metres. */
  muzzle(side: Side): Vector3 { const { kick } = this.hands[side]; return Vector3.TransformCoordinates(MUZZLE, kick.computeWorldMatrix(true)).subtractFromFloats(...WASTE_SPACE.origin) }
  shot(side: Side) { const hand = this.hands[side]; hand.back = 1; hand.lit = 0.05; hand.flash.rotation.z = Math.random() * 6; hand.flash.setEnabled(true) }
  /** In the hands of whoever has any; on the page beside what they see. */
  update(dt: number, armed: boolean, hands: readonly WasteHand[], camera: Camera | null, immersive: boolean, down: Readonly<Record<Side, boolean>>) {
    this.drawn = armed
    for (const side of SIDES) {
      const own = this.hands[side], hand = hands.find(h => h.side === side)
      own.held = immersive ? !!hand && !hand.busy : !!camera
      own.root.setEnabled(armed && own.held)
      if (!armed || !own.held) continue
      const { root } = own, o = WASTE_SPACE.origin
      if (immersive) { root.position.set(hand!.at.x - o[0], hand!.at.y - o[1], hand!.at.z - o[2]); root.rotationQuaternion!.copyFrom(hand!.turn) }
      else {
        const s = side === 'left' ? -1 : 1, eye = camera!.globalPosition, look = camera!.absoluteRotation
        const off = new Vector3(s * 0.21, -0.1 - 0.2 * Math.tan(camera!.fov / 2) - (down[side] ? 0.08 : 0), 0.52).rotateByQuaternionToRef(look, new Vector3())
        root.position.set(eye.x + off.x - o[0], eye.y + off.y - o[1], eye.z + off.z - o[2]); look.multiplyToRef(Quaternion.RotationYawPitchRoll(-s * 0.05, down[side] ? 0.9 : -0.02, -s * 0.06), root.rotationQuaternion!)
      }
      own.back = Math.max(0, own.back - dt * 6.5); own.kick.rotation.x = -0.5 * own.back * own.back; own.kick.position.z = -0.05 * own.back
      if (own.lit > 0 && (own.lit -= dt) <= 0) own.flash.setEnabled(false)
    }
  }
  away() { this.drawn = false; for (const side of SIDES) this.hands[side].root.setEnabled(false) }
}

type Ctx = CanvasRenderingContext2D
/** A board with a line or two on it that changes: over the street, or by a gun. */
export class WastePlate {
  readonly mesh: Mesh
  private last = ''
  constructor(name: string, private readonly texture: DynamicTexture, scene: Scene, parent: TransformNode, readonly width: number, eyed: ShaderMaterial[]) {
    const { width: w, height: h } = texture.getSize(), material = wasteSign(scene)
    this.mesh = MeshBuilder.CreatePlane('waste-plate-' + name, { width, height: width * h / w }, scene); this.mesh.parent = parent; this.mesh.isPickable = false; this.mesh.metadata = { seenFrom: 90, after: 8e6 }
    material.setTexture('sheet', texture); this.mesh.material = material; this.mesh.setVerticesData('lights', new Array<number>(16).fill(0.8), false, 4); eyed.push(material); this.mesh.setEnabled(false)
  }
  /** Draws only when `key` has changed. */
  draw(key: string, paint: (c: Ctx, w: number, h: number) => void) {
    if (key === this.last) return
    this.last = key
    const { width: w, height: h } = this.texture.getSize(), c = this.texture.getContext() as unknown as Ctx
    c.clearRect(0, 0, w, h); c.save(); paint(c, w, h); c.restore(); this.texture.update(true)
  }
  /** Turned to whoever reads it. */
  face(at: Vec3, here: Vec3) { this.mesh.position.set(...at); this.mesh.rotation.set(0, Math.atan2(at[0] - here[0], at[2] - here[2]), 0) }
}
/** A plank with torn ends, to write on. */
export function board(c: Ctx, w: number, h: number, color = '#4a2a22', edge = '#c9a45a') {
  c.beginPath(); c.moveTo(14, 10); c.lineTo(w - 10, 6); c.lineTo(w - 18, h * 0.5); c.lineTo(w - 6, h - 12); c.lineTo(10, h - 6); c.lineTo(20, h * 0.45); c.closePath(); c.fillStyle = color; c.fill(); c.lineWidth = 9; c.strokeStyle = '#170f12'; c.stroke()
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3; for (let y = h * 0.28; y < h - 14; y += h * 0.27) { c.beginPath(); c.moveTo(24, y); c.lineTo(w - 24, y + 3); c.stroke() }
  c.lineWidth = 3; c.strokeStyle = edge; c.strokeRect(28, 20, w - 58, h - 40)
}
/** A line in wood type, as wide as there is room for, in the middle of `x`. */
export function centred(c: Ctx, text: string, x: number, y: number, high: number, room: number, color: string) {
  const own = typeWidth(text) * high, squeeze = Math.min(1, room / own)
  c.fillStyle = color; setType(c, text, x - own * squeeze / 2, y, high, squeeze)
}
export function heart(c: Ctx, x: number, y: number, r: number, full: boolean) {
  c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.9, y - r * 1.25, x, y - r * 0.35); c.bezierCurveTo(x + r * 0.9, y - r * 1.25, x + r * 1.7, y - r * 0.1, x, y + r); c.closePath()
  c.fillStyle = full ? '#e0442c' : 'rgba(20,10,12,.6)'; c.fill(); c.lineWidth = r * 0.22; c.strokeStyle = '#170f12'; c.stroke()
}

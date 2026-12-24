// The fame meter on the left wrist (owner direction 2026-12-24: "I still have no idea
// why my left arm pulses but it looks like it should be interactive but isn't"): a
// round button that shows the big power it starts, how much of its charge there is,
// and what to do about it. A finger of the other hand presses it, and so does that
// hand's pointer. X held does the same.
import { DynamicTexture, Mesh, Quaternion, Vector3, VertexData } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Ray, Scene, TransformNode } from '@babylonjs/core'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { Touch } from '../../../packages/superfamous/touch.ts'
import { pointing } from './cityGiant'
import { paperMaterial } from './cityShaders'
import { PowerPictures } from './powerPictures'
import type { PowerId } from './powersTablet.ts'

/** Metres on the visitor's own wrist. */
const METER = { radius: 0.044, back: 0.1, above: 0.082, far: 1.3 }
const SHEET = 256, NAMES = 'Impact, "Arial Narrow Bold", sans-serif'
export type MeterState = { id: PowerId; word: string; color: string; charge: number; ready: boolean; on: boolean; /** Seconds left, or null when it does not run out. */ left: number | null }
/** What it says: a big word and a small one. */
export function meterWords({ word, charge, ready, on, left }: MeterState): [big: string, small: string] {
  if (on) return ['STOP', left === null ? word : `${Math.ceil(left)} s left`]
  return ready ? [word, 'TOUCH ME'] : [`${Math.floor(charge * 100)}%`, 'FAME']
}
export class FameMeter {
  readonly button: Mesh
  private readonly cuff: AbstractMesh
  private readonly halo: AbstractMesh
  private readonly texture: DynamicTexture
  private readonly pictures = new PowerPictures()
  private readonly touch = new Touch()
  private drawn = ''
  private swell = 1
  private pointed = -9
  /** Whether this visitor has ever used it: until then it asks for attention. */
  known = false
  constructor(scene: Scene, root: TransformNode, thing: (name: string, parts: readonly Part[], count: number) => AbstractMesh[], private readonly ids: readonly PowerId[]) {
    const p = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
    // Ten times too large, for the sake of its corners, and drawn that much smaller. The arm runs along y.
    this.cuff = thing('meter-cuff', [p('turned', [0, -0.3, 0], [0.86, 0.6, 0.86], '#2a1a3a', 'plate', { outline: [[0.92, 0], [1, 0.12], [1, 0.88], [0.92, 1]] }), p('ring', [0, 0.16, 0], [0.92, 0.07, 0], '#b4ec1e', 'glow'), p('ring', [0, -0.23, 0], [0.92, 0.07, 0], '#ff3f9a', 'glow')], 1)[0]!
    this.halo = thing('meter-halo', [p('ring', [0, 5, 0], [9.6, 0.5, 0], '#ffd23f', 'glow', { tip: Math.PI / 2 })], 1)[0]!
    this.texture = new DynamicTexture('city-meter', { width: SHEET, height: SHEET }, scene, true)
    this.texture.anisotropicFilteringLevel = 4
    const mesh = this.button = new Mesh('city-meter', scene), data = new VertexData(), around = 28, positions = [0, 0, 0], uvs = [0.5, 0.5], indices: number[] = []
    for (let i = 0; i < around; i++) { const a = i / around * Math.PI * 2, x = Math.sin(a), y = Math.cos(a); positions.push(x * METER.radius, y * METER.radius, 0); uvs.push(0.5 + x / 2, 0.5 + y / 2); indices.push(0, 1 + i, 1 + (i + 1) % around) }
    data.positions = positions; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
    const material = paperMaterial(scene, 'meter'); material.setTexture('picture', this.texture); material.setVector2('shift', { x: 0, y: 0 } as never); material.backFaceCulling = false
    mesh.material = material; mesh.parent = root; mesh.isPickable = true
    this.hide()
  }
  get shown() { return this.button.isEnabled(false) }
  hide() { for (const mesh of [this.button, this.cuff, this.halo]) if (mesh.isEnabled(false)) mesh.setEnabled(false); this.touch.forget() }
  /**
   * One frame, in the city's metres: `wrist` is the hand it is worn on, `finger` the other
   * hand's fingertip and `busy` whether that hand is doing something else. True when pressed.
   */
  step(state: MeterState, wrist: { at: Vec3; way: Vec3; size: number }, eyes: Vec3, finger: Vec3 | null, busy: boolean, seconds: number, now: number): boolean {
    const { at, way, size: s } = wrist
    this.pictures.start(this.ids)
    this.draw(state)
    const arm: Vec3 = [at[0] - way[0] * METER.back * s, at[1] - way[1] * METER.back * s, at[2] - way[2] * METER.back * s], place: Vec3 = [arm[0], arm[1] + METER.above * s, arm[2]]
    const turn = pointing([place[0] - eyes[0], place[1] - eyes[1], place[2] - eyes[2]], [0, 1, 0])
    const far = finger ? Math.hypot(finger[0] - place[0], finger[1] - place[1], finger[2] - place[2]) / s : null, near = far !== null && far < 0.16 && !busy || now - this.pointed < 0.1
    this.swell += ((near ? 1.22 : 1) - this.swell) * (1 - Math.exp(-seconds * 14))
    for (const mesh of [this.button, this.cuff, this.halo]) if (!mesh.isEnabled(false)) mesh.setEnabled(true)
    this.button.position.set(...place); this.button.rotationQuaternion = turn; this.button.scaling.setAll(s * this.swell)
    // Full and never tried, the ring round it opens and closes; once they know what it is, it keeps still.
    const beat = state.on || (state.ready && !this.known) ? 1.06 + Math.sin(now * (state.on ? 9 : 4)) * 0.06 : 1
    const middle = Vector3.UpReadOnly.applyRotationQuaternion(turn).scaleInPlace(-5.25 * s * this.swell * 0.01 * beat)
    this.halo.position.set(place[0] + middle.x, place[1] + middle.y, place[2] + middle.z); this.halo.rotationQuaternion = turn; this.halo.scaling.setAll(s * this.swell * 0.01 * beat)
    if (this.halo.isEnabled(false) !== (state.ready || state.on)) this.halo.setEnabled(state.ready || state.on)
    this.cuff.position.set(...arm); this.cuff.scaling.setAll(s * 0.1)
    this.cuff.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, new Vector3(...way), this.cuff.rotationQuaternion ?? new Quaternion())
    return this.touch.step(far, busy)
  }
  /** Whether a pointer is on it, from near enough to mean it. */
  aim(ray: Ray, now: number): PickingInfo | null {
    if (!this.shown) return null
    this.button.computeWorldMatrix(true)
    const hit = ray.intersectsMesh(this.button as never)
    if (!hit.hit || hit.distance > METER.far) return null
    hit.pickedMesh ??= this.button; this.pointed = now
    return hit
  }
  private draw(state: MeterState) {
    const [big, small] = meterWords(state), shows = state.on ? state.left === null ? 1 : state.left / 35 : state.ready ? 1 : state.charge, key = [state.id, big, small, Math.round(shows * 40), this.pictures.revision].join('|')
    if (key === this.drawn) return
    this.drawn = key
    const c = this.texture.getContext() as CanvasRenderingContext2D, half = SHEET / 2, picture = this.pictures.get(state.id)
    c.fillStyle = '#170f24'; c.fillRect(0, 0, SHEET, SHEET)
    if (picture) { const scale = SHEET / picture.width; c.globalAlpha = state.ready || state.on ? 1 : 0.4; c.drawImage(picture, 0, -10, SHEET, picture.height * scale); c.globalAlpha = 1 }
    else { const shade = c.createLinearGradient(0, 0, 0, SHEET); shade.addColorStop(0, state.color); shade.addColorStop(0.7, '#170f24'); c.fillStyle = shade; c.fillRect(0, 0, SHEET, SHEET) }
    c.fillStyle = 'rgba(12, 8, 18, 0.86)'; c.fillRect(0, 142, SHEET, 114)
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'
    c.fillStyle = state.on ? '#ff6a8a' : state.ready ? '#ffffff' : '#ffd23f'; c.font = `64px ${NAMES}`; c.fillText(big, half, 196, 196)
    c.fillStyle = state.ready && !state.on ? '#b4ec1e' : '#ffffff'; c.font = `30px ${NAMES}`; c.fillText(small, half, 229, 120)
    c.lineWidth = 20; c.strokeStyle = '#2c2338'; c.beginPath(); c.arc(half, half, 117, 0, Math.PI * 2); c.stroke()
    c.strokeStyle = state.on ? '#ff3f7a' : state.ready ? '#ffd23f' : '#ff9a3b'; c.beginPath(); c.arc(half, half, 117, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, shows)); c.stroke()
    this.texture.update(true)
  }
  dispose() { this.pictures.dispose(); this.texture.dispose() }
}

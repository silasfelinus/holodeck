// The little plate over a weapon: hearts, wave and score while there is a horde, the
// special's meter, and what to press when an item is new in the hand.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { Camera, Mesh, Scene, Vector3 } from '@babylonjs/core'

export type PlateView = {
  name: string; color: string
  special: { name: string; charge: number } | null
  horde: { hearts: number; most: number; wave: number; score: number; combo: number } | null
  /** Said large in place of the rest. */
  over: { wave: number; score: number; place: number | null; who: string } | null
  help: readonly string[] | null
}
const WIDE = 640, HIGH = 208
type Ctx = CanvasRenderingContext2D
const heart = (c: Ctx, x: number, y: number, r: number, full: boolean) => { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.2, x, y + r); c.fillStyle = full ? '#ff4158' : '#3a2a44'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#140a1e'; c.stroke() }
const nth = (n: number) => n === 1 ? 'Best yet!' : n === 2 ? '2nd best' : n === 3 ? '3rd best' : n + 'th best'

export class ToyPlate {
  readonly mesh: Mesh
  private readonly texture: DynamicTexture
  private last = ''
  constructor(scene: Scene) {
    const texture = this.texture = new DynamicTexture('toy-plate', { width: WIDE, height: HIGH }, scene, true)
    texture.hasAlpha = true
    const m = new StandardMaterial('toy-plate', scene)
    m.diffuseTexture = texture; m.emissiveTexture = texture; m.emissiveColor = Color3.White(); m.disableLighting = true; m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = false; m.fogEnabled = false
    this.mesh = MeshBuilder.CreatePlane('toy-plate', { width: 0.3, height: 0.3 * HIGH / WIDE }, scene)
    this.mesh.material = m; this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true; this.mesh.setEnabled(false)
  }
  /** Over this place, turned to whoever looks; or none. */
  show(view: PlateView | null, at: Vector3, eyes: Camera | null, scale = 1) {
    this.mesh.setEnabled(!!view && !!eyes)
    if (!view || !eyes) return
    const { mesh } = this, eye = eyes.globalPosition
    mesh.position.copyFrom(at); mesh.scaling.setAll(scale)
    const x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z
    mesh.rotation.set(-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z), 0)
    const key = JSON.stringify([view.name, view.special && [view.special.name, Math.round(view.special.charge * 24)], view.horde, view.over, view.help])
    if (key === this.last) return
    this.last = key
    this.draw(view)
  }
  private draw({ name, color, special, horde, over, help }: PlateView) {
    const { texture } = this, c = texture.getContext() as Ctx
    c.clearRect(0, 0, WIDE, HIGH)
    c.beginPath(); c.moveTo(14, 20); c.lineTo(WIDE - 8, 8); c.lineTo(WIDE - 18, HIGH - 12); c.lineTo(8, HIGH - 6); c.closePath()
    c.fillStyle = 'rgba(26, 15, 38, 0.92)'; c.fill(); c.lineWidth = 7; c.strokeStyle = color; c.stroke()
    c.textBaseline = 'middle'; c.textAlign = 'left'
    const say = (text: string, x: number, y: number, high: number, tone = '#ffffff', room = 580, align: CanvasTextAlign = 'left') => { c.textAlign = align; c.font = `italic 900 ${high}px "Arial Black", Impact, sans-serif`; c.lineWidth = 6; c.strokeStyle = '#140a1e'; c.strokeText(text, x, y, room); c.fillStyle = tone; c.fillText(text, x, y, room) }
    if (over) {
      say(over.place ? nth(over.place) : 'They had you for lunch', WIDE / 2, 56, 46, over.place ? '#ffe14a' : '#ff8a7a', 580, 'center')
      say(over.score.toLocaleString('en-US'), WIDE / 2, 116, 58, '#ffffff', 580, 'center')
      say(`Wave ${over.wave} · ${over.who}`, WIDE / 2, 168, 30, '#cbb8dc', 580, 'center')
    } else if (horde) {
      for (let i = 0; i < horde.most; i++) heart(c, 52 + i * 48, 54, 18, i < horde.hearts)
      say('Wave ' + horde.wave, WIDE - 32, 54, 34, '#7dfff2', 260, 'right')
      say(horde.score.toLocaleString('en-US'), 30, 112, 54, '#ffffff', 380)
      if (horde.combo > 1) say('×' + horde.combo, WIDE - 32, 112, 44, '#ffe14a', 180, 'right')
    } else if (help) { say(name, 30, 48, 36, '#ffffff', 580); help.slice(0, 2).forEach((line, i) => say(line, 30, 92 + i * 36, 25, '#e6d6f2', 580)) }
    if (!over && special) {
      const y = 158, full = special.charge >= 1
      c.fillStyle = '#3a2a44'; c.fillRect(30, y, WIDE - 64, 24); c.fillStyle = full ? '#ffd23f' : color; c.fillRect(30, y, (WIDE - 64) * Math.min(1, special.charge), 24); c.lineWidth = 4; c.strokeStyle = '#140a1e'; c.strokeRect(30, y, WIDE - 64, 24)
      say(full ? special.name + ' is ready' : special.name, WIDE / 2, y + 12, 20, '#ffffff', 540, 'center')
    }
    texture.update(true)
  }
  dispose() { this.mesh.dispose(false, true); this.texture.dispose() }
}

// Word of a WizBattle match somebody has opened, for whoever is elsewhere in the
// room: a button over the picture on the page, and in a headset a card that
// hangs in front of them for a while, to point at and pull. Either leads
// straight to the match. Nothing moves until somebody presses it.
import { DynamicTexture, Mesh, MeshBuilder, Texture, Vector3 } from '@babylonjs/core'
import type { Ray, Scene, ShaderMaterial } from '@babylonjs/core'
import type { TableCard } from '../../../packages/wizbattle/wire.ts'
import { TimedCard } from './timedCard'
import { INVITE, paintInvite } from './wizHud'
import { paperMaterial } from './wizShaders'

const SECONDS = 25
export class WizInvite {
  private readonly known = new Set<string>()
  private open: TableCard | null = null
  private readonly card = new TimedCard()
  private made: { mesh: Mesh; texture: DynamicTexture; paint: ShaderMaterial } | null = null
  private place = false
  constructor(private readonly scene: Scene, private readonly button: HTMLButtonElement, private readonly go: (table: string) => void) {
    button.addEventListener('click', () => this.accept())
  }
  /** The matches open in this room just now; null when there is no room. */
  heard(tables: readonly TableCard[] | null) {
    const fresh = (tables ?? []).find(t => !this.known.has(t.id) && !t.full)
    this.known.clear()
    for (const t of tables ?? []) this.known.add(t.id)
    this.open = fresh ?? (tables ?? []).find(t => t.id === this.open?.id && !t.full) ?? null
    if (fresh) { this.card.show(SECONDS); this.place = true }
    if (!this.open) this.card.hide()
  }
  private accept() { const { open } = this; if (!open) return; this.card.hide(); this.go(open.id) }
  /** Every frame. `busy` is wherever nobody wants to be asked: in WizBattle already, or in the middle of a workout. */
  update(eye: Vector3 | null | undefined, ahead: Vector3 | undefined, immersive: boolean, busy: boolean) {
    const text = this.open && !busy && !immersive ? this.open.host + ' opened a WizBattle match. Join' : ''
    if (this.button.textContent !== text) { this.button.textContent = text; this.button.hidden = !text }
    this.card.expire()
    const on = immersive && !busy && this.card.shown && !!eye && !!ahead
    if (!on) { this.made?.mesh.setEnabled(false); return }
    if (!this.made) {
      const texture = new DynamicTexture('wiz-invite', INVITE, this.scene, true), paint = paperMaterial(this.scene, 'invite'), mesh = MeshBuilder.CreatePlane('wiz-invite', { width: 0.7, height: 0.7 * INVITE.height / INVITE.width }, this.scene)
      texture.hasAlpha = true; texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
      paint.setTexture('picture', texture); mesh.material = paint; mesh.isPickable = false; mesh.renderingGroupId = 1
      this.made = { mesh, texture, paint }
    }
    const { mesh, texture } = this.made
    if (this.place) {
      this.place = false
      const l = Math.hypot(ahead.x, ahead.z) || 1
      mesh.position.set(eye.x + ahead.x / l * 1.15, eye.y - 0.22, eye.z + ahead.z / l * 1.15)
      paintInvite(texture.getContext() as CanvasRenderingContext2D, this.open!.host); texture.update(true)
    }
    const dx = mesh.position.x - eye.x, dy = mesh.position.y - eye.y, dz = mesh.position.z - eye.z
    mesh.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0)
    mesh.setEnabled(true)
  }
  /** A pull of the trigger: true when it was meant for the card. */
  pickRay(ray: Ray) {
    const { made } = this
    if (!made?.mesh.isEnabled() || !ray.intersectsMesh(made.mesh).hit) return false
    this.accept()
    return true
  }
  dispose() { this.made?.mesh.dispose(); this.made?.texture.dispose(); this.made?.paint.dispose() }
}

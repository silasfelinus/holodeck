// Word of something somebody has opened to play together, a WizBattle match or a
// hunt, for whoever is elsewhere in the room: a button over the picture on the
// page, and in a headset a card that hangs in front of them for a while, to point
// at and pull. Either leads straight there. Nothing moves until somebody presses it.
import { DynamicTexture, Mesh, MeshBuilder, Texture, Vector3 } from '@babylonjs/core'
import type { Material, Ray, Scene } from '@babylonjs/core'
import { TimedCard } from './timedCard'

const SECONDS = 25
type Open = { id: string; full: boolean }
export type InviteLook<T> = {
  name: string
  /** What the button on the page says. */
  words(open: T): string
  card: { width: number; height: number }
  paint(ctx: CanvasRenderingContext2D, open: T): void
  /** What shows the card's picture. */
  material(scene: Scene, picture: DynamicTexture): Material
  /** Metres it hangs lower than another card that may be there. */
  lower?: number
}
export class GameInvite<T extends Open> {
  private readonly known = new Set<string>()
  private open: T | null = null
  private readonly card = new TimedCard()
  private made: { mesh: Mesh; texture: DynamicTexture; paint: Material } | null = null
  private place = false
  constructor(private readonly scene: Scene, private readonly button: HTMLButtonElement, private readonly look: InviteLook<T>, private readonly go: (open: T) => void) {
    button.addEventListener('click', () => this.accept())
  }
  /** What is open in this room just now; null when there is no room. */
  heard(tables: readonly T[] | null) {
    const fresh = (tables ?? []).find(t => !this.known.has(t.id) && !t.full)
    this.known.clear()
    for (const t of tables ?? []) this.known.add(t.id)
    this.open = fresh ?? (tables ?? []).find(t => t.id === this.open?.id && !t.full) ?? null
    if (fresh) { this.card.show(SECONDS); this.place = true }
    if (!this.open) this.card.hide()
  }
  private accept() { const { open } = this; if (!open) return; this.card.hide(); this.go(open) }
  /** Every frame. `busy` is wherever nobody wants to be asked: in a game already, or in the middle of a workout. */
  update(eye: Vector3 | null | undefined, ahead: Vector3 | undefined, immersive: boolean, busy: boolean) {
    const text = this.open && !busy && !immersive ? this.look.words(this.open) : ''
    if (this.button.textContent !== text) { this.button.textContent = text; this.button.hidden = !text }
    this.card.expire()
    const on = immersive && !busy && this.card.shown && !!eye && !!ahead
    if (!on) { this.made?.mesh.setEnabled(false); return }
    if (!this.made) {
      const { name, card } = this.look, texture = new DynamicTexture(name, card, this.scene, true), paint = this.look.material(this.scene, texture), mesh = MeshBuilder.CreatePlane(name, { width: 0.7, height: 0.7 * card.height / card.width }, this.scene)
      texture.hasAlpha = true; texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
      mesh.material = paint; mesh.isPickable = false; mesh.renderingGroupId = 1
      this.made = { mesh, texture, paint }
    }
    const { mesh, texture } = this.made
    if (this.place) {
      this.place = false
      const l = Math.hypot(ahead.x, ahead.z) || 1
      mesh.position.set(eye.x + ahead.x / l * 1.15, eye.y - 0.22 - (this.look.lower ?? 0), eye.z + ahead.z / l * 1.15)
      this.look.paint(texture.getContext() as CanvasRenderingContext2D, this.open!); texture.update(true)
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

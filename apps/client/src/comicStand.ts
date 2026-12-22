// An open comic: one large page standing in front of the reader, apart from
// the cinema screen, whose wide picture leaves a tall page too small to read.
// It stays where it was opened until the reader has walked away from it.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Texture } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Ray, Scene, Vector3 } from '@babylonjs/core'
import { COMIC, FOOT, FOOT_BUTTONS, comicPose, footAction, pageMetres, pagePixels, PageStick, pageSide } from './comicLayout'
import type { ComicAction } from './comicLayout'
import { fitText, roundBox } from './libraryTileDraw'

/** The page to show; `picture` is missing while the next one is on its way. */
export type ComicView = { key: string; title: string; page: number; count: number; previous: boolean; next: boolean
  picture?: { source: HTMLImageElement; width: number; height: number; revision: number } }

export class ComicStand {
  private page: AbstractMesh
  private foot: AbstractMesh
  private surface: StandardMaterial
  private texture?: DynamicTexture
  private bar: DynamicTexture
  private at?: { x: number; z: number }
  private key = ''
  private revision = -1
  private drawn = ''
  private sticks = { left: new PageStick(), right: new PageStick() }
  private readonly act: (action: ComicAction) => void

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, act: (action: ComicAction) => void) {
    this.act = act
    const plain = (name: string) => {
      const material = new StandardMaterial(name, scene)
      material.disableLighting = true; material.backFaceCulling = false
      material.emissiveColor = material.diffuseColor = material.specularColor = Color3.Black()
      return material
    }
    this.surface = plain('comic-page')
    this.page = MeshBuilder.CreatePlane('comic-page', { size: 1 }, scene)
    this.page.material = this.surface
    this.foot = MeshBuilder.CreatePlane('comic-foot', { width: FOOT.width / FOOT.height * COMIC.foot, height: COMIC.foot }, scene)
    this.bar = new DynamicTexture('comic-foot', { width: FOOT.width, height: FOOT.height }, scene, true)
    const footing = plain('comic-foot')
    footing.emissiveTexture = this.bar
    this.foot.material = footing
    for (const mesh of [this.page, this.foot]) { mesh.isPickable = true; mesh.setEnabled(false) }
  }

  get open() { return this.page.isEnabled() }

  update(view: ComicView | undefined, eyes: () => { head: Vector3; ahead: Vector3; floor: number } | undefined) {
    if (!view) {
      if (this.key) { this.key = ''; this.revision = -1; this.drawn = ''; this.at = undefined; this.page.setEnabled(false); this.foot.setEnabled(false); this.surface.emissiveTexture = null; this.texture?.dispose(); this.texture = undefined; delete this.canvas.dataset.comicPage; delete this.canvas.dataset.comicNext }
      return
    }
    const fresh = view.key !== this.key, { picture } = view
    if (picture && (fresh || picture.revision !== this.revision)) {
      const viewer = eyes()
      if (!viewer || !this.paint(picture)) return
      if (fresh || !this.at || Math.hypot(viewer.head.x - this.at.x, viewer.head.z - this.at.z) > COMIC.leftBehind) this.place(viewer)
      this.key = view.key; this.revision = picture.revision
      const size = pageMetres(picture.width, picture.height)
      this.page.scaling.set(size.width, size.height, 1)
      this.page.setEnabled(true); this.foot.setEnabled(true)
      // For the browser smoke: the page on show, and a point on the half that turns on.
      const { x, y, z } = this.page.position, yaw = this.page.rotation.y, side = size.width / 4
      this.canvas.dataset.comicPage = view.page + '/' + view.count
      this.canvas.dataset.comicNext = [x + Math.cos(yaw) * side, y, z - Math.sin(yaw) * side].map(n => n.toFixed(3)).join()
    }
    if (this.open) this.label(view)
  }

  private place({ head, ahead, floor }: { head: Vector3; ahead: Vector3; floor: number }) {
    const { position: [x, y, z], yaw } = comicPose([head.x, head.y, head.z], [ahead.x, ahead.z], floor)
    this.page.position.set(x, y, z); this.page.rotation.set(0, yaw, 0)
    this.foot.position.set(x, y - COMIC.tall / 2 - COMIC.gap - COMIC.foot / 2, z); this.foot.rotation.set(0, yaw, 0)
    this.at = { x: head.x, z: head.z }
  }

  private paint(picture: NonNullable<ComicView['picture']>) {
    const { width, height } = pagePixels(picture.width, picture.height)
    const held = this.texture?.getSize()
    if (!this.texture || held?.width !== width || held.height !== height) {
      this.texture?.dispose()
      // Smaller copies of the page keep its lettering still while the reader's head moves.
      this.texture = new DynamicTexture('comic-page', { width, height }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE)
      this.texture.anisotropicFilteringLevel = 4
      this.surface.emissiveTexture = this.texture
    }
    try {
      const ctx = this.texture.getContext()
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height)
      ctx.drawImage(picture.source, 0, 0, width, height)
      this.texture.update()
      return true
    } catch { return false }
  }

  private label(view: ComicView) {
    const drawn = JSON.stringify([view.title, view.page, view.count, view.previous, view.next, !!view.picture])
    if (drawn === this.drawn) return
    this.drawn = drawn
    const ctx = this.bar.getContext() as unknown as CanvasRenderingContext2D, face = 'px system-ui, sans-serif'
    ctx.fillStyle = '#120d1e'; ctx.fillRect(0, 0, FOOT.width, FOOT.height)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    for (const [action, label, live] of [['previous', '◀ Back', view.previous], ['next', 'Next ▶', view.next], ['close', 'Close', true]] as const) {
      const { x, width } = FOOT_BUTTONS[action]
      roundBox(ctx, { x, y: 14, width, height: FOOT.height - 28 }, 18)
      ctx.fillStyle = live ? '#2f6478' : '#1b2a35'; ctx.fill()
      ctx.fillStyle = live ? '#ffffff' : '#ffffff60'; ctx.font = '700 40' + face; ctx.fillText(label, x + width / 2, FOOT.height / 2 + 2)
    }
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 40' + face; ctx.fillText(fitText(ctx, view.title, 740), 800, 44)
    ctx.fillStyle = '#d8c7a6'; ctx.font = '500 34' + face; ctx.fillText(view.picture ? 'Page ' + view.page + ' of ' + view.count : 'Turning…', 800, 92)
    this.bar.update()
  }

  owns(pick: PickingInfo | null | undefined) { return !!pick?.hit && this.open && (pick.pickedMesh === this.page || pick.pickedMesh === this.foot) }
  /** Whether a pointing ray meets the page, without asking about the rest of the room. */
  under(ray: Ray) { return this.open && (ray.intersectsMesh(this.page as never, true).hit || ray.intersectsMesh(this.foot as never, true).hit) }

  /** A click or trigger on it: turn a page or close it. True when it was meant for the comic. */
  pick(pick: PickingInfo | null | undefined) {
    if (!pick || !this.owns(pick)) return false
    const u = pick.getTextureCoordinates()?.x
    const action = u === undefined ? undefined : pick.pickedMesh === this.page ? pageSide(u) : footAction(u)
    if (action) this.act(action)
    return true
  }
  /** The thumbstick of a hand that points at the page. */
  stick(side: 'left' | 'right', x: number) {
    const turn = this.sticks[side].turn(x)
    if (turn) this.act(turn < 0 ? 'previous' : 'next')
    return turn !== 0
  }
  dispose() { this.texture?.dispose(); this.bar.dispose(); this.page.dispose(false, true); this.foot.dispose(false, true) }
}

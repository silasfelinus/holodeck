// An open comic: one large page standing in front of the reader, apart from
// the cinema screen, whose wide picture leaves a tall page too small to read.
// It stays where it was opened, or where a hand put it, until the reader has
// walked away from it. A hand turns its page by pulling an edge across.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Ray, Scene } from '@babylonjs/core'
import { COMIC, FOOT, FOOT_BUTTONS, GRAB, carriedPose, comicHold, comicPose, foldFor, footAction, goesOver, pageMetres, pagePixels, PageStick, pageSide, rolled, rollRadius } from './comicLayout'
import type { ComicAction, ComicHold } from './comicLayout'
import { fitText, roundBox } from './libraryTileDraw'

/** The page to show; `picture` is missing while the next one is on its way. */
export type ComicView = { key: string; title: string; page: number; count: number; previous: boolean; next: boolean
  picture?: { source: HTMLImageElement; width: number; height: number; revision: number } }

type Eyes = { head: Vector3; ahead: Vector3; floor: number }
type Side = 'left' | 'right'
/** One hand's hold. `reach` is how far along its pointing ray the paper is; without one the hand is on the paper itself. */
type Hold = { side: Side; what: ComicHold; reach?: number; at: [number, number]; point: Vector3; pulled: number; speed: number; ready: boolean }
/** The page being turned: `fold` runs from the outer edge (flat) to the spine (over). */
type Leaf = { way: 'previous' | 'next'; held: number; fold: number; aim: number; going?: 'over' | 'back' }
const COLUMNS = 24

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
  private view?: ComicView
  private size = { width: 1, height: 1 }
  /** Bare paper: under a page being turned, and until the next one arrives. */
  private paper: StandardMaterial
  private leafFace: StandardMaterial
  private leafBack: StandardMaterial
  private leafMesh: Mesh
  private leafUnder: Mesh
  private leafShape = new Float32Array((COLUMNS + 1) * 6)
  private leafShade = new Float32Array((COLUMNS + 1) * 8).fill(1)
  private leaf?: Leaf
  private hold?: Hold
  private moved = false
  private turnedAt = 0
  private readonly spot = new Vector3()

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
    this.paper = plain('comic-paper')
    this.paper.emissiveColor = new Color3(.56, .53, .47)
    this.leafFace = plain('comic-leaf'); this.leafBack = plain('comic-leaf-back')
    this.leafFace.backFaceCulling = this.leafBack.backFaceCulling = true
    this.leafBack.emissiveColor = new Color3(.7, .67, .6)
    // The same sheet drawn from its other side.
    this.leafBack.sideOrientation = this.leafFace.sideOrientation === 0 ? 1 : 0
    // A strip of columns in the page's own space, so it goes wherever the page does.
    const data = new VertexData(), indices: number[] = [], uvs: number[] = []
    for (let i = 0; i <= COLUMNS; i++) {
      uvs.push(i / COLUMNS, 0, i / COLUMNS, 1)
      if (i < COLUMNS) { const a = i * 2; indices.push(a, a + 2, a + 3, a, a + 3, a + 1) }
    }
    data.positions = this.leafShape; data.colors = this.leafShade; data.uvs = uvs; data.indices = indices
    this.leafMesh = new Mesh('comic-leaf', scene)
    data.applyToMesh(this.leafMesh, true)
    this.leafUnder = this.leafMesh.clone('comic-leaf-back')
    this.leafMesh.material = this.leafFace; this.leafUnder.material = this.leafBack
    for (const mesh of [this.leafMesh, this.leafUnder]) { mesh.parent = this.page; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false) }
  }

  get open() { return this.page.isEnabled() }

  update(view: ComicView | undefined, eyes: () => Eyes | undefined) {
    this.view = view
    if (!view) {
      if (this.key) { this.hold = undefined; this.moved = false; this.flat(); this.leafFace.emissiveTexture = null; delete this.canvas.dataset.comicAt; delete this.canvas.dataset.comicHold; this.key = ''; this.revision = -1; this.drawn = ''; this.at = undefined; this.page.setEnabled(false); this.foot.setEnabled(false); this.surface.emissiveTexture = null; this.texture?.dispose(); this.texture = undefined; delete this.canvas.dataset.comicPage; delete this.canvas.dataset.comicNext }
      return
    }
    const fresh = view.key !== this.key, { picture } = view
    if (picture && (fresh || picture.revision !== this.revision)) {
      const viewer = eyes()
      if (!viewer || !this.paint(picture)) return
      // The next issue opens where a hand put this one.
      if ((fresh && !this.moved) || !this.at || Math.hypot(viewer.head.x - this.at.x, viewer.head.z - this.at.z) > COMIC.leftBehind) this.place(viewer)
      this.key = view.key; this.revision = picture.revision
      const size = this.size = pageMetres(picture.width, picture.height)
      this.page.scaling.set(size.width, size.height, 1)
      this.page.setEnabled(true); this.foot.setEnabled(true)
      // A new page lies under one still on its way over, and takes a hand's hold off the old one.
      if (this.leaf && this.leaf.going !== 'over') this.flat()
      if (this.hold && this.hold.what !== 'carry') this.drop()
      this.page.material = this.surface; this.turnedAt = 0
      this.canvas.dataset.comicPage = view.page + '/' + view.count
      this.spots()
      // Made ready now, so the first grab does not wait for it.
      void this.leafFace.forceCompilationAsync(this.leafMesh).catch(() => {}); void this.leafBack.forceCompilationAsync(this.leafUnder).catch(() => {})
    }
    if (this.open) { this.settle(); this.label(view) }
  }

  private place({ head, ahead, floor }: Eyes) {
    const { position: [x, y, z], yaw } = comicPose([head.x, head.y, head.z], [ahead.x, ahead.z], floor)
    this.moved = false
    if (this.hold?.what === 'carry') this.drop()
    this.stand(x, y, z, yaw, head)
  }
  private stand(x: number, y: number, z: number, yaw: number, head: Vector3) {
    this.page.position.set(x, y, z); this.page.rotation.set(0, yaw, 0)
    this.foot.position.set(x, y - COMIC.tall / 2 - COMIC.gap - COMIC.foot / 2, z); this.foot.rotation.set(0, yaw, 0)
    this.at = { x: head.x, z: head.z }
  }
  /** For the browser smoke: the page's middle, and a point on the half that turns on. */
  private spots() {
    const { x, y, z } = this.page.position, yaw = this.page.rotation.y, side = this.size.width / 4
    this.canvas.dataset.comicAt = [x, y, z].map(n => n.toFixed(3)).join()
    this.canvas.dataset.comicNext = [x + Math.cos(yaw) * side, y, z - Math.sin(yaw) * side].map(n => n.toFixed(3)).join()
  }

  /** Where a point is on the page: metres right of its middle, above it, and out towards the reader. */
  private local(point: Vector3): [number, number, number] {
    const { x, y, z } = this.page.position, yaw = this.page.rotation.y, dx = point.x - x, dz = point.z - z
    return [dx * Math.cos(yaw) - dz * Math.sin(yaw), point.y - y, -dx * Math.sin(yaw) - dz * Math.cos(yaw)]
  }
  /** How far a point along the page is from the spine it turns about. */
  private fromSpine(way: 'previous' | 'next', x: number) { return this.size.width / 2 + (way === 'next' ? x : -x) }

  holding(side: Side) { return this.hold?.side === side }
  /**
   * A hand closes on the comic: with the hand at the paper, or from further
   * away on what it points at. True when the grip was meant for the comic.
   */
  grab(side: Side, hand: Vector3 | undefined, pointed: () => PickingInfo | null) {
    if (!this.open || !this.view) return false
    const { width, height } = this.size
    let at: [number, number] | undefined, reach: number | undefined, point: Vector3 | undefined, bar = false
    if (hand) {
      const [x, y, out] = this.local(hand)
      if (Math.abs(out) <= GRAB.touch && Math.abs(x) <= width / 2 + GRAB.margin && Math.abs(y) <= height / 2 + GRAB.margin) { at = [x, y]; point = hand }
    }
    if (!at) {
      const pick = pointed()
      if (!pick?.pickedPoint || !this.owns(pick)) return false
      const [x, y] = this.local(pick.pickedPoint)
      at = [x, y]; point = pick.pickedPoint; reach = pick.distance; bar = pick.pickedMesh === this.foot
    }
    if (this.hold) return true
    const what = bar ? 'carry' : comicHold(at[0] / width + .5, this.view)
    if (what !== 'carry') {
      // One page at a time: the last one has to have landed and the next one arrived.
      if (this.leaf || !this.view.picture || this.view.picture.revision !== this.revision || this.turnedAt) return true
      this.leaf = { way: what, held: Math.min(width, Math.max(width / 2, this.fromSpine(what, at[0]))), fold: width, aim: width }
      this.page.material = this.paper
      this.bend()
      this.leafMesh.setEnabled(true); this.leafUnder.setEnabled(true)
    }
    this.hold = { side, what, reach, at, point: point!.clone(), pulled: 0, speed: 0, ready: false }
    this.canvas.dataset.comicHold = what
    return true
  }
  /** Each frame while a hand holds on. True at the moment the page has been pulled far enough to go over. */
  follow(side: Side, ray: Ray, hand: Vector3 | undefined, stick: number, seconds: number, eyes: Eyes | undefined) {
    const hold = this.hold
    if (!hold || hold.side !== side || !this.open || !eyes) return false
    const step = Math.min(.1, Math.max(1e-3, seconds))
    if (hold.what === 'carry') {
      if (hold.reach !== undefined) {
        // Pull the thumbstick back to bring the comic nearer, push it away to send it off.
        if (Math.abs(stick) > .2) hold.reach = Math.min(GRAB.far, Math.max(.3, hold.reach - stick * GRAB.draw * step))
        ray.direction.scaleToRef(hold.reach / (ray.direction.length() || 1), this.spot).addInPlace(ray.origin)
      } else if (hand) this.spot.copyFrom(hand)
      else return false
      // A little smoothing: a pointing hand's tremble grows with the distance.
      Vector3.LerpToRef(hold.point, this.spot, Math.min(1, step * 18), hold.point)
      const { head, floor } = eyes, { point, at } = hold
      const pose = carriedPose([point.x, point.y, point.z], at, [head.x, head.y, head.z], floor, this.page.rotation.y)
      this.stand(...pose.position, pose.yaw, head)
      this.moved = true
      this.spots()
      return false
    }
    const leaf = this.leaf
    if (!leaf || leaf.going) return false
    if (hold.reach !== undefined) {
      // Where the hand points on the page's own plane; pointing past it keeps the last place.
      const from = this.local(ray.origin), to = this.local(this.spot.copyFrom(ray.origin).addInPlace(ray.direction)), fall = from[2] - to[2]
      if (from[2] <= 0 || fall < 1e-3) return false
      hold.at[0] = from[0] + (to[0] - from[0]) * from[2] / fall
    } else if (hand) hold.at[0] = this.local(hand)[0]
    else return false
    const across = Math.max(-this.size.width, this.fromSpine(leaf.way, hold.at[0]))
    const pulled = (leaf.held - across) / this.size.width
    hold.speed += ((pulled - hold.pulled) / step - hold.speed) * Math.min(1, step * 14)
    hold.pulled = pulled
    leaf.aim = across >= leaf.held ? this.size.width : foldFor(leaf.held, across, rollRadius(this.size.width))
    const ready = pulled >= GRAB.over, now = ready && !hold.ready
    hold.ready = ready
    return now
  }
  /** The hand opens: a page pulled far or fast enough goes over, and any other falls back. True when one went over. */
  release(side: Side) {
    const hold = this.hold, leaf = this.leaf
    if (!hold || hold.side !== side) return false
    const over = hold.what !== 'carry' && !!leaf && !leaf.going && goesOver(hold.pulled, hold.speed)
    this.drop()
    if (!over || !leaf) return false
    leaf.going = 'over'; this.turnedAt = performance.now()
    this.act(leaf.way)
    return true
  }
  /** Lets go without turning anything: the hand, the headset or the comic went away. */
  drop() {
    if (this.leaf && !this.leaf.going) this.leaf.going = 'back'
    this.hold = undefined
    delete this.canvas.dataset.comicHold
  }

  private settle() {
    const leaf = this.leaf, width = this.size.width, step = Math.min(.05, this.scene.getEngine().getDeltaTime() / 1000)
    if (leaf) {
      if (leaf.going === 'over') leaf.fold -= width * step / .28
      else leaf.fold += ((leaf.going === 'back' ? width * 1.02 : leaf.aim) - leaf.fold) * Math.min(1, step * (leaf.going ? 12 : 20))
      // Over, it lies beside the comic for a moment and fades.
      this.leafMesh.visibility = this.leafUnder.visibility = Math.min(1, Math.max(0, 1 + leaf.fold / (width * .4)))
      if (leaf.going === 'over' && leaf.fold <= -width * .4) this.lift()
      else if (leaf.going === 'back' && leaf.fold >= width) this.flat()
      else this.bend()
    }
    // A turn that brought no other page: show the one that was there.
    if (this.turnedAt && !this.leaf && this.view?.picture?.revision === this.revision && performance.now() - this.turnedAt > 6000) this.flat()
  }
  /** Takes the turned page away; bare paper waits for the next one. */
  private lift() { this.leaf = undefined; this.leafMesh.setEnabled(false); this.leafUnder.setEnabled(false) }
  private flat() { this.lift(); this.turnedAt = 0; this.page.material = this.surface }
  private bend() {
    const leaf = this.leaf
    if (!leaf) return
    const { width } = this.size, radius = rollRadius(width), next = leaf.way === 'next'
    for (let i = 0; i <= COLUMNS; i++) {
      const u = i / COLUMNS, { across, lift, facing } = rolled((next ? u : 1 - u) * width, Math.max(0, leaf.fold), radius)
      const x = (next ? across : width - across) / width - .5, z = -lift - .004, shade = .66 + .34 * Math.abs(facing)
      this.leafShape.set([x, -.5, z, x, .5, z], i * 6)
      this.leafShade.set([shade, shade, shade, 1, shade, shade, shade, 1], i * 8)
    }
    this.leafMesh.updateVerticesData(VertexBuffer.PositionKind, this.leafShape)
    this.leafMesh.updateVerticesData(VertexBuffer.ColorKind, this.leafShade)
  }

  private paint(picture: NonNullable<ComicView['picture']>) {
    const { width, height } = pagePixels(picture.width, picture.height)
    const held = this.texture?.getSize()
    if (!this.texture || held?.width !== width || held.height !== height) {
      this.texture?.dispose()
      // Smaller copies of the page keep its lettering still while the reader's head moves.
      this.texture = new DynamicTexture('comic-page', { width, height }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE)
      this.texture.anisotropicFilteringLevel = 4
      this.surface.emissiveTexture = this.leafFace.emissiveTexture = this.texture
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
    if (this.leaf || this.hold) return true
    const u = pick.getTextureCoordinates()?.x
    const action = u === undefined ? undefined : pick.pickedMesh === this.page ? pageSide(u) : footAction(u)
    if (action) this.act(action)
    return true
  }
  /** The thumbstick of a hand that points at the page. */
  stick(side: 'left' | 'right', x: number) {
    if (this.leaf || this.hold) return false
    const turn = this.sticks[side].turn(x)
    if (turn) this.act(turn < 0 ? 'previous' : 'next')
    return turn !== 0
  }
  dispose() {
    this.leafMesh.dispose(false, true); this.leafUnder.dispose(false, true)
    this.texture?.dispose(); this.bar.dispose(); this.page.dispose(); this.foot.dispose(false, true)
    this.paper.dispose(); this.surface.dispose()
  }
}

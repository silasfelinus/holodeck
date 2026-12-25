// A music player that stands in a world (Conductor resonance-worlds t-005): the cover, the
// track and its time, play, back, on and volume, and the shelves to choose from, worked by
// pointing, touching or clicking. All worlds have the same one; each brings only a body
// (worldPlayerBody.ts). It works the one player there is, and nothing about it is shared
// with the room.
import { DynamicTexture, Matrix, MeshBuilder, Quaternion, Ray, StandardMaterial, Color3, Texture, TransformNode, Vector3 } from '@babylonjs/core'
import type { Mesh, PickingInfo, Scene } from '@babylonjs/core'
import { FACE, slides, TIMELINE, TIMES } from './musicDesk'
import type { DeskKey, DeskKnob, DeskSpot, MusicDesk, Rect } from './musicDesk'
import { drawDesk, drawDisc, drawTimes } from './musicDeskDraw'
import type { DeskPictures } from './musicDeskDraw'
import { CALLED_MS, faceHeight, KnobTouch, LEAVE, lowered, meetsBall } from './worldPlayerBody'
import type { PlayerBody, Vec3 } from './worldPlayerBody'
import { pagePoint } from './posterWall'
import { Steps, Touch } from './tabletInput'
import type { Side, Tip } from './tabletInput'

type Ctx = CanvasRenderingContext2D
/** What a world draws round it, if it does not draw its body itself. */
export type PlayerCase = { beat(now: number, running: boolean, pressed: DeskKnob | undefined): void; dispose(): void }
export type Pictures = DeskPictures & { readonly arrived: number }
/** Farther off than this it is not worked, and barely looked after. */
const REACH = 12
const SPIN = 33.3 / 60 * Math.PI * 2 / 1000

export class WorldPlayer {
  readonly root: TransformNode
  private readonly sheet: TransformNode
  private readonly face: Mesh
  private readonly times: Mesh
  private readonly fill: Mesh
  private readonly light: Mesh
  private readonly disc?: Mesh
  private readonly textures: DynamicTexture[] = []
  private readonly materials: StandardMaterial[] = []
  private readonly picture: DynamicTexture
  private readonly clock: DynamicTexture
  private readonly label?: DynamicTexture
  private readonly wide: number
  private readonly high: number
  private readonly casing?: PlayerCase
  private readonly inverse = Matrix.Identity()
  private readonly from = Vector3.Zero()
  private readonly way = Vector3.Zero()
  private drawn = ''
  private waiting = false
  private arrived = -1
  private labelled = ''
  private second = ''
  private checked = -Infinity
  private last = 0
  private spin = 0
  private wheeled = -Infinity
  private tip?: Vector3
  /** 0 closed, 1 open. */
  private open = 0
  /** How far down it has come for these eyes, and where it is going. */
  private down = 0
  private downTo = 0
  private near = false
  private called = -Infinity
  private spots: DeskSpot[] = []
  private aimed?: DeskKey
  private pressed?: { key: DeskKey; until: number }
  private readonly hands: Record<Side, { touch: Touch; knob: KnobTouch; steps: Steps; held?: { spot: DeskSpot; view: unknown }; from: number; at: number; acted: number }> = {
    left: { touch: new Touch(FACE.width, FACE.height), knob: new KnobTouch(), steps: new Steps(), from: 0, at: 0, acted: 0 }, right: { touch: new Touch(FACE.width, FACE.height), knob: new KnobTouch(), steps: new Steps(), from: 0, at: 0, acted: 0 } }

  constructor(private readonly scene: Scene, private readonly desk: MusicDesk, private readonly pictures: Pictures, readonly body: PlayerBody, readonly name = 'world-player', make?: (scene: Scene, root: TransformNode) => PlayerCase) {
    const { face, cover } = body
    this.wide = face.width; this.high = faceHeight(face)
    this.root = new TransformNode(name, scene)
    this.casing = make?.(scene, this.root)
    this.sheet = new TransformNode(name + '-sheet', scene)
    this.sheet.parent = this.root
    this.sheet.position.copyFromFloats(...face.at as [number, number, number])
    this.sheet.rotation.copyFromFloats(face.lean ?? 0, face.turn ?? 0, 0)
    this.picture = this.canvas('face', FACE.width, FACE.height)
    this.face = this.plane('face', this.picture, !!face.look.clear, { x: 0, y: 0, ...FACE }, 0)
    this.face.isPickable = true
    this.clock = this.canvas('times', TIMES.width, TIMES.height)
    this.times = this.plane('times', this.clock, true, TIMES, 0.004)
    const filled = this.canvas('fill', 8, 8), ctx = this.context(filled)
    ctx.fillStyle = face.look.bar; ctx.fillRect(0, 0, 8, 8); filled.update()
    this.fill = this.plane('fill', filled, false, { ...TIMELINE, y: TIMELINE.y + TIMELINE.height / 2 - 9, height: 18 }, 0.004)
    const glow = this.canvas('light', 128, 128), ink = this.context(glow)
    ink.clearRect(0, 0, 128, 128); ink.beginPath(); ink.roundRect(4, 4, 120, 120, 26); ink.globalAlpha = 0.28; ink.fillStyle = face.look.mark; ink.fill(); ink.globalAlpha = 1; ink.lineWidth = 6; ink.strokeStyle = face.look.rim; ink.stroke(); glow.update()
    this.light = this.plane('light', glow, true, { x: 0, y: 0, ...FACE }, 0.006)
    if (cover) {
      this.label = this.canvas('cover', 256, 256)
      this.disc = MeshBuilder.CreateDisc(name + '-cover', { radius: cover.radius, tessellation: 40 }, scene)
      const holder = new TransformNode(name + '-cover-at', scene)
      holder.parent = this.root; holder.position.copyFromFloats(...cover.at as [number, number, number]); holder.rotation.copyFromFloats(cover.lean ?? 0, cover.turn ?? 0, 0)
      this.disc.parent = holder; this.disc.isPickable = false; this.disc.checkCollisions = false
      this.disc.material = this.material('cover', this.label, false)
    }
    this.sheet.setEnabled(false)
    this.root.setEnabled(false)
  }
  private canvas(what: string, width: number, height: number) {
    const texture = new DynamicTexture(this.name + '-' + what, { width, height }, this.scene, true)
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE; texture.anisotropicFilteringLevel = 4
    this.textures.push(texture)
    return texture
  }
  private context(texture: DynamicTexture) { return texture.getContext() as unknown as Ctx }
  private material(what: string, texture: DynamicTexture, clear: boolean) {
    const made = new StandardMaterial(this.name + '-' + what, this.scene)
    made.disableLighting = true
    made.emissiveColor = made.diffuseColor = made.specularColor = Color3.Black()
    made.emissiveTexture = texture
    if (clear) { texture.hasAlpha = true; made.opacityTexture = texture }
    this.materials.push(made)
    return made
  }
  /** A flat piece of the face, `out` metres in front of it. */
  private plane(what: string, texture: DynamicTexture, clear: boolean, rect: Rect, out: number) {
    const mesh = MeshBuilder.CreatePlane(this.name + '-' + what, { size: 1 }, this.scene)
    mesh.material = this.material(what, texture, clear)
    mesh.parent = this.sheet; mesh.isPickable = false; mesh.checkCollisions = false
    this.lay(mesh, rect, out)
    return mesh
  }
  private lay(mesh: Mesh, { x, y, width, height }: Rect, out: number) {
    mesh.position.copyFromFloats(((x + width / 2) / FACE.width - 0.5) * this.wide, (0.5 - (y + height / 2) / FACE.height) * this.high, -out)
    mesh.scaling.copyFromFloats(width / FACE.width * this.wide, height / FACE.height * this.high, 1)
  }

  get standing() { return this.root.isEnabled() }
  /** Put it in its place: its origin on the floor. */
  stand(position: Vector3, rotation: Quaternion) {
    this.root.position.copyFrom(position)
    this.root.rotationQuaternion = rotation.clone()
    this.root.setEnabled(true)
  }
  away() { if (this.standing) { this.root.setEnabled(false); this.drawn = this.second = ''; this.near = false; this.open = 0; this.sheet.setEnabled(false); this.called = -Infinity; this.aimed = undefined; for (const hand of Object.values(this.hands)) { hand.held = undefined; hand.touch.step(null, false); hand.knob.step(null, []) } } }
  /** Open the face for somebody farther off, such as from a seat. */
  raise(now = performance.now()) { this.called = now }

  /** Each frame. `eyes` is where the viewer is, in the world. */
  update(eyes: Vector3 | undefined, now: number) {
    if (!this.standing) return
    const { body, desk, casing } = this, passed = Math.min(100, Math.max(0, now - this.last))
    this.last = now
    const far = eyes ? Vector3.Distance(eyes, this.sheet.getAbsolutePosition()) : Infinity, { opens } = body.face
    this.near = opens === undefined || far < opens * (this.near ? LEAVE : 1) || (far < REACH && now - this.called < CALLED_MS)
    const open = opens === undefined ? 1 : Math.max(0, Math.min(1, this.open + (this.near ? passed : -passed) / 260))
    if (open !== this.open) { this.open = open; this.sheet.scaling.copyFromFloats(1, 1 - (1 - open) ** 3, 1); this.sheet.setEnabled(open > 0.02) }
    if (eyes && body.face.lowers) {
      // Where it opens it is right at once. Later it follows only somebody who sat down or stood up, not every nod.
      const want = lowered(body.face, eyes.y - this.root.position.y)
      if (!this.near || Math.abs(want - this.downTo) > 0.15) this.downTo = want
      this.down = open < 0.05 ? this.downTo : this.down + (this.downTo - this.down) * Math.min(1, passed / 250)
      this.sheet.position.y = body.face.at[1] - this.down
    }
    const { running } = desk.now()
    if (this.pressed && now > this.pressed.until) this.pressed = undefined
    casing?.beat(now, running, this.pressed?.key as DeskKnob | undefined)
    if (this.disc && body.cover!.record) {
      this.spin += ((running ? SPIN : 0) - this.spin) * Math.min(1, passed / 500)
      // Clockwise, seen from the front.
      this.disc.rotation.z -= this.spin * passed
    }
    if (now - this.checked < (far > REACH ? 1000 : 120)) return
    this.checked = now
    desk.check()
    this.paint()
  }

  private paint() {
    const { desk, body, pictures } = this, { look } = body.face, now = desk.now()
    const { arrived } = pictures, more = arrived !== this.arrived
    this.arrived = arrived
    if (this.label) {
      const row = desk.cover(), picture = row && pictures.get(row, 512), key = [row?.key, !!picture].join()
      if (key !== this.labelled) { this.labelled = key; drawDisc(this.context(this.label), 256, picture, row?.hue, !!body.cover!.record, look); this.label.update() }
    }
    if (!this.sheet.isEnabled()) return
    const signature = desk.drawn()
    if (signature !== this.drawn || (this.waiting && more)) {
      this.drawn = signature; this.spots = desk.spots()
      this.waiting = drawDesk(this.context(this.picture), desk, look, pictures); this.picture.update()
    }
    const timed = !desk.view && now.playing, share = now.duration > 0 ? Math.max(0, Math.min(1, now.position / now.duration)) : 0
    this.times.setEnabled(timed); this.fill.setEnabled(timed && share > 0)
    if (timed) {
      this.lay(this.fill, { x: TIMELINE.x, y: TIMELINE.y + TIMELINE.height / 2 - 9, width: Math.max(4, TIMELINE.width * share), height: 18 }, 0.004)
      const second = Math.floor(now.position) + '/' + Math.round(now.duration)
      if (second !== this.second) { this.second = second; drawTimes(this.context(this.clock), Math.floor(now.position), Math.round(now.duration), look); this.clock.update() }
    }
    this.shine()
  }
  /** The light under what is pointed at, or was just pressed. */
  private shine() {
    const key = this.pressed?.key ?? this.aimed, spot = key && this.spots.find(row => row.key === key && row.on)
    this.light.setEnabled(!!spot)
    if (spot) this.lay(this.light, spot, 0.006)
  }

  // Pointing -----------------------------------------------------------------

  /** Where a ray meets the face (its own pixels) or one of the knobs, and how far off. */
  private meets(ray: Ray): { distance: number; x?: number; y?: number; knob?: DeskKnob } | undefined {
    if (!this.standing) return undefined
    let best: ReturnType<WorldPlayer['meets']>
    if (this.open > 0.9) {
      this.face.computeWorldMatrix(true).invertToRef(this.inverse)
      Vector3.TransformCoordinatesToRef(ray.origin, this.inverse, this.from); Vector3.TransformNormalToRef(ray.direction, this.inverse, this.way)
      const along = -this.from.z / this.way.z, x = (this.from.x + this.way.x * along + 0.5) * FACE.width, y = (0.5 - this.from.y - this.way.y * along) * FACE.height
      const distance = along * ray.direction.length()
      if (this.from.z < 0 && along > 0 && distance < REACH && x >= 0 && x < FACE.width && y >= 0 && y < FACE.height) best = { distance, x, y }
    }
    if (this.body.knobs?.length) {
      this.root.computeWorldMatrix(true).invertToRef(this.inverse)
      const { x, y, z } = Vector3.TransformCoordinatesToRef(ray.origin, this.inverse, this.from), way = Vector3.TransformNormalToRef(ray.direction, this.inverse, this.way).normalize()
      for (const { does, at, radius } of this.body.knobs) {
        const distance = meetsBall([x, y, z], [way.x, way.y, way.z], at, radius)
        if (distance !== undefined && distance < REACH && distance < (best?.distance ?? Infinity)) best = { distance, knob: does }
      }
    }
    return best
  }
  private act(key: DeskKey, along?: number) {
    if (!this.desk.act(key, along)) return false
    this.pressed = { key, until: performance.now() + 300 }
    if (this.called > -Infinity) this.called = performance.now()
    this.checked = -Infinity
    return true
  }
  /** Point and press. `hit` is the nearest thing the ray meets, so that nobody presses through a wall. True when the ray was on the player at all. */
  press(ray: Ray, hit?: PickingInfo | null): boolean {
    const at = this.meets(ray)
    if (!at || (hit?.hit && hit.pickedMesh !== this.face && hit.distance < at.distance - 0.1)) return false
    if (at.knob) { this.act(at.knob); return true }
    // Asked anew: the face may have changed since it was drawn.
    const spot = this.desk.spotAt(at.x!, at.y!)
    if (spot?.on) this.act(spot.key, (at.x! - spot.x) / spot.width)
    return true
  }
  /** Light up what a ray is on; null when nothing points here. True when it is on the player. */
  aim(ray: Ray | null): boolean {
    const at = ray && this.meets(ray), key = at ? at.knob ?? this.spots.find(({ x, y, width, height }) => at.x! >= x && at.x! < x + width && at.y! >= y && at.y! < y + height)?.key : undefined
    if (key !== this.aimed) { this.aimed = key; this.shine() }
    return !!at
  }
  private leaves(ray: Ray) { return !!this.desk.view && this.meets(ray)?.x !== undefined }
  private leaf(pages: number) { if (this.desk.turn(this.desk.page + pages)) this.checked = -Infinity }
  /** The mouse wheel over an open shelf turns its pages. */
  wheel(ray: Ray, distance: number, now: number) {
    if (!this.leaves(ray)) return false
    // One turn of a wheel, or one stroke on a trackpad, is many small steps.
    if (now - this.wheeled > 220 && distance) { this.wheeled = now; this.leaf(Math.sign(distance)) }
    return true
  }
  /** A thumbstick pushed aside while its hand points at an open shelf turns the pages. True while the shelf has that stick. */
  stick(side: Side, ray: Ray, tilt: number, now: number) {
    if (!this.leaves(ray)) return false
    const way = this.hands[side].steps.step({ x: tilt, y: 0 }, now)
    if (way) this.leaf(way === 'right' ? 1 : -1)
    return true
  }

  // Touching -----------------------------------------------------------------

  /** The first finger of each hand, in the world; a hand that is not there, or holds something, is left out. Answers the hands that pressed something just now. */
  touch(tips: readonly { side: Side; at: Vector3; closed?: boolean }[]): Side[] {
    const felt: Side[] = []
    if (!this.standing) return felt
    for (const side of ['left', 'right'] as const) {
      const hand = this.hands[side], own = tips.find(tip => tip.side === side), tip = own && Vector3.Distance(own.at, this.sheet.getAbsolutePosition()) < 3 ? own : undefined
      if (tip) this.tip = tip.at
      if (!tip) { hand.held = undefined; hand.touch.step(null, false); hand.knob.step(null, []); continue }
      const { knobs = [] } = this.body
      if (knobs.length) {
        this.root.computeWorldMatrix(true).invertToRef(this.inverse)
        const { x, y, z } = Vector3.TransformCoordinatesToRef(tip.at, this.inverse, this.from), knob = knobs[hand.knob.step([x, y, z], knobs)]
        if (knob && this.act(knob.does)) felt.push(side)
      }
      if (this.finger(hand, tip) && !felt.includes(side)) felt.push(side)
    }
    return felt
  }
  private finger(hand: WorldPlayer['hands'][Side], { at, closed }: { at: Vector3; closed?: boolean }): boolean {
    let tip: Tip | null = null
    if (this.open > 0.9) {
      this.sheet.computeWorldMatrix(true).invertToRef(this.inverse)
      const { x, y, z } = Vector3.TransformCoordinatesToRef(at, this.inverse, this.from)
      tip = { x: (x / this.wide + 0.5) * FACE.width, y: (0.5 - y / this.high) * FACE.height, front: -z }
    }
    const event = hand.touch.step(tip, !!closed)
    if (!event) return false
    if (event.kind === 'down') {
      const spot = this.desk.spotAt(event.at.x, event.at.y)
      hand.from = hand.at = event.at.x
      hand.held = spot?.on ? { spot, view: this.desk.view } : undefined
      if (!spot?.on) return false
      if (slides(spot.key)) this.act(spot.key, (event.at.x - spot.x) / spot.width)
      else { this.pressed = { key: spot.key, until: performance.now() + 300 }; this.shine() }
      return true
    }
    const { held } = hand
    if (event.kind === 'move') {
      hand.at = event.at.x
      // A few times a second: a track that is told to go somewhere else on every frame never gets to sound.
      if (held && slides(held.spot.key) && performance.now() - hand.acted > 150) { hand.acted = performance.now(); this.act(held.spot.key, (hand.at - held.spot.x) / held.spot.width) }
      return false
    }
    hand.held = undefined
    if (event.kind === 'cancel') return false
    // A page is swept aside with a finger, as in a book.
    if (this.desk.view && Math.abs(hand.at - hand.from) > 130 && !(held && slides(held.spot.key))) { if (this.desk.turn(this.desk.page + (hand.at < hand.from ? 1 : -1))) this.checked = -Infinity; return true }
    if (held && slides(held.spot.key)) { if (hand.at !== hand.from) this.act(held.spot.key, (hand.at - held.spot.x) / held.spot.width); return false }
    if (!held || hand.touch.slid || held.view !== this.desk.view) return false
    return this.act(held.spot.key)
  }

  /** For the browser smoke and for support: where everything that can be pressed falls on the page. */
  points(canvas: HTMLCanvasElement): Partial<Record<DeskKey, string>> {
    if (!this.standing || this.open < 0.9) return {}
    const world = this.face.computeWorldMatrix(true)
    return Object.fromEntries(this.spots.map(({ key, x, y, width, height }) => [key, pagePoint(this.scene, canvas, world, new Vector3((x + width / 2) / FACE.width - 0.5, 0.5 - (y + height / 2) / FACE.height, 0))]))
  }

  /** The same in a headset: where the keys are in the world, which way the face looks, and the last fingertip that came near. */
  places() {
    if (!this.standing || this.open < 0.9) return {}
    const world = this.face.computeWorldMatrix(true), plain = ({ x, y, z }: Vector3) => [x, y, z].map(n => Math.round(n * 1000) / 1000)
    return { front: plain(Vector3.TransformNormal(new Vector3(0, 0, -1), world).normalize()), tip: this.tip && plain(this.tip),
      places: Object.fromEntries(this.spots.map(({ key, x, y, width, height }) => [key, plain(Vector3.TransformCoordinates(new Vector3((x + width / 2) / FACE.width - 0.5, 0.5 - (y + height / 2) / FACE.height, 0), world))])) }
  }

  dispose() {
    this.casing?.dispose()
    for (const texture of this.textures) texture.dispose()
    for (const material of this.materials) material.dispose()
    this.root.dispose()
  }
}

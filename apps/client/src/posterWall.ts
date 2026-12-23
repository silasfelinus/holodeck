// The poster wall: Holodeck Media as an object in the room. It shows the same
// libraries, folders and pictures as the desktop browser on one large panel
// and is used by pointing at it. In VR you pull the pictures along with the
// trigger, flick them, or use that hand's thumbstick; on a desktop it is a
// click and the wheel. It can be called to wherever you stand. It opens
// things through MediaBrowser, so grants and playback are unchanged.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexBuffer } from '@babylonjs/core'
import type { PickingInfo, Ray, Scene, WebXRInputSource } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import type { TileSource } from './mediaBrowser'
import type { LibraryTabletAction, LibraryTabletState } from './toolkitState'
import type { TileArt } from './libraryTileArt'
import { LibrarySurface } from './librarySurface'
import type { Press, Rect } from './librarySurface'
import { drawStrip, drawerOf, fitText, roundBox, wrapText } from './libraryTileDraw'
import { scrubFraction, timeLabel, WALL_TIMELINE } from './mediaTransport'
import { BAND, bandOf, BANDS, bandsIn, CALLED, calledPose, posterWallPose, WALL, WALL_BUTTONS, WALL_STYLE, wallButtonAt, wallView } from './posterWallLayout'
import type { WallButton } from './posterWallLayout'

export type PosterWallControls = { wallSnapshot(): LibraryTabletState; wallActivate(action: LibraryTabletAction): void; tiles(): TileSource; readonly pictures: TileArt; seekFraction(fraction: number): void }
type Ctx = CanvasRenderingContext2D
type Band = { mesh: Mesh; texture: DynamicTexture; band: number; painted: string; placed: string }
const GROUND = '#0d0f1d'
const FACE = 'system-ui, sans-serif'
const LABELS: Record<WallButton, string> = { 'lib-up': '‹ Back', 'away': 'Put away', 'lib-stop': '■ Stop', 'lib-toggle': 'Play', 'lib-previous': 'Previous', 'lib-next': 'Next' }
const TEXT = 30
/** Beyond this the called wall is left behind: it goes back to its place. */
const LEFT_BEHIND = 9

/** Where a point of a mesh (local metres) falls on the page, in CSS pixels; '' when out of view. */
export function pagePoint(scene: Scene, canvas: HTMLCanvasElement, world: Matrix, local: Vector3) {
  const camera = scene.activeCamera
  if (!camera) return ''
  const engine = scene.getEngine()
  const at = Vector3.Project(Vector3.TransformCoordinates(local, world), Matrix.Identity(), scene.getTransformMatrix(),
    camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()))
  const ratio = canvas.clientWidth / engine.getRenderWidth()
  const x = Math.round(at.x * ratio), y = Math.round(at.y * ratio)
  return at.z > 0 && at.z < 1 && x >= 0 && y >= 0 && x < canvas.clientWidth && y < canvas.clientHeight ? x + ',' + y : ''
}
const metres = (pixels: number) => pixels / WALL.width * WALL.metres[0]
const across = (x: number) => metres(x) - WALL.metres[0] / 2
const above = (y: number) => WALL.metres[1] / 2 - metres(y)

export class PosterWall {
  readonly surface = new LibrarySurface(wallView(false), WALL_STYLE)
  private mesh: Mesh
  private texture: DynamicTexture
  private bands: Band[]
  private thumb: Mesh
  private state?: LibraryTabletState
  private drawn = ''
  private checked = -Infinity
  private stepped = 0
  private stale = true
  private visible = new Set<number>()
  private seen?: { source: TileSource; arrived: number }
  private pressed?: { button: WallButton; until: number }
  private lit = -1
  private flash?: { tile: number; until: number }
  private holder?: WebXRInputSource
  private docked?: boolean
  private spawn?: Pose
  private called?: { position: [number, number, number]; yaw: number }
  private placed?: PosterWall['called'] | 'home'
  private readonly inverse = Matrix.Identity()

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly controls: PosterWallControls) {
    const panel = (name: string, texture: DynamicTexture | undefined, colour = Color3.Black()) => {
      const surface = new StandardMaterial(name + '-surface', scene)
      surface.disableLighting = true
      surface.emissiveColor = colour; surface.diffuseColor = Color3.Black(); surface.specularColor = Color3.Black()
      surface.backFaceCulling = false
      if (texture) surface.emissiveTexture = texture
      return surface
    }
    this.mesh = MeshBuilder.CreatePlane('poster-wall', { width: WALL.metres[0], height: WALL.metres[1] }, scene)
    this.mesh.checkCollisions = false
    this.mesh.rotationQuaternion = Quaternion.Identity()
    this.texture = new DynamicTexture('poster-wall-frame', { width: WALL.width, height: WALL.height }, scene, true)
    this.mesh.material = panel('poster-wall', this.texture)
    this.bands = Array.from({ length: BANDS }, (_, index) => {
      const name = 'poster-wall-band-' + index
      const mesh = MeshBuilder.CreatePlane(name, { size: 1, updatable: true }, scene)
      const texture = new DynamicTexture(name, BAND, scene, true)
      mesh.material = panel(name, texture)
      mesh.parent = this.mesh; mesh.isPickable = false; mesh.checkCollisions = false; mesh.position.z = -0.004
      mesh.setEnabled(false)
      return { mesh, texture, band: -1, painted: '', placed: '' }
    })
    this.thumb = MeshBuilder.CreatePlane('poster-wall-thumb', { size: 1 }, scene)
    this.thumb.material = panel('poster-wall-thumb', undefined, Color3.FromHexString('#65e6cf'))
    this.thumb.material.alpha = 0.65
    this.thumb.parent = this.mesh; this.thumb.isPickable = false; this.thumb.checkCollisions = false; this.thumb.position.z = -0.006
    this.mesh.setEnabled(false)
  }

  /** Whether the wall can be called over, or is standing in front of someone already. */
  get reach(): 'none' | 'call' | 'away' { return !this.mesh.isEnabled() ? 'none' : this.called ? 'away' : 'call' }
  /** Bring the wall to where someone stands (Babylon coordinates). */
  call(head: Vector3, ahead: Vector3, floor: number) { this.called = calledPose([head.x, head.y, head.z], [ahead.x, ahead.z], floor) }
  putAway() { this.called = undefined }

  /** Per frame: place the wall, let it glide, and paint at most one band. */
  update(spawn: Pose | undefined, room: string | undefined, docked: boolean, now: number) {
    if (!spawn || !room) {
      if (this.mesh.isEnabled()) { this.mesh.setEnabled(false); this.drawn = ''; this.called = undefined; this.letGo(); delete this.canvas.dataset.posterWall }
      return
    }
    // Something came up on the screen: the wall you called makes way for it.
    if (docked && !this.docked) this.called = undefined
    const camera = this.scene.activeCamera?.globalPosition
    if (this.called && camera && Math.hypot(camera.x - this.called.position[0], camera.z - this.called.position[2]) > LEFT_BEHIND) this.called = undefined
    if (!this.mesh.isEnabled() || docked !== this.docked || spawn !== this.spawn || this.placed !== (this.called ?? 'home')) this.place(spawn, docked)
    const { surface, controls } = this
    const seconds = (now - this.stepped) / 1000
    this.stepped = now
    if (surface.sync(controls.tiles(), wallView(!!this.state?.playing))) this.stale = true
    surface.step(seconds)
    const { arrived } = controls.pictures
    if (this.seen?.source !== surface.source || this.seen.arrived !== arrived) { this.seen = { source: surface.source, arrived }; this.stale = true }
    if (this.flash && now > this.flash.until) { this.flash = undefined; this.stale = true }
    if (this.pressed && now > this.pressed.until) { this.pressed = undefined; this.checked = -Infinity }
    this.slide()
    if (now - this.checked < 200) return
    this.checked = now
    const state = this.state = controls.wallSnapshot()
    const signature = JSON.stringify([state, surface.source.key, surface.grid.total, surface.source.letters.length, this.pressed?.button, !!this.called])
    if (signature !== this.drawn) { this.drawn = signature; this.draw(state) }
    this.report(state)
  }

  private place(spawn: Pose, docked: boolean) {
    const { called } = this
    if (called) {
      this.mesh.position.copyFromFloats(...called.position)
      Quaternion.RotationYawPitchRollToRef(called.yaw, 0, 0, this.mesh.rotationQuaternion!)
    } else {
      const pose = posterWallPose(spawn, docked)
      this.mesh.position.copyFromFloats(pose.position[0], pose.position[1], -pose.position[2])
      const [x, y, z, w] = pose.rotation
      this.mesh.rotationQuaternion!.copyFromFloats(-x, -y, z, w)
    }
    const scale = called ? CALLED.scale : docked ? 0.7 : 1
    this.mesh.scaling.copyFromFloats(scale, scale, 1)
    this.mesh.setEnabled(true)
    this.docked = docked; this.spawn = spawn; this.placed = called ?? 'home'
  }

  /** Put every band where the list is now, and paint one that needs it. */
  private slide() {
    const { surface } = this
    const { rows } = bandOf(surface.grid)
    const shown = this.state?.available === false ? [] : bandsIn(surface.grid, surface.scroll.at, surface.view)
    surface.near()
    if (shown.length !== this.visible.size || shown.some(part => !this.visible.has(part.band))) { this.visible = new Set(shown.map(part => part.band)); this.stale = true }
    let budget = 1
    const used = new Set<Band>()
    for (const part of shown) {
      const slot = this.bands[part.band % BANDS]!
      used.add(slot)
      if (slot.band !== part.band) { slot.band = part.band; slot.painted = '' }
      if ((this.stale || !slot.painted) && budget) {
        const key = this.bandKey(part.band, rows)
        if (key !== slot.painted) { this.paint(slot, rows); slot.painted = key; budget-- }
      }
      // Never show the pictures of another stretch while this one waits its turn.
      slot.mesh.setEnabled(!!slot.painted)
      const placed = part.top + ',' + part.from + ',' + part.to
      if (placed !== slot.placed) {
        slot.placed = placed
        const left = across(0), right = across(BAND.width), top = above(part.top), bottom = above(part.top + part.to - part.from)
        const high = 1 - part.from / BAND.height, low = 1 - part.to / BAND.height
        slot.mesh.updateVerticesData(VertexBuffer.PositionKind, [left, bottom, 0, right, bottom, 0, right, top, 0, left, top, 0], true)
        slot.mesh.updateVerticesData(VertexBuffer.UVKind, [0, low, 1, low, 1, high, 0, high])
      }
    }
    for (const slot of this.bands) if (!used.has(slot)) slot.mesh.setEnabled(false)
    // Nothing was left to paint this frame: all in view is up to date.
    if (budget) this.stale = false
    const thumb = surface.thumb
    this.thumb.setEnabled(!!thumb && shown.length > 0)
    if (thumb) {
      this.thumb.position.x = across(thumb.x + thumb.width / 2); this.thumb.position.y = above(thumb.y + thumb.height / 2)
      this.thumb.scaling.copyFromFloats(metres(thumb.width * .5), metres(thumb.height - 8), 1)
    }
  }

  private get pictureWidth() { return this.surface.grid.tile > 330 ? 512 : 320 }
  private *tilesOf(band: number, rows: number) {
    const { grid, source } = this.surface
    const first = band * rows * grid.columns
    for (let index = first; index < Math.min(grid.total, first + rows * grid.columns); index++) {
      const row = source.at(index)
      yield { index, row, picture: row && this.controls.pictures.get(row, this.pictureWidth, () => this.visible.has(band) && source.at(index)?.key === row.key) }
    }
  }
  private isLit(index: number) { return index === this.lit || index === this.flash?.tile }
  private bandKey(band: number, rows: number) {
    const { grid, source } = this.surface
    const parts: unknown[] = [source.key, source.layout, grid.tile, band]
    for (const { index, row, picture } of this.tilesOf(band, rows)) parts.push(row ? [row.key, row.label, row.detail, row.progress, row.watched, !!row.read, !!picture, this.isLit(index)] : 0)
    return JSON.stringify(parts)
  }
  private paint(slot: Band, rows: number) {
    const { grid, source } = this.surface
    const ctx = slot.texture.getContext() as unknown as Ctx
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, BAND.width, BAND.height)
    const draw = drawerOf(source.layout)
    for (const { index, row, picture } of this.tilesOf(slot.band, rows)) {
      const at = index - slot.band * rows * grid.columns
      draw(ctx, row, picture, { x: grid.pad + at % grid.columns * (grid.tile + grid.gap), y: Math.floor(at / grid.columns) * grid.row, width: grid.tile, height: grid.art },
        { text: TEXT, radius: 16, lit: this.isLit(index) })
    }
    slot.texture.update()
  }

  /** The point of the wall a ray meets, in texture pixels (beyond the edges too), and how far away it is. */
  private meets(ray: Ray) {
    this.mesh.computeWorldMatrix(true).invertToRef(this.inverse)
    const from = Vector3.TransformCoordinates(ray.origin, this.inverse), to = Vector3.TransformNormal(ray.direction, this.inverse)
    const along = -from.z / to.z
    if (!Number.isFinite(along) || along <= 0 || from.z > 0) return undefined
    return { x: (from.x + to.x * along + WALL.metres[0] / 2) / WALL.metres[0] * WALL.width, y: (WALL.metres[1] / 2 - from.y - to.y * along) / WALL.metres[1] * WALL.height, distance: along }
  }
  owns(info: PickingInfo | null) { return !!info?.hit && info.pickedMesh === this.mesh }

  /** The trigger went down on the wall: take hold of the pictures. */
  take(controller: WebXRInputSource, ray: Ray) {
    const at = this.meets(ray)
    if (this.holder || !at || !this.state?.available || at.y < this.surface.view.y || at.y >= this.surface.view.y + this.surface.view.height) return
    this.surface.press(at.x, at.y, performance.now())
    this.holder = controller
  }
  /** Each frame a controller points: carry the pull along, or light up what it points at. True while its thumbstick may scroll. */
  follow(controller: WebXRInputSource, ray: Ray, clear: () => boolean) {
    if (!this.mesh.isEnabled()) return false
    const at = this.meets(ray)
    if (this.holder === controller) {
      if (at && this.surface.move(at.x, at.y, performance.now())) this.light(-1)
      return true
    }
    const over = !!at && at.x >= 0 && at.x < WALL.width && at.y >= 0 && at.y < WALL.height && at.distance < 8 && clear()
    if (!this.holder) this.light(over ? this.surface.hit(at.x, at.y) : -1)
    return over && this.surface.scroll.limit > 0
  }
  private light(tile: number) { if (tile !== this.lit) { this.lit = tile; this.stale = true } }
  /** The trigger came up. True when this controller had hold of the wall, wherever it points now. */
  release(controller: WebXRInputSource) {
    if (this.holder !== controller) return false
    this.holder = undefined
    this.open(this.surface.release(performance.now()))
    return true
  }
  letGo(controller?: WebXRInputSource) { if (!controller || this.holder === controller) { this.holder = undefined; this.surface.cancel() } }
  private open(press: Press) {
    const row = press && this.surface.source.at(press.tile)
    if (!press || !row || !this.state?.available) return
    this.flash = { tile: press.tile, until: performance.now() + 300 }
    this.stale = true; this.checked = -Infinity
    row.open()
  }

  /** The mouse wheel over the wall. */
  wheel(info: PickingInfo | null, distance: number) {
    if (!this.owns(info)) return false
    this.surface.wheel(distance)
    return true
  }

  /** Act on a pick of the wall. True when the pick was on the wall at all. */
  pick(info: PickingInfo | null): boolean {
    if (!info || !this.owns(info)) return false
    const uv = info.getTextureCoordinates()
    const { state } = this
    if (!uv || !state?.available) return true
    const x = uv.x * WALL.width, y = (1 - uv.y) * WALL.height
    const { view } = this.surface
    if (y >= view.y && y < view.y + view.height) {
      const now = performance.now()
      this.surface.press(x, y, now)
      this.open(this.surface.release(now))
      return true
    }
    const fraction = state.transport?.duration ? scrubFraction(x, y, WALL_TIMELINE) : undefined
    if (fraction !== undefined) { this.controls.seekFraction(fraction); this.checked = -Infinity; return true }
    const button = wallButtonAt(x, y)
    if (!button || !this.live(button, state)) return true
    this.pressed = { button, until: performance.now() + 350 }
    this.checked = -Infinity
    if (button === 'away') this.putAway()
    else this.controls.wallActivate(button)
    return true
  }
  private live(button: WallButton, state: LibraryTabletState) {
    const { transport } = state
    return button === 'lib-up' ? state.up : button === 'away' ? !!this.called : button === 'lib-stop' ? !!state.playing
      : !!transport && (button === 'lib-toggle' ? transport.toggle : button === 'lib-previous' ? transport.previous : transport.next)
  }

  // For the browser smoke and for support: what the wall shows, and where its
  // first tile and its buttons fall on the page in CSS pixels.
  private report(state: LibraryTabletState) {
    const { surface } = this
    const world = this.mesh.computeWorldMatrix(true)
    const point = (rect: Rect) => pagePoint(this.scene, this.canvas, world, new Vector3(across(rect.x + rect.width / 2), above(rect.y + rect.height / 2), 0))
    const { first, last } = surface.near()
    const rows = Array.from({ length: Math.max(0, last - first + 1) }, (_, at) => surface.source.at(first + at))
    this.canvas.dataset.posterWall = JSON.stringify({ library: state.library, path: state.path, total: surface.source.total, scroll: Math.round(surface.scroll.at),
      tiles: rows.map(row => row?.label ?? ''), art: rows.filter(row => row && this.controls.pictures.get(row, this.pictureWidth)).length,
      docked: !!this.docked, called: !!this.called, playing: state.playing, transport: state.transport,
      toggle: point(WALL_BUTTONS['lib-toggle']), seek: point(WALL_TIMELINE), tile0: last >= first ? point(surface.rect(first)) : '',
      spots: rows.map((_, at) => point(surface.rect(first + at))),
      first: last >= first ? this.standing(surface.rect(first), world) : null,
      up: state.up ? point(WALL_BUTTONS['lib-up']) : '', stop: point(WALL_BUTTONS['lib-stop']) })
  }

  /** A tile's middle in the room, and the way the wall faces there. */
  private standing(rect: Rect, world: Matrix) {
    const at = Vector3.TransformCoordinates(new Vector3(across(rect.x + rect.width / 2), above(rect.y + rect.height / 2), 0), world)
    const facing = Vector3.TransformNormal(new Vector3(0, 0, -1), world)
    return [at.x, at.y, at.z, facing.x, facing.z].map(n => Number(n.toFixed(3)))
  }

  private draw(state: LibraryTabletState) {
    const ctx = this.texture.getContext() as unknown as Ctx
    const { width, height } = WALL
    const { surface } = this
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#1a1730'; ctx.fillRect(0, 0, width, surface.view.y)
    ctx.textBaseline = 'middle'
    const button = (action: WallButton, label = LABELS[action]) => {
      const rect = WALL_BUTTONS[action], down = this.pressed?.button === action, enabled = this.live(action, state)
      roundBox(ctx, rect, 26)
      ctx.fillStyle = down ? '#f2c46b' : enabled ? '#3a2b52' : '#1b1626'; ctx.fill()
      ctx.lineWidth = 3; ctx.strokeStyle = enabled ? '#f2c46b' : '#4a4058'; ctx.stroke()
      ctx.fillStyle = down ? '#241204' : enabled ? '#ffe9b8' : '#6d627c'
      ctx.font = '700 38px ' + FACE; ctx.textAlign = 'center'
      ctx.fillText(label, rect.x + rect.width / 2, rect.y + rect.height / 2 + 2)
    }
    if (state.up) button('lib-up')
    if (this.called) button('away')
    const under = state.notice || state.path || (surface.grid.total ? state.status : '')
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffd98a'; ctx.font = '800 50px Georgia, serif'
    ctx.fillText(fitText(ctx, state.library, 1040), width / 2, under ? 40 : 58)
    if (under) { ctx.fillStyle = '#d8c7a6'; ctx.font = '500 30px ' + FACE; ctx.fillText(fitText(ctx, under, 1040), width / 2, 87) }
    if (!state.available || !surface.grid.total) {
      ctx.fillStyle = '#d8c7a6'; ctx.font = 'italic 44px Georgia, serif'
      wrapText(ctx, !state.available ? 'Join a private room to open the library' : state.status || 'Nothing here yet', 1200, 3).forEach((line, i) => ctx.fillText(line, width / 2, 440 + i * 60))
    } else drawStrip(ctx, surface, 26, false)
    if (state.playing) {
      const { transport } = state
      if (transport) {
        button('lib-previous', transport.kind === 'video' ? '−15s' : transport.book ? '−30s' : transport.comic ? 'Back' : 'Previous')
        if (!transport.comic) button('lib-toggle', transport.running ? 'Pause' : 'Play')
        button('lib-next', transport.kind === 'video' ? '+15s' : transport.book ? '+30s' : 'Next')
      }
      button('lib-stop')
      const { x, y, width: long, height: tall } = WALL_TIMELINE
      const timed = transport?.duration ? timeLabel(transport.position) + ' / ' + timeLabel(transport.duration) : ''
      ctx.textAlign = 'left'; ctx.fillStyle = '#ff9ac8'; ctx.font = '600 28px ' + FACE
      ctx.fillText(fitText(ctx, state.playing.includes(timed) ? state.playing : [state.playing, timed].filter(Boolean).join(' · '), long), x, y + (timed ? 20 : tall / 2))
      if (transport?.duration) {
        const centre = y + tall - 24, progress = long * Math.min(1, transport.position / transport.duration)
        ctx.fillStyle = '#3a2b52'; ctx.fillRect(x, centre - 6, long, 12)
        ctx.fillStyle = '#ffcf7d'; ctx.fillRect(x, centre - 6, progress, 12)
        ctx.beginPath(); ctx.arc(x + progress, centre, 12, 0, Math.PI * 2); ctx.fill()
      }
    }
    this.texture.update()
  }

  dispose() {
    for (const { mesh, texture } of this.bands) { texture.dispose(); mesh.material?.dispose(); mesh.dispose() }
    this.thumb.material?.dispose(); this.thumb.dispose()
    this.texture.dispose(); this.mesh.material?.dispose(); this.mesh.dispose()
  }
}

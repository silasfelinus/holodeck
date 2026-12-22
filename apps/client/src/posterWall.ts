import { scrubFraction, timeLabel, WALL_TIMELINE } from './mediaTransport'
// The poster wall: Holodeck Media as an object in the room. It shows the same
// libraries, folders and posters as the desktop browser on one large panel and
// is used by pointing at it: a controller trigger in VR, a click on desktop.
// It opens things through MediaBrowser, so grants and playback are unchanged.
import { Color3, DynamicTexture, Matrix, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { PickingInfo, Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import type { SurfaceRow, WallState } from './mediaBrowser'
import { posterWallPose, WALL, WALL_BUTTONS, WALL_TILES, wallActionAt, wallTileRect } from './posterWallLayout'
import type { Rect, WallAction, WallButton } from './posterWallLayout'

export type PosterWallControls = { wallSnapshot(size: number): WallState; wallActivate(action: WallAction, size: number): void; artFor(row: SurfaceRow): Promise<string | undefined>; seekFraction(fraction: number): void }
type Ctx = CanvasRenderingContext2D
const GLYPH: Record<SurfaceRow['kind'], string> = { folder: '▤', video: '▶', audio: '♪', image: '◩', model: '◈' }
const LABELS: Record<WallButton, string> = { 'lib-library-prev': '◀', 'lib-library-next': '▶', 'lib-up': '⬆ Up', 'lib-page-prev': '◀ Page', 'lib-page-next': 'Page ▶', 'lib-stop': '■ Stop', 'lib-toggle': 'Play', 'lib-previous': 'Previous', 'lib-next': 'Next' }

function box(ctx: Ctx, rect: Rect, radius: number) {
  ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius)
}
function fit(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  let cut = text.length
  while (cut > 1 && ctx.measureText(text.slice(0, cut) + '…').width > width) cut--
  return text.slice(0, cut).trimEnd() + '…'
}
function wrap(ctx: Ctx, text: string, width: number, limit: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  if (lines.length > limit) lines.splice(limit - 1, lines.length, lines.slice(limit - 1).join(' '))
  return lines.map(row => fit(ctx, row, width))
}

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

export class PosterWall {
  private mesh: ReturnType<typeof MeshBuilder.CreatePlane>
  private texture: DynamicTexture
  private art = new WeakMap<SurfaceRow, HTMLImageElement | 'loading' | 'none'>()
  private state?: WallState
  private drawn = ''
  private loaded = 0
  private checked = -Infinity
  private pressed?: { action: WallAction; until: number }
  private docked?: boolean
  private spawn?: Pose

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly controls: PosterWallControls) {
    this.mesh = MeshBuilder.CreatePlane('poster-wall', { width: WALL.metres[0], height: WALL.metres[1] }, scene)
    this.mesh.checkCollisions = false
    const surface = new StandardMaterial('poster-wall-surface', scene)
    surface.disableLighting = true
    surface.emissiveColor = Color3.Black(); surface.diffuseColor = Color3.Black(); surface.specularColor = Color3.Black()
    surface.backFaceCulling = false
    this.texture = new DynamicTexture('poster-wall-frame', { width: WALL.width, height: WALL.height }, scene, true)
    surface.emissiveTexture = this.texture
    this.mesh.material = surface
    this.mesh.setEnabled(false)
  }

  /** Per frame: place the wall, and a few times a second refresh what it shows. */
  update(spawn: Pose | undefined, room: string | undefined, docked: boolean, now: number) {
    if (!spawn || !room) {
      if (this.mesh.isEnabled()) { this.mesh.setEnabled(false); this.drawn = ''; delete this.canvas.dataset.posterWall }
      return
    }
    if (!this.mesh.isEnabled() || docked !== this.docked || spawn !== this.spawn) {
      const pose = posterWallPose(spawn, docked)
      this.mesh.position.copyFromFloats(pose.position[0], pose.position[1], -pose.position[2])
      const [x, y, z, w] = pose.rotation
      this.mesh.rotationQuaternion = new Quaternion(-x, -y, z, w)
      const scale = docked ? 0.7 : 1
      this.mesh.scaling.copyFromFloats(scale, scale, 1)
      this.mesh.setEnabled(true)
      this.docked = docked; this.spawn = spawn
    }
    if (now - this.checked < 200) return
    this.checked = now
    const state = this.state = this.controls.wallSnapshot(WALL_TILES)
    for (const row of state.rows) if ((row.art || row.picture) && !this.art.has(row)) {
      this.art.set(row, 'loading')
      void this.controls.artFor(row).then(url => {
        if (!url) { this.art.set(row, 'none'); return }
        const image = new Image()
        image.onload = () => { this.art.set(row, image); this.loaded++ }
        image.onerror = () => this.art.set(row, 'none')
        image.src = url
      }, () => this.art.set(row, 'none'))
    }
    if (this.pressed && now > this.pressed.until) this.pressed = undefined
    const signature = JSON.stringify([state.available, state.library, state.path, state.status, state.playing, state.page, state.pages, state.up,
      state.transport, state.rows.map(row => [row.label, row.detail]), this.loaded, this.pressed?.action])
    if (signature !== this.drawn) { this.drawn = signature; this.draw(state) }
    this.report(state)
  }

  /** Act on a pick of the wall. True when the pick was on the wall at all. */
  pick(info: PickingInfo | null): boolean {
    if (!info?.hit || info.pickedMesh !== this.mesh) return false
    const uv = info.getTextureCoordinates()
    const x = uv ? uv.x * WALL.width : -1, y = uv ? (1 - uv.y) * WALL.height : -1
    const fraction = scrubFraction(x, y, WALL_TIMELINE)
    if (fraction !== undefined && this.state?.transport?.duration) {
      this.controls.seekFraction(fraction); this.checked = -Infinity; return true
    }
    const action = wallActionAt(x, y)
    if (action === null || !this.state?.available) return true
    if (typeof action === 'number' && action >= this.state.rows.length) return true
    if ((action === 'lib-toggle' && !this.state.transport?.toggle) ||
        (action === 'lib-previous' && !this.state.transport?.previous) ||
        (action === 'lib-next' && !this.state.transport?.next)) return true
    this.pressed = { action, until: performance.now() + 350 }
    this.controls.wallActivate(action, WALL_TILES)
    this.checked = -Infinity
    return true
  }

  // For the browser smoke and for support: what the wall shows, and where its
  // first tile and its next-library arrow fall on the page in CSS pixels.
  private report(state: WallState) {
    const world = this.mesh.computeWorldMatrix(true)
    const point = (rect: Rect) => pagePoint(this.scene, this.canvas, world,
      new Vector3((rect.x + rect.width / 2) / WALL.width * WALL.metres[0] - WALL.metres[0] / 2, WALL.metres[1] / 2 - (rect.y + rect.height / 2) / WALL.height * WALL.metres[1], 0))
    this.canvas.dataset.posterWall = JSON.stringify({ library: state.library, path: state.path, tiles: state.rows.map(row => row.label),
      art: state.rows.filter(row => this.art.get(row) instanceof HTMLImageElement).length, docked: !!this.docked, playing: state.playing,
      transport: state.transport, toggle: point(WALL_BUTTONS['lib-toggle']),
      seek: point(WALL_TIMELINE),
      tile0: point(wallTileRect(0)), next: point(WALL_BUTTONS['lib-library-next']), stop: point(WALL_BUTTONS['lib-stop']) })
  }

  private draw(state: WallState) {
    const ctx = this.texture.getContext() as unknown as Ctx
    const { width, height } = WALL
    const back = ctx.createLinearGradient(0, 0, 0, height)
    back.addColorStop(0, '#2a1630'); back.addColorStop(0.55, '#0e0c1a'); back.addColorStop(1, '#07060c')
    ctx.fillStyle = back; ctx.fillRect(0, 0, width, height)
    ctx.textBaseline = 'middle'

    const button = (action: WallButton, enabled: boolean, label = LABELS[action]) => {
      const rect = WALL_BUTTONS[action]
      const down = this.pressed?.action === action
      box(ctx, rect, 28)
      ctx.fillStyle = down ? '#f2c46b' : enabled ? '#3a2b52' : '#1b1626'; ctx.fill()
      ctx.lineWidth = 3; ctx.strokeStyle = enabled ? '#f2c46b' : '#4a4058'; ctx.stroke()
      ctx.fillStyle = down ? '#241204' : enabled ? '#ffe9b8' : '#6d627c'
      ctx.font = '700 40px system-ui, sans-serif'; ctx.textAlign = 'center'
      ctx.fillText(label, rect.x + rect.width / 2, rect.y + rect.height / 2 + 2)
    }
    const many = state.available && state.libraries > 0
    button('lib-library-prev', many); button('lib-library-next', many)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffd98a'; ctx.font = '800 54px Georgia, serif'
    ctx.fillText(fit(ctx, state.library, 1180), width / 2, state.path ? 46 : 64)
    if (state.path) { ctx.fillStyle = '#d8c7a6'; ctx.font = '500 30px system-ui, sans-serif'; ctx.fillText(fit(ctx, state.path, 1180), width / 2, 96) }

    if (!state.rows.length) {
      ctx.fillStyle = '#d8c7a6'; ctx.font = 'italic 44px Georgia, serif'
      const text = !state.available ? 'Join a private room to open the library' : state.status || 'Nothing here yet'
      wrap(ctx, text, 1200, 3).forEach((line, i) => ctx.fillText(line, width / 2, 440 + i * 60))
    }
    state.rows.forEach((row, index) => {
      const rect = wallTileRect(index)
      const artRect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height - 76 }
      const image = this.art.get(row)
      ctx.save()
      box(ctx, artRect, 22); ctx.clip()
      if (image instanceof HTMLImageElement && image.naturalWidth) {
        const scale = Math.max(artRect.width / image.naturalWidth, artRect.height / image.naturalHeight)
        const w = image.naturalWidth * scale, h = image.naturalHeight * scale
        ctx.drawImage(image, artRect.x + (artRect.width - w) / 2, artRect.y + (artRect.height - h) / 4, w, h)
      } else {
        const tint = ctx.createLinearGradient(artRect.x, artRect.y, artRect.x + artRect.width, artRect.y + artRect.height)
        tint.addColorStop(0, 'hsl(' + row.hue + ' 65% 40%)'); tint.addColorStop(1, 'hsl(' + ((row.hue + 40) % 360) + ' 60% 14%)')
        ctx.fillStyle = tint; ctx.fillRect(artRect.x, artRect.y, artRect.width, artRect.height)
        ctx.textAlign = 'center'
        ctx.fillStyle = '#ffffff30'; ctx.font = '400 110px system-ui, sans-serif'
        ctx.fillText(GLYPH[row.kind], artRect.x + artRect.width / 2, artRect.y + 80)
        ctx.fillStyle = '#fff7e6'; ctx.font = '800 34px Georgia, serif'
        const lines = wrap(ctx, row.label, artRect.width - 32, 4)
        lines.forEach((line, i) => ctx.fillText(line, artRect.x + artRect.width / 2, artRect.y + artRect.height - 30 - (lines.length - 1 - i) * 40))
      }
      ctx.restore()
      const down = this.pressed?.action === index
      box(ctx, artRect, 22); ctx.lineWidth = down ? 8 : 2
      ctx.strokeStyle = down ? '#ffd98a' : '#ffffff33'; ctx.stroke()
      ctx.textAlign = 'left'
      ctx.fillStyle = '#f7ecd6'; ctx.font = '700 34px system-ui, sans-serif'
      ctx.fillText(fit(ctx, row.label, rect.width), rect.x, rect.y + rect.height - 50)
      ctx.fillStyle = '#bda985'; ctx.font = '500 26px system-ui, sans-serif'
      ctx.fillText(fit(ctx, GLYPH[row.kind] + '  ' + row.detail, rect.width), rect.x, rect.y + rect.height - 16)
    })

    const transport = state.transport
    if (transport) {
      button('lib-previous', transport.previous, transport.kind === 'video' ? '−15s' : 'Previous')
      button('lib-toggle', transport.toggle, transport.running ? 'Pause' : 'Play')
      button('lib-next', transport.next, transport.kind === 'video' ? '+15s' : 'Next')
      if (transport.duration) {
        const { x, y, width, height } = WALL_TIMELINE
        const centre = y + height - 16
        const progress = width * Math.min(1, transport.position / transport.duration)
        ctx.fillStyle = '#3a2b52'; ctx.fillRect(x, centre - 6, width, 12)
        ctx.fillStyle = '#ffcf7d'; ctx.fillRect(x, centre - 6, progress, 12)
        ctx.beginPath(); ctx.arc(x + progress, centre, 12, 0, Math.PI * 2); ctx.fill()
        ctx.font = '600 28px system-ui, sans-serif'; ctx.textAlign = 'left'
        ctx.fillText(timeLabel(transport.position) + ' / ' + timeLabel(transport.duration), x, y + 14)
      }
    }
    button('lib-up', state.up); button('lib-page-prev', state.page > 0); button('lib-page-next', state.page < state.pages - 1); button('lib-stop', !!state.playing)
    ctx.textAlign = 'center'; ctx.fillStyle = state.playing ? '#ff9ac8' : '#bda985'; ctx.font = '600 30px system-ui, sans-serif'
    ctx.fillText(fit(ctx, state.playing ? 'Now: ' + state.playing : state.rows.length ? state.status : '', 560), 1040, 934)
    this.texture.update()
  }

  dispose() { this.texture.dispose(); this.mesh.material?.dispose(); this.mesh.dispose() }
}

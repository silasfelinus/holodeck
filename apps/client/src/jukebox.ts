// The jukebox: a cabinet in the room that music plays from. Its display shows
// the track and has previous / play-pause / next / stop buttons and a way into
// the music library on the poster wall. Used by pointing at it, like the wall.
// Local only: it drives the same private playback as the browser.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { PickingInfo, Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import { JUKEBOX_BUTTONS, JUKEBOX_COLORS, JUKEBOX_DISPLAY, JUKEBOX_PARTS, jukeboxActionAt, jukeboxPose } from './jukeboxLayout'
import type { JukeboxAction } from './jukeboxLayout'
import { pagePoint } from './posterWall'

export type JukeboxState = { available: boolean; canPlay?: boolean; music: boolean; playing: boolean; running: boolean; shuffle: boolean; title: string; detail: string }
export type JukeboxControls = { jukeboxSnapshot(): JukeboxState; jukeboxActivate(action: JukeboxAction): void }
type Ctx = CanvasRenderingContext2D

function fit(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  let cut = text.length
  while (cut > 1 && ctx.measureText(text.slice(0, cut) + '…').width > width) cut--
  return text.slice(0, cut).trimEnd() + '…'
}

export class Jukebox {
  private root: TransformNode
  private display: Mesh
  private texture: DynamicTexture
  private glow: StandardMaterial
  private materials: StandardMaterial[] = []
  private meshes: Mesh[] = []
  private state?: JukeboxState
  private drawn = ''
  private checked = -Infinity
  private pressed?: { action: JukeboxAction; until: number }
  private spawn?: Pose

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly controls: JukeboxControls) {
    this.root = new TransformNode('jukebox', scene)
    const material = (name: keyof typeof JUKEBOX_COLORS) => {
      const made = new StandardMaterial('jukebox-' + name, scene)
      made.diffuseColor = Color3.FromHexString(JUKEBOX_COLORS[name])
      made.specularColor = Color3.Black()
      if (name === 'glow') { made.emissiveColor = Color3.FromHexString(JUKEBOX_COLORS.glow); made.disableLighting = true }
      this.materials.push(made)
      return made
    }
    const made = { body: material('body'), trim: material('trim'), glow: material('glow'), grille: material('grille') }
    this.glow = made.glow
    for (const name of Object.keys(made) as (keyof typeof made)[]) {
      const parts = JUKEBOX_PARTS.filter(part => part.material === name).map(part => {
        const [a, b, c] = part.size
        const mesh = part.shape === 'box' ? MeshBuilder.CreateBox('jukebox-part', { width: a, height: b, depth: c }, scene)
          : MeshBuilder.CreateCylinder('jukebox-part', { diameterTop: a, height: b, diameterBottom: c, tessellation: 32 }, scene)
        mesh.position.copyFromFloats(...part.position)
        if (part.rotation) mesh.rotation.copyFromFloats(...part.rotation)
        return mesh
      })
      const merged = Mesh.MergeMeshes(parts, true)
      if (!merged) continue
      merged.name = 'jukebox-' + name; merged.material = made[name]; merged.parent = this.root
      merged.isPickable = false; merged.checkCollisions = false
      this.meshes.push(merged)
    }
    this.display = MeshBuilder.CreatePlane('jukebox-display', { width: JUKEBOX_DISPLAY.metres[0], height: JUKEBOX_DISPLAY.metres[1] }, scene)
    this.display.parent = this.root
    this.display.position.copyFromFloats(0, JUKEBOX_DISPLAY.centre, -0.325)
    this.display.checkCollisions = false
    const surface = new StandardMaterial('jukebox-display-surface', scene)
    surface.disableLighting = true
    surface.emissiveColor = Color3.Black(); surface.diffuseColor = Color3.Black(); surface.specularColor = Color3.Black()
    this.texture = new DynamicTexture('jukebox-display-frame', { width: JUKEBOX_DISPLAY.width, height: JUKEBOX_DISPLAY.height }, scene, true)
    surface.emissiveTexture = this.texture
    this.display.material = surface
    this.materials.push(surface)
    this.root.setEnabled(false)
  }

  update(spawn: Pose | undefined, room: string | undefined, now: number) {
    if (!spawn || !room) {
      if (this.root.isEnabled()) { this.root.setEnabled(false); this.drawn = ''; this.spawn = undefined; delete this.canvas.dataset.jukebox }
      return
    }
    if (spawn !== this.spawn) {
      const pose = jukeboxPose(spawn)
      this.root.position.copyFromFloats(pose.position[0], pose.position[1], -pose.position[2])
      const [x, y, z, w] = pose.rotation
      this.root.rotationQuaternion = new Quaternion(-x, -y, z, w)
      this.root.setEnabled(true)
      this.spawn = spawn
    }
    // The tubes breathe while a track is running.
    const pulse = this.state?.running ? 0.75 + 0.25 * Math.sin(now / 260) : 0.45
    this.glow.emissiveColor = Color3.FromHexString(JUKEBOX_COLORS.glow).scale(pulse)
    if (now - this.checked < 200) return
    this.checked = now
    const state = this.state = this.controls.jukeboxSnapshot()
    if (this.pressed && now > this.pressed.until) this.pressed = undefined
    const signature = JSON.stringify([state, this.pressed?.action])
    if (signature !== this.drawn) { this.drawn = signature; this.draw(state) }
    // For the browser smoke and support: the state, and where two buttons fall on the page.
    const world = this.display.computeWorldMatrix(true)
    const point = (action: JukeboxAction) => {
      const rect = JUKEBOX_BUTTONS[action], [w, h] = JUKEBOX_DISPLAY.metres
      return pagePoint(this.scene, this.canvas, world, new Vector3((rect.x + rect.width / 2) / JUKEBOX_DISPLAY.width * w - w / 2, h / 2 - (rect.y + rect.height / 2) / JUKEBOX_DISPLAY.height * h, 0))
    }
    this.canvas.dataset.jukebox = JSON.stringify({ ...state, browse: point('browse'), stop: point('stop'), shuffleButton: point('shuffle') })
  }

  /** Act on a pick of the display. True when the pick was on the display at all. */
  pick(info: PickingInfo | null): boolean {
    if (!info?.hit || info.pickedMesh !== this.display) return false
    const uv = info.getTextureCoordinates()
    const action = uv ? jukeboxActionAt(uv.x * JUKEBOX_DISPLAY.width, (1 - uv.y) * JUKEBOX_DISPLAY.height) : null
    if (action && this.enabled(action)) {
      this.pressed = { action, until: performance.now() + 350 }
      this.controls.jukeboxActivate(action)
      this.checked = -Infinity
    }
    return true
  }

  private enabled(action: JukeboxAction) {
    const state = this.state
    if (!state?.available || !state.music) return false
    if (state.canPlay === false) return action === 'browse'
    if (action === 'shuffle') return state.shuffle
    return action === 'browse' || action === 'toggle' || state.playing
  }

  private draw(state: JukeboxState) {
    const ctx = this.texture.getContext() as unknown as Ctx
    const { width, height } = JUKEBOX_DISPLAY
    const back = ctx.createLinearGradient(0, 0, 0, height)
    back.addColorStop(0, '#2b1238'); back.addColorStop(1, '#0a0812')
    ctx.fillStyle = back; ctx.fillRect(0, 0, width, height)
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
    ctx.fillStyle = '#49e6d4'; ctx.font = '800 40px Georgia, serif'
    ctx.fillText('♪  J U K E B O X  ♪', width / 2, 46)
    ctx.fillStyle = '#ffd98a'; ctx.font = '800 60px Georgia, serif'
    const title = !state.available ? 'Join a private room' : !state.music ? 'No music library' : state.playing ? state.title : 'Pick some music'
    ctx.fillText(fit(ctx, title, width - 60), width / 2, 140)
    ctx.fillStyle = '#d8c7a6'; ctx.font = '500 36px system-ui, sans-serif'
    ctx.fillText(fit(ctx, state.playing ? state.detail : state.available && state.music ? state.canPlay === false ? 'Browse music · sign in to play' : 'Browse opens your music on the poster wall' : '', width - 60), width / 2, 220)
    const labels: Record<JukeboxAction, string> = { previous: '⏮', toggle: state.playing && state.running ? '⏸' : '▶', next: '⏭', stop: '■', browse: 'Browse music', shuffle: 'Shuffle play' }
    for (const action of Object.keys(JUKEBOX_BUTTONS) as JukeboxAction[]) {
      const rect = JUKEBOX_BUTTONS[action], on = this.enabled(action), down = this.pressed?.action === action
      ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.width, rect.height, 30)
      ctx.fillStyle = down ? '#49e6d4' : on ? '#3a2b52' : '#1b1626'; ctx.fill()
      ctx.lineWidth = 4; ctx.strokeStyle = on ? '#49e6d4' : '#4a4058'; ctx.stroke()
      ctx.fillStyle = down ? '#06221f' : on ? '#eafffb' : '#6d627c'
      ctx.font = action === 'browse' || action === 'shuffle' ? '700 44px system-ui, sans-serif' : '700 72px system-ui, sans-serif'
      ctx.fillText(labels[action], rect.x + rect.width / 2, rect.y + rect.height / 2 + 4)
    }
    this.texture.update()
  }

  dispose() {
    this.texture.dispose()
    for (const mesh of this.meshes) mesh.dispose()
    this.display.dispose()
    for (const material of this.materials) material.dispose()
    this.root.dispose()
  }
}

// Kind Robots games on a surface (t-045): the picture on a table or a screen,
// and the hands on it. Parent `surface.root` wherever the game belongs; the
// picture is 16:10 and faces the root's -z, so a table lies its root on its
// back. While nobody plays, the surface shows a card that says how to start.
//
//   const table = games.add({ name: 'my-table', game: 'slime-city', width: 1.5 })
//   table.root.parent = myRoom; table.root.position.set(…)
//   table.active = visitorIsHere   // each frame; the game waits when nobody is
//
// Flat page: click the picture, then the mouse, wheel and keyboard are the
// game's until you click elsewhere. VR: point and pull the trigger, or touch
// the picture with the controller itself; the pointing hand's stick scrolls.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Scalar, StandardMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Ray, Scene } from '@babylonjs/core'
import { GAMES, GAME_KEYS, GAME_PICTURE } from '../../../packages/scene-protocol/games.ts'
import type { GameId } from '../../../packages/scene-protocol/games.ts'
import { captionLines } from './cinemaLayout'
import { GameClient } from './gameClient'
import { flatGameTap, flatGameTarget, isFlatGame } from './flatGame'
import type { GameView } from './gameClient'
import { GAME_ASPECT, dialogButtonAt, DIALOG_CARD, surfacePoint, touchDepth } from './gameSurfaceLayout'

export type GameHand = {
  side: 'left' | 'right'
  ray: Ray
  trigger: boolean
  /** The controller's front end, for touching the picture itself. */
  tip?: Vector3
}
export type GameCard = { title: string; line: string; note: string }
export type GameSurfaceOptions = {
  name: string
  game: GameId
  /** Metres; the height follows (16:10). */
  width: number
  /** Paints the card shown while nobody plays, in the room's own style. The canvas is 1280 by 800. */
  paint?: (context: CanvasRenderingContext2D, card: GameCard) => void
  layerMask?: number
}

function plainCard(context: CanvasRenderingContext2D, card: GameCard) {
  const { width, height } = GAME_PICTURE
  context.fillStyle = '#0b1424'; context.fillRect(0, 0, width, height)
  context.textAlign = 'center'; context.textBaseline = 'middle'
  context.fillStyle = '#f4f7fb'; context.font = 'bold 120px sans-serif'; context.fillText(card.title, width / 2, height * 0.38, width - 120)
  context.fillStyle = '#ffdca3'; context.font = '56px sans-serif'; context.fillText(card.line, width / 2, height * 0.6, width - 120)
  context.fillStyle = '#b9c4d4'; context.font = '38px sans-serif'
  captionLines(card.note, line => context.measureText(line).width, width - 200, 2).forEach((line, i) => context.fillText(line, width / 2, height * 0.74 + i * 50))
}

/** What the card says for each state. */
export function gameCard(view: GameView, own: GameId, immersive: boolean, flat = false): GameCard {
  const title = GAMES[own].label
  if (flat && (view.phase === 'idle' || view.phase === 'signed-out')) return { title, line: 'Play', note: 'Opens the full game. Back to Holodeck brings you here again.' }
  if (view.phase === 'signed-out') return { title, line: 'Sign in to play', note: 'Sign in with Kind Robots on the Holodeck page. One sign-in opens every room and game.' }
  if (view.game === own && view.phase === 'opening') return { title, line: 'Opening…', note: 'The first time takes a few seconds.' }
  if (view.game === own && view.phase === 'failed') return { title, line: 'Not playing', note: view.note }
  return { title, line: immersive ? 'Touch to play' : 'Click to play', note: 'The real game, on your own account.' }
}

type CabinetKey = string
type Hand = 'left' | 'right' | 'mouse'

export class GameSurface {
  private physical = new Map<AbstractMesh, CabinetKey>()
  private pushed = new Map<Hand, AbstractMesh>()

  addPhysicalKey(mesh: AbstractMesh, code: CabinetKey) { this.physical.set(mesh, code) }
  removePhysicalKeys(keys: readonly AbstractMesh[]) { for (const [hand, mesh] of this.pushed) if (keys.includes(mesh)) this.pushPhysical(hand); for (const key of keys) this.physical.delete(key) }
  releaseCabinetKeys() { this.releasePhysical() }
  private releasePhysical(by?: Hand) {
    for (const [hand] of this.pushed) if (!by || by === hand) this.pushPhysical(hand)
  }
  private pushPhysical(by: Hand, mesh?: AbstractMesh) {
    const old = this.pushed.get(by)
    if (old === mesh) return
    if (old) {
      this.pushed.delete(by)
      if (![...this.pushed.values()].includes(old)) {
        old.scaling.y = 1
        const key = this.physical.get(old)
        if (typeof key === 'string') this.games.client.input({ type: 'key', code: key, down: false })
      }
    }
    if (!mesh || !mesh.isEnabled() || !this.physical.has(mesh)) return
    const key = this.physical.get(mesh)!
    if (!this.playing) { if (this.games.client.view().phase === 'idle' || this.games.client.view().phase === 'failed') this.start(); return }
    const first = ![...this.pushed.values()].includes(mesh)
    this.pushed.set(by, mesh)
    if (first) { mesh.scaling.y = .5; this.games.client.input({ type: 'key', code: key, down: true }) }
  }
  readonly root: TransformNode
  readonly mesh: Mesh
  /** Whether a visitor is at this surface. Set it each frame, or whenever it changes. */
  active = false
  /** Called when the state changes, for lights and signs around the table. */
  onChange: (view: GameView) => void = () => {}
  private readonly texture: DynamicTexture
  private readonly material: StandardMaterial
  private readonly cursor: Mesh
  private readonly question: Mesh
  private readonly questionTexture: DynamicTexture
  private shown = ''
  private asked = ''
  private live = false
  private absent = 0
  private resume = false
  private readonly held = { left: false, right: false }
  private readonly touching = { left: false, right: false }
  private pressed: 'left' | 'right' | 'mouse' | null = null
  private last = { x: 0.5, y: 0.5 }
  private wheelRest = 0
  readonly height: number

  constructor(readonly games: GameTables, readonly options: GameSurfaceOptions, private readonly scene: Scene) {
    const { name, width } = options
    this.height = width / GAME_ASPECT
    this.root = new TransformNode(name, scene)
    this.mesh = MeshBuilder.CreatePlane(name + '-picture', { width, height: this.height }, scene)
    this.mesh.parent = this.root
    this.texture = new DynamicTexture(name + '-picture', { width: GAME_PICTURE.width, height: GAME_PICTURE.height }, scene, true, Texture.TRILINEAR_SAMPLINGMODE)
    this.texture.anisotropicFilteringLevel = 4
    this.texture.wrapU = this.texture.wrapV = Texture.CLAMP_ADDRESSMODE
    const unlit = (key: string, texture: DynamicTexture | null) => {
      const material = new StandardMaterial(name + '-' + key, scene)
      material.disableLighting = true
      material.diffuseColor = material.specularColor = Color3.Black()
      if (texture) material.emissiveTexture = texture
      material.fogEnabled = false
      return material
    }
    this.material = unlit('picture', this.texture)
    this.mesh.material = this.material
    this.cursor = MeshBuilder.CreateTorus(name + '-cursor', { diameter: 0.022, thickness: 0.005, tessellation: 16 }, scene)
    this.cursor.rotation.x = Math.PI / 2
    this.cursor.parent = this.root
    const glow = unlit('cursor', null)
    glow.emissiveColor = new Color3(1, 1, 1)
    this.cursor.material = glow
    this.question = MeshBuilder.CreatePlane(name + '-question', { width: width * DIALOG_CARD.width, height: this.height * DIALOG_CARD.height }, scene)
    this.question.parent = this.root
    this.question.position.z = -0.012
    this.questionTexture = new DynamicTexture(name + '-question', { width: 800, height: 400 }, scene, true)
    this.question.material = unlit('question', this.questionTexture)
    for (const mesh of [this.cursor, this.question]) { mesh.isPickable = false; mesh.setEnabled(false) }
    for (const mesh of [this.mesh, this.cursor, this.question]) { mesh.checkCollisions = false; if (options.layerMask !== undefined) mesh.layerMask = options.layerMask }
    this.draw(games.client.view())
  }

  get playing() { const view = this.games.client.view(); return view.game === this.options.game && view.phase === 'playing' && this.games.owner === this }

  /** Turns the surface over to another game: a whole street of shop fronts shares one. What was being played there is put away. */
  show(game: GameId, paint?: GameSurfaceOptions['paint']) {
    if (this.options.game !== game) { this.blur(); this.games.release(this); this.resume = false; this.live = false }
    this.options.game = game; this.options.paint = paint
    this.repaint()
  }
  /** Draws the card again, for a picture that has come since. */
  repaint() { if (this.shown !== 'live') this.shown = ''; this.draw(this.games.client.view()) }

  /** Per frame, from GameTables. */
  update(milliseconds: number) {
    const { client } = this.games, view = client.view(), mine = this.games.owner === this
    this.absent = this.active ? 0 : this.absent + milliseconds
    // Someone who walks away leaves the game waiting; coming back sits them down again.
    if (mine && this.absent > 4000 && (view.phase === 'playing' || view.phase === 'opening')) { this.resume = true; this.blur(); client.pause() }
    else if (this.resume && this.active) { this.resume = false; if (view.phase === 'idle' && (mine || !this.games.owner)) this.start() }
    if (!mine) { this.draw(view); return }
    if (view.phase !== 'playing') this.draw(view)
    const picture = client.takePicture()
    if (picture) {
      try {
        const internal = this.texture.getInternalTexture()
        // Straight from the decoder to the graphics chip: no copy through a 2D canvas.
        if (internal && view.phase === 'playing') { this.scene.getEngine().updateDynamicTexture(internal, picture as unknown as HTMLCanvasElement, true); this.live = true; this.shown = 'live' }
      } finally { picture.close() }
    }
    this.ask(view)
    const listener = this.scene.activeCamera
    if (listener) {
      const at = this.mesh.getAbsolutePosition(), away = at.subtract(listener.globalPosition), distance = away.length()
      const right = listener.getDirection(Vector3.Right())
      client.speaker.hear(this.active ? 0.8 / (1 + Math.max(0, distance - 0.8) * 0.7) : 0, distance > 0.05 ? Scalar.Clamp(Vector3.Dot(away.scale(1 / distance), right) * 0.5, -0.5, 0.5) : 0)
    }
  }

  private draw(view: GameView) {
    const mine = this.games.owner === this
    if (mine && view.phase === 'playing' && this.live) return
    const card = gameCard(mine ? view : { ...view, game: null, phase: view.phase === 'signed-out' ? 'signed-out' : 'idle' }, this.options.game, this.games.immersive, this.games.hasFlatGame(this.options.game)), key = JSON.stringify(card)
    if (key === this.shown) return
    this.shown = key
    this.live = false
    const context = this.texture.getContext() as unknown as CanvasRenderingContext2D
    context.save()
    ;(this.options.paint ?? plainCard)(context, card)
    context.restore()
    this.texture.update(true)
  }
  /** A question the page asked with a browser dialog, which its picture cannot show. */
  private ask(view: GameView) {
    const dialog = view.phase === 'playing' ? view.dialog : null, key = dialog ? JSON.stringify(dialog) : ''
    if (key === this.asked) return
    this.asked = key
    this.question.setEnabled(!!dialog)
    if (!dialog) return
    const c = this.questionTexture.getContext() as unknown as CanvasRenderingContext2D
    c.fillStyle = '#170f1e'; c.fillRect(0, 0, 800, 400)
    c.strokeStyle = '#ff299e'; c.lineWidth = 10; c.strokeRect(5, 5, 790, 390)
    c.fillStyle = '#fff4d9'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '34px sans-serif'
    captionLines(dialog.message, line => c.measureText(line).width, 720, 5).forEach((line, i) => c.fillText(line, 400, 52 + i * 44))
    const button = (x: number, width: number, label: string, color: string) => {
      c.fillStyle = color; c.fillRect(x, 290, width, 84)
      c.fillStyle = '#170f1e'; c.font = 'bold 40px sans-serif'; c.fillText(label, x + width / 2, 334)
    }
    if (dialog.choice) { button(40, 345, 'Cancel', '#b978ff'); button(415, 345, 'OK', '#d5ff22') } else button(40, 720, 'OK', '#d5ff22')
    this.questionTexture.update(true)
  }

  private start() { this.games.take(this); this.games.client.play(this.options.game) }

  /** A press at a point of the picture (fractions from its top left). */
  private down(by: 'left' | 'right' | 'mouse', at: { x: number; y: number }, button: 'left' | 'right' | 'middle' = 'left') {
    const { client } = this.games, view = client.view()
    if (!this.playing) { if (!(this.games.owner === this && view.phase === 'opening') && view.phase !== 'signed-out') this.start(); return }
    client.speaker.unlock()
    if (view.dialog) {
      const answer = dialogButtonAt(at.x, at.y, view.dialog.choice)
      if (answer !== null) client.input({ type: 'dialog', accept: answer })
      return
    }
    if (this.pressed && this.pressed !== by) return
    this.pressed = by
    client.input({ type: 'button', button, down: true, ...at })
  }
  private up(by: 'left' | 'right' | 'mouse', button: 'left' | 'right' | 'middle' = 'left') {
    if (this.pressed !== by) return
    this.pressed = null
    this.games.client.input({ type: 'button', button, down: false, ...this.last })
  }
  private hover(at: { x: number; y: number }) { this.last = at; if (this.playing) this.games.client.move(at.x, at.y) }

  private fraction(info: PickingInfo | null | undefined) {
    if (!info?.hit || info.pickedMesh !== this.mesh) return null
    const uv = info.getTextureCoordinates()
    return uv ? surfacePoint(uv.x, uv.y) : null
  }
  owns(mesh: AbstractMesh | null | undefined) { return mesh === this.mesh || !!mesh && mesh.isEnabled() && this.physical.has(mesh) }

  mouse(kind: 'down' | 'move' | 'up', info: PickingInfo | null, button: 'left' | 'right' | 'middle') {
    const key = info?.pickedMesh
    if (kind === 'up') this.releasePhysical('mouse')
    if (key && this.physical.has(key)) {
      if (kind === 'down' && button === 'left') this.pushPhysical('mouse', key)
      return true
    }
    const at = this.fraction(info)
    if (at) this.hover(at)
    if (kind === 'down' && at) this.down('mouse', at, button)
    else if (kind === 'up') this.up('mouse', button)
    return !!at
  }
  wheel(notches: number) { if (this.playing && notches) this.games.client.input({ type: 'wheel', dx: 0, dy: notches }) }

  /** One headset frame: whichever hand is on the picture moves its pointer. Returns the hands that are on it. */
  hands(hands: readonly GameHand[], blocked: (ray: Ray, distance: number) => boolean): ('left' | 'right')[] {
    const on: ('left' | 'right')[] = []
    let shown = false
    const size = { width: this.options.width, height: this.height }, inverse = this.mesh.computeWorldMatrix(true).clone().invert()
    for (const { side, ray, trigger, tip } of hands) {
      let physical: AbstractMesh | undefined, closest = Infinity
      for (const control of this.physical.keys()) {
        if (!control.isEnabled()) continue
        const hit = ray.intersectsMesh(control as Mesh)
        const touching = tip && control.getAbsolutePosition().subtract(tip).length() < .026
        const distance = touching ? 0 : hit.distance
        if ((touching || hit.hit && !blocked(ray, distance)) && distance < closest) {
          physical = control; closest = distance
        }
      }
      if (physical) {
        this.up(side)
        this.held[side] = trigger
        this.pushPhysical(side, trigger || closest === 0 ? physical : undefined)
        on.push(side)
        continue
      }
      this.releasePhysical(side)
      let at: { x: number; y: number } | null = null, press = trigger
      const touch = tip ? touchDepth(Vector3.TransformCoordinates(tip, inverse).asArray() as [number, number, number], size, this.touching[side]) : null
      if (touch) { at = touch.at; this.touching[side] = touch.pressed; press ||= touch.pressed }
      else {
        this.touching[side] = false
        const hit = ray.intersectsMesh(this.mesh)
        if (hit.hit && !blocked(ray, hit.distance)) { hit.pickedMesh = this.mesh; at = this.fraction(hit) }
      }
      const was = this.held[side]
      this.held[side] = press
      if (!at) { if (was && !press || this.pressed === side) this.up(side); continue }
      on.push(side)
      // The hand that is pressing keeps the pointer; otherwise the first one on the picture has it.
      if (!this.pressed || this.pressed === side) if (!shown) {
        shown = true
        this.hover(at)
        this.cursor.position.set((at.x - 0.5) * size.width, (0.5 - at.y) * size.height, -0.004)
      }
      if (press && !was) this.down(side, at)
      else if (!press && was) this.up(side)
    }
    for (const side of ['left', 'right'] as const) if (!hands.some(hand => hand.side === side)) { this.releasePhysical(side); this.held[side] = this.touching[side] = false; this.up(side) }
    this.cursor.setEnabled(shown && this.playing)
    return on
  }
  /** The pointing hand's stick, -1 (away) to 1, scrolls the page. */
  stick(tilt: number, seconds: number) {
    if (!this.playing || Math.abs(tilt) < 0.25) { this.wheelRest = 0; return }
    this.wheelRest -= tilt * Math.abs(tilt) * seconds * 14
    const whole = Math.trunc(this.wheelRest)
    if (whole) { this.wheelRest -= whole; this.wheel(whole) }
  }

  /** Lets go of everything. */
  blur() { this.releasePhysical(); for (const by of ['left', 'right', 'mouse'] as const) this.up(by); this.held.left = this.held.right = this.touching.left = this.touching.right = false; this.cursor.setEnabled(false) }

  dispose() {
    this.blur()
    this.games.forget(this)
    this.root.dispose(false, true)
    this.texture.dispose(); this.questionTexture.dispose()
  }
}

const captureStillHere = (surface: GameSurface, game: GameId) => surface.active && surface.options.game === game

/** Every game surface in Holodeck, sharing one seat: sitting down at one gets up from another. */
export class GameTables {
  readonly client = new GameClient()
  owner: GameSurface | null = null
  immersive = false
  private readonly surfaces = new Set<GameSurface>()
  private focused: GameSurface | null = null
  private readonly keys = new Set<string>()
  private readonly removers: (() => void)[] = []
  private readonly playButton = document.querySelector<HTMLButtonElement>('#flat-game-play')
  private flatCandidate: GameSurface | null = null
  private pendingTap: { from: PointerEvent; surface: GameSurface; game: GameId } | null = null

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly onFocus: (focused: boolean) => void,
    private readonly openFlat?: (url: URL) => void) {
    this.client.onChange = () => { for (const surface of this.surfaces) surface.onChange(this.client.view()); this.tell() }
    const listen = <K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, handler as EventListener, options)
      this.removers.push(() => target.removeEventListener(type, handler as EventListener, options))
    }
    const button = (event: MouseEvent) => (['left', 'middle', 'right'] as const)[event.button]
    listen(canvas, 'pointerdown', event => {
      if (this.immersive || event.pointerType === 'xr') return
      const info = this.under(event), surface = [...this.surfaces].find(one => one.active && one.owns(info?.pickedMesh)), which = button(event)
      this.pendingTap = null
      if (!surface || !which) { this.blur(); return }
      if (which === 'left' && event.isPrimary && this.flatFor(surface)) {
        this.blur()
        this.pendingTap = { from: event, surface, game: surface.options.game }
        return
      }
      if (surface.playing) this.focus(surface)
      surface.mouse('down', info, which)
    })
    listen(canvas, 'pointermove', event => {
      const tap = this.pendingTap
      if (tap && event.pointerId === tap.from.pointerId && !flatGameTap(tap.from, event)) this.pendingTap = null
      if (!this.immersive && this.focused) this.focused.mouse('move', this.under(event), 'left')
    })
    listen(window, 'pointerup', event => {
      const which = button(event), tap = this.pendingTap
      if (tap && event.pointerId === tap.from.pointerId) {
        this.pendingTap = null
        if (which === 'left' && captureStillHere(tap.surface, tap.game) && flatGameTap(tap.from, event) && tap.surface.owns(this.under(event)?.pickedMesh)) this.playFlat(tap.surface)
      }
      if (!this.immersive && which) this.focused?.mouse('up', this.under(event), which)
    })
    listen(window, 'pointercancel', () => { this.pendingTap = null })
    if (this.playButton) listen(this.playButton, 'click', () => { if (this.flatCandidate) this.playFlat(this.flatCandidate) })
    listen(canvas, 'wheel', event => {
      if (!this.focused?.owns(this.under(event)?.pickedMesh)) return
      event.preventDefault()
      this.focused.wheel(-Math.sign(event.deltaY))
    }, { passive: false })
    listen(canvas, 'contextmenu', event => { if (this.focused) event.preventDefault() })
    listen(window, 'keydown', event => this.key(event, true), { capture: true })
    listen(window, 'keyup', event => this.key(event, false), { capture: true })
    listen(window, 'blur', () => { this.pendingTap = null; this.blur() })
  }

  hasFlatGame(game: GameId) { return !!this.openFlat && isFlatGame(game, this.immersive) }
  private flatFor(surface: GameSurface) {
    return this.hasFlatGame(surface.options.game) && surface.active && surface.root.isEnabled() && !surface.playing &&
      !(this.owner === surface && this.client.view().phase === 'opening')
  }
  private playFlat(surface: GameSurface) {
    const url = this.flatFor(surface) && flatGameTarget(surface.options.game, this.immersive)
    if (url) this.openFlat?.(url)
  }
  private offerFlatGame() {
    if (!this.playButton) return
    let next: GameSurface | null = null, closest = Infinity
    const eyes = this.scene.activeCamera?.position
    if (eyes) for (const surface of this.surfaces) if (this.flatFor(surface)) {
      const distance = Vector3.DistanceSquared(eyes, surface.mesh.getAbsolutePosition())
      if (distance < closest) { next = surface; closest = distance }
    }
    this.flatCandidate = next
    this.playButton.hidden = !next
    if (next) {
      const label = 'Play ' + GAMES[next.options.game].label
      if (this.playButton.textContent !== label) this.playButton.textContent = label
    }
  }
  add(options: GameSurfaceOptions) {
    const surface = new GameSurface(this, options, this.scene)
    this.surfaces.add(surface)
    return surface
  }
  forget(surface: GameSurface) { this.surfaces.delete(surface); if (this.focused === surface) this.blur(); if (this.owner === surface) { this.client.stop(); this.owner = null } }
  /** Whoever was playing at this one is done there. */
  release(surface: GameSurface) { if (this.focused === surface) this.blur(); if (this.owner === surface) { this.client.stop(); this.owner = null } }
  take(surface: GameSurface) { if (this.owner !== surface) { this.owner?.blur(); if (this.owner) this.client.stop(); this.owner = surface } }
  /** Whether a mesh is one of the pictures: their presses are answered here and nowhere else. */
  owns(mesh: AbstractMesh | null | undefined) { for (const surface of this.surfaces) if (surface.active && surface.owns(mesh)) return true; return false }

  /** The mouse and the keyboard are with one of the pictures. */
  get hasKeys() { return !!this.focused }
  /** Somebody stands at a screen and its game is on. */
  get inPlay() { return !!this.owner?.active && this.owner.playing }

  update(milliseconds: number, immersive: boolean) {
    if (immersive !== this.immersive) { this.immersive = immersive; this.pendingTap = null; this.blur() }
    this.offerFlatGame()
    if (this.focused && !this.focused.playing) this.blur()
    for (const surface of this.surfaces) surface.update(milliseconds)
    if (this.owner) this.tell()
  }
  /** One headset frame. Returns the surface each hand is on, for its stick. */
  xrFrame(hands: readonly GameHand[], solid: (mesh: AbstractMesh) => boolean): Partial<Record<'left' | 'right', GameSurface>> {
    const on: Partial<Record<'left' | 'right', GameSurface>> = {}
    for (const surface of this.surfaces) {
      if (!surface.active) { surface.hands([], () => true); continue }
      const blocked = (ray: Ray, distance: number) => { const hit = this.scene.pickWithRay(ray, solid); return !!hit?.hit && hit.distance < distance - 0.02 }
      for (const side of surface.hands(hands, blocked)) on[side] ??= surface
    }
    return on
  }

  private under(event: MouseEvent) {
    const bounds = this.canvas.getBoundingClientRect()
    return this.scene.pick(event.clientX - bounds.left, event.clientY - bounds.top)
  }
  private focus(surface: GameSurface) { if (this.focused === surface) return; this.blur(); this.focused = surface; this.onFocus(true) }
  /** Give the mouse and keyboard back to the room. */
  blur() {
    for (const code of this.keys) this.client.input({ type: 'key', code, down: false })
    this.keys.clear()
    if (!this.focused) return
    this.focused.blur()
    this.focused = null
    this.onFocus(false)
  }
  private key(event: KeyboardEvent, down: boolean) {
    if (!this.focused || event.ctrlKey || event.metaKey || event.altKey) return
    const known = Object.hasOwn(GAME_KEYS, event.code)
    if (!known && !(down && event.key.length === 1)) return
    event.preventDefault(); event.stopPropagation()
    if (!known) { this.client.input({ type: 'text', text: event.key }); return }
    if (down) this.keys.add(event.code)
    else if (!this.keys.delete(event.code)) return
    this.client.input({ type: 'key', code: event.code, down })
  }
  /** For the browser smoke and for support. */
  private tell() {
    const view = this.client.view()
    this.canvas.dataset.game = JSON.stringify({ surface: this.owner?.options.name ?? null, game: view.game, phase: view.phase, note: view.note, pictures: this.client.pictures, focused: !!this.focused })
  }
  dispose() {
    for (const surface of [...this.surfaces]) surface.dispose()
    this.client.disconnect()
    for (const remove of this.removers) remove()
  }
}

// Alien Midwife on stage (projects/alien-midwife in Conductor; docs/alien-midwife.md).
// Everything that happens is packages/alien-midwife, which knows nothing of engines: this file
// gives it hands, eyes and a pointer, and puts what it answers on the screen, in the ears and
// in the controllers.
import { Mesh, Quaternion, ShaderMaterial, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Camera, Scene } from '@babylonjs/core'
import { BARE, Flat } from '../../../packages/alien-midwife/flat.ts'
import { Game } from '../../../packages/alien-midwife/game.ts'
import type { HandIn, Input } from '../../../packages/alien-midwife/game.ts'
import { inkPath } from '../../../packages/alien-midwife/glyphs.ts'
import { keep, recall } from '../../../packages/alien-midwife/keep.ts'
import type { Kept } from '../../../packages/alien-midwife/keep.ts'
import { clamp, facing } from '../../../packages/alien-midwife/math.ts'
import { roughly } from '../../../packages/alien-midwife/mold.ts'
import { ATTRIBUTES, FRAGMENT, UNIFORMS, VERTEX } from '../../../packages/alien-midwife/paint.ts'
import { STEPS, fresh } from '../../../packages/alien-midwife/shift.ts'
import { placesOf } from './roomSet.ts'
import { FITS, KIT, Sound, larder } from '../../../packages/alien-midwife/sound.ts'
import type { Larder } from '../../../packages/alien-midwife/sound.ts'
import type { Show } from '../../../packages/alien-midwife/stage.ts'
import { LIGHT, restock, stocked } from '../../../packages/alien-midwife/stock.ts'
import { NAMES } from '../../../packages/alien-midwife/tools.ts'
import type { Vec3 } from '../../../packages/alien-midwife/math.ts'

const KEY = 'holodeck.alien-midwife.v1'
/** How tall the ward takes somebody to be, and how far from its middle a stick will take them. */
const TALL = 1.6, ROAM = 0.85, STRIDE = 1.15
export type WardHand = { side: 'left' | 'right'; at: Vector3; ahead: Vector3; up: Vector3; grip: boolean; trigger: boolean; busy: boolean }
type Player = { move: (turn: number, about: Vec3, step: Vec3) => void }
type Actions = { leave: () => void; haptic: (side: 'left' | 'right', strength: number) => void; store: Storage | null }

export class MidwifeWard {
  player: Player | null = null
  private readonly root: TransformNode
  private readonly drawn: { mesh: Mesh; show: Show; paint: ShaderMaterial }[] = []
  private game: Game | null = null; private flat: Flat | null = null; private kept: Kept
  private coming: Promise<void> | null = null; private built = false
  private context: AudioContext | null = null; private sound: Sound | null = null; private larder: Larder | null = null; private fits: typeof FITS[keyof typeof FITS] = FITS.full
  private inside = false; private worn = false; private saveIn = 0; private hands: WardHand[] = []; private snapped = false; private lift = 0; private measured = 0
  private readonly hud = document.createElement('div'); private readonly verbs: HTMLButtonElement[] = []; private readonly name = document.createElement('p'); private readonly tips = document.createElement('p'); private told = ''; private readonly bar = document.createElement('div'); private readonly held = document.createElement('div'); private unsure = 0
  private lens: { camera: Camera; fov: number } | null = null; private frame = 0
  private readonly scene: Scene; private readonly canvas: HTMLCanvasElement; private readonly origin: Vec3; private readonly acts: Actions

  constructor(scene: Scene, canvas: HTMLCanvasElement, origin: Vec3, acts: Actions) {
    this.scene = scene; this.canvas = canvas; this.origin = origin; this.acts = acts; this.kept = recall(acts.store, KEY)
    this.root = new TransformNode('alien-midwife', scene); this.root.position.set(...origin); this.root.setEnabled(false); this.dress()
    // For tests and pictures.
    canvas.addEventListener('holodeck:midwife-peek', event => { (event as CustomEvent<unknown[]>).detail.push(this.game, this.flat) })
  }
  /** Somebody is busy here: the tablet keeps out of the way of the buttons. */
  get inPlay() { return this.inside }
  /** Has the ward made while they are still on their way. */
  prepare() {
    if (this.coming) return this.coming
    // Every headset but the newest gets the lighter one.
    const light = /OculusBrowser/.test(navigator.userAgent) && !/Quest 3/.test(navigator.userAgent); if (light) roughly(LIGHT)
    this.fits = light ? FITS.small : /OculusBrowser/.test(navigator.userAgent) ? FITS.headset : FITS.full
    // The orchestra tunes up on the way in as well.
    this.larder ??= larder(() => new Worker(new URL('../../../packages/alien-midwife/sound.worker.ts', import.meta.url), { type: 'module' }), { ...this.fits, places: placesOf(KIT) })
    return this.coming = restock(() => new Worker(new URL('../../../packages/alien-midwife/stock.worker.ts', import.meta.url), { type: 'module', name: light ? 'light' : 'full' }))
  }
  /** A gamepad's stick looks round: radians to the right, and down. */
  look(yaw: number, tilt: number) { this.flat?.turn(yaw, tilt) }
  /** They are through the door. */
  enter() { void this.prepare(); this.flat?.home(); this.measured = 0; this.lift = 0 }

  // ---- Making it
  private build() {
    this.built = true; this.begin(this.kept.shift ? new Game(this.kept.shift) : new Game(fresh(this.kept.births + 1)))
    for (const show of this.game!.shows) {
      const { sheet } = show, mesh = new Mesh('midwife-' + sheet.name, this.scene), data = new VertexData(), m = sheet.mesh, turned = new Uint32Array(m.indices.length)
      // Babylon goes round a face the other way.
      for (let i = 0; i < turned.length; i += 3) { turned[i] = m.indices[i]!; turned[i + 1] = m.indices[i + 2]!; turned[i + 2] = m.indices[i + 1]! }
      data.positions = m.positions; data.normals = m.normals; data.colors = m.colors; data.indices = turned; data.applyToMesh(mesh); mesh.setVerticesData('look', m.looks, false, 4); mesh.setVerticesData('part', m.parts, false, 1)
      mesh.hasVertexAlpha = false; mesh.parent = this.root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true
      const paint = new ShaderMaterial('midwife-' + sheet.name, this.scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: [...ATTRIBUTES], uniforms: [...UNIFORMS], needAlphaBlending: sheet.glass })
      if (sheet.glass) paint.disableDepthWrite = true
      mesh.material = paint; this.drawn.push({ mesh, show, paint })
    }
  }
  private begin(game: Game) {
    this.game = game; game.onLeave = () => this.acts.leave(); this.drawn.forEach((d, i) => { d.show = game.shows[i]! })
    if (this.flat) this.flat.game = game; else { this.flat = new Flat(this.canvas, game); this.flat.onPick = () => this.say() }
  }
  /** A new patient. */
  again() { if (this.game?.state.done) this.kept.births++; this.kept.shift = null; if (this.built) this.begin(new Game(fresh(this.kept.births + 1))); this.save(); this.flat?.home() }
  private save() { const s = this.game?.state; this.kept.shift = s && !s.done ? s : null; keep(this.acts.store, KEY, this.kept) }

  // ---- What the page has to say, when there is no headset
  private dress() {
    const { hud } = this; hud.className = 'midwife-hud'; hud.hidden = true
    const { bar } = this; bar.className = 'midwife-verbs'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'What an empty hand does')
    const icon = (word: Parameters<typeof inkPath>[0]) => `<svg viewBox="-1.15 -1.15 2.3 2.3" aria-hidden="true"><path d="${inkPath(word)}"/></svg>`
    BARE.forEach((bare, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = icon(bare) + `<span>${bare[0]!.toUpperCase()}${bare.slice(1)}</span><kbd>${i + 1}</kbd>`; b.addEventListener('click', () => { this.flat?.pick(bare); this.canvas.focus() }); this.verbs.push(b); bar.append(b) })
    const side = document.createElement('div'); side.className = 'midwife-side'
    const small = (label: string, word: Parameters<typeof inkPath>[0], act: (b: HTMLButtonElement) => void) => { const b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = icon(word); b.addEventListener('click', () => { act(b); this.canvas.focus() }); side.append(b); return b }
    small('Ask for a hint', 'partner', () => this.game?.hint()); const ear = small('Sound', 'power', b => { this.kept.sound = !this.kept.sound; b.setAttribute('aria-pressed', String(this.kept.sound)); this.tune(); this.save() }); ear.setAttribute('aria-pressed', String(this.kept.sound)); const band = small('Music', 'sing', b => { this.kept.music = !this.kept.music; b.setAttribute('aria-pressed', String(this.kept.music)); this.tune(); this.save() }); band.setAttribute('aria-pressed', String(this.kept.music)); small('Start over with a new patient', 'again', b => {
      // Only on a second press, once there is something to lose.
      if (this.game?.state.hello && !this.game.state.done && !this.unsure) { const sure = () => { this.unsure = 0; b.classList.remove('sure'); b.title = 'Start over with a new patient'; b.setAttribute('aria-label', b.title) }; this.unsure = window.setTimeout(sure, 5000); b.classList.add('sure'); b.title = 'Press again to leave this patient and start over'; b.setAttribute('aria-label', b.title); return }
      clearTimeout(this.unsure); this.unsure = 0; b.classList.remove('sure'); this.again()
    })
    this.held.className = 'midwife-verbs'; this.held.hidden = true; this.held.setAttribute('role', 'group'); this.held.setAttribute('aria-label', 'What to do with what you hold')
    this.name.className = 'midwife-name'; this.tips.className = 'midwife-tips'; hud.append(this.name, this.tips, bar, this.held, side); this.canvas.parentElement?.append(hud)
  }
  private say() {
    const { flat, game } = this; if (!flat || !game) return
    const { tool, item, setting, blow } = game.inHand, told = [flat.bare, tool, item, setting, blow, game.state.hello, game.state.done, game.amok, !!game.state.asleep].join(); if (told === this.told) return; this.told = told
    this.verbs.forEach((b, i) => b.setAttribute('aria-pressed', String(BARE[i] === flat.bare)))
    // With something in hand, the row is about that instead: a finger has no wheel and no Q.
    this.bar.hidden = !!tool || !!item; this.held.hidden = !this.bar.hidden
    if (!this.held.hidden) {
      const act = (label: string, key: string, run: () => void) => { const b = document.createElement('button'); b.type = 'button'; const word = document.createElement('span'), k = document.createElement('kbd'); word.textContent = label; k.textContent = key; b.append(word, k); b.addEventListener('click', () => { run(); this.canvas.focus() }); return b }
      this.held.replaceChildren(...tool === 'resonator' ? Array.from({ length: 8 }, (_, i) => { const b = act(String(i + 1), '', () => this.game?.play(i + 1)); b.className = 'midwife-note'; return b }) : tool === 'stimulator' ? [act('Change strength', 'R', () => this.game?.switch_())] : tool === 'extractoplasm' ? [act('Suck or blow', 'R', () => this.game?.switch_())] : [], act('Put it back', 'Q', () => this.game?.putBack()))
    }
    this.name.textContent = tool ? NAMES[tool] + (tool === 'stimulator' ? ' ' + '•'.repeat(setting) : tool === 'extractoplasm' ? blow ? ' (blowing)' : ' (sucking)' : '') : ''
    this.tips.textContent = game.state.done ? 'Shift over. The door is behind you, and there is always another patient.' : tool === 'resonator' ? 'Press its bulbs, or 1 to 8 (with Shift, the notes between)' : tool === 'lullaby' ? game.amok ? 'Click a baby, or close to one' : 'Click to bring it down on something' : tool === 'extractoplasm' && !game.amok && game.state.asleep ? 'Hold it on whoever is asleep' : tool ? 'Click or hold to use it' : item ? 'Click where it should go' : game.state.hello ? 'Drag, or point near an edge, to look round · click to touch or take' : 'Somebody is waving at you. Wave back: click the hand.'
  }

  /** As loud as they like it: the music, and everything else. */
  private tune() { this.sound?.volume(this.kept.sound && this.kept.music ? 0.8 : 0, this.kept.sound ? 0.8 : 0) }

  // ---- Every frame
  /** What two hands in a headset did, and where a stick wants to go. */
  headset(hands: readonly WardHand[], walk: { x: number; y: number }, turn: number, seconds: number, eyes: Vector3, ahead: Vector3) {
    this.hands = [...hands]
    if (!this.player) return
    const snap = Math.abs(turn) > 0.7; if (snap && !this.snapped) this.player.move(Math.sign(turn) * Math.PI / 6, [eyes.x, eyes.y, eyes.z], [0, 0, 0]); this.snapped = snap || this.snapped && Math.abs(turn) > 0.4
    if (Math.hypot(walk.x, walk.y) > 0.18) {
      const l = Math.hypot(ahead.x, ahead.z) || 1, s = ahead.x / l, c = ahead.z / l, k = STRIDE * seconds, dx = (c * walk.x - s * walk.y) * k, dz = (-s * walk.x - c * walk.y) * k, x = eyes.x - this.origin[0], z = eyes.z - this.origin[2], far = Math.hypot(x + dx, z + dz)
      if (far < ROAM || far < Math.hypot(x, z)) this.player.move(0, [eyes.x, eyes.y, eyes.z], [dx, 0, dz])
    }
  }
  update(inside: boolean, camera: Camera | null, seconds: number, worn: boolean, awake: boolean) {
    if (inside !== this.inside) { this.inside = inside; this.root.setEnabled(inside); if (inside) void this.prepare(); else this.away() }
    if (!inside || !camera) return
    if (!this.built) { if (!stocked() && this.coming && ++this.frame < 900) { void this.coming.then(() => { this.frame = 900 }); return } this.build() }
    const game = this.game!, flat = this.flat!; this.worn = worn
    this.hud.hidden = worn; flat.awake = !worn
    if (!awake) { void this.context?.suspend(); return }
    if (this.context?.state === 'suspended') void this.context.resume()
    if (!this.context && (worn || navigator.userActivation?.hasBeenActive)) try { this.context = new AudioContext(); this.sound = new Sound(this.context, { ...this.fits, ...(this.larder ? { shelf: this.larder.shelf } : {}) }); this.tune() } catch { /* it will be a quiet birth */ }
    const input = worn ? this.wearing(camera, seconds) : flat.step(seconds)
    if (!worn) { this.lens ??= { camera, fov: camera.fov }; camera.fov = flat.fov; this.holdEyes(camera) }
    game.update(seconds, input)
    for (const { hand, much } of game.felt) if (hand !== 'mouse') this.acts.haptic(hand, much); game.felt.length = 0
    if (this.sound) { this.sound.worn = worn; this.sound.update(game, seconds, input.eyes, input.look) } else game.heard.length = 0
    if (!worn) this.say()
    this.saveIn -= seconds; if (game.changed && this.saveIn < 0) { game.changed = false; this.saveIn = 2; this.save() }
    this.canvas.dataset.midwifeStep = game.shift.step
    this.paint(game, input.eyes)
  }
  /** On the page the eyes are the ward's own, whatever the camera's keys and mouse just did. */
  holdEyes(camera: Camera) {
    const flat = this.flat; if (!flat || this.worn || !this.inside || !this.built) return
    const eyes = camera as Camera & { rotationQuaternion?: Quaternion | null; rotation?: Vector3 }
    eyes.position.set(this.origin[0] + flat.eyes[0], this.origin[1] + flat.eyes[1], this.origin[2] + flat.eyes[2]); if (eyes.rotationQuaternion) eyes.rotationQuaternion = null; eyes.rotation?.set(-flat.pitch, flat.yaw, 0)
  }
  private wearing(camera: Camera, seconds: number): Input {
    const at = camera.globalPosition, tall = at.y - this.origin[1], ahead = camera.getForwardRay(1).direction, up = camera.getDirection(Vector3.Up())
    // Somebody who sits, or is ten, has the floor brought up to them once they have settled.
    if (this.measured < 1 && tall > 0.5) { this.measured += seconds; const want = clamp(TALL - 0.04 - tall, 0, 0.62); this.lift += ((want < 0.08 ? 0 : want) - this.lift) * Math.min(1, seconds * 6); this.root.position.y = this.origin[1] - this.lift }
    const own = (v: Vector3): Vec3 => [v.x - this.origin[0], v.y - this.root.position.y, v.z - this.origin[2]], side = Vector3.Cross(new Vector3(0, 1, 0), ahead).normalize()
    const hands: HandIn[] = this.hands.map(h => ({ id: h.side, at: own(h.at), turn: facing([h.ahead.x, h.ahead.y, h.ahead.z], [h.up.x, h.up.y, h.up.z]), grip: h.grip, trigger: h.trigger, away: h.busy }))
    return { eyes: own(at), look: [ahead.x, ahead.y, ahead.z], tilt: Math.asin(clamp(Vector3.Dot(up, side), -1, 1)), hands }
  }
  /** The headset's own middle moved: whoever wears it may have sat down. */
  recentred() { this.measured = 0 }
  private readonly eye = Vector3.Zero()
  private paint(game: Game, eyes: Readonly<Vec3>) {
    const { air } = game, k = this.root.position; this.eye.set(eyes[0], eyes[1], eyes[2]); void k
    for (const { mesh, show, paint } of this.drawn) {
      const { sheet, shake } = show; if (mesh.isEnabled(false) !== sheet.shown) mesh.setEnabled(sheet.shown); if (!sheet.shown) continue
      paint.setArray4('parts', sheet.parts as unknown as number[]); paint.setArray4('dents', air.dents as unknown as number[]); paint.setArray4('pushes', air.pushes as unknown as number[]); paint.setArray4('lamps', air.lamps as unknown as number[]); paint.setArray4('shadows', air.shadows as unknown as number[])
      paint.setVector4('shake', { x: shake[0], y: shake[1], z: shake[2], w: shake[3] } as never); paint.setFloat('time', air.time); paint.setVector3('eye', this.eye)
    }
  }
  private away() {
    this.hud.hidden = true; if (this.flat) this.flat.awake = false; this.hands = []; if (this.game) { this.game.putBack(this.game.left); this.game.putBack(this.game.right); this.game.putBack() } if (this.built) this.save()
    if (this.lens) { this.lens.camera.fov = this.lens.fov; this.lens = null } void this.context?.suspend(); delete this.canvas.dataset.midwifeStep; this.root.position.y = this.origin[1]
  }
  dispose() { this.away(); this.flat?.dispose(); this.larder?.close(); this.sound?.dispose(); void this.context?.close(); this.hud.remove(); for (const { mesh, paint } of this.drawn) { mesh.dispose(); paint.dispose() } this.root.dispose() }
}
export const WARD_STEPS = STEPS

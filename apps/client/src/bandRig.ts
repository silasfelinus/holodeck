// The Band Stage's drums, keyboard and ukulele, laid out like the owner's real
// ones (owner direction 2026-12-23). It draws them where the saved rig says,
// says what a tip or a ray plays, and has the two ways to change the layout:
// Adjust (take a part with the trigger, or press − and + on the board) and
// Line up (touch the real instrument, and the player is moved so the drawn one
// lies over it). Which part is where is packages/band/rig.ts; the boards are
// bandRigLayout.ts. Sound stays with bandRoom.ts.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Scene } from '@babylonjs/core'
import { DEFAULT_RIG, DRUM_PARTS, KEY_DEPTH, LINE_UP_ORDER, MAX_CAPO, RIG_LABELS, TRACE_ORDER, WHITE_KEYS, axes, fromPart, isCymbal, keyMiddles, keyOn, lineUpKeys, lineUpKit,
  nudge, onFloor, outerRadius, overStrings, padUnder, resetStation, stationOf, toPart, traceKit, withPart, zoneAt } from '../../../packages/band/rig.ts'
import type { DrumPart, FloorMove, LinedUp, PadHit, Pose, PoseField, Rig, RigPart, RigStation, Touches, Vec3 } from '../../../packages/band/rig.ts'
import { KitFinder, RestingEnds, placeKit } from '../../../packages/band/motion.ts'
import { capo, cymbalPad, drumModule, fretAt, kickPad, keyboardCase, keyboardStand, meshPad, pedal, pianoKeys, tube, ukulele } from './bandRigShapes.ts'
import type { Shape } from './bandRigShapes.ts'
import { BOARD_PX, BOARD_SIZE, RIG_BOARD, RIG_SPOT, RIG_STATIONS, boardActionAt, boardLayout, toStation } from './bandRigLayout.ts'
import type { Board, BoardView, PlayView } from './bandRigLayout.ts'
import { loadRig, saveRig } from './bandRigStore.ts'
import type { SavedRig } from './bandRigStore.ts'

type Side = 'left' | 'right'
/** What something on the rig plays. */
export type RigPlay = { kind: 'drum'; part: DrumPart; zone: PadHit['zone'] } | { kind: 'key'; midi: number } | { kind: 'strum' }
/** A controller's tip or a tracked fingertip, in stage-local metres. */
export type RigTip = { side: Side; at: Vec3; rotation?: Quaternion | null; /** A hand closed round a stick. */ stick?: boolean; /** Where that stick ends. */ end?: Vec3 }
export type RigHooks = {
  haptic(side: Side, strength: number): void
  /** Turns and steps the player over the floor: `turn` radians about a station's spot, then the step, all stage-local. */
  move(station: RigStation, move: FloorMove): void
  /** Whether the player can be put back where the last line-up left them, and doing it. */
  canReturn(station: RigStation): boolean
  comeBack(station: RigStation): void
  /** Called when the layout has changed and was saved here. */
  saved(rig: SavedRig): void
  /** The player's head, stage-local. */
  head(): Vec3
  /** Playing along: what its board shows, its buttons, and that the board was opened or closed. */
  play(station: RigStation): PlayView | null
  playAct(station: RigStation, action: string): void
}

const START: Record<RigStation, string> = {
  drums: 'Laid out like your kit. Line up touches your real pads, so the two sit in the same place.',
  keys: 'All 88 keys at their real size. Line up touches the lowest and the highest one.',
  uke: 'Your concert ukulele at its real size. Swipe the strings, or point and pull the trigger.',
}
const HOW = 'Hold the front of either controller on the middle of it and pull the trigger. Your fingertip and a pinch work too.'
const UNDO = 24
/** Milliseconds of each tip's way that are kept, to see which one just struck. */
const TRAIL = 400
/** Touches nearer than this, in metres, are the same place touched again. */
const SAME = 0.05
/** Metres from a part at which a tip takes it, rather than the ray. */
const REACH = 0.16
const deg = (d: number) => d * Math.PI / 180

type PartView = { node: TransformNode; mesh: Mesh; flash: Mesh; until: number }
type StationView = { root: TransformNode; board: Mesh; texture: DynamicTexture; layout: Board; drawn: string }

export class BandRig {
  rig: Rig
  private saved: SavedRig
  private readonly stations = {} as Record<RigStation, StationView>
  private readonly parts = {} as Record<RigPart, PartView>
  private readonly owners = new Map<AbstractMesh, RigPart>()
  private readonly material: StandardMaterial
  private readonly owned: { dispose(): void }[] = []
  private readonly stands: Mesh
  private readonly standPool: Mesh[] = []
  private readonly module: Mesh
  private keyboardStand: Mesh | null = null
  private keyboardWidth = 0
  private readonly lit: Mesh[] = []
  private readonly capo: Mesh
  private readonly ukeStand: Mesh
  private readonly marker: Mesh
  private readonly chosen: StandardMaterial
  private readonly struck: StandardMaterial
  private mode: { station: RigStation; kind: 'adjust' | 'line-up' | 'play' } | null = null
  private part: RigPart | 'all' = 'all'
  private history: Rig[] = []
  private every = false
  /** Finding the kit from where the sticks land on it, before any touching. */
  private finding = false
  private readonly finder = new KitFinder()
  private tried = 0
  private readonly ends = new RestingEnds()
  private readonly spots: Mesh[] = []
  private touches: { part: string; at: Vec3 }[] = []
  private held: { side: Side; part: RigPart; tip: Vec3; turn: Quaternion | null; pose: Pose } | null = null
  private readonly tips = new Map<Side, RigTip>()
  private trail: { side: Side; at: Vec3; stick: boolean; when: number }[] = []
  private readonly status: Record<RigStation, string> = { ...START }

  constructor(private readonly scene: Scene, parent: TransformNode, private readonly canvas: HTMLCanvasElement, private readonly hooks: RigHooks) {
    this.saved = loadRig()
    this.rig = this.saved.rig
    this.material = new StandardMaterial('band-rig', scene)
    this.material.diffuseColor = Color3.White()
    this.material.specularColor = new Color3(0.12, 0.12, 0.12)
    this.material.specularPower = 28
    this.material.emissiveColor = new Color3(0.1, 0.1, 0.1)
    const glow = (name: string, color: string, alpha: number) => {
      const m = new StandardMaterial('band-rig-' + name, scene)
      m.emissiveColor = Color3.FromHexString(color)
      m.disableLighting = true
      m.alpha = alpha
      return m
    }
    this.chosen = glow('chosen', '#ffd166', 0.45)
    this.struck = glow('struck', '#9fd0ff', 0.75)
    this.owned.push(this.material, this.chosen, this.struck)
    for (const station of RIG_STATIONS) {
      const root = new TransformNode('band-rig-' + station, scene)
      root.parent = parent
      root.position.copyFromFloats(...RIG_SPOT[station])
      const texture = new DynamicTexture('band-rig-board-' + station, { width: BOARD_PX.width, height: BOARD_PX.height }, scene, true)
      const board = MeshBuilder.CreatePlane('band-rig-board-' + station, { width: BOARD_SIZE.width, height: BOARD_SIZE.height }, scene)
      board.parent = root
      board.position.copyFromFloats(...RIG_BOARD[station].at)
      board.rotation.y = deg(RIG_BOARD[station].turn)
      board.checkCollisions = false
      const m = new StandardMaterial('band-rig-board-' + station, scene)
      m.emissiveTexture = texture
      m.diffuseColor = Color3.Black()
      m.disableLighting = true
      board.material = m
      this.owned.push(root, texture, board, m)
      this.stations[station] = { root, board, texture, layout: { buttons: [], texts: [] }, drawn: '' }
    }
    const drums = this.stations.drums.root
    const shapes = new Map<string, Mesh>()
    const shape = (key: string, make: () => Shape) => {
      let mesh = shapes.get(key)
      if (!mesh) { mesh = this.finish(make().build('band-rig-' + key, scene)); shapes.set(key, mesh); return mesh }
      const copy = mesh.clone('band-rig-' + key, null)
      this.owned.push(copy)
      return copy
    }
    for (const part of DRUM_PARTS) {
      const size = DEFAULT_RIG.parts[part].size
      const mesh = part === 'kick' ? shape('kick', () => kickPad(size)) : part === 'hat-pedal' ? shape('pedal', pedal)
        : isCymbal(part) ? shape('cymbal', () => cymbalPad(1)) : part === 'snare' ? shape('snare', () => meshPad(size, true)) : shape('tom', () => meshPad(size, false))
      this.addPart(part, drums, mesh, true)
    }
    // The kick's own pedal stands in front of it, toward the player.
    const kickPedal = shape('pedal', pedal)
    kickPedal.parent = drums
    this.standPool.push(kickPedal)
    this.module = this.finish(drumModule().build('band-rig-module', scene))
    this.module.parent = drums
    this.stands = this.finish(tube().build('band-rig-stands', scene))
    this.stands.parent = drums
    this.stands.isPickable = false

    const keys = this.stations.keys.root
    this.addPart('keys', keys, new Mesh('band-rig-keys', scene), false)
    for (let i = 0; i < 10; i++) {
      const lit = MeshBuilder.CreateBox('band-rig-key-lit', { width: 1, height: 0.004, depth: 1 }, scene)
      lit.parent = this.parts.keys.node
      lit.material = this.struck
      lit.isPickable = false
      lit.checkCollisions = false
      lit.setEnabled(false)
      this.lit.push(lit)
      this.owned.push(lit)
    }
    this.addPart('uke', this.stations.uke.root, this.finish(ukulele().build('band-rig-uke', scene)), true)
    this.ukeStand = this.finish(tube().build('band-rig-uke-stand', scene))
    this.ukeStand.parent = this.stations.uke.root
    this.capo = this.finish(capo().build('band-rig-capo', scene))
    this.capo.parent = this.parts.uke.node
    // A small bright dot at the point that will be measured while lining up.
    this.marker = MeshBuilder.CreateSphere('band-rig-marker', { diameter: 0.014, segments: 8 }, scene)
    this.marker.parent = parent
    this.marker.material = this.chosen
    this.marker.isPickable = false
    this.marker.checkCollisions = false
    this.marker.setEnabled(false)
    this.owned.push(this.marker)
    // A disc where each pad was found, so the player sees their real kit appear.
    for (let i = 0; i < 9; i++) {
      const spot = MeshBuilder.CreateDisc('band-rig-spot', { radius: 0.1, tessellation: 28, sideOrientation: Mesh.DOUBLESIDE }, scene)
      spot.parent = parent
      spot.rotation.x = Math.PI / 2
      spot.material = this.chosen
      spot.isPickable = false
      spot.checkCollisions = false
      spot.setEnabled(false)
      this.spots.push(spot)
      this.owned.push(spot)
    }
    this.place()
    this.draw()
    canvas.dataset.bandRig = 'ready'
  }

  private finish(mesh: Mesh) {
    mesh.material = this.material
    mesh.useVertexColors = true
    mesh.checkCollisions = false
    this.owned.push(mesh)
    return mesh
  }
  private addPart(part: RigPart, root: TransformNode, mesh: Mesh, pickable: boolean) {
    const node = new TransformNode('band-rig-part-' + part, this.scene)
    node.parent = root
    mesh.parent = node
    mesh.isPickable = pickable
    if (pickable) this.owners.set(mesh, part)
    const flash = MeshBuilder.CreateDisc('band-rig-flash', { radius: 1, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE }, this.scene)
    flash.parent = node
    flash.rotation.x = Math.PI / 2
    flash.position.y = isCymbal(part) ? 0.012 : 0.01
    flash.isPickable = false
    flash.checkCollisions = false
    flash.setEnabled(false)
    this.owned.push(node, flash)
    this.parts[part] = { node, mesh, flash, until: 0 }
  }

  // ---- Drawing the layout ----
  /** Puts everything where the rig says; stands and the keyboard's width follow. */
  private place() {
    for (const part of [...DRUM_PARTS, 'keys', 'uke'] as const) {
      const p = this.rig.parts[part], view = this.parts[part]
      view.node.position.set(p.x, p.y, p.z)
      view.node.rotation.set(-deg(p.tilt), deg(p.turn), deg(p.lean))
      if (part === 'keys') continue
      const k = part === 'uke' ? p.size : isCymbal(part) ? p.size : outerRadius(part, p) / outerRadius(part, DEFAULT_RIG.parts[part])
      view.mesh.scaling.set(k, part === 'uke' ? k : 1, k)
      const r = part === 'uke' ? p.size * 0.16 : part === 'hat-pedal' ? 0.08 : p.size / 2
      view.flash.scaling.set(r, r, 1)
    }
    this.placeKeyboard()
    this.placeStands()
    const size = this.rig.parts.uke.size, back = fromPart(this.rig.parts.uke, [0, -0.13 * size, -0.05 * size])
    this.ukeStand.position.set(back[0], 0, back[2])
    this.ukeStand.scaling.set(0.03, Math.max(0.05, back[1]), 0.03)
    this.capo.scaling.setAll(size)
    // Off the strings it waits clipped to the head, where players keep it.
    this.capo.position.z = (this.rig.capo ? (fretAt(this.rig.capo) + 0.012) : 0.665) * size
  }
  private placeKeyboard() {
    const p = this.rig.parts.keys, node = this.parts.keys.node
    if (this.keyboardWidth !== p.size) {
      this.keyboardWidth = p.size
      const old = this.parts.keys.mesh
      for (const child of old.getChildMeshes()) { this.owners.delete(child); child.dispose() }
      for (const black of [false, true]) {
        const keys = pianoKeys(p.size, black).build('band-rig-' + (black ? 'blacks' : 'whites'), this.scene)
        keys.material = this.material
        keys.parent = old
        keys.isPickable = true
        this.owners.set(keys, 'keys')
      }
      const body = keyboardCase(p.size).build('band-rig-case', this.scene)
      body.material = this.material
      body.parent = old
      body.isPickable = true
      this.owners.set(body, 'keys')
    }
    // The stand stays upright on the floor under it.
    this.keyboardStand?.dispose()
    this.keyboardStand = keyboardStand(Math.max(0.2, p.y - 0.12)).build('band-rig-keyboard-stand', this.scene)
    this.keyboardStand.material = this.material
    this.keyboardStand.parent = node.parent
    this.keyboardStand.position.set(p.x, 0, p.z)
    this.keyboardStand.rotation.y = deg(p.turn)
  }
  /** The rack: posts under the hi-hat, cymbals and floor tom, bars between them, and an arm to each drum. */
  private placeStands() {
    const at = this.rig.parts, tubes: { from: Vec3; to: Vec3; wide: number }[] = []
    const post = (part: RigPart): Vec3 => { const p = at[part], a = axes(p); return [p.x - a.up[0] * 0.05, p.y - a.up[1] * 0.05, p.z - a.up[2] * 0.05] }
    const bar = Math.max(0.35, Math.min(at['tom-3'].y, at.hat.y) - 0.2)
    const feet = (['hat', 'crash', 'ride', 'tom-3'] as const).map(post)
    for (const top of feet) tubes.push({ from: [top[0], 0, top[2]], to: top, wide: 0.034 })
    const corners = feet.map(f => [f[0], bar, f[2]] as Vec3)
    for (let i = 0; i + 1 < corners.length; i++) tubes.push({ from: corners[i]!, to: corners[i + 1]!, wide: 0.038 })
    const near = (p: Vec3, a: Vec3, b: Vec3): Vec3 => {
      const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / (dx * dx + dz * dz || 1)))
      return [a[0] + dx * t, bar, a[2] + dz * t]
    }
    for (const part of ['tom-1', 'tom-2'] as const) { const p = post(part), to = near(p, corners[1]!, corners[2]!); tubes.push({ from: to, to: [to[0], p[1] - 0.02, to[2]], wide: 0.03 }, { from: [to[0], p[1] - 0.02, to[2]], to: p, wide: 0.024 }) }
    const snare = post('snare'), arm = near(snare, corners[0]!, corners[1]!)
    tubes.push({ from: arm, to: [snare[0], bar, snare[2]], wide: 0.03 }, { from: [snare[0], bar, snare[2]], to: snare, wide: 0.024 })
    // The kick tower's two legs reach the floor.
    const kick = at.kick, k = axes(kick)
    for (const x of [-0.09, 0.09]) tubes.push({ from: [kick.x + k.right[0] * x - k.up[0] * 0.06, 0, kick.z + k.right[2] * x - k.up[2] * 0.06], to: [kick.x + k.right[0] * x - k.up[0] * 0.06, kick.y, kick.z + k.right[2] * x - k.up[2] * 0.06], wide: 0.026 })
    const matrices = new Float32Array(16 * tubes.length)
    const up = Vector3.Up(), axis = new Vector3(), turn = new Quaternion(), node = new TransformNode('band-rig-tube', this.scene)
    tubes.forEach((t, i) => {
      axis.set(t.to[0] - t.from[0], t.to[1] - t.from[1], t.to[2] - t.from[2])
      const length = axis.length()
      Quaternion.FromUnitVectorsToRef(up, length > 1e-6 ? axis.scaleInPlace(1 / length) : up, turn)
      node.position.set(...t.from)
      node.rotationQuaternion = turn
      node.scaling.set(t.wide, Math.max(1e-3, length), t.wide)
      node.computeWorldMatrix(true).copyToArray(matrices, i * 16)
    })
    node.dispose()
    this.stands.thinInstanceSetBuffer('matrix', matrices, 16, true)
    this.stands.alwaysSelectAsActiveMesh = true
    // The module hangs on the hi-hat's post, turned to the player; the kick's pedal lies before its pad.
    this.module.position.set(at.hat.x - 0.2, bar + 0.06, at.hat.z - 0.16)
    this.module.rotation.set(-deg(32), deg(-28), 0)
    const pedalAt = this.standPool[0]!
    const front = fromPart(kick, [0, 0.21, 0])
    pedalAt.position.set(front[0], 0.06, front[2])
    pedalAt.rotation.y = deg(kick.turn)
  }

  private view(station: RigStation): BoardView {
    const mode = this.mode?.station === station ? this.mode.kind : 'home'
    const order = this.order(), done = this.touches.length, play = mode === 'play' ? this.hooks.play(station) : null
    return {
      station, rig: this.rig, mode, part: this.part, canUndo: this.history.length > 0, lined: station !== 'uke' && this.saved.lined[station], canReturn: this.hooks.canReturn(station),
      touch: mode === 'line-up' && this.finding ? { name: '', done: this.finder.found.length, of: TRACE_ORDER.length, every: false, finding: true } : mode === 'line-up' ? { name: this.touchName(this.next() ?? order.at(-1)!), done, of: order.length, every: this.every } : null, status: this.status[station], play,
    }
  }
  /** Redraws the boards that changed. */
  draw() {
    for (const station of RIG_STATIONS) {
      const board = this.stations[station], view = this.view(station)
      const key = JSON.stringify([view.mode, view.part, view.canUndo, view.lined, view.canReturn, view.touch, view.status, view.play, view.mode === 'adjust' ? view.rig : view.rig.capo])
      if (key === board.drawn) continue
      board.drawn = key
      board.layout = boardLayout(view)
      const ctx = board.texture.getContext() as CanvasRenderingContext2D
      ctx.fillStyle = '#0d1630'
      ctx.fillRect(0, 0, BOARD_PX.width, BOARD_PX.height)
      ctx.strokeStyle = view.mode === 'home' ? '#33416b' : '#ffd166'
      ctx.lineWidth = 6
      ctx.strokeRect(3, 3, BOARD_PX.width - 6, BOARD_PX.height - 6)
      ctx.textBaseline = 'middle'
      for (const b of board.layout.buttons) {
        ctx.fillStyle = b.disabled ? '#141b30' : b.active ? '#2f6fd6' : b.go ? '#1f7a48' : '#22305a'
        ctx.fillRect(b.x, b.y, b.w, b.h)
        ctx.strokeStyle = b.disabled ? '#232c4a' : '#5a6da6'
        ctx.lineWidth = 2
        ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2)
        ctx.fillStyle = b.disabled ? '#5b6680' : '#f4f7fb'
        ctx.textAlign = 'center'
        ctx.font = (b.label.length < 3 ? 'bold 40px' : 'bold 26px') + ' sans-serif'
        ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 12)
      }
      for (const t of board.layout.texts) {
        ctx.fillStyle = t.color === 'accent' ? '#7fb8ff' : t.color === 'muted' ? '#b3bdd6' : '#f4f7fb'
        ctx.textAlign = t.align ?? 'left'
        ctx.font = (t.size >= 28 ? 'bold ' : '') + t.size + 'px sans-serif'
        ctx.fillText(t.text, t.x, t.y, BOARD_PX.width - 40)
      }
      board.texture.update(true)
    }
    this.highlight()
    this.canvas.dataset.bandRigMode = this.mode ? this.mode.station + ':' + this.mode.kind : 'play'
  }
  /** The parts being adjusted, or the next one to touch, wear a yellow disc. */
  private highlight() {
    const lit = new Set<RigPart>()
    if (this.mode?.kind === 'adjust') {
      if (this.part !== 'all') lit.add(this.part)
      else if (this.mode.station === 'drums') for (const p of DRUM_PARTS) lit.add(p)
    } else if (this.mode?.kind === 'line-up' && this.mode.station === 'drums' && !this.finding) { const next = this.next(); if (next) lit.add(next as RigPart) }
    for (const [part, view] of Object.entries(this.parts) as [RigPart, PartView][]) {
      if (part === 'keys') continue
      const on = lit.has(part)
      if (on) { view.flash.material = this.chosen; view.flash.setEnabled(true); view.until = Infinity }
      else if (view.until === Infinity) { view.until = 0; view.flash.setEnabled(false) }
    }
    if (this.mode?.kind === 'line-up' && this.mode.station === 'keys') this.lightKeys([this.next() === 'high' ? 108 : 21])
    else if (this.litKeys === 'touch') this.lightKeys([])
    this.litKeys = this.mode?.kind === 'line-up' && this.mode.station === 'keys' ? 'touch' : 'play'
  }
  private litKeys: 'touch' | 'play' = 'play'
  private floating: RigStation | null = null
  private readonly goal = new Vector3()

  // ---- What the stage asks ----
  /** While the layout is being changed nothing plays. */
  get busy() { return this.mode !== null && this.mode.kind !== 'play' }
  /** Whether a station's board is open at playing along. */
  playing(station: RigStation) { return this.mode?.kind === 'play' && this.mode.station === station }
  /** The station whose real instrument is being touched right now. */
  get liningUp(): RigStation | null { return this.mode?.kind === 'line-up' ? this.mode.station : null }
  ours(mesh: AbstractMesh | null | undefined) { return !!mesh && (this.owners.has(mesh) || RIG_STATIONS.some(s => this.stations[s].board === mesh)) }
  /** Whether a ray is on one of the boards' buttons. */
  onButton(info: PickingInfo | null | undefined) {
    const station = RIG_STATIONS.find(s => this.stations[s].board === info?.pickedMesh), uv = station && info!.getTextureCoordinates()
    return !!uv && boardActionAt(this.stations[station!].layout, uv.x * BOARD_PX.width, (1 - uv.y) * BOARD_PX.height) !== undefined
  }
  say(station: RigStation, status: string) { this.status[station] = status; this.draw() }

  flash(part: DrumPart) {
    const view = this.parts[part]
    if (view.until === Infinity) return
    view.flash.material = this.struck
    view.flash.setEnabled(true)
    view.until = performance.now() + 110
  }
  lightKeys(pressed: readonly number[]) {
    const width = this.rig.parts.keys.size, pitch = width / WHITE_KEYS, keys = keyMiddles(width)
    this.lit.forEach((mesh, i) => {
      const k = pressed[i] === undefined ? undefined : keys[pressed[i]! - 21]
      mesh.setEnabled(!!k)
      if (!k) return
      mesh.position.set(k.x, k.black ? 0.013 : 0.002, k.black ? KEY_DEPTH - 0.045 : 0.026)
      mesh.scaling.set(pitch * (k.black ? 0.5 : 0.86), 1, k.black ? 0.085 : 0.044)
    })
  }
  /** Every frame: flashes fade, and while the real instrument is being touched its board floats before the player, who may be facing anywhere. */
  update(eyes: { position: Vector3; forward: Vector3 } | null, seconds: number) {
    const now = performance.now()
    for (const station of RIG_STATIONS) {
      const { board, root } = this.stations[station], home = RIG_BOARD[station]
      const follow = eyes && this.liningUp === station
      if (!follow) {
        if (this.floating === station) { this.floating = null; board.position.copyFromFloats(...home.at); board.rotation.y = deg(home.turn) }
        continue
      }
      const inverse = root.getWorldMatrix().clone().invert()
      const head = Vector3.TransformCoordinates(eyes.position, inverse), ahead = Vector3.TransformNormal(eyes.forward, inverse)
      const flat = Math.hypot(ahead.x, ahead.z)
      if (flat < 0.2) continue
      this.goal.set(head.x + ahead.x / flat * 1.15, head.y + 0.16, head.z + ahead.z / flat * 1.15)
      const ease = this.floating === station ? Math.min(1, seconds * 3) : 1
      this.floating = station
      Vector3.LerpToRef(board.position, this.goal, ease, board.position)
      board.rotation.y = Math.atan2(board.position.x - head.x, board.position.z - head.z)
    }
    for (const view of Object.values(this.parts)) if (view.until && view.until !== Infinity && now > view.until) { view.until = 0; view.flash.setEnabled(false) }
  }

  /** A trigger press or a click on the rig, at a stage-local point; answers what it plays, if anything. */
  press(info: PickingInfo, stage: Vec3, source: string): RigPlay | null {
    const mesh = info.pickedMesh
    const station = RIG_STATIONS.find(s => this.stations[s].board === mesh)
    if (station) {
      const uv = info.getTextureCoordinates()
      const action = uv && boardActionAt(this.stations[station].layout, uv.x * BOARD_PX.width, (1 - uv.y) * BOARD_PX.height)
      if (action) this.act(station, action)
      return null
    }
    const part = mesh && this.owners.get(mesh)
    if (!part) return null
    const local = toStation(stationOf(part), stage)
    if (this.mode && this.busy) {
      if (this.mode.kind === 'adjust' && stationOf(part) === this.mode.station) this.take(part, source)
      return null
    }
    if (part === 'uke') return { kind: 'strum' }
    if (part === 'keys') {
      const [across, , far] = toPart(this.rig.parts.keys, local)
      const midi = keyOn(this.rig.parts.keys.size, across, far)
      return midi === undefined ? null : { kind: 'key', midi }
    }
    if (part === 'hat-pedal') return { kind: 'drum', part: 'hat', zone: 'head' }
    const p = this.rig.parts[part], [across, , far] = toPart(p, local)
    return { kind: 'drum', part, zone: zoneAt(part, p, Math.hypot(across, far)) }
  }
  /** While lining up, a trigger anywhere but the board measures; while adjusting, it takes the part the tip is in. */
  trigger(side: Side): boolean {
    if (!this.mode || !this.busy) return false
    const tip = this.tips.get(side)
    if (this.mode.kind === 'line-up') { if (tip && !this.finding) this.touched(tip.at); return true }
    if (!tip) return false
    const local = toStation(this.mode.station, tip.at)
    let best: RigPart | null = null, distance = REACH
    for (const part of this.mode.station === 'drums' ? DRUM_PARTS : [this.mode.station]) {
      const p = this.rig.parts[part], q = toPart(p, local)
      const off = part === 'keys' ? Math.hypot(Math.max(0, Math.abs(q[0]) - p.size / 2), q[1], Math.max(0, Math.abs(q[2] - 0.15) - 0.2))
        : part === 'uke' ? Math.hypot(Math.max(0, Math.abs(q[0]) - 0.08), q[1], Math.max(0, Math.abs(q[2] - 0.08) - 0.25)) : Math.hypot(Math.max(0, Math.hypot(q[0], q[2]) - outerRadius(part, p)), q[1])
      if (off < distance) { distance = off; best = part }
    }
    if (!best) return false
    this.take(best, side)
    return true
  }
  release(source: string) {
    if (!this.held || this.held.side !== source) return
    this.held = null
    this.store()
    this.draw()
  }

  private take(part: RigPart, source: string) {
    this.part = part
    const tip = source === 'left' || source === 'right' ? this.tips.get(source) : undefined
    if (tip) {
      this.remember()
      this.held = { side: tip.side, part, tip: tip.at, turn: tip.rotation?.clone() ?? null, pose: this.rig.parts[part] }
      this.hooks.haptic(tip.side, 0.4)
    }
    this.draw()
  }

  /** Controller tips or fingertips, every frame: a held part follows, and the measuring dot shows. */
  follow(tips: readonly RigTip[]) {
    this.tips.clear()
    const when = performance.now()
    for (const tip of tips) { this.tips.set(tip.side, tip); if (this.mode?.kind === 'line-up') this.trail.push({ side: tip.side, at: this.finding ? tip.end ?? tip.at : tip.at, stick: tip.stick === true, when }) }
    while (this.trail.length && when - this.trail[0]!.when > TRAIL) this.trail.shift()
    if (this.held) this.carry(this.held)
    if (this.liningUp === 'keys' && !this.touches.length) {
      const rest = this.ends.feed(when, this.tips.get('left')?.at, this.tips.get('right')?.at)
      if (rest) { this.touched(rest[0], 'low'); this.touched(rest[1], 'high') }
    }
    const aim = this.mode?.kind === 'line-up' && !this.finding ? this.tips.get('right') ?? this.tips.get('left') : undefined
    this.marker.setEnabled(!!aim)
    if (aim) this.marker.position.copyFromFloats(...aim.at)
  }
  /** The held part goes with the hand, and turns with it. */
  private carry(held: NonNullable<BandRig['held']>) {
    const tip = this.tips.get(held.side)
    if (!tip) return
    const next = { ...held.pose, x: held.pose.x + tip.at[0] - held.tip[0], y: held.pose.y + tip.at[1] - held.tip[1], z: held.pose.z + tip.at[2] - held.tip[2] }
    if (held.turn && tip.rotation) {
      // How far the wrist has turned since, about the stage's own axes.
      const by = tip.rotation.multiply(Quaternion.Inverse(held.turn)).toEulerAngles()
      const snap = (radians: number) => Math.round(radians * 180 / Math.PI)
      next.turn += snap(by.y)
      if (held.part !== 'keys' && !onFloor(held.part)) next.tilt -= snap(by.x)
    }
    this.rig = withPart(this.rig, held.part, next)
    this.place()
    this.draw()
  }

  /** What a tip at a stage-local point is in. */
  under(stage: Vec3): { pad?: PadHit & { out: number }; strings: boolean; key?: number } {
    const pad = padUnder(this.rig, toStation('drums', stage))
    const keyboard = this.rig.parts.keys, [across, out, far] = toPart(keyboard, toStation('keys', stage))
    const key = out > -0.03 && out < 0.03 ? keyOn(keyboard.size, across, far) : undefined
    return {
      ...(pad ? { pad: { ...pad, out: this.above(pad.part, stage) } } : {}), ...(key === undefined ? {} : { key }), strings: overStrings(this.rig, toStation('uke', stage)),
    }
  }
  /** How far above a pad's face a stage-local point is. */
  above(part: DrumPart, stage: Vec3) { return toPart(this.rig.parts[part], toStation('drums', stage))[1] }

  // ---- Changing the layout ----
  private remember() { this.history = [...this.history.slice(-(UNDO - 1)), this.rig] }
  private change(next: Rig) {
    if (next === this.rig) return
    this.remember()
    this.rig = next
    this.place()
    this.store()
    this.draw()
  }
  private store() {
    this.saved = saveRig({ ...this.saved, rig: this.rig })
    this.hooks.saved(this.saved)
  }
  /** A layout from the account, newer than the one here. */
  adopt(saved: SavedRig) {
    if (this.mode) return
    this.saved = saveRig(saved, saved.savedAt)
    this.rig = saved.rig
    this.place()
    this.draw()
  }
  get current(): SavedRig { return this.saved }

  act(station: RigStation, action: string) {
    const [verb, a, b] = action.split(':')
    if (this.mode?.kind === 'play' && (verb === 'adjust' || verb === 'line-up' || (verb === 'play' && station !== this.mode.station))) this.hooks.playAct(this.mode.station, 'play-close')
    if (verb === 'adjust') {
      this.mode = { station, kind: 'adjust' }
      this.part = station === 'drums' ? 'all' : station
      this.history = []
    } else if (verb === 'play') this.mode = { station, kind: 'play' }
    else if (verb?.startsWith('play-')) this.hooks.playAct(station, verb)
    else if (verb === 'done') { if (this.mode?.kind === 'play') this.hooks.playAct(station, 'play-close'); this.mode = null }
    else if (verb === 'part') this.part = 'all'
    else if (verb === 'nudge') { this.change(nudge(this.rig, station, this.part, a as PoseField, b === '+' ? 1 : -1)); return }
    else if (verb === 'undo') {
      const last = this.history.pop()
      if (last) { this.rig = last; this.place(); this.store() }
    } else if (verb === 'reset') { this.change(resetStation(this.rig, station)); return }
    else if (verb === 'capo') { this.change({ ...this.rig, capo: Math.min(MAX_CAPO, Math.max(0, this.rig.capo + (a === '+' ? 1 : -1))) }); return }
    else if (verb === 'line-up') { if (station === 'drums') this.startFinding(); else this.startLineUp(station, false) }
    else if (verb === 'touch') { this.finishFinding(); this.startLineUp(station, station === 'drums' && !this.saved.lined.drums) }
    else if (verb === 'that-is-all') this.found()
    else if (verb === 'trace') this.startLineUp(station, true)
    else if (verb === 'back') this.touches.pop()
    else if (verb === 'cancel') { this.finishFinding(); this.mode = null; this.touches = []; this.status[station] = 'Stopped. Nothing was changed.' }
    else if (verb === 'return') { this.hooks.comeBack(station); this.status[station] = 'You are back where your real ' + (station === 'drums' ? 'kit' : 'keyboard') + ' is.' }
    this.draw()
  }

  // ---- Lining up ----
  /**
   * The real pad or key says it was just struck, so the tip that came down on
   * it is on it: one tap measures it, with no trigger to find.
   */
  struckReal(part: string, when: number): boolean {
    if (this.mode?.kind !== 'line-up') return false
    let best: { at: Vec3; stick: boolean; fell: number } | undefined
    for (const side of ['left', 'right'] as const) {
      const way = this.trail.filter(t => t.side === side), near = way.filter(t => Math.abs(t.when - when) < 70)
      if (!near.length) continue
      const low = near.reduce((a, b) => b.at[1] < a.at[1] ? b : a)
      const fell = Math.max(...way.filter(t => t.when <= low.when).map(t => t.at[1])) - low.at[1]
      if (!best || fell > best.fell) best = { at: low.at, stick: low.stick, fell }
    }
    if (!best) return false
    if (this.finding) { this.landed(best.at, part as DrumPart); return true }
    if (best.stick) { this.say(this.mode.station, 'Tap it with your fingertip, or the front of a controller. A stick\'s tip is not tracked.'); return false }
    return this.touched(best.at, part)
  }
  /** Whether the kit is being found, and strokes should come here. */
  get finds() { return this.finding && this.liningUp === 'drums' }
  /** A stroke landed on the real kit, at a stage-local point; over a cable the pad says which it was. */
  landed(stage: Vec3, part?: DrumPart) {
    if (!this.finds) return
    this.finder.add(toStation('drums', stage), part && (TRACE_ORDER as readonly string[]).includes(part) ? part : undefined)
    const { places, found } = this.finder
    this.spots.forEach((spot, i) => {
      const place = places[i]
      spot.setEnabled(!!place)
      if (!place) return
      const s = RIG_SPOT.drums, size = found.includes(place) ? 1 : 0.4
      spot.position.set(place.at[0] + s[0], place.at[1] + s[1], place.at[2] + s[2])
      spot.scaling.set(size, size, 1)
    })
    if (found.length >= TRACE_ORDER.length) this.found()
    // A kit traced before needs only a few pads, as soon as they can be nothing else.
    // Tried once for each new one, because comparing every way to name them takes a moment.
    else if (this.saved.lined.drums && found.length >= 4 && found.length > this.tried) { this.tried = found.length; this.found(true) }
    this.draw()
  }
  private found(onlyIfSame = false) {
    const done = placeKit(this.rig, this.finder.found, toStation('drums', this.hooks.head()), this.saved.lined.drums)
    if (onlyIfSame && !(done?.sure && done.kept)) return
    if (!done) { this.status.drums = 'I could not tell your pads apart. Play each one a few more times.'; return }
    this.finishFinding()
    this.settle('drums', done, done.kept ? 'Found your kit, just as it was.' : done.sure ? 'Found your kit. If a pad sits a little off, move it with Adjust the layout, or line up again by touching.'
      : 'Found your kit, but some pads were hard to tell apart. If one is in the wrong place, line up again by touching.')
  }
  private finishFinding() { this.finding = false; this.finder.clear(); for (const spot of this.spots) spot.setEnabled(false) }
  /** What is still to touch, in order; a real pad may be struck in any. */
  private next() { return this.order().find(id => !this.touches.some(t => t.part === id)) }
  private order(): readonly string[] { return this.mode?.station === 'keys' ? ['low', 'high'] : this.every ? TRACE_ORDER : LINE_UP_ORDER }
  private touchName(id: string) { return id === 'low' ? 'The lowest key' : id === 'high' ? 'The highest key' : RIG_LABELS[id as RigPart] }
  private startFinding() {
    this.mode = { station: 'drums', kind: 'line-up' }
    this.finding = true
    this.tried = 0
    this.finder.clear()
    this.touches = []
    this.trail = []
    this.status.drums = 'Put the controllers down and pick up your sticks. Hit every drum and cymbal a few times, in any order. A disc grows on each one I find.' + (this.saved.lined.drums ? ' Four are enough if nothing has moved.' : '')
  }
  private startLineUp(station: RigStation, every: boolean) {
    this.mode = { station, kind: 'line-up' }
    this.every = every
    this.touches = []
    this.trail = []
    // Connected, the real one says itself when and where it is struck.
    const tap = !!this.hooks.play(station)?.gear
    this.status[station] = station === 'keys' ? 'With your own hands: rest a finger on the lowest white key and one on the highest, 5 cm in, and hold still. Or touch them one by one. ' + (tap ? 'It is connected, so pressing each is enough.' : 'With a controller, hold its front there and pull the trigger.')
      : tap ? 'Your kit is connected, so just tap the middle of each pad with a fingertip or the front of a controller, in any order.' : HOW
  }
  /** One touch of the real thing: the next in order, or the named part when the real pad said which it was. */
  touched(stage: Vec3, named?: string): boolean {
    if (this.mode?.kind !== 'line-up') return false
    const { station } = this.mode, order = this.order()
    const at = toStation(station, stage)
    // A trigger pulled where the last touch was measures that one again.
    const last = this.touches.at(-1), again = last && Math.hypot(...last.at.map((v, i) => v - at[i]!)) < SAME ? last.part : undefined
    const id = named ?? again ?? this.next()
    if (!id || !order.includes(id)) return false
    this.touches = [...this.touches.filter(t => t.part !== id), { part: id, at }]
    for (const side of ['left', 'right'] as const) if (this.tips.has(side)) this.hooks.haptic(side, 0.5)
    if (this.touches.length < order.length) { this.draw(); return true }
    const done = this.finishLineUp(station)
    this.touches = []
    if (!done) { this.draw(); return true }
    const cm = Math.round(done.off * 100)
    this.settle(station, done, station === 'keys' ? 'Lined up. The keys you see are the keys you feel.'
      : this.every ? 'Traced. Every pad you see is where your real one is.'
      : done.off > 0.05 ? 'Lined up, but something on the kit has moved ' + cm + ' cm since it was traced. Trace every pad to match it again.'
      : 'Lined up to within ' + Math.max(1, cm) + ' cm.')
    return true
  }
  /** The layout and the player go where the line-up says. */
  private settle(station: RigStation, done: LinedUp, status: string) {
    this.mode = null
    this.remember()
    this.rig = done.rig
    this.saved = { ...this.saved, lined: { ...this.saved.lined, [station]: true } }
    this.place()
    this.store()
    this.hooks.move(station, done.move)
    this.status[station] = status
    this.canvas.dataset.bandRigLined = station
    this.draw()
  }
  private finishLineUp(station: RigStation): LinedUp | undefined {
    const at = (id: string) => this.touches.find(t => t.part === id)!.at
    if (station === 'keys') {
      const done = lineUpKeys(this.rig, at('low'), at('high'))
      if (!done) this.status.keys = 'Those two touches are not a keyboard apart. Try again, lowest key first.'
      return done
    }
    const touches: Touches = Object.fromEntries(this.touches.map(t => [t.part, t.at]))
    const done = this.every ? traceKit(this.rig, touches) : lineUpKit(this.rig, touches)
    if (!done) this.status.drums = 'Those touches were too close together. Try again.'
    return done
  }
  /** The headset was recentred, or the player walked off: the drawn instruments no longer lie over the real ones. */
  lost() { for (const station of ['drums', 'keys'] as const) if (this.saved.lined[station]) this.status[station] = 'Your headset was recentred, so line up again before you play the real one.'; this.draw() }

  /** Where a real key or pad is in stage-local metres, for the trainer's falling notes. */
  station(station: RigStation) { return this.stations[station].root }
  partNode(part: RigPart) { return this.parts[part].node }

  dispose() {
    this.keyboardStand?.dispose()
    for (const child of this.parts.keys.mesh.getChildMeshes()) child.dispose()
    for (const thing of this.owned) thing.dispose()
  }
}

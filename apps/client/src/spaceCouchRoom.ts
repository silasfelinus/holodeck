// The Space Couch (t-050, t-138): a living room with a red couch, a TV and an
// armrest with something in it, and everywhere the couch goes once its button
// is pressed. This file draws what packages/space-couch works out and turns
// presses and sticks into its steps. The couch never moves in the scene; the
// room, the ground and the planets move round it, so whoever sits on it keeps
// a steady floor under them. Local only: nothing is sent to a room.
import { Color3, Color4, Constants, DynamicTexture, Matrix, Mesh, MeshBuilder, Ray, StandardMaterial, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Scene } from '@babylonjs/core'
import { COUCH, CONSOLE, ENTRY_Z, EXIT_Z, LID, RIDER, ROOM, STAND, TV, buttonMesh, couchGlow, couchMesh, floorMesh, housingMesh, lidMesh, roofMesh, roomMesh, roomSolids } from '../../../packages/space-couch/room.ts'
import { FIRST_FLIGHT, HOME, HOME_SCALE, WORLDS, cloudMesh, flakesMesh, frostMesh, groundMesh, mistMesh, skyMesh, solarMesh, starsMesh, veilMesh } from '../../../packages/space-couch/places.ts'
import { GLOBE, HOME_SPEED, STILL, TIMES, ascentAt, autopilot, descentAt, flyStep, steerFrom, stillAt, temperature, wrap } from '../../../packages/space-couch/voyage.ts'
import type { Ascent, Flight, Steer } from '../../../packages/space-couch/voyage.ts'
import { ENCOUNTERS, HOOPS, NEW_TRIP, RACE_END, RACE_START, answer, approach, encounter, flyOn, nearest, raceStep, rivalAt } from '../../../packages/space-couch/encounters.ts'
import type { Keepsake, Race, Trip } from '../../../packages/space-couch/encounters.ts'
import { auditorMesh, buoyMesh, cakeMesh, cocoaMesh, counterfeitMesh, courierMesh, hoopGlowMesh, hoopsMesh, koiMesh, moxMesh, passengerMesh, sanctuaryMesh, tardigradeMesh } from '../../../packages/space-couch/figures.ts'
import { clamp, smooth } from '../../../packages/space-couch/sculpt.ts'
import type { MeshData, Vec3 } from '../../../packages/space-couch/sculpt.ts'
import { cardHit, drawCard, drawDash, drawRace, drawSideButton, drawTv } from './spaceCouchScreens'
import type { DashView, TvPicture } from './spaceCouchScreens'
import { SpaceCouchSound } from './spaceCouchSound'
import { COUCH_SPACE, couchLocal, couchPoint } from './spaceLayout'

/** What the room asks the page to do with whoever is in it. */
export type CouchHost = {
  /** Put these eyes here, facing this way. */
  sit(eyes: Vec3, yaw: number): void
  /** Back on their own feet, eyes at their own height. */
  stand(at: Vec3): void
  /** Out through the doorway. */
  leave(from: Vec3): void
  haptic(strength: number, ms: number): void
  /** The game, on a surface the size of the TV; made on the first visit. */
  tv?(): { root: TransformNode; active: boolean }
  /** How brisk the ride is: 1 is the usual. */
  pace(): number
}
export type CouchMode = 'room' | 'ascent' | 'flight' | 'homeward' | 'descent'
type Sticks = { left: { x: number; y: number }; right: { x: number; y: number } }
type Press = 'lid' | 'launch' | 'quick' | 'side' | 'seat' | 'card' | 'door' | 'tv'
const NO_STICKS: Sticks = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }
const ROOF_OPEN = 1.75
/** Seen from the cushion: the card sits low, so whoever is talking stays in view above it. */
const CARD = { at: [RIDER.x, 0.8, 1.48] as Vec3, size: [1.1, 0.6875] as [number, number], tilt: 0.62 }
const FACING = new Set(['lighthouse', 'sanctuary', 'auditor', 'courier', 'counterfeit', 'birthday'])

export class SpaceCouchRoom {
  readonly floor: Mesh
  readonly #scene: Scene
  readonly #canvas: HTMLCanvasElement
  readonly #host: CouchHost
  readonly #sound = new SpaceCouchSound()
  readonly #root: TransformNode
  readonly #ground: TransformNode
  readonly #room: TransformNode
  readonly #couch: TransformNode
  readonly #reduced: boolean
  readonly #targets = new Map<AbstractMesh, Press>()
  #built: ReturnType<SpaceCouchRoom['build']> | null = null
  #sky: ReturnType<SpaceCouchRoom['buildSky']> | null = null
  #inside = false
  #seated = false
  #mode: CouchMode = 'room'
  #lid = 0
  #lidOpen = false
  #roof = 0
  #t = 0
  #clock = 0
  #flight: Flight = FIRST_FLIGHT
  #trip: Trip = NEW_TRIP
  #race: Race | null = null
  #raceNote: string | null = null
  #auto = false
  /** Launched without the ride up: it comes home without the ride down. */
  #quick = false
  /** White over everything outside the couch, 1 to 0, while the scene changes. */
  #flash = 0
  /** Who the couch is turning to look at, once it has flown itself up to them. */
  #facing: string | null = null
  /** Set when a headset comes off mid-ride: whoever wore it is put on their feet beside the couch. */
  #dropped = -1
  #sticks: Sticks = NO_STICKS
  readonly #keys = new Set<string>()
  #hover: number | 'done' | null = null
  #drawn = { tv: '', dash: '', side: '', card: '', dashAt: 0 }
  #pressedAt = -Infinity
  #breathAt = 0
  #puffs: { mesh: Mesh; age: number }[] = []
  #said = { bubble: false, alarm: false }
  #eye = Vector3.Zero()

  constructor(scene: Scene, canvas: HTMLCanvasElement, host: CouchHost) {
    this.#scene = scene; this.#canvas = canvas; this.#host = host
    this.#reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const node = (name: string, parent: TransformNode | null) => { const n = new TransformNode('space-couch-' + name, scene); n.parent = parent; return n }
    this.#root = node('root', null)
    this.#root.position.copyFromFloats(...couchPoint(COUCH))
    this.#root.rotation.y = COUCH_SPACE.yaw
    this.#ground = node('ground', this.#root)
    this.#room = node('room', this.#ground)
    this.#room.position.copyFromFloats(-COUCH[0], -COUCH[1], -COUCH[2])
    this.#couch = node('couch', this.#root)
    // Only the floor exists before the first visit: a headset's teleport is told about it at the start.
    this.floor = this.mesh('walkable-floor-space-couch', floorMesh(), this.#room)
    this.floor.checkCollisions = true
    this.floor.isPickable = true
    this.#root.setEnabled(false)
    canvas.addEventListener('keydown', this.#keyDown)
    canvas.addEventListener('keyup', this.#keyUp)
    window.addEventListener('blur', this.#letGo)
    canvas.dataset.couchMode = 'room'
  }

  // ----- Building -----
  private look(name: string) {
    const m = new StandardMaterial('space-couch-' + name, this.#scene)
    m.disableLighting = true; m.fogEnabled = false
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.White()
    return m
  }
  readonly #looks = new Map<string, StandardMaterial>()
  private shared(name: string, make?: (m: StandardMaterial) => void) {
    let m = this.#looks.get(name)
    if (!m) { m = this.look(name); make?.(m); this.#looks.set(name, m) }
    return m
  }
  private mesh(name: string, data: MeshData, parent: TransformNode, material = this.shared('lit')) {
    const mesh = new Mesh(name, this.#scene), v = new VertexData()
    v.positions = data.positions; v.normals = data.normals; v.colors = data.colors; v.uvs = data.uvs; v.indices = data.indices
    v.applyToMesh(mesh)
    mesh.hasVertexAlpha = false
    mesh.parent = parent; mesh.material = material
    mesh.isPickable = false; mesh.checkCollisions = false; mesh.applyFog = false
    return mesh
  }
  /** One soft round picture, for clouds, stars, breath and mist. */
  #soft: DynamicTexture | null = null
  private soft() {
    if (this.#soft) return this.#soft
    const size = 128, texture = new DynamicTexture('space-couch-soft', { width: size, height: size }, this.#scene, true), ctx = texture.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, size, size)
    const round = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    for (const [at, alpha] of [[0, 1], [0.25, 0.85], [0.55, 0.38], [0.8, 0.09], [1, 0]] as const) round.addColorStop(at, 'rgba(255,255,255,' + alpha + ')')
    ctx.fillStyle = round; ctx.fillRect(0, 0, size, size)
    texture.hasAlpha = true; texture.update()
    return this.#soft = texture
  }
  private seeThrough(name: string, data: MeshData, parent: TransformNode, kind: 'cloud' | 'glow' | 'veil', order: number) {
    const mesh = this.mesh(name, data, parent, this.shared(kind, m => {
      m.backFaceCulling = false; m.disableDepthWrite = true
      m.alphaMode = kind === 'glow' ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE
      if (kind !== 'veil') m.opacityTexture = this.soft()
    }))
    mesh.hasVertexAlpha = true; mesh.alphaIndex = order; mesh.alwaysSelectAsActiveMesh = true
    return mesh
  }
  private screen(name: string, size: [number, number], pixels: [number, number], parent: TransformNode, at: Vec3, seeThrough = false) {
    const mesh = MeshBuilder.CreatePlane('space-couch-' + name, { width: size[0], height: size[1] }, this.#scene)
    mesh.parent = parent; mesh.position.copyFromFloats(...at); mesh.checkCollisions = false; mesh.isPickable = false
    const texture = new DynamicTexture('space-couch-' + name, { width: pixels[0], height: pixels[1] }, this.#scene, true), material = this.look(name)
    material.emissiveColor = Color3.Black(); material.emissiveTexture = texture
    if (seeThrough) { texture.hasAlpha = true; material.opacityTexture = texture }
    mesh.material = material
    return { mesh, texture, ctx: texture.getContext() as unknown as CanvasRenderingContext2D, width: pixels[0], height: pixels[1] }
  }
  private target(mesh: AbstractMesh, press: Press) { mesh.isPickable = true; this.#targets.set(mesh, press); return mesh }

  private build() {
    const scene = this.#scene, couchLook = this.shared('couch')
    const room = this.mesh('space-couch-walls', roomMesh(), this.#room)
    const roofs = ([-1, 1] as const).map(side => {
      const roof = this.mesh('space-couch-roof', roofMesh(side), this.#room)
      roof.position.copyFromFloats(side * (ROOM.halfWidth + ROOM.wall), ROOM.height, 0)
      return { roof, side }
    })
    const solid = ([size, at]: [Vec3, Vec3]) => {
      const box = MeshBuilder.CreateBox('space-couch-solid', { width: size[0], height: size[1], depth: size[2] }, scene)
      box.parent = this.#room; box.position.copyFromFloats(...at); box.isVisible = false; box.isPickable = false; box.checkCollisions = true
      return box
    }
    const solids = roomSolids(), walls = solids.walls.map(solid), couchSolid = solid(solids.couch)
    this.mesh('space-couch-couch', couchMesh(), this.#couch, couchLook)
    const lampshade = this.mesh('space-couch-lamp', couchGlow(), this.#couch)
    const lid = this.mesh('space-couch-lid', lidMesh(), this.#couch, couchLook)
    lid.position.copyFromFloats(...LID.hinge)
    const works = new TransformNode('space-couch-console', scene)
    works.parent = this.#couch
    this.mesh('space-couch-housing', housingMesh(), works)
    const button = this.mesh('space-couch-button', buttonMesh(), works, this.shared('button'))
    button.position.copyFromFloats(...CONSOLE.launch)
    const dash = this.screen('dash', [CONSOLE.screenSize, CONSOLE.screenSize], [384, 384], works, CONSOLE.screen)
    // A plane faces -z; laid back, it faces up and toward the rider.
    dash.mesh.rotation.x = Math.PI / 2 - CONSOLE.screenTilt
    dash.mesh.position.y += 0.002
    const side = this.screen('side', CONSOLE.sideSize, [256, 64], works, CONSOLE.side)
    side.mesh.rotation.x = Math.PI / 2
    const tv = this.screen('tv', TV.size, [1024, 640], this.#room, [TV.at[0], TV.at[1], TV.at[2] + 0.02]), game = this.#host.tv?.()
    if (game) { game.root.parent = this.#room; game.root.position.copyFromFloats(TV.at[0], TV.at[1], TV.at[2] + 0.015) }
    const seat = MeshBuilder.CreateBox('space-couch-seat', { width: 2.2, height: 0.62, depth: 0.95 }, scene)
    seat.parent = this.#couch; seat.position.set(0, 0.72, -0.05); seat.visibility = 0; seat.checkCollisions = false
    // The way out: the hall, from in here.
    const door = MeshBuilder.CreatePlane('space-couch-door', { width: ROOM.doorWidth, height: ROOM.doorHeight }, scene)
    door.parent = this.#room; door.position.set(0, ROOM.doorHeight / 2, -0.12); door.rotation.y = Math.PI; door.checkCollisions = true
    const doorLook = this.look('door'), picture = new DynamicTexture('space-couch-door', { width: 256, height: 340 }, scene, true), c = picture.getContext() as unknown as CanvasRenderingContext2D
    const hall = c.createLinearGradient(0, 0, 0, 340); for (const [at, tone] of [[0, '#d6d8c1'], [0.62, '#aeb09b'], [0.63, '#b9a58b'], [1, '#8f7d66']] as const) hall.addColorStop(at, tone)
    c.fillStyle = hall; c.fillRect(0, 0, 256, 340); c.fillStyle = '#ffdca3'; c.beginPath(); c.arc(128, 168, 22, 0, 7); c.fill(); c.fillStyle = '#d6d8c1'; c.fillRect(112, 190, 32, 40)
    c.strokeStyle = '#8d674a'; c.lineWidth = 7; c.beginPath(); c.ellipse(128, 104, 62, 13, 0, 0, 7); c.stroke(); c.fillStyle = '#4f855a'; for (const x of [34, 222]) { c.beginPath(); c.arc(x, 172, 30, 0, 7); c.fill() }
    c.fillStyle = '#0b1424'; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.fillText('Back to the hub', 128, 308)
    picture.update(); doorLook.emissiveColor = Color3.Black(); doorLook.emissiveTexture = picture; door.material = doorLook
    const land = this.mesh('space-couch-land', groundMesh(), this.#ground), blue = this.mesh('space-couch-sky', skyMesh(), this.#root, this.shared('blue', m => { m.backFaceCulling = false }))
    for (const mesh of [land, blue]) mesh.alwaysSelectAsActiveMesh = true
    blue.alphaIndex = 0
    this.target(lid, 'lid'); this.target(button, 'launch'); this.target(dash.mesh, 'quick'); this.target(side.mesh, 'side'); this.target(seat, 'seat'); this.target(door, 'door'); this.target(tv.mesh, 'tv')
    return { room, roofs, walls, couchSolid, lampshade, lid, works, button, dash, side, tv, game, seat, door, land, blue }
  }

  /** Everything above the roof, made when someone first sits down. */
  private buildSky() {
    const scene = this.#scene, solar = new TransformNode('space-couch-solar', scene), stars = this.seeThrough('space-couch-stars', starsMesh(), this.#root, 'glow', 1)
    solar.parent = this.#root
    const worlds = this.mesh('space-couch-worlds', solarMesh(), solar)
    worlds.alwaysSelectAsActiveMesh = true
    const veil = this.seeThrough('space-couch-veil', veilMesh(), solar, 'veil', 3)
    const glare = MeshBuilder.CreatePlane('space-couch-glare', { size: 76 }, scene)
    glare.parent = solar; glare.billboardMode = Mesh.BILLBOARDMODE_ALL; glare.isPickable = false; glare.alwaysSelectAsActiveMesh = true; glare.alphaIndex = 2
    const sun = this.look('glare'); sun.emissiveColor = new Color3(1, 0.62, 0.2); sun.opacityTexture = this.soft(); sun.alphaMode = Constants.ALPHA_ADD; sun.disableDepthWrite = true; sun.alpha = 0.75
    glare.material = sun
    const below = this.seeThrough('space-couch-clouds-below', cloudMesh(false), this.#root, 'cloud', 4), above = this.seeThrough('space-couch-clouds-above', cloudMesh(true), this.#root, 'cloud', 4)
    const shell = (name: string, radius: Vec3, order: number) => {
      const mesh = MeshBuilder.CreateSphere('space-couch-' + name, { diameterX: radius[0] * 2, diameterY: radius[1] * 2, diameterZ: radius[2] * 2, segments: 20 }, scene)
      mesh.parent = this.#couch; mesh.position.set(0, 0.75, 0.1); mesh.isPickable = false; mesh.checkCollisions = false; mesh.alphaIndex = order
      return mesh
    }
    const white = shell('white', [3.6, 3.3, 3.4], 6), fog = this.look('white')
    fog.backFaceCulling = false; fog.disableDepthWrite = true; white.material = fog
    // The bubble: a soap-thin skin, its cells and its colours drawn once.
    const bubble = shell('bubble', [3, 2.55, 2.7], 7), skin = this.look('bubble'), film = new DynamicTexture('space-couch-film', { width: 1024, height: 512 }, scene, true), ctx = film.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, 1024, 512)
    for (let i = 0; i < 26; i++) { const x = (i * 397) % 1024, y = 40 + (i * 151) % 430, r = 60 + (i * 53) % 110, g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, ['rgba(120,240,255,0.20)', 'rgba(255,140,220,0.17)', 'rgba(170,255,190,0.15)', 'rgba(190,150,255,0.19)'][i % 4]!); g.addColorStop(1, 'rgba(150,220,255,0)'); ctx.fillStyle = g; for (const wrap of [-1024, 0, 1024]) { ctx.setTransform(1, 0, 0, 1, wrap, 0); ctx.fillRect(x - r, y - r, 2 * r, 2 * r) } }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.strokeStyle = 'rgba(190,246,255,0.30)'; ctx.lineWidth = 1.6
    const cell = 1024 / 32, tall = cell / Math.sqrt(3)
    for (let row = -1; row < 512 / (tall * 1.5) + 1; row++) for (let col = -1; col < 33; col++) { const x = (col + (row % 2 ? 0.5 : 0)) * cell, y = row * tall * 1.5; ctx.beginPath(); ctx.moveTo(x, y - tall); ctx.lineTo(x + cell / 2, y - tall / 2); ctx.lineTo(x + cell / 2, y + tall / 2); ctx.lineTo(x, y + tall); ctx.stroke() }
    film.hasAlpha = true; film.wrapU = 1; film.update()
    skin.emissiveColor = Color3.Black(); skin.emissiveTexture = film; skin.opacityTexture = film; skin.backFaceCulling = false; skin.disableDepthWrite = true
    bubble.material = skin
    const frost = this.mesh('space-couch-frost', frostMesh(), this.#couch), flakes = this.seeThrough('space-couch-flakes', flakesMesh(), this.#couch, 'glow', 5)
    this.#puffs = Array.from({ length: 3 }, () => {
      const mesh = MeshBuilder.CreatePlane('space-couch-breath', { size: 0.3 }, scene), m = this.look('breath')
      m.opacityTexture = this.soft(); m.disableDepthWrite = true; m.emissiveColor = new Color3(0.9, 0.96, 1)
      mesh.material = m; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL; mesh.isPickable = false; mesh.alphaIndex = 8; mesh.setEnabled(false)
      return { mesh, age: Infinity }
    })
    const card = this.screen('card', CARD.size, [1024, 640], this.#couch, CARD.at, true)
    card.mesh.rotation.x = CARD.tilt; card.mesh.alphaIndex = 9
    this.target(card.mesh, 'card')
    // Whoever is out there.
    const makers: Record<string, () => MeshData> = { lighthouse: buoyMesh, sanctuary: sanctuaryMesh, auditor: auditorMesh, tardigrade: tardigradeMesh, courier: courierMesh, counterfeit: counterfeitMesh, birthday: moxMesh, koi: () => koiMesh() }
    const beaconLook = this.look('beacon'); beaconLook.emissiveColor = new Color3(1, 0.8, 0.3); beaconLook.opacityTexture = this.soft(); beaconLook.alphaMode = Constants.ALPHA_ADD; beaconLook.disableDepthWrite = true
    const met = ENCOUNTERS.map(e => {
      const node = new TransformNode('space-couch-meet-' + e.id, scene)
      node.parent = solar; node.position.copyFromFloats(...e.at)
      const figure = this.mesh('space-couch-' + e.id, makers[e.id]!(), node)
      figure.alwaysSelectAsActiveMesh = true
      const beacon = MeshBuilder.CreatePlane('space-couch-beacon-' + e.id, { size: 1 }, scene)
      beacon.parent = node; beacon.billboardMode = Mesh.BILLBOARDMODE_ALL; beacon.material = beaconLook; beacon.isPickable = false; beacon.alwaysSelectAsActiveMesh = true; beacon.alphaIndex = 2; beacon.position.y = e.id === 'sanctuary' ? 6 : 5
      return { e, node, figure, beacon }
    })
    const koi = met.find(m => m.e.id === 'koi')!, second = this.mesh('space-couch-koi-2', koiMesh(true), koi.node), mist = this.seeThrough('space-couch-mist', mistMesh(), koi.node, 'cloud', 3)
    second.alwaysSelectAsActiveMesh = true
    const keep: Record<Exclude<Keepsake, 'buoy' | 'koi' | 'stamp'>, Mesh> = { cocoa: this.mesh('space-couch-cocoa', cocoaMesh(), this.#couch), passenger: this.mesh('space-couch-passenger', passengerMesh(), this.#couch), cake: this.mesh('space-couch-cake', cakeMesh(), this.#couch) }
    const stamp = this.screen('stamp', [0.17, 0.085], [256, 128], this.#couch, [-1.25, 0.664, 0.12], true)
    stamp.mesh.rotation.set(Math.PI / 2, 0.2, 0); stamp.ctx.clearRect(0, 0, 256, 128); stamp.ctx.strokeStyle = '#ffe3c2'; stamp.ctx.lineWidth = 9; stamp.ctx.strokeRect(8, 8, 240, 112)
    stamp.ctx.fillStyle = '#ffe3c2'; stamp.ctx.textAlign = 'center'; stamp.ctx.font = 'bold 38px sans-serif'; stamp.ctx.fillText('APPROVED', 128, 62); stamp.ctx.font = '30px sans-serif'; stamp.ctx.fillText('loosely', 128, 98); stamp.texture.update()
    const hoops = this.mesh('space-couch-hoops', hoopsMesh(), solar), hoop = this.mesh('space-couch-hoop', hoopGlowMesh(), solar)
    hoops.alwaysSelectAsActiveMesh = hoop.alwaysSelectAsActiveMesh = true
    return { solar, stars, worlds, veil, glare, below, above, white, bubble, film, frost, flakes, card, met, second, mist, keep, stamp, hoops, hoop }
  }

  // ----- State others read -----
  get seated() { return this.#seated }
  get mode() { return this.#mode }
  /** Sticks belong to the couch, and teleport waits, while someone sits. */
  get holdsSticks() { return this.#seated }
  get trip() { return this.#trip }
  get flight() { return this.#flight }

  /** The flat page's eyes stay on the cushion; only the head turns. */
  hold(position: Vector3) { if (this.#seated) position.copyFromFloats(...this.eyes()) }
  private eyes(): Vec3 { return couchPoint([COUCH[0] + RIDER.x, RIDER.eyes, COUCH[2] + RIDER.z]) }

  // ----- Hands, sticks and keys -----
  #keyDown = (event: KeyboardEvent) => {
    if (!this.#inside || event.ctrlKey || event.metaKey || event.altKey) return
    if (!this.#seated) { if (event.code === 'Enter' && !event.repeat) this.sitDown(); return }
    this.#keys.add(event.code)
    if (/^(Space|Arrow|Digit[123]|Enter)/.test(event.code)) event.preventDefault()
    if (event.repeat) return
    const open = this.#trip.open
    if (open && open.said === null && /^Digit[123]$/.test(event.code)) this.choose(Number(event.code.slice(5)) - 1)
    else if (open && open.said !== null && event.code === 'Enter') this.choose('done')
    else if (event.code === 'KeyO') this.press('lid')
    else if (event.code === 'KeyL') this.press('launch')
    else if (event.code === 'KeyK') this.press('quick')
    else if (event.code === 'KeyN' && this.#mode !== 'room') this.press('side')
    else if (this.#mode === 'room' && /^(Key[WASD]|Arrow|Escape)/.test(event.code)) { this.#keys.clear(); this.standUp() }
  }
  #keyUp = (event: KeyboardEvent) => { this.#keys.delete(event.code) }
  #letGo = () => { this.#keys.clear() }
  /** A headset's thumbsticks, each frame: x right, y back. */
  sticks(sticks: Sticks) {
    this.#sticks = sticks
    if (this.#seated && this.#mode === 'room' && this.#clock - this.#satAt > 0.6 && Math.max(Math.hypot(sticks.left.x, sticks.left.y), Math.hypot(sticks.right.x, sticks.right.y)) > 0.6) this.standUp()
  }
  #satAt = 0
  private steer(): Steer {
    const { left, right } = this.#sticks, on = (...codes: string[]) => codes.some(code => this.#keys.has(code)) ? 1 : 0
    const turn = Math.abs(left.x) > Math.abs(right.x) ? left.x : right.x
    return steerFrom(-left.y + on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), turn + on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), -right.y + on('Space', 'KeyE') - on('KeyQ', 'KeyC', 'ShiftLeft'))
  }
  /** Controller tips near the console: the button can simply be pushed. */
  touch(tips: readonly Vector3[]) {
    if (!this.#built || !this.#inside || this.#lid < 0.9) return
    const inverse = Matrix.Invert(this.#root.getWorldMatrix())
    for (const tip of tips) {
      const p = Vector3.TransformCoordinates(tip, inverse), [x, y, z] = CONSOLE.launch
      if (Math.hypot(p.x - x, p.z - z) < CONSOLE.launchRadius + 0.02 && p.y < y + 0.045 && p.y > y - 0.06) { this.press('launch'); return }
    }
  }
  /** Where the hands point, so an answer lights up before it is chosen. */
  pointAt(rays: readonly Ray[]) {
    const card = this.#sky?.card.mesh
    if (!card?.isEnabled()) return
    let hover: number | 'done' | null = null
    for (const ray of rays) { const hit = ray.intersectsMesh(card); const uv = hit.hit ? hit.getTextureCoordinates() : null; if (uv) hover ??= cardHit(uv.x, 1 - uv.y, this.#trip.open?.said !== null) }
    this.#hover = hover
  }
  pickRay(ray: Ray) { return this.pick(this.#scene.pickWithRay(ray, mesh => mesh.isEnabled() && this.#targets.has(mesh))) }
  /** A click or a trigger. True when it was for something here. */
  pick(info: PickingInfo | null | undefined) {
    const press = info?.hit && info.pickedMesh ? this.#targets.get(info.pickedMesh) : undefined
    if (!press || !this.#inside) return false
    if (press === 'card') { const uv = info!.getTextureCoordinates(), hit = uv ? cardHit(uv.x, 1 - uv.y, this.#trip.open?.said !== null) : null; const now = performance.now(); if (hit !== null && now - this.#pressedAt > 450) { this.#pressedAt = now; this.choose(hit) } return true }
    this.press(press)
    return true
  }
  private press(what: Exclude<Press, 'card'>) {
    // One trigger can arrive as a pointer pick and an XR select.
    const now = performance.now()
    if (now - this.#pressedAt < 450) return
    this.#pressedAt = now
    if (what === 'door') { if (this.#mode === 'room') { const at = this.#eye; this.release(); this.#host.leave([at.x, at.y, at.z]) } return }
    if (what === 'tv') return
    if (what === 'seat') { if (!this.#seated && this.#mode === 'room') this.sitDown(); return }
    if (what === 'lid') { if (this.#mode === 'room') { this.#lidOpen = !this.#lidOpen; this.#sound.start(); this.#sound.click(); this.#host.haptic(0.4, 30) } return }
    if (this.#lid < 0.6) return
    this.#sound.start(); this.#sound.click(); this.#host.haptic(0.8, 60)
    // The little screen is the quick way up; in flight it is one more NEXT STOP.
    if (what === 'quick') { if (this.#mode === 'room') { this.launchOrHome(); this.#quick = true; this.skip(); return } what = 'side' }
    if (what === 'launch') this.launchOrHome()
    else if (this.#mode === 'room') { if (this.#seated) this.standUp(); else this.sitDown() }
    else if (this.#mode === 'flight') { this.#auto = !this.#auto; if (this.#auto && this.#trip.open) this.#trip = flyOn(this.#trip) }
    else this.skip()
  }
  private launchOrHome() {
    if (this.#mode === 'room') {
      if (!this.#seated) this.sitDown()
      this.#mode = 'ascent'; this.#t = 0; this.#trip = NEW_TRIP; this.#race = null; this.#auto = false; this.#quick = false
      this.#said = { bubble: false, alarm: false }
      this.#sound.alarm()
    } else if (this.#mode === 'flight') { this.#mode = 'homeward'; this.#t = 0; this.#trip = { ...this.#trip, open: null }; this.#race = null }
  }
  private skip() {
    if (this.#mode === 'ascent') { this.#t = TIMES.arrive; this.#flash = 1; this.#said.bubble = true; this.#sound.bubble() }
    else if (this.#mode === 'descent') this.#t = Math.max(this.#t, (TIMES.arrive - 9) / HOME_SPEED), this.#flash = 1
  }
  private choose(what: number | 'done') {
    const open = this.#trip.open
    if (!open) return
    this.#hover = null
    if (what === 'done') { this.#trip = flyOn(this.#trip); this.#raceNote = null; this.#sound.click(); return }
    const picked = encounter(open.id)!.choices[what]
    if (!picked || open.said !== null) return
    this.#trip = answer(this.#trip, what)
    this.#host.haptic(0.5, 40)
    if (open.id === 'birthday' && what === 0) this.#sound.birthday(); else this.#sound.meet()
    if (picked.race) { this.#race = RACE_START; this.#raceNote = null; this.#trip = flyOn(this.#trip) }
  }
  sitDown() {
    this.#sky ??= this.buildSky()
    this.#seated = true; this.#satAt = this.#clock; this.#keys.clear()
    this.#built!.couchSolid.checkCollisions = false
    this.#host.sit(this.eyes(), COUCH_SPACE.yaw)
  }
  standUp() {
    if (!this.#seated || this.#mode !== 'room') return
    this.release()
    this.#host.stand(couchPoint([COUCH[0] + STAND[0], 0, COUCH[2] + STAND[2]]))
  }
  /** The headset came off. */
  sessionEnded() { if (this.#seated) this.#dropped = this.#clock; this.release() }
  /** Off the couch, wherever it was: someone was reset, or moved to another place. The couch goes home by itself. */
  release() {
    this.#seated = false; this.#keys.clear(); this.#sticks = NO_STICKS
    if (this.#built) this.#built.couchSolid.checkCollisions = true
    if (this.#mode !== 'room') { this.#mode = 'room'; this.#roof = 0; this.#trip = NEW_TRIP; this.#race = null; this.#auto = false; this.#lidOpen = false }
    this.#sound.silence()
  }

  // ----- Each frame -----
  update(inside: boolean, eye: Vector3 | undefined, deltaMs: number) {
    if (inside !== this.#inside) {
      this.#inside = inside
      if (inside) this.#built ??= this.build()
      else { this.release(); this.#dropped = -1 }
      this.#root.setEnabled(inside)
      if (!inside && this.#built?.game) this.#built.game.active = false
    }
    if (!inside || !eye || !this.#built) return
    this.#eye.copyFrom(eye)
    const s = clamp(deltaMs / 1000, 0, 0.25), here = couchLocal([eye.x, eye.y, eye.z])
    this.#clock += s
    this.#flash = Math.max(0, this.#flash - s / 0.9)
    if (this.#seated && this.#clock - this.#satAt > 1 && Math.hypot(here[0] - COUCH[0] - RIDER.x, here[2] - COUCH[2] - RIDER.z) > (this.#mode === 'room' ? 1.4 : 4)) this.release()
    if (!this.#seated && this.#mode === 'room' && here[2] < EXIT_Z) { this.#host.leave([eye.x, eye.y, eye.z]); return }
    if (this.#dropped >= 0 && this.#clock - this.#dropped > 0.4) { this.#dropped = -1; if (!this.#seated) this.#host.stand(couchPoint([COUCH[0] + STAND[0], 0, COUCH[2] + STAND[2]])) }
    const goal = this.#mode !== 'room' || this.#lidOpen ? 1 : 0
    this.#lid = goal > this.#lid ? Math.min(1, this.#lid + s / 0.55) : Math.max(0, this.#lid - s / 0.55)
    if (this.#mode === 'room') this.inRoom(s)
    else if (this.#mode === 'ascent') this.climb(s)
    else if (this.#mode === 'flight') this.fly(s)
    else this.homeward(s)
    // The game plays on while someone is in the room; during the ride the TV has its own things to say.
    const { game, tv } = this.#built
    if (game) { game.active = this.#mode === 'room'; game.root.setEnabled(game.active); tv.mesh.setEnabled(!game.active) }
    this.console()
    this.publish()
  }
  private inRoom(s: number) {
    this.#roof = Math.max(0, this.#roof - s / 3)
    this.scenery({ ...ascentAt(0), roof: smooth(0, 1, this.#roof) }, this.#flash)
    this.drawTv({ kind: 'title' })
    this.#sound.set({ rumble: 0, wind: 0, frost: 0, hum: 0, drive: 0 })
  }
  private climb(s: number) {
    this.#t += s
    const still = this.#reduced ? stillAt(this.#t) : null, a = ascentAt(still ? still.at : this.#t)
    this.#roof = a.roof
    this.scenery(a, still?.fade ?? 0)
    const left = Math.ceil(TIMES.lift - this.#t)
    if (this.#t < TIMES.lift + 3) this.drawTv({ kind: 'count', left: Math.max(0, Math.min(5, left)) })
    if (a.bubble > 0 && !this.#said.bubble) { this.#said.bubble = true; this.#sound.bubble(); this.#host.haptic(0.5, 220) }
    if (!this.#reduced && a.shake > 0.05) this.#host.haptic(0.12 + 0.35 * a.shake, 40)
    const air = 1 - smooth(TIMES.coldest, TIMES.bubble, this.#t)
    this.#sound.set({ rumble: 0.35 * smooth(0.8, TIMES.lift, this.#t) * air + 0.65 * a.shake, wind: smooth(9, 24, this.#t) * air, frost: a.cold, hum: a.arrive, drive: 0 })
    if (a.done && !(still && still.fade > 0.02 && this.#t < TIMES.arrive + 0.7)) { this.#mode = 'flight'; this.#flight = FIRST_FLIGHT; this.#keys.clear() }
  }
  private fly(s: number) {
    const sky = this.#sky!, by = this.steer(), hands = by.thrust || by.turn || by.climb
    if (hands) { this.#auto = false; this.#facing = null }
    let steer: Steer = by
    if (this.#auto) {
      const next = nearest(this.#trip, this.#flight.at)
      if (!next) this.#auto = false
      else { const pilot = autopilot(this.#flight, [next.at[0], next.at[1] - 1.6, next.at[2]], next.reach * 0.75, WORLDS); steer = pilot.there ? STILL : pilot; if (pilot.there) this.#auto = false }
    }
    if (this.#facing) {
      const to = encounter(this.#facing)!.at, off = wrap(Math.atan2(to[0] - this.#flight.at[0], to[2] - this.#flight.at[2]) - this.#flight.yaw)
      if (Math.abs(off) < 0.04 || this.#trip.open?.id !== this.#facing) this.#facing = null
      else steer = { ...STILL, turn: clamp(off * 1.6, -0.7, 0.7) }
    }
    // Nobody is left behind mid-sentence: the couch idles while a card is open, unless it is pushed.
    const talking = this.#trip.open !== null
    this.#flight = flyStep(this.#flight, steer, s, WORLDS, this.#host.pace() * (talking ? 0.5 : 1))
    const at = this.#flight.at
    if (this.#race) this.racing(s)
    else {
      const before = this.#trip.open?.id
      this.#trip = approach(this.#trip, at)
      if (this.#trip.open && this.#trip.open.id !== before) { if (this.#auto) this.#facing = this.#trip.open.id; this.#auto = false; this.#sound.meet(); this.#host.haptic(0.4, 80) }
    }
    this.solarAt(at, this.#flight.yaw, 1)
    this.scenery({ ...ascentAt(TIMES.arrive), done: true }, this.#flash, true)
    this.meetings()
    this.#sound.set({ rumble: 0, wind: 0, frost: 0, hum: 1, drive: clamp(Math.abs(this.#flight.speed) / 17) * 0.7 })
    sky.film.uOffset = (this.#clock * 0.004) % 1
  }
  private racing(s: number) {
    const before = this.#race!, race = raceStep(before, this.#flight.at, s)
    this.#race = race
    if (race.hoop !== before.hoop) { this.#sound.hoop(); this.#host.haptic(0.6, 50) }
    if (!race.result) return
    this.#raceNote = RACE_END[race.result]
    this.#race = null
    this.#trip = { ...this.#trip, open: { id: 'counterfeit', said: 0 } }
    // The card is about them, so let them be here to say it.
    this.#sound.notes(race.result === 'won' ? [523.3, 659.3, 784, 1046.5] : [523.3, 415.3, 349.2], 0.13, 0.7)
  }
  private homeward(s: number) {
    this.#t += s
    if (this.#mode === 'homeward') {
      this.#flight = flyStep(this.#flight, STILL, s, WORLDS)
      this.solarAt(this.#flight.at, this.#flight.yaw, 1)
      this.scenery({ ...ascentAt(TIMES.arrive), done: true }, smooth(0, 0.9, this.#t), true)
      this.meetings()
      if (this.#t > 1) { this.#mode = 'descent'; this.#t = this.#quick ? 60 : 0; this.#flash = this.#quick ? 1 : 0; this.#trip = { ...this.#trip, keepsakes: this.#trip.keepsakes.filter(k => k !== 'buoy' && k !== 'koi') } }
      return
    }
    const still = this.#reduced ? stillAt(TIMES.arrive - Math.min(TIMES.arrive, this.#t * HOME_SPEED)) : null, d = descentAt(still ? (TIMES.arrive - still.at) / HOME_SPEED : this.#t)
    this.#roof = d.roof
    this.scenery(d, Math.max(still?.fade ?? 0, this.#flash, 1 - smooth(0.1, 1.1, this.#t)))
    if (!d.above) this.drawTv({ kind: 'title' })
    this.#sound.set({ rumble: d.above ? 0.1 : 0.4 * (1 - d.bubble) * (d.height > 0.05 ? 1 : 0), wind: d.above ? 0.2 * d.sky : 0.5 * clamp(d.height / 40), frost: 0, hum: 1 - d.sky, drive: 0 })
    if (d.landed) { this.#mode = 'room'; this.#roof = 0; this.#lidOpen = false; this.#satAt = this.#clock; this.#host.haptic(0.7, 90); this.#sound.notes([523.3, 392], 0.16, 0.6) }
  }

  /** The couch is at `at` in the solar system, facing `yaw`; the system is `scale` times its size. */
  private solarAt(at: Vec3, yaw: number, scale: number) {
    const { solar, stars } = this.#sky!, c = Math.cos(-yaw), s = Math.sin(-yaw)
    solar.scaling.setAll(scale)
    solar.rotation.y = -yaw
    solar.position.set(-(at[0] * c + at[2] * s) * scale, -at[1] * scale, -(at[2] * c - at[0] * s) * scale)
    stars.rotation.y = -yaw
  }
  /** Puts the room, the sky and the weather where this moment has them. `fade` whitens everything outside the couch. */
  private scenery(a: Ascent, fade: number, flying = false) {
    const b = this.#built!, sky = this.#sky
    for (const { roof, side } of b.roofs) roof.rotation.z = -side * ROOF_OPEN * a.roof
    this.#ground.setEnabled(!a.above)
    this.#ground.position.y = -a.height
    b.seat.setEnabled(!this.#seated)
    const blue = a.sky > 0.001 && !flying
    b.blue.setEnabled(blue); b.blue.visibility = a.sky
    // Up here the sun is in front of the blue; from the ground there is only blue.
    b.blue.scaling.setAll(a.above ? 2.7 : 1)
    this.#scene.clearColor.copyFrom(CLEAR.space)
    if (!sky) return
    const away = this.#mode !== 'room'
    sky.below.setEnabled(away && !a.above && !flying); sky.below.position.y = -a.height
    const deck = a.above && !flying ? 1 - smooth(60, 200, a.altitude) : 0
    sky.above.setEnabled(deck > 0.01); sky.above.position.y = -a.height - (a.altitude - GLOBE.near) * 0.5; sky.above.visibility = deck
    sky.solar.setEnabled(away && a.above)
    if (away && a.above && !flying) { const scale = HOME_SCALE ** (1 - a.arrive); this.solarAt([HOME.at[0], HOME.at[1] + (GLOBE.radius + a.altitude) / HOME_SCALE, HOME.at[2]], 0, scale); this.meetings() }
    sky.stars.setEnabled(away && a.stars > 0.01); sky.stars.visibility = a.stars
    const white = Math.max(a.white, fade)
    sky.white.setEnabled((away || this.#seated) && white > 0.01); sky.white.visibility = white
    const bubble = away ? a.bubble : 0
    sky.bubble.setEnabled(bubble > 0.01); sky.bubble.scaling.setAll(0.12 + 0.88 * bubble); sky.bubble.visibility = (flying ? 0.5 : 0.9 - 0.4 * a.arrive) * smooth(0, 0.25, bubble)
    // It really does get cold.
    const cold = away ? a.cold : 0, tint = this.shared('couch').emissiveColor
    tint.set(1 - 0.42 * cold, 1 - 0.2 * cold, 1 + 0.1 * cold)
    sky.frost.setEnabled(cold > 0.03); sky.frost.scaling.set(1, 1, 1); sky.frost.visibility = smooth(0.05, 0.75, cold)
    sky.flakes.setEnabled(cold > 0.05); sky.flakes.visibility = cold; sky.flakes.position.y = -2.4 - (this.#clock * 1.5) % 2
    b.lampshade.position.set(0.004 * a.shake * Math.sin(this.#clock * 71), 0, 0.004 * a.shake * Math.cos(this.#clock * 57))
    this.breathe(cold)
    if (!flying) { sky.card.mesh.setEnabled(false); sky.hoops.setEnabled(false); sky.hoop.setEnabled(false) }
    const kept = new Set(this.#trip.keepsakes)
    for (const [name, mesh] of Object.entries(sky.keep)) mesh.setEnabled(kept.has(name as Keepsake))
    sky.stamp.mesh.setEnabled(kept.has('stamp'))
  }
  private breathe(cold: number) {
    if (cold > 0.3 && this.#clock > this.#breathAt) {
      this.#breathAt = this.#clock + 3.1
      const puff = this.#puffs.reduce((a, b) => a.age > b.age ? a : b), camera = this.#scene.activeCamera
      if (camera) { const ahead = camera.getDirection(Vector3.Forward()); puff.mesh.position.copyFrom(this.#eye).addInPlace(ahead.scale(0.32)); puff.mesh.position.y -= 0.12; puff.mesh.metadata = ahead; puff.age = 0 }
    }
    const s = clamp(this.#scene.getEngine().getDeltaTime() / 1000, 0, 0.25)
    for (const puff of this.#puffs) {
      puff.age += s
      const on = puff.age < 2.2
      puff.mesh.setEnabled(on)
      if (!on) continue
      const k = puff.age / 2.2
      puff.mesh.position.addInPlace((puff.mesh.metadata as Vector3).scale(s * 0.28 * (1 - k))); puff.mesh.position.y += s * 0.05
      puff.mesh.scaling.setAll(0.35 + 1.5 * k); puff.mesh.visibility = 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.02))
    }
  }
  /** Everyone out there: where they are, who is following, and what is on the card. */
  private meetings() {
    const sky = this.#sky!, at = this.#flight.at, yaw = this.#flight.yaw, t = this.#clock, flying = this.#mode === 'flight', kept = new Set(this.#trip.keepsakes), move = this.#reduced ? 0 : 1
    const nearby = (offset: Vec3): Vec3 => { const c = Math.cos(yaw), s = Math.sin(yaw); return [at[0] + offset[0] * c + offset[2] * s, at[1] + offset[1], at[2] + offset[2] * c - offset[0] * s] }
    const put = (mesh: Mesh, to: Vec3, facing: number) => { mesh.position.set(to[0], to[1], to[2]); mesh.rotation.y = facing }
    for (const { e, node, figure, beacon } of sky.met) {
      const gone = this.#trip.met.includes(e.id), dx = at[0] - e.at[0], dy = at[1] - e.at[1], dz = at[2] - e.at[2], far = Math.hypot(dx, dy, dz)
      const toCouch = Math.atan2(-dx, -dz), bob = 0.18 * Math.sin(t * 0.9 + e.at[0]) * move
      beacon.setEnabled(flying && !gone && far > e.reach && !this.#race)
      beacon.scaling.setAll(clamp(far * 0.055, 1.4, 11) * (0.85 + 0.15 * Math.sin(t * 3)))
      node.position.copyFromFloats(...e.at)
      if (e.id === 'courier' && kept.has('passenger')) { figure.setEnabled(false); continue }
      if (e.id === 'lighthouse' && kept.has('buoy')) { const spot = nearby([-6.5, 0.3 + bob, 2.6]); node.position.set(0, 0, 0); this.ease(figure, spot, toCouchFrom(spot, at), 0.9); continue }
      if (e.id === 'koi') {
        const follow = kept.has('koi')
        sky.mist.setEnabled(!follow)
        if (follow) { node.position.set(0, 0, 0); this.ease(figure, nearby([-4.1, -0.2 + 0.4 * Math.sin(t * 0.7), 1.6]), yaw + Math.PI + 0.12 * Math.sin(t * 1.9), 0.6); this.ease(sky.second, nearby([4.3, 0.2 + 0.4 * Math.sin(t * 0.7 + 2), 1.1]), yaw + Math.PI + 0.12 * Math.sin(t * 1.9 + 1), 0.6) }
        else for (const [mesh, phase] of [[figure, 0], [sky.second, Math.PI]] as const) { const a = t * 0.35 * move + phase; put(mesh, [Math.cos(a) * 3.2, 0.5 * Math.sin(a * 2), Math.sin(a) * 3.2], -a) }
        continue
      }
      if (e.id === 'counterfeit' && this.#race) { const r = rivalAt(this.#race); node.position.set(0, 0, 0); put(figure, r.at, r.yaw + Math.PI); continue }
      figure.setEnabled(true)
      put(figure, [0, bob, 0], FACING.has(e.id) ? toCouch : 0.6)
      if (e.id === 'tardigrade') { const breath = 1 + 0.025 * Math.sin(t * 0.8) * move; figure.scaling.set(1, breath, breath); if (gone && this.#trip.open?.id === e.id && this.#trip.open.said === 0) figure.rotation.z = 0.06 * Math.sin(t * 9) * move }
    }
    const race = this.#race
    sky.hoops.setEnabled(flying && !!race); sky.hoop.setEnabled(flying && !!race)
    if (race) { const h = HOOPS[Math.min(race.hoop, HOOPS.length - 1)]!; sky.hoop.position.copyFromFloats(...h.at); sky.hoop.rotation.y = h.yaw; sky.hoop.scaling.setAll(1 + 0.025 * Math.sin(t * 7)) }
    const open = flying ? this.#trip.open : null
    sky.card.mesh.setEnabled(flying && (!!open || !!race))
    const { ctx, width, height, texture } = sky.card
    if (open) {
      this.mouseOver()
      const key = [open.id, open.said, this.#hover, this.#raceNote].join('|')
      if (key !== this.#drawn.card) { this.#drawn.card = key; drawCard(ctx, width, height, open, this.#hover, open.id === 'counterfeit' ? this.#raceNote ?? undefined : undefined); texture.update() }
    } else if (race) {
      const ahead = race.hoop >= Math.floor(race.rival), key = 'race' + race.hoop + ahead
      if (key !== this.#drawn.card) { this.#drawn.card = key; drawRace(ctx, width, height, { hoop: race.hoop, of: HOOPS.length, ahead }); texture.update() }
    }
  }
  private mouseOver() {
    const camera = this.#scene.activeCamera
    if (!camera || camera.name !== 'desktop') return
    this.pointAt([this.#scene.createPickingRay(this.#scene.pointerX, this.#scene.pointerY, Matrix.Identity(), camera)])
  }
  private ease(mesh: Mesh, to: Vec3, facing: number, time: number) {
    mesh.setEnabled(true)
    const k = 1 - Math.exp(-clamp(this.#scene.getEngine().getDeltaTime() / 1000, 0, 0.25) / time), p = mesh.position
    if (Math.hypot(p.x - to[0], p.y - to[1], p.z - to[2]) > 40) p.copyFromFloats(...to)
    p.set(p.x + (to[0] - p.x) * k, p.y + (to[1] - p.y) * k, p.z + (to[2] - p.z) * k)
    mesh.rotation.y = facing
  }

  // ----- The armrest and the TV -----
  private console() {
    const b = this.#built!, open = smooth(0, 1, this.#lid)
    b.lid.rotation.z = -LID.open * open
    b.works.setEnabled(this.#lid > 0.25)
    b.works.position.y = -0.13 * (1 - smooth(0.35, 1, this.#lid))
    if (this.#lid <= 0.25) return
    const pulse = this.#mode === 'room' ? 0.82 + 0.28 * Math.sin(this.#clock * 4) : 0.8
    this.shared('button').emissiveColor.set(pulse, pulse, pulse)
    const pressed = clamp(1 - (performance.now() - this.#pressedAt) / 260)
    b.button.position.y = CONSOLE.launch[1] - 0.014 * pressed
    const [label, lit] = this.#mode === 'room' ? [this.#seated ? 'STAND UP' : 'SIT DOWN', false] : this.#mode === 'flight' ? ['NEXT STOP', this.#auto] : ['SKIP AHEAD', false]
    if (label + lit !== this.#drawn.side) { this.#drawn.side = label + lit; drawSideButton(b.side.ctx, b.side.width, b.side.height, label as string, lit as boolean); b.side.texture.update() }
    let view: DashView = { kind: 'ready' }, key = 'ready'
    if (this.#mode === 'flight' || this.#mode === 'homeward') {
      if (this.#clock - this.#drawn.dashAt < 0.25 && this.#drawn.dash.startsWith('map')) return
      view = { kind: 'map', flight: this.#flight, trip: this.#trip, auto: this.#auto }; key = 'map' + this.#clock
    } else if (this.#mode !== 'room') {
      const t = this.#mode === 'ascent' ? this.#t : 0, degrees = this.#mode === 'ascent' ? temperature(ascentAt(t)) : 70
      const label = this.#mode === 'descent' ? 'GOING HOME' : t < TIMES.lift ? 'STAND BY' : t < TIMES.clouds - 1 ? 'UP' : t < TIMES.cold ? 'CLOUD' : t < TIMES.bubble ? 'COLD' : t < TIMES.warm ? 'BUBBLE' : 'STEADY'
      view = { kind: 'climb', label, degrees }; key = label + degrees
    }
    if (key === this.#drawn.dash) return
    this.#drawn.dash = key; this.#drawn.dashAt = this.#clock
    drawDash(b.dash.ctx, b.dash.width, view); b.dash.texture.update()
  }
  private drawTv(picture: TvPicture) {
    const key = JSON.stringify(picture), tv = this.#built!.tv
    if (key === this.#drawn.tv) return
    this.#drawn.tv = key
    drawTv(tv.ctx, tv.width, tv.height, picture); tv.texture.update()
  }
  private publish() {
    const d = this.#canvas.dataset, f = this.#flight.at
    const next = { couchMode: this.#mode, couchSeated: String(this.#seated), couchLid: this.#lid > 0.99 ? 'open' : this.#lid < 0.01 ? 'shut' : 'moving', couchMeeting: this.#trip.open ? this.#trip.open.id + (this.#trip.open.said === null ? '' : ':said') : '', couchMet: this.#trip.met.join(','), couchAt: this.#mode === 'flight' ? f.map(v => v.toFixed(1)).join(',') : '' }
    for (const [key, value] of Object.entries(next)) if (d[key] !== value) d[key] = value
  }

  dispose() {
    this.#canvas.removeEventListener('keydown', this.#keyDown); this.#canvas.removeEventListener('keyup', this.#keyUp); window.removeEventListener('blur', this.#letGo)
    this.#sound.dispose()
    this.#root.dispose(false, true)
    this.#soft?.dispose()
  }
}
const CLEAR = { space: new Color4(0.004, 0.006, 0.02, 1) }
const toCouchFrom = (from: Vec3, at: Vec3) => Math.atan2(from[0] - at[0], from[2] - at[2])
/** Where someone arrives through the hall's doorway: this far in. */
export const COUCH_ENTRY_DEPTH = ENTRY_Z

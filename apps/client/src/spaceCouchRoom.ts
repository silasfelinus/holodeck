// The Space Couch (t-050, t-138): a living room with a red couch, a TV and an
// armrest with something in it, and everywhere the couch goes once its button
// is pressed. This file draws what packages/space-couch works out and turns
// presses and sticks into its steps. The couch never moves in the scene; the
// room, the ground and the planets move round it, so whoever sits on it keeps
// a steady floor under them. Local only: nothing is sent to a room.
import { bindings } from './rebind'
import { Color3, Color4, Constants, DynamicTexture, Matrix, Mesh, MeshBuilder, Ray, StandardMaterial, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { AbstractMesh, InstancedMesh, PickingInfo, Scene } from '@babylonjs/core'
import { COUCH, CONSOLE, ENTRY_Z, EXIT_Z, LID, RIDER, ROOM, STAND, TV, buttonMesh, couchGlow, couchMesh, floorMesh, housingMesh, lidMesh, roofMesh, roomMesh, roomSolids } from '../../../packages/space-couch/room.ts'
import { FIRST_FLIGHT, HOME, HOME_SCALE, WORLDS, skyMesh } from '../../../packages/space-couch/places.ts'
import { GLOBE, HOME_SPEED, STILL, TIMES, ascentAt, autopilot, descentAt, flyStep, steerFrom, stillAt, temperature, wrap } from '../../../packages/space-couch/voyage.ts'
import type { Ascent, Flight, Steer } from '../../../packages/space-couch/voyage.ts'
import { ENCOUNTERS, HOOPS, NEW_TRIP, RACE_END, RACE_START, answer, approach, encounter, flyOn, nearest, raceStep, rivalAt } from '../../../packages/space-couch/encounters.ts'
import type { Keepsake, Race, Trip } from '../../../packages/space-couch/encounters.ts'
import { IONE_EYES, ottomanMesh } from '../../../packages/space-couch/cast.ts'
import { bountyOf, bountyTarget } from '../../../packages/space-couch/bounties.ts'
import { FOE, MOST_BOLTS, MOST_SHOTS, fightStep, startFight } from '../../../packages/space-couch/dogfight.ts'
import type { Fight, Gun } from '../../../packages/space-couch/dogfight.ts'
import { THING_NAMES } from '../../../packages/space-couch/fleet.ts'
import { COMING, GOING, hearing, home, landed, lostFight, lostRaid, newCosmos, panelOf, place, placesFor, press as pressRow, prompt, reachIn, shakeOff, stepCosmos, wonFight, wonRaid } from '../../../packages/space-couch/cosmos.ts'
import type { Cosmos, Panel } from '../../../packages/space-couch/cosmos.ts'
import { FURNITURE, SIGNALS, ZERO_BODY, carry, comet, inTail, lost, meetComet } from '../../../packages/space-couch/extras.ts'
import { CREATURES, DEPOSITS, IONE, PLACES, stopFor } from '../../../packages/space-couch/finds.ts'
import { armsOf, carried, has, readLedger, room as holdRoom, speedOf, writeLedger } from '../../../packages/space-couch/ledger.ts'
import type { Mineral } from '../../../packages/space-couch/ledger.ts'
import { questTarget } from '../../../packages/space-couch/quests.ts'
import { visit } from '../../../packages/space-couch/wander.ts'
import type { Craft } from '../../../packages/space-couch/wander.ts'
import { clamp, smooth, toward, unit } from '../../../packages/space-couch/sculpt.ts'
import type { MeshData, Vec3 } from '../../../packages/space-couch/sculpt.ts'
import { RAID_OUT, drawDash, drawFight, drawNote, drawPanel, drawRace, drawRaid, drawSideButton, drawSign, drawTv, mapSpot, rowAt } from './spaceCouchScreens'
import type { DashView, Mark, TvPicture } from './spaceCouchScreens'
import { SkyMeshes } from './spaceCouchMeshes'
import { CouchExtras, GAP } from './spaceCouchExtras'
import { FLAT_GUN, SpaceCouchRaid } from './spaceCouchRaid'
import type { PackedMesh } from '../../../packages/space-couch/sky.ts'
import { loadCouchSet } from './spaceCouchSet'
import type { CouchSet } from './spaceCouchSet'
import { SpaceCouchSound } from './spaceCouchSound'
import { COUCH_SPACE, couchLocal, couchPoint } from './spaceLayout'
import { goesOut } from '../../../packages/superfamous/townHouse.ts'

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
  /** What the couch has earned, kept on this device. */
  notebook?: { read(): string | null; write(note: string): void }
}
export type CouchMode = 'room' | 'ascent' | 'flight' | 'homeward' | 'descent'
type Sticks = { left: { x: number; y: number }; right: { x: number; y: number } }
type Press = 'lid' | 'launch' | 'quick' | 'side' | 'seat' | 'card' | 'door' | 'tv' | 'gap'
const NO_STICKS: Sticks = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }
const ROOF_OPEN = 1.75
/** Seen from the cushion: the card sits low, so whoever is talking stays in view above it. */
const CARD = { at: [RIDER.x, 0.8, 1.48] as Vec3, size: [1.1, 0.6875] as [number, number], tilt: 0.62 }
const FACING = new Set(['lighthouse', 'auditor', 'courier', 'counterfeit', 'birthday'])

/** Everything round enough to slide off: the worlds, and Ione. */
const BODIES = [...WORLDS, ...IONE.bodies]
const CRAFT: readonly Craft[] = ['loveseat', 'cruiser', 'shuttle', 'vending']
/** Where a visitor pulls up, from the couch: ahead, a little to the left, above the card. */
const BERTH: Vec3 = [-2.4, 1.3, 9.5]
const BIG_TV = 1.5
/** Where each arm's blaster sits, couch-local: left, then right. */
const BLASTERS: readonly [Vec3, Vec3] = [[-1.27, 0.8, 0.46], [1.27, 0.76, 0.66]]
const PORT_WORDS = { oasis: 'THE MIRAGE', zoo: 'ZOO', velvet: 'THE VELVET NEBULA' } as const
/** Where the autopilot is off to, and what to look at once there. */
type Goal = { at: Vec3; reach: number; look?: Vec3 }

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
  #kit: SkyMeshes | null = null
  #land: Mesh | null = null
  /** The button was pressed before the sky was ready. */
  #pending: 'long' | 'quick' | null = null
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
  /** Picked on the armrest map; otherwise the autopilot takes the next stop there is. */
  #goal: Goal | null = null
  #cosmos: Cosmos = newCosmos()
  #saved = ''
  #using = false
  /** The mouse button is down on the page. */
  #clicking = false
  #fight: Fight | null = null
  /** Where each hand points, couch-local, and whether its trigger is down. */
  #aims: { from?: Vector3; aim: Vector3; held: boolean }[] = []
  #hurt = 0
  /** Off the couch: the mission's place, and what is being modelled for it. */
  #raid: SpaceCouchRaid | null = null
  #raidKit: SkyMeshes | null = null
  #pushed = false
  #puffAt = 0
  /** Seconds spent flying hard away from someone who wants a word. */
  #fleeing = 0
  /** Somebody has controllers in their hands rather than a keyboard. */
  #hands = false
  /** Launched without the ride up: it comes home without the ride down. */
  #quick = false
  /** White over everything outside the couch, 1 to 0, while the scene changes. */
  #flash = 0
  /** Who the couch is turning to look at, once it has flown itself up to them. */
  #facing: Vec3 | null = null
  /** Set when a headset comes off mid-ride: whoever wore it is put on their feet beside the couch. */
  #dropped = -1
  #sticks: Sticks = NO_STICKS
  /** The Superfamous city stands round the room, in place of the farmland; and whether they came in by its street, whose door is then the way out. */
  #city = false
  #street = false
  /** How far below the room its ground is now, or null while that is out of sight. */
  #below: number | null = 0
  readonly #keys = new Set<string>()
  #hover: number | null = null
  #drawn = { tv: '', dash: '', side: '', card: '', sign: '', dashAt: 0, fightAt: 0 }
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
    canvas.addEventListener('pointerdown', this.#mouseDown)
    window.addEventListener('pointerup', this.#mouseUp)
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
  private mesh(name: string, data: MeshData | PackedMesh, parent: TransformNode, material = this.shared('lit')) {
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
  private seeThrough(name: string, data: PackedMesh, parent: TransformNode, kind: 'cloud' | 'glow' | 'veil', order: number) {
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
    if (seeThrough) { mesh.alphaIndex = 3; texture.hasAlpha = true; material.opacityTexture = texture }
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
    const couch = this.mesh('space-couch-couch', couchMesh(), this.#couch, couchLook)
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
    if (game) game.root.parent = this.#room
    // The better TV from the repair bay hangs over the old one, and the best has a brother on an arm.
    const bigger = MeshBuilder.CreateBox('space-couch-big-tv', { width: TV.size[0] * BIG_TV + 0.12, height: TV.size[1] * BIG_TV + 0.12, depth: 0.05 }, scene)
    bigger.parent = this.#room; bigger.isPickable = false; bigger.checkCollisions = false; bigger.material = this.shared('bezel', m => { m.emissiveColor = new Color3(0.03, 0.03, 0.04) })
    const ottoman = this.mesh('space-couch-ottoman', ottomanMesh(), this.#couch, couchLook)
    ottoman.position.set(-0.72, 0, 1.02)
    const seat = MeshBuilder.CreateBox('space-couch-seat', { width: 2.2, height: 0.62, depth: 0.95 }, scene)
    seat.parent = this.#couch; seat.position.set(0, 0.72, -0.05); seat.visibility = 0; seat.checkCollisions = false
    const gap = MeshBuilder.CreateBox('space-couch-gap', { width: 0.2, height: 0.22, depth: 0.7 }, scene)
    gap.parent = this.#couch; gap.position.copyFromFloats(...GAP); gap.visibility = 0; gap.checkCollisions = false; gap.setEnabled(false)
    // The way out: the hall, from in here.
    const door = MeshBuilder.CreatePlane('space-couch-door', { width: ROOM.doorWidth, height: ROOM.doorHeight }, scene)
    door.parent = this.#room; door.position.set(0, ROOM.doorHeight / 2, -0.12); door.rotation.y = Math.PI; door.checkCollisions = true
    const doorLook = this.look('door'), picture = new DynamicTexture('space-couch-door', { width: 256, height: 340 }, scene, true), c = picture.getContext() as unknown as CanvasRenderingContext2D
    const hall = c.createLinearGradient(0, 0, 0, 340); for (const [at, tone] of [[0, '#d6d8c1'], [0.62, '#aeb09b'], [0.63, '#b9a58b'], [1, '#8f7d66']] as const) hall.addColorStop(at, tone)
    c.fillStyle = hall; c.fillRect(0, 0, 256, 340); c.fillStyle = '#ffdca3'; c.beginPath(); c.arc(128, 168, 22, 0, 7); c.fill(); c.fillStyle = '#d6d8c1'; c.fillRect(112, 190, 32, 40)
    c.strokeStyle = '#8d674a'; c.lineWidth = 7; c.beginPath(); c.ellipse(128, 104, 62, 13, 0, 0, 7); c.stroke(); c.fillStyle = '#4f855a'; for (const x of [34, 222]) { c.beginPath(); c.arc(x, 172, 30, 0, 7); c.fill() }
    c.fillStyle = '#0b1424'; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.fillText('Back to the hub', 128, 308)
    picture.update(); doorLook.emissiveColor = Color3.Black(); doorLook.emissiveTexture = picture; door.material = doorLook
    const blue = this.mesh('space-couch-sky', skyMesh(), this.#root, this.shared('blue', m => { m.backFaceCulling = false }))
    blue.alwaysSelectAsActiveMesh = true
    blue.alphaIndex = 0
    this.target(lid, 'lid'); this.target(button, 'launch'); this.target(dash.mesh, 'quick'); this.target(side.mesh, 'side'); this.target(seat, 'seat'); this.target(door, 'door'); this.target(gap, 'gap'); this.target(tv.mesh, 'tv')
    return { room, couch, roofs, walls, couchSolid, lampshade, lid, works, button, dash, side, tv, game, bigger, ottoman, seat, gap, door, blue }
  }

  // ----- The room from Blender -----
  #set: CouchSet | null = null
  #setAsked = false
  #setShown = false
  /** Asked for as someone nears the doorway, so that it is usually there before they are. */
  private askForSet() {
    if (this.#setAsked) return
    this.#setAsked = true
    this.#canvas.dataset.couchSet = 'loading'
    void loadCouchSet(this.#scene).then(set => { this.#set = set; this.#canvas.dataset.couchSet = set ? 'ready' : 'none' })
  }
  /** Swaps the shapes built in code for the modelled ones. Everything else, buttons and light and roof, stays. */
  private showSet(set: CouchSet) {
    this.#setShown = true
    const b = this.#built!, { shapes, looks } = set
    const wear = (mesh: Mesh, part: keyof typeof shapes) => {
      const shape = shapes[part], v = new VertexData()
      v.positions = shape.positions; v.normals = shape.normals; v.uvs = shape.uvs; v.uvs2 = shape.uvs2; v.indices = shape.indices
      mesh.geometry?.dispose()
      v.applyToMesh(mesh)
      mesh.material = looks[part]
    }
    wear(b.room, 'things'); wear(b.couch, 'couch'); wear(b.lid, 'lid')
    for (const part of ['walls', 'floor'] as const) {
      const mesh = new Mesh('space-couch-set-' + part, this.#scene)
      mesh.parent = this.#room; mesh.isPickable = false; mesh.applyFog = false
      wear(mesh, part)
    }
    // Still the floor that teleports land on and feet are checked against; only its picture is the other one.
    this.floor.visibility = 0
    b.lampshade.setEnabled(false)
    this.#canvas.dataset.couchSet = 'shown'
  }

  /** Everything above the roof, put together once it has been modelled. */
  private buildSky(kit: SkyMeshes) {
    const scene = this.#scene, solar = new TransformNode('space-couch-solar', scene), stars = this.seeThrough('space-couch-stars', kit.take('stars'), this.#root, 'glow', 1)
    solar.parent = this.#root
    const worlds = this.mesh('space-couch-worlds', kit.take('solar'), solar)
    worlds.alwaysSelectAsActiveMesh = true
    const veil = this.seeThrough('space-couch-veil', kit.take('veil'), solar, 'veil', 3)
    const glare = MeshBuilder.CreatePlane('space-couch-glare', { size: 76 }, scene)
    glare.parent = solar; glare.billboardMode = Mesh.BILLBOARDMODE_ALL; glare.isPickable = false; glare.alwaysSelectAsActiveMesh = true; glare.alphaIndex = 2
    const sun = this.look('glare'); sun.emissiveColor = new Color3(1, 0.62, 0.2); sun.opacityTexture = this.soft(); sun.alphaMode = Constants.ALPHA_ADD; sun.disableDepthWrite = true; sun.alpha = 0.75
    glare.material = sun
    const below = this.seeThrough('space-couch-clouds-below', kit.take('clouds-below'), this.#root, 'cloud', 4), above = this.seeThrough('space-couch-clouds-above', kit.take('clouds-above'), this.#root, 'cloud', 4)
    const shell = (name: string, radius: Vec3, order: number) => {
      const mesh = MeshBuilder.CreateSphere('space-couch-' + name, { diameterX: radius[0] * 2, diameterY: radius[1] * 2, diameterZ: radius[2] * 2, segments: 20 }, scene)
      mesh.parent = this.#couch; mesh.position.set(0, 0.75, 0.1); mesh.isPickable = false; mesh.checkCollisions = false; mesh.alphaIndex = order
      return mesh
    }
    const white = shell('white', [3.6, 3.3, 3.4], 6), fog = this.look('white')
    white.parent = this.#root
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
    const frost = this.mesh('space-couch-frost', kit.take('frost'), this.#couch), flakes = this.seeThrough('space-couch-flakes', kit.take('flakes'), this.#couch, 'glow', 5)
    this.#puffs = Array.from({ length: 3 }, () => {
      const mesh = MeshBuilder.CreatePlane('space-couch-breath', { size: 0.3 }, scene), m = this.look('breath')
      m.opacityTexture = this.soft(); m.disableDepthWrite = true; m.emissiveColor = new Color3(0.9, 0.96, 1)
      mesh.material = m; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL; mesh.isPickable = false; mesh.alphaIndex = 8; mesh.setEnabled(false)
      return { mesh, age: Infinity }
    })
    const card = this.screen('card', CARD.size, [1024, 640], this.#root, CARD.at, true)
    card.mesh.rotation.x = CARD.tilt; card.mesh.alphaIndex = 9
    this.target(card.mesh, 'card')
    // Whoever is out there.
    const beaconLook = this.look('beacon'); beaconLook.emissiveColor = new Color3(1, 0.8, 0.3); beaconLook.opacityTexture = this.soft(); beaconLook.alphaMode = Constants.ALPHA_ADD; beaconLook.disableDepthWrite = true
    const met = ENCOUNTERS.map(e => {
      const node = new TransformNode('space-couch-meet-' + e.id, scene)
      node.parent = solar; node.position.copyFromFloats(...e.at)
      const figure = this.mesh('space-couch-' + e.id, kit.take('meet-' + e.id), node)
      figure.alwaysSelectAsActiveMesh = true
      const beacon = MeshBuilder.CreatePlane('space-couch-beacon-' + e.id, { size: 1 }, scene)
      beacon.parent = node; beacon.billboardMode = Mesh.BILLBOARDMODE_ALL; beacon.material = beaconLook; beacon.isPickable = false; beacon.alwaysSelectAsActiveMesh = true; beacon.alphaIndex = 2; beacon.position.y = 5
      return { e, node, figure, beacon }
    })
    const koi = met.find(m => m.e.id === 'koi')!, second = this.mesh('space-couch-koi-2', kit.take('koi-2'), koi.node), mist = this.seeThrough('space-couch-mist', kit.take('mist'), koi.node, 'cloud', 3)
    second.alwaysSelectAsActiveMesh = true
    const keep: Record<Exclude<Keepsake, 'buoy' | 'koi' | 'stamp'> | 'cocoa', Mesh> = { cocoa: this.mesh('space-couch-cocoa', kit.take('cocoa'), this.#couch), passenger: this.mesh('space-couch-passenger', kit.take('passenger'), this.#couch), cake: this.mesh('space-couch-cake', kit.take('cake'), this.#couch) }
    const stamp = this.screen('stamp', [0.17, 0.085], [256, 128], this.#couch, [-1.25, 0.664, 0.12], true)
    stamp.mesh.rotation.set(Math.PI / 2, 0.2, 0); stamp.ctx.clearRect(0, 0, 256, 128); stamp.ctx.strokeStyle = '#ffe3c2'; stamp.ctx.lineWidth = 9; stamp.ctx.strokeRect(8, 8, 240, 112)
    stamp.ctx.fillStyle = '#ffe3c2'; stamp.ctx.textAlign = 'center'; stamp.ctx.font = 'bold 38px sans-serif'; stamp.ctx.fillText('APPROVED', 128, 62); stamp.ctx.font = '30px sans-serif'; stamp.ctx.fillText('loosely', 128, 98); stamp.texture.update()
    const hoops = this.mesh('space-couch-hoops', kit.take('hoops'), solar), hoop = this.mesh('space-couch-hoop', kit.take('hoop'), solar)
    hoops.alwaysSelectAsActiveMesh = hoop.alwaysSelectAsActiveMesh = true
    return { solar, stars, worlds, veil, glare, below, above, white, bubble, film, skin, frost, flakes, card, met, second, mist, keep, stamp, hoops, hoop, ...this.buildOthers(solar, kit) }
  }
  /** Ione and the bar, the camp, minerals, shy creatures, and whoever comes alongside. */
  private buildOthers(solar: TransformNode, kit: SkyMeshes) {
    const scene = this.#scene, node = (name: string, parent: TransformNode, at: Vec3, yaw = 0) => { const n = new TransformNode('space-couch-' + name, scene); n.parent = parent; n.position.copyFromFloats(...at); n.rotation.y = yaw; return n }
    const always = (mesh: Mesh) => { mesh.alwaysSelectAsActiveMesh = true; return mesh }
    const light = (name: string, tone: Color3) => {
      const mesh = MeshBuilder.CreatePlane('space-couch-' + name, { size: 1 }, scene), m = this.look(name)
      m.emissiveColor = tone; m.opacityTexture = this.soft(); m.alphaMode = Constants.ALPHA_ADD; m.disableDepthWrite = true
      mesh.parent = solar; mesh.material = m; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL; mesh.isPickable = false; mesh.alphaIndex = 2; mesh.alwaysSelectAsActiveMesh = true
      return mesh
    }
    const ione = node('ione', solar, IONE.at, IONE.yaw), head = node('ione-head', ione, IONE.head, IONE.look)
    always(this.mesh('space-couch-ione', kit.take('ione'), ione))
    const eye = always(this.mesh('space-couch-ione-eye', kit.take('ione-eye'), head)), eyes = [eye, always(eye.clone('space-couch-ione-eye-2', head))]
    eyes.forEach((mesh, i) => mesh.position.copyFromFloats(...IONE_EYES[i]!))
    const bar = node('bar', ione, [IONE.bar, 1, 0], -0.78 - IONE.yaw)
    always(this.mesh('space-couch-serendipity', kit.take('bar'), bar))
    const sign = this.screen('sign', [4.4, 0.62], [1024, 144], bar, [0, 4.62, 0.2], true)
    const pitch = place('camp')!.at, camp = node('camp', solar, [pitch[0], pitch[1] - 2.7, pitch[2]], Math.PI + 0.29)
    this.mesh('space-couch-camp', kit.take('camp'), camp)
    const board = this.screen('board', [2.3, 0.6], [512, 128], camp, [-0.2, 0.95, -3.44], true)
    drawSign(board.ctx, board.width, board.height, 'WAITING ROOM', false); board.texture.update()
    const placeLights = { serendipity: light('light-serendipity', new Color3(1, 0.3, 0.6)), camp: light('light-camp', new Color3(1, 0.6, 0.25)) }, jobLight = light('light-job', new Color3(0.55, 1, 0.9))
    placeLights.serendipity.position.set(IONE.at[0], 32, IONE.at[2]); placeLights.camp.position.copyFromFloats(...place('camp')!.at); placeLights.camp.position.y += 5
    // One mesh for each mineral, and one twinkle, however many there are.
    const seams = Object.fromEntries((['springsteel', 'velvetite', 'lumenite', 'lint'] as const).map(id => { const m = this.mesh('space-couch-' + id, kit.take(id), solar); m.isVisible = false; return [id, m] })) as Record<Mineral, Mesh>
    const twinkle = light('twinkle', new Color3(0.8, 0.9, 1)); twinkle.isVisible = false
    const deposits = DEPOSITS.map(d => {
      const put = (from: Mesh): InstancedMesh => { const m = from.createInstance(from.name + '-' + d.id); m.parent = solar; m.position.copyFromFloats(...d.at); m.isPickable = false; return m }
      const rock = put(seams[d.mineral]), glint = put(twinkle)
      rock.rotation.set(Math.sin(d.turn) * 0.4, d.turn, 0); glint.billboardMode = Mesh.BILLBOARDMODE_ALL; glint.position.y += 1.1
      return { d, rock, glint }
    })
    const creatures = CREATURES.map(c => { const mesh = this.mesh('space-couch-' + c.id, kit.take('creature-' + c.id), solar); mesh.position.copyFromFloats(...c.at); return { c, mesh } })
    // The outer ports, each with its name up.
    for (const [id, words] of Object.entries(PORT_WORDS)) {
      const p = place(id)!, turn = Math.atan2(p.at[0] - p.berth[0], p.at[2] - p.berth[2]), home = node(id, solar, [p.at[0], p.at[1] - 2.3, p.at[2]], turn)
      this.mesh('space-couch-' + id, kit.take(id), home)
      const [size, at]: [[number, number], Vec3] = id === 'oasis' ? [[2.8, 0.7], [0, 0.76, -6.47]] : id === 'zoo' ? [[4.2, 0.7], [0, 2.75, -6.1]] : [[6.4, 0.95], [0, 6, 1.4]], name = this.screen('name-' + id, size, [1024, id === 'velvet' ? 152 : id === 'zoo' ? 170 : 256], home, at, true)
      drawSign(name.ctx, name.width, name.height, words, id === 'velvet'); name.texture.update()
    }
    const portLights = PLACES.filter(p => p.id in PORT_WORDS).map(p => { const l = light('light-' + p.id, new Color3(0.72, 0.5, 1)); l.position.set(p.at[0], p.at[1] + 7, p.at[2]); return { p, light: l } }), bountyLight = light('light-bounty', new Color3(1, 0.32, 0.22))
    const things = Object.fromEntries(THING_NAMES.map(id => { const m = always(this.mesh('space-couch-thing-' + id, kit.take('thing-' + id), solar)); m.setEnabled(false); return [id, m] })) as Record<string, Mesh>
    const crates = this.mesh('space-couch-crates', kit.take('crates'), this.#couch); crates.position.set(-0.72, 0.48, 1.02)
    // Fighting: a handful of each, used again and again.
    const pool = (name: string, data: PackedMesh, count: number) => Array.from({ length: count }, (_, i) => i).reduce<(Mesh | InstancedMesh)[]>((list, i) => { const m = i ? (list[0] as Mesh).createInstance(name + i) : always(this.mesh(name, data, solar)); m.parent = solar; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.setEnabled(false); list.push(m); return list }, [])
    const recliners = pool('space-couch-recliner', kit.take('recliner'), 5), boss = always(this.mesh('space-couch-chesterfield', kit.take('chesterfield'), solar)), shots = pool('space-couch-shot', kit.take('shot'), MOST_SHOTS), bolts = pool('space-couch-bolt', kit.take('bolt'), MOST_BOLTS)
    boss.setEnabled(false)
    const blasters = [0, 1].map(i => { const m = i ? this.mesh('space-couch-blaster-2', kit.take('blaster'), this.#root) : this.mesh('space-couch-blaster', kit.take('blaster'), this.#root); m.position.copyFromFloats(...BLASTERS[i]!); m.scaling.setAll(0.8); return m })
    const bursts = Array.from({ length: 10 }, () => { const mesh = light('burst', new Color3(1, 0.72, 0.4)); mesh.alphaIndex = 5; mesh.setEnabled(false); return { mesh, age: Infinity, size: 1 } })
    const craft = Object.fromEntries(CRAFT.map(id => { const m = always(this.mesh('space-couch-craft-' + id, kit.take('craft-' + id), solar)); m.setEnabled(false); return [id, m] })) as Record<Craft, Mesh>
    const beam = MeshBuilder.CreateCylinder('space-couch-beam', { height: 1, diameter: 0.03, tessellation: 6 }, scene), beamLook = this.look('beam')
    beam.parent = this.#root; beam.material = beamLook; beamLook.alphaMode = Constants.ALPHA_ADD; beamLook.alpha = 0.85; beam.isPickable = false; beam.alwaysSelectAsActiveMesh = true; beam.setEnabled(false)
    const tone = (name: string, parent: TransformNode, [r, g, b]: Vec3) => { const mesh = light(name, new Color3(r, g, b)); mesh.parent = parent; return mesh }
    const extras = new CouchExtras({ room: this.#room, couch: this.#couch, solar, mesh: (name, data, parent) => this.mesh(name, data, parent), glow: (name, data, parent) => this.seeThrough(name, data, parent, 'glow', 4), light: tone, ease: (mesh, to, facing, time) => this.ease(mesh, to, facing, time) }, kit)
    return { extras, portLights, bountyLight, things, crates, recliners, boss, shots, bolts, blasters, bursts, eyes, head, sign, placeLights, jobLight, deposits, creatures, craft, beam, beamLook }
  }

  // ----- State others read -----
  get seated() { return this.#seated }
  get mode() { return this.#mode }
  /** Off the ground with somebody on it. */
  get inPlay() { return this.#seated && this.#mode !== 'room' }
  /** Sticks belong to the couch, and teleport waits, while someone sits. */
  get holdsSticks() { return this.#seated }
  get trip() { return this.#trip }
  get flight() { return this.#flight }
  get cosmos() { return this.#cosmos }

  /** Where the ground of whatever stands round the room is: metres down, or null while clouds or space are in the way. */
  get below() { return this.#below }
  /** The city is round the room from here on; `street` when they walked in from it. */
  get byStreet() { return this.#street }
  inCity(street: boolean) { this.#city = true; this.#street = street }
  /** Room metres of somebody who has walked out, or gone out any other way, to the street; null while they are in. */
  outToStreet(eye: Vector3): Vec3 | null {
    if (!this.#inside || !this.#street || this.#seated || this.#mode !== 'room' || this.#dropped >= 0) return null
    const here = couchLocal([eye.x, eye.y, eye.z])
    return goesOut(here, EXIT_Z) ? here : null
  }
  /**
   * The room as it is seen through its open front door from the street: standing
   * at `door`, walked into facing `yaw`. Null puts it away. True once it is there.
   */
  showFromStreet(door: Vec3 | null, yaw = 0): boolean {
    if (this.#inside) return false
    // Put away, it is the hall's room again until somebody comes in from the street.
    if (!door) { if (this.#shown) { this.#shown = this.#city = this.#street = false; this.settle(); this.#root.setEnabled(false) } return false }
    this.askForSet()
    // Its own shapes first, the modelled ones when they come: a frame each.
    if (!this.#built) { this.open(); return false }
    if (this.#set && !this.#setShown) { this.showSet(this.#set); return false }
    if (!this.#shown) {
      this.#shown = true; this.#city = this.#street = true
      const s = Math.sin(yaw), c = Math.cos(yaw), [x, , z] = COUCH
      this.#root.position.copyFromFloats(door[0] + c * x + s * z, door[1], door[2] - s * x + c * z); this.#root.rotation.y = yaw
      this.#root.setEnabled(true)
      this.scenery({ ...ascentAt(0), roof: 0 }, 0)
      if (this.#built.game) { this.#built.game.active = false; this.#built.game.root.setEnabled(false) }
      this.#built.tv.mesh.setEnabled(true); this.drawTv({ kind: 'title' })
    }
    return true
  }
  #shown = false
  private settle() {
    this.#root.position.copyFromFloats(...couchPoint(COUCH)); this.#root.rotation.y = COUCH_SPACE.yaw; this.#root.computeWorldMatrix(true)
    // The walls and the couch are in the way from this very frame, not from the next: somebody in a hurry would be through them.
    this.#ground.computeWorldMatrix(true); this.#room.computeWorldMatrix(true)
    if (this.#built) for (const solid of [...this.#built.walls, this.#built.couchSolid]) solid.computeWorldMatrix(true)
  }
  private open() {
    this.#built = this.build(); this.#cosmos = newCosmos(readLedger(this.#host.notebook?.read())); this.#saved = writeLedger(this.#cosmos.ledger)
  }

  /** The flat page's eyes stay on the cushion; only the head turns. */
  hold(position: Vector3) { if (this.#seated) position.copyFromFloats(...this.eyes()) }
  private eyes(): Vec3 { return couchPoint([COUCH[0] + RIDER.x, RIDER.eyes, COUCH[2] + RIDER.z]) }

  // ----- Hands, sticks and keys -----
  #keyDown = (event: KeyboardEvent) => {
    if (!this.#inside || event.ctrlKey || event.metaKey || event.altKey) return
    if (!this.#seated) { if (event.code === 'Enter' && !event.repeat) this.sitDown(); return }
    this.#keys.add(event.code)
    if (/^(Space|Arrow|Digit[1-8]|Enter)/.test(event.code)) event.preventDefault()
    if (event.repeat) return
    const rows = this.panel()?.rows.length ?? 0
    if (/^Digit[1-8]$/.test(event.code) && Number(event.code.slice(5)) <= rows) this.choose(Number(event.code.slice(5)) - 1)
    else if (rows === 1 && event.code === 'Enter') this.choose(0)
    else if (this.#raid && event.code === 'KeyX') this.leaveRaid()
    else if (event.code === 'KeyR' && this.#mode === 'room') this.press('gap')
    else if (event.code === 'KeyO') this.press('lid')
    else if (event.code === 'KeyL') this.press('launch')
    else if (event.code === 'KeyK') this.press('quick')
    else if (event.code === 'KeyN' && this.#mode !== 'room') this.press('side')
    else if (this.#mode === 'room' && /^(Key[WASD]|Arrow|Escape)/.test(event.code)) { this.#keys.clear(); this.standUp() }
  }
  #keyUp = (event: KeyboardEvent) => { this.#keys.delete(event.code) }
  #letGo = () => { this.#keys.clear(); this.#clicking = false }
  #mouseDown = (event: PointerEvent) => { if (event.button === 0) this.#clicking = true }
  #mouseUp = () => { this.#clicking = false }
  /** A headset's thumbsticks, each frame: x right, y back. */
  sticks(sticks: Sticks) {
    this.#sticks = sticks; this.#hands = true
    if (this.#seated && this.#mode === 'room' && this.#clock - this.#satAt > 0.6 && Math.max(Math.hypot(sticks.left.x, sticks.left.y), Math.hypot(sticks.right.x, sticks.right.y)) > 0.6) this.standUp()
  }
  /** A trigger held down, or let go: mining and scanning take a moment. */
  use(held: boolean, hands: readonly { side: 'left' | 'right'; ray: Ray; held: boolean }[] = []) {
    this.#using = held
    // Each hand has the blaster on its own side.
    if (!this.#fight && !this.#raid) { this.#aims = []; return }
    const inverse = Matrix.Invert(this.#root.getWorldMatrix())
    this.#aims = (['left', 'right'] as const).map(side => { const hand = hands.find(h => h.side === side); return hand ? { from: Vector3.TransformCoordinates(hand.ray.origin, inverse), aim: Vector3.TransformNormal(hand.ray.direction, inverse), held: hand.held } : { aim: Vector3.Forward(), held: false } })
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
    const panel = this.panel(), rows = panel?.rows.length ?? 0
    let hover: number | null = null
    for (const ray of rays) { const hit = ray.intersectsMesh(card); const uv = hit.hit ? hit.getTextureCoordinates() : null; if (uv && rows) hover ??= rowAt(uv.x, 1 - uv.y, rows, panel!.list) }
    this.#hover = hover
  }
  pickRay(ray: Ray) { return this.pick(this.#scene.pickWithRay(ray, mesh => mesh.isEnabled() && this.#targets.has(mesh))) }
  /** A click or a trigger. True when it was for something here. */
  pick(info: PickingInfo | null | undefined) {
    const press = info?.hit && info.pickedMesh ? this.#targets.get(info.pickedMesh) : undefined
    if (!press || !this.#inside) return false
    if (this.#fight && press !== 'launch') return true
    const uv = press === 'card' || press === 'quick' ? info!.getTextureCoordinates() : null
    if (this.#raid) { const [l, t, r, b] = RAID_OUT, now = performance.now(); if (press === 'card' && uv && uv.x > l && uv.x < r && 1 - uv.y > t && 1 - uv.y < b && now - this.#pressedAt > 450) { this.#pressedAt = now; this.leaveRaid() } return true }
    if (press === 'card') { const panel = this.panel(), hit = uv && panel ? rowAt(uv.x, 1 - uv.y, panel.rows.length, panel.list) : null, now = performance.now(); if (hit !== null && now - this.#pressedAt > 450) { this.#pressedAt = now; this.choose(hit) } return true }
    if (press === 'quick' && uv && this.#mode === 'flight' && this.#lid > 0.6) { const now = performance.now(); if (now - this.#pressedAt > 450) { this.#pressedAt = now; this.headFor(mapSpot(uv.x, 1 - uv.y)) } return true }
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
    if (what === 'gap') { this.rummage(); return }
    if (what === 'seat') { if (!this.#seated && this.#mode === 'room') this.sitDown(); return }
    if (what === 'lid') { if (this.#mode === 'room') { this.#lidOpen = !this.#lidOpen; this.#sound.start(); this.#sound.click(); this.#host.haptic(0.4, 30) } return }
    if (this.#lid < 0.6) return
    this.#sound.start(); this.#sound.click(); this.#host.haptic(0.8, 60)
    // The little screen is the quick way up.
    if (what === 'quick') { if (this.#mode === 'room') { this.launchOrHome(true); return } what = 'side' }
    if (what === 'launch') this.launchOrHome()
    else if (this.#mode === 'room') { if (this.#seated) this.standUp(); else this.sitDown() }
    else if (this.#mode === 'flight') { if (this.#auto) { this.#auto = false; this.#goal = null } else this.pilot(null) }
    else this.skip()
  }
  /** A hand between the cushions. */
  private rummage() {
    const got = this.#mode === 'room' && this.#seated && this.#sky ? reachIn(this.#cosmos, Math.random) : null
    if (!got) return
    this.#cosmos = got.cosmos; this.#sky!.extras.show(got.found, this.#clock); this.keepNotes()
    this.#sound.start(); this.#sound.notes(got.found.alive ? [523.3, 659.3, 587.3, 784] : [392, 523.3, 659.3], 0.11, 0.5); this.#host.haptic(0.7, 120)
  }
  /** Every world, and the one that is only there once it has been found. */
  private bodies() { return placesFor(this.#cosmos.ledger).length > PLACES.length ? WITH_ZERO : BODIES }
  /** Lets go of whoever is talking and hands over to the autopilot, if there is one. */
  private pilot(goal: Goal | null) {
    if (this.#fight || this.#cosmos.raiding) return
    if (!this.#cosmos.ledger.levels.autopilot) { this.#cosmos = { ...this.#cosmos, toast: { words: 'No autopilot yet. Vox sells one at Serendipity for 40 credits: the pink star on the map.', left: 6 } }; return }
    this.#goal = goal ?? this.nextStop(); this.#auto = this.#goal !== null; this.#facing = null
    if (!this.#auto) return
    if (this.#trip.open) this.#trip = flyOn(this.#trip)
    const c = shakeOff(this.#cosmos)
    this.#cosmos = c.menu ? { ...c, menu: null, word: null, hand: null, where: null, shy: c.where } : c
  }
  /** The job in hand first, then whoever has not been met, then the bar. */
  private nextStop(): Goal | null {
    const far = (g: Goal) => Math.hypot(...g.at.map((v, i) => v - this.#flight.at[i]!)) > g.reach, job = bountyTarget(this.#cosmos.ledger) ?? questTarget(this.#cosmos.ledger, this.#cosmos.mined), next = nearest(this.#trip, this.#flight.at), bar = place('serendipity')!, found = [job, next, bar].find((g): g is NonNullable<typeof g> => !!g && far(g))
    return found ? { ...stopFor(found), look: found.at } : null
  }
  /** A tap on the map: whatever is nearest to it. */
  private headFor([x, z]: [number, number]) {
    const known: Goal[] = [...placesFor(this.#cosmos.ledger), ...this.marks().filter(m => !['visitor', 'bar', 'camp', 'port', 'quest', 'comet'].includes(m.kind)).map(m => ({ at: m.at, reach: 11 }))]
    const stops: Goal[] = [...known, ...ENCOUNTERS.filter(e => !this.#trip.met.includes(e.id)), ...WORLDS.map(w => ({ at: w.at, reach: (w.radius + 7) / 0.75 }))]
    const best = stops.map(goal => ({ goal, off: Math.hypot(goal.at[0] - x, goal.at[2] - z) })).sort((a, b) => a.off - b.off)[0]
    // A comet does not wait: go to where it is going to be.
    const ice = comet(this.#clock).at
    if (Math.hypot(ice[0] - x, ice[2] - z) < Math.min(26, best?.off ?? 26)) { const to = meetComet(this.#clock, this.#flight.at, 15 * this.#host.pace() * speedOf(this.#cosmos.ledger)); this.pilot({ at: [to[0], to[1] + 4.2, to[2]], reach: 4, look: ice }); return }
    if (best && best.off < 45) this.pilot({ ...stopFor(best.goal), look: best.goal.at })
  }
  /** What the armrest map shows besides the worlds and the people. */
  private marks(): Mark[] {
    const { ledger, mined, visitor } = this.#cosmos, job = questTarget(ledger, mined), bounty = bountyTarget(ledger), ears = has(ledger, 'ears')
    return [
      ...(ledger.levels.remote > 0 || ears ? DEPOSITS.filter(d => !mined.includes(d.id)).map((d): Mark => ({ at: d.at, kind: d.mineral })) : []),
      ...(ears ? FURNITURE.filter(f => !ledger.house.includes(f.id) && this.#cosmos.towing !== f.id).map((f): Mark => ({ at: f.at, kind: 'lost' })) : []),
      ...(ledger.levels.remote > 1 || ears ? CREATURES.filter(c => !ledger.scans.includes(c.id)).map((c): Mark => ({ at: c.at, kind: 'creature' })) : []),
      { at: comet(this.#clock).at, kind: 'comet' },
      ...placesFor(ledger).map((p): Mark => ({ at: p.at, kind: p.id === 'camp' ? 'camp' : p.id === 'serendipity' ? 'bar' : 'port' })),
      ...(visitor && visitor.stage !== 'going' ? [{ at: this.berth(), kind: 'visitor' } as Mark] : []),
      ...(job ? [{ at: job.at, kind: 'quest' } as Mark] : []),
      ...(bounty ? [{ at: bounty.at, kind: 'bounty' } as Mark] : []),
    ]
  }
  private berth(): Vec3 { return this.nearby(BERTH) }
  /** A spot given from the couch, as a place in the solar system. */
  private nearby(offset: Vec3): Vec3 { const { at, yaw } = this.#flight, c = Math.cos(yaw), s = Math.sin(yaw); return [at[0] + offset[0] * c + offset[2] * s, at[1] + offset[1], at[2] + offset[2] * c - offset[0] * s] }
  /** The card in front of you: someone met, or somewhere stopped at. */
  private panel(): Panel | null {
    if (this.#mode !== 'flight' || this.#race || this.#fight || this.#raid) return null
    const open = this.#trip.open
    if (!open) return panelOf(this.#cosmos)
    const e = encounter(open.id)!, note = open.id === 'counterfeit' ? this.#raceNote : null
    if (open.said !== null) return { key: 'met-' + e.id, title: e.title, text: note ?? e.choices[open.said]!.reply, rows: [{ label: 'Fly on', go: c => c }] }
    return { key: 'meet-' + e.id, title: e.title, text: e.text, rows: e.choices.map(c => ({ label: c.label, go: x => x })) }
  }
  private keepNotes() {
    const note = writeLedger(this.#cosmos.ledger)
    if (note === this.#saved) return
    this.#saved = note; this.#host.notebook?.write(note)
  }
  private launchOrHome(quick = false) {
    if (this.#mode === 'room') {
      if (!this.#seated) this.sitDown()
      if (!this.#sky) { this.#pending = quick ? 'quick' : 'long'; return }
      this.#mode = 'ascent'; this.#t = 0; this.#trip = NEW_TRIP; this.#race = null; this.#fight = null; this.#auto = false; this.#goal = null; this.#quick = false; this.#cosmos = landed(this.#cosmos)
      this.#said = { bubble: false, alarm: false }
      if (quick) { this.#quick = true; this.skip() } else this.#sound.alarm()
    } else if (this.#mode === 'flight') { if (this.#cosmos.raiding) this.endRaid(cosmos => lostRaid(cosmos, true)); this.#mode = 'homeward'; this.#t = 0; this.#trip = { ...this.#trip, open: null }; this.#race = null; this.#fight = null }
  }
  private skip() {
    if (this.#mode === 'ascent') { this.#t = TIMES.arrive; this.#flash = 1; this.#said.bubble = true; this.#sound.bubble() }
    else if (this.#mode === 'descent') this.#t = Math.max(this.#t, (TIMES.arrive - 9) / HOME_SPEED), this.#flash = 1
  }
  private choose(row: number) {
    const open = this.#trip.open
    this.#hover = null
    if (!open) {
      const before = this.#cosmos, after = pressRow(before, row, Math.random)
      if (after === before) return
      this.#cosmos = after; this.keepNotes(); this.#host.haptic(0.5, 40)
      if (after.ledger.credits > before.ledger.credits) this.#sound.notes([784, 1046.5], 0.08, 0.35); else this.#sound.click()
      return
    }
    if (open.said !== null) { this.#trip = flyOn(this.#trip); this.#raceNote = null; this.#sound.click(); return }
    const picked = encounter(open.id)!.choices[row]
    if (!picked) return
    this.#trip = answer(this.#trip, row)
    this.#host.haptic(0.5, 40)
    if (open.id === 'birthday' && row === 0) this.#sound.birthday(); else this.#sound.meet()
    if (picked.race) { this.#race = RACE_START; this.#raceNote = null; this.#trip = flyOn(this.#trip) }
  }
  sitDown() {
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
  sessionEnded() { this.#hands = false; this.#using = false; if (this.#seated) this.#dropped = this.#clock; this.release() }
  /** Off the couch, wherever it was: someone was reset, or moved to another place. The couch goes home by itself. */
  release() {
    this.#seated = false; this.#pending = null; this.#keys.clear(); this.#sticks = NO_STICKS; this.#using = false
    if (this.#built) this.#built.couchSolid.checkCollisions = true
    if (this.#cosmos.raiding) this.endRaid(cosmos => lostRaid(cosmos, true))
    if (this.#mode !== 'room') { this.#mode = 'room'; this.#roof = 0; this.#trip = NEW_TRIP; this.#cosmos = landed(this.#cosmos); this.#race = null; this.#fight = null; this.#auto = false; this.#goal = null; this.#lidOpen = false }
    this.#sound.silence()
  }

  // ----- Each frame -----
  update(inside: boolean, eye: Vector3 | undefined, deltaMs: number) {
    if (inside !== this.#inside) {
      this.#inside = inside
      if (inside) { if (this.#shown) { this.#shown = false; this.#built!.game?.root.setEnabled(true) } if (!this.#built) this.open(); this.settle(); if (!this.#sky) this.#kit ??= new SkyMeshes() }
      else { this.release(); this.#dropped = -1; this.#city = this.#street = false; this.#below = 0 }
      this.#root.setEnabled(inside)
      if (!inside && this.#built?.game) this.#built.game.active = false
    }
    if (inside || (eye && Math.hypot(eye.x - HALL_DOOR[0], eye.z - HALL_DOOR[2]) < 6)) this.askForSet()
    if (!inside || !eye || !this.#built) return
    if (this.#set && !this.#setShown) this.showSet(this.#set)
    this.#eye.copyFrom(eye)
    this.finishSky()
    const s = clamp(deltaMs / 1000, 0, 0.25), here = couchLocal([eye.x, eye.y, eye.z])
    this.#clock += s
    this.#flash = Math.max(0, this.#flash - s / 0.9)
    if (this.#seated && this.#clock - this.#satAt > 1 && Math.hypot(here[0] - COUCH[0] - RIDER.x, here[2] - COUCH[2] - RIDER.z) > (this.#mode === 'room' ? 1.4 : 4)) this.release()
    if (!this.#street && !this.#seated && this.#mode === 'room' && here[2] < EXIT_Z) { this.#host.leave([eye.x, eye.y, eye.z]); return }
    if (this.#dropped >= 0 && this.#clock - this.#dropped > 0.4) { this.#dropped = -1; if (!this.#seated) this.#host.stand(couchPoint([COUCH[0] + STAND[0], 0, COUCH[2] + STAND[2]])) }
    const goal = this.#mode !== 'room' || this.#lidOpen ? 1 : 0
    this.#lid = toward(this.#lid, goal, s / 0.55)
    if (this.#mode === 'room') this.inRoom(s)
    else if (this.#mode === 'ascent') this.climb(s)
    else if (this.#mode === 'flight') this.fly(s)
    else this.homeward(s)
    // The game plays on while someone is in the room; during the ride the TV has its own things to say.
    const { game, tv } = this.#built
    this.hangTv(game, tv.mesh)
    this.console()
    this.publish()
  }
  /** On the wall, bigger on the wall, or on its arm beside the couch: whatever has been paid for. */
  private hangTv(game: { root: TransformNode; active: boolean } | undefined, tv: Mesh) {
    const { bigger, ottoman } = this.#built!, { screen, ottoman: hold } = this.#cosmos.ledger.levels, home = this.#mode === 'room', away = this.#mode === 'flight' && screen > 1 && !this.#raid, big = screen > 0 ? BIG_TV : 1, y = TV.at[1] + (big - 1) * TV.size[1] * 0.42
    bigger.setEnabled(screen > 0); bigger.position.set(TV.at[0], y, TV.at[2] + 0.02)
    ottoman.setEnabled(hold > 0); ottoman.scaling.setAll(hold > 1 ? 1.2 : 1)
    tv.scaling.setAll(big); tv.position.set(TV.at[0], y, TV.at[2] - (big > 1 ? 0.02 : -0.02)); tv.setEnabled(!game || !home)
    if (!game) return
    const active = home || away
    if (game.active !== active) { game.active = active; game.root.setEnabled(active) }
    if (away) { game.root.parent = this.#couch; game.root.position.set(-1.35, 1.12, 1.15); game.root.rotation.y = -0.98; game.root.scaling.setAll(1.15 / TV.size[0]) }
    else { game.root.parent = this.#room; game.root.position.set(TV.at[0], y, TV.at[2] - (big > 1 ? 0.025 : -0.015)); game.root.rotation.y = 0; game.root.scaling.setAll(big) }
  }
  /** The ground outside as soon as it is modelled, then the sky, on a frame of its own. */
  private finishSky() {
    const kit = this.#kit
    if (!kit) return
    const ready = kit.ready()
    if (!this.#land && kit.has('ground')) { this.#land = this.mesh('space-couch-land', kit.take('ground'), this.#ground); this.#land.alwaysSelectAsActiveMesh = true; return }
    if (!ready) return
    this.#sky = this.buildSky(kit); this.#kit = null
    const pending = this.#pending
    this.#pending = null
    if (pending && this.#seated && this.#mode === 'room') this.launchOrHome(pending === 'quick')
  }
  private inRoom(s: number) {
    this.#roof = Math.max(0, this.#roof - s / 3)
    this.scenery({ ...ascentAt(0), roof: smooth(0, 1, this.#roof) }, this.#flash)
    this.drawTv({ kind: 'title' })
    this.atHome(s)
    this.#sound.set({ rumble: 0, wind: 0, frost: 0, hum: 0, drive: 0 })
  }
  /** Furniture, the shelf, and whatever is between the cushions. */
  private atHome(s: number) {
    const sky = this.#sky, { toast } = this.#cosmos, waiting = this.#seated && !!sky && this.#cosmos.ledger.rummage
    this.#built!.gap.setEnabled(waiting)
    if (!sky) return
    sky.extras.update(this.#cosmos, { flying: false, atHome: true, at: this.#flight.at, yaw: 0, clock: this.#clock, still: this.#reduced, near: v => v, rushed: false })
    if (toast) this.#cosmos = { ...this.#cosmos, toast: toast.left > s ? { ...toast, left: toast.left - s } : null }
    const words = !this.#seated ? null : toast ? toast.words : waiting ? 'Something moved between the cushions. ' + (this.#hands ? 'Point at the gap beside you and pull the trigger.' : 'R to reach in.') : null
    if (words === null) return
    sky.card.mesh.setEnabled(true)
    if (words !== this.#drawn.card) { this.#drawn.card = words; drawNote(sky.card.ctx, sky.card.width, sky.card.height, words, null); sky.card.texture.update() }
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
    if (a.done && !(still && still.fade > 0.02 && this.#t < TIMES.arrive + 0.7)) { this.#mode = 'flight'; this.#flight = FIRST_FLIGHT; this.#keys.clear(); this.#cosmos = { ...this.#cosmos, toast: { words: 'Gold lights are people to meet. The pink one is Serendipity: work, upgrades, and a casino on somebody\'s shoulder.', left: 9 } } }
  }
  private fly(s: number) {
    if (this.#cosmos.raiding && this.suitUp()) { this.raiding(s); return }
    const sky = this.#sky!, by = this.steer(), hands = by.thrust || by.turn || by.climb
    if (hands) { this.#auto = false; this.#goal = null; this.#facing = null }
    let steer: Steer = by
    if (this.#auto && this.#goal) {
      const { at, reach, look } = this.#goal, pilot = autopilot(this.#flight, [at[0], at[1] - 1.6, at[2]], reach * 0.75, this.bodies())
      steer = pilot.there ? STILL : pilot
      if (pilot.there) { this.#auto = false; this.#facing = look ?? at; this.#goal = null }
    }
    if (this.#facing) {
      const to = this.#facing, off = wrap(Math.atan2(to[0] - this.#flight.at[0], to[2] - this.#flight.at[2]) - this.#flight.yaw)
      if (Math.abs(off) < 0.04) this.#facing = null
      else steer = { ...STILL, turn: clamp(off * 1.6, -0.7, 0.7) }
    }
    // Nobody is left behind mid-sentence: the couch idles while a card is open, unless it is pushed.
    const talking = this.panel() !== null
    const was = this.#flight.at
    this.#flight = flyStep(this.#flight, steer, s, this.bodies(), this.#host.pace() * speedOf(this.#cosmos.ledger) * (talking ? 0.5 : 1) * (this.#cosmos.burst ? 1.9 : 1))
    // In a comet's tail you go where it goes, and it wanders under you.
    const tail = !talking && !this.#fight && !this.#race && inTail(this.#clock - s, this.#flight.at)
    if (tail) { const { at: to, yaw } = carry(this.#clock - s, s, this.#flight.at, this.#flight.yaw), c = Math.cos(yaw), n = Math.sin(yaw), push = 1.5 * Math.sin(this.#clock * 0.83) * s; this.#flight = { ...this.#flight, at: [to[0] + c * push, to[1] + 0.9 * Math.sin(this.#clock * 1.27) * s, to[2] - n * push], yaw: wrap(yaw) }; if (!this.#reduced) this.#host.haptic(0.08, 30) }
    const at = this.#flight.at
    if (this.#fight) this.fighting(s, was)
    else if (this.#race) this.racing(s)
    else if (!this.#cosmos.menu && this.#cosmos.visitor?.stage !== 'here') {
      const before = this.#trip.open?.id
      const met = approach(this.#trip, at)
      // The autopilot does not stop for everyone it passes.
      if (!met.open || before || !this.#auto || !this.#goal?.look || this.#goal.look === encounter(met.open.id)!.at) this.#trip = met
      if (this.#trip.open && this.#trip.open.id !== before) { if (this.#auto) this.#facing = encounter(this.#trip.open.id)!.at; this.#auto = false; this.#goal = null; this.#sound.meet(); this.#host.haptic(0.4, 80) }
    }
    this.happen(s, at, by.thrust > 0.5, tail)
    this.solarAt(at, this.#flight.yaw, 1)
    this.scenery({ ...ascentAt(TIMES.arrive), done: true }, this.#flash, true)
    this.meetings()
    this.#sound.set({ rumble: 0, wind: 0, frost: 0, hum: 1, drive: clamp(Math.abs(this.#flight.speed) / 17) * 0.7 })
    sky.film.uOffset = (this.#clock * 0.004) % 1
  }
  /** Visitors, places, mining and scanning. */
  private happen(s: number, at: Vec3, fleeing: boolean, tail: boolean) {
    const { cosmos, happened } = stepCosmos(this.#cosmos, { at, busy: this.#trip.open !== null || this.#race !== null || this.#fight !== null, using: this.#using || this.#keys.has('KeyF'), seconds: s, luck: Math.random, bound: this.#auto ? this.#goal?.look : null, tail })
    this.#cosmos = cosmos
    for (const what of happened) {
      if (what === 'coming') this.#sound.notes(cosmos.visitor && visit(cosmos.visitor.id)!.craft === 'cruiser' ? [660, 520, 660, 520] : [330, 392], 0.16, 0.5)
      else if (what === 'arrived' || what === 'place') {
        this.#sound.meet(); this.#host.haptic(0.4, 80)
        // The autopilot sees a landing through; a visitor makes it wait.
        const at = what === 'place' && cosmos.where ? place(cosmos.where)! : null
        if (!at || this.#goal?.look !== at.at) { this.#auto = false; this.#goal = null; if (at) this.#facing = at.at }
      }
      else if (what === 'fight') this.openFire()
      else if (what === 'tuned') { this.#sound.notes([880, 0, 880, 0, 1174.7, 1568], 0.1, 0.4); this.#host.haptic(0.6, 90) }
      else if (what === 'surf') { this.#auto = false; this.#goal = null; this.#facing = null; this.#sound.notes([392, 523.3, 659.3, 784, 1046.5], 0.06, 0.8) }
      else if (what === 'ice') { this.#sound.notes([1568, 2093], 0.05, 0.4); this.#host.haptic(0.4, 40) }
      else if (what === 'full') this.#sound.notes([262, 208], 0.14, 0.4)
      else { this.#sound.notes(what === 'mined' ? [523.3, 784] : [784, 987.8, 1318.5], 0.09, 0.45); this.#host.haptic(0.7, 60) }
    }
    if (happened.length) this.keepNotes()
    // Whoever is flown away from for long enough takes the hint.
    this.#fleeing = fleeing && cosmos.visitor?.stage === 'here' ? this.#fleeing + s : 0
    if (this.#fleeing > 3) { this.#fleeing = 0; this.#cosmos = shakeOff(this.#cosmos) }
  }
  /** A bounty has been found, or has found you: the armrests open. */
  private openFire() {
    const b = bountyOf(this.#cosmos.ledger)
    if (b?.kind !== 'hunt') return
    this.#fight = startFight(b.squadron, this.#flight.at, armsOf(this.#cosmos.ledger).shield, Math.floor(Math.random() * 1e6), [Math.sin(this.#flight.yaw), 0, Math.cos(this.#flight.yaw)])
    this.#auto = false; this.#goal = null; this.#facing = null; this.#hurt = 0
    this.#sound.notes([220, 220, 330, 220], 0.14, 0.7); this.#host.haptic(0.8, 160)
  }
  private fighting(s: number, was: Vec3) {
    const { rate, power } = armsOf(this.#cosmos.ledger), yaw = this.#flight.yaw, c = Math.cos(yaw), n = Math.sin(yaw), at = this.#flight.at, out = (v: Vec3): Vec3 => [v[0] * c + v[2] * n, v[1], v[2] * c - v[0] * n]
    if (!this.#hands) {
      // On the page both follow the mouse, and take turns.
      const camera = this.#scene.activeCamera, held = this.#clicking || this.#keys.has('KeyF')
      if (camera) { const ray = this.#scene.createPickingRay(this.#scene.pointerX, this.#scene.pointerY, Matrix.Identity(), camera), aim = Vector3.TransformNormal(ray.direction, Matrix.Invert(this.#root.getWorldMatrix())); this.#aims = [{ aim, held }, { aim, held }] }
    }
    // Eyes aim, arms shoot: the blaster turns in to meet what is looked at.
    const guns = BLASTERS.map((spot, i): Gun => { const { aim, held } = this.#aims[i] ?? { aim: Vector3.Forward(), held: false }, off = this.#hands ? 70 : 45, from = this.nearby(spot), eyes: Vec3 = [RIDER.x, RIDER.eyes, RIDER.z], to = this.#hands ? out([aim.x, aim.y, aim.z]) : out([eyes[0] + aim.x * off - spot[0], eyes[1] + aim.y * off - spot[1], eyes[2] + aim.z * off - spot[2]]); return { from, aim: unit(to), held } })
    const moving: Vec3 = s > 0 ? [(at[0] - was[0]) / s, (at[1] - was[1]) / s, (at[2] - was[2]) / s] : [0, 0, 0]
    const { fight, struck, at: where } = fightStep(this.#fight!, { couch: [at[0], at[1] + 0.6, at[2]], ahead: [n, 0, c], moving, guns, rate, power, seconds: s })
    this.#fight = fight; this.#guns = guns; this.#hurt = Math.max(0, this.#hurt - s * 2.2)
    let i = 0
    for (const what of struck) {
      if (what === 'fired') { this.#sound.blaster(); this.#host.haptic(0.25, 25) }
      else if (what === 'wave') this.#sound.notes([220, 330], 0.14, 0.6)
      else { this.burst(where[i++]!, what === 'folded' ? 5 : what === 'hurt' ? 2.6 : 1.2); if (what === 'folded') this.#sound.boom(1); if (what === 'hurt') { this.#hurt = 1; this.#sound.boom(0.55); this.#host.haptic(1, 180) } }
    }
    if (!fight.over) return
    this.#fight = null; this.#aims = []
    if (fight.over === 'won') { this.#cosmos = wonFight(this.#cosmos); this.#sound.notes([523.3, 659.3, 784, 1046.5], 0.13, 0.7) }
    else { this.#cosmos = lostFight(this.#cosmos); this.#flash = 1; this.#flight = { ...FIRST_FLIGHT, at: [...place('serendipity')!.berth], yaw: -0.78 }; this.#cosmos = { ...this.#cosmos, shy: 'serendipity' }; this.#sound.notes([392, 330, 262], 0.16, 0.7) }
    this.keepNotes()
  }
  // ----- Missions -----
  /** The place is modelled while the card is put away; true once it can be stepped into. */
  private suitUp(): boolean {
    if (this.#raid) return true
    const id = this.#cosmos.raiding!, kit = this.#raidKit ??= new SkyMeshes(id)
    if (!kit.ready()) return false
    const { bubble } = this.#cosmos.ledger.levels, couch = this.#couch.getChildMeshes(true).find(m => m.name === 'space-couch-couch') as Mesh | undefined
    const light = (name: string, parent: TransformNode, tone: Vec3) => { const mesh = MeshBuilder.CreatePlane('space-couch-' + name, { size: 1 }, this.#scene), m = this.look(name); m.emissiveColor = new Color3(...tone); m.opacityTexture = this.soft(); m.alphaMode = Constants.ALPHA_ADD; m.disableDepthWrite = true; mesh.parent = parent; mesh.material = m; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL; mesh.isPickable = false; mesh.alphaIndex = 5; return mesh }
    this.#raid = new SpaceCouchRaid({ scene: this.#scene, parent: this.#root, couch, mesh: (name, data, parent) => this.mesh(name, data, parent), light }, id, kit, [RIDER.x, this.riderEyes()[1], RIDER.z], 6 + bubble + (this.#cosmos.ledger.house.includes('armchair') ? 1 : 0), Math.floor(Math.random() * 1e6))
    this.#raidKit = null; this.#flash = 1; this.#aims = []; this.#auto = false; this.#goal = null; this.#flight = { ...this.#flight, speed: 0 }
    this.#couch.setEnabled(false); this.#sound.notes([220, 277, 330, 440], 0.13, 0.6); this.#host.haptic(0.6, 120)
    return true
  }
  /** The rider's eyes, from the couch. */
  private riderEyes(): Vec3 { const p = Vector3.TransformCoordinates(this.#eye, Matrix.Invert(this.#root.getWorldMatrix())); return [p.x, p.y, p.z] }
  private raiding(s: number) {
    const raid = this.#raid!, sky = this.#sky!, by = this.steer(), eyes = this.riderEyes(), { rate, power } = armsOf(this.#cosmos.ledger), camera = this.#scene.activeCamera, inverse = Matrix.Invert(this.#root.getWorldMatrix())
    this.scenery({ ...ascentAt(TIMES.arrive), done: true }, this.#flash, true)
    this.#couch.setEnabled(false); sky.solar.setEnabled(false); sky.beam.setEnabled(false); this.#hurt = 0
    let look = Vector3.Forward()
    if (!this.#hands && camera) {
      const held = this.#clicking || this.#keys.has('KeyF'), ray = this.#scene.createPickingRay(this.#scene.pointerX, this.#scene.pointerY, Matrix.Identity(), camera), aim = look = Vector3.TransformNormal(ray.direction, inverse)
      const right = Vector3.TransformNormal(camera.getDirection(Vector3.Right()), inverse), ahead = Vector3.TransformNormal(camera.getDirection(Vector3.Forward()), inverse), from = new Vector3(...eyes).addInPlace(right.scale(FLAT_GUN[0])).addInPlace(ahead.scale(FLAT_GUN[2]))
      from.y += FLAT_GUN[1]
      this.#aims = [{ from, aim: new Vector3(...eyes).addInPlace(aim.scale(11)).subtractInPlace(from).normalize(), held }]
    } else look = this.#aims.find(a => a.held)?.aim ?? this.#aims.find(a => a.from)?.aim ?? look
    const guns = this.#aims.filter(a => a.from).map(({ from, aim, held }) => ({ from: [from!.x, from!.y, from!.z] as Vec3, aim: unit([aim.x, aim.y, aim.z]), held }))
    const push = by.thrust > 0.6, go = push && !this.#pushed
    this.#pushed = push
    const { news, moved } = raid.step(s, { eyes, look: unit([look.x, look.y, look.z]), guns, duck: by.thrust < -0.5 || this.#keys.has('ShiftLeft') || this.#keys.has('KeyC'), go, still: this.#reduced, rate: rate * 0.9, power })
    if (moved) { this.#flash = 1; this.#sound.notes([330, 440], 0.1, 0.4) }
    for (const { what } of news) {
      if (what === 'fired') { this.#sound.blaster(); this.#host.haptic(0.25, 25) }
      else if (what === 'nap') this.#sound.notes([523.3, 440, 349.2], 0.1, 0.5)
      else if (what === 'hurt') { this.#sound.boom(0.5); this.#host.haptic(1, 160) }
      else if (what === 'clear') this.#sound.notes([523.3, 659.3, 784], 0.1, 0.5)
      else if (what === 'boss') this.#sound.notes([220, 220, 330, 220], 0.14, 0.7)
      else if (what === 'mate') this.#sound.notes([392, 330], 0.14, 0.5)
    }
    sky.blasters.forEach((mesh, i) => { const gun = guns[i]; mesh.setEnabled(!!gun); if (!gun) return; const kick = clamp((raid.raid.guns[i] ?? 0) * 6) * 0.04, [x, y, z] = gun.aim; mesh.scaling.setAll(this.#hands ? 0.75 : 0.6); mesh.position.set(gun.from[0] - x * kick, gun.from[1] - y * kick, gun.from[2] - z * kick); mesh.rotation.set(Math.asin(clamp(y, -1, 1)), Math.atan2(x, z) + Math.PI, 0) })
    const { card } = sky
    card.mesh.setEnabled(true); card.mesh.position.copyFromFloats(...raid.dial); card.mesh.scaling.setAll(0.4); card.mesh.rotation.x = 0.75
    const picture = raid.picture(this.#hands), key = 'raid' + JSON.stringify(picture)
    if (key !== this.#drawn.card) { this.#drawn.card = key; drawRaid(card.ctx, card.width, card.height, picture); card.texture.update() }
    this.#sound.set({ rumble: 0, wind: 0.05, frost: 0, hum: 0.25, drive: 0 })
    if (raid.raid.over) { const won = raid.raid.over === 'won'; this.endRaid(won ? wonRaid : cosmos => lostRaid(cosmos)); this.#sound.notes(won ? [523.3, 659.3, 784, 1046.5] : [392, 330, 262], 0.14, 0.7) }
  }
  private leaveRaid() { if (this.#raid?.leave()) this.endRaid(cosmos => lostRaid(cosmos, true)); else this.#sound.click() }
  /** Back on the couch, however it went. */
  private endRaid(then: (cosmos: Cosmos) => Cosmos) {
    this.#raid?.dispose(); this.#raid = null; this.#raidKit?.dispose(); this.#raidKit = null; this.#aims = []; this.#pushed = false; this.#clicking = false; this.#keys.clear()
    this.#cosmos = then(this.#cosmos); this.#flash = 1; this.#couch.setEnabled(true); this.keepNotes()
    const sky = this.#sky
    if (sky) { sky.card.mesh.position.copyFromFloats(...CARD.at); sky.card.mesh.scaling.setAll(1); sky.card.mesh.rotation.x = CARD.tilt; for (const mesh of sky.blasters) { mesh.setEnabled(false); mesh.scaling.setAll(0.8) } }
  }
  #guns: readonly Gun[] = []
  /** A puff of stuffing. */
  private burst(at: Vec3, size: number) { const b = this.#sky!.bursts, puff = b[this.#puffAt++ % b.length]!; puff.age = 0; puff.size = size; puff.mesh.position.copyFromFloats(...at) }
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
    if (d.landed) { this.#mode = 'room'; this.#roof = 0; this.#lidOpen = true; this.#satAt = this.#clock; this.#cosmos = home(this.#cosmos); this.keepNotes(); this.#host.haptic(0.7, 90); this.#sound.notes([523.3, 392], 0.16, 0.6) }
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
    // Out in the city there is an evening round the house already; the blue is above its clouds, and is evening too.
    this.#below = a.above || flying ? null : a.height
    this.#land?.setEnabled(!this.#city); b.door.setEnabled(!this.#street)
    this.shared('blue').emissiveColor.copyFrom(this.#city ? DUSK_BLUE : WHITE); this.shared('cloud').emissiveColor.copyFrom(this.#city ? DUSK_CLOUD : WHITE)
    const blue = a.sky > 0.001 && !flying && (a.above || !this.#city)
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
    this.#set?.looks.couch.emissiveColor.copyFrom(tint)
    sky.frost.setEnabled(cold > 0.03); sky.frost.scaling.set(1, 1, 1); sky.frost.visibility = smooth(0.05, 0.75, cold)
    sky.flakes.setEnabled(cold > 0.05); sky.flakes.visibility = cold; sky.flakes.position.y = -2.4 - (this.#clock * 1.5) % 2
    b.lampshade.position.set(0.004 * a.shake * Math.sin(this.#clock * 71), 0, 0.004 * a.shake * Math.cos(this.#clock * 57))
    this.breathe(cold)
    if (!flying) { sky.beam.setEnabled(false); this.war(false); sky.jobLight.setEnabled(false); for (const id of CRAFT) sky.craft[id].setEnabled(false); sky.card.mesh.setEnabled(false); sky.hoops.setEnabled(false); sky.hoop.setEnabled(false) }
    const kept = new Set<string>(this.#trip.keepsakes)
    if (this.#cosmos.cocoa) kept.add('cocoa')
    for (const [name, mesh] of Object.entries(sky.keep)) mesh.setEnabled(kept.has(name))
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
    const nearby = (offset: Vec3) => this.nearby(offset)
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
    this.others(flying)
    sky.extras.update(this.#cosmos, { flying, atHome: false, at, yaw, clock: t, still: this.#reduced, near: nearby, rushed: !!this.#fight || this.#cosmos.surf !== null })
    const stray = flying ? hearing(this.#cosmos, at) : null, fight = flying ? this.#fight : null, panel = flying ? this.panel() : null, note = flying && this.#cosmos.raiding ? 'Marjoram hands you something that hums. Bix locks a drawer. One moment.' : flying && !panel && !race && !fight ? prompt(this.#cosmos, at, this.#hands ? 'Hold the trigger' : 'Hold F') ?? (stray ? 'Channel ' + stray.signal.channel + ': ' + (stray.strength < 0.35 ? 'mostly snow' : stray.strength < 0.7 ? 'a voice, under the snow' : 'nearly, nearly') : null) : null
    sky.card.mesh.setEnabled(!!panel || (flying && !!race) || !!fight || note !== null)
    const { ctx, width, height, texture } = sky.card
    if (panel) {
      this.mouseOver()
      const purse = panel.key.startsWith('me') ? undefined : this.#cosmos.ledger.credits + ' cr', key = [panel.key, panel.text, panel.rows.map(r => r.label + (r.note ?? '') + (r.off ? 'x' : '')).join(), JSON.stringify(panel.cards ?? ''), this.#hover, purse].join('|')
      if (key !== this.#drawn.card) { this.#drawn.card = key; drawPanel(ctx, width, height, panel, this.#hover, purse); texture.update() }
    } else if (fight) {
      const now = this.#clock
      if (now - this.#drawn.fightAt > 0.09 || !this.#drawn.card.startsWith('fight')) {
        this.#drawn.fightAt = now; this.#drawn.card = 'fight'
        const c = Math.cos(-yaw), n = Math.sin(-yaw), boss = fight.foes.find(f => f.boss)
        const blips = fight.foes.map(f => { const x = f.at[0] - at[0], z = f.at[2] - at[2]; return { x: x * c + z * n, z: z * c - x * n, boss: f.boss } })
        drawFight(ctx, width, height, { left: fight.foes.length, boss: boss ? boss.health / FOE.boss : null, shield: fight.shield, most: fight.most, blips, hurt: this.#hurt > 0.1, how: this.#hands ? 'a trigger for each arm' : bindings.words('couch', 'mouse, or hold F') }); texture.update()
      }
    } else if (flying && race) {
      const ahead = race.hoop >= Math.floor(race.rival), key = 'race' + race.hoop + ahead
      if (key !== this.#drawn.card) { this.#drawn.card = key; drawRace(ctx, width, height, { hoop: race.hoop, of: HOOPS.length, ahead }); texture.update() }
    } else if (note !== null) {
      const work = this.#cosmos.toast ? null : this.#cosmos.work, tuning = stray && note.startsWith('Channel ' + stray.signal.channel + ':') && !this.#cosmos.toast ? stray.strength : null, done = work ? Math.round(work.done * 16) / 16 : tuning === null ? null : Math.round(tuning * 24) / 24, key = 'note' + note + done
      if (key !== this.#drawn.card) { this.#drawn.card = key; drawNote(ctx, width, height, note, done); texture.update() }
    }
  }
  /** Ione's eyes, minerals, creatures, and whoever is alongside. */
  /** Bounties: what is lost, what is loaded, and whoever is shooting. */
  private war(flying: boolean) {
    const sky = this.#sky!, fight = flying ? this.#fight : null, t = this.#clock, b = bountyOf(this.#cosmos.ledger), { stage, crates } = this.#cosmos.ledger.bounty, at = this.#flight.at
    const target = bountyTarget(this.#cosmos.ledger), far = target ? Math.hypot(...target.at.map((v, i) => v - at[i]!)) : 0
    sky.bountyLight.setEnabled(flying && !!target && !fight && far > target.reach)
    if (target) { sky.bountyLight.position.set(target.at[0], target.at[1] + 9, target.at[2]); sky.bountyLight.scaling.setAll(clamp(far * 0.055, 2, 11) * (0.7 + 0.3 * Math.sin(t * 5))) }
    sky.crates.setEnabled(crates > 0); sky.crates.scaling.setAll(crates > 20 ? 1.7 : crates > 8 ? 1.35 : 1)
    for (const [id, mesh] of Object.entries(sky.things)) {
      const on = b?.kind === 'fetch' && b.thing === id
      if (!on || (!stage && far > 130)) { mesh.setEnabled(false); continue }
      // Hooked, it comes along behind like a kite.
      if (stage) this.ease(mesh, this.nearby([-4.6, 1.1 + 0.3 * Math.sin(t * 0.9), 2.4]), this.#flight.yaw + Math.PI + 0.5 * Math.sin(t * 0.5), 0.8)
      else { mesh.setEnabled(true); mesh.position.set(b.at[0], b.at[1] + 0.2 * Math.sin(t), b.at[2]); mesh.rotation.y = t * 0.35 }
    }
    const show = (pool: readonly (Mesh | InstancedMesh)[], list: readonly { at: Vec3; going: Vec3 }[], turned: number) => pool.forEach((mesh, i) => { const it = list[i]; mesh.setEnabled(!!it); if (!it) return; mesh.position.copyFromFloats(...it.at); mesh.rotation.set(turned * -Math.asin(clamp(it.going[1] / (Math.hypot(...it.going) || 1), -1, 1)), Math.atan2(it.going[0], it.going[2]) + (turned < 0 ? Math.PI : 0), 0) })
    const small = fight?.foes.filter(f => !f.boss) ?? [], big = fight?.foes.find(f => f.boss)
    show(sky.recliners, small, -1); show(sky.shots, fight?.shots ?? [], 1); show(sky.bolts, fight?.bolts ?? [], 1)
    small.forEach((foe, i) => { const mesh = sky.recliners[i]; if (mesh) { mesh.rotation.z = foe.side * (foe.run === 'out' ? 0.5 : 0.18) + foe.hit * 0.4 * Math.sin(t * 60); mesh.scaling.setAll(1 + 0.12 * foe.hit) } })
    sky.boss.setEnabled(!!big)
    if (big) { sky.boss.position.copyFromFloats(...big.at); sky.boss.rotation.set(0, Math.atan2(big.at[0] - at[0], big.at[2] - at[2]), 0.04 * Math.sin(t * 1.3) + big.hit * 0.05 * Math.sin(t * 60)) }
    sky.blasters.forEach((mesh, i) => {
      mesh.setEnabled(!!fight); const gun = this.#guns[i]
      if (!fight || !gun) return
      const c = Math.cos(-this.#flight.yaw), n = Math.sin(-this.#flight.yaw), [x, y, z] = [gun.aim[0] * c + gun.aim[2] * n, gun.aim[1], gun.aim[2] * c - gun.aim[0] * n], kick = clamp((fight.guns[i] ?? 0) * 6) * 0.05
      mesh.rotation.set(Math.asin(clamp(y, -1, 1)), Math.atan2(x, z) + Math.PI, 0)
      mesh.position.set(BLASTERS[i]![0] - x * kick, BLASTERS[i]![1] - y * kick, BLASTERS[i]![2] - z * kick)
    })
    const s = clamp(this.#scene.getEngine().getDeltaTime() / 1000, 0, 0.25)
    for (const puff of sky.bursts) { puff.age += s; const on = puff.age < 0.6 && flying; puff.mesh.setEnabled(on); if (on) { const k = puff.age / 0.6; puff.mesh.scaling.setAll(puff.size * (0.4 + 1.8 * Math.sqrt(k))); puff.mesh.visibility = 1 - k } }
  }
  private others(flying: boolean) {
    const sky = this.#sky!, { ledger, mined, visitor, work } = this.#cosmos, at = this.#flight.at, t = this.#clock, move = this.#reduced ? 0 : 1
    const away = (to: Vec3) => Math.hypot(at[0] - to[0], at[1] - to[1], at[2] - to[2])
    const words = has(ledger, 'sign') ? 'SERENDIPITY' : 'SERENDIPIT'
    if (words !== this.#drawn.sign) { this.#drawn.sign = words; drawSign(sky.sign.ctx, sky.sign.width, sky.sign.height, words, true); sky.sign.texture.update() }
    // Ione watches the couch, as far as eyes go.
    const head: Vec3 = [IONE.at[0] + IONE.head[0], IONE.at[1] + IONE.head[1], IONE.at[2] + IONE.head[2]], look = IONE.yaw + IONE.look, dx = at[0] - head[0], dz = at[2] - head[2]
    const side = clamp(wrap(Math.atan2(-dx, -dz) - look), -0.42, 0.42), rise = clamp(Math.atan2(at[1] - head[1], Math.hypot(dx, dz)), -0.4, 0.25)
    for (const eye of sky.eyes) { eye.rotation.y += (side - eye.rotation.y) * 0.08; eye.rotation.x += (rise - eye.rotation.x) * 0.08 }
    for (const { p, light } of sky.portLights) { const far = away(p.at); light.setEnabled(flying && far > 40 && !this.#race && !this.#fight); light.scaling.setAll(clamp(far * 0.04, 2, 8) * (0.85 + 0.15 * Math.sin(t * 2 + p.at[0]))) }
    this.war(flying)
    for (const [id, light] of Object.entries(sky.placeLights)) { const far = away(place(id)!.at); light.setEnabled(flying && far > 34 && !this.#race); light.scaling.setAll(clamp(far * 0.05, 2, 12) * (0.85 + 0.15 * Math.sin(t * 2.4))) }
    const job = questTarget(ledger, mined)
    sky.jobLight.setEnabled(flying && !!job && away(job.at) > job.reach)
    if (job) { sky.jobLight.position.set(job.at[0], job.at[1] + 7, job.at[2]); sky.jobLight.scaling.setAll(clamp(away(job.at) * 0.05, 1.5, 10)) }
    for (const { d, rock, glint } of sky.deposits) { const far = away(d.at), here = !mined.includes(d.id) && far < 120; rock.setEnabled(here); glint.setEnabled(here && flying && far < 75); if (here) glint.scaling.setAll((0.7 + far * 0.028) * (0.55 + 0.45 * Math.sin(t * 2.1 + d.turn * 3))) }
    sky.creatures.forEach(({ c, mesh }, i) => {
      const far = away(c.at), near = far < 110
      mesh.setEnabled(near)
      if (!near) return
      mesh.position.y = c.at[1] + 0.12 * Math.sin(t * 1.1 + i) * move
      mesh.rotation.y = toCouchFrom(c.at, at) + 0.35 * Math.sin(t * 0.5 + i * 2) * move
    })
    // Alongside: in from far ahead, and off again the same way.
    const here = flying && visitor ? visit(visitor.id)!.craft : null
    for (const id of CRAFT) if (id !== here) sky.craft[id].setEnabled(false)
    if (here && visitor) {
      const k = visitor.stage === 'coming' ? 1 - smooth(0, COMING, visitor.time) : visitor.stage === 'going' ? smooth(0, GOING, visitor.time) : 0, mesh = sky.craft[here]
      const spot = this.nearby([BERTH[0] + (visitor.stage === 'going' ? -70 : 45) * k, BERTH[1] + 9 * k + 0.12 * Math.sin(t * 1.3) * move, BERTH[2] + 95 * k])
      this.ease(mesh, spot, toCouchFrom(spot, at) + (visitor.stage === 'going' ? Math.PI * smooth(0, 0.25, k) : 0), 0.35)
    }
    // From the armrest to whatever is being worked on.
    const towed = lost(this.#cosmos.towing), tow = flying && towed && !this.#fight ? this.#sky!.extras.towedAt() : null, target = tow && !work ? { at: tow } : flying && work ? work.kind === 'tow' ? lost(work.id) : work.kind === 'tune' ? SIGNALS.find(x => x.id === work.id) : work.kind === 'hook' ? (b => b?.kind === 'fetch' ? { at: b.at } : undefined)(bountyOf(ledger)) : (work.kind === 'mine' ? DEPOSITS : CREATURES).find(x => x.id === work.id) : undefined
    sky.beam.setEnabled(!!target)
    if (target) {
      const yaw = -this.#flight.yaw, c = Math.cos(yaw), s = Math.sin(yaw), p = target.at.map((v, i) => v - at[i]!) as Vec3, from = new Vector3(CONSOLE.launch[0], CONSOLE.launch[1] + 0.15, CONSOLE.launch[2] + 0.45), to = new Vector3(p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s), long = to.subtract(from), far = long.length()
      sky.beam.position.copyFrom(from).addInPlace(to).scaleInPlace(0.5)
      sky.beam.rotation.set(Math.acos(clamp(long.y / far, -1, 1)), Math.atan2(long.x, long.z), 0)
      const fat = 1 + 0.5 * Math.sin(t * 31); sky.beam.scaling.set(fat, far, fat)
      if (work?.kind === 'mine') sky.beamLook.emissiveColor.set(1, 0.7, 0.25); else sky.beamLook.emissiveColor.set(0.35, 1, 0.85)
    }
    const disco = ledger.levels.disco > 0 && flying, glow = sky.skin.emissiveColor
    if (this.#hurt > 0) glow.set(0.8 * this.#hurt, 0.12 * this.#hurt, 0.1 * this.#hurt)
    else if (disco) glow.set(0.16 + 0.16 * Math.sin(t * 2.2), 0.16 + 0.16 * Math.sin(t * 2.2 + 2.1), 0.16 + 0.16 * Math.sin(t * 2.2 + 4.2)); else glow.set(0, 0, 0)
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
    const [label, lit] = this.#mode === 'room' ? [this.#seated ? 'STAND UP' : 'SIT DOWN', false] : this.#mode === 'flight' ? [this.#cosmos.ledger.levels.autopilot ? 'NEXT STOP' : 'AUTOPILOT?', this.#auto] : ['SKIP AHEAD', false]
    if (label + lit !== this.#drawn.side) { this.#drawn.side = label + lit; drawSideButton(b.side.ctx, b.side.width, b.side.height, label as string, lit as boolean); b.side.texture.update() }
    let view: DashView = { kind: 'ready' }, key = 'ready'
    if (this.#mode === 'flight' || this.#mode === 'homeward') {
      if (this.#clock - this.#drawn.dashAt < 0.25 && this.#drawn.dash.startsWith('map')) return
      view = { kind: 'map', flight: this.#flight, trip: this.#trip, auto: this.#auto, credits: this.#cosmos.ledger.credits, marks: this.marks(), goal: this.#auto ? this.#goal?.at ?? null : null }; key = 'map' + this.#clock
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
    const next = { couchMode: this.#mode, couchSeated: String(this.#seated), couchLid: this.#lid > 0.99 ? 'open' : this.#lid < 0.01 ? 'shut' : 'moving', couchMeeting: this.#trip.open ? this.#trip.open.id + (this.#trip.open.said === null ? '' : ':said') : '', couchMet: this.#trip.met.join(','), couchPanel: this.panel()?.key ?? '', couchCredits: String(this.#cosmos.ledger.credits), couchHold: carried(this.#cosmos.ledger) + '/' + holdRoom(this.#cosmos.ledger), couchJob: this.#cosmos.ledger.quests.active ?? '', couchFight: this.#fight ? this.#fight.foes.length + ':' + this.#fight.shield : '', couchRaid: this.#raid ? [this.#raid.raid.arena.id, this.#raid.raid.stage, this.#raid.raid.health].join(':') : '', couchTowing: this.#cosmos.towing ?? '', couchHouse: this.#cosmos.ledger.house.join(), couchRummage: String(this.#cosmos.ledger.rummage), couchSurf: this.#cosmos.surf ? String(this.#cosmos.surf.ice) : '', couchBounty: this.#cosmos.ledger.bounty.taken === null ? '' : (bountyOf(this.#cosmos.ledger)?.kind ?? '') + ':' + this.#cosmos.ledger.bounty.stage, couchVisitor: this.#cosmos.visitor ? this.#cosmos.visitor.id + ':' + this.#cosmos.visitor.stage : '', couchAt: this.#mode === 'flight' ? f.map(v => v.toFixed(1)).join(',') : '' }
    for (const [key, value] of Object.entries(next)) if (d[key] !== value) d[key] = value
  }

  dispose() {
    this.#canvas.removeEventListener('keydown', this.#keyDown); this.#canvas.removeEventListener('keyup', this.#keyUp); window.removeEventListener('blur', this.#letGo); this.#canvas.removeEventListener('pointerdown', this.#mouseDown); window.removeEventListener('pointerup', this.#mouseUp)
    this.#sound.dispose()
    this.#raid?.dispose(); this.#raidKit?.dispose()
    this.#kit?.dispose()
    this.#root.dispose(false, true)
    this.#soft?.dispose()
  }
}
/** The hall's side of the doorway. */
const HALL_DOOR = couchPoint([0, 0, 0]).map((v, i) => i === 2 ? v - COUCH_SPACE.away : v) as Vec3
const WITH_ZERO = [...BODIES, ZERO_BODY]
const WHITE = Color3.White(), DUSK_BLUE = new Color3(0.86, 0.56, 0.84), DUSK_CLOUD = new Color3(1, 0.8, 0.9)
const CLEAR = { space: new Color4(0.004, 0.006, 0.02, 1) }
const toCouchFrom = (from: Vec3, at: Vec3) => Math.atan2(from[0] - at[0], from[2] - at[2])
/** Where someone arrives through the hall's doorway: this far in. */
export const COUCH_ENTRY_DEPTH = ENTRY_Z

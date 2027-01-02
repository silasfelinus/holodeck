// The Velvet Crypt (Conductor holodeck t-184): the glam club from the Monstrique story, and the
// stage of its women. Where everything stands is packages/velvet-crypt; the room itself is modelled
// and lit by tools/velvet-crypt-set and kept with Kind Robots. Whoever is on sings and dances to the
// one shared player through packages/choreography/band.ts. A woman of the band comes on once she has a
// model of her own; until then a sister keeps her place, at her microphone and with her moves. Until
// the room is here, or if it never comes, plain walls and a bare stage stand in for it.
import { Color3, Constants, FresnelParameters, Mesh, MeshBuilder, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AssetContainer, PBRMaterial, Ray, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { BUILD, Band, STAND_MIC } from '../../../packages/choreography/index.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { VELVET_CRYPT } from '../../../packages/velvet-crypt/effect.ts'
import { ARRIVAL, BALL, DOOR, JUKEBOX_SPOT, SPOTS, STAGE, atDoor, floorStrip, solids, sparkAt } from '../../../packages/velvet-crypt/plan.ts'
import type { Spot, Vec3 } from '../../../packages/velvet-crypt/plan.ts'
import { BandFigure, micMetal, standingMic } from './bandFigure'
import type { CompanionFigures } from './companionFigures'
import { lazyRoomSet } from './roomSet'
import { CRYPT_SPACE } from './spaceLayout'

export const CRYPT_SET = 'velvet-crypt', BAND_SET = 'monstrique-stage'
/** The room's picture is painted darker than it is shown, so that light can go past white. */
const BRIGHT = 1.9
const SPARKS = 72
/** How far off a sister on the stage still moves: the whole room. */
const AWAKE = 20
type Load = 'not yet' | 'coming' | 'here' | 'failed'

export class VelvetCrypt {
  readonly floor: Mesh
  /** Where the jukebox stands in here. */
  readonly jukebox = { position: this.point(JUKEBOX_SPOT.at), yaw: JUKEBOX_SPOT.yaw }
  private readonly root: TransformNode
  private readonly stage: TransformNode
  private readonly walls: Mesh[] = []
  private readonly plain: StandardMaterial
  private readonly made: (Mesh | StandardMaterial | Texture)[] = []
  private readonly roomFile = lazyRoomSet(CRYPT_SET)
  private readonly bandFile = lazyRoomSet(BAND_SET)
  private room: { container: AssetContainer; house: StandardMaterial; curtain: StandardMaterial; glow: StandardMaterial; ball: Mesh | null; beams: Mesh; beamLook: StandardMaterial; sparks: Mesh; sparkLook: StandardMaterial } | null = null
  private figures: (BandFigure | null)[] = SPOTS.map(() => null)
  private shadows: Mesh[] = []
  /** A sister sings at a stand: nothing in her hand has to follow it. */
  private band = new Band(SPOTS.map(({ who, look }) => look ? { who } : { who, job: STAND_MIC }))
  /** The microphones of whoever has no model yet, and whom each was put up for. */
  private readonly stands: { mark: TransformNode; mic: Mesh | null; for: string }[] = []
  private readonly metal: StandardMaterial
  private loading: Load = 'not yet'
  private away: (() => void) | null = null
  private turn = 0
  private readonly spark = new Float32Array(SPARKS * 12)
  private readonly ways: Vec3[]
  private readonly under = new Vector3()
  private said = ''

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly host: { leave(): void; calm(): boolean; /** The sisters, and which of them this account has. */ sisters(): { figures: CompanionFigures; here: readonly Spot['by'][] } }) {
    this.root = new TransformNode('velvet-crypt', scene); this.root.position.copyFromFloats(...CRYPT_SPACE.origin)
    this.stage = new TransformNode('velvet-crypt-stage', scene); this.stage.parent = this.root
    this.plain = new StandardMaterial('velvet-crypt-plain', scene)
    this.plain.diffuseColor = Color3.FromHexString('#5a2a72'); this.plain.emissiveColor = Color3.FromHexString('#2a1238'); this.plain.specularColor = Color3.Black()
    // Just under the painted floor, for walking, teleporting and taps.
    this.floor = new Mesh('velvet-crypt-floor', scene)
    const strip = floorStrip(), data = new VertexData()
    data.positions = strip.flatMap(({ x, from, to }) => [x, -0.012, from, x, -0.012, to])
    data.indices = strip.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2])
    data.normals = strip.flatMap(() => [0, 1, 0, 0, 1, 0]); data.applyToMesh(this.floor)
    this.floor.parent = this.root; this.floor.material = this.plain; this.floor.checkCollisions = true
    for (const [i, { at, size, yaw }] of solids().entries()) {
      const wall = MeshBuilder.CreateBox('velvet-crypt-solid-' + i, { width: size[0], height: size[1], depth: size[2] }, scene)
      wall.position.copyFromFloats(...at); wall.rotation.y = yaw ?? 0
      wall.parent = this.root; wall.material = this.plain; wall.checkCollisions = true; wall.isPickable = false
      this.walls.push(wall)
    }
    this.metal = micMetal('velvet-crypt-mics', scene); this.made.push(this.metal)
    for (const [i, { at, yaw }] of SPOTS.entries()) {
      const mark = new TransformNode('velvet-crypt-mark-' + i, scene); mark.parent = this.stage; mark.position.copyFromFloats(...at); mark.rotation.y = Math.PI + yaw
      this.stands.push({ mark, mic: null, for: '' })
    }
    // Evenly round the ball, and only the half that looks down: the vault has flecks of its own.
    this.ways = Array.from({ length: SPARKS }, (_, i) => { const y = -0.06 - 0.88 * ((i + 0.5) / SPARKS) ** 1.3, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.sin(a) * r, y, Math.cos(a) * r] })
    this.dark(true)
  }
  /** A place in the room, in the world. */
  point([x, y, z]: readonly number[]): Vector3 { const [a, b, c] = CRYPT_SPACE.origin; return new Vector3(a + x!, b + y!, c + z!) }
  local({ x, y, z }: Vector3): Vec3 { const [a, b, c] = CRYPT_SPACE.origin; return [x - a, y - b, z - c] }
  arrival(eyes = 1.65): { position: Vec3; target: Vec3; floor: number } {
    const at = this.point(ARRIVAL.at), to = this.point(ARRIVAL.look)
    return { position: [at.x, at.y + eyes, at.z], target: [to.x, to.y, to.z], floor: CRYPT_SPACE.origin[1] }
  }
  /** Nobody is in here: nothing of it is drawn. */
  private dark(on: boolean) { this.root.setEnabled(!on); for (const wall of this.walls) wall.isVisible = !on && !this.room }

  /** Fetches everything, once: on somebody's last steps to its gate, or as they come in. */
  async prepare() {
    if (this.loading === 'coming' || this.loading === 'here') return
    this.loading = 'coming'
    const open = async () => {
      const data = await this.roomFile('crypt.glb')
      if (data && !this.scene.isDisposed) await this.furnish(data)
      return !!this.room
    }
    const call = async ({ who, look, at, yaw }: Spot, i: number) => {
      if (!look || this.figures[i]) return true
      const data = await this.bandFile(look.file)
      if (!data || this.scene.isDisposed) return false
      const figure = await BandFigure.open(this.scene, who, look, data, this.stage)
      if (!figure) return false
      const performer = this.band.performers[i]!
      figure.stand(at, Math.PI + yaw); performer.build = figure.build; figure.give(performer)
      this.figures[i] = figure
      return true
    }
    const all = await Promise.all([open, ...SPOTS.map((spot, i) => () => call(spot, i))].map(job => job().catch(() => false)))
    // What did not come is asked for again the next time somebody is on their way.
    this.loading = all.every(Boolean) ? 'here' : 'failed'
  }

  private async furnish(data: ArrayBuffer) {
    if (this.room) return
    const { scene, root } = this, container = await LoadAssetContainerAsync(new Uint8Array(data), scene, { pluginExtension: '.glb', name: 'velvet-crypt', pluginOptions: { gltf: { useSRGBBuffers: false } } })
    const from = container.meshes.find(mesh => mesh.material)?.material as PBRMaterial | undefined, picture = from?.albedoTexture as Texture | undefined
    if (!picture) { container.dispose(); return }
    picture.anisotropicFilteringLevel = 8
    // Its light is in its corners already: the same picture, shown as bright as each part of it wants to be.
    const look = (name: string) => {
      const made = new StandardMaterial('velvet-crypt-' + name, scene)
      made.disableLighting = true; made.emissiveColor = Color3.White(); made.diffuseColor = Color3.White(); made.specularColor = Color3.Black(); made.diffuseTexture = picture
      this.made.push(made)
      return made
    }
    const house = look('house'), curtain = look('curtain'), glow = look('glow')
    // One picture has one strength, so the two that the music moves dim their own white instead. The room holds still.
    picture.level = BRIGHT
    let ball: Mesh | null = null
    for (const mesh of container.meshes) {
      mesh.isPickable = false; mesh.checkCollisions = false
      if (!mesh.getTotalVertices()) continue
      mesh.hasVertexAlpha = false
      mesh.material = mesh.name === 'glow' ? glow : mesh.name === 'curtain' ? curtain : house
      if (mesh.name === 'ball') { ball = mesh as Mesh; ball.rotationQuaternion = null } else { mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true }
    }
    for (const old of container.materials) old.dispose(false, false)
    container.materials.length = 0
    container.addAllToScene(); container.rootNodes[0]!.parent = root
    for (const mesh of container.meshes) if (mesh !== ball && mesh.getTotalVertices()) { mesh.unfreezeWorldMatrix(); mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix() }
    const light = (name: string) => {
      const made = look(name); made.diffuseTexture = null; made.alphaMode = Constants.ALPHA_ADD; made.alpha = 0.99; made.disableDepthWrite = true; made.backFaceCulling = false
      return made
    }
    const beamLook = light('beams'), sparkLook = light('sparks')
    beamLook.backFaceCulling = true
    // The edge of a beam fades out, whichever side it is seen from.
    beamLook.opacityFresnelParameters = new FresnelParameters({ bias: 0.02, power: 1.6, leftColor: Color3.Black(), rightColor: Color3.White() })
    this.room = { container, house, curtain, glow, ball, beams: this.beams(beamLook), beamLook, sparks: this.sparks(sparkLook), sparkLook }
    this.dark(!this.root.isEnabled())
  }

  /** Two beams from the vault to where each of them stands, paler toward the floor. */
  private beams(look: StandardMaterial): Mesh {
    const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [], sides = 28
    for (const { at: [x, y, z] } of SPOTS) {
      const from = new Vector3(x * 2.1, 5.6, 1.2), to = new Vector3(x, y, z), way = to.subtract(from).normalize(), side = Vector3.Cross(way, Vector3.Right()).normalize(), other = Vector3.Cross(way, side), long = Vector3.Distance(from, to)
      const tone = x < 0 ? [1, 0.82, 0.5] : [1, 0.55, 0.92]
      const first = positions.length / 3
      for (const [t, strong] of [[0.02, 0.9], [0.35, 0.5], [0.7, 0.2], [0.97, 0]] as const) for (let k = 0; k <= sides; k++) {
        const a = k / sides * 2 * Math.PI, out = side.scale(Math.cos(a)).addInPlace(other.scale(Math.sin(a))), p = from.add(way.scale(long * t)).addInPlace(out.scale(0.07 + 0.72 * t))
        positions.push(p.x, p.y, p.z); normals.push(out.x, out.y, out.z); colors.push(tone[0]! * strong, tone[1]! * strong, tone[2]! * strong, 1)
      }
      for (let r = 0; r < 3; r++) for (let k = 0; k < sides; k++) { const a = first + r * (sides + 1) + k, b = a + sides + 1; indices.push(a, a + 1, b + 1, a, b + 1, b) }
    }
    return this.sheet('velvet-crypt-beams', look, positions, normals, colors, indices)
  }
  /** What the ball throws round the room: one mesh of small squares, put where its light lands every frame. */
  private sparks(look: StandardMaterial): Mesh {
    const tones = [[1, 0.95, 1], [1, 0.72, 0.95], [0.78, 0.82, 1], [1, 0.88, 0.62]], colors = Array.from({ length: SPARKS }, (_, i) => Array.from({ length: 4 }, () => [...tones[i % 4]!, 1]).flat()).flat()
    const mesh = this.sheet('velvet-crypt-sparks', look, [...this.spark], Array.from({ length: SPARKS * 4 }, () => [0, 1, 0]).flat(), colors, Array.from({ length: SPARKS }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat(), true)
    return mesh
  }
  private sheet(name: string, look: StandardMaterial, positions: number[], normals: number[], colors: number[], indices: number[], moves = false) {
    const mesh = new Mesh(name, this.scene), data = new VertexData()
    data.positions = positions; data.normals = normals; data.colors = colors; data.indices = indices; data.applyToMesh(mesh, moves)
    mesh.parent = this.root; mesh.material = look; mesh.isPickable = false; mesh.hasVertexAlpha = false; mesh.alwaysSelectAsActiveMesh = true
    this.made.push(mesh)
    return mesh
  }
  private shade(i: number): Mesh {
    let look = this.shadows[0]?.material as StandardMaterial | undefined
    if (!look) { look = new StandardMaterial('velvet-crypt-shadow', this.scene); look.disableLighting = true; look.diffuseColor = look.specularColor = Color3.Black(); look.emissiveColor = Color3.FromHexString('#1a0420'); look.alpha = 0.99; look.disableDepthWrite = true; this.made.push(look) }
    const mesh = MeshBuilder.CreateDisc('velvet-crypt-shadow-' + i, { radius: 0.42, tessellation: 24 }, this.scene), count = mesh.getTotalVertices()
    // Dark in the middle and nothing at the rim.
    const at = mesh.getVerticesData(VertexBuffer.PositionKind)!, colors = new Float32Array(count * 4)
    for (let v = 0; v < count; v++) colors.set([1, 1, 1, Math.hypot(at[v * 3]!, at[v * 3 + 1]!) < 0.1 ? 0.62 : 0], v * 4)
    mesh.setVerticesData(VertexBuffer.ColorKind, colors); mesh.hasVertexAlpha = true
    mesh.rotation.x = Math.PI / 2; mesh.parent = this.stage; mesh.material = look; mesh.isPickable = false
    return this.shadows[i] = mesh
  }
  /** A sister in the place of somebody who has no model yet. Her microphone waits there even while she does not. */
  private sister({ by, look, at: [x, y, z], yaw }: Spot, i: number, much: number): boolean {
    const { figures, here } = this.host.sisters(), stand = this.stands[i]!, performer = this.band.performers[i]!
    // Somebody whose own model did not come holds what is hers, and not this.
    if (look) return false
    const ready = here.includes(by) && figures.ready(by), { size } = figures.build(by), key = ready ? by + size : 'nobody'
    if (stand.for !== key) {
      performer.build = (ready ? figures.frame(by) : null) ?? BUILD
      stand.mic?.dispose(); stand.mic = standingMic('velvet-crypt-mic-' + i, this.scene, performer.build, this.metal, stand.mark); stand.mic.scaling.setAll(ready ? size : 1); stand.for = key
    }
    const at = this.point([x, y, z])
    figures.station(by, ready ? { x: at.x, y: at.y, z: at.z, yaw: Math.PI + yaw, pose: performer.pose, held: performer.hands, much, awake: AWAKE } : 'away')
    this.under.copyFromFloats(x, y, z)
    return ready
  }

  /** Once a frame. `on` while somebody is in here. */
  update(on: boolean, rack: EffectRack, eyes: Vector3 | undefined, deltaMs: number) {
    if (on !== !!this.away) {
      this.dark(!on)
      if (on) { void this.prepare(); this.away = rack.mount(VELVET_CRYPT, ({ sound, profile, values, deltaMs: ms }) => { this.band.settings.intensity = profile.strength; this.band.update(sound, profile.reacting, ms); this.lit(values) }) }
      else { this.away!(); this.away = null; for (const { by } of SPOTS) this.host.sisters().figures.station(by, null); delete this.canvas.dataset.velvetCrypt; this.said = '' }
    }
    if (!on) return
    const seconds = Math.min(100, Math.max(0, deltaMs)) / 1000, much = this.band.dancing
    const onStage = SPOTS.map((spot, i) => {
      const figure = this.figures[i], performer = this.band.performers[i]!
      if (!figure && !this.sister(spot, i, much)) { this.shadows[i]?.setEnabled(false); return false }
      if (figure) { figure.show(performer, much, seconds, eyes); figure.over(this.under) }
      const shadow = this.shadows[i] ?? this.shade(i)
      shadow.setEnabled(true); shadow.position.copyFromFloats(this.under.x, STAGE.high + 0.006 + i * 0.001, this.under.z)
      return true
    })
    if (this.room) {
      if (!this.host.calm()) this.turn += seconds * 0.16
      if (this.room.ball) this.room.ball.rotation.y = this.turn
      this.cast()
    }
    const said = JSON.stringify({ room: this.room ? 'here' : this.loading, band: SPOTS.map(({ who, by }, i) => (this.figures[i] ? who : by) + ':' + (!onStage[i] ? 'away' : much > 0.5 ? 'performing' : 'waiting')) })
    if (said !== this.said) { this.said = said; this.canvas.dataset.velvetCrypt = said }
  }
  private lit({ bulbs, curtain, beams, sparks }: { bulbs: number; curtain: number; beams: number; sparks: number }) {
    if (!this.room) return
    // Lamps are painted as they are: their white is taken back to what the picture holds.
    const { glow, curtain: cloth, beamLook, sparkLook } = this.room
    glow.emissiveColor.setAll(bulbs / BRIGHT); cloth.emissiveColor.setAll(curtain); beamLook.emissiveColor.setAll(beams); sparkLook.emissiveColor.setAll(sparks)
  }
  /** Where every spark has got to. */
  private cast() {
    const sin = Math.sin(this.turn), cos = Math.cos(this.turn), { spark } = this
    this.ways.forEach(([x, y, z], i) => {
      const hit = sparkAt([x * cos + z * sin, y, z * cos - x * sin])
      if (!hit) { spark.fill(0, i * 12, i * 12 + 12); return }
      const { at, face } = hit, far = Math.hypot(at[0] - BALL.at[0], at[1] - BALL.at[1], at[2] - BALL.at[2]), size = 0.022 + far * 0.007
      // Two ways along the wall it lies on.
      const lean = i * 0.7 + this.turn, c = Math.cos(lean), s = Math.sin(lean), one: Vec3 = face[0] ? [0, 0, 1] : [1, 0, 0], two: Vec3 = face[1] ? [0, 0, 1] : [0, 1, 0]
      const u = one.map((n, k) => n * c + two[k]! * s), v = one.map((n, k) => two[k]! * c - n * s)
      for (const [k, [a, b]] of ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).entries()) for (let n = 0; n < 3; n++) spark[i * 12 + k * 3 + n] = at[n]! + (u[n]! * a + v[n]! * b) * size
    })
    this.room!.sparks.updateVerticesData(VertexBuffer.PositionKind, spark)
  }

  /** Out by the door with the star, on foot. */
  crossed(here: Vector3): boolean { return atDoor(this.local(here)) }
  /** The same door, pointed at from up to eight metres. */
  press(ray: Ray): boolean {
    const [x, y, z] = this.local(ray.origin), { direction: way } = ray
    if (way.z > -0.05) return false
    const t = (DOOR.at[2] - z) / way.z, px = x + way.x * t, py = y + way.y * t
    if (t < 0 || t > 8 || Math.abs(px - DOOR.at[0]) > DOOR.wide / 2 || py < 0 || py > DOOR.high) return false
    this.host.leave()
    return true
  }
  dispose() {
    this.away?.(); for (const figure of this.figures) figure?.dispose(); for (const { mic } of this.stands) mic?.dispose()
    for (const thing of this.made) thing.dispose()
    for (const mesh of [...this.walls, ...this.shadows, this.floor]) mesh.dispose()
    this.plain.dispose(); this.room?.container.dispose(); this.stage.dispose(); this.root.dispose()
  }
}

// The Slime City room (t-052; owner direction 2026-12-23): a brick drain
// turned card den, with the real game on the slab in the middle and a broken
// wall over the sewer. Its shapes, tiles and light are made in Blender
// (tools/slime-set) and arrive as a checked set; until they do, or if they
// never do, a plain room of the same plan stands in. Everything that moves is
// made here: the curtain in the doorway, drips, puddles, the river, the eyes.
// Local only; nothing here is sent to a room.
import { Color3, Constants, Matrix, Mesh, MeshBuilder, Quaternion, RawTexture2DArray, ShaderMaterial, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AbstractMesh, BaseTexture, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import type { SetFiles } from '../../../packages/hero/nam/pieces.ts'
import { captionLines } from './cinemaLayout'
import type { GameCard, GameSurface, GameTables } from './gameSurface'
import { fetchRoomSet } from './roomSet'
import { SLIME, SLIME_DRIPS, SLIME_PICTURES, SLIME_TABLE, curtainOpen, dripAt, inSlimeCity, slimeSolids } from './slimeCityLayout.ts'
import { CURTAIN, EYE, GLASS, GOO, INKED, OUTLINE, PICTURES, PUDDLE, RIVER } from './slimeShaders'
import { SlimeSound } from './slimeSound'
import { MANHOLE, cutShaft } from '../../../packages/superfamous/manhole.ts'
import type { Cut } from '../../../packages/superfamous/manhole.ts'
import { shaftMesh } from './manholeRide'

type Vec3 = [number, number, number]
/** x, y, z and size. */
type Row = readonly number[]
type Shape = { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] }
const TILE = 1024, LAYERS = 8
const LIME: Vec3 = [0.66, 0.84, 0.12]

/** The game's card on the slab while nobody plays. */
function slabCard(c: CanvasRenderingContext2D, card: GameCard) {
  const w = 1280, h = 800
  c.fillStyle = '#170f1e'; c.fillRect(0, 0, w, h)
  c.fillStyle = '#25112d'; for (let y = 0; y < h; y += 22) for (let x = y / 22 % 2 * 11; x < w; x += 22) { c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill() }
  // Slime from the top edge.
  const drip = (color: string, offset: number, long: number) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(0, 0)
    for (let x = 0; x <= w; x += 8) c.lineTo(x, 34 + offset + long * Math.max(0, Math.sin(x * 0.021 + offset) * Math.sin(x * 0.0083 + 1) + 0.25 * Math.sin(x * 0.07)) ** 1.6)
    c.lineTo(w, 0); c.fill()
  }
  drip('#0d0812', 12, 190); drip('#d5ff22', 0, 185); drip('#8fbf12', -16, 150)
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.save(); c.translate(w / 2, h * 0.47); c.rotate(-0.045)
  c.font = 'italic 900 190px Impact, "Arial Black", sans-serif'
  c.fillStyle = '#ff299e'; c.fillText(card.title.toUpperCase(), 10, 12, w - 160)
  c.lineWidth = 26; c.lineJoin = 'round'; c.strokeStyle = '#0d0812'; c.strokeText(card.title.toUpperCase(), 0, 0, w - 160)
  c.fillStyle = '#d5ff22'; c.fillText(card.title.toUpperCase(), 0, 0, w - 160)
  c.restore()
  c.fillStyle = '#ff299e'; c.fillRect(w * 0.27, h * 0.665, w * 0.46, 92)
  c.fillStyle = '#170f1e'; c.font = 'bold 58px "Arial Narrow", Arial, sans-serif'; c.fillText(card.line.toUpperCase(), w / 2, h * 0.665 + 49, w * 0.43)
  c.fillStyle = '#fff4d9'; c.font = '34px Arial, sans-serif'
  captionLines(card.note, line => c.measureText(line).width, w - 240, 2).forEach((line, i) => c.fillText(line, w / 2, h * 0.86 + i * 44))
}

const lose = (n: number, k: number) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }

export class SlimeRoom {
  /** Stands at the inside of the hall's wall, looking into the room. */
  readonly root: TransformNode
  readonly table: GameSurface
  private readonly inside: TransformNode
  private readonly plain: TransformNode
  private readonly shaders: ShaderMaterial[] = []
  private readonly owned: { dispose(): void }[] = []
  private readonly curtain: ShaderMaterial
  private readonly toRoom = Matrix.Identity()
  private readonly eyes: { mesh: Mesh; matrices: Float32Array; moods: Float32Array; look: Vector3[] }
  private readonly pustules: { mesh: Mesh; matrices: Float32Array }
  private readonly drips: { mesh: Mesh; matrices: Float32Array }
  private readonly puddles: { mesh: Mesh; pools: Float32Array }
  private readonly landed = SLIME_DRIPS.map(() => false)
  private readonly sound = new SlimeSound()
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  /** Where the growth's eyes and pustules came out: the plan says about where, the set exactly. */
  private found: { eyes: readonly Row[]; pustules: readonly Row[] } = { eyes: SLIME.eyes.map(e => [...e.at, e.size]), pustules: SLIME.pustules }
  private open = 0
  private time = 0
  private state: 'waiting' | 'fetching' | 'built' | 'plain' = 'waiting'
  private shown = ''
  private disposed = false

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, games: GameTables, at: Vec3, yaw: number) {
    this.root = new TransformNode('slime-city', scene)
    this.root.position.set(...at)
    this.root.rotation.y = yaw
    this.root.computeWorldMatrix(true)
    this.root.getWorldMatrix().invertToRef(this.toRoom)
    this.inside = new TransformNode('slime-city-inside', scene)
    this.inside.parent = this.root
    this.plain = this.plainRoom()

    // The curtain is all anybody sees of the room from the hall.
    this.curtain = this.shader('curtain', CURTAIN, ['position'], ['open'])
    this.curtain.backFaceCulling = false
    this.curtain.setFloat('open', 0)
    const sheet = MeshBuilder.CreateGround('slime-city-curtain', { width: 2.2, height: 2.9, subdivisionsX: 14, subdivisionsY: 18 }, scene)
    sheet.bakeTransformIntoVertices(Matrix.RotationX(-Math.PI / 2))
    sheet.parent = this.root; sheet.position.set(0, 1.45, -0.13); sheet.material = this.curtain; sheet.isPickable = false

    this.solids()
    this.river()
    this.eyes = this.makeEyes()
    this.pustules = this.goo('pustules', MeshBuilder.CreateSphere('slime-city-pustules', { diameter: 2, segments: 8 }, scene), [0.93, 0.80, 0.26], SLIME.pustules.length)
    const drop = MeshBuilder.CreateSphere('slime-city-drips', { diameter: 2, segments: 8 }, scene), points = drop.getVerticesData(VertexBuffer.PositionKind)!
    // A tail on top.
    for (let i = 0; i < points.length; i += 3) { const y = points[i + 1]!; if (y > 0) { const thin = (1 - y) ** 0.55 * 0.9 + 0.02; points[i]! *= thin; points[i + 2]! *= thin; points[i + 1] = y * 1.9 } }
    drop.setVerticesData(VertexBuffer.PositionKind, points)
    this.drips = this.goo('drips', drop, LIME, SLIME_DRIPS.length)
    this.puddles = this.makePuddles()

    this.table = games.add({ name: 'slime-city-table', game: 'slime-city', width: SLIME_TABLE.width, paint: slabCard })
    this.table.root.parent = this.inside
    this.table.root.position.set(...SLIME_TABLE.position)
    this.table.root.rotation.x = SLIME_TABLE.tilt
    // The way up to the city's alley.
    const [x, z] = MANHOLE.room, shaft = shaftMesh(scene, 'room', this.inside, [x, MANHOLE.drop, z], 0)
    this.owned.push(shaft.material!)
    this.inside.setEnabled(false)
    this.tell()
  }

  private shader(name: string, code: { vertex: string; fragment: string }, attributes: string[], uniforms: string[] = [], samplers: string[] = [], blend = false) {
    const material = new ShaderMaterial('slime-city-' + name, this.scene, { vertexSource: code.vertex, fragmentSource: code.fragment }, {
      attributes, uniforms: ['world', 'viewProjection', 'time', 'eye', 'eyeWorld', 'toRoom', ...uniforms], samplers, needAlphaBlending: blend,
    })
    material.setFloat('time', 0)
    material.setVector3('eye', Vector3.Zero()); material.setVector3('eyeWorld', Vector3.Zero())
    material.setMatrix('toRoom', this.toRoom)
    this.shaders.push(material); this.owned.push(material)
    return material
  }

  /** Walls and furniture as far as feet are concerned: never drawn. */
  private solids() {
    const boxes = slimeSolids().map(({ size, position, yaw }) => {
      const box = MeshBuilder.CreateBox('slime-solid', { width: size[0], height: size[1], depth: size[2] }, this.scene)
      box.position.set(...position); box.rotation.y = yaw ?? 0
      return box
    })
    const solid = Mesh.MergeMeshes(boxes, true, true)!
    solid.name = 'slime-city-solid'
    solid.parent = this.root
    solid.visibility = 0
    solid.checkCollisions = true
    solid.isPickable = false
    solid.freezeWorldMatrix()
  }

  /** The plan in flat boxes, while the real set is on its way or out of reach. */
  private plainRoom() {
    const node = new TransformNode('slime-city-plain', this.scene)
    node.parent = this.inside
    const { half: W, depth: D, arch, table, bar, tanks, tank, sewer, stools } = SLIME, H = 4.4
    const made: Mesh[] = []
    const box = (size: Vec3, at: Vec3, tone: string, tilt = 0) => {
      const mesh = MeshBuilder.CreateBox('slime-plain', { width: size[0], height: size[1], depth: size[2] }, this.scene)
      mesh.position.set(...at); mesh.rotation.x = tilt
      const paint = Color3.FromHexString(tone), normals = mesh.getVerticesData(VertexBuffer.NormalKind)!
      mesh.setVerticesData(VertexBuffer.ColorKind, Array.from({ length: normals.length / 3 }, (_, i) => {
        const k = 0.62 + 0.3 * normals[i * 3 + 1]! + 0.12 * normals[i * 3]!
        return [paint.r * k, paint.g * k, paint.b * k, 1]
      }).flat())
      made.push(mesh)
    }
    box([2 * W, 0.1, D], [0, -0.05, D / 2], '#5b4a78')
    box([2 * W, 0.1, D], [0, H, D / 2], '#3a2145')
    for (const s of [-1, 1]) {
      box([0.2, H, D], [s * (W + 0.1), H / 2, D / 2], '#6a3a5c')
      box([W - SLIME.door.half, H, 0.1], [s * (W + SLIME.door.half) / 2, H / 2, 0], '#5a3050')
      box([W - arch.half, H, 0.4], [s * (W + arch.half) / 2, H / 2, D + 0.1], '#5a3050')
      box([0.3, 8, sewer.end - D], [s * (sewer.half + 0.15), 1.5, (sewer.end + D) / 2], '#2c4a48')
      box([sewer.half - sewer.canal, 1, sewer.end - D], [s * (sewer.half + sewer.canal) / 2, sewer.walk - 0.5, (sewer.end + D) / 2], '#37605a')
    }
    box([2 * SLIME.door.half, H - SLIME.door.height, 0.1], [0, (H + SLIME.door.height) / 2, 0], '#5a3050')
    box([2 * arch.half, arch.sill, 0.5], [0, arch.sill / 2, D + 0.15], '#76506c')
    box([2 * arch.half, H - arch.crown + 0.6, 0.4], [0, H - 0.2, D + 0.1], '#5a3050')
    box([2 * sewer.half, 0.3, sewer.end - D], [0, sewer.crown, (sewer.end + D) / 2], '#22383c')
    box([table.width + 0.22, 0.14, table.width / 1.6 + 0.22], [table.at[0]!, table.at[1]! - 0.09, table.at[2]! + 0.03], '#8a5a40', -table.tilt)
    box([0.5, 0.75, 0.4], [table.at[0]!, 0.37, table.at[2]! + 0.1], '#3a3346')
    box([bar.deep, bar.top, bar.to - bar.from], [bar.x, bar.top / 2, (bar.from + bar.to) / 2], '#7a4a34')
    for (const [x, z] of tanks) box([tank.radius * 1.6, 2.6, tank.radius * 1.6], [x!, 1.3, z!], '#5f8a1c')
    for (const [x, z] of stools) box([0.36, 0.65, 0.36], [x!, 0.33, z!], '#b02a68')
    const mesh = Mesh.MergeMeshes(made, true, true)!
    const whole = VertexData.ExtractFromMesh(mesh), open = cutShaft({ positions: whole.positions!, normals: whole.normals!, colors: whole.colors!, indices: whole.indices! } as Cut, MANHOLE.room, MANHOLE.radius + 0.05, 3)
    if (open.positions !== whole.positions) { const data = new VertexData(); Object.assign(data, open); data.applyToMesh(mesh) }
    mesh.name = 'slime-city-plain'
    mesh.parent = node
    mesh.isPickable = false
    const material = new StandardMaterial('slime-city-plain', this.scene)
    material.disableLighting = true; material.emissiveColor = Color3.White(); material.specularColor = Color3.Black()
    mesh.material = material
    this.owned.push(material)
    return node
  }

  private river() {
    const { sewer, depth } = SLIME, material = this.shader('river', RIVER, ['position'], ['falls'])
    material.setArray3('falls', sewer.outfalls.flatMap(o => [o.side * 3.55, o.z, 0]))
    const mesh = new Mesh('slime-city-river', this.scene), data = new VertexData(), x = sewer.canal + 0.02, y = sewer.water, from = depth + 0.4, to = sewer.end + 1
    data.positions = [-x, y, from, x, y, from, x, y, to, -x, y, to]; data.indices = [0, 1, 2, 0, 2, 3]
    data.applyToMesh(mesh)
    material.backFaceCulling = false
    this.place(mesh, material)
  }
  private place(mesh: Mesh, material: ShaderMaterial) {
    mesh.parent = this.inside
    mesh.material = material
    mesh.isPickable = false
    return mesh
  }

  private makeEyes() {
    const material = this.shader('eyes', EYE, ['position', 'mood'])
    const mesh = this.place(MeshBuilder.CreateSphere('slime-city-eyes', { diameter: 1, segments: 16 }, this.scene), material)
    const matrices = new Float32Array(SLIME.eyes.length * 16), moods = new Float32Array(SLIME.eyes.length * 4)
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
    mesh.thinInstanceRegisterAttribute('mood', 4)
    mesh.thinInstanceSetBuffer('mood', moods, 4, false)
    mesh.alwaysSelectAsActiveMesh = true
    return { mesh, matrices, moods, look: SLIME.eyes.map(() => new Vector3(0.5, 0, -1)) }
  }
  private gooMaterial: ShaderMaterial | null = null
  private get wet() { return this.gooMaterial ??= this.shader('goo', GOO, ['position', 'normal', 'color']) }
  private goo(name: string, mesh: Mesh, tone: Vec3, count: number) {
    mesh.name = 'slime-city-' + name
    mesh.setVerticesData(VertexBuffer.ColorKind, Array.from({ length: mesh.getTotalVertices() }, () => [...tone, 1]).flat())
    this.place(mesh, this.wet)
    const matrices = new Float32Array(count * 16)
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
    mesh.alwaysSelectAsActiveMesh = true
    return { mesh, matrices }
  }
  private makePuddles() {
    const mesh = this.place(MeshBuilder.CreateGround('slime-city-puddles', { width: 1, height: 1 }, this.scene), this.shader('puddles', PUDDLE, ['position', 'pool']))
    const { puddles } = SLIME, matrices = new Float32Array(puddles.length * 16), pools = new Float32Array(puddles.length * 4)
    puddles.forEach(([x, z, r], i) => {
      Matrix.Compose(new Vector3(r! * 2.6, 1, r! * 2.6), Quaternion.Identity(), new Vector3(x!, 0.012 + i * 0.0007, z!)).copyToArray(matrices, i * 16)
      pools.set([r! * 1.3, 99, i, 0], i * 4)
    })
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true)
    mesh.thinInstanceRegisterAttribute('pool', 4)
    mesh.thinInstanceSetBuffer('pool', pools, 4, false)
    mesh.alwaysSelectAsActiveMesh = true
    return { mesh, pools }
  }

  /** Somebody is on their way: at the curtain, or up in the city's alley. */
  prepare() { if (this.state === 'waiting') void this.fetch() }
  private async fetch() {
    this.state = 'fetching'
    let built = false
    try {
      const files = await fetchRoomSet('slime-city')
      if (files && !this.disposed) built = await this.build(files)
    } catch { /* the plain room stays */ }
    if (this.disposed) return
    this.state = built ? 'built' : 'plain'
    if (built) this.plain.setEnabled(false)
  }

  private async build(files: SetFiles) {
    const { scene } = this, bytes = (name: string) => files.get(name)!
    const about = JSON.parse(new TextDecoder().decode(bytes('slime-room.json'))) as { light: number; eyes: Row[]; pustules: Row[] }
    this.found = { eyes: about.eyes, pustules: about.pustules }
    const container = await LoadAssetContainerAsync(new Uint8Array(bytes('slime-room.glb')), scene, { pluginExtension: '.glb', name: 'slime-room.glb' })
    const shapes = new Map<string, { [kind: string]: Float32Array; indices: never } & { indices: Uint32Array }>()
    for (const mesh of container.meshes) {
      const indices = mesh.getIndices()
      if (!indices) continue
      const read = (kind: string) => { const data = mesh.getVerticesData(kind); return data ? Float32Array.from(data) : new Float32Array(0) }
      const positions = read(VertexBuffer.PositionKind), normals = read(VertexBuffer.NormalKind)
      // glTF looks down -z and is right-handed; the room looks up +z. One mirror does both.
      for (let i = 2; i < positions.length; i += 3) { positions[i]! *= -1; normals[i]! *= -1 }
      // The shaft to the city comes down through the vault.
      shapes.set(mesh.name, cutShaft({ positions, normals, uv: read(VertexBuffer.UVKind), uv2: read(VertexBuffer.UV2Kind), color: read(VertexBuffer.ColorKind), indices: Uint32Array.from(indices) } as Cut, MANHOLE.room, MANHOLE.radius + 0.05, 3) as never)
    }
    container.dispose()
    const [tiles, light, pictures] = await Promise.all([this.tiles(bytes('slime-tiles.webp')), this.picture(bytes('slime-light.webp'), false), this.picture(bytes('slime-pictures.webp'), true)])
    if (this.disposed) { tiles.dispose(); light.dispose(); pictures.dispose(); return false }
    this.owned.push(tiles, light, pictures)
    const cast = (name: string, material: ShaderMaterial) => {
      const shape = shapes.get(name) as unknown as Record<'positions' | 'normals' | 'uv' | 'uv2' | 'color', Float32Array> & { indices: Uint32Array } | undefined
      if (!shape) return
      const mesh = new Mesh('slime-city-' + name, scene), data = new VertexData()
      data.positions = shape.positions; data.normals = shape.normals; data.indices = shape.indices
      if (shape.uv.length) data.uvs = shape.uv
      if (shape.uv2.length) data.uvs2 = shape.uv2
      if (shape.color.length) data.colors = shape.color
      data.applyToMesh(mesh)
      this.place(mesh, material)
    }
    for (const name of ['solid', 'flesh']) {
      const inked = this.shader(name, INKED, ['position', 'normal', 'uv', 'uv2', 'color'], ['level', 'flicker', 'living'], ['tiles', 'light'])
      inked.setTexture('tiles', tiles); inked.setTexture('light', light)
      inked.setFloat('level', about.light); inked.setFloat('flicker', 1); inked.setFloat('living', name === 'flesh' ? 1 : 0)
      cast(name, inked)
    }
    const outline = this.shader('ink', OUTLINE, ['position', 'normal', 'uv'])
    // Seen from inside: the far half of a slightly larger shape.
    outline.sideOrientation = Constants.MATERIAL_CounterClockWiseSideOrientation
    cast('ink', outline)
    cast('slime', this.wet)
    const glass = this.shader('glass', GLASS, ['position', 'normal', 'uv', 'color'], [], [], true)
    glass.alphaMode = Constants.ALPHA_COMBINE
    cast('glass', glass)
    const shown = this.shader('pictures', PICTURES, ['position', 'uv', 'color'], [], ['pictures'])
    shown.setTexture('pictures', pictures)
    shown.backFaceCulling = false
    const mesh = new Mesh('slime-city-pictures', scene)
    const shape = pictureShape(), data = new VertexData()
    data.positions = shape.positions; data.uvs = shape.uvs; data.colors = shape.colors; data.indices = shape.indices
    data.applyToMesh(mesh)
    this.place(mesh, shown)
    return true
  }

  private async picture(data: ArrayBuffer, mips: boolean): Promise<Texture> {
    const url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }))
    try {
      return await new Promise((done, fail) => {
        const texture: Texture = new Texture(url, this.scene, { invertY: false, noMipmap: !mips, samplingMode: mips ? Texture.TRILINEAR_SAMPLINGMODE : Texture.BILINEAR_SAMPLINGMODE, mimeType: 'image/webp', onLoad: () => done(texture), onError: () => { texture.dispose(); fail(new Error('picture')) } })
        texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
        texture.anisotropicFilteringLevel = mips ? 4 : 1
      })
    } finally { URL.revokeObjectURL(url) }
  }
  /** The strip of tiles as one texture with a layer for each, a layer a frame. */
  private async tiles(data: ArrayBuffer): Promise<BaseTexture> {
    const strip = await createImageBitmap(new Blob([data], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const canvas = new OffscreenCanvas(TILE, TILE), context = canvas.getContext('2d', { willReadFrequently: true })!
    const all = new Uint8Array(TILE * TILE * 4 * LAYERS)
    for (let i = 0; i < LAYERS; i++) {
      context.drawImage(strip, 0, i * TILE, TILE, TILE, 0, 0, TILE, TILE)
      all.set(context.getImageData(0, 0, TILE, TILE).data, i * TILE * TILE * 4)
      await new Promise(done => setTimeout(done))
    }
    strip.close()
    const texture = new RawTexture2DArray(all, TILE, TILE, LAYERS, Constants.TEXTUREFORMAT_RGBA, this.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
    texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE
    texture.anisotropicFilteringLevel = 4
    return texture
  }

  /** Per frame. `viewer` is where the visitor's eyes are, in the world. */
  update(viewer: Vector3 | undefined, milliseconds: number) {
    const seconds = Math.min(milliseconds, 100) / 1000
    const eye = viewer ? Vector3.TransformCoordinates(viewer, this.toRoom) : new Vector3(0, 0, -99)
    const here: Vec3 = [eye.x, eye.y, eye.z], inside = inSlimeCity(here)
    const near = Math.hypot(eye.x, eye.z)
    if (near < 7.5) this.prepare()
    this.time += seconds * (this.reducedMotion ? 0.35 : 1)
    this.open = curtainOpen(here, this.open, seconds)
    this.curtain.setFloat('open', this.open)
    const show = inside || this.open > 0
    if (this.inside.isEnabled(false) !== show) this.inside.setEnabled(show)
    const table = SLIME.table.at
    this.table.active = inside && Math.hypot(eye.x - table[0]!, eye.z - table[2]!) < 4.2
    this.sealed = inside && eye.z > 1 && this.open === 0
    this.sound.update(inside ? 1 : this.open * Math.max(0, 1 - near / 5), eye.z)
    this.curtain.setFloat('time', this.time)
    if (show) {
      for (const shader of this.shaders) { shader.setFloat('time', this.time); shader.setVector3('eye', eye); if (viewer) shader.setVector3('eyeWorld', viewer) }
      this.animate(eye, seconds)
    }
    this.tell(inside)
  }

  /** The visitor is inside and the curtain hangs: the hall and every other room are out of sight. */
  sealed = false
  readonly beyond = (mesh: AbstractMesh) => {
    const { minimumWorld: low, maximumWorld: high } = mesh.getBoundingInfo().boundingBox
    // Everything of a mesh lies on the hall's side of the wall, going by the corner of its box nearest the room.
    const x = Math.sin(this.root.rotation.y), z = Math.cos(this.root.rotation.y)
    const reach = (x > 0 ? high.x : low.x) * x + (z > 0 ? high.z : low.z) * z - (this.root.position.x * x + this.root.position.z * z)
    return reach < 0.2 && !mesh.isDescendantOf(this.root)
  }

  private readonly m = Matrix.Identity()
  private readonly q = Quaternion.Identity()
  private readonly v = Vector3.Zero()
  private readonly s = Vector3.One()
  private animate(eye: Vector3, seconds: number) {
    const { m, q, v, s, time } = this
    // It watches you. Now and then it looks at the game instead.
    const table = SLIME.table.at
    this.found.eyes.forEach((at, i) => {
      const size = at[3]!
      const bored = lose(i, Math.floor(time / 3.7 + i * 0.37)) > 0.72, dart = Math.floor(time * 0.9 + i * 0.61)
      v.set((bored ? table[0]! : eye.x) - at[0]! + (lose(i, dart) - 0.5) * 0.5, (bored ? table[1]! : eye.y) - at[1]! + (lose(i + 9, dart) - 0.5) * 0.35, (bored ? table[2]! : eye.z) - at[2]!)
      const distance = v.length()
      v.normalize()
      const look = this.eyes.look[i]!
      Vector3.LerpToRef(look, v, 1 - Math.exp(-seconds * 14), look)
      look.normalize()
      Quaternion.FromLookDirectionLHToRef(look, Vector3.UpReadOnly, q)
      s.setAll(size); v.set(at[0]!, at[1]!, at[2]!)
      Matrix.ComposeToRef(s, q, v, m)
      m.copyToArray(this.eyes.matrices, i * 16)
      const beat = (time * (0.21 + 0.05 * i) + lose(i, 3)) % 1, blink = beat < 0.05 ? Math.sin(beat / 0.05 * Math.PI) : 0
      this.eyes.moods.set([Math.max(blink, bored ? 0.32 : 0.1), i, Math.min(1, Math.max(0, 1.6 - distance / 3)), 0], i * 4)
    })
    this.eyes.mesh.thinInstanceBufferUpdated('matrix'); this.eyes.mesh.thinInstanceBufferUpdated('mood')
    // Pustules fill, tremble and go off.
    this.found.pustules.forEach(([x, y, z, r], i) => {
      const t = (time / (7 + 2.3 * i) + lose(i, 1)) % 1
      const full = t < 0.93 ? 0.45 + 0.6 * t + Math.max(0, t - 0.7) * 0.10 * Math.sin(time * 38) : Math.max(0.08, 1.35 * (1 - (t - 0.93) / 0.025))
      s.set(r! * full, r! * full * 0.94, r! * full); v.set(x!, y!, z!)
      Matrix.ComposeToRef(s, Quaternion.Identity(), v, m)
      m.copyToArray(this.pustules.matrices, i * 16)
    })
    this.pustules.mesh.thinInstanceBufferUpdated('matrix')
    const { pools } = this.puddles
    for (let i = 3; i < pools.length; i += 4) pools[i - 2] = 99
    SLIME_DRIPS.forEach((drip, i) => {
      const now = dripAt(drip, time), wide = 0.032 * drip.size * (0.25 + 0.75 * now.swell) * (now.swell ? 1 : 0)
      s.set(wide / Math.sqrt(now.stretch), wide * now.stretch * 1.3, wide / Math.sqrt(now.stretch)); v.set(drip.at[0], now.y, drip.at[2])
      Matrix.ComposeToRef(s, Quaternion.Identity(), v, m)
      m.copyToArray(this.drips.matrices, i * 16)
      if (drip.puddle >= 0) pools[drip.puddle * 4 + 1] = Math.min(pools[drip.puddle * 4 + 1]!, now.landed)
      const down = !now.falling && now.swell === 0
      if (down && !this.landed[i]) this.sound.plop(drip.size, drip.at[0] - eye.x, Math.hypot(drip.at[0] - eye.x, drip.at[2] - eye.z))
      this.landed[i] = down
    })
    this.drips.mesh.thinInstanceBufferUpdated('matrix')
    this.puddles.mesh.thinInstanceBufferUpdated('pool')
  }

  /** For the browser smoke and for support. */
  private tell(inside = false) {
    const text = JSON.stringify({ set: this.state, open: Math.round(this.open * 10) / 10, inside })
    if (text !== this.shown) this.canvas.dataset.slimeCity = this.shown = text
  }

  dispose() {
    this.disposed = true
    this.sound.dispose()
    for (const one of this.owned) one.dispose()
    this.root.dispose()
  }
}

/** Posters, sign and city, each a plane looking into the room. */
function pictureShape(): Shape {
  const shape: Shape = { positions: [], normals: [], uvs: [], colors: [], indices: [] }, { width, height } = SLIME_PICTURES
  const plane = ([x, y, z]: Vec3, yaw: number, wide: number, high: number, [px, py, pw, ph]: readonly [number, number, number, number], colour: Vec3) => {
    const first = shape.positions.length / 3
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      shape.positions.push(x + Math.cos(yaw) * (u - 0.5) * wide, y + (0.5 - v) * high, z - Math.sin(yaw) * (u - 0.5) * wide)
      shape.uvs.push((px + u * pw) / width, (py + v * ph) / height)
      shape.colors.push(...colour, 1)
    }
    shape.indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  SLIME.posters.forEach((p, i) => plane(p.at as Vec3, p.yaw, p.width, p.height, SLIME_PICTURES.poster(i), [i ? 0.78 : 0.7, 0, 0]))
  plane(SLIME.sign.at as Vec3, 0, SLIME.sign.width, SLIME.sign.height, SLIME_PICTURES.sign, [1.12, 1, 0])
  plane([0, 1.5, SLIME.sewer.end + 0.6], 0, 13, 8.12, SLIME_PICTURES.city, [0.92, 0, 1])
  return shape
}

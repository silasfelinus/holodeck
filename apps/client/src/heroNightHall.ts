// Carnegie Hall in the headset, from the same checked files as the Kind Robots
// play page (tools/nam-set makes them; nothing generated is kept here). All of
// it stands still, so everything of one material is cast as one mesh, already
// lit: a vertex keeps how much of each group of lamps reaches it, and the
// shader only turns the groups up and down. No live lamp, no live mirror.
import { Constants, DynamicTexture, MaterialPluginBase, Mesh, StandardMaterial, Texture, TransformNode, VertexBuffer, VertexData } from '@babylonjs/core'
import type { MaterialDefines, Scene, UniformBuffer } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { HALL_DEPTH, RISE_GLSL } from '../../../packages/hero/nam/hall.ts'
import type { HallState } from '../../../packages/hero/nam/hall.ts'
import { STUFF } from '../../../packages/hero/nam/pieces.ts'
import type { SetFiles } from '../../../packages/hero/nam/pieces.ts'

type Vec3 = [number, number, number]
type Row = readonly number[]
type Ctx = CanvasRenderingContext2D
type Part = { stuff: string; positions: Float32Array; normals: Float32Array; uvs: Float32Array; light: Float32Array; indices: Uint32Array }
export type HallLayout = { places: Record<string, Row[]>; seats: Row[]; tiers: Vec3[][] }
export type HallFiles = { parts: Map<string, Part[]>; pictures: Map<string, Texture>; layout: HallLayout }

/** Seats near enough to be worth their buttons. */
const NEAR_SEATS = 10
const CORE = ['hall-house/house', 'hall-tier/tiers', 'hall-arch/arch', 'hall-seat/far']

/** Unpacks what arrived. A piece that will not open is left out, like one that never came. */
export async function openHall(files: SetFiles, scene: Scene): Promise<HallFiles | null> {
  const parts: HallFiles['parts'] = new Map(), pictures: HallFiles['pictures'] = new Map()
  await Promise.all([...files].map(async ([name, data]) => {
    try {
      if (name.endsWith('.glb')) {
        const container = await LoadAssetContainerAsync(new Uint8Array(data), scene, { pluginExtension: '.glb', name })
        for (const mesh of container.meshes) {
          const positions = mesh.getVerticesData(VertexBuffer.PositionKind), normals = mesh.getVerticesData(VertexBuffer.NormalKind)
          const uvs = mesh.getVerticesData(VertexBuffer.UVKind), light = mesh.getVerticesData(VertexBuffer.ColorKind), indices = mesh.getIndices()
          if (!positions || !normals || !uvs || !light || !indices) continue
          // A node of several materials comes as several meshes under it.
          const own = mesh.name.replace(/_primitive\d+$/, ''), key = name.slice(0, -4) + '/' + own
          const part: Part = { stuff: mesh.material?.name ?? 'dark', positions: Float32Array.from(positions), normals: Float32Array.from(normals), uvs: Float32Array.from(uvs), light: Float32Array.from(light), indices: Uint32Array.from(indices) }
          parts.set(key, [...parts.get(key) ?? [], part])
        }
        container.dispose()
      } else if (name.endsWith('-color.webp')) {
        const url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }))
        await new Promise<void>((done, fail) => {
          const texture = new Texture(url, scene, { onLoad: () => { URL.revokeObjectURL(url); pictures.set(name.slice(0, -11), texture); done() }, onError: () => { URL.revokeObjectURL(url); texture.dispose(); fail(new Error(name)) }, mimeType: 'image/webp' })
          texture.anisotropicFilteringLevel = 4
        })
      }
    } catch { /* left out */ }
  }))
  try {
    const layout = JSON.parse(new TextDecoder().decode(files.get('hall-layout.json'))) as HallLayout
    if (CORE.every(key => parts.has(key)) && layout.seats.length) return { parts, pictures, layout }
  } catch { /* no plan, no hall */ }
  for (const picture of pictures.values()) picture.dispose()
  return null
}

/** Many pieces, turned and set down, as one mesh. glTF looks down -z; the headset's rooms look down +z. */
class Cast {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly light: number[] = []
  private readonly indices: number[] = []
  add({ positions, normals, uvs, light, indices }: Part, row: Row | null) {
    const base = this.positions.length / 3
    const [x = 0, y = 0, z = 0, yaw = 0, size = 1] = row ?? [], c = Math.cos(yaw), s = Math.sin(yaw)
    for (let i = 0; i < positions.length / 3; i++) {
      const px = positions[i * 3]! * size, py = positions[i * 3 + 1]! * size, pz = positions[i * 3 + 2]! * size
      const nx = normals[i * 3]!, ny = normals[i * 3 + 1]!, nz = normals[i * 3 + 2]!
      const tx = nx * c + nz * s, tz = -nx * s + nz * c
      this.positions.push(x + px * c + pz * s, y + py, -(z - px * s + pz * c))
      this.normals.push(tx, ny, -tz)
      // A loose thing has only its own shade on it: light it from above and behind the player, once.
      const turn = row ? Math.sqrt(0.45 + 0.75 * Math.max(0, tx * 0.15 + ny * 0.85 + tz * 0.5)) : 1
      for (let k = 0; k < 4; k++) this.light.push(light[i * 4 + k]! * (row ? row[5 + k]! * turn : 1))
    }
    this.uvs.push(...uvs)
    // Mirrored, and read by a left-handed engine: the same way round again.
    for (const index of indices) this.indices.push(base + index)
  }
  mesh(name: string, scene: Scene, parent: TransformNode, layer: number) {
    const data = new VertexData()
    data.positions = this.positions; data.normals = this.normals; data.uvs = this.uvs; data.indices = this.indices
    const mesh = new Mesh(name, scene)
    data.applyToMesh(mesh)
    mesh.setVerticesData('lit', this.light, false, 4)
    mesh.parent = parent
    mesh.isPickable = false
    mesh.layerMask = layer
    return mesh
  }
  get triangles() { return this.indices.length / 3 }
}

type Lamps = { power: [number, number, number, number]; tones: [Vec3, Vec3, Vec3, Vec3]; bank: number; rise: number; dim: number }

/** Teaches a plain unlit material about the lamps. */
class LampLight extends MaterialPluginBase {
  constructor(material: StandardMaterial, private readonly lamps: Lamps, private readonly metal: number, private readonly glow: number, private readonly ring: { value: number }) {
    super(material, 'LampLight', 200, { LAMPLIGHT: true })
    this._enable(true)
  }
  override getClassName() { return 'LampLight' }
  override prepareDefines(defines: MaterialDefines) { (defines as MaterialDefines & { LAMPLIGHT: boolean }).LAMPLIGHT = true }
  override getAttributes(attributes: string[]) { attributes.push('lit') }
  override getUniforms() {
    return {
      ubo: [{ name: 'lampPower', size: 4, type: 'vec4' }, ...[0, 1, 2, 3].map(i => ({ name: 'lampTone' + i, size: 4, type: 'vec4' })), { name: 'lampSet', size: 4, type: 'vec4' }, { name: 'lampStuff', size: 4, type: 'vec4' }],
      vertex: 'uniform vec4 lampSet;',
      fragment: 'uniform vec4 lampPower; uniform vec4 lampTone0; uniform vec4 lampTone1; uniform vec4 lampTone2; uniform vec4 lampTone3; uniform vec4 lampSet; uniform vec4 lampStuff;',
    }
  }
  override bindForSubMesh(buffer: UniformBuffer) {
    const { power, tones, bank, rise, dim } = this.lamps
    buffer.updateFloat4('lampPower', power[0], power[1] * this.ring.value, power[2], power[3])
    tones.forEach((tone, i) => buffer.updateFloat4('lampTone' + i, tone[0], tone[1], tone[2], 0))
    buffer.updateFloat4('lampSet', bank, rise, dim, 0)
    buffer.updateFloat4('lampStuff', this.metal, this.glow, 0, 0)
  }
  override getCustomCode(kind: string): Record<string, string> | null {
    if (kind === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `attribute vec4 lit; varying vec4 vLit; varying float vDeep; ${RISE_GLSL}`,
      // Only what stands beyond the arch has to come up out of the ground.
      CUSTOM_VERTEX_UPDATE_POSITION: 'vLit = lit * lit; vDeep = -positionUpdated.z; if (positionUpdated.z > 12.75) positionUpdated.y -= stillToRise(positionUpdated.y, lampSet.y);',
    }
    if (kind === 'fragment') return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec4 vLit; varying float vDeep;',
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        vec4 on = vLit * lampPower;
        on.z *= smoothstep(lampSet.x - 1.5, lampSet.x + 1.5, vDeep);
        vec3 paint = baseColor.rgb * diffuseColor;
        paint *= paint;
        vec3 seen;
        if (lampStuff.y > 0.5) seen = paint * (0.05 + 2.4 * (on.x + on.y + on.z + on.w));
        else {
          vec3 here = lampTone0.rgb * on.x + lampTone1.rgb * on.y + lampTone2.rgb * on.z + lampTone3.rgb * on.w;
          float shine = dot(reflectionColor.rgb, vec3(0.333));
          seen = paint * here * mix(0.35, 0.16 + 1.25 * shine * shine, lampStuff.x);
        }
        seen *= lampSet.z;
        seen = clamp(seen * (2.51 * seen + 0.03) / (seen * (2.43 * seen + 0.59) + 0.14), 0.0, 1.0);
        color = vec4(sqrt(seen), 1.0);`,
    }
    return null
  }
}

function page(c: Ctx, w: number, h: number) {
  c.fillStyle = '#f4ead0'; c.fillRect(0, 0, w, h)
  c.fillStyle = 'rgba(120,90,40,0.16)'; c.fillRect(w / 2 - 5, 0, 10, h)
  c.fillStyle = '#2a2018'; c.textAlign = 'center'
  c.font = `600 ${h * 0.055}px Georgia, serif`; c.fillText('TRIANGLE', w * 0.25, h * 0.09)
  c.font = `italic ${h * 0.036}px Georgia, serif`; c.fillText('Herman, this is you', w * 0.25, h * 0.137)
  for (let side = 0; side < 2; side++) for (let staff = 0; staff < 6; staff++) {
    const x = w * (0.05 + side * 0.5), y = h * (0.2 + staff * 0.13), long = w * 0.4
    for (let i = 0; i < 5; i++) c.fillRect(x, y + i * h * 0.011, long, 1.4)
    for (let bar = 0; bar <= 4; bar++) c.fillRect(x + long * bar / 4 - 1, y, 2, h * 0.044)
    for (let bar = 0; bar < 4; bar++) {
      const middle = x + long * (bar + 0.5) / 4
      if ((side * 6 + staff) * 4 + bar === 33) { c.beginPath(); c.ellipse(middle, y + h * 0.022, h * 0.012, h * 0.009, -0.3, 0, 7); c.fill(); c.strokeStyle = '#b3261e'; c.lineWidth = 4; c.beginPath(); c.ellipse(middle, y + h * 0.015, h * 0.05, h * 0.045, 0.1, 0, 7); c.stroke() }
      else c.fillRect(middle - h * 0.014, y + h * 0.011, h * 0.028, h * 0.008)
    }
  }
}
function programme(c: Ctx, w: number, h: number) {
  c.fillStyle = '#f1e6cc'; c.fillRect(0, 0, w, h)
  c.strokeStyle = '#8f6a2c'; c.lineWidth = w * 0.02; c.strokeRect(w * 0.07, h * 0.05, w * 0.86, h * 0.9)
  c.beginPath(); c.moveTo(w * 0.37, h * 0.56); c.lineTo(w * 0.69, h * 0.56); c.lineTo(w * 0.5, h * 0.33); c.lineTo(w * 0.34, h * 0.52); c.stroke()
  c.fillStyle = '#3a2a1a'; c.textAlign = 'center'; c.font = `600 ${h * 0.07}px Georgia, serif`; c.fillText('CARNEGIE HALL', w / 2, h * 0.2)
}
function exit(c: Ctx, w: number, h: number) {
  c.fillStyle = '#04140a'; c.fillRect(0, 0, w, h)
  c.fillStyle = '#d8ffe4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${h * 0.72}px Arial, sans-serif`; c.fillText('EXIT', w / 2, h * 0.54, w * 0.86)
}
/** What metal has around it: dark, with a bright ceiling and a warm floor. */
function shine(c: Ctx, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h)
  for (const [at, tone] of [[0, '#fff'], [0.24, '#d8d8d8'], [0.42, '#4a4a4a'], [0.56, '#1c1c1c'], [0.74, '#6e6e6e'], [1, '#c8c8c8']] as const) g.addColorStop(at, tone)
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  c.fillStyle = '#fff'; for (const [x, y, r] of [[0.32, 0.24, 0.12], [0.7, 0.3, 0.07], [0.5, 0.82, 0.09]] as const) { c.beginPath(); c.ellipse(w * x, h * y, w * r, h * r * 0.5, -0.4, 0, Math.PI * 2); c.fill() }
}

const BAND = ['strings', 'stand', 'timpani', 'bass', 'brass', 'harp', 'podium']

export class BuiltHall {
  readonly root: TransformNode
  readonly lamps: Lamps = { power: [1, 1, 1, 0], tones: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]], bank: -99, rise: 1, dim: 1 }
  private readonly groups = new Map<string, TransformNode>()
  private readonly rings = [0, 1, 2, 3].map(() => ({ value: 1 }))
  private readonly owned: { dispose(): void }[] = []
  private readonly surfaces = new Map<string, StandardMaterial>()
  private readonly mirror: DynamicTexture
  /** Counted as cast, for the budget. */
  readonly counted = { triangles: 0, meshes: 0 }

  constructor(private readonly files: HallFiles, private readonly scene: Scene, parent: TransformNode, private readonly layer: number) {
    this.root = new TransformNode('hero-night-carnegie', scene)
    this.root.parent = parent
    this.mirror = this.picture('mirror', 128, 128, shine)
    this.mirror.coordinatesMode = Texture.SPHERICAL_MODE
    this.owned.push(...files.pictures.values())
  }

  private picture(name: string, width: number, height: number, draw: (c: Ctx, w: number, h: number) => void) {
    const texture = new DynamicTexture('hero-night-hall-' + name, { width, height }, this.scene, true)
    draw(texture.getContext() as Ctx, width, height)
    texture.update()
    texture.anisotropicFilteringLevel = 4
    this.owned.push(texture)
    return texture
  }
  private surface(name: string, ring: number) {
    const key = name + ring, known = this.surfaces.get(key)
    if (known) return known
    const stuff = STUFF[name] ?? { color: 0xffffff, rough: 1, metal: 0 }
    const m = new StandardMaterial('hero-night-hall-' + key, this.scene)
    m.disableLighting = true
    m.specularColor.set(0, 0, 0)
    m.emissiveColor.set(0, 0, 0)
    m.fogEnabled = false
    m.backFaceCulling = !['velvet', 'petal', 'fringe', 'leaf', 'page', 'programme'].includes(name)
    const painted = name === 'page' ? this.picture('page', 1024, 700, page) : name === 'programme' ? this.picture('programme', 256, 360, programme) : name === 'exit' ? this.picture('exit', 256, 112, exit) : stuff.map ? this.files.pictures.get(stuff.map) ?? null : null
    m.diffuseTexture = painted
    const tint = stuff.map && !painted ? FLAT[stuff.map]! : name === 'exit' ? 0xffffff : stuff.color
    m.diffuseColor.set((tint >> 16 & 255) / 255, (tint >> 8 & 255) / 255, (tint & 255) / 255)
    const metal = stuff.gilded ? 0.45 : stuff.metal
    if (metal) m.reflectionTexture = this.mirror
    new LampLight(m, this.lamps, metal, stuff.glow ? 1 : 0, this.rings[ring]!)
    this.owned.push(m)
    this.surfaces.set(key, m)
    return m
  }

  /** Casts it a group at a time, so no frame is long. */
  *build(): Generator<void> {
    const { parts, layout } = this.files
    const casts = new Map<string, Map<string, Cast>>()
    const put = (group: string, key: string, rows: readonly (Row | null)[], ring = 3) => {
      for (const part of parts.get(key) ?? []) {
        const pile = casts.get(group) ?? new Map<string, Cast>()
        casts.set(group, pile)
        const name = part.stuff + '|' + (part.stuff === 'lamp' ? ring : 3), cast = pile.get(name) ?? new Cast()
        pile.set(name, cast)
        for (const row of rows) cast.add(part, row)
      }
    }
    for (const key of ['hall-house/house', 'hall-arch/arch', 'hall-curtain/dress', 'hall-tier/tiers', 'hall-tier/lamps']) { put('room', key, [null]); yield }
    for (let ring = 0; ring < 3; ring++) put('room', `hall-chandelier/ring-${ring + 1}`, [null], ring)
    yield
    const seats = [...layout.seats].sort((a, b) => Math.hypot(a[0]!, a[2]!) - Math.hypot(b[0]!, b[2]!)).map(s => [...s.slice(0, 4), 1, ...s.slice(4)])
    const near = parts.has('hall-seat/near') ? NEAR_SEATS : 0
    put('room', 'hall-seat/near', seats.slice(0, near))
    for (let i = near; i < seats.length; i += 160) { put('room', 'hall-seat/far', seats.slice(i, i + 160)); yield }
    for (const [key, rows] of Object.entries(layout.places)) {
      const piece = key.split('/')[0]!.slice(5)
      if (piece === 'roses') rows.forEach((row, i) => put('gift' + i % 3, key, [row]))
      else put(piece === 'curtain' ? 'drop' : piece === 'wing' ? 'wing' : piece === 'bulb' || piece === 'row-f' ? 'after' : BAND.includes(piece) ? 'band' : 'room', key, rows)
      yield
    }
    for (const [group, pile] of casts) {
      const node = new TransformNode('hero-night-hall-' + group, this.scene)
      node.parent = this.root
      this.groups.set(group, node)
      for (const [name, cast] of pile) {
        const [stuff, ring] = name.split('|')
        const mesh = cast.mesh('hero-night-hall-' + group + '-' + stuff, this.scene, node, this.layer)
        mesh.material = this.surface(stuff!, Number(ring))
        this.counted.triangles += cast.triangles; this.counted.meshes++
        yield
      }
    }
    const spill = this.picture('gap', 32, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffb45a'); g.addColorStop(0.06, '#6a4218'); g.addColorStop(0.4, '#1c1006'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, h) })
    const data = new VertexData()
    data.positions = [-7.2, 0.012, 0.55, 7.2, 0.012, 0.55, 7.2, 0.012, 2.45, -7.2, 0.012, 2.45]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]
    const gap = new Mesh('hero-night-hall-gap', this.scene)
    data.applyToMesh(gap)
    gap.parent = this.root; gap.isPickable = false; gap.layerMask = this.layer
    const light = new StandardMaterial('hero-night-hall-gap', this.scene)
    light.disableLighting = true; light.emissiveTexture = spill; light.backFaceCulling = false; light.alpha = 0.99; light.alphaMode = Constants.ALPHA_ADD; light.fogEnabled = false
    this.owned.push(light)
    gap.material = light
    this.gap = gap
  }
  private gap: Mesh | null = null

  private show(name: string, on: boolean, y = 0) {
    const node = this.groups.get(name)
    if (!node) return
    if (node.isEnabled(false) !== on) node.setEnabled(on)
    node.position.y = y
  }
  /** `flash` is a shell going off; `dim` takes the whole picture down. */
  update(place: string, state: HallState, frame: { energy: number; flash: number; flick: number; dim: number }) {
    const { lamps } = this, { fire } = state, warm = 0.88 + 0.24 * frame.energy
    const mean = (state.rings[0] + state.rings[1] + state.rings[2]) / 3
    // Behind a closed curtain the stage lights are only a rumour; the red lamp has the wing.
    const behind = place === 'backstage' ? 0.06 + 0.94 * state.curtain : 1
    lamps.power = [state.stage * warm, mean * warm, state.house * warm * (fire ? frame.flick : 1) + frame.flash, state.bulb]
    this.rings.forEach((ring, i) => { ring.value = i < 3 ? state.rings[i]! / Math.max(0.01, mean) : 1 })
    const red = state.lamp
    lamps.tones[0] = [2.7 * behind + 0.55 * red, 2.2 * behind * (1 - 0.3 * fire), 1.56 * behind * (1 - 0.6 * fire)]
    lamps.tones[1] = [3.6, 2.74, 1.66]
    const house = 3.2 + 1.2 * fire
    lamps.tones[2] = [house, house * (0.7 - 0.2 * fire), house * (0.4 - 0.22 * fire)]
    lamps.tones[3] = [0.62, 0.47, 0.28]
    lamps.bank = state.bank >= 1 ? -99 : HALL_DEPTH.arch + 2 + (HALL_DEPTH.back - HALL_DEPTH.arch - 4) * state.bank
    lamps.rise = state.rise
    lamps.dim = frame.dim
    this.show('drop', place === 'backstage' && state.curtain < 0.995, state.curtain * 6.6)
    this.show('wing', place === 'backstage')
    this.show('band', !state.swept)
    this.show('after', place === 'afterwards')
    for (let i = 0; i < 3; i++) { const t = Math.min(1, Math.max(0, state.roses * 2 - i * 0.5)); this.show('gift' + i, t > 0, 3.6 * (1 - t * t)) }
    if (this.gap) { this.gap.setEnabled(state.gap > 0.01); (this.gap.material as StandardMaterial).emissiveTexture!.level = 1.5 * state.gap * frame.dim }
  }
  dispose() {
    for (const one of this.owned) one.dispose()
    this.root.dispose(false, false)
  }
}

/** What stands in for a picture that did not arrive. */
const FLAT: Record<string, number> = { velvet: 0x7a0c1c, gilt: 0xd99a35, frieze: 0xd8b26a, plaster: 0xdccaa4, parquet: 0x8a4f1d, varnish: 0x7c3210, fringe: 0xc98a2e }

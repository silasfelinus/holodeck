// Shows one Infinite Gallery environment (t-032 Phase 2): the panorama drawn
// once into a dome, and the few procedural props of environments.ts. Built on
// the first visit and replaced when another environment is chosen; leaving the
// gallery only switches it off, so the hub never pays for it. Everything is unlit (the shading is
// baked into the props), one draw call each. Motion is optional, belongs to
// the props alone, and stays off for anyone whose device asks for less motion.
import { Color3, Color4, Constants, DynamicTexture, Effect, Mesh, ProceduralTexture, StandardMaterial, Texture, TransformNode, VertexData } from '@babylonjs/core'
import type { HemisphericLight, Scene } from '@babylonjs/core'
import { DOME_RADIUS, ENVIRONMENTS, environmentProps, propPose } from '../../../packages/gallery-core/environments.ts'
import type { BuiltEnvironment, EnvironmentProp, PropMaterial } from '../../../packages/gallery-core/environments.ts'
import type { GalleryEnvironment } from '../../../packages/gallery-core/screens.ts'
import { GALLERY_ENVIRONMENT_FRAGMENT, GALLERY_ENVIRONMENT_SHADER } from './galleryEnvironmentShader'
import { domeData } from './skyDome'

/** Panorama size: drawn once, so it costs 8 MB of texture memory and no time per frame. */
const PANORAMA = { width: 2048, height: 1024 }
/** Props move slowly enough that thirty updates a second look smooth. */
const STEP_MS = 33

/** Solid props that never move are drawn together: one draw call for all of them. */
function joined(props: EnvironmentProp[]): EnvironmentProp[] {
  const still = props.filter(p => p.material === 'lit' && !p.motion)
  if (still.length < 2) return props
  const mesh: EnvironmentProp['mesh'] = { positions: [], normals: [], colors: [], uvs: [], indices: [] }
  for (const { mesh: m, position } of still) {
    const base = mesh.positions.length / 3
    for (let i = 0; i < m.positions.length; i++) mesh.positions.push(m.positions[i]! + position[i % 3]!)
    for (const key of ['normals', 'colors', 'uvs'] as const) for (const v of m[key]) mesh[key].push(v)
    for (const i of m.indices) mesh.indices.push(base + i)
  }
  return [...props.filter(p => !still.includes(p)), { name: 'still', mesh, material: 'lit', position: [0, 0, 0] }]
}

export class GalleryEnvironmentView {
  readonly #scene: Scene
  readonly #canvas: HTMLCanvasElement
  readonly #root: TransformNode
  readonly #still: MediaQueryList | undefined
  #shown: BuiltEnvironment | null = null
  #props: { spec: EnvironmentProp; mesh: Mesh }[] = []
  #dome?: Mesh
  #panorama?: ProceduralTexture
  #materials: StandardMaterial[] = []
  readonly #looks = new Map<PropMaterial, StandardMaterial>()
  #textures: DynamicTexture[] = []
  #seconds = 0
  #on = false
  #outside = true
  #due = 0

  constructor(scene: Scene, canvas: HTMLCanvasElement, parent: TransformNode) {
    this.#scene = scene; this.#canvas = canvas
    this.#root = new TransformNode('gallery-environment', scene)
    this.#root.parent = parent
    this.#still = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined
  }

  get reducedMotion() { return this.#still?.matches ?? false }
  /** Graphics memory: the panorama and the round shapes the soft props are cut with. */
  get bytes() { return (this.#panorama ? PANORAMA.width * PANORAMA.height * 4 : 0) + this.#textures.length * 128 * 128 * 4 * 4 / 3 }

  /** A generated model has arrived: make the props again, leaving the drawn sky alone. */
  refresh() {
    if (!this.#shown) return
    for (const { mesh } of this.#props) mesh.dispose()
    this.#props = []
    this.#furnish(this.#shown)
    this.#pose()
  }
  show(environment: GalleryEnvironment) {
    const next = environment === 'void' ? null : environment
    if (next === this.#shown) return
    this.#clear()
    this.#shown = next
    this.#canvas.dataset.galleryEnvironment = environment
    this.#canvas.dataset.galleryPanorama = next ? 'drawing' : 'none'
    if (!next) return
    const spec = ENVIRONMENTS[next], scene = this.#scene
    Effect.ShadersStore[GALLERY_ENVIRONMENT_SHADER + 'PixelShader'] = GALLERY_ENVIRONMENT_FRAGMENT
    Effect.ShadersStore[GALLERY_ENVIRONMENT_SHADER + 'FragmentShader'] = GALLERY_ENVIRONMENT_FRAGMENT
    const panorama = new ProceduralTexture('gallery-panorama', PANORAMA, GALLERY_ENVIRONMENT_SHADER, scene, null, false)
    panorama.wrapU = Texture.CLAMP_ADDRESSMODE; panorama.wrapV = Texture.CLAMP_ADDRESSMODE
    panorama.setFloat('environmentKind', spec.shader)
    // Drawn once: 0 is Babylon's "render once" refresh rate.
    panorama.refreshRate = 0
    const dome = new Mesh('gallery-panorama', scene)
    domeData(DOME_RADIUS).applyToMesh(dome)
    dome.infiniteDistance = true
    dome.isPickable = false; dome.checkCollisions = false; dome.applyFog = false
    dome.alwaysSelectAsActiveMesh = true
    const surface = this.#material('panorama')
    surface.emissiveColor = Color3.Black(); surface.emissiveTexture = panorama
    dome.material = surface
    // Until it is drawn the flat clear colour shows, as it does if the shader cannot compile here.
    dome.setEnabled(false)
    panorama.onGeneratedObservable.addOnce(() => {
      if (this.#panorama !== panorama) return
      dome.setEnabled(this.#on)
      this.#canvas.dataset.galleryPanorama = 'ready'
    })
    this.#dome = dome; this.#panorama = panorama
    this.#furnish(next)
    this.#seconds = 0
    this.#pose()
  }
  #furnish(next: BuiltEnvironment) {
    const looks = this.#looks, scene = this.#scene
    for (const prop of joined(environmentProps(next))) {
      const mesh = new Mesh('gallery-prop-' + prop.name, scene)
      const data = new VertexData()
      data.positions = prop.mesh.positions; data.normals = prop.mesh.normals; data.colors = prop.mesh.colors; data.uvs = prop.mesh.uvs; data.indices = prop.mesh.indices
      data.applyToMesh(mesh)
      mesh.hasVertexAlpha = prop.material !== 'lit'
      mesh.parent = this.#root
      mesh.isPickable = false; mesh.checkCollisions = false; mesh.applyFog = false
      let look = looks.get(prop.material)
      if (!look) { look = this.#look(prop.material); looks.set(prop.material, look) }
      mesh.material = look
      // Clouds lie behind the islands and veils, whatever the sorter makes of their overlapping centres.
      if (prop.material === 'soft') mesh.alphaIndex = 0
      else if (prop.material === 'veil') mesh.alphaIndex = 1
      else if (prop.material === 'glow') mesh.alphaIndex = 2
      this.#props.push({ spec: prop, mesh })
    }
  }

  #material(name: string) {
    const m = new StandardMaterial('gallery-environment-' + name, this.#scene)
    m.disableLighting = true
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.White()
    m.backFaceCulling = false
    m.fogEnabled = false
    this.#materials.push(m)
    return m
  }
  /** Vertex colours carry the look; sprites add one small round texture as their shape. */
  #look(kind: PropMaterial) {
    const m = this.#material(kind)
    if (kind === 'lit') return m
    m.alphaMode = kind === 'glow' ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE
    m.disableDepthWrite = true
    if (kind === 'veil') return m
    const size = 128, texture = new DynamicTexture('gallery-sprite-' + kind, { width: size, height: size }, this.#scene, true)
    const ctx = texture.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, size, size)
    const round = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    const stops: [number, number][] = kind === 'glow' ? [[0, 1], [0.15, 0.9], [0.4, 0.36], [0.7, 0.08], [1, 0]] : [[0, 0.95], [0.35, 0.8], [0.62, 0.42], [0.85, 0.1], [1, 0]]
    for (const [at, alpha] of stops) round.addColorStop(at, 'rgba(255,255,255,' + alpha + ')')
    ctx.fillStyle = round; ctx.fillRect(0, 0, size, size)
    texture.hasAlpha = true
    texture.update()
    this.#textures.push(texture)
    m.opacityTexture = texture
    return m
  }

  #pose() {
    for (const { spec, mesh } of this.#props) {
      const pose = propPose(spec, this.#seconds)
      mesh.position.copyFromFloats(...pose.position)
      mesh.rotation.y = pose.yaw
      mesh.scaling.copyFromFloats(...pose.scale)
      mesh.visibility = pose.opacity
    }
  }

  update(deltaMs: number, effects: boolean) {
    if (!this.#shown || !this.#root.isEnabled()) return
    const moving = effects && !this.reducedMotion
    const label = moving ? 'on' : 'off'
    if (this.#canvas.dataset.galleryEffects !== label) this.#canvas.dataset.galleryEffects = label
    if (!moving) return
    this.#seconds += Math.min(Math.max(deltaMs, 0), 250) / 1000
    this.#due += deltaMs
    if (this.#due < STEP_MS) return
    this.#due = 0
    this.#pose()
  }

  /** Where the props stand round, and whether they can be seen from there; the panorama always follows the visitor. */
  stand(centre: readonly [number, number, number], props: boolean) {
    this.#root.position.copyFromFloats(centre[0], centre[1], centre[2])
    this.#outside = props
    this.#root.setEnabled(this.#on && props)
  }

  setEnabled(on: boolean) {
    this.#on = on
    this.#root.setEnabled(on && this.#outside)
    this.#dome?.setEnabled(on && this.#canvas.dataset.galleryPanorama === 'ready')
  }

  #clear() {
    for (const { mesh } of this.#props) mesh.dispose()
    this.#props = []
    this.#dome?.dispose(); this.#dome = undefined
    this.#panorama?.dispose(); this.#panorama = undefined
    for (const t of this.#textures) t.dispose()
    for (const m of this.#materials) m.dispose()
    this.#textures = []; this.#materials = []; this.#looks.clear()
    this.#shown = null
  }
  dispose() { this.#clear(); this.#root.dispose() }
}

/** The environment's share of the page's own lighting; false when the plain dark room should set it. */
export function applyGalleryLighting(environment: GalleryEnvironment, scene: Scene, ambient: HemisphericLight) {
  if (environment === 'void') return false
  const { clear, ambient: light } = ENVIRONMENTS[environment]
  scene.clearColor = new Color4(clear[0], clear[1], clear[2], 1)
  ambient.intensity = light.intensity
  ambient.diffuse = new Color3(...light.color)
  ambient.groundColor = new Color3(...light.ground)
  return true
}

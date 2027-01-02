// Draws Debbie's mess on whichever body she has. The coats live in her own
// material, so they bend with her; only hair, bubbles and drips are extra meshes.
import { Color3, Material, MaterialDefines, MaterialPluginBase, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { InstancedMesh, Scene, UniformBuffer } from '@babylonjs/core'
import type { DebbieMess, MessState } from '../../../packages/hidden-worlds/debbie-mess.ts'

const NOISE = `
  varying vec3 vMess;
  float messHash(vec3 p) { p = fract(p * vec3(.1031, .1130, .1370)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float messNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(messHash(i), messHash(i + vec3(1,0,0)), f.x), mix(messHash(i + vec3(0,1,0)), messHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(messHash(i + vec3(0,0,1)), messHash(i + vec3(1,0,1)), f.x), mix(messHash(i + vec3(0,1,1)), messHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float messCoat(float n, float level) { float t = 1.02 - pow(level, .6) * .86; return level < .01 ? 0. : smoothstep(t, t + .07, n); }`
// Bottom to top: wet cloth, mud, slime, foam.
const COATS = (color: string) => `
  #ifdef MESS
  // However bad it gets, her face stays hers.
  float messFace = 1. - .55 * smoothstep(.16, .08, length((vMess - vec3(0., 1.66, .17)) * vec3(1., .8, .8)));
  float messBlob = messNoise(vMess * 5.) * .62 + messNoise(vMess * 13. + 7.) * .38;
  ${color} *= mix(1., .52, messLevel.w);
  float messMud = messCoat(messBlob + (1. - vMess.y) * .17, messLevel.x * .78 * messFace);
  ${color} = mix(${color}, mix(vec3(.10, .055, .025), vec3(.23, .135, .065), messNoise(vMess * 26.)), messMud * .96);
  float messRun = messNoise(vec3(vMess.x * 9., vMess.y * 1.5, vMess.z * 9.) + 31.) * .7 + messNoise(vMess * 7. + 3.) * .3;
  float messGoo = messCoat(messRun + (vMess.y - 1.) * .13, messLevel.y * .74 * messFace);
  ${color} = mix(${color}, mix(vec3(.16, .52, .05), vec3(.48, .92, .16), messNoise(vMess * 11. + 5.)), messGoo * .94);
  float messFoam = messCoat(messNoise(vMess * 6. + 17.) * .7 + messNoise(vMess * 31.) * .3, messLevel.z * .82 * messFace);
  ${color} = mix(${color}, vec3(.84, .92, .98) * (.8 + .25 * messNoise(vMess * 42.)), messFoam);
  #endif`

class MessPaint extends MaterialPluginBase {
  private readonly level: MessState
  private readonly rest: number
  private on = false
  constructor(material: Material, level: MessState, height: number) {
    super(material, 'MessPaint', 210, { MESS: false })
    this.level = level
    // Both bodies are measured in Debbie's own height, so the splats match.
    this.rest = 1.903 / height
    this._enable(true)
  }
  /** Costs nothing at all while she is clean. */
  show(on: boolean) {
    if (on === this.on) return
    this.on = on
    this.markAllDefinesAsDirty()
  }
  override getClassName() { return 'MessPaint' }
  override prepareDefines(defines: MaterialDefines) { (defines as MaterialDefines & { MESS: boolean }).MESS = this.on }
  override getUniforms() {
    return {
      ubo: [{ name: 'messLevel', size: 4, type: 'vec4' }, { name: 'messScale', size: 1, type: 'float' }],
      vertex: 'uniform float messScale;', fragment: 'uniform vec4 messLevel;',
    }
  }
  override bindForSubMesh(buffer: UniformBuffer) {
    const { mud, slime, soap, wet } = this.level
    buffer.updateFloat4('messLevel', mud, slime, soap, wet)
    buffer.updateFloat('messScale', this.rest)
  }
  override getCustomCode(kind: string): Record<string, string> | null {
    if (kind === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vMess;', CUSTOM_VERTEX_MAIN_BEGIN: 'vMess = position * messScale;' }
    if (kind !== 'fragment') return null
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: NOISE,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: COATS('surfaceAlbedo'),
      // The stand-in's material multiplies its paint in later, and works in screen colors.
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        #ifdef MESS
        vec3 messWorn = pow(max(baseColor.rgb * vDiffuseColor.rgb, 0.), vec3(2.2));
        #endif
        ${COATS('messWorn')}
        #ifdef MESS
        baseColor.rgb = pow(messWorn, vec3(1. / 2.2)) / max(vDiffuseColor.rgb, .02);
        #endif`,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
        #ifdef MESS
        metallicRoughness.g = mix(metallicRoughness.g, .2, max(messLevel.w * .8, messLevel.y * .7));
        #endif`,
    }
  }
}

/** Frizz that bursts out round the helmet, in the body's own metres (1.9 tall), facing +z. */
function frizz(scene: Scene, color: string): Mesh {
  const golden = Math.PI * (3 - Math.sqrt(5)), total = 210
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const dark = Color3.FromHexString(color), light = Color3.FromHexString('#7d5138')
  const rough = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
  const up = new Vector3(0, 1, 0)
  for (let i = 0; i < total; i++) {
    const y = 1 - (i + .5) * 2 / total, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * golden
    const n = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    // Leave her face, and the top of the helmet, clear.
    if ((n.z > .3 && Math.abs(n.x) < .74 && n.y < .7) || n.y > .74 || n.y < -.88) continue
    // One corkscrew ribbon: wide in the middle, pointed at the tip.
    const side = Vector3.Cross(n, Math.abs(n.y) > .9 ? Vector3.Right() : up).normalize(), lift = Vector3.Cross(side, n)
    const reach = .17 + .13 * rough(i), spin = rough(i + 9) * 6.28, twist = 9 + rough(i + 4) * 4, steps = 9
    const first = positions.length / 3
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, curl = .034 * Math.sin(Math.PI * Math.min(1, t * 1.25 + .12)), wide = .034 * (1 - t * t * .85)
      const at = n.scale(.13 + reach * t), turn = spin + twist * t
      const center = at.add(side.scale(Math.cos(turn) * curl)).add(lift.scale(Math.sin(turn) * curl))
      const across = side.scale(Math.sin(turn)).subtract(lift.scale(Math.cos(turn))).scale(wide)
      const shade = Color3.Lerp(dark, light, Math.pow(t, 1.4) * (.5 + .5 * rough(i + k * 3)))
      for (const s of [-1, 1]) {
        positions.push(center.x + across.x * s, center.y + across.y * s - t * t * .03, center.z + across.z * s)
        colors.push(shade.r, shade.g, shade.b, 1)
      }
      if (k) { const v = first + k * 2; indices.push(v - 2, v - 1, v, v - 1, v + 1, v) }
    }
  }
  const hair = new Mesh('enormous hair', scene), data = new VertexData(), normals: number[] = []
  // Lit as one soft ball, so it reads as a cloud of hair and not as ribbons.
  for (let i = 0; i < positions.length; i += 3) {
    const size = Math.hypot(positions[i]!, positions[i + 1]!, positions[i + 2]!) || 1
    normals.push(positions[i]! / size, positions[i + 1]! / size, positions[i + 2]! / size)
  }
  Object.assign(data, { positions, indices, normals, colors })
  data.applyToMesh(hair)
  const mat = new StandardMaterial('hair', scene)
  mat.specularColor = new Color3(.05, .04, .03)
  mat.backFaceCulling = false
  hair.material = mat
  hair.isPickable = false
  return hair
}

type Wearer = {
  materials: readonly Material[]
  /** Body height in the mesh's own units, before any scaling. */
  height: number
  /** Follows the head; its space is the body's own metres, feet at zero. */
  head?: TransformNode
  hair: string
}
const SPOTS = 14
export class MessLook {
  private readonly paint: MessPaint[]
  private readonly level: MessState = { mud: 0, slime: 0, soap: 0, wet: 0, puff: 0 }
  private readonly hair?: Mesh
  private time = 0
  private size = 0
  constructor(scene: Scene, wearer: Wearer) {
    this.paint = wearer.materials.map(m => new MessPaint(m, this.level, wearer.height))
    if (wearer.head) {
      this.hair = frizz(scene, wearer.hair)
      this.hair.parent = wearer.head
      this.hair.position.set(0, 1.685, -.035)
      this.hair.setEnabled(false)
    }
  }
  draw(state: Readonly<MessState>, dt: number, reduced: boolean) {
    this.time += dt
    Object.assign(this.level, state)
    const coated = state.mud + state.slime + state.soap + state.wet > .01
    for (const paint of this.paint) paint.show(coated)
    if (!this.hair) return
    // Springs out past its size and settles; with reduced effects it just grows.
    const want = state.puff < .08 ? 0 : .5 + state.puff * .72
    this.size += (want - this.size) * Math.min(1, dt * (reduced ? 20 : 9))
    this.hair.setEnabled(this.size > .2)
    const wobble = reduced ? 0 : .035 * state.puff
    this.hair.scaling.set(this.size * (1 + wobble * Math.sin(this.time * 9)), this.size * (1 + wobble * Math.sin(this.time * 7.3 + 1)), this.size * (1 + wobble * Math.sin(this.time * 8.1 + 2)))
  }
  dispose() { this.hair?.dispose(false, true) }
}

/** Loose bubbles and drips round whoever is wearing the mess. One draw call each. */
export class MessSpray {
  private readonly bubbles: InstancedMesh[]
  private readonly drips: InstancedMesh[]
  private readonly sources: Mesh[]
  private time = 0
  constructor(scene: Scene) {
    const make = (name: string, color: string, alpha: number, source: Mesh) => {
      const mat = new StandardMaterial(name, scene)
      mat.diffuseColor = Color3.FromHexString(color); mat.emissiveColor = Color3.FromHexString(color).scale(.35)
      mat.specularColor = Color3.White(); mat.alpha = alpha
      source.material = mat; source.isPickable = false; source.setEnabled(false)
      return source
    }
    const bubble = make('soap bubble', '#d8f2ff', .5, MeshBuilder.CreateIcoSphere('soap bubble', { radius: .5, subdivisions: 2, flat: false }, scene))
    const drip = make('drip', '#8fd6f5', .85, MeshBuilder.CreateIcoSphere('drip', { radius: .5, subdivisions: 1 }, scene))
    this.sources = [bubble, drip]
    const many = (source: Mesh) => Array.from({ length: SPOTS }, (_, i) => {
      const copy = source.createInstance(source.name + i)
      copy.isPickable = false; copy.setEnabled(false)
      return copy
    })
    this.bubbles = many(bubble); this.drips = many(drip)
  }
  draw(mess: DebbieMess, at: readonly [number, number, number] | undefined, dt: number, reduced: boolean) {
    this.time += dt
    const { soap, wet } = mess.state
    const some = (n: number) => !at || reduced ? 0 : n
    const foam = Math.round(some(soap) * SPOTS), drops = Math.round(some(wet > .15 ? wet : 0) * SPOTS * .7)
    for (let i = 0; i < SPOTS; i++) {
      const bubble = this.bubbles[i]!, drip = this.drips[i]!, a = i * 2.4
      bubble.setEnabled(i < foam); drip.setEnabled(i < drops)
      if (!at) continue
      if (i < foam) {
        const t = (this.time * .42 + i * .137) % 1, r = .1 + .09 * t
        bubble.position.set(at[0] + Math.cos(a + this.time * .7) * r, at[1] + .1 + t * .42, at[2] + Math.sin(a + this.time * .7) * r)
        bubble.scaling.setAll((.016 + (i % 4) * .008) * Math.min(1, t * 6) * (t > .94 ? 1.5 : 1))
      }
      if (i < drops) {
        const t = (this.time * 1.5 + i * .31) % 1
        drip.position.set(at[0] + Math.cos(a) * .085, at[1] + (.3 - (i % 5) * .04) * (1 - t * t), at[2] + Math.sin(a) * .07)
        drip.scaling.set(.009, .018 + .012 * t, .009)
      }
    }
  }
  dispose() { for (const source of this.sources) { source.material?.dispose(); source.dispose() } }
}

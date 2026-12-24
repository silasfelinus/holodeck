// A costume on a sister's own model (Conductor resonance-worlds t-015): the pieces
// that a world's outfit adds, as one mesh in one draw, and the light in the pattern on
// her suit. What it is made of and how it hangs is packages/costumes; this takes her
// measurements, puts it on her bones every frame, and draws it.
import { BoundingInfo, Color4, Constants, MaterialPluginBase, Matrix, Mesh, Quaternion, ShaderMaterial, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AbstractMesh, HemisphericLight, MaterialDefines, Nullable, Scene, StandardMaterial, TransformNode, UniformBuffer } from '@babylonjs/core'
import { BULK, LIMBS, RIDES, SEATS, heaviest, measure, place, tailored } from '../../../packages/costumes/index.ts'
import type { Body, Garment, Outfit, Skin, Vec3, Wall } from '../../../packages/costumes/index.ts'

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec3 own;
uniform mat4 world; uniform mat4 viewProjection; uniform mat4 seats[${SEATS.length}];
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec2 vOwn;
void main() {
  mat4 at = own.x < -0.5 ? world : world * seats[int(own.x + 0.5)];
  vec4 p = at * vec4(position, 1.0); vP = p.xyz; vN = mat3(at) * normal; vC = color; vOwn = own.yz;
  gl_Position = viewProjection * p;
}`
/** Lit as the rest of her is, by the sky of whatever room she is in, and by itself. */
const FRAGMENT = `precision highp float;
uniform vec3 eye; uniform float light; uniform float time; uniform float glow;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec2 vOwn;
void main() {
  vec3 v = normalize(eye - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
  float edge = 1.0 - max(0.0, dot(n, v)), lit = min(1.0, light * (0.5 + 0.5 * n.y) + 0.34);
  // A slow wave of light goes down whatever hangs.
  float shine = vC.a * glow * (0.82 + 0.18 * sin(time * 1.7 - vOwn.y * 5.0));
  vec3 colour = vC.rgb * mix(lit, 1.0, min(1.0, shine)) + vC.rgb * shine * 0.28 + (vC.rgb * 0.5 + 0.12) * edge * edge * 0.5 * (1.0 - vOwn.x * 0.55);
  gl_FragColor = vec4(min(colour, vec3(1.0)), vOwn.x >= 0.995 ? 1.0 : clamp(vOwn.x + edge * edge * 0.35, 0.0, 1.0));
}`

const NEEDS = [...RIDES.flat().map(([bone]) => bone), ...Object.values(LIMBS).flat()]

/** Her bones as she stands in her file, before any clip has moved them: a costume is cut on these. */
export class Bones {
  private readonly nodes: { node: TransformNode; parent: number }[] = []
  private readonly names: string[] = []
  private readonly now: Matrix[] = []
  readonly rest: Matrix[] = []
  private readonly back: Matrix[]
  private readonly own = new Matrix()
  private readonly sum = new Array<number>(16).fill(0)
  constructor(top: TransformNode, all: readonly TransformNode[]) {
    const wanted = new Set<TransformNode>(), names = new Set<string>(NEEDS)
    for (const node of all) if (names.has(node.name)) for (let n: TransformNode | null = node; n && n !== top; n = n.parent as TransformNode | null) wanted.add(n)
    const add = (node: TransformNode): number => {
      const at = this.nodes.findIndex(n => n.node === node)
      if (at >= 0) return at
      const parent = node.parent && node.parent !== top ? add(node.parent as TransformNode) : -1
      this.nodes.push({ node, parent }); this.names.push(node.name); this.now.push(new Matrix()); return this.nodes.length - 1
    }
    for (const node of wanted) add(node)
    this.read()
    this.rest = this.now.map(m => m.clone()); this.back = this.rest.map(m => m.clone().invert())
  }
  /** Where they are now, in the space of her file. */
  read() {
    this.nodes.forEach(({ node, parent }, i) => {
      Matrix.ComposeToRef(node.scaling, node.rotationQuaternion ?? Quaternion.FromEulerVector(node.rotation), node.position, this.own)
      if (parent < 0) this.now[i]!.copyFrom(this.own); else this.own.multiplyToRef(this.now[parent]!, this.now[i]!)
    })
  }
  index(name: string) { return this.names.indexOf(name) }
  has(names: readonly string[]) { return names.every(name => this.names.includes(name)) }
  /** Where each begins, in her file. */
  places(): Record<string, Vec3> { return Object.fromEntries(this.names.map((name, i) => [name, this.rest[i]!.getTranslation().asArray() as Vec3])) }
  /** From where something is in her file to where that bone has it now. */
  moved(i: number, out: Matrix) { this.back[i]!.multiplyToRef(this.now[i]!, out) }
  /** The same for what goes with more than one of them. */
  blended(by: readonly (readonly [bone: number, share: number])[], out: Matrix) {
    if (by.length === 1) { this.moved(by[0]![0], out); return }
    const sum = this.sum.fill(0)
    for (const [i, share] of by) { this.moved(i, this.own); const { m } = this.own; for (let k = 0; k < 16; k++) sum[k] = sum[k]! + m[k]! * share }
    Matrix.FromArrayToRef(sum, 0, out)
  }
}

const points = (mesh: AbstractMesh, names: readonly string[]): Skin | null => {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind), indices = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind), weights = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind)
  return positions && indices && weights ? { positions, bones: heaviest(indices, weights, names), boots: mesh.name === 'boots' } : null
}
/** Her measurements as she is now: body sliders and hair included. `seat` is where her wig sits on her as she stands in her file. */
export function measured(bones: Bones, skins: readonly (AbstractMesh | undefined)[], bare: AbstractMesh | undefined, wig: { mesh: AbstractMesh; seat: Matrix } | null): Body | null {
  if (!bones.has(NEEDS)) return null
  const worn = skins.flatMap(mesh => mesh?.skeleton ? [points(mesh, mesh.skeleton.bones.map(bone => bone.name))] : []).filter(found => !!found)
  if (worn.length < skins.length) return null
  const head: number[] = [], over = (mesh: AbstractMesh | undefined, by: Parameters<typeof Vector3.TransformCoordinatesFromFloatsToRef>[3]) => { const p = mesh?.getVerticesData(VertexBuffer.PositionKind), at = new Vector3(); for (let i = 0; p && i < p.length; i += 3) { Vector3.TransformCoordinatesFromFloatsToRef(p[i]!, p[i + 1]!, p[i + 2]!, by, at); head.push(at.x, at.y, at.z) } }
  over(bare, Matrix.IdentityReadOnly); if (wig) over(wig.mesh, wig.seat)
  return measure(bones.places(), worn, head)
}

export class SisterCostume {
  readonly mesh: Mesh
  private readonly paint: ShaderMaterial
  private readonly garment: Garment
  private readonly bones: Bones
  private readonly top: TransformNode
  private readonly scene: Scene
  private readonly seatAt: (readonly [bone: number, share: number])[][]
  private readonly bulkAt: number[]
  /** Each seat from her file to now: in her file's own space for the shader, and in the world for the cloth. */
  private readonly local = SEATS.map(() => Matrix.Identity())
  private readonly wide = SEATS.map(() => Matrix.Identity())
  private readonly bulk = BULK.map(() => Matrix.Identity())
  private readonly into = new Matrix()
  private readonly hips: Vec3
  private clock = 0
  constructor(scene: Scene, top: TransformNode, bones: Bones, outfit: Outfit, body: Body) {
    this.scene = scene; this.top = top; this.bones = bones; this.hips = body.at.Hips!
    this.seatAt = RIDES.map(ride => ride.map(([bone, share]) => [bones.index(bone), share] as const)); this.bulkAt = BULK.map(name => bones.index(LIMBS[name][0]))
    const garment = this.garment = tailored(outfit, body), { mesh: data } = garment, mesh = this.mesh = new Mesh('companion-costume', scene), made = new VertexData()
    made.positions = data.positions; made.normals = data.normals; made.colors = data.colors; made.indices = data.indices; made.applyToMesh(mesh, true)
    mesh.setVerticesData('own', data.own, false, 3)
    const paint = this.paint = new ShaderMaterial('companion-costume', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'normal', 'color', 'own'], uniforms: ['world', 'viewProjection', 'seats', 'eye', 'light', 'time', 'glow'], needAlphaBlending: true })
    // It covers what is behind it like cloth; only its thin places let something through.
    paint.backFaceCulling = false; paint.forceDepthWrite = true; paint.alphaMode = Constants.ALPHA_COMBINE
    mesh.material = paint; mesh.hasVertexAlpha = false; mesh.isPickable = false; mesh.checkCollisions = false; mesh.parent = top
    // Before jellyfish, sparks and panels, which are thinner than it is.
    mesh.alphaIndex = 5
    mesh.setBoundingInfo(new BoundingInfo(new Vector3(-1.1, -0.2, -1.1), new Vector3(1.1, 2.4, 1.1))); mesh.doNotSyncBoundingInfo = false
    this.glow(1)
  }
  /** How bright its own light is; 1 at rest. */
  glow(much: number) { this.paint.setFloat('glow', much) }
  broken(): string { return this.paint.getEffect()?.getCompilationError() ?? '' }
  /** Once a frame, after her bones have moved. `floor` is how high the ground is under her. */
  update(seconds: number, floor: number, wall: Wall | null) {
    const { bones, top, garment, mesh, scene } = this, world = top.computeWorldMatrix(true)
    bones.read()
    this.seatAt.forEach((ride, i) => { bones.blended(ride, this.local[i]!); this.local[i]!.multiplyToRef(world, this.wide[i]!) })
    this.bulkAt.forEach((bone, i) => { bones.moved(bone, this.bulk[i]!); this.bulk[i]!.multiplyToRef(world, this.bulk[i]!) })
    const m = world.m, size = Math.hypot(m[0]!, m[1]!, m[2]!)
    garment.cloth.update(seconds, this.wide.map(w => w.m), this.bulk.map(l => l.m), size, floor, wall)
    world.invertToRef(this.into); garment.lay(this.into.m, place(this.local[0]!.m, this.hips))
    const { positions, normals } = garment.mesh, upTo = garment.moving * 3
    if (upTo) { mesh.getVertexBuffer(VertexBuffer.PositionKind)!.updateDirectly(positions.subarray(0, upTo), 0); mesh.getVertexBuffer(VertexBuffer.NormalKind)!.updateDirectly(normals.subarray(0, upTo), 0) }
    this.clock = (this.clock + seconds) % 3600
    const eye = scene.activeCamera?.globalPosition
    this.paint.setMatrices('seats', this.local).setFloat('time', this.clock)
    if (eye) this.paint.setVector3('eye', eye)
    let light = 0; for (const l of scene.lights) if (l.getClassName() === 'HemisphericLight' && l.isEnabled()) light += (l as HemisphericLight).intensity
    this.paint.setFloat('light', light)
  }
  dispose() { this.mesh.dispose(); this.paint.dispose() }
}

/** The fourth number of a pixel in her suit's picture says how much of it shines by itself. Off, it costs nothing. */
export class SuitLight extends MaterialPluginBase {
  much = 1
  private on = false
  constructor(material: StandardMaterial) { super(material, 'SuitLight', 210, { SUITLIGHT: false }); this._enable(true) }
  get isOn() { return this.on }
  set isOn(on: boolean) { if (on !== this.on) { this.on = on; this.markAllDefinesAsDirty() } }
  override getClassName() { return 'SuitLight' }
  override prepareDefines(defines: MaterialDefines) { (defines as MaterialDefines & { SUITLIGHT: boolean }).SUITLIGHT = this.on }
  override getUniforms() { return { ubo: [{ name: 'suitLight', size: 1, type: 'float' }], fragment: '#ifdef SUITLIGHT\nuniform float suitLight;\n#endif' } }
  override bindForSubMesh(uniforms: UniformBuffer) { if (this.on) uniforms.updateFloat('suitLight', this.much) }
  override getCustomCode(type: string): Nullable<Record<string, string>> {
    return type === 'fragment' ? { CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: '#ifdef SUITLIGHT\nfloat own_ = min(1.0, baseColor.a * suitLight); color.rgb = min(vec3(1.0), mix(color.rgb, baseColor.rgb, own_) + baseColor.rgb * own_ * 0.22);\n#endif' } : null
  }
}

/** Gloves over her own skin: a tint for each point of her body that lies past the edge. */
export function gloved(mesh: Mesh, body: Body | null, names: readonly string[], gloves: Outfit['gloves']) {
  if (!gloves || !body) { if (mesh.isVerticesDataPresent(VertexBuffer.ColorKind)) mesh.removeVerticesData(VertexBuffer.ColorKind); return }
  const p = mesh.getVerticesData(VertexBuffer.PositionKind)!, bones = heaviest(mesh.getVerticesData(VertexBuffer.MatricesIndicesKind)!, mesh.getVerticesData(VertexBuffer.MatricesWeightsKind)!, names), colors = new Float32Array(bones.length * 4).fill(1), hue = Color4.FromHexString(gloves.color + 'ff')
  bones.forEach((bone, i) => {
    const side = bone.startsWith('Left') ? 'left' : bone.startsWith('Right') ? 'right' : null, part = bone.slice(side === 'left' ? 4 : 5)
    if (!side || !['Arm', 'ForeArm', 'Hand'].includes(part)) return
    if (part === 'Arm' && body.limbs[side === 'left' ? 'leftArm' : 'rightArm'].find([p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!])[0] < gloves.up) return
    // Her skin is under it, and multiplies.
    colors.set([hue.r / SKIN[0]!, hue.g / SKIN[1]!, hue.b / SKIN[2]!, 1], i * 4)
  })
  mesh.setVerticesData(VertexBuffer.ColorKind, colors); mesh.useVertexColors = true; mesh.hasVertexAlpha = false
}
/** Skin that gloves are tinted over: between the two sisters' own. */
const SKIN = [0.88, 0.62, 0.46]

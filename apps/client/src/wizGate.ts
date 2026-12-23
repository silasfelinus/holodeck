// The way down to WizBattle: a sewer mouth in Cube World's studio, with somebody
// on either side of it who has clearly been in there before. Walk in, or click
// it from near by. It is drawn like the arena under it, so that nobody wonders
// where it goes.
import { DynamicTexture, Mesh, MeshBuilder, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Scene, ShaderMaterial } from '@babylonjs/core'
import type { Vec3 } from '../../../packages/wizbattle/arena.ts'
import { CUBE_STAGE, WIZ_GATE, cubeStagePoint, wizGateLocal } from './spaceLayout'
import { castGate, rgb } from './wizArena'
import { coatOf, growBody } from './wizBodies'
import type { Flesh } from './wizBodies'
import { GATE_SIGN, paintGate } from './wizHud'
import { bodyMaterial, paperMaterial, solidMaterial } from './wizShaders'

const REACH = 9
/** The two who stand beside it: what they grew, whose skin, and where, in the gate's own metres. */
const DOORMEN = [
  { taken: ['gigantigoo', 'thick-skin', 'spare-arm'], coat: 3, weapon: 'glob', at: [-2.3, 0, -0.75], yaw: Math.PI - 0.45, size: 1.12 },
  { taken: ['cinder-gland', 'cinder-gland', 'rubber-riot', 'spore-turret'], coat: 1, weapon: 'gel', at: [2.2, 0, -0.75], yaw: Math.PI + 0.5, size: 0.98 },
] as const

export class WizGate {
  private readonly root: TransformNode
  private readonly meshes: AbstractMesh[] = []
  private readonly solid: ShaderMaterial
  private readonly paper: ShaderMaterial
  private readonly sign: DynamicTexture
  private readonly bodies: { paint: ShaderMaterial; ink: ShaderMaterial }[] = []
  private readonly arrow: Mesh
  private was: Vec3 | null = null
  private now = 0

  constructor(private readonly scene: Scene, private readonly enter: () => void) {
    this.root = new TransformNode('wiz-gate', scene)
    this.root.position.set(...WIZ_GATE.at); this.root.rotation.y = WIZ_GATE.yaw
    this.solid = solidMaterial(scene)
    const cast = castGate(), arch = new Mesh('wiz-gate-arch', scene), data = new VertexData()
    data.positions = cast.positions; data.normals = cast.normals; data.colors = cast.colors; data.indices = cast.indices; data.applyToMesh(arch)
    arch.setVerticesData('lights', cast.lights, false, 4); arch.setVerticesData('face', cast.faces, false, 4); arch.setVerticesData('rim', cast.rims, false, 2)
    arch.hasVertexAlpha = false; arch.material = this.solid; arch.isPickable = true
    // Nobody walks into the back of it, or through its posts.
    const wall = (name: string, size: Vec3, at: Vec3) => { const m = MeshBuilder.CreateBox('wiz-gate-' + name, { width: size[0], height: size[1], depth: size[2] }, scene); m.position.set(at[0], at[1], at[2]); m.isVisible = false; m.isPickable = false; m.checkCollisions = true; return m }
    this.sign = new DynamicTexture('wiz-gate-sign', GATE_SIGN, scene, true); this.sign.wrapU = this.sign.wrapV = Texture.CLAMP_ADDRESSMODE; this.sign.anisotropicFilteringLevel = 4
    paintGate(this.sign.getContext() as CanvasRenderingContext2D); this.sign.update(true)
    this.paper = paperMaterial(scene, 'gate'); this.paper.setTexture('picture', this.sign)
    const board = MeshBuilder.CreatePlane('wiz-gate-sign', { width: 3.3, height: 3.3 * GATE_SIGN.board / GATE_SIGN.width }, scene), cut = 1 - GATE_SIGN.board / GATE_SIGN.height
    board.position.set(0, 3.42, -0.42); board.material = this.paper; board.isPickable = true
    board.setVerticesData('uv', [0, cut, 1, cut, 1, 1, 0, 1])
    // It is round to the right of whoever comes in, so an arrow over the stage says so.
    this.arrow = MeshBuilder.CreatePlane('wiz-gate-arrow', { width: 1.7, height: 1.7 * (GATE_SIGN.height - GATE_SIGN.board) / GATE_SIGN.width }, scene)
    this.arrow.setVerticesData('uv', [0, 0, 1, 0, 1, cut, 0, cut])
    this.arrow.position.set(...cubeStagePoint([2.35, 2.95, 4.6])); this.arrow.rotation.y = CUBE_STAGE.yaw; this.arrow.material = this.paper; this.arrow.isPickable = false
    this.meshes.push(arch, board, wall('back', [3.2, 3, 0.3], [0, 1.5, 0.6]), wall('left', [0.55, 3, 0.8], [-1.38, 1.5, 0]), wall('right', [0.55, 3, 0.8], [1.38, 1.5, 0]))
    for (const [i, who] of DOORMEN.entries()) {
      const flesh = growBody(who.taken, who.coat, who.weapon), paint = bodyMaterial(scene, 0), ink = bodyMaterial(scene, 0.02)
      for (const [n, material] of [paint, ink].entries()) {
        const mesh = body(scene, 'wiz-doorman-' + i + (n ? '-ink' : ''), flesh)
        mesh.material = material; mesh.position.set(who.at[0], who.at[1], who.at[2]); mesh.rotation.y = who.yaw; mesh.scaling.setAll(who.size); mesh.isPickable = n === 0
        material.setVector3('home', this.root.position); material.setVector4('squash', { x: 1, y: 1, z: 0, w: 0 } as never)
        this.meshes.push(mesh)
      }
      const rim = rgb(coatOf(who.coat).trunks)
      paint.setVector3('light', { x: 0.85, y: 0.72, z: 0.95 } as never); paint.setVector4('state', { x: 0, y: 0, z: 0, w: 0 } as never); paint.setVector3('rimTone', { x: rim[0], y: rim[1], z: rim[2] } as never)
      this.bodies.push({ paint, ink })
    }
    for (const mesh of this.meshes) mesh.parent = this.root
  }

  /** Runs while somebody stands in the studio. True on the frame in which they walk in. */
  update(inside: boolean, here: { x: number; y: number; z: number } | null | undefined, deltaMs: number) {
    if (!inside || !here) { this.was = null; return false }
    this.now += Math.min(deltaMs, 100) / 1000
    const at = wizGateLocal([here.x, here.y, here.z]), was = this.was
    this.was = at
    this.solid.setFloat('now', this.now)
    this.bodies.forEach(({ paint, ink }, i) => { for (const m of [paint, ink]) { m.setFloat('now', this.now); m.setVector3('eye', here as Vector3); m.setVector4('gait', { x: this.now * (1.6 + i * 0.5), y: 0.1, z: 0.1, w: i * 3 } as never) } })
    // From the front only, and only by a step: whoever is set down in the mouth of it has not walked in.
    if (!was || was[2] >= -0.3 || at[2] < -0.3 || at[2] > 1.4 || Math.abs(at[0]) > 1.1 || Math.hypot(at[0] - was[0], at[2] - was[2]) > 2) return false
    this.was = null
    this.enter()
    return true
  }
  /** Clicked, or pointed at from near by: the gate, or either of the two who show people in. */
  pick(info: PickingInfo | null | undefined, eye: { x: number; y: number; z: number }) {
    const mesh = info?.hit ? info.pickedMesh : null
    if (!mesh || !this.meshes.includes(mesh)) return false
    const at = wizGateLocal([eye.x, eye.y, eye.z])
    if (at[2] < 0 && Math.hypot(at[0], at[2]) < REACH) this.enter()
    return true
  }
  dispose() { this.arrow.dispose(); for (const mesh of this.meshes) mesh.dispose(); for (const { paint, ink } of this.bodies) { paint.dispose(); ink.dispose() } this.sign.dispose(); this.paper.dispose(); this.solid.dispose(); this.root.dispose() }
}
function body(scene: Scene, name: string, flesh: Flesh) {
  const mesh = new Mesh(name, scene), data = new VertexData()
  data.positions = flesh.positions; data.normals = flesh.normals; data.colors = flesh.colors; data.indices = flesh.indices
  data.applyToMesh(mesh); mesh.setVerticesData('limb', flesh.limbs, false, 4); mesh.hasVertexAlpha = false
  return mesh
}

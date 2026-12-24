// Draws a pair of hands from their joints, wherever the joints come from: as
// the WebXR project's own hand model (MIT licensed, kept with Kind Robots'
// public files), with its mesh drawn on it in light or left smooth; or, until
// that has arrived and for whoever picks them, as rounded bones.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, ShaderMaterial, StandardMaterial, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { EquipmentPalette } from './equipmentPalette'
import { HAND_BONES, HAND_JOINTS } from './handJoints.ts'
import { HAND_FRAGMENT, HAND_VERTEX } from './handShaders.ts'
import { JOINTS, readHand, skinRows } from './handSkeleton.ts'
import type { HandModel, HandSide } from './handSkeleton.ts'
import { fetchRoomSet } from './roomSet'
import type { HandLook } from './xrFit'

export const SIDES = ['left', 'right'] as const
/** One hand this frame: its joints in the world and how thick each is; `pinch` lights the fingertips. */
export type DrawnHand = { joints: Float32Array; radii: ArrayLike<number>; pinch: number }
type Skin = { model: HandModel; mesh: Mesh; material: ShaderMaterial; rows: number[] }
const BONES = HAND_BONES.map(([from, to]) => [HAND_JOINTS.indexOf(from), HAND_JOINTS.indexOf(to)] as const)

export class HandSkins {
  private readonly skins: Partial<Record<HandSide, Skin>> = {}
  private readonly bones: Mesh
  private readonly bone: StandardMaterial
  private readonly matrices = new Float32Array(16 * BONES.length * 2)
  private asked = false
  private gone = false
  private look: HandLook = 'mesh'
  private readonly line = new Color3(0.35, 0.86, 0.78)
  private readonly scene: Scene
  private readonly canvas: HTMLCanvasElement

  constructor(scene: Scene, canvas: HTMLCanvasElement) {
    this.scene = scene; this.canvas = canvas
    this.bone = new StandardMaterial('hand-bones', scene)
    this.bone.diffuseColor = Color3.FromHexString('#8fb8d8'); this.bone.emissiveColor = Color3.FromHexString('#1d3346'); this.bone.specularColor = new Color3(0.1, 0.1, 0.1)
    this.bones = MeshBuilder.CreateCapsule('player-hand-bones', { height: 1, radius: 0.5, tessellation: 8, capSubdivisions: 2, subdivisions: 1 }, scene)
    this.bones.material = this.bone
    this.bones.thinInstanceSetBuffer('matrix', this.matrices, 16, false)
    this.quiet(this.bones)
  }
  private quiet(mesh: Mesh) { mesh.isPickable = false; mesh.checkCollisions = false; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false) }
  get meshes() { return [this.bones, ...SIDES.flatMap(side => this.skins[side]?.mesh ?? [])] }
  /** The model of this hand, once it is here. */
  model(side: HandSide) { return this.skins[side]?.model }

  /** Fetches the model the first time somebody has hands to draw. */
  load() {
    if (this.asked) return
    this.asked = true
    void fetchRoomSet('hands').then(files => {
      if (this.gone || !files) { this.canvas.dataset.handModel = 'none'; return }
      for (const side of SIDES) { const file = files.get('hand-' + side + '.glb'), model = file && readHand(file); if (model) this.skins[side] = this.build(side, model) }
      this.paint()
      this.canvas.dataset.handModel = SIDES.filter(side => this.skins[side]).join(' ') || 'none'
    }, () => { this.canvas.dataset.handModel = 'none' })
  }
  private build(side: HandSide, model: HandModel): Skin {
    const { scene } = this, engine = scene.getEngine(), mesh = new Mesh('player-hand-' + side, scene), data = new VertexData()
    data.positions = model.positions; data.normals = model.normals
    data.indices = Uint32Array.from({ length: model.positions.length / 3 }, (_, i) => i)
    data.applyToMesh(mesh)
    for (const [kind, values, size] of [['joints', model.joints, 4], ['weights', model.weights, 4], ['edges', model.edges, 4], ['cuff', model.cuff, 1]] as const) mesh.setVerticesBuffer(new VertexBuffer(engine, values, kind, false, false, size))
    const material = new ShaderMaterial('player-hand-' + side, scene, { vertexSource: HAND_VERTEX, fragmentSource: HAND_FRAGMENT },
      { attributes: ['position', 'normal', 'joints', 'weights', 'edges', 'cuff'], uniforms: ['world', 'viewProjection', 'rows', 'eye', 'body', 'line', 'mesh', 'pinch'] })
    const rows = new Array<number>(JOINTS * 12).fill(0)
    material.setArray4('rows', rows).setVector3('eye', Vector3.Zero()).setFloat('pinch', 0)
    mesh.material = material
    this.quiet(mesh)
    return { model, mesh, material, rows }
  }
  setLook(look: HandLook) { this.look = look; this.paint() }
  /** The lines and the light round the edge take the equipment's own accent. */
  setPalette(palette: EquipmentPalette) { this.line.copyFrom(Color3.FromHexString(palette.accent)); this.paint() }
  private paint() {
    const smooth = this.look === 'smooth'
    for (const side of SIDES) this.skins[side]?.material.setFloat('mesh', smooth ? 0 : 1)
      .setColor3('body', smooth ? new Color3(0.70, 0.78, 0.88) : new Color3(0.10, 0.20, 0.33)).setColor3('line', this.line)
  }

  private readonly up = Vector3.Up()
  private readonly axis = new Vector3()
  private readonly middle = new Vector3()
  private readonly turn = new Quaternion()
  private readonly scale = new Vector3()
  private readonly matrix = new Matrix()
  /** This frame's hands, each drawn or left out. */
  draw(hands: Partial<Record<HandSide, DrawnHand>>, eye: Vector3) {
    let bones = 0
    for (const side of SIDES) {
      const hand = hands[side], skin = this.look === 'bones' ? undefined : this.skins[side]
      this.skins[side]?.mesh.setEnabled(!!hand && !!skin)
      if (!hand) continue
      if (skin) {
        skinRows(skin.rows, hand.joints, skin.model.bind)
        skin.material.setFloat('pinch', hand.pinch).setVector3('eye', eye)
        continue
      }
      const m = hand.joints
      for (const [a, b] of BONES) {
        const i = a * 16 + 12, j = b * 16 + 12, wide = Math.min(hand.radii[a]!, hand.radii[b]!)
        this.axis.set(m[j]! - m[i]!, m[j + 1]! - m[i + 1]!, m[j + 2]! - m[i + 2]!)
        const length = Math.max(1e-4, this.axis.length())
        this.axis.scaleInPlace(1 / length)
        Quaternion.FromUnitVectorsToRef(this.up, this.axis, this.turn)
        this.middle.set((m[i]! + m[j]!) / 2, (m[i + 1]! + m[j + 1]!) / 2, (m[i + 2]! + m[j + 2]!) / 2)
        this.scale.set(wide * 1.9, length + wide, wide * 1.9)
        Matrix.ComposeToRef(this.scale, this.turn, this.middle, this.matrix)
        this.matrix.copyToArray(this.matrices, bones++ * 16)
      }
    }
    this.bones.setEnabled(bones > 0)
    if (bones) { this.bones.thinInstanceCount = bones; this.bones.thinInstanceBufferUpdated('matrix') }
  }
  dispose() {
    this.gone = true
    this.bones.dispose(); this.bone.dispose()
    for (const side of SIDES) { this.skins[side]?.mesh.dispose(); this.skins[side]?.material.dispose() }
    delete this.canvas.dataset.handModel
  }
}

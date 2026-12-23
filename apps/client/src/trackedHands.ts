// The player's own hands, when the headset tracks them: put the controllers
// down to hold real drumsticks or play a real keyboard, and the hands stay in
// view (owner direction 2026-12-23: training "in sync with playing for
// reals"). Joints come from WebXR's hand input and are drawn as rounded bones
// in two draws. They live in the headset for a frame and are never stored or
// sent. A fist at the drums is drawn holding a stick.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { HAND_BONES, HAND_JOINTS, STICK, stickInHand } from './handJoints.ts'
import type { P3 } from './handJoints.ts'

export type HandSide = 'left' | 'right'
const TIPS = HAND_JOINTS.filter(name => name.endsWith('-tip'))
/** `stick` is a hand closed round one, whose fingertip is nowhere near what it strikes. */
export type TrackedFinger = { side: HandSide; position: Vector3; rotation: null; stick: boolean; /** What strikes: the stick's tip, or the first finger's. */ end: Vector3; /** All five fingertips, thumb first. */ fingertips: Vector3[] }

export class TrackedHands {
  private readonly bones: Mesh
  private readonly sticks: Mesh
  private readonly matrices = new Float32Array(16 * HAND_BONES.length * 2)
  private readonly stickMatrices = new Float32Array(32)
  private readonly owned: { dispose(): void }[] = []
  /** The fingertips that can touch and measure, as of the last frame. */
  readonly fingers: TrackedFinger[] = []
  private readonly holding = new Set<HandSide>()

  constructor(scene: Scene) {
    const skin = new StandardMaterial('tracked-hand', scene)
    skin.diffuseColor = Color3.FromHexString('#8fb8d8')
    skin.emissiveColor = Color3.FromHexString('#1d3346')
    skin.specularColor = new Color3(0.1, 0.1, 0.1)
    const wood = new StandardMaterial('tracked-stick', scene)
    wood.diffuseColor = Color3.FromHexString('#d8b27a')
    wood.emissiveColor = Color3.FromHexString('#4a3a22')
    this.bones = MeshBuilder.CreateCapsule('tracked-hand-bones', { height: 1, radius: 0.5, tessellation: 8, capSubdivisions: 2, subdivisions: 1 }, scene)
    this.sticks = MeshBuilder.CreateCylinder('tracked-sticks', { height: 1, diameterBottom: 1, diameterTop: 0.62, tessellation: 10 }, scene)
    this.bones.material = skin
    this.sticks.material = wood
    this.bones.thinInstanceSetBuffer('matrix', this.matrices, 16, false)
    this.sticks.thinInstanceSetBuffer('matrix', this.stickMatrices, 16, false)
    for (const mesh of [this.bones, this.sticks]) { mesh.isPickable = false; mesh.checkCollisions = false; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false) }
    this.owned.push(this.bones, this.sticks, skin, wood)
  }
  get meshes() { return [this.bones, this.sticks] }

  private readonly up = Vector3.Up()
  private readonly axis = new Vector3()
  private readonly middle = new Vector3()
  private readonly turn = new Quaternion()
  private readonly scale = new Vector3()
  private readonly matrix = new Matrix()
  private bone(into: Float32Array, index: number, a: P3, b: P3, wide: number, over: number) {
    this.axis.set(b.x - a.x, b.y - a.y, b.z - a.z)
    const length = Math.max(1e-4, this.axis.length())
    this.axis.scaleInPlace(1 / length)
    Quaternion.FromUnitVectorsToRef(this.up, this.axis, this.turn)
    this.middle.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.scale.set(wide, length + over, wide)
    Matrix.ComposeToRef(this.scale, this.turn, this.middle, this.matrix)
    this.matrix.copyToArray(into, index * 16)
  }

  /** Reads this frame's joints; `sticks` draws one in each fist. */
  update(frame: XRFrame | null, sources: Iterable<XRInputSource>, space: XRReferenceSpace, sticks: boolean) {
    this.fingers.length = 0
    let bones = 0, held = 0
    if (frame?.getJointPose) for (const source of sources) {
      const side = source.handedness
      if (!source.hand || (side !== 'left' && side !== 'right')) continue
      const at = new Map<string, P3 & { r: number }>()
      for (const name of HAND_JOINTS) {
        const joint = source.hand.get(name as XRHandJoint)
        const pose = joint && frame.getJointPose(joint, space)
        // WebXR is right-handed; the scene is left-handed.
        if (pose) at.set(name, { x: pose.transform.position.x, y: pose.transform.position.y, z: -pose.transform.position.z, r: pose.radius ?? 0.008 })
      }
      if (at.size < HAND_JOINTS.length) continue
      for (const [from, to] of HAND_BONES) {
        const a = at.get(from)!, b = at.get(to)!
        this.bone(this.matrices, bones++, a, b, Math.min(a.r, b.r) * 1.9, Math.min(a.r, b.r))
      }
      const tip = at.get('index-finger-tip')!
      const stick = sticks ? stickInHand(name => at.get(name), this.holding.has(side)) : undefined
      if (stick) this.holding.add(side); else this.holding.delete(side)
      const vector = (p: P3) => new Vector3(p.x, p.y, p.z)
      this.fingers.push({ side, position: vector(tip), rotation: null, stick: !!stick, end: vector(stick?.tip ?? tip), fingertips: TIPS.map(name => vector(at.get(name)!)) })
      if (stick) this.bone(this.stickMatrices, held++, stick.butt, stick.tip, STICK.wide, 0)
    }
    this.show(this.bones, bones)
    this.show(this.sticks, held)
  }
  private show(mesh: Mesh, count: number) {
    mesh.setEnabled(count > 0)
    if (!count) return
    mesh.thinInstanceCount = count
    mesh.thinInstanceBufferUpdated('matrix')
  }
  clear() { this.fingers.length = 0; this.bones.setEnabled(false); this.sticks.setEnabled(false) }
  dispose() { for (const thing of this.owned) thing.dispose() }
}

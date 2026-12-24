// The player's own hands, when the headset tracks them: put the controllers
// down to hold real drumsticks or play a real keyboard, and the hands stay in
// view (owner direction 2026-12-23: training "in sync with playing for
// reals"). Joints come from WebXR's hand input, live in the headset for a frame
// and are never stored or sent. playerHands.ts draws them; a fist at the drums
// is drawn here holding a stick.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { HAND_JOINTS, STICK, stickInHand } from './handJoints.ts'
import type { P3 } from './handJoints.ts'
import { INDEX_TIP, JOINTS, jointIndex, otherHanded } from './handSkeleton.ts'
import type { HandSide } from './handSkeleton.ts'

export type { HandSide } from './handSkeleton.ts'
const TIPS = HAND_JOINTS.filter(name => name.endsWith('-tip')).map(jointIndex)
/** `stick` is a hand closed round one, whose fingertip is nowhere near what it strikes. */
export type TrackedFinger = { side: HandSide; position: Vector3; rotation: null; stick: boolean; /** What strikes: the stick's tip, or the first finger's. */ end: Vector3; /** All five fingertips, thumb first. */ fingertips: Vector3[] }
/** One hand's joints in the scene, as of the last frame. */
export type TrackedHand = { source: XRInputSource; joints: Float32Array; radii: Float32Array; seen: boolean }

export class TrackedHands {
  private readonly sticks: Mesh
  private readonly stickMatrices = new Float32Array(32)
  private readonly wood: StandardMaterial
  /** The fingertips that can touch and measure, as of the last frame. */
  readonly fingers: TrackedFinger[] = []
  readonly hands = new Map<HandSide, TrackedHand>()
  private readonly holding = new Set<HandSide>()
  private readonly spaces = new WeakMap<XRHand, XRJointSpace[]>()

  constructor(scene: Scene) {
    const wood = this.wood = new StandardMaterial('tracked-stick', scene)
    wood.diffuseColor = Color3.FromHexString('#d8b27a')
    wood.emissiveColor = Color3.FromHexString('#4a3a22')
    this.sticks = MeshBuilder.CreateCylinder('tracked-sticks', { height: 1, diameterBottom: 1, diameterTop: 0.62, tessellation: 10 }, scene)
    this.sticks.material = wood
    this.sticks.thinInstanceSetBuffer('matrix', this.stickMatrices, 16, false)
    this.sticks.isPickable = false; this.sticks.checkCollisions = false; this.sticks.alwaysSelectAsActiveMesh = true; this.sticks.setEnabled(false)
  }
  get meshes() { return [this.sticks] }

  private readonly up = Vector3.Up()
  private readonly axis = new Vector3()
  private readonly middle = new Vector3()
  private readonly turn = new Quaternion()
  private readonly scale = new Vector3()
  private readonly matrix = new Matrix()
  private stick(index: number, a: P3, b: P3) {
    this.axis.set(b.x - a.x, b.y - a.y, b.z - a.z)
    const length = Math.max(1e-4, this.axis.length())
    this.axis.scaleInPlace(1 / length)
    Quaternion.FromUnitVectorsToRef(this.up, this.axis, this.turn)
    this.middle.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.scale.set(STICK.wide, length, STICK.wide)
    Matrix.ComposeToRef(this.scale, this.turn, this.middle, this.matrix)
    this.matrix.copyToArray(this.stickMatrices, index * 16)
  }

  /** All of a hand's joints, or false when the headset does not see every one. */
  private read(frame: XRFrame, hand: XRHand, space: XRReferenceSpace, into: TrackedHand) {
    let joints = this.spaces.get(hand)
    if (!joints) {
      const all = HAND_JOINTS.map(name => hand.get(name as XRHandJoint))
      if (all.some(joint => !joint)) return false
      this.spaces.set(hand, joints = all as XRJointSpace[])
    }
    if (frame.fillPoses && frame.fillJointRadii) {
      if (!frame.fillPoses(joints, space, into.joints)) return false
      if (!frame.fillJointRadii(joints, into.radii)) into.radii.fill(0.008)
    } else for (let i = 0; i < JOINTS; i++) {
      const pose = frame.getJointPose?.(joints[i]!, space)
      if (!pose) return false
      into.joints.set(pose.transform.matrix, i * 16); into.radii[i] = pose.radius ?? 0.008
    }
    // WebXR is right-handed; the scene is left-handed.
    for (let i = 0; i < JOINTS; i++) { otherHanded(into.joints, i * 16); if (!(into.radii[i]! > 0)) into.radii[i] = 0.008 }
    return true
  }

  /** Reads this frame's joints; `sticks` draws one in each fist. */
  update(frame: XRFrame | null, sources: Iterable<XRInputSource>, space: XRReferenceSpace, sticks: boolean) {
    this.fingers.length = 0
    for (const hand of this.hands.values()) hand.seen = false
    let held = 0
    if (frame) for (const source of sources) {
      const side = source.handedness
      if (!source.hand || (side !== 'left' && side !== 'right')) continue
      let hand = this.hands.get(side)
      if (!hand) this.hands.set(side, hand = { source, joints: new Float32Array(JOINTS * 16), radii: new Float32Array(JOINTS), seen: false })
      hand.source = source
      if (!this.read(frame, source.hand, space, hand)) continue
      hand.seen = true
      const m = hand.joints, vector = (joint: number) => new Vector3(m[joint * 16 + 12]!, m[joint * 16 + 13]!, m[joint * 16 + 14]!)
      const stick = sticks ? stickInHand(name => vector(jointIndex(name)), this.holding.has(side)) : undefined
      if (stick) this.holding.add(side); else this.holding.delete(side)
      const position = vector(INDEX_TIP)
      this.fingers.push({ side, position, rotation: null, stick: !!stick, end: stick ? new Vector3(stick.tip.x, stick.tip.y, stick.tip.z) : position.clone(), fingertips: TIPS.map(vector) })
      if (stick) this.stick(held++, stick.butt, stick.tip)
    }
    this.sticks.setEnabled(held > 0)
    if (held) { this.sticks.thinInstanceCount = held; this.sticks.thinInstanceBufferUpdated('matrix') }
  }
  clear() { this.fingers.length = 0; for (const hand of this.hands.values()) hand.seen = false; this.sticks.setEnabled(false) }
  dispose() { this.sticks.dispose(); this.wood.dispose() }
}

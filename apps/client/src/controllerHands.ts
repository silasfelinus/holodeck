import {
  BoundingInfo,
  Color3,
  Matrix,
  MeshBuilder,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  WebXRState,
} from '@babylonjs/core'
import type { Mesh, WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import type { EquipmentPalette } from './equipmentPalette'
import { handCurl } from './handPose'
import type { HandCurl } from './handPose'
import { DEFAULT_FIT, fitLabel, fitQuaternion } from './xrFit'
import type { FitAngles } from './xrFit'

// Local-only, controller-driven hands built from primitives: a palm, a cuff
// and jointed fingers that curl with the trigger (index), squeeze (other
// fingers) and a thumb that rests on the buttons when you touch them. Bright,
// lightly self-lit materials so they read in a dim room. No online model
// repository, network state, collision or selection targets; Unreal's template
// hands are Unreal-only content. playerHands.ts draws its model in the glove's
// place, on the same root, unless the glove is chosen.
//
// A glove is twenty pieces in three colours. Each colour is one mesh drawn with
// all its pieces at once, and where they are is worked out only when a finger moves: as
// forty separate objects they were most of what the page checked for each eye (t-032).
type Finger = { joints: [Joint, Joint]; kind: 'index' | 'grip' | 'thumb' }
/** Where a finger bends: placed on the glove or on the joint before it, turned a little sideways, and curled. */
type Joint = { parent: Joint | null; at: Vector3; yaw: number; curl: number; matrix: Matrix }
type Vec = [number, number, number]
type Piece = { joint: Joint | null; local: Matrix }
type Hand = { root: TransformNode; fingers: Finger[]; joints: Joint[]; parts: { mesh: Mesh; pieces: Piece[]; matrices: Float32Array }[]; curled: string; curl: HandCurl }
/** The middle of the glove's cuff, in the hand root's own space (fingers along +Z). */
const WRIST = new Vector3(0, 0, -0.045)
/** The end of the first finger, from its last joint. */
const INDEX_TIP = new Vector3(0, 0, 0.033)

export function attachControllerHands(
  scene: Scene,
  xr: WebXRDefaultExperience,
  canvas: HTMLCanvasElement,
) {
  const hands = new Map<WebXRInputSource, Hand>()
  // How the glove is turned on the controller: this headset's saved fit.
  let fit: FitAngles = DEFAULT_FIT.hands
  // How big the gloves are drawn: this headset's saved hand size.
  let size = DEFAULT_FIT.handSize / 100
  function turn(controller: WebXRInputSource, root: TransformNode) {
    root.scaling.setAll(size)
    const q = fitQuaternion(fit, controller.inputSource.handedness === 'left')
    if (root.rotationQuaternion) root.rotationQuaternion.set(...q)
    else root.rotationQuaternion = new Quaternion(...q)
  }
  const base = new StandardMaterial('local-glove-base', scene)
  const skin = new StandardMaterial('local-glove', scene)
  const accent = new StandardMaterial('local-glove-accent', scene)
  for (const material of [base, skin, accent]) {
    material.specularColor = new Color3(0.18, 0.18, 0.18)
    material.specularPower = 24
  }
  function paint(palette: EquipmentPalette) {
    base.diffuseColor = Color3.FromHexString(palette.base)
    base.emissiveColor = base.diffuseColor.scale(0.28)
    skin.diffuseColor = Color3.FromHexString(palette.trim).scale(0.82)
    skin.emissiveColor = skin.diffuseColor.scale(0.16)
    accent.diffuseColor = Color3.FromHexString(palette.accent)
    accent.emissiveColor = accent.diffuseColor.scale(0.42)
  }
  paint({ base: '#263c58', accent: '#58dbc6', trim: '#e0f3d9' })
  // All pieces are the same low-poly rounded form. Overlapping
  // ellipsoids give the glove a tapered silhouette instead of squared joints.
  const turned = new Matrix()
  function place(joint: Joint) {
    Matrix.RotationYawPitchRollToRef(joint.yaw, joint.curl, 0, joint.matrix)
    joint.matrix.setTranslation(joint.at)
    if (joint.parent) { joint.matrix.multiplyToRef(joint.parent.matrix, turned); joint.matrix.copyFrom(turned) }
  }

  function create(controller: WebXRInputSource) {
    const root = new TransformNode('local-hand-' + controller.uniqueId, scene)
    root.parent = controller.grip!
    root.setEnabled(false)
    turn(controller, root)
    const side = controller.inputSource.handedness === 'left' ? 1 : -1
    const joints: Joint[] = [], pieces = new Map<StandardMaterial, Piece[]>([[base, []], [skin, []], [accent, []]])
    const form = (joint: Joint | null, [x, y, z]: Vec, at: Vec, material: StandardMaterial) =>
      pieces.get(material)!.push({ joint, local: Matrix.Compose(new Vector3(x, y, z), Quaternion.Identity(), new Vector3(...at)) })
    const joint = (parent: Joint | null, at: Vec, yaw = 0): Joint => {
      const made = { parent, at: new Vector3(...at), yaw, curl: 0, matrix: new Matrix() }
      joints.push(made)
      return made
    }
    const finger = (x: number, z: number, length: number, width: number, kind: Finger['kind']): Finger => {
      const knuckle = joint(null, [x, 0, z], x * 2.3), middle = joint(knuckle, [0, 0, length * 0.49])
      form(knuckle, [width, width, length * 0.66], [0, 0, length * 0.24], base)
      form(knuckle, [width * 0.75, 0.009, length * 0.27], [0, width * 0.41, length * 0.17], skin)
      form(middle, [width * 0.8, width * 0.85, length * 0.62], [0, 0, length * 0.19], base)
      return { joints: [knuckle, middle], kind }
    }
    // The palm, its tapered backplate and inlaid seam, the cuff, its band and the wrist light.
    form(null, [0.085, 0.037, 0.105], [0, 0, 0.017], base)
    form(null, [0.061, 0.018, 0.074], [0, 0.015, 0.014], skin)
    form(null, [0.012, 0.005, 0.048], [side * 0.008, 0.025, 0.012], accent)
    form(null, [0.065, 0.044, 0.067], [0, 0, -0.036], base)
    form(null, [0.066, 0.045, 0.026], [0, 0, -0.052], skin)
    form(null, [0.015, 0.005, 0.016], [0, 0.022, -0.051], accent)
    const fingers = [-1.5, -0.5, 0.5, 1.5].map((slot, i) =>
      finger(slot * 0.019 * -side, [0.049, 0.058, 0.054, 0.046][i]!,
        [0.066, 0.074, 0.07, 0.057][i]!, [0.018, 0.019, 0.018, 0.016][i]!, i === 0 ? 'index' : 'grip'))
    const thumbBase = joint(null, [side * 0.034, -0.006, 0.003], side * 0.7), thumbTip = joint(thumbBase, [0, 0, 0.031])
    form(thumbBase, [0.025, 0.024, 0.051], [0, 0, 0.016], base)
    form(thumbTip, [0.019, 0.019, 0.038], [0, 0, 0.011], base)
    fingers.push({ joints: [thumbBase, thumbTip], kind: 'thumb' })
    const parts = [...pieces].map(([material, list]) => {
      const mesh = MeshBuilder.CreateSphere('local-glove-piece', { diameter: 1, segments: 6 }, scene)
      mesh.parent = root; mesh.material = material
      mesh.isPickable = false; mesh.checkCollisions = false
      const matrices = new Float32Array(list.length * 16)
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
      // Every pose a hand can take, once and for all.
      mesh.setBoundingInfo(new BoundingInfo(new Vector3(-0.16, -0.16, -0.16), new Vector3(0.16, 0.16, 0.16)))
      return { mesh, pieces: list, matrices }
    })
    const hand: Hand = { root, fingers, joints, parts, curled: '', curl: handCurl(undefined) }
    hands.set(controller, hand)
    return hand
  }

  const world = new Matrix()
  function pose(controller: WebXRInputSource, hand: Hand) {
    const pad = controller.inputSource.gamepad
    const curl = handCurl(pad?.mapping === 'xr-standard' ? Array.from(pad.buttons) : undefined)
    // A trigger's reading trembles: a thousandth of a turn is nothing to see.
    const curled = [curl.index, curl.grip, curl.thumb].map(v => v.toFixed(3)).join()
    if (curled === hand.curled) return
    hand.curled = curled
    hand.curl = curl
    for (const f of hand.fingers) {
      const amount = curl[f.kind]
      if (f.kind === 'thumb') { f.joints[0].curl = amount * 0.6; f.joints[1].curl = amount }
      else { f.joints[0].curl = amount; f.joints[1].curl = amount * 1.1 }
    }
    // In the order they were made: a joint after the one it hangs on.
    for (const joint of hand.joints) place(joint)
    for (const { mesh, pieces, matrices } of hand.parts) {
      pieces.forEach(({ joint, local }, i) => (joint ? local.multiplyToRef(joint.matrix, world) : local).copyToArray(matrices, i * 16))
      mesh.thinInstanceBufferUpdated('matrix')
    }
  }

  function remove(controller: WebXRInputSource) {
    hands.get(controller)?.root.dispose()
    hands.delete(controller)
    updateCount()
  }
  function updateCount() {
    canvas.dataset.xrHands = String([...hands.values()].filter(hand => hand.root.isEnabled()).length)
  }
  function clear() {
    for (const hand of hands.values()) hand.root.dispose()
    hands.clear()
    updateCount()
  }

  const removed = xr.input.onControllerRemovedObservable.add(remove)
  const state = xr.baseExperience.onStateChangedObservable.add(value => {
    if (value !== WebXRState.IN_XR) clear()
  })
  const manager = xr.baseExperience.sessionManager
  const frames = manager.onXRFrameObservable.add(frame => {
    if (xr.baseExperience.state !== WebXRState.IN_XR) return
    const live = new Set(xr.input.controllers)
    for (const controller of hands.keys()) {
      if (!live.has(controller)) remove(controller)
    }
    for (const controller of live) {
      const source = controller.inputSource
      if (
        source.targetRayMode !== 'tracked-pointer' ||
        // A tracked hand is drawn as itself (playerHands.ts).
        source.hand || !source.gripSpace || !controller.grip ||
        (source.handedness !== 'left' && source.handedness !== 'right')
      ) {
        remove(controller)
        continue
      }
      const hand = hands.get(controller) ?? create(controller)
      // Hide a lost/unavailable pose instead of displaying a stale hand.
      let tracked = false
      try {
        tracked = !!frame.getPose(source.gripSpace, manager.referenceSpace)
      } catch {
        // Session ending or reference space no longer valid.
      }
      hand.root.setEnabled(tracked && !away)
      if (tracked && !away) pose(controller, hand)
    }
    updateCount()
  })
  updateCount()
  let disposed = false, away = false
  scene.onDisposeObservable.addOnce(() => {
    disposed = true
    manager.onXRFrameObservable.remove(frames)
    xr.input.onControllerRemovedObservable.remove(removed)
    xr.baseExperience.onStateChangedObservable.remove(state)
    clear()
    base.dispose()
    skin.dispose()
    accent.dispose()
    delete canvas.dataset.xrEquipmentGloves
    delete canvas.dataset.xrHandFit
    delete canvas.dataset.xrHandSize
  })
  canvas.dataset.xrHandFit = fitLabel(fit)
  return {
    setPalette(palette: EquipmentPalette) {
      if (disposed) return
      paint(palette)
      canvas.dataset.xrEquipmentGloves = palette.base.toLowerCase() + '/' + palette.accent.toLowerCase()
    },
    /** Turn both gloves on their controllers; the left hand mirrors the right. */
    setFit(value: FitAngles) {
      if (disposed) return
      fit = value
      for (const [controller, hand] of hands) turn(controller, hand.root)
      canvas.dataset.xrHandFit = fitLabel(fit)
    },
    /** Put both gloves away while a room draws hands of its own. */
    setAway(value: boolean) { away = value },
    /** Draw both gloves at this percent of their modelled size. */
    setSize(percent: number) {
      if (disposed || !Number.isFinite(percent) || percent <= 0) return
      size = percent / 100
      for (const [controller, hand] of hands) turn(controller, hand.root)
      canvas.dataset.xrHandSize = String(percent)
    },
    /**
     * Where each tracked glove's wrist is in the world right now (the middle
     * of its cuff), for the avatar's arms to reach. Untracked hands are left out.
     */
    wrists() {
      const found: { left?: Vector3; right?: Vector3 } = {}
      for (const [controller, hand] of hands) {
        const side = controller.inputSource.handedness
        if ((side !== 'left' && side !== 'right') || !hand.root.isEnabled()) continue
        hand.root.computeWorldMatrix(true)
        found[side] = Vector3.TransformCoordinates(WRIST, hand.root.getWorldMatrix())
      }
      return found
    },
    /** Every hand that holds a tracked controller: where it is, and how its fingers lie. */
    grips() {
      return [...hands].flatMap(([controller, hand]) => {
        const side = controller.inputSource.handedness
        if ((side !== 'left' && side !== 'right') || !hand.root.isEnabled()) return []
        return [{ side, world: hand.root.computeWorldMatrix(true), curl: hand.curl }]
      })
    },
    /** The sides drawn as a glove; the others are drawn by playerHands.ts, where the glove would be. */
    show(sides: readonly ('left' | 'right')[]) {
      for (const [controller, hand] of hands) {
        const on = (sides as readonly string[]).includes(controller.inputSource.handedness)
        for (const { mesh } of hand.parts) if (mesh.isEnabled(false) !== on) mesh.setEnabled(on)
      }
    },
    /** Where each tracked glove's first fingertip is in the world, for touching the tablet. */
    fingertips() {
      const found: { side: 'left' | 'right'; at: Vector3 }[] = []
      for (const [controller, hand] of hands) {
        const side = controller.inputSource.handedness, tip = hand.fingers[0]?.joints[1]
        if ((side !== 'left' && side !== 'right') || !tip || !hand.root.isEnabled()) continue
        found.push({ side, at: Vector3.TransformCoordinates(Vector3.TransformCoordinates(INDEX_TIP, tip.matrix), hand.root.computeWorldMatrix(true)) })
      }
      return found
    },
  }
}

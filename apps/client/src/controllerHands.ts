import {
  Color3,
  MeshBuilder,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  WebXRState,
} from '@babylonjs/core'
import type { InstancedMesh, WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import type { EquipmentPalette } from './equipmentPalette'
import { handCurl } from './handPose'
import { DEFAULT_FIT, fitLabel, fitQuaternion } from './xrFit'
import type { FitAngles } from './xrFit'

// Local-only, controller-driven hands built from primitives: a palm, a cuff
// and jointed fingers that curl with the trigger (index), squeeze (other
// fingers) and a thumb that rests on the buttons when you touch them. Bright,
// lightly self-lit materials so they read in a dim room. No online model
// repository, skeletal hand-tracking claim, network state, collision or
// selection targets; Unreal's template hands are Unreal-only content.
type Finger = { joints: TransformNode[]; kind: 'index' | 'grip' | 'thumb' }
/** The middle of the glove's cuff, in the hand root's own space (fingers along +Z). */
const WRIST = new Vector3(0, 0, -0.045)

export function attachControllerHands(
  scene: Scene,
  xr: WebXRDefaultExperience,
  canvas: HTMLCanvasElement,
) {
  const hands = new Map<WebXRInputSource, { root: TransformNode; fingers: Finger[] }>()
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
  // Three material batches use the same low-poly rounded form. Overlapping
  // ellipsoids give the glove a tapered silhouette instead of squared joints.
  const sources = new Map<StandardMaterial, ReturnType<typeof MeshBuilder.CreateSphere>>()
  for (const material of [base, skin, accent]) {
    const source = MeshBuilder.CreateSphere('local-glove-piece', { diameter: 1, segments: 6 }, scene)
    source.material = material
    source.isPickable = false
    source.checkCollisions = false
    source.isVisible = false
    sources.set(material, source)
  }

  function form(name: string, parent: TransformNode, size: [number, number, number], position: [number, number, number], material: StandardMaterial): InstancedMesh {
    const mesh = sources.get(material)!.createInstance(name)
    mesh.parent = parent
    mesh.position.set(...position)
    mesh.scaling.set(...size)
    mesh.isPickable = false
    mesh.checkCollisions = false
    return mesh
  }
  function joint(name: string, parent: TransformNode, position: [number, number, number]) {
    const node = new TransformNode(name, scene)
    node.parent = parent
    node.position.set(...position)
    return node
  }
  function finger(root: TransformNode, x: number, z: number, length: number, width: number, kind: Finger['kind']): Finger {
    const knuckle = joint('knuckle', root, [x, 0, z])
    knuckle.rotation.y = x * 2.3
    form('finger-base', knuckle, [width, width, length * 0.66], [0, 0, length * 0.24], base)
    form('knuckle-panel', knuckle, [width * 0.75, 0.009, length * 0.27], [0, width * 0.41, length * 0.17], skin)
    const middle = joint('finger-joint', knuckle, [0, 0, length * 0.49])
    form('finger-tip', middle, [width * 0.8, width * 0.85, length * 0.62], [0, 0, length * 0.19], base)
    return { joints: [knuckle, middle], kind }
  }

  function create(controller: WebXRInputSource) {
    const root = new TransformNode('local-hand-' + controller.uniqueId, scene)
    root.parent = controller.grip!
    root.setEnabled(false)
    turn(controller, root)
    const side = controller.inputSource.handedness === 'left' ? 1 : -1
    form('palm', root, [0.085, 0.037, 0.105], [0, 0, 0.017], base)
    form('tapered-backplate', root, [0.061, 0.018, 0.074], [0, 0.015, 0.014], skin)
    form('inlaid-seam', root, [0.012, 0.005, 0.048], [side * 0.008, 0.025, 0.012], accent)
    form('cuff', root, [0.065, 0.044, 0.067], [0, 0, -0.036], base)
    form('cuff-band', root, [0.066, 0.045, 0.026], [0, 0, -0.052], skin)
    form('wrist-indicator', root, [0.015, 0.005, 0.016], [0, 0.022, -0.051], accent)
    const fingers = [-1.5, -0.5, 0.5, 1.5].map((slot, i) =>
      finger(root, slot * 0.019 * -side, [0.049, 0.058, 0.054, 0.046][i]!,
        [0.066, 0.074, 0.07, 0.057][i]!, [0.018, 0.019, 0.018, 0.016][i]!, i === 0 ? 'index' : 'grip'))
    const thumbBase = joint('thumb-base', root, [side * 0.034, -0.006, 0.003])
    thumbBase.rotation.y = side * 0.7
    form('thumb', thumbBase, [0.025, 0.024, 0.051], [0, 0, 0.016], base)
    const thumbTip = joint('thumb-joint', thumbBase, [0, 0, 0.031])
    form('thumb-tip', thumbTip, [0.019, 0.019, 0.038], [0, 0, 0.011], base)
    fingers.push({ joints: [thumbBase, thumbTip], kind: 'thumb' })
    const hand = { root, fingers }
    hands.set(controller, hand)
    return hand
  }

  function pose(controller: WebXRInputSource, fingers: Finger[]) {
    const pad = controller.inputSource.gamepad
    const curl = handCurl(pad?.mapping === 'xr-standard' ? Array.from(pad.buttons) : undefined)
    for (const f of fingers) {
      const amount = curl[f.kind]
      if (f.kind === 'thumb') { f.joints[0]!.rotation.x = amount * 0.6; f.joints[1]!.rotation.x = amount }
      else { f.joints[0]!.rotation.x = amount; f.joints[1]!.rotation.x = amount * 1.1 }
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
        // A tracked hand is drawn as itself (trackedHands.ts).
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
      hand.root.setEnabled(tracked)
      if (tracked) pose(controller, hand.fingers)
    }
    updateCount()
  })
  updateCount()
  let disposed = false
  scene.onDisposeObservable.addOnce(() => {
    disposed = true
    manager.onXRFrameObservable.remove(frames)
    xr.input.onControllerRemovedObservable.remove(removed)
    xr.baseExperience.onStateChangedObservable.remove(state)
    clear()
    for (const source of sources.values()) source.dispose()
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
    /** The hand meshes' roots, for the wrist hint. */
    rootFor(controller: WebXRInputSource) { return hands.get(controller)?.root },
  }
}

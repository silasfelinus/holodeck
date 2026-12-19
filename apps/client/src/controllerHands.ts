import {
  Color3,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  WebXRState,
} from '@babylonjs/core'
import type { InstancedMesh, WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import type { EquipmentPalette } from './equipmentPalette'
import { handCurl } from './handPose'

// Local-only, controller-driven hands built from primitives: a palm, a cuff
// and jointed fingers that curl with the trigger (index), squeeze (other
// fingers) and a thumb that rests on the buttons when you touch them. Bright,
// lightly self-lit materials so they read in a dim room. No online model
// repository, skeletal hand-tracking claim, network state, collision or
// selection targets; Unreal's template hands are Unreal-only content.
type Finger = { joints: TransformNode[]; kind: 'index' | 'grip' | 'thumb' }

export function attachControllerHands(
  scene: Scene,
  xr: WebXRDefaultExperience,
  canvas: HTMLCanvasElement,
) {
  const hands = new Map<WebXRInputSource, { root: TransformNode; fingers: Finger[] }>()
  const skin = new StandardMaterial('local-glove', scene)
  const accent = new StandardMaterial('local-glove-accent', scene)
  for (const material of [skin, accent]) material.specularColor = new Color3(0.15, 0.15, 0.15)
  function paint(palette: EquipmentPalette) {
    // Trim is each kit's light colour; the dark base is kept for the cuff.
    skin.diffuseColor = Color3.FromHexString(palette.trim)
    skin.emissiveColor = skin.diffuseColor.scale(0.35)
    accent.diffuseColor = Color3.FromHexString(palette.accent)
    accent.emissiveColor = accent.diffuseColor.scale(0.6)
  }
  paint({ base: '#263c58', accent: '#58dbc6', trim: '#e0f3d9' })
  // Every piece is an instance of one of two unit boxes: both hands draw in
  // two calls, which keeps them cheap on Quest 2.
  const sources = new Map<StandardMaterial, ReturnType<typeof MeshBuilder.CreateBox>>()
  for (const material of [skin, accent]) {
    const source = MeshBuilder.CreateBox('local-glove-piece', { size: 1 }, scene)
    source.material = material
    source.isPickable = false
    source.checkCollisions = false
    source.isVisible = false
    sources.set(material, source)
  }

  function box(name: string, parent: TransformNode, size: [number, number, number], position: [number, number, number], material: StandardMaterial): InstancedMesh {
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
  function finger(root: TransformNode, x: number, length: number, kind: Finger['kind']): Finger {
    const knuckle = joint('knuckle', root, [x, 0, 0.064])
    box('finger-base', knuckle, [0.017, 0.017, length * 0.55], [0, 0, length * 0.275], skin)
    const middle = joint('finger-joint', knuckle, [0, 0, length * 0.55])
    box('finger-tip', middle, [0.0155, 0.0155, length * 0.45], [0, 0, length * 0.225], skin)
    box('finger-nail', middle, [0.011, 0.004, 0.012], [0, 0.009, length * 0.38], accent)
    return { joints: [knuckle, middle], kind }
  }

  function create(controller: WebXRInputSource) {
    const root = new TransformNode('local-hand-' + controller.uniqueId, scene)
    root.parent = controller.grip!
    root.setEnabled(false)
    const side = controller.inputSource.handedness === 'left' ? 1 : -1
    box('palm', root, [0.086, 0.03, 0.09], [0, 0, 0.018], skin)
    box('palm-glow', root, [0.06, 0.006, 0.05], [0, 0.017, 0.022], accent)
    box('cuff', root, [0.074, 0.05, 0.045], [0, 0, -0.048], accent)
    const fingers = [-1.5, -0.5, 0.5, 1.5].map((slot, i) =>
      finger(root, slot * 0.02 * -side, [0.072, 0.08, 0.075, 0.062][i]!, i === 0 ? 'index' : 'grip'))
    const thumbBase = joint('thumb-base', root, [side * 0.043, -0.006, 0.006])
    thumbBase.rotation.y = side * 0.65
    box('thumb', thumbBase, [0.02, 0.02, 0.036], [0, 0, 0.018], skin)
    const thumbTip = joint('thumb-joint', thumbBase, [0, 0, 0.036])
    box('thumb-tip', thumbTip, [0.018, 0.018, 0.028], [0, 0, 0.014], skin)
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
        !source.gripSpace || !controller.grip ||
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
    skin.dispose()
    accent.dispose()
    delete canvas.dataset.xrEquipmentGloves
  })
  return {
    setPalette(palette: EquipmentPalette) {
      if (disposed) return
      paint(palette)
      canvas.dataset.xrEquipmentGloves = palette.base.toLowerCase() + '/' + palette.accent.toLowerCase()
    },
    /** The hand meshes' roots, for the wrist hint. */
    rootFor(controller: WebXRInputSource) { return hands.get(controller)?.root },
  }
}

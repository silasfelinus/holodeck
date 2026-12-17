import {
  Color3,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  WebXRState,
} from '@babylonjs/core'
import type { WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import type { EquipmentPalette } from './equipmentPalette'

// Local-only, controller-driven gloves. No online model repository, skeletal
// hand-tracking claim, network state, collision or selection targets.
export function attachControllerHands(
  scene: Scene,
  xr: WebXRDefaultExperience,
  canvas: HTMLCanvasElement,
) {
  const hands = new Map<WebXRInputSource, TransformNode>()
  const glove = new StandardMaterial('local-glove', scene)
  glove.diffuseColor = Color3.FromHexString('#263c58')
  const accent = new StandardMaterial('local-glove-accent', scene)
  accent.diffuseColor = Color3.FromHexString('#58dbc6')
  accent.emissiveColor = Color3.FromHexString('#174d48')

  function create(controller: WebXRInputSource) {
    const root = new TransformNode('local-hand-' + controller.uniqueId, scene)
    root.parent = controller.grip!
    root.setEnabled(false)
    function piece(
      name: string,
      x: number, y: number, z: number,
      width: number, height: number, depth: number,
      material: StandardMaterial,
    ) {
      const mesh = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 8 }, scene)
      mesh.parent = root
      mesh.position.set(x, y, z)
      mesh.scaling.set(width, height, depth)
      mesh.material = material
      mesh.isPickable = false
      mesh.checkCollisions = false
      return mesh
    }
    piece('palm', 0, 0, 0.018, 0.082, 0.046, 0.10, glove)
    piece('wrist', 0, 0, -0.048, 0.065, 0.046, 0.045, accent)
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.019
      piece('finger', x, -0.009, 0.070, 0.018, 0.025, 0.061, glove)
      piece('knuckle', x, 0.010, 0.052, 0.016, 0.012, 0.020, accent)
    }
    const side = controller.inputSource.handedness === 'left' ? 1 : -1
    const thumb = piece('thumb', side * 0.044, -0.012, 0.028, 0.024, 0.028, 0.052, glove)
    thumb.rotation.y = side * Math.PI / 5
    hands.set(controller, root)
    return root
  }

  function remove(controller: WebXRInputSource) {
    hands.get(controller)?.dispose()
    hands.delete(controller)
    updateCount()
  }
  function updateCount() {
    canvas.dataset.xrHands = String(
      [...hands.values()].filter(root => root.isEnabled()).length,
    )
  }
  function clear() {
    for (const root of hands.values()) root.dispose()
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
      const root = hands.get(controller) ?? create(controller)
      // Hide a lost/unavailable pose instead of displaying a stale hand.
      let tracked = false
      try {
        tracked = !!frame.getPose(source.gripSpace, manager.referenceSpace)
      } catch {
        // Session ending or reference space no longer valid.
      }
      root.setEnabled(tracked)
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
    glove.dispose()
    accent.dispose()
    delete canvas.dataset.xrEquipmentGloves
  })
  return { setPalette(palette: EquipmentPalette) {
    if (disposed) return
    glove.diffuseColor = Color3.FromHexString(palette.base)
    accent.diffuseColor = Color3.FromHexString(palette.accent)
    accent.emissiveColor = accent.diffuseColor.scale(0.22)
    canvas.dataset.xrEquipmentGloves = glove.diffuseColor.toHexString().toLowerCase() + '/' + accent.diffuseColor.toHexString().toLowerCase()
  } }
}

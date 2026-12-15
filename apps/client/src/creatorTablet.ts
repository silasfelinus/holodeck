import {
  Color3,
  DynamicTexture,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  WebXRState,
} from '@babylonjs/core'
import type { Ray, Scene, WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import { Toolkit } from './toolkitState'

// The same state and comfort control are available in desktop and XR.
// Private tool visuals are never serialized into the room snapshot.
export function createToolkit(canvas: HTMLCanvasElement) {
  const state = new Toolkit()
  const hand = document.querySelector<HTMLSelectElement>('#tool-hand')!
  const snap = document.querySelector<HTMLButtonElement>('#tool-snap')!
  let updateXR = () => {}
  function sync() {
    canvas.dataset.toolHand = state.hand
    canvas.dataset.snapAngle = String(state.snapAngle)
    snap.textContent = 'Snap turn: ' + state.snapAngle + '°'
    updateXR()
  }
  hand.addEventListener('change', () => {
    state.setHand(hand.value === 'right' ? 'right' : 'left')
    sync()
  })
  snap.addEventListener('click', () => {
    state.cycleSnap()
    sync()
  })
  sync()

  function attach(scene: Scene, xr: WebXRDefaultExperience) {
    const root = new TransformNode('private-tool-tablet', scene)
    root.setEnabled(false)
    const shell = MeshBuilder.CreateBox('tablet-shell', {
      width: 0.24, height: 0.17, depth: 0.014,
    }, scene)
    shell.parent = root
    shell.isPickable = false
    const body = new StandardMaterial('tablet-body', scene)
    body.diffuseColor = Color3.FromHexString('#263c58')
    shell.material = body
    const screen = MeshBuilder.CreatePlane('tablet-display', {
      width: 0.226, height: 0.156,
    }, scene)
    screen.parent = root
    screen.position.z = -0.008
    const texture = new DynamicTexture('tablet-interface', { width: 768, height: 512 }, scene, false)
    const display = new StandardMaterial('tablet-display-material', scene)
    display.diffuseTexture = texture
    display.emissiveColor = Color3.White()
    display.disableLighting = true
    screen.material = display
    const context = texture.getContext()
    let holder: WebXRInputSource | undefined

    function draw() {
      context.fillStyle = '#102438'
      context.fillRect(0, 0, 768, 512)
      context.fillStyle = '#65e6cf'
      context.font = 'bold 40px sans-serif'
      context.fillText('HOLODECK', 34, 62)
      context.font = '30px sans-serif'
      context.fillText('CREATOR TABLET / COMFORT', 34, 116)
      context.fillStyle = '#28566a'
      context.fillRect(34, 160, 700, 220)
      context.fillStyle = '#ffffff'
      context.font = 'bold 56px sans-serif'
      context.fillText('Snap turn: ' + state.snapAngle + '°', 66, 255)
      context.font = '32px sans-serif'
      context.fillText('Point and trigger to cycle', 66, 325)
      context.fillStyle = '#a6c5d8'
      context.fillText('Squeeze grip to stow', 34, 454)
      texture.update()
    }

    function hide() {
      root.setEnabled(false)
      root.parent = null
      holder = undefined
      canvas.dataset.xrTool = 'none'
    }
    function stow() {
      state.stow()
      hide()
    }

    updateXR = () => {
      if (xr.teleportation) xr.teleportation.rotationAngle = state.snapAngle * Math.PI / 180
      if (!state.equipped) hide()
      draw()
    }
    sync()

    const manager = xr.baseExperience.sessionManager
    const frameObserver = manager.onXRFrameObservable.add(frame => {
      if (xr.baseExperience.state !== WebXRState.IN_XR || !state.equipped) {
        hide()
        return
      }
      const controller = xr.input.controllers.find(input =>
        input.inputSource.handedness === state.hand &&
        input.inputSource.targetRayMode === 'tracked-pointer' &&
        input.grip && input.inputSource.gripSpace,
      )
      if (!controller || !controller.grip || !controller.inputSource.gripSpace) {
        stow()
        return
      }
      let tracked = false
      try {
        tracked = !!frame.getPose(controller.inputSource.gripSpace, manager.referenceSpace)
      } catch {
        // A session can end before its final frame is processed.
      }
      if (!tracked) {
        hide()
        return
      }
      if (holder !== controller) {
        holder = controller
        root.parent = controller.grip
        root.position.set(0, 0.115, 0.13)
      }
      root.setEnabled(true)
      canvas.dataset.xrTool = state.equipped
    })
    const removed = xr.input.onControllerRemovedObservable.add(controller => {
      if (controller === holder || controller.inputSource.handedness === state.hand) stow()
    })
    const stateObserver = xr.baseExperience.onStateChangedObservable.add(value => {
      if (value !== WebXRState.IN_XR) stow()
    })
    const sessionObserver = manager.onXRSessionInit.add(session => {
      const squeeze = (event: XRInputSourceEvent) => {
        if (
          xr.baseExperience.state !== WebXRState.IN_XR ||
          event.inputSource.handedness !== state.hand ||
          event.inputSource.targetRayMode !== 'tracked-pointer' ||
          !event.inputSource.gripSpace
        ) return
        state.toggle('tablet')
        sync()
      }
      session.addEventListener('squeezestart', squeeze)
      session.addEventListener('end', () => {
        session.removeEventListener('squeezestart', squeeze)
        stow()
      }, { once: true })
    })
    scene.onDisposeObservable.addOnce(() => {
      manager.onXRFrameObservable.remove(frameObserver)
      manager.onXRSessionInit.remove(sessionObserver)
      xr.input.onControllerRemovedObservable.remove(removed)
      xr.baseExperience.onStateChangedObservable.remove(stateObserver)
      updateXR = () => {}
      stow()
      root.dispose()
      texture.dispose()
      display.dispose()
      body.dispose()
    })

    // Consume tablet hits before room-object placement. The holding
    // controller cannot activate its own tablet by pointing through it.
    return {
      select(controller: WebXRInputSource, ray: Ray) {
        if (!holder || !root.isEnabled() || controller === holder) return false
        const hit = scene.pickWithRay(ray, mesh => mesh === screen)
        if (!hit?.hit) return false
        state.cycleSnap()
        sync()
        return true
      },
    }
  }

  return { attach }
}

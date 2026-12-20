// The in-VR help card: shown in front of you for 20 seconds each time you
// enter VR, and toggled with a left thumbstick click. World-placed (not
// head-locked), unpickable, local only.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3, WebXRState } from '@babylonjs/core'
import type { Scene, WebXRDefaultExperience } from '@babylonjs/core'
import { helpLines } from './xrHelpLines'
import type { HelpStatus } from './xrHelpLines'
import { teleportHand } from './xrFit'

const W = 1024, H = 600
export function attachXRHelp(scene: Scene, xr: WebXRDefaultExperience, canvas: HTMLCanvasElement,
    status: () => Omit<HelpStatus, 'controllers' | 'teleport'>) {
  const plane = MeshBuilder.CreatePlane('xr-help', { width: 1.1, height: 1.1 * H / W }, scene)
  plane.isPickable = false
  plane.setEnabled(false)
  const texture = new DynamicTexture('xr-help-text', { width: W, height: H }, scene, false)
  const material = new StandardMaterial('xr-help-material', scene)
  material.diffuseTexture = texture
  material.emissiveColor = Color3.White()
  material.disableLighting = true
  material.backFaceCulling = false
  plane.material = material
  let hideAt = 0, last = ''
  let clickHeld = false

  function current(): HelpStatus {
    const side = (hand: 'left' | 'right') => xr.input.controllers.find(c => c.inputSource.handedness === hand)
    const stick = (hand: 'left' | 'right') => !!side(hand)?.motionController?.getComponentOfType('thumbstick')
    const teleportOn = !!xr.teleportation?.attached
    const base = status()
    // With a walking stick chosen, only the other hand teleports.
    const only = teleportHand(base.walk ?? 'off')
    return { ...base, controllers: { left: !!side('left'), right: !!side('right') },
      teleport: { left: teleportOn && stick('left') && only !== 'right', right: teleportOn && stick('right') && only !== 'left' } }
  }
  function draw() {
    const now = current()
    const key = JSON.stringify(now)
    if (key === last) return
    last = key
    canvas.dataset.xrHelpTeleport = (now.teleport.left ? 'L' : '') + (now.teleport.right ? 'R' : '')
    const ctx = texture.getContext()
    ctx.fillStyle = 'rgba(16,36,56,0.94)'; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#65e6cf'; ctx.fillRect(0, 0, W, 8)
    let y = 70
    for (const line of helpLines(now)) {
      ctx.font = line.tone === 'title' ? 'bold 46px sans-serif' : line.tone === 'body' ? '32px sans-serif' : '25px sans-serif'
      ctx.fillStyle = line.tone === 'title' ? '#65e6cf' : line.tone === 'warn' ? '#ffb347' : line.tone === 'dim' ? '#a6c5d8' : '#ffffff'
      ctx.fillText(line.text, 40, y, W - 80)
      y += line.tone === 'title' ? 70 : line.tone === 'body' ? 58 : 46
    }
    texture.update()
  }
  function show(seconds = 20) {
    const camera = xr.baseExperience.camera
    const forward = camera.getDirection(Vector3.Forward())
    forward.y = 0
    if (forward.lengthSquared() < 1e-4) forward.set(0, 0, 1)
    forward.normalize()
    plane.position.copyFrom(camera.position.add(forward.scale(1.4)))
    plane.position.y = camera.position.y - 0.05
    plane.lookAt(camera.position.add(forward.scale(3)))
    last = ''
    draw()
    plane.setEnabled(true)
    hideAt = performance.now() + seconds * 1000
    canvas.dataset.xrHelp = 'shown'
  }
  function hide() { plane.setEnabled(false); hideAt = 0; canvas.dataset.xrHelp = 'hidden' }

  const stateObserver = xr.baseExperience.onStateChangedObservable.add(value => {
    if (value === WebXRState.IN_XR) window.setTimeout(() => { if (xr.baseExperience.state === WebXRState.IN_XR) show() }, 600)
    else hide()
  })
  const frame = xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
    const left = xr.input.controllers.find(c => c.inputSource.handedness === 'left')?.inputSource.gamepad
    const pressed = left?.mapping === 'xr-standard' && left.buttons[3]?.pressed === true
    if (pressed && !clickHeld) { if (plane.isEnabled()) hide(); else show(60) }
    clickHeld = pressed
    if (!plane.isEnabled()) return
    if (performance.now() > hideAt) { hide(); return }
    draw()
  })
  scene.onDisposeObservable.addOnce(() => {
    xr.baseExperience.onStateChangedObservable.remove(stateObserver)
    xr.baseExperience.sessionManager.onXRFrameObservable.remove(frame)
    plane.dispose(); texture.dispose(); material.dispose()
  })
  return { show, hide }
}

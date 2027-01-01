// The in-VR help card: shown in front of you for 20 seconds each time you
// enter VR, and toggled with a left thumbstick click. World-placed (not
// head-locked), unpickable, local only. A place with instructions of its own
// (the Infinite Gallery's board) answers the same click while someone is in it.
import { Color3, DynamicTexture, MeshBuilder, Quaternion, StandardMaterial, Vector3, WebXRState } from '@babylonjs/core'
import type { Scene, WebXRDefaultExperience } from '@babylonjs/core'
import { TABLET_HINT, helpLines } from './xrHelpLines'
import type { HelpStatus } from './xrHelpLines'
import { teleportHand } from './xrFit'
import { CARD_SECONDS, TimedCard, cardClick } from './timedCard'
import type { PlaceCard } from './timedCard'

const W = 1024, H = 640
export function attachXRHelp(scene: Scene, xr: WebXRDefaultExperience, canvas: HTMLCanvasElement,
    /** The left stick was clicked by itself in the frame just gone. */ clicked: () => boolean,
    status: () => Omit<HelpStatus, 'controllers' | 'teleport' | 'bare'>, place: PlaceCard,
    quietHelp: () => boolean = () => false, tabletOpen: () => boolean = () => false) {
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
  const card = new TimedCard()
  let last = ''
  // The first time a visit goes over to bare hands, the card says how they work: they have no button to ask with.
  let metHands = false
  let automatic = false

  const bare = () => xr.input.controllers.length > 0 && xr.input.controllers.every(c => !!c.inputSource.hand)
  function current(): HelpStatus {
    const side = (hand: 'left' | 'right') => xr.input.controllers.find(c => c.inputSource.handedness === hand)
    const stick = (hand: 'left' | 'right') => !!side(hand)?.motionController?.getComponentOfType('thumbstick')
    const teleportOn = !!xr.teleportation?.attached
    const base = status()
    // With a walking stick chosen, only the other hand teleports.
    const only = teleportHand(base.walk ?? 'off')
    return { ...base, bare: bare(), controllers: { left: !!side('left'), right: !!side('right') },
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
      y += line.tone === 'title' ? 70 : line.tone === 'body' ? 46 : 40
    }
    texture.update()
  }
  /** The level way the visitor is looking. */
  function ahead() {
    const forward = xr.baseExperience.camera.getDirection(Vector3.Forward())
    forward.y = 0
    if (forward.lengthSquared() < 1e-4) forward.set(0, 0, 1)
    return forward.normalize()
  }
  function show(seconds = CARD_SECONDS.arriving, auto = false) {
    if (auto && quietHelp()) return
    automatic = auto
    const camera = xr.baseExperience.camera, forward = ahead()
    plane.position.copyFrom(camera.position.add(forward.scale(1.4)))
    plane.position.y = camera.position.y - 0.05
    plane.lookAt(camera.position.add(forward.scale(3)))
    last = ''
    draw()
    plane.setEnabled(true)
    card.show(seconds)
    canvas.dataset.xrHelp = 'shown'
  }
  function hide() { plane.setEnabled(false); card.hide(); canvas.dataset.xrHelp = 'hidden' }

  // A tap on Y alone opens nothing, and this says what does. It goes along, low in view, as whoever plays runs on.
  const HINT = { seconds: 2.5, width: 0.62, height: 0.09 }
  const note = MeshBuilder.CreatePlane('xr-help-hint', { width: HINT.width, height: HINT.height }, scene)
  note.isPickable = false; note.renderingGroupId = 2; note.setEnabled(false)
  const noteText = new DynamicTexture('xr-help-hint-text', { width: 768, height: 112 }, scene, false)
  const noteMaterial = new StandardMaterial('xr-help-hint-material', scene)
  noteMaterial.diffuseTexture = noteText; noteMaterial.emissiveColor = Color3.White(); noteMaterial.disableLighting = true; noteMaterial.backFaceCulling = false
  note.material = noteMaterial
  let noteUntil = 0
  function hint() {
    if (!noteUntil) {
      const ctx = noteText.getContext()
      ctx.fillStyle = 'rgba(16,36,56,0.94)'; ctx.fillRect(0, 0, 768, 112)
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 38px sans-serif'; ctx.fillText(TABLET_HINT, 30, 70, 708)
      noteText.update()
    }
    noteUntil = performance.now() + HINT.seconds * 1000
    note.setEnabled(true); follow()
    canvas.dataset.xrHints = String(Number(canvas.dataset.xrHints ?? 0) + 1)
  }
  function follow() {
    note.isVisible = !tabletOpen()
    if (!note.isEnabled()) return
    if (performance.now() > noteUntil) { note.setEnabled(false); return }
    const camera = xr.baseExperience.camera, down = camera.getDirection(Vector3.Down())
    note.position.copyFrom(camera.position).addInPlace(camera.getDirection(Vector3.Forward()).scaleInPlace(1.1)).addInPlace(down.scaleInPlace(0.3))
    note.rotationQuaternion = (camera.rotationQuaternion ?? Quaternion.Identity()).clone()
  }

  const stateObserver = xr.baseExperience.onStateChangedObservable.add(value => {
    metHands = false
    if (value === WebXRState.IN_XR) window.setTimeout(() => { if (xr.baseExperience.state === WebXRState.IN_XR) show(CARD_SECONDS.arriving, true) }, 600)
    else { hide(); note.setEnabled(false) }
  })
  const frame = xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
    // A bare hand has no stick to click.
    const source = xr.input.controllers.find(c => c.inputSource.handedness === 'left')?.inputSource, left = source?.hand ? undefined : source?.gamepad
    if (clicked()) {
      const head = xr.baseExperience.camera.position, here = place.here()
      const todo = cardClick(card.shown, { here, near: here && place.near(head) })
      if (todo === 'hide') { hide(); place.hide() }
      else if (todo === 'place') place.call(head, ahead())
      else show(CARD_SECONDS.called)
    }
    if (left?.mapping !== 'xr-standard' || !left.buttons[3]) place.stay()
    follow()
    plane.isVisible = !tabletOpen()
    if (!metHands && bare()) { metHands = true; show(CARD_SECONDS.arriving, true) }
    if (automatic && card.shown && quietHelp()) hide()
    if (card.expire()) hide()
    if (!card.shown) return
    draw()
  })
  scene.onDisposeObservable.addOnce(() => {
    xr.baseExperience.onStateChangedObservable.remove(stateObserver)
    xr.baseExperience.sessionManager.onXRFrameObservable.remove(frame)
    note.dispose(); noteText.dispose(); noteMaterial.dispose()
    plane.dispose(); texture.dispose(); material.dispose()
  })
  return { show, hide, hint }
}

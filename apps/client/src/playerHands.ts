// The player's hands in a headset: held round a controller or bare, they are
// one and the same pair (owner direction 2026-12-23: hand tracking, and hands
// that look better than the glove). This reads both, draws them as chosen, and
// makes a bare hand into the buttons and stick every room already listens to.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'
import { WebXRAbstractMotionController } from '@babylonjs/core/XR/motionController/webXRAbstractMotionController'
import type { IMotionControllerLayoutMap, IMinimalMotionControllerObject } from '@babylonjs/core/XR/motionController/webXRAbstractMotionController'
import { WebXRMotionControllerManager } from '@babylonjs/core/XR/motionController/webXRMotionControllerManager'
import { WebXROculusHandController } from '@babylonjs/core/XR/motionController/webXROculusHandController'
import type { AbstractMesh, Scene, WebXRDefaultExperience } from '@babylonjs/core'
import type { attachControllerHands } from './controllerHands'
import type { EquipmentPalette } from './equipmentPalette'
import { TOUCH, handPad, palmShown, wristButton } from './handPads.ts'
import type { PinchUse } from './handPads.ts'
import { HandSkins, SIDES } from './handSkins'
import type { DrawnHand } from './handSkins'
import { INDEX_TIP, JOINTS, heldHand, multiply } from './handSkeleton.ts'
import type { HandSide } from './handSkeleton.ts'
import { TrackedHands } from './trackedHands'
import type { HandLook } from './xrFit'

const parts = { 'xr-standard-trigger': ['trigger', 0], 'xr-standard-squeeze': ['squeeze', 1], 'xr-standard-thumbstick': ['thumbstick', 3], 'a-button': ['button', 4], 'b-button': ['button', 5] } as const
const layout = { selectComponentId: 'xr-standard-trigger', gamepadMapping: 'xr-standard' as const, rootNodeName: 'bare-hand', assetPath: '',
  components: Object.fromEntries(Object.entries(parts).map(([id, [type, button]]) => [id, { type, gamepadIndices: { button, ...(type === 'thumbstick' ? { xAxis: 2, yAxis: 3 } : {}) }, rootNodeName: id, visualResponses: {} }])) }
/** Babylon meets a bare hand as it meets a controller, so its teleport and turn work for both. It loads no model. */
class BareHand extends WebXRAbstractMotionController {
  override profileId = 'oculus-hand'
  constructor(scene: Scene, pad: IMinimalMotionControllerObject, side: XRHandedness) {
    super(scene, { left: layout, right: layout, none: layout }[side] as IMotionControllerLayoutMap[XRHandedness], pad, side, true)
  }
  protected override _getFilenameAndPath() { return { filename: '', path: '' } }
  protected override _getModelLoadingConstraints() { return true }
  protected override _processLoadedModel(_: AbstractMesh[]) {}
  protected override _setRootMesh(_: AbstractMesh[]) {}
  protected override _updateModel() {}
}
export function registerBareHands() {
  for (const profile of ['oculus-hand', 'generic-hand']) WebXRMotionControllerManager.RegisterController(profile, (source, scene) => source.hand
    ? new BareHand(scene, handPad(source) as unknown as IMinimalMotionControllerObject, source.handedness)
    : new WebXROculusHandController(scene, source.gamepad as unknown as IMinimalMotionControllerObject, source.handedness))
}

/** The small tablet beside a wrist, that a finger of the other hand touches. */
class WristButton {
  readonly mesh: Mesh
  private readonly material: StandardMaterial
  private readonly picture: DynamicTexture
  shown = false; touched = false; private since = 0
  constructor(scene: Scene, side: HandSide) {
    this.mesh = MeshBuilder.CreateDisc('wrist-button-' + side, { radius: 0.021, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE }, scene)
    this.picture = new DynamicTexture('wrist-button-' + side, { width: 128, height: 128 }, scene, true)
    const ctx = this.picture.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#10243a'; ctx.fillRect(0, 0, 128, 128)
    ctx.strokeStyle = '#65e6cf'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.stroke()
    ctx.lineWidth = 6; ctx.strokeRect(34, 42, 60, 44); ctx.fillStyle = '#65e6cf'
    for (const [x, y] of [[44, 52], [59, 52], [74, 52], [44, 67], [59, 67], [74, 67]] as const) ctx.fillRect(x, y, 10, 10)
    this.picture.update()
    this.material = new StandardMaterial('wrist-button-' + side, scene)
    this.material.emissiveTexture = this.picture; this.material.disableLighting = true; this.material.diffuseColor = Color3.Black(); this.material.specularColor = Color3.Black()
    this.mesh.material = this.material; this.mesh.isPickable = false; this.mesh.setEnabled(false)
  }
  hide() { this.shown = this.touched = false; this.since = 0; this.mesh.setEnabled(false) }
  /** Shown once its palm has been looked at for a moment, or for as long as this hand has the tablet. */
  step(side: HandSide, joints: Float32Array, finger: Vector3 | undefined, head: Vector3, ahead: Vector3, holds: boolean, now: number) {
    if (holds || palmShown(joints, head.asArray() as [number, number, number], ahead.asArray() as [number, number, number], this.shown)) { this.since ||= now; if (holds || now - this.since > 220) this.shown = true }
    else if (!this.touched) { this.hide(); return }
    this.mesh.setEnabled(this.shown)
    if (!this.shown) return
    this.mesh.position.set(...wristButton(side, joints))
    this.mesh.lookAt(this.mesh.position.scale(2).subtractInPlace(head))
    this.touched = !!finger && Vector3.Distance(finger, this.mesh.position) < (this.touched ? TOUCH.off : TOUCH.on)
    this.mesh.scaling.setAll(this.touched ? 0.86 : 1)
  }
  dispose() { this.mesh.dispose(); this.material.dispose(); this.picture.dispose() }
}

export type HandsHost = {
  /** What a pinch of this hand may do, where it is pointing now. */
  use: (source: XRInputSource) => PinchUse
  /** The hand that has the tablet. */
  holds: (source: XRInputSource) => boolean
}

export class PlayerHands {
  readonly tracked: TrackedHands
  private readonly skins: HandSkins
  private readonly buttons: Record<HandSide, WristButton>
  private readonly held = { left: new Float32Array(JOINTS * 16), right: new Float32Array(JOINTS * 16) }
  private readonly thick = new Float32Array(JOINTS).fill(0.008)
  private readonly pose = new Float32Array(JOINTS * 16)
  private drawn: Partial<Record<HandSide, DrawnHand>> = {}
  private readonly fists = new Map<HandSide, XRInputSource>()
  private look: HandLook = 'mesh'
  /** Nothing is drawn: somewhere the visitor has other hands for now, that go where theirs are. */
  away = false
  private readonly ahead = new Vector3()
  private readonly scene: Scene
  private readonly canvas: HTMLCanvasElement
  private readonly gloves: ReturnType<typeof attachControllerHands>

  constructor(scene: Scene, canvas: HTMLCanvasElement, gloves: ReturnType<typeof attachControllerHands>) {
    this.scene = scene; this.canvas = canvas; this.gloves = gloves
    this.tracked = new TrackedHands(scene); this.skins = new HandSkins(scene, canvas)
    this.buttons = { left: new WristButton(scene, 'left'), right: new WristButton(scene, 'right') }
    scene.onDisposeObservable.addOnce(() => { this.tracked.dispose(); this.skins.dispose(); for (const side of SIDES) this.buttons[side].dispose() })
  }
  /** Whatever a hand is drawn with, for the places where everything else goes away. */
  get meshes(): Mesh[] { return [...this.skins.meshes, ...this.tracked.meshes, ...SIDES.map(side => this.buttons[side].mesh)] }
  setLook(look: HandLook) { this.look = look; this.canvas.dataset.handLook = look; this.skins.setLook(look) }
  /** For a place that draws hands of its own: the controllers' gloves go too. */
  setAway(away: boolean) { this.away = away; this.gloves.setAway(away) }
  setPalette(palette: EquipmentPalette) { this.skins.setPalette(palette); this.gloves.setPalette(palette) }

  /** One frame: reads the hands, works their buttons, and draws them. `sticks` puts a drumstick in each fist. */
  update(session: XRSession, xr: WebXRDefaultExperience, sticks: boolean, host: HandsHost) {
    const manager = xr.baseExperience.sessionManager, frame = session.visibilityState === 'visible' ? manager.currentFrame : null, eyes = xr.baseExperience.camera, now = performance.now()
    this.skins.load()
    this.tracked.update(frame, session.inputSources, manager.referenceSpace, sticks)
    eyes.getDirectionToRef(Vector3.LeftHandedForwardReadOnly, this.ahead)
    const drawn: typeof this.drawn = {}
    let bare = ''
    for (const side of SIDES) {
      const hand = this.tracked.hands.get(side), here = !!hand && Array.from(session.inputSources).includes(hand.source)
      if (hand && (here || this.fists.has(side))) this.work(hand.source, side, here && hand.seen ? hand.joints : null, frame, manager.baseReferenceSpace, session, eyes.position, sticks, host, now)
      if (!hand?.seen) this.buttons[side].hide()
      else { drawn[side] = { joints: hand.joints, radii: hand.radii, pinch: handPad(hand.source).pinch }; bare += side[0]!.toUpperCase() }
    }
    // Controllers: the model closes round them as the trigger and grip say. Until it has come, or for whoever picks it, the glove.
    const asGlove: HandSide[] = []
    for (const { side, world, curl } of this.gloves.grips()) {
      const model = this.skins.model(side)
      if (drawn[side]) continue
      if (!model || this.look === 'glove') { asGlove.push(side); continue }
      heldHand(this.pose, model, curl)
      const into = this.held[side], m = world.asArray()
      for (let j = 0; j < JOINTS; j++) multiply(into, j * 16, m, 0, this.pose, j * 16)
      drawn[side] = { joints: into, radii: this.thick, pinch: 0 }
    }
    this.gloves.show(this.away ? [] : asGlove)
    this.drawn = drawn
    this.skins.draw(this.away ? {} : drawn, eyes.globalPosition)
    this.say('bareHands', bare || 'none')
    const button = SIDES.map(side => this.buttons[side]).find(b => b.shown)
    // Seen from the eyes: to their right, up, and ahead.
    this.say('wristButton', button && Vector3.TransformCoordinates(button.mesh.position, eyes.getViewMatrix()).asArray().map(n => n.toFixed(2)).join())
  }

  private work(source: XRInputSource, side: HandSide, joints: Float32Array | null, frame: XRFrame | null, room: XRReferenceSpace, session: XRSession, head: Vector3, sticks: boolean, host: HandsHost, now: number) {
    const pad = handPad(source), button = this.buttons[side]
    if (joints && !sticks) button.step(side, joints, this.tracked.fingers.find(f => f.side !== side)?.position, head, this.ahead, host.holds(source), now)
    else button.hide()
    // A pull is measured in the room they stand in: walking by it must not move the hand it is measured from.
    let at: { x: number; z: number } | null = null, facing = 0
    if (joints && frame) try {
      const wrist = frame.getPose(source.hand!.get('wrist')!, room)?.transform.position, eyes = frame.getViewerPose(room)?.transform.matrix
      if (wrist && eyes) { at = { x: wrist.x, z: -wrist.z }; facing = Math.atan2(-eyes[8]!, eyes[10]!) }
    } catch { /* the session is ending */ }
    // With the palm turned up a pinch is the headset's own, for its menu.
    pad.step({ joints, raw: source.gamepad, at, facing, use: () => button.shown && !host.holds(source) ? { press: false, pull: false } : host.use(source), tablet: button.touched, now })
    const fist = pad.buttons[1]!.pressed, was = this.fists.has(side)
    if (fist === was) return
    if (fist) this.fists.set(side, source); else this.fists.delete(side)
    // The headset tells of a pinch itself; a closing hand is told here, as a grip would be.
    if (frame) session.dispatchEvent(Object.assign(new Event(fist ? 'squeezestart' : 'squeezeend'), { inputSource: source, frame }))
  }
  private say(name: string, value: string | undefined) {
    const { dataset } = this.canvas
    if (dataset[name] === value) return
    if (value === undefined) delete dataset[name]; else dataset[name] = value
  }
  /** Whether what this hand just let go of was a pull or a fist, and so no press on anything. */
  spent(source: XRInputSource) { return !!source.hand && handPad(source).spent }

  /** Where each drawn wrist is, for the avatar's arms to reach. */
  wrists() {
    const found: { left?: Vector3; right?: Vector3 } = this.gloves.wrists()
    for (const side of SIDES) { const m = this.drawn[side]?.joints; if (m) found[side] = new Vector3(m[12], m[13], m[14]) }
    return found
  }
  /** Where the first finger of each hand ends as it is drawn, to touch things with; a hand round a drumstick touches nothing. */
  fingertips(): { side: HandSide; at: Vector3 }[] {
    const gloves = this.gloves.fingertips(), i = INDEX_TIP * 16 + 12
    return SIDES.flatMap(side => {
      const m = this.drawn[side]?.joints
      if (!m) return gloves.filter(tip => tip.side === side)
      return this.tracked.fingers.some(finger => finger.side === side && finger.stick) ? [] : [{ side, at: new Vector3(m[i], m[i + 1], m[i + 2]) }]
    })
  }
  clear() {
    this.tracked.clear(); this.fists.clear(); this.drawn = {}; this.skins.draw({}, Vector3.ZeroReadOnly)
    for (const hand of this.tracked.hands.values()) handPad(hand.source).rest()
    for (const side of SIDES) this.buttons[side].hide()
    this.say('bareHands', 'none'); this.say('wristButton', undefined)
  }
}

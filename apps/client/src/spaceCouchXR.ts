// The Space Couch in a headset: thumbsticks fly it, a fingertip or a ray
// presses its buttons, and the headset's own seat becomes the cushion.
import { Quaternion, Ray, Vector3 } from '@babylonjs/core'
import type { WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import { padOf } from './handPads.ts'
import type { SpaceCouchRoom } from './spaceCouchRoom'

/** Eyes to this spot, facing this way: the same position write a teleport makes. */
export function sitInXR(xr: WebXRDefaultExperience, eyes: readonly [number, number, number], yaw: number) {
  const camera = xr.baseExperience.camera, ahead = camera.getDirection(Vector3.Forward())
  const turn = yaw - Math.atan2(ahead.x, ahead.z)
  camera.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), turn).multiply(camera.rotationQuaternion)
  camera.position.copyFromFloats(...eyes)
}

export function rideInXR(room: SpaceCouchRoom, xr: WebXRDefaultExperience, session: XRSession, active: () => boolean, holding: (controller: WebXRInputSource) => boolean, busy: (side: 'left' | 'right') => boolean) {
  const manager = xr.baseExperience.sessionManager, rays = [new Ray(Vector3.Zero(), Vector3.Forward(), 20), new Ray(Vector3.Zero(), Vector3.Forward(), 20)]
  // Someone who puts the headset on while they are sitting stays sitting.
  let settled = false
  const frame = manager.onXRFrameObservable.add(() => {
    if (!active() || session.visibilityState !== 'visible') return
    if (!settled) { settled = true; if (room.seated) room.sitDown() }
    const sticks = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }, tips: Vector3[] = [], pointing: Ray[] = []
    const hands: { side: 'left' | 'right'; ray: Ray; held: boolean }[] = []
    for (const controller of xr.input.controllers) {
      const side = controller.inputSource.handedness, pad = padOf(controller.inputSource)
      if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer') continue
      // A stick that is scrolling the game on the TV does not also stand anyone up.
      if (pad?.mapping === 'xr-standard' && !busy(side)) sticks[side] = { x: pad.axes[2] ?? 0, y: pad.axes[3] ?? 0 }
      if (holding(controller)) continue
      tips.push(controller.pointer.absolutePosition)
      const ray = rays[pointing.length]!
      controller.getWorldPointerRayToRef(ray); ray.length = 20
      pointing.push(ray)
      hands.push({ side, ray, held: pad?.buttons[0]?.pressed === true })
      if (pointing.length === rays.length) break
    }
    room.sticks(sticks); room.use(hands.some(hand => hand.held), hands); room.touch(tips); room.pointAt(pointing)
  })
  session.addEventListener('end', () => { manager.onXRFrameObservable.remove(frame); room.sessionEnded() }, { once: true })
}

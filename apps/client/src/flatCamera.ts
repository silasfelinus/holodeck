// The camera for screens without a headset (owner direction 2026-12-23): drag with one
// finger or the mouse to look round, two fingers up or down to walk, and a tap on the
// ground to be there. Doors, buttons and signs keep their own answer to a tap.
import { Ray, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Scene, UniversalCamera } from '@babylonjs/core'

type Vec3 = [number, number, number]
/** The farthest a tap carries somebody, in metres: past this it is a tap at the view. */
export const TAP_REACH = 40
/** Two fingers this many pixels from where they came down walk at full speed. */
const FULL_WALK = 90
/** Room for the camera's own width between a landing and a wall. */
const CLEAR = 0.42

/** How fast two fingers walk, from their height when they met and now: up is ahead, from -1 to 1, with a still middle. */
export function twoFingerWalk(from: number, now: number): number {
  const pull = (from - now) / FULL_WALK
  return Math.abs(pull) < 0.12 ? 0 : Math.max(-1, Math.min(1, pull))
}

/**
 * Babylon's own touch input walks with one finger and spins for as long as it is held.
 * Here a finger looks as the mouse does.
 */
export function lookByTouch(camera: UniversalCamera, canvas: HTMLCanvasElement, walk: (speed: number) => void) {
  camera.inputs.removeByType('FreeCameraTouchInput')
  const mouse = camera.inputs.attached.mouse as unknown as { touchEnabled: boolean; angularSensibility: number; buttons: number[] }
  mouse.touchEnabled = true
  const look = mouse.angularSensibility, fingers = new Map<number, number>()
  let from: number | null = null
  const height = () => [...fingers.values()].reduce((sum, y) => sum + y, 0) / fingers.size
  const lift = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return
    if (from !== null) { from = null; walk(0) }
    // The finger that stays down does not swing the view: looking begins again with the next touch.
    if (!fingers.size) mouse.angularSensibility = look
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return
    fingers.set(event.pointerId, event.clientY)
    if (fingers.size === 2) { from = height(); mouse.angularSensibility = Infinity }
  })
  canvas.addEventListener('pointermove', event => {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, event.clientY)
    if (from !== null) walk(twoFingerWalk(from, height()))
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, lift)
  /** `drawing`: the left button, or a finger, moves what is in the hand, and the view stays where it is. */
  return (reserveRightButton: boolean, drawing = false) => { mouse.buttons = [0, 1, 2].filter(button => button === 0 ? !drawing : button !== 2 || !reserveRightButton) }
}

/** The spot on a floor that a ray meets before anything else, moved clear of walls; null when it meets none near enough. */
export function floorUnder(scene: Scene, ray: Ray, floors: readonly AbstractMesh[]): Vec3 | null {
  const reach = new Ray(ray.origin, ray.direction, TAP_REACH)
  const floor = scene.pickWithRay(reach, mesh => mesh.isEnabled() && floors.includes(mesh))
  if (!floor?.hit || !floor.pickedPoint) return null
  const first = scene.pickWithRay(reach, mesh => mesh.isEnabled() && mesh.isVisible && !floors.includes(mesh) && (mesh.isPickable || mesh.checkCollisions))
  // A carpet or a painted floor lies on the one that is walked: that is no wall in the way.
  if (first?.hit && first.distance < floor.distance - 0.3) return null
  const at = floor.pickedPoint.clone(), waist = new Vector3()
  for (let i = 0; i < 8; i++) {
    const turn = i * Math.PI / 4, way = new Vector3(Math.sin(turn), 0, Math.cos(turn))
    waist.copyFromFloats(at.x, at.y + 0.9, at.z)
    const wall = scene.pickWithRay(new Ray(waist, way, CLEAR), mesh => mesh.isEnabled() && mesh.checkCollisions && !floors.includes(mesh))
    if (wall?.hit) at.subtractInPlace(way.scale(CLEAR - wall.distance))
  }
  return [at.x, at.y, at.z]
}

/** A jump is shown as a blink. Nothing here runs in a headset. */
export function blink(canvas: HTMLCanvasElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  canvas.animate([{ opacity: 0.1 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
}

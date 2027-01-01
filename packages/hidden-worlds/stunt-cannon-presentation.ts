import { HERO_HEIGHT, JOINTS } from './plumber-motion.ts'
import type { Pose, V3 } from './plumber-motion.ts'
import { PIECES } from './stunt-layout.ts'
import type { Piece } from './stunt-layout.ts'

// Shared by the virtual prop and avatar so layout rotation and live aim cannot
// separate its painted mouth from the entrance/exit animation.
export const CANNON_MOUTH = { y: .109, z: .206, tilt: 1.27 }
export const CANNON_REVEAL_SECONDS = .17
const PEEK_NECK = HERO_HEIGHT * .824
const mix = (a: number, b: number, t: number) => a + (b-a)*t
const ease = (x: number) => { const t = Math.min(1, Math.max(0,x)); return t*t*(3-2*t) }
const a = (x=0,y=0,z=0): V3 => [x,y,z]
export type CannonPresentation = {
  clip: 'Cannon Peek' | 'Cannon Eject' | 'Cannon Flail'
  position: V3
  pose: Pose
  crop?: { normal: V3; point: V3 }
}

export function cannonPresentation(piece: Pick<Piece,'x'|'y'|'z'>, yaw: number, position: V3, elapsed?: number): CannonPresentation {
  const fx = Math.sin(yaw), fz = Math.cos(yaw)
  const muzzleY = piece.y + PIECES.cannon.size[1]/2 + CANNON_MOUTH.y
  const muzzle: V3 = [piece.x + CANNON_MOUTH.z*fx, muzzleY, piece.z + CANNON_MOUTH.z*fz]
  const angles = Object.fromEntries(JOINTS.map(joint => [joint,a()])) as Pose['angles']
  const pose: Pose = { offset:a(), angles }
  const t = elapsed ?? 0
  const p = ease(t / CANNON_REVEAL_SECONDS)
  // The ready pose is confined to the aperture: everything below the neckline
  // is cropped, regardless of viewing angle. No need to resize the shared rig.
  const cut: V3 = [muzzle[0],muzzle[1]+.034,muzzle[2]]
  const angle = CANNON_MOUTH.tilt * ease(t / .09)
  const crop = p < 1 ? { normal:a(-fx*Math.sin(angle),-Math.cos(angle),-fz*Math.sin(angle)), point:cut } : undefined
  const sway = Math.sin(t*21), kick = Math.sin(t*17+1.2), reach = Math.sin(t*24+1.9)
  angles.hips = a((54+9*sway)*p,(11+11*kick)*p,(20+13*sway)*p)
  angles.chest = a(-19*p,-13*p,-9*p)
  angles.head = a(-14*p,mix(19,9+8*sway,p),mix(-7,6,p))
  angles.leftArm = a((110+40*sway)*p,(-20+28*kick)*p,(-76+40*sway)*p)
  angles.rightArm = a((62+40*reach)*p,(23-36*sway)*p,(63-42*reach)*p)
  angles.leftForearm = a((-62-34*reach)*p)
  angles.rightForearm = a((-49-30*kick)*p)
  angles.leftLeg = a((-72+38*kick)*p,12*p,-29*p)
  angles.rightLeg = a((46-29*kick)*p,-18*p,35*p)
  angles.leftShin = a((72+27*kick)*p)
  angles.rightShin = a((38+23*reach)*p)
  // Cosmetic starting offset decays to the unmodified simulation root. One
  // continuous path from the lip, not a teleport from the controller origin.
  const z = CANNON_MOUTH.z + .062
  const y = cut[1] - PEEK_NECK - (piece.y+.14)
  const settle = ease(t / .31)
  return {
    clip: elapsed === undefined ? 'Cannon Peek' : crop ? 'Cannon Eject' : 'Cannon Flail',
    position: [position[0]+mix(z*fx,0,settle),position[1]+mix(y,0,settle),position[2]+mix(z*fz,0,settle)],
    pose, crop,
  }
}

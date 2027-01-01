import { HERO_HEIGHT, type V3 } from './plumber-motion.ts'

export const FAMILIAR_HEIGHTS = [.254, .3556, HERO_HEIGHT, .6096, .762, .9144, 1.0668, 1.2192] as const
export const FAMILIAR_DEFAULT_SIZE = 2
const compass = [[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[.707,-.707],[-.707,.707],[-.707,-.707]] as const
export type ClearTrace = (from: V3, to: V3) => boolean

export const familiarBody = (height: number) => ({ height, radius: height*.34, step: height*.38 })

/** Collision samples for the existing upright rig, measured from her feet. */
export function familiarPathFits(from: V3, to: V3, height: number, clear: ClearTrace) {
  const { radius, step } = familiarBody(height)
  if (Math.abs(to[1]-from[1]) > step + 1e-6) return false
  const [x,y,z] = to
  const base = Math.min(.035, height*.1)
  for (const [dx,dz] of [[0,0],...compass] as const) {
    const px=x+dx*radius, pz=z+dz*radius
    if (!clear([px,y+base,pz],[px,y+height,pz])) return false
  }
  const feet = Math.max(from[1],y)
  const along = Math.hypot(x-from[0],z-from[2])
  const nx = along > 1e-6 ? -(z-from[2])/along : 0
  const nz = along > 1e-6 ? (x-from[0])/along : 0
  for (const fraction of [.18,.50,.91]) {
    const level = feet+height*fraction
    for (const [dx,dz] of compass) {
      if (!clear([x,level,z],[x+dx*radius,level,z+dz*radius])) return false
    }
    if (along > 1e-6) for (const offset of [-radius,0,radius]) {
      if (!clear([from[0]+nx*offset,level,from[2]+nz*offset],[x+nx*offset,level,z+nz*offset])) return false
    }
  }
  return true
}

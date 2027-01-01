import { CLIPS, sampleMotion } from './plumber-motion.ts'
import type { Motion, V3 } from './plumber-motion.ts'
import type { Actor } from './plumber-controller.ts'

export const PORTAL_MOTIONS = ['wallEnter','wallExit','floorEnter','floorExit'] as const
export const isPortalMotion = (motion: Motion) => PORTAL_MOTIONS.some(portal => portal === motion)
export type PortalKind = 'wall' | 'floor'
export type PortalAnchor = { kind: PortalKind; position: V3; turn: 0 | 1 | 2 | 3 }

export function portalAnchor(kind: PortalKind): PortalAnchor {
  return kind === 'wall' ? { kind, position:[0,0,1.5], turn:2 } : { kind, position:[0,0,.26], turn:0 }
}
const directions: readonly (readonly [number,number])[] = [[0,1],[1,0],[0,-1],[-1,0]]
function at(anchor: PortalAnchor, depth: number, height = 0): V3 {
  const [x,z] = directions[anchor.turn]
  return [anchor.position[0]+x*depth, anchor.position[1]+height, anchor.position[2]+z*depth]
}
export const WALL_PLATFORM = { halfWidth:.36, depth:.82, height:.055 } as const
export const portalMark = (anchor: PortalAnchor) => at(anchor,.64,anchor.kind==='wall' ? WALL_PLATFORM.height : 0)
export function portalPlatformTop(anchor: PortalAnchor, x: number, z: number, maxHeight: number): number {
  if (anchor.kind!=='wall') return 0
  const [nx,nz]=directions[anchor.turn], dx=x-anchor.position[0], dz=z-anchor.position[2]
  const depth=dx*nx+dz*nz, across=dx*nz-dz*nx
  const top=anchor.position[1]+WALL_PLATFORM.height
  return depth>=0 && depth<=WALL_PLATFORM.depth && Math.abs(across)<=WALL_PLATFORM.halfWidth && top<=maxHeight ? top : 0
}
export const portalYaw = (anchor: PortalAnchor) => anchor.turn * Math.PI/2
export const nearPortalMark = (anchor: PortalAnchor, position: V3) => {
  const mark = portalMark(anchor)
  return Math.abs(mark[1]-position[1]) <= .025 && Math.hypot(mark[0]-position[0],mark[2]-position[2]) <= .135
}

export class PortalRehearsal {
  phase: 'backstage' | 'entering' | 'stage' | 'exiting' = 'backstage'
  private elapsed = 0
  private from: V3 = [0,0,0]
  readonly anchor: PortalAnchor
  constructor(anchor: PortalAnchor) { this.anchor=anchor }

  start(position: V3, clearLanding: (at: V3) => boolean): boolean {
    const mark = portalMark(this.anchor)
    if (this.phase === 'backstage' && clearLanding(mark)) this.phase = 'entering'
    else if (this.phase === 'stage' && nearPortalMark(this.anchor,position) && clearLanding(mark)) {
      this.from = [...position]
      this.phase = 'exiting'
    } else return false
    this.elapsed = 0
    return true
  }

  reset() { this.phase = 'backstage'; this.elapsed = 0 }

  step(delta: number): { actor: Actor; opening: number; finished: boolean } | undefined {
    if (this.phase !== 'entering' && this.phase !== 'exiting') return
    const entering = this.phase === 'entering'
    const motion: typeof PORTAL_MOTIONS[number] = this.anchor.kind === 'wall'
      ? entering ? 'wallEnter' : 'wallExit'
      : entering ? 'floorEnter' : 'floorExit'
    const total = CLIPS[motion].seconds
    this.elapsed = Math.min(total, this.elapsed + (Number.isFinite(delta) ? Math.max(0,Math.min(.05,delta)) : 0))
    const t = this.elapsed / total
    const progress = Math.max(0,Math.min(1,(t-.14)/.76))
    const u = progress*progress*(3-2*progress)
    const back = this.anchor.kind === 'wall' ? at(this.anchor,-.45,WALL_PLATFORM.height) : at(this.anchor,0,-.60)
    const mark = portalMark(this.anchor)
    const from = entering ? back : this.from
    const to = entering ? mark : back
    const mix = (a: V3,b: V3,f: number): V3 => a.map((n,i) => n+(b[i]-n)*f) as V3
    // Climb vertically through the opening before stepping onto the stage.
    const across = at(this.anchor,0)
    const split = entering ? .55 : .45
    const position = u===0 ? from : u===1 ? to : this.anchor.kind === 'wall' ? mix(from,to,u)
      : u <= split ? mix(from,across,u/split) : mix(across,to,(u-split)/(1-split))
    const pose = sampleMotion(motion,this.elapsed)
    pose.offset = [0,0,0] // clip offsets are preview-only, never change the live route
    const yaw = portalYaw(this.anchor) + (entering ? 0 : Math.PI)
    const opening = Math.min(1,t/.14,(1-t)/.1)
    const finished = t===1
    if (finished) this.phase = entering ? 'stage' : 'backstage'
    return {actor:{position,yaw,motion,pose},opening,finished}
  }
}

// Pure preview only: no placement, camera, safety-boundary or persistence writes.
import { add, sub, dot, type Vec3 } from '../toys/world.ts'
import { clearCoursePath } from './room-course.ts'
import { createRoomModel, type RoomBox, type RoomInput } from './room-model.ts'
import { PIECES, type Piece } from './stunt-layout.ts'

type Bounds = { center: Vec3; width: number; depth: number; yaw?: number }
type Confirmed = Pick<RoomInput, 'planes' | 'boxes'>
export type GymInput = {
  seed: number
  heroHeight?: number
  source:
    | { kind: 'virtual-mat'; width?: number; depth?: number }
    | { kind: 'manual-rectangle'; bounds: Bounds; confirmed?: Confirmed }
    | { kind: 'confirmed-surface'; surfaceId: string; confirmed: Confirmed }
}
export type GymLeg = { move: 'run' | 'jump'; feet: Vec3[] }
export type GymPreview =
  | { status: 'unavailable'; reason: 'invalid-input' | 'confirm-flat-support' | 'no-clear-patch' }
  | {
      status: 'preview'; seed: number; source: GymInput['source']['kind']
      mat: { center: Vec3; yaw: number; radius: number }; pieces: Piece[]
      start: Vec3; goal: Vec3; route: GymLeg[]; alternate: GymLeg[] | null
      unfilled: { slot: 'platform' | 'alternate' | 'cannon'; reason: string }[]
    }

const EPS = .02
const MAX_MAT_RADIUS = 1.5
const validVec = (p: Vec3) => p.length === 3 && p.every(v => Number.isFinite(v) && Math.abs(v) <= 1000)
type Point2 = [number, number]
function distanceToFootprint(x: number, z: number, points: readonly Point2[]): number {
  let min = Infinity, positive = false, negative = false, area = 0
  for (let i=0;i<points.length;i++) {
    const [a,b] = points[i]!, [c,d] = points[(i+1)%points.length]!
    const u=c-a,v=d-b,dx=x-a,dz=z-b
    const length=u*u+v*v
    area += a*d-c*b
    if (length<1e-10) continue
    const cross = u*dz-v*dx
    positive ||= cross>1e-8
    negative ||= cross< -1e-8
    const t = Math.max(0, Math.min(1, (dx*u+dz*v)/length))
    min = Math.min(min,Math.hypot(dx-t*u,dz-t*v))
  }
  if ((!positive || !negative) && Math.abs(area)>1e-8) return 0
  if (min===Infinity && points[0]) return Math.hypot(x-points[0][0],z-points[0][1])
  return min
}
const validDimension = (n: number) => Number.isFinite(n) && n > 0 && n <= 100

export function previewRoomGym({ seed, heroHeight = .4572, source }: GymInput): GymPreview {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      !Number.isFinite(heroHeight) || heroHeight < .1 || heroHeight > 1.5)
    return { status: 'unavailable', reason: 'invalid-input' }

  const known = source.kind === 'virtual-mat' ? {} : source.confirmed
  // Explicitly pass finite planes and boxes, not a full headset scan.
  const room = createRoomModel({ planes: known?.planes, boxes: known?.boxes })
  let bounds: Bounds
  let supportId: string | undefined
  if (source.kind === 'virtual-mat') {
    bounds = { center: [0, 0, 0], width: source.width ?? 3.1, depth: source.depth ?? 3.1 }
  } else if (source.kind === 'manual-rectangle') {
    bounds = source.bounds
  } else {
    const surface = room.surfaces.find(item => item.id === source.surfaceId)
    if (!surface || surface.source === 'scan' || surface.normal[1] < .999999 ||
        surface.vertices.length !== 4 ||
        surface.vertices.some(point => Math.abs(point[1] - surface.center[1]) > .001))
      return { status: 'unavailable', reason: 'confirm-flat-support' }
    const edge = sub(surface.vertices[1]!, surface.vertices[0]!)
    const other = sub(surface.vertices[3]!, surface.vertices[0]!)
    bounds = { center: surface.center, width: Math.hypot(...edge), depth: Math.hypot(...other),
      yaw: Math.atan2(-edge[2], edge[0]) }
    supportId = surface.id
  }
  const yaw = bounds.yaw ?? 0
  if (!validVec(bounds.center) || !Number.isFinite(yaw) || !validDimension(bounds.width) || !validDimension(bounds.depth))
    return { status: 'unavailable', reason: 'invalid-input' }

  const rx: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const rz: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const floor = bounds.center[1]
  const headroom = heroHeight + .53
  // Project confirmed planes and boxes onto the stage plane. A wall becomes
  // a finite segment even when it is diagonal to the stage, not an invented
  // rectangular wall filling the entire patch. Every footprint stays excluded
  // throughout the avatar's possible vertical movement.
  const obstacles: Point2[][] = room.surfaces.flatMap(surface => {
    if (surface.source!=='plane' || surface.id === supportId ||
        surface.vertices.every(p => p[1] <= floor + .001) ||
        surface.vertices.every(p => p[1] >= floor + headroom + EPS)) return []
    return [surface.vertices.map(p => {
      const q = sub(p, bounds.center)
      return [dot(q,rx),dot(q,rz)] as Point2
    })]
  })
  for (const box of room.boxes) {
    if (box.center[1] + box.size[1]/2 <= floor + .001 ||
        box.center[1] - box.size[1]/2 >= floor + headroom + EPS) continue
    const center = sub(box.center, bounds.center), a = (box.yaw ?? 0) - yaw
    const c = Math.cos(a), s = Math.sin(a), x = dot(center,rx), z = dot(center,rz)
    obstacles.push([[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sz]) => {
      const u = sx!*box.size[0]/2,v = sz!*box.size[2]/2
      return [x+c*u+s*v,z-s*u+c*v]
    }))
  }

  const halfX = bounds.width/2, halfZ = bounds.depth/2
  const minRadius = Math.max(.46, heroHeight + .12)
  const count = (half: number) => Math.max(1, Math.min(14, Math.ceil(half/.14)))
  const nx = count(halfX), nz = count(halfZ)
  let best: { x: number; z: number; radius: number } | undefined
  // Find the largest sampled clear disk (up to the existing 3 m stage size).
  // On a tie, keep it nearest the centre of the selected support.
  for (let i=-nx; i<=nx; i++) for (let j=-nz; j<=nz; j++) {
    const x = halfX*i/nx, z = halfZ*j/nz
    let radius = Math.min(MAX_MAT_RADIUS, halfX-Math.abs(x)-EPS, halfZ-Math.abs(z)-EPS)
    if (radius < minRadius) continue
    for (const o of obstacles) {
      radius = Math.min(radius, distanceToFootprint(x,z,o)-EPS)
      if (radius < minRadius) break
    }
    if (radius < minRadius) continue
    if (!best || radius > best.radius+1e-8 ||
        (Math.abs(radius-best.radius)<=1e-8 && x*x+z*z < best.x*best.x+best.z*best.z))
      best={x,z,radius}
  }
  if (!best) return { status: 'unavailable', reason: 'no-clear-patch' }

  const mat = { center: add(add(bounds.center, rx, best.x), rz, best.z), yaw, radius: best.radius }
  const avatarRadius = heroHeight/2, walkRadius = mat.radius-avatarRadius-EPS
  const span = walkRadius*.85
  const start: Vec3 = [-span, 0, 0], goal: Vec3 = [span, 0, 0]
  const inMat = ([x,,z]: Vec3) => Math.hypot(x,z) <= walkRadius+1e-8
  const run = (a: Vec3, b: Vec3): GymLeg => ({ move: 'run', feet: [a,b] })
  const clear = (legs: GymLeg[], solid: readonly RoomBox[]) => {
    const virtualRoom = createRoomModel({ boxes: solid })
    return legs.every(leg => leg.feet.every(inMat) &&
      clearCoursePath(virtualRoom, leg.feet.map(p => [p[0],p[1]+avatarRadius+EPS,p[2]]),avatarRadius))
  }
  const jump = (a: Vec3, b: Vec3): GymLeg => ({ move: 'jump', feet: Array.from({ length: 33 }, (_,i) => {
    const t = i/32
    return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t+4*Math.min(heroHeight*.62,.27)*t*(1-t), a[2]+(b[2]-a[2])*t]
  }) })
  let route = [run(start,goal)], alternate: GymLeg[] | null = null
  const pieces: Piece[] = []
  const solids: RoomBox[] = []
  const [w,h,d] = PIECES.platform.size
  const random = (Math.imul(seed ^ 0x85ebca6b, 0x9e3779b1) >>> 0)
  const nxOffset = [-.10, .10, 0]
  if (random % 2) nxOffset.reverse()
  for (const x of nxOffset) {
    const fits = Math.hypot(Math.abs(x)+w/2, d/2) + EPS <= mat.radius &&
      avatarRadius+EPS <= Math.min(w,d)/2
    const top: Vec3 = [x,h,0]
    const safeMove = (a: Vec3, b: Vec3) => Math.hypot(b[0]-a[0], b[2]-a[2]) <= heroHeight*2.4 &&
      Math.abs(a[1]-b[1]) <= heroHeight*.52
    if (!fits || !safeMove(start,top) || !safeMove(top,goal)) continue
    const piece = { kind: 'platform', id: 'gym-platform', x, y: 0, z: 0, turn: 0 } as const
    const block: RoomBox = { id: piece.id, label: 'practice platform', center: [x,h/2,0], size: [w,h,d] }
    const trial = [jump(start,top),jump(top,goal)]
    if (!clear(trial,[block])) continue
    pieces.push(piece); solids.push(block); route=trial
    break
  }

  // Every option starts and finishes at the same points; no one-way detour.
  for (const sign of random&2 ? [-1,1] : [1,-1]) {
    const z = sign*walkRadius*.74
    const a: Vec3 = [-walkRadius*.57,0,z], b: Vec3 = [walkRadius*.57,0,z]
    const trial = [run(start,a),run(a,b),run(b,goal)]
    if (clear(trial,solids)) { alternate=trial; break }
  }

  return { status: 'preview', seed, source: source.kind, mat, pieces, start, goal, route, alternate,
    unfilled: [
      ...(!pieces.length ? [{ slot: 'platform' as const, reason: 'no-clear-platform-route' }] : []),
      ...(!alternate ? [{ slot: 'alternate' as const, reason: 'no-clear-bypass' }] : []),
      { slot: 'cannon', reason: 'stunt-simulator-landing-check-required' },
    ] }
}

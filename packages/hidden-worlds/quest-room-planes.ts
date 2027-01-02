// Read-only bridge from consented WebXR planes to the finite room model.
import { add, dot, long, sub, unit } from '../toys/world.ts'
import type { Vec3 } from '../toys/world.ts'
import { createRoomModel } from './room-model.ts'
import type { RoomModel, RoomPlane } from './room-model.ts'

type Point = { x: number; y: number; z: number }
type XRDetectedPlane<S> = {
  planeSpace: S
  polygon: readonly Point[]
  semanticLabel?: string | null
  lastChangedTime: number
}
export type QuestPlaneFrame<S, R> = {
  detectedPlanes?: Iterable<XRDetectedPlane<S>>
  getViewerPose(reference: R): unknown
  getPose(space: S, reference: R): { transform: { matrix: ArrayLike<number> } } | null
}
export type QuestRoomRead = {
  status: 'tracking-lost' | 'unavailable' | 'no-planes' | 'preview' | 'confirmed'
  room: RoomModel | null
  candidates: { id: string; label: string }[]
  confirmedWalls: string[]
}
const MAX_PLANES = 64
const movementTolerance = .025
const rectangleTolerance = .004
const openingClearance = .10
const allowedLabels = new Set(['wall','floor','ceiling','table','couch','chair','seat','door','window','cabinet','shelf','screen','desk','bed','storage'])
const angleOk = (a: Vec3, b: Vec3) => dot(a,b)>.9995

/** Some headsets close the outline by naming its first corner twice. */
function open(polygon: readonly Point[]) {
  const a=polygon[0], b=polygon[polygon.length-1]
  return polygon.length===5 && a && b && Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-4 ? polygon.slice(0,4) : polygon
}
/** A ceiling is over everybody's head whatever its shape: the rectangle round it will do. */
function around(polygon: readonly Point[]) {
  if (polygon.length<3 || polygon.length>64 || !polygon.every(p=>[p.x,p.y,p.z].every(Number.isFinite) && Math.abs(p.y)<rectangleTolerance)) return null
  const xs=polygon.map(p=>p.x), zs=polygon.map(p=>p.z), x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
  return x1-x0<.04 || z1-z0<.04 || x1-x0>20 || z1-z0>20 ? null : {width:x1-x0,height:z1-z0,x:(x0+x1)/2,z:(z0+z1)/2}
}
function rectangle(polygon: readonly Point[]) {
  if (polygon.length !== 4 || !polygon.every(p => [p.x,p.y,p.z].every(Number.isFinite) && Math.abs(p.y)<rectangleTolerance)) return null
  const xs=polygon.map(p=>p.x), zs=polygon.map(p=>p.z)
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
  if (x1-x0<.04 || z1-z0<.04 || x1-x0>20 || z1-z0>20) return null
  const ids=polygon.map(p=>{
    const side=(v:number,lo:number,hi:number)=>Math.abs(v-lo)<rectangleTolerance?0:Math.abs(v-hi)<rectangleTolerance?1:NaN
    return side(p.x,x0,x1)+2*side(p.z,z0,z1)
  })
  if (ids.some(Number.isNaN)||new Set(ids).size!==4) return null
  // No diagonal edges: reject bow ties instead of inventing solid geometry.
  if(ids.some((id,i)=>!([1,2].includes(id ^ ids[(i+1)%4]!)))) return null
  return {width:x1-x0,height:z1-z0,x:(x0+x1)/2,z:(z0+z1)/2}
}

function project<S>(plane: XRDetectedPlane<S>, m: ArrayLike<number>, id: string): RoomPlane | null {
  const label=plane.semanticLabel?.toLowerCase()??'', outline=open(plane.polygon)
  const rect=rectangle(outline) ?? (label==='ceiling' ? around(outline) : null)
  if (!rect || m.length!==16 || !Array.from(m).every(Number.isFinite)) return null
  const x:Vec3=[m[0]!,m[1]!,m[2]!], y:Vec3=[m[4]!,m[5]!,m[6]!], z:Vec3=[m[8]!,m[9]!,m[10]!]
  if ([x,y,z].some(a=>Math.abs(long(a)-1)>.005) || [dot(x,y),dot(x,z),dot(y,z)].some(n=>Math.abs(n)>.005)) return null
  const pos:Vec3=[m[12]!,m[13]!,m[14]!]
  const center=add(add(pos,x,rect.x),z,rect.z)
  if (center.some(a=>Math.abs(a)>100)) return null
  const tagged=label === '' ? 'unclassified' : allowedLabels.has(label) ? label : 'other'
  let normal=unit(y)
  if (['floor','table','seat','desk','couch','chair','bed'].includes(tagged) && normal[1]<0) normal=add([0,0,0],normal,-1)
  return {id,label:tagged,center,normal,width:rect.width,height:rect.height,u:unit(x)}
}

const same = (a:RoomPlane,b:RoomPlane) => a.label===b.label && long(sub(a.center,b.center))<=movementTolerance &&
  angleOk(a.normal,b.normal) && !!a.u && !!b.u && angleOk(a.u,b.u) &&
  Math.abs(a.width-b.width)<=movementTolerance && Math.abs(a.height-b.height)<=movementTolerance
const wall = (p:RoomPlane) => Math.abs(p.normal[1])<=.01 && p.width>=.65 && p.height>=.45 &&
  (p.label==='wall'||p.label==='unclassified')

const opening = (p: RoomPlane) => p.label === 'door' || p.label === 'window'
const cross = ([a,b,c]:Vec3,[d,e,f]:Vec3):Vec3 => [b*f-c*e,c*d-a*f,a*e-b*d]
function obscuredByOpening(face:RoomPlane, gap:RoomPlane) {
  if (!face.u || !gap.u || Math.abs(dot(face.normal,gap.normal))<.98) return false
  const delta=sub(gap.center,face.center), v=unit(cross(face.normal,face.u)), gapV=unit(cross(gap.normal,gap.u))
  const extent=(axis:Vec3)=>Math.abs(dot(axis,gap.u!))*gap.width/2+Math.abs(dot(axis,gapV))*gap.height/2
  return Math.abs(dot(delta,face.normal))<=extent(face.normal)+openingClearance &&
    Math.abs(dot(delta,face.u))<=face.width/2+extent(face.u)+openingClearance &&
    Math.abs(dot(delta,v))<=face.height/2+extent(v)+openingClearance
}

// Instance is tied to one XR session. Call reset on a reference-space reset,
// session end, or tracking suspension. Nothing is written outside the session.
export class QuestRoomPlaneReader<S,R> {
  private ids=new WeakMap<XRDetectedPlane<S>,string>()
  private serial=0
  private reference: R | undefined
  private current=new Map<string,{plane:RoomPlane;updated:number}>()
  private approved=new Map<string,{plane:RoomPlane;updated:number}>()
  /** Every rectangle of the last read, doors, windows and the walls they are in
   *  included, for furniture that is set out around them. Not for what treats a
   *  wall as solid all over: that is the read's own room. */
  seen: readonly RoomPlane[] = []

  reset() { this.seen=[];this.ids=new WeakMap();this.current.clear();this.approved.clear();this.reference=undefined }

  confirmWall(id:string): boolean {
    const entry=this.current.get(id)
    if (!entry || !wall(entry.plane)) return false
    this.approved.set(id,entry)
    return true
  }

  read(frame: QuestPlaneFrame<S,R>, reference:R): QuestRoomRead {
    const empty=(status:QuestRoomRead['status']):QuestRoomRead=>{
      this.reset();return {status,room:null,candidates:[],confirmedWalls:[]}
    }
    if (this.reference!==reference) { this.reset();this.reference=reference }
    try {
      if (!frame.getViewerPose(reference)) return empty('tracking-lost')
      const detected=frame.detectedPlanes
      if (!detected) return empty('unavailable')
      const next=new Map<string,{plane:RoomPlane;updated:number}>()
      let seen=0
      for(const surface of detected) {
        if (++seen>MAX_PLANES) break
        const pose=frame.getPose(surface.planeSpace,reference)
        if (!pose || !Number.isFinite(surface.lastChangedTime)) continue
        const id=this.ids.get(surface)??`xr-plane-${++this.serial}`
        this.ids.set(surface,id)
        const plane=project(surface,pose.transform.matrix,id)
        if (plane) next.set(id,{plane,updated:surface.lastChangedTime})
      }
      if (!next.size) return empty('no-planes')
      // The pilot does not cut holes into detected polygons. Exclude the
      // whole ambiguous face, not just its candidate badge, so the course
      // and wall-stick physics cannot treat a doorway as a solid wall.
      this.seen=[...next.values()].map(x=>x.plane)
      const openings=this.seen.filter(opening)
      for (const [id,{plane}] of next) {
        if (opening(plane) || (wall(plane) && openings.some(gap=>obscuredByOpening(plane,gap)))) next.delete(id)
      }
      this.current=next
      for (const [id,old] of this.approved) {
        const fresh=next.get(id)
        if (!fresh || fresh.updated!==old.updated || !same(old.plane,fresh.plane)) this.approved.delete(id)
      }
      const planes=[...next.values()].map(x=>x.plane)
      const candidates=planes.filter(wall).map(({id,label})=>({id,label}))
      const confirmedWalls=[...this.approved.keys()]
      return {status:confirmedWalls.length?'confirmed':'preview',room:createRoomModel({planes}),candidates,confirmedWalls}
    } catch {
      return empty('unavailable')
    }
  }
}

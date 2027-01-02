// Session-local contacts from optional WebXR mesh-detection. Keep scanned
// triangles exactly where supplied; never fill an opening or classify a global mesh.
import { locatedRoomMeshes } from './room-scan-mesh.ts'
import type { ScanFrame } from './room-scan-preview.ts'
import type { RoomScan } from './room-model.ts'
import type { Vec3 } from '../toys/world.ts'

export const MAX_CONTACT_TRIANGLES = 384
const ROOM_FLOOR_TOLERANCE = .12
export type RoomMeshContacts = { scan: RoomScan; walls: boolean }

export function roomMeshContacts<S,R>(frame: ScanFrame<S,R>, ref: R, floor: number): RoomMeshContacts | undefined {
  const { chunks } = locatedRoomMeshes(frame, ref)
  const scan: RoomScan = { vertices: [], indices: [] }
  let walls = false
  for (const { label, vertices, indices, matrix:m } of chunks) {
    if (label !== 'wall' && label !== 'floor') continue
    // Dense or malformed input is not eligible for toy contacts. In particular,
    // never downsample a complex wall into a guessed full collision surface.
    if (indices.length > MAX_CONTACT_TRIANGLES * 3 || vertices.length > MAX_CONTACT_TRIANGLES * 9) continue
    const point = (i: number):Vec3 | undefined => {
      const at=i*3
      if (at+2>=vertices.length) return
      const x=vertices[at]!,y=vertices[at+1]!,z=vertices[at+2]!
      const p:Vec3=[m[0]!*x+m[4]!*y+m[8]!*z+m[12]!,m[1]!*x+m[5]!*y+m[9]!*z+m[13]!,m[2]!*x+m[6]!*y+m[10]!*z+m[14]!]
      return p.every(v=>Number.isFinite(v)&&Math.abs(v)<=100)?p:undefined
    }
    for (let i=0;i<indices.length&&scan.indices.length<MAX_CONTACT_TRIANGLES*3;i+=3) {
      const a=point(indices[i]!), b=point(indices[i+1]!), c=point(indices[i+2]!)
      if(!a||!b||!c)continue
      const [x,y,z]=b.map((n,j)=>n-a[j]!) as Vec3, [u,v,w]=c.map((n,j)=>n-a[j]!) as Vec3
      const ny=z*u-x*w, area=Math.hypot(y*w-z*v,ny,x*v-y*u)
      if(area<.002)continue
      if(label==='wall' ? Math.abs(ny)/area>.01 :
        Math.abs(ny)/area<.99 || [a,b,c].some(p=>Math.abs(p[1]-floor)>ROOM_FLOOR_TOLERANCE)) continue
      const index=scan.vertices.length
      scan.vertices.push(a,b,c); scan.indices.push(index,index+1,index+2)
      walls ||= label==='wall'
    }
  }
  return scan.indices.length ? {scan,walls} : undefined
}

/** Reuse the collider/index and keep cups attached through ordinary XR pose jitter. */
export function sameRoomMesh(a: RoomMeshContacts | undefined, b: RoomMeshContacts | undefined) {
  return a === b || !!a && !!b && a.walls===b.walls && a.scan.vertices.length===b.scan.vertices.length &&
    a.scan.vertices.every((p,i)=>p.every((coord,j)=>Math.abs(coord-b.scan.vertices[i]![j]!)<.008))
}

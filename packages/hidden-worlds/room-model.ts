// Headset-independent room description in metres, y up. Adapters provide
// validated local coordinates; no cameras, account data or rendering here.
import type { Struck, Vec3, World } from '../toys/world.ts'
export type RoomPlane = { id: string; label: string; center: Vec3; normal: Vec3; width: number; height: number; u?: Vec3; tags?: string[] }
export type RoomBox = { id: string; label: string; center: Vec3; size: Vec3; yaw?: number; tags?: string[] }
export type RoomScan = { vertices: Vec3[]; indices: number[] }
export type RoomInput = { seed?: number; planes?: RoomPlane[]; boxes?: RoomBox[]; scan?: RoomScan }
export type RoomSurface = {
  id: string; label: string; tags: string[]; source: 'plane' | 'box' | 'scan'
  center: Vec3; normal: Vec3; width: number; height: number
  vertices: Vec3[]
}
export type RoomContact = Struck & { surfaceId: string | null }
export type RoomModel = World & {
  traceContact(from: Vec3, to: Vec3, radius: number): RoomContact | null
  seed: number; floor: number; surfaces: readonly RoomSurface[]
  boxes: readonly RoomBox[]; scanTruncated: boolean
}
const EPS = 1e-8
const MAX_SURFACES = 64_000
const MAX_PLANES = 256
const MAX_BOXES = 512
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const valid = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(x => finite(x) && Math.abs(x) <= 1000)
const clone = (v: Vec3): Vec3 => [...v]
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0]*k, a[1] + b[1]*k, a[2] + b[2]*k]
const sub = (a: Vec3, b: Vec3): Vec3 => add(a,b,-1)
const dot = (a: Vec3, b: Vec3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross = (a: Vec3,b: Vec3): Vec3 => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm = (v: Vec3) => Math.hypot(...v)
const scale = (v: Vec3,k: number): Vec3 => [v[0]*k,v[1]*k,v[2]*k]
const unit = (v: Vec3): Vec3 => scale(v, 1/norm(v))
const row = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string,unknown> : {}
const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : []
const label = (v: unknown, fallback: string) => typeof v === 'string' && v.trim() ? v.trim().slice(0,96) : fallback
const tags = (v: unknown) => [...new Set(arr(v).slice(0,32).filter((x): x is string => typeof x === 'string').map(x=>x.trim().slice(0,64)).filter(Boolean))].sort()
const dimension = (v: unknown): v is number => finite(v) && v > EPS && v <= 100
const basis = (normal: Vec3, hint?: Vec3): [Vec3,Vec3] => {
  const u0 = hint ? add(hint,normal,-dot(hint,normal)) : [0,0,0] as Vec3
  const u = norm(u0)>EPS ? unit(u0) : unit(cross(Math.abs(normal[1])>.9?[0,0,1]:[0,1,0],normal))
  return [u,unit(cross(normal,u))]
}
function rect(center: Vec3, normal: Vec3, width: number, height: number, uHint?: Vec3): Vec3[] {
  const [u,v] = basis(normal,uHint)
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(add(center,u,x*width/2),v,y*height/2))
}
function inside(s: RoomSurface,p: Vec3): boolean {
  for(let i=0;i<s.vertices.length;i++){
    const a=s.vertices[i]!, b=s.vertices[(i+1)%s.vertices.length]!
    if(dot(cross(sub(b,a),sub(p,a)),s.normal)<-1e-7)return false
  }
  return true
}
type Bounded = { surface: RoomSurface; low: Vec3; high: Vec3 }
function bound(surface: RoomSurface): Bounded {
  const low=surface.vertices[0]!.slice() as Vec3, high=clone(low)
  for(const v of surface.vertices) for(let i=0;i<3;i++){low[i]=Math.min(low[i]!,v[i]!);high[i]=Math.max(high[i]!,v[i]!)}
  return {surface,low,high}
}
// A small horizontal grid keeps room-local traces off unrelated scan triangles.
// Very large planes are stored once instead of being copied into thousands of cells.
function spatialIndex(items: Bounded[]) {
  const cell=1, map=new Map<string,Bounded[]>(), wide:Bounded[]=[]
  const span=(lo:number,hi:number)=>[Math.floor(lo/cell),Math.floor(hi/cell)] as const
  for(const item of items){
    const [x0,x1]=span(item.low[0],item.high[0]),[z0,z1]=span(item.low[2],item.high[2])
    if((x1-x0+1)*(z1-z0+1)>64){wide.push(item);continue}
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const key=x+','+z,list=map.get(key)
      if(list)list.push(item);else map.set(key,[item])
    }
  }
  return (minX:number,minZ:number,maxX:number,maxZ:number):Iterable<Bounded>=>{
    const [x0,x1]=span(minX,maxX),[z0,z1]=span(minZ,maxZ)
    if((x1-x0+1)*(z1-z0+1)>4096)return items
    const found=new Set(wide)
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)
      for(const item of map.get(x+','+z)??[])found.add(item)
    return found
  }
}
// First approaching root for a sphere around a point, in normalized sweep time.
function sphereTime(delta: Vec3, way: Vec3, radius: number): number {
  const a=dot(way,way), b=dot(delta,way), c=dot(delta,delta)-radius*radius
  if(a<EPS||b>=0)return Infinity
  if(c<=0)return 0
  const disc=b*b-a*c
  return disc>=0?(-b-Math.sqrt(disc))/a:Infinity
}
// Exact rounded sweep against a finite polygon: face, edge capsules and vertices.
function surfaceHit(s: RoomSurface, from: Vec3, way: Vec3, radius: number): Struck | null {
  let best: Struck|null=null
  const take=(at:number,normal:Vec3)=>{
    if(at>=0&&at<=1&&dot(way,normal)<-EPS&&(!best||at<best.at))best={at,normal,point:add(from,way,at)}
  }
  const distance=dot(sub(from,s.center),s.normal), speed=dot(way,s.normal)
  if(Math.abs(speed)>EPS){
    const sign=distance>EPS?1:distance<-EPS?-1:speed<0?1:-1
    const normal=scale(s.normal,sign), approach=speed*sign
    if(approach<-EPS){
      const at=Math.max(0,(radius-Math.abs(distance))/approach)
      const center=add(from,way,at)
      const projected=add(center,s.normal,-dot(sub(center,s.center),s.normal))
      if(inside(s,projected))take(at,normal)
    }
  }
  if(radius>EPS)for(let i=0;i<s.vertices.length;i++){
    const start=s.vertices[i]!, end=s.vertices[(i+1)%s.vertices.length]!
    const edge=sub(end,start), length=norm(edge)
    if(length<EPS)continue
    const u=scale(edge,1/length), d=sub(from,start)
    const dPerp=add(d,u,-dot(d,u)), wPerp=add(way,u,-dot(way,u))
    const t=sphereTime(dPerp,wPerp,radius)
    if(t<=1){
      const p=add(from,way,t),along=dot(sub(p,start),u)
      const n=sub(p,add(start,u,along))
      if(along>=0&&along<=length&&norm(n)>EPS)take(t,unit(n))
    }
    const vertexTime=sphereTime(d,way,radius)
    if(vertexTime<=1){
      const n=sub(add(from,way,vertexTime),start)
      if(norm(n)>EPS)take(vertexTime,unit(n))
    }
  }
  return best
}

export function createRoomModel(input: unknown = {}): RoomModel {
  const data=row(input), surfaces:RoomSurface[]=[], boxes:RoomBox[]=[]
  let floor=Infinity
  const used=new Set<string>()
  const id=(value:unknown,fallback:string)=>{
    const base=label(value,fallback)
    let next=base,n=1
    while(used.has(next))next=base+'-'+(++n)
    used.add(next);return next
  }
  for(const [i,value] of arr(data.planes).slice(0,MAX_PLANES).entries()){
    const p=row(value)
    if(!valid(p.center)||!valid(p.normal)||norm(p.normal)<EPS||!dimension(p.width)||!dimension(p.height))continue
    const center=clone(p.center), normal=unit(p.normal), name=label(p.label,'surface')
    if(name.toLowerCase()==='floor'&&Math.abs(normal[1])>.9)floor=Math.min(floor,center[1])
    surfaces.push({id:id(p.id,'plane-'+i),label:name,tags:tags(p.tags),source:'plane',center,normal,width:p.width,height:p.height,vertices:rect(center,normal,p.width,p.height,valid(p.u)?p.u:undefined)})
  }
  for(const [i,value] of arr(data.boxes).slice(0,MAX_BOXES).entries()){
    const b=row(value)
    if(!valid(b.center)||!valid(b.size)||!b.size.every(dimension))continue
    const box:RoomBox={id:id(b.id,'box-'+i),label:label(b.label,'furniture'),center:clone(b.center),size:clone(b.size),yaw:finite(b.yaw)?b.yaw:0,tags:tags(b.tags)}
    boxes.push(box)
    const yaw=box.yaw!, axes:Vec3[]=[[Math.cos(yaw),0,-Math.sin(yaw)],[0,1,0],[Math.sin(yaw),0,Math.cos(yaw)]]
    for(let d=0;d<3;d++)for(const sign of [-1,1]){
      const normal=scale(axes[d]!,sign),center=add(box.center,normal,box.size[d]!/2)
      const [a,b]=[(d+1)%3,(d+2)%3]
      const width=box.size[a]!,height=box.size[b]!
      surfaces.push({id:id(box.id+'-'+d+'-'+sign,'box-face'),label:box.label,tags:box.tags!.slice(),source:'box',center,normal,width,height,vertices:rect(center,normal,width,height,axes[a]!)})
    }
  }
  const scan=row(data.scan), vertices=arr(scan.vertices),indices=arr(scan.indices)
  let scanTruncated=false
  // Bound the worst case so a malformed or extremely detailed scan cannot
  // hang a headset. The mesh is optional; plane/box geometry remains usable.
  const scanLimit=Math.max(0,MAX_SURFACES-surfaces.length)*3
  scanTruncated=indices.length>scanLimit
  for(let i=0;i+2<Math.min(indices.length,scanLimit);i+=3){
    const ids=indices.slice(i,i+3)
    if(!ids.every(n=>finite(n)&&Number.isInteger(n)&&n>=0&&n<vertices.length))continue
    const a=vertices[ids[0] as number],b=vertices[ids[1] as number],c=vertices[ids[2] as number]
    if(!valid(a)||!valid(b)||!valid(c))continue
    const ab=sub(b,a),ac=sub(c,a),n=cross(ab,ac)
    if(norm(n)<EPS)continue
    surfaces.push({id:id('scan-'+i/3,'scan'),label:'scan',tags:[],source:'scan',center:scale(add(add(a,b),c),1/3),normal:unit(n),width:norm(ab),height:norm(n)/norm(ab),vertices:[clone(a),clone(b),clone(c)]})
  }
  if(!Number.isFinite(floor))floor=0
  // The floor fallback is infinite, even when the detected polygon was cropped,
  // but furniture and wall contacts stay local to their finite polygons.
  const bounded=surfaces.map(bound), near=spatialIndex(bounded)
  const seed=finite(data.seed)?data.seed>>>0:surfaces.reduce((h,s)=>{
    for(const ch of JSON.stringify([s.id,s.label,s.center,s.normal,s.width,s.height,s.tags]))h=Math.imul(h^ch.charCodeAt(0),16777619)
    return h>>>0
  },2166136261)
  const traceContact = (from:Vec3,to:Vec3,radius:number):RoomContact|null => {
    if(!valid(from)||!valid(to)||!finite(radius)||radius<0||radius>100)return null
    const way=sub(to,from)
    if(norm(way)<EPS)return null
    let best:RoomContact|null=null
    if(way[1]<-EPS&&to[1]<=floor+radius){
      const at=Math.max(0,(floor+radius-from[1])/way[1])
      if(at<=1)best={at,point:add(from,way,at),normal:[0,1,0],surfaceId:null}
    }
    const low=[0,1,2].map(i=>Math.min(from[i]!,to[i]!)-radius)
    const high=[0,1,2].map(i=>Math.max(from[i]!,to[i]!)+radius)
    for(const s of near(low[0]!,low[2]!,high[0]!,high[2]!)){
      if(s.low.some((v,i)=>v>high[i]!)||s.high.some((v,i)=>v<low[i]!))continue
      const hit=surfaceHit(s.surface,from,way,radius)
      if(hit&&(!best||hit.at<best.at))best={...hit,surfaceId:s.surface.id}
    }
    return best
  }
  return {
    seed,floor,surfaces,boxes,scanTruncated,traceContact,
    trace(from,to,radius){
      const hit=traceContact(from,to,radius)
      return hit&&{at:hit.at,point:hit.point,normal:hit.normal}
    },
    under(x,z,y){
      if(![x,z,y].every(v=>finite(v)&&Math.abs(v)<=1000))return floor
      let highest=floor
      for(const {surface:s,low,high} of near(x,z,x,z)){
        if(x<low[0]-EPS||x>high[0]+EPS||z<low[2]-EPS||z>high[2]+EPS)continue
        if(s.label.toLowerCase()==='ceiling'||Math.abs(s.normal[1])<.55||(s.source==='box'&&s.normal[1]<.55))continue
        const height=s.center[1]-(s.normal[0]*(x-s.center[0])+s.normal[2]*(z-s.center[2]))/s.normal[1]
        if(height>highest&&height<=y+EPS&&inside(s,[x,height,z]))highest=height
      }
      return highest
    },
  }
}

// Headset-independent traversal candidates. All positions are metres; up is
// the local support normal, so a wall or ceiling may have its own gravity.
import { add, sub, dot, long, unit } from '../toys/world.ts'
import type { Vec3 } from '../toys/world.ts'
import type { RoomModel, RoomSurface } from './room-model.ts'

export type CourseAnchor = { id: string; surface: string; foot: Vec3; up: Vec3; center: Vec3 }
export type CourseMove = 'run' | 'jump' | 'climb' | 'transfer' | 'lift' | 'bridge'
export type CourseLink = { from: string; to: string; move: CourseMove; points: Vec3[]; cost: number }
export type Course = { heroHeight: number; radius: number; anchors: CourseAnchor[]; links: CourseLink[]; seed: number }
export type CourseRoute = { start: CourseAnchor; goal: CourseAnchor; links: CourseLink[]; generated: CourseLink[] }
const UP: Vec3 = [0,1,0]
const EPS = .012
const PROBES: Vec3[] = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const lerp = (a: Vec3,b: Vec3,t: number): Vec3 => add(a,sub(b,a),t)
const distance = (a: Vec3,b: Vec3) => long(sub(a,b))
const clamp = (n: number,a: number,b: number) => Math.max(a,Math.min(b,n))
const valid = (p: Vec3) => p.length===3 && p.every(Number.isFinite)

// The conservative whole-body sphere has a small air gap at a support. A
// stationary overlap check is needed because trace only detects approaching hits.
function boxClear(room: RoomModel,p: Vec3,r: number): boolean {
  for(const b of room.boxes){
    const d=sub(p,b.center),c=Math.cos(b.yaw??0),s=Math.sin(b.yaw??0)
    const q=[d[0]*c-d[2]*s,d[1],d[0]*s+d[2]*c]
    const outside=q.map((v,i)=>Math.max(0,Math.abs(v)-b.size[i]!/2))
    if(Math.hypot(...outside)<r-EPS/2)return false
  }
  return p[1]>=room.floor+r-EPS/2
}
export function clearCoursePath(room: RoomModel,points: readonly Vec3[],radius: number): boolean {
  if(!points.length || !Number.isFinite(radius) || radius<=0)return false
  return points.every((p,i)=>valid(p)&&boxClear(room,p,radius)&&
    (!i || !room.trace(points[i-1]!,p,radius)))
}
function line(a: Vec3,b: Vec3): Vec3[]{return [a,b]}
function arc(a: Vec3,b: Vec3,height: number,radius: number): Vec3[]{
  const steps=clamp(Math.ceil((distance(a,b)+height*2)/Math.max(.045,radius*.45)),12,96)
  return Array.from({length:steps+1},(_,i)=>{const t=i/steps;return add(lerp(a,b,t),UP,4*height*t*(1-t))})
}
function surfaceSamples(s: RoomSurface,radius: number): Vec3[]{
  if(s.vertices.length!==4 || Math.min(s.width,s.height)<2*radius+EPS*2)return []
  // Sample on the finite quad, inset by the hero's radius on each axis.
  const a=s.vertices[0]!, b=s.vertices[1]!, d=s.vertices[3]!
  const u=sub(b,a),v=sub(d,a),du=(radius+EPS)/long(u),dv=(radius+EPS)/long(v)
  if(du>.5||dv>.5)return []
  const nx=clamp(Math.ceil((long(u)-2*radius)/Math.max(.3,radius*2)),1,9)
  const nz=clamp(Math.ceil((long(v)-2*radius)/Math.max(.3,radius*2)),1,9)
  const points:Vec3[]=[]
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++)points.push(add(add(a,u,du+(1-2*du)*i/nx),v,dv+(1-2*dv)*j/nz))
  return points
}
function link(room: RoomModel,r: number,from: CourseAnchor,to: CourseAnchor,move: CourseMove,points: Vec3[]): CourseLink|null{
  if(!clearCoursePath(room,points,r))return null
  return {from:from.id,to:to.id,move,points,cost:points.slice(1).reduce((n,p,i)=>n+distance(points[i]!,p),0)+(move==='run'?0:.12)}
}
export function buildRoomCourse(room: RoomModel,heroHeight=.4572): Course {
  if(!Number.isFinite(heroHeight)||heroHeight<.1||heroHeight>1.5)throw new RangeError('hero height must be .1–1.5 metres')
  const radius=heroHeight/2,anchors:CourseAnchor[]=[],links:CourseLink[]=[]
  const put=(surface:string,foot:Vec3,up:Vec3)=>{
    const center=add(foot,up,radius+EPS)
    if(!boxClear(room,center,radius)||anchors.some(a=>distance(a.center,center)<radius*.2))return
    // Check clearance against finite planes as well as boxes; probe outward
    // from the support, not through it.
    if(PROBES.some(direction=>room.trace(center,add(center,direction,EPS/4),radius)))return
    anchors.push({id:`${surface}:${anchors.length}`,surface,foot,up,center})
  }
  // Prioritize furniture and usable wall/ceiling panels over potentially huge
  // triangle scans. Scan triangulation/aggregation is a separate increment.
  const supports=room.surfaces.filter(s=>s.source==='box'?s.normal[1]>.9:
    s.source==='plane'&&(Math.abs(s.normal[1])>.9||Math.abs(s.normal[1])<.15))
  const floor= supports.find(s=>s.label.toLowerCase()==='floor')
  const fallback:RoomSurface={id:'fallback-floor',label:'floor',source:'plane',tags:[],center:[0,room.floor,0],normal:UP,width:4,height:4,vertices:[[-2,room.floor,-2],[2,room.floor,-2],[2,room.floor,2],[-2,room.floor,2]]}
  const remaining=supports.filter(s=>s!==floor&&s.label.toLowerCase()!=='floor')
  const ordered=[floor??fallback,...remaining.filter(s=>s.source==='box'),...remaining.filter(s=>s.source==='plane')]
  for(const s of ordered.slice(0,48)){
    if(anchors.length>=420)break
    for(const foot of surfaceSamples(s,radius)){
      if(anchors.length>=420)break
      put(s.id,foot,unit(s.normal))
    }
  }
  for(const a of anchors)for(const b of anchors){
    if(a===b)continue
    const delta=sub(b.center,a.center),d=long(delta),same=a.surface===b.surface
    if(d<.015||d>heroHeight*3.2)continue
    let edge:CourseLink|null=null
    const upright=a.up[1]>.9&&b.up[1]>.9
    if(same&&dot(a.up,b.up)>.99&&d<=heroHeight*1.65){
      edge=link(room,radius,a,b,upright?'run':'climb',line(a.center,b.center))
    }else if(upright&&Math.abs(delta[1])<=heroHeight*1.15){
      const rise=Math.max(heroHeight*.48,Math.abs(delta[1])*.55)
      edge=link(room,radius,a,b,'jump',arc(a.center,b.center,rise,radius))
    }else if(!upright&&d<=heroHeight*1.9){
      // Surface transfer is a candidate, not an assertion that the character
      // animation/controller can yet perform a wall-gravity transition.
      edge=link(room,radius,a,b,'transfer',line(a.center,b.center))
    }
    if(edge)links.push(edge)
  }
  return {heroHeight,radius,anchors,links,seed:room.seed}
}
function nearest(course:Course,p:Vec3):CourseAnchor|undefined{
  return course.anchors.reduce<CourseAnchor|undefined>((best,a)=>!best||distance(a.foot,p)<distance(best.foot,p)?a:best,undefined)
}
export function findCourseRoute(room:RoomModel,course:Course,start:Vec3,goal:Vec3):CourseRoute|null{
  if(!valid(start)||!valid(goal))return null
  const a=nearest(course,start),b=nearest(course,goal)
  if(!a||!b||distance(start,a.foot)>course.heroHeight||distance(goal,b.foot)>course.heroHeight)return null
  const edges=new Map<string,CourseLink[]>()
  for(const e of course.links){const list=edges.get(e.from)??[];list.push(e);edges.set(e.from,list)}
  const costs=new Map<string,number>([[a.id,0]]),prev=new Map<string,CourseLink>(),open=new Set([a.id])
  while(open.size){
    const current=[...open].sort((x,y)=>costs.get(x)!-costs.get(y)!||x.localeCompare(y))[0]!
    open.delete(current)
    if(current===b.id){
      const path:CourseLink[]=[];let id=b.id
      while(id!==a.id){const edge=prev.get(id)!;path.unshift(edge);id=edge.from}
      return {start:a,goal:b,links:path,generated:[]}
    }
    for(const edge of edges.get(current)??[]){const cost=costs.get(current)!+edge.cost
      if(cost<(costs.get(edge.to)??Infinity)){costs.set(edge.to,cost);prev.set(edge.to,edge);open.add(edge.to)}
    }
  }
  // Fallback for upright destinations: a virtual lift to a clear elevated
  // point, bridge across, then a lift down. Never promise an obstructed route.
  if(a.up[1]<.9||b.up[1]<.9)return null
  for(const extra of [course.heroHeight*.5,course.heroHeight,course.heroHeight*2]){
    const top=Math.max(a.center[1],b.center[1])+extra
    const pa:Vec3=[a.center[0],top,a.center[2]],pb:Vec3=[b.center[0],top,b.center[2]]
    const points=[a.center,pa,pb,b.center]
    if(!clearCoursePath(room,points,course.radius))continue
    const generated:CourseLink[]=[{from:a.id,to:'virtual:lift-top',move:'lift',points:[points[0]!,pa],cost:distance(points[0]!,pa)},
      {from:'virtual:lift-top',to:'virtual:bridge-end',move:'bridge',points:[pa,pb],cost:distance(pa,pb)},
      {from:'virtual:bridge-end',to:b.id,move:'lift',points:[pb,points[3]!],cost:distance(pb,points[3]!)}]
    return {start:a,goal:b,links:generated,generated}
  }
  return null
}
// Replay the proposed trajectory as collision sweeps. This is not a recorded
// player-input clear; that requires the integrated character controller.
export function replayCourseRoute(room:RoomModel,course:Course,route:CourseRoute):boolean{
  let center=route.start.center,id=route.start.id
  for(const e of route.links){
    if(e.from!==id||!e.points.length||distance(center,e.points[0]!)>1e-6||!clearCoursePath(room,e.points,course.radius))return false
    center=e.points.at(-1)!;id=e.to
  }
  return id===route.goal.id&&distance(center,route.goal.center)<1e-6
}

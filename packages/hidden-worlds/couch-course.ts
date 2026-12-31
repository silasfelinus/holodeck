// A seated course picker, not a Guardian replacement. Uses only the finite
// wall faces confirmed in the current room. Never creates a wall or fills a gap.
import { add, dot, long, sub, unit } from '../toys/world.ts'
import type { Vec3 } from '../toys/world.ts'
import type { RoomModel, RoomSurface } from './room-model.ts'

const MIN_LANE = .65
const NEAR_WALL = .18
const MAX_VIEW = 5
const EDGE = .10
const valid = (v: Vec3) => v.length === 3 && v.every(Number.isFinite)
const flat = ([x,,z]: Vec3): Vec3 => [x,0,z]
const at = (a: Vec3,b: Vec3,t: number) => add(a,sub(b,a),t)

export type CouchLane = { surfaceId: string; start: Vec3; end: Vec3; inward: Vec3 }
export type CouchCorner = { walls: [string,string]; point: Vec3 }
export type CouchCourse = { lanes: CouchLane[]; corners: CouchCorner[] }
type Candidate = CouchLane & { edges: [Vec3,Vec3]; score: number }

function wallBand(wall: RoomSurface, y: number): [Vec3,Vec3] | null {
  if (wall.source !== 'plane' || wall.vertices.length !== 4 || Math.abs(wall.normal[1]) > .01) return null
  const hits: Vec3[] = []
  for (let i=0;i<4;i++) {
    const a=wall.vertices[i]!, b=wall.vertices[(i+1)%4]!
    if ((a[1] <= y && y < b[1]) || (b[1] <= y && y < a[1])) hits.push(at(a,b,(y-a[1])/(b[1]-a[1])))
  }
  return hits.length===2 && long(sub(hits[0]!,hits[1]!))>=MIN_LANE+2*EDGE ? [hits[0]!,hits[1]!] : null
}

export function pickCouchCourse(room: RoomModel, confirmedIds: readonly string[], eye: Vec3, gaze: Vec3): CouchCourse {
  const none = {lanes:[],corners:[]}
  if (!valid(eye) || !valid(gaze) || long(flat(gaze)) < .1) return none
  const forward=unit(flat(gaze)), bindings=new Set(confirmedIds.slice(0,48))
  const seen=new Set<string>(), ambiguous=new Set<string>()
  for (const s of room.surfaces) {
    if (!bindings.has(s.id)) continue
    if (seen.has(s.id)) ambiguous.add(s.id)
    seen.add(s.id)
  }
  const visible = (point: Vec3) => {
    const way=sub(point,eye)
    return long(way)<=MAX_VIEW && dot(unit(flat(way)),forward)>=.57 && !room.trace(eye,point,0)
  }
  const candidates: Candidate[]=[]
  for (const s of room.surfaces) {
    if (!bindings.has(s.id) || ambiguous.has(s.id)) continue
    const edges=wallBand(s,room.floor+.65)
    if (!edges) continue
    const n=unit(flat(s.normal)), side=dot(sub(eye,s.center),n)
    if (Math.abs(side)<.28) continue
    const inward=add([0,0,0],n,Math.sign(side))
    const full=long(sub(edges[1],edges[0])), inset=EDGE/full
    const first=at(edges[0],edges[1],inset), last=at(edges[0],edges[1],1-inset)
    const nSteps=Math.min(96,Math.ceil(full/.13))
    let start: Vec3 | null=null, previous: Vec3 | null=null
    let best: [Vec3,Vec3] | null=null, length=0
    for (let i=0;i<=nSteps;i++) {
      const foot=at(first,last,i/nSteps), center=add(foot,inward,NEAR_WALL)
      if (!visible(center)) { start=previous=null; continue }
      if (!previous || room.trace(previous,center,.09)) start=center
      if (start) {
        const span=long(sub(center,start))
        if (span>length) { best=[start,center]; length=span }
      }
      previous=center
    }
    if (best && length>=MIN_LANE) {
      candidates.push({surfaceId:s.id,start:best[0],end:best[1],inward,edges,
        score:length / Math.max(1,long(sub(eye,at(best[0],best[1],.5))))})
    }
  }
  candidates.sort((a,b)=>b.score-a.score||a.surfaceId.localeCompare(b.surfaceId))
  const corners: CouchCorner[]=[]
  for (let i=0;i<candidates.length;i++) for (let j=i+1;j<candidates.length;j++) {
    const a=candidates[i]!, b=candidates[j]!
    if (Math.abs(dot(a.inward,b.inward))>.35) continue
    for (const p of a.edges) for (const q of b.edges) {
      if (long(sub(p,q))>.12) continue
      const point=at(p,q,.5)
      const nearby=(lane: CouchLane) => Math.min(long(sub(point,lane.start)),long(sub(point,lane.end))) <= .46
      if (nearby(a) && nearby(b) && visible(add(add(point,a.inward,.20),b.inward,.20))) {
        corners.push({walls:[a.surfaceId,b.surfaceId],point})
      }
    }
  }
  // A visible pair is a better stunt stage than an isolated long wall.
  const favorite=corners[0]?.walls??[]
  const selected=[...favorite.map(id=>candidates.find(c=>c.surfaceId===id)!),...candidates.filter(c=>!favorite.includes(c.surfaceId))].slice(0,3)
  const ids=new Set(selected.map(c=>c.surfaceId))
  return {lanes:selected.map(({surfaceId,start,end,inward})=>({surfaceId,start,end,inward})),
    corners:corners.filter(c=>c.walls.every(id=>ids.has(id))).slice(0,3)}
}

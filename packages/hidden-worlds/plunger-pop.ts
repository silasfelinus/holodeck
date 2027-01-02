// Local, virtual-only carnival target game. No XR, rendering, or persistence.
import { add, dot, long, sub, unit } from '../toys/world.ts'
import type { Vec3 } from '../toys/world.ts'
import { createRoomModel } from './room-model.ts'
import type { RoomModel, RoomPlane } from './room-model.ts'

export const PLUNGER_LIMIT=20
const RADIUS=.028
const TRAVEL=7
const PANEL='plunger-practice-panel'
const scale=(a:Vec3,n:number):Vec3=>[a[0]*n,a[1]*n,a[2]*n]
const valid=(a:Vec3)=>a.length===3&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<100)
const slots: [number,number,number,number][]=[
  [-.54,.12,1.28,.145], [.47,.29,1.5,.12], [.05,-.18,1.1,.17], [-.22,.38,1.46,.105],
  [.63,-.18,1.65,.15], [-.68,-.15,1.64,.11], [.02,.51,1.34,.13], [.29,.04,1.58,.094],
]
export type PopTarget={id:number; at:Vec3; radius:number; normal:Vec3}
type Stuck={surfaceId:string; kind:'confirmed-wall'|'virtual-panel'; normal:Vec3}
export type PopShot={id:number; at:Vec3; direction:Vec3; seconds:number; stuck?:Stuck}
export type PopEvent={kind:'target';targetId:number;shotId:number;score:number}
  |{kind:'stick';shotId:number;surfaceId:string;surfaceKind:Stuck['kind']}
export type PopRoom={room:RoomModel;confirmedWallIds:readonly string[];virtualWallIds?:readonly string[]}
export type PopView={eye:Vec3;face:Vec3}
type Context={eye:Vec3;forward:Vec3;right:Vec3;panel:RoomPlane;fallback:RoomModel}

function intersectTarget(from:Vec3,delta:Vec3,t:PopTarget):number {
  const heading=dot(delta,t.normal)
  if(heading>=-1e-8)return Infinity
  const distance=dot(sub(from,t.at),t.normal)
  if(distance<0)return Infinity
  const fraction=Math.max(0,(RADIUS-distance)/heading)
  if(fraction>1)return Infinity
  const touch=add(from,delta,fraction), offset=sub(touch,t.at)
  return long(add(offset,t.normal,-dot(offset,t.normal)))<=t.radius+RADIUS?fraction:Infinity
}

function confirmedWalls(binding:PopRoom|null):Map<string,Vec3> {
  if(!binding)return new Map()
  const asked=new Set(binding.confirmedWallIds.slice(0,432))
  return new Map(binding.room.surfaces.filter(s=>asked.has(s.id)&&(s.source==='scan'||s.source==='plane'&&(s.label==='wall'||s.label==='unclassified'))&&Math.abs(s.normal[1])<.01).map(s=>[s.id,[...s.normal]]))
}

export class PlungerPop {
  private view:Context|null=null
  private binding:PopRoom|null=null
  private walls=new Map<string,Vec3>()
  private virtualWalls=new Map<string,Vec3>()
  private shots:PopShot[]=[]
  private targets:PopTarget[]=[]
  private next=1
  private offset=0
  private points=0
  private readonly targetsEnabled: boolean

  constructor(targetsEnabled=true) { this.targetsEnabled=targetsEnabled }

  get score(){return this.points}
  get equipped(){return this.view!==null}
  get hasRealWall(){return this.walls.size>0}
  get practicePanel():RoomPlane|null {
    const p=this.view?.panel
    return !this.hasRealWall&&!this.virtualWalls.size&&p?{...p,center:[...p.center],normal:[...p.normal],u:p.u&&[...p.u]}:null
  }
  snapshot(){
    return {score:this.points,targets:this.targets.map(t=>({...t,at:[...t.at] as Vec3,normal:[...t.normal] as Vec3})),
      shots:this.shots.map(s=>({...s,at:[...s.at] as Vec3,direction:[...s.direction] as Vec3,
        stuck:s.stuck?{...s.stuck,normal:[...s.stuck.normal] as Vec3}:undefined}))}
  }

  equip(view:PopView,binding:PopRoom|null=null):boolean {
    this.drop()
    const eye=view.eye, face=view.face
    if(!valid(eye)||!valid(face)||Math.hypot(face[0],face[2])<.08)return false
    const forward=unit([face[0],0,face[2]]), right:Vec3=[forward[2],0,-forward[0]]
    const panel:RoomPlane={id:PANEL,label:'practice-panel',center:add(eye,forward,2.65),
      normal:scale(forward,-1),u:right,width:2.65,height:1.7}
    this.view={eye:[...eye],forward,right,panel,fallback:createRoomModel({planes:[panel]})}
    this.updateRoom(binding)
    return true
  }

  // Supply a new binding when the confirmed plane set/alignment changes, not every frame.
  // Stale hits and targets are discarded; the seated frame remains fixed until re-equipped.
  updateRoom(binding:PopRoom|null) {
    this.binding=binding
    this.walls=confirmedWalls(binding)
    this.virtualWalls=confirmedWalls(binding?{...binding,confirmedWallIds:binding.virtualWallIds??[]}:null)
    this.clearAll()
    if(this.view)this.fill()
  }

  clearAll(){this.shots=[];this.targets=[]}
  clearShots(){this.shots=[]}
  drop(){
    this.clearAll();this.points=0;this.offset=0;this.view=null;this.binding=null;this.walls.clear();this.virtualWalls.clear()
  }
  trackingLost(){this.drop()}

  shoot(from:Vec3,direction:Vec3):number|null {
    if(!this.view||!valid(from)||!valid(direction)||long(direction)<.05||long(sub(from,this.view.eye))>1.35)return null
    const id=this.next++
    this.shots.push({id,at:[...from],direction:unit(direction),seconds:0})
    if(this.shots.length>PLUNGER_LIMIT)this.shots.shift()
    return id
  }

  private fill(avoid?:Vec3) {
    if(!this.view||!this.targetsEnabled)return
    const v=this.view
    for(let i=0;i<slots.length&&this.targets.length<3;i++){
      const j=this.offset++%slots.length,[side,up,depth,radius]=slots[j]!
      const at=add(add(add(v.eye,v.forward,depth),v.right,side),[0,up,0])
      if((avoid&&long(sub(avoid,at))<.29)||this.targets.some(t=>long(sub(t.at,at))<.29)||
        at[1]-(this.binding?.room.floor??0)<.28||this.binding?.room.trace(v.eye,at,radius*.68))continue
      this.targets.push({id:this.next++,at,radius,normal:unit(sub(v.eye,at))})
    }
  }

  step(seconds:number, practiceSweep?: (from:Vec3,to:Vec3,radius:number)=>void):PopEvent[] {
    const v=this.view,dt=Number.isFinite(seconds)?Math.min(.05,Math.max(0,seconds)):0
    if(!v||!Number.isFinite(dt)||!dt)return []
    const events:PopEvent[]=[],removed=new Set<number>()
    for(const s of this.shots){
      if(s.stuck)continue
      const delta=scale(s.direction,TRAVEL*dt),to=add(s.at,delta)
      const physical=this.binding?.room.traceContact(s.at,to,RADIUS)
      const virtual=this.hasRealWall||this.virtualWalls.size?null:v.fallback.traceContact(s.at,to,RADIUS)
      const panel=virtual?.surfaceId===PANEL?virtual:null
      const barrier=panel&&(!physical||panel.at<physical.at)?panel:physical
      let target:PopTarget|undefined,best=barrier?.at??Infinity
      for(const t of this.targets){
        const hit=intersectTarget(s.at,delta,t)
        if(hit<best){best=hit;target=t}
      }
      // Ordinary AR practice shares opt-in targets without scoring or bypassing the nearest wall.
      if (!this.targetsEnabled && practiceSweep) {
        const fraction=barrier?Math.max(0,barrier.at-1e-5):1
        if (fraction>0) practiceSweep(s.at,add(s.at,delta,fraction),RADIUS)
      }
      if(target){
        this.targets=this.targets.filter(t=>t.id!==target.id)
        removed.add(s.id)
        events.push({kind:'target',targetId:target.id,shotId:s.id,score:++this.points})
        this.fill(target.at)
      } else if(barrier){
        const id=barrier.surfaceId
        const normal=barrier===panel?v.panel.normal:id?this.walls.get(id)??this.virtualWalls.get(id):undefined
        if(id&&normal&&Math.abs(dot(normal,barrier.normal))>.995){
          const kind=barrier===panel||this.virtualWalls.has(id)?'virtual-panel':'confirmed-wall'
          s.at=add(barrier.point,barrier.normal,-RADIUS)
          s.stuck={surfaceId:id,normal:barrier.normal,kind}
          events.push({kind:'stick',shotId:s.id,surfaceId:id,surfaceKind:kind})
        } else removed.add(s.id)
      } else {
        s.seconds+=dt;s.at=to
        if(s.seconds>=1.3)removed.add(s.id)
      }
    }
    if(removed.size)this.shots=this.shots.filter(s=>!removed.has(s.id))
    if(!this.targets.length)this.fill()
    return events
  }
}

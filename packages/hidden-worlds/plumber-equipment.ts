import { CLIPS, sampleMotion } from './plumber-motion.ts'
import type { Motion, V3 } from './plumber-motion.ts'
import type { Actor, Input } from './plumber-controller.ts'
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
const timeStep=(n:number)=>Number.isFinite(n)?clamp(n,0,.05):0
const axis=(n:number)=>Number.isFinite(n)?clamp(n,-1,1):0

export type Grip = { point: V3; hand: 'both' | 'left'; weight: number }
export type EquipmentActor = Actor & { grip?: Grip; bar?: V3 }
const frame=(position:V3,yaw:number,motion:Motion,elapsed:number,extra:Partial<EquipmentActor>={}):EquipmentActor=>
  ({position:[...position],yaw,motion,pose:sampleMotion(motion,elapsed),...extra})

export const TRAPEZE_PIVOT: V3 = [0,1.62,0]
export const TRAPEZE_LENGTH = .72
const REACH = .46
export class TrapezePractice {
  private state:'idle'|'grab'|'swing'|'release'|'land'='idle'
  private position:V3=[0,0,0]
  private angle=0
  private velocity=0
  private air:V3=[0,0,0]
  private elapsed=0
  private held=false
  reset(){this.state='idle';this.position=[0,0,0];this.angle=0;this.velocity=0;this.air=[0,0,0];this.elapsed=0;this.held=false}
  get bar():V3{return [0,TRAPEZE_PIVOT[1]-TRAPEZE_LENGTH*Math.cos(this.angle),TRAPEZE_LENGTH*Math.sin(this.angle)]}
  step(input:Input,seconds:number):EquipmentActor{
    const dt=timeStep(seconds),jump=input.jump&&!this.held
    this.held=input.jump;this.elapsed+=dt
    if(this.state==='idle'&&jump){this.state='grab';this.elapsed=0}
    if(this.state==='grab'){
      const u=clamp(this.elapsed/CLIPS.trapezeGrab.seconds,0,1)
      this.position=[0,(this.bar[1]-REACH)*u,0]
      if(u<1)return frame(this.position,0,'trapezeGrab',this.elapsed,{bar:this.bar,grip:{point:this.bar,hand:'both',weight:u}})
      this.state='swing';this.velocity=.7;this.elapsed=0
    }
    if(this.state==='swing'){
      // A pendulum with a gentle user-driven pump, bounded for this small station.
      this.velocity+=(axis(input.z)*2.2-5.5*Math.sin(this.angle)-.4*this.velocity)*dt
      this.angle=clamp(this.angle+this.velocity*dt,-.85,.85)
      if(Math.abs(this.angle)>=.85)this.velocity*=.7
      const bar=this.bar
      this.position=[bar[0],bar[1]-REACH,bar[2]]
      if(!jump)return frame(this.position,0,'trapezeSwing',this.elapsed,{bar,grip:{point:bar,hand:'both',weight:1}})
      this.state='release';this.elapsed=0
      this.air=[0,Math.sin(this.angle)*TRAPEZE_LENGTH*this.velocity+.65,Math.cos(this.angle)*TRAPEZE_LENGTH*this.velocity]
    }
    if(this.state==='release'){
      this.air[1]-=6*dt
      this.position[1]=Math.max(0,this.position[1]+this.air[1]*dt)
      this.position[2]=clamp(this.position[2]+this.air[2]*dt,-1.25,1.25)
      this.velocity+=(-5.5*Math.sin(this.angle)-.4*this.velocity)*dt
      this.angle=clamp(this.angle+this.velocity*dt,-.85,.85)
      if(this.position[1]>0)return frame(this.position,0,this.elapsed<CLIPS.trapezeRelease.seconds?'trapezeRelease':'fall',this.elapsed,{bar:this.bar})
      this.state='land';this.elapsed=0
    }
    if(this.state==='land'){
      if(this.elapsed<CLIPS.land.seconds)return frame(this.position,0,'land',this.elapsed,{bar:this.bar})
      this.state='idle';this.elapsed=0;this.position=[0,0,0];this.angle=0;this.velocity=0
    }
    return frame(this.position,0,'idle',this.elapsed,{bar:this.bar})
  }
}
export const POLE_HEIGHT=1.58
export class PolePractice {
  private state:'idle'|'grab'|'hold'|'dismount'|'land'='idle'
  private position:V3=[.18,0,0]
  private elapsed=0
  private held=false
  private airY=0
  reset(){this.state='idle';this.position=[.18,0,0];this.elapsed=0;this.held=false;this.airY=0}
  step(input:Input,seconds:number):EquipmentActor{
    const dt=timeStep(seconds),jump=input.jump&&!this.held
    this.held=input.jump;this.elapsed+=dt
    if(this.state==='idle'&&jump){this.state='grab';this.elapsed=0}
    const grip:Grip={point:[.035,this.position[1]+.34,0],hand:'left',weight:1}
    if(this.state==='grab'){
      const u=clamp(this.elapsed/CLIPS.poleGrab.seconds,0,1)
      grip.weight=u
      if(u<1)return frame(this.position,-Math.PI/2,'poleGrab',this.elapsed,{grip})
      this.state='hold';this.elapsed=0
    }
    if(this.state==='hold'){
      if(jump){this.state='dismount';this.elapsed=0;this.airY=.85}
      else{
        const up=axis(input.z),sliding=input.slide||up<-.15
        this.position[1]=clamp(this.position[1]+dt*(sliding?-.65:up>.15?up*.40:0),0,POLE_HEIGHT-.45)
        grip.point[1]=this.position[1]+.34
        return frame(this.position,-Math.PI/2,sliding?'poleSlide':up>.15?'poleClimb':'poleGrab',this.elapsed,{grip})
      }
    }
    if(this.state==='dismount'){
      this.airY-=6*dt
      this.position[1]=Math.max(0,this.position[1]+this.airY*dt)
      this.position[0]=Math.min(1.2,this.position[0]+.72*dt)
      if(this.position[1]>0)return frame(this.position,Math.PI/2,'poleDismount',this.elapsed)
      this.state='land';this.elapsed=0
    }
    if(this.state==='land'){
      if(this.elapsed<CLIPS.land.seconds)return frame(this.position,Math.PI/2,'land',this.elapsed)
      this.state='idle';this.elapsed=0;this.position=[.18,0,0]
    }
    return frame(this.position,-Math.PI/2,'idle',this.elapsed)
  }
}
export const POOL_SURFACE=.55
const SURFACE_ROOT=.30, DEEP_ROOT=.08
export class PoolPractice {
  private position:V3=[0,SURFACE_ROOT,0]
  private yaw=0
  private elapsed=0
  private depth=0
  private target=0
  private held=false
  reset(){this.position=[0,SURFACE_ROOT,0];this.yaw=0;this.elapsed=0;this.depth=0;this.target=0;this.held=false}
  startAt(position:V3,yaw:number){
    this.reset()
    this.position=[clamp(position[0],-.91,.91),SURFACE_ROOT,clamp(position[2],-.75,.75)]
    this.yaw=yaw
  }
  step(input:Input,seconds:number):EquipmentActor{
    const dt=timeStep(seconds),jump=input.jump&&!this.held
    this.held=input.jump
    if(jump){this.target=1-this.target;this.elapsed=0}
    this.elapsed+=dt
    const x=axis(input.x),z=axis(input.z),length=Math.hypot(x,z)
    if(length>.15)this.yaw=Math.atan2(x,z)
    this.position[0]=clamp(this.position[0]+x*.42*dt/Math.max(1,length),-.91,.91)
    this.position[2]=clamp(this.position[2]+z*.42*dt/Math.max(1,length),-.75,.75)
    this.depth=clamp(this.depth+Math.sign(this.target-this.depth)*Math.min(Math.abs(this.target-this.depth),dt/.66),0,1)
    this.position[1]=SURFACE_ROOT+(DEEP_ROOT-SURFACE_ROOT)*this.depth
    return frame(this.position,this.yaw,this.target===1&&this.depth<1?'dive':'swim',this.elapsed)
  }
}
